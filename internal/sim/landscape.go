package sim

import (
	"slices"
	"sync"
)

// Field mixes describe our own regions. Discovery is shared. Reading the
// scanner, changing ship or relogging never rerolls an existing field.
func ambientFields(realm int, now int64) []int {
	if schoolSpace(realm) {
		return []int{outcrop, skirmish, dataVault}
	}
	if realm == 0 {
		// The expedition bureau's permanent range in the central system.
		return []int{outcrop, skirmish, dataVault, artifact, compound, recess, nebula, derelict, blackout}
	}
	band := nightClass(realm)
	weather := int((now + int64(riftMix(realm, 917)%259200)) / 259200)
	seed := int(riftMix(realm+6117, weather))
	at := func(i int) int { return int(riftMix(seed, i)) }
	sites := make([]int, 0, 14)
	add := func(kind int) { sites = append(sites, kind) }
	repeat := func(kind, n int) {
		for range n {
			add(kind)
		}
	}
	vault := func(i int) int {
		if at(i)%2 == 0 {
			return artifact
		}
		return dataVault
	}
	if realm < SectorCount {
		star := &geo.Stars[realm]
		// Adjacent stars in a constellation favour the same two industries.
		family := int(riftMix(star.Group, star.Region+477))
		rich := family % 5
		risk := band - 7
		if at(0)%100 < 42+risk*9 || rich == 0 {
			add(outcrop)
		}
		repeat(skirmish, at(1)%(3+risk)+risk/2)
		if len(sites) == 0 {
			add(skirmish)
		}
		repeat(vault(24), at(2)%2)
		if at(3)%100 < 20+12*risk || rich == 1 {
			add(vault(25))
		}
		if at(4)%100 < 25+11*risk || rich == 2 {
			add(compound)
		}
		if at(5)%100 < 21+10*risk {
			add(recess)
		}
		if at(6)%100 < 5+6*risk || rich == 3 && at(7)%4 != 0 {
			add(nebula)
		}
		if at(8)%100 < 8+8*risk || rich == 4 && risk >= 1 {
			add(derelict)
		}
		if at(9)%100 < 4+4*risk {
			add(blackout)
		}
		if risk >= 1 && at(11)%100 < 6 {
			add(prismField)
		}
		// The rotating 72-hour patterns include illicit production in the
		// outer regions. An independent relay may appear in unclaimed space.
		if labDistrict(realm, chemicalLab) && at(12)%100 < 6+2*risk {
			add(chemicalLab)
		}
		if labDistrict(realm, digitalLab) && at(13)%100 < 6 {
			add(digitalLab)
		}
		if len(sites) == 1 {
			add(vault(26))
		}
		return sites
	}
	if shattered(realm) {
		add(frostField)
		add(outcrop)
	}
	if band == 12 {
		// The transit sea has a high traffic, low patrol profile.
		add(nebula)
		add(artifact)
		add(dataVault)
		if at(8)%2 == 0 {
			add(blackout)
		}
		return sites
	}
	pressure := band
	if band == 13 {
		pressure = 2
	}
	repeat(skirmish, 1+at(0)%(2+pressure/2))
	repeat(outcrop, at(1)%3)
	repeat(nebula, at(2)%4)
	n := at(3) % 4
	if pressure < 4 {
		n++
	} else {
		repeat(derelict, 1+at(4)%2)
	}
	for j := range n {
		add(vault(10 + j))
	}
	if pressure < 4 && at(5)%4 == 0 {
		add(derelict)
	}
	if pressure <= 3 && at(6)%16 == 0 {
		add(blackout)
	}
	return sites
}

func fieldTier(realm, kind, entropy int) int {
	if schoolSpace(realm) {
		return 1
	}
	band := nightClass(realm)
	switch band {
	case 7:
		if realm == 0 && kind == compound {
			return 1 + entropy%3
		}
		return 1 + entropy%4
	case 8:
		return 4 + entropy%3
	case 9:
		return 6 + entropy%5
	case 13:
		return 1 + entropy%3
	case 12:
		return 3 + entropy%3
	default:
		return min(10, band+entropy%4)
	}
}

// Distance is gate hops in known space, never through a temporary passage
// or a scheduler host. An ordinary BFS also supplies expedition destinations.
type gateLeg struct {
	Realm int `json:"realm"`
	Jumps int `json:"jumps"`
}

func nearbyGates(home, limit int) []gateLeg {
	if !validSector(home) {
		return nil
	}
	line := []gateLeg{{home, 0}}
	var seen [SectorCount]bool
	seen[home] = true
	for i := 0; i < len(line) && line[i].Jumps < limit; i++ {
		for _, to := range geo.Stars[line[i].Realm].Links {
			if seen[to] {
				continue
			}
			seen[to] = true
			line = append(line, gateLeg{to, line[i].Jumps + 1})
		}
	}
	return line
}

var surveyBounds sync.Map

func surveyBoundsOf(home int) []gateLeg {
	if a, ok := surveyBounds.Load(home); ok {
		return a.([]gateLeg)
	}
	choices := nearbyGates(home, 5)
	choices = slices.DeleteFunc(choices, func(a gateLeg) bool { return !validSector(a.Realm) || schoolSpace(a.Realm) || nightClass(a.Realm) != 9 })
	// Prefer the same cluster when possible without excluding distant sites.
	slices.SortFunc(choices, func(a, b gateLeg) int {
		rank := func(leg gateLeg) int {
			if leg.Jumps == 0 {
				return 0
			}
			return 1 + int(riftMix(home, leg.Realm)%10000) + leg.Jumps*500
		}
		return rank(a) - rank(b)
	})
	if len(choices) > 6 {
		choices = slices.Clone(choices[:6])
	}
	v, _ := surveyBounds.LoadOrStore(home, choices)
	return v.([]gateLeg)
}

// Slots persist independently of the generator. Turning an array off cannot
// erase ships, unclaimed goods, depleted asteroids, or a respawn timer.
type detectorPlan struct {
	gateLeg
	Item  int    `json:"item"`
	Slot  int    `json:"-"`
	Kind  int    `json:"-"`
	Group string `json:"group"`
	Name  string `json:"name"`
	Tier  int    `json:"-"`
	Pause int    `json:"pause"`
}

func detectorPlans(x *stead, now int64) []detectorPlan {
	if x == nil || !validSector(x.Realm) || nightClass(x.Realm) != 9 || x.model().Role != "hub" || !x.built(now) || x.Retirement != 0 || x.Reinforced > now {
		return nil
	}
	var plans []detectorPlan
	for _, part := range x.Parts {
		if !part.On || part.Done > now {
			continue
		}
		it := product(part.Item)
		if it.Role != "finder" {
			continue
		}
		band := it.n("exclusive")
		rank := (it.ID-5080)%3 + 1
		next := func(leg gateLeg, n, kind, tier int) {
			plans = append(plans, detectorPlan{leg, it.ID, band*10 + n, kind, siteApproach(farWay(leg.Realm, kind, 1, 0)), realmName(leg.Realm), tier, refillSeconds(it.ID)})
		}
		here := gateLeg{x.Realm, 0}
		switch band {
		case 7:
			ring := surveyBoundsOf(x.Realm)
			for j := range 2 * rank {
				kind := dataVault
				if j%2 != 0 {
					kind = artifact
				}
				next(ring[j%len(ring)], j, kind, 5+rank)
			}
		case 8, 9:
			for j := range 2 {
				tier := 2 + j
				if band == 9 {
					tier = 7 + j + int(riftMix(x.Realm, j)%3)
				}
				next(here, j, skirmish, tier)
			}
		default:
			next(here, 0, outcrop, 4+rank*2)
		}
	}
	return plans
}
func refillSeconds(item int) int {
	if item >= 5083 && item <= 5088 {
		return [...]int{600, 360, 180}[(item-5083)%3]
	}
	return 900
}

type detectorKey struct {
	ID   int64
	Slot int
}

func (h *clearingHouse) appendFields(realm int, now int64, occupied map[detectorKey]bool, sites []surveySite) []surveySite {
	if !validSector(realm) || nightClass(realm) != 9 {
		return sites
	}
	var sources []int64
	for id, x := range h.Yards {
		if x.model().Role != "hub" || len(x.Parts) == 0 || !x.built(now) {
			continue
		}
		if x.Realm == realm || slices.ContainsFunc(surveyBoundsOf(x.Realm), func(p gateLeg) bool { return p.Realm == realm }) {
			sources = append(sources, id)
		}
	}
	slices.Sort(sources)
	for _, id := range sources {
		for _, plan := range detectorPlans(h.yard(id, now), now) {
			if plan.Realm != realm || occupied[detectorKey{id, plan.Slot}] {
				continue
			}
			s := h.createSite(realm, plan.Kind, plan.Tier, now)
			s.ArrayID, s.Detector, s.Slot = id, plan.Item, plan.Slot
			h.setSite(s)
			sites = append(sites, s)
		}
	}
	return sites
}
func (s surveySite) validDetector() bool {
	if s.ArrayID == 0 {
		return s.Slot == 0 && s.Detector == 0
	}
	if s.ArrayID < 1 || s.ArrayID >= s.ID || s.Detector < 5080 || s.Detector > 5109 || s.Owner != "" || !validSector(s.Realm) || nightClass(s.Realm) != 9 {
		return false
	}
	band := product(s.Detector).n("exclusive")
	if s.Slot/10 != band {
		return false
	}
	i := s.Slot % 10
	switch band {
	case 7:
		return i < 2*(s.Detector-5079) && farKind(s.Way) == []int{dataVault, artifact}[i%2]
	case 8, 9:
		return i < 2 && farKind(s.Way) == skirmish
	default:
		return i == 0 && farKind(s.Way) == outcrop
	}
}

func (s surveySite) oreAt(i int, security float64) int {
	if farKind(s.Way) == prismField {
		return [...]int{titanium, iridium, titanium, iridium, iridium, titanium}[i]
	}
	if farKind(s.Way) == frostField {
		return ice
	}
	if s.Detector >= 5089 && s.Detector <= 5109 {
		// Seven prospectors bias the mix of our four established ores.
		return [...][6]int{
			{ore, ore, ore, ore, titanium, iridium},
			{titanium, titanium, titanium, titanium, ore, iridium},
			{iridium, iridium, iridium, iridium, ore, titanium},
			{ice, ice, ice, ice, ore, iridium},
			{ore, ore, ore, titanium, titanium, titanium},
			{ice, ice, ice, iridium, iridium, iridium},
			{titanium, titanium, titanium, iridium, iridium, iridium},
		}[(s.Detector-5089)/3][i]
	}
	v := [...]int{ore, ice, titanium}[i%3]
	if i == 5 && security < .5 {
		return iridium
	}
	if s.Realm >= SectorCount && v == ice {
		return titanium
	}
	return v
}
