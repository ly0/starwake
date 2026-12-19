package sim

import (
	"slices"
	"testing"
)

func TestFieldDiversity(t *testing.T) {
	w := New()
	now := *justiceClock(w)
	dist := map[int]int{}
	kinds := map[[32]int]int{}
	evolved, rare := 0, 0
	for id := 0; id < SectorCount+reachCount; id++ {
		table := ambientFields(id, now)
		if !slices.Equal(table, ambientFields(id, now)) {
			t.Fatal("re-rolled")
		}
		if !slices.Equal(table, ambientFields(id, now+72*3600)) {
			evolved++
		}
		var row [32]int
		for _, kind := range table {
			row[kind]++
			tier := fieldTier(id, kind, int(riftMix(id, kind)))
			if tier < 1 || tier > 10 || nightClass(id) == 13 && tier > 3 {
				t.Fatal("mismatch", id, kind, tier)
			}
		}
		kinds[row]++
		dist[len(table)]++
		if len(table) < 1 || len(table) > 18 {
			t.Fatal(id, table)
		}
		if id >= SectorCount && (row[compound] > 0 || row[recess] > 0 || shattered(id) != (row[frostField] > 0)) {
			t.Fatal("mix", id, table)
		}
		if schoolSpace(id) && !slices.Equal(table, []int{outcrop, skirmish, dataVault}) {
			t.Fatal("sanctuary", id, table)
		}
		if row[blackout] > 0 {
			rare++
		}
	}
	t.Logf("%d field mixes, %d seasonal rotations, %d covert, counts %v", len(kinds), evolved, rare, dist)
	if len(kinds) < 100 || evolved < 5600 || rare < 25 || rare > 900 {
		t.Fatal("distribution")
	}
}
func TestFieldHistory(t *testing.T) {
	w := New()
	now := *justiceClock(w)
	h := &w.hub
	const home = 91
	before := h.sitesIn(home, "day", now)
	if len(before) < 2 || !slices.Equal(before, h.sitesIn(home, "night", now+3600)) {
		t.Fatal("shared sites", before)
	}
	old := before[0]
	old.deplete(now + 1)
	h.setSite(old)
	if n := len(h.sitesIn(home, "night", now+900)); n != len(before)-1 {
		t.Fatal("early reset", n)
	}
	if after := h.sitesIn(home, "day", now+901); len(after) != len(before) || h.stage(home, old.Way).ID != 0 {
		t.Fatal("missing replacement")
	}
	later := h.sitesIn(home, "night", now+2*72*3600)
	if len(later) != len(ambientFields(home, now+2*72*3600)) {
		t.Fatal("count")
	}
	for _, s := range later {
		if s.Born < now+2*72*3600 || s.ID == old.ID {
			t.Fatal("bad turnover")
		}
	}
}
func TestDetectorSupply(t *testing.T) {
	w := New()
	now := *justiceClock(w)
	h := &w.hub
	home := -1
	for _, i := range moveBand(9) {
		supply := planetFlux(i, 0).Power
		for j := 1; j <= numWorlds(i); j++ {
			supply += planetFlux(i, j).Power
		}
		if len(surveyBoundsOf(i)) == 6 && supply >= 2100 {
			home = i
			break
		}
	}
	if home < 0 {
		t.Fatal("no territory")
	}
	for j := 1; j <= numWorlds(home); j++ {
		if planetFlux(home, j).Power == 0 {
			continue
		}
		h.publishYard(&stead{ID: h.next(), Item: pickArticle("orbit", "anchor"), Realm: home, Planet: j, Corporation: 16, Finish: now, Ready: now})
	}
	x := &stead{Item: pickArticle("frontier", "hub"), ID: h.next(), Realm: home, Corporation: 16, Turn: now + 3600, Parts: []hardpoint{{Item: 5068, On: true, Done: now}, {Item: 5082, On: true, Done: now}}}
	h.publishYard(x)
	var sites []surveySite
	for j, leg := range surveyBoundsOf(home) {
		if leg.Jumps > 5 || leg.Jumps == 0 && home != leg.Realm {
			t.Fatal(leg)
		}
		var added int
		for _, s := range h.sitesIn(leg.Realm, "skiff", now) {
			if s.ArrayID == 0 {
				continue
			}
			if !s.valid(reachKey(s.Realm, s.Way), &h.ledger, nil) || s.ArrayID != x.ID || s.Slot != 70+j {
				t.Fatal(s)
			}
			sites = append(sites, s)
			added++
		}
		if added != 1 {
			t.Fatal(leg, added)
		}
	}
	if len(sites) != 6 {
		t.Fatal(sites)
	}
	if len(detectorPlans(h.yard(x.ID, now+3600), now+3600)) != 0 {
		t.Fatal("active after power loss")
	}
	for _, s := range sites {
		if !slices.Contains(h.sitesIn(s.Realm, "skiff", now+3660), s) {
			t.Fatal("destroyed on power loss")
		}
		s.deplete(now + 3660)
		h.setSite(s)
		if slices.ContainsFunc(h.sitesIn(s.Realm, "skiff", now+4600), func(s surveySite) bool { return s.ArrayID != 0 }) {
			t.Fatal("reappeared while dormant")
		}
	}
}
func TestDetectorPlans(t *testing.T) {
	w := New()
	h := &w.hub
	now := *justiceClock(w)
	home := moveBand(9)[0]
	hub := &stead{Item: pickArticle("frontier", "hub"), ID: h.next(), Realm: home}
	deposits := map[[6]int]bool{}
	for item := 5080; item <= 5109; item++ {
		hub.Parts = []hardpoint{{Item: item, On: true, Done: now}}
		plans := detectorPlans(hub, now)
		if len(plans) == 0 {
			t.Fatal("no plans", item)
		}
		for _, plan := range plans {
			s := h.createSite(plan.Realm, plan.Kind, plan.Tier, now)
			s.ArrayID, s.Detector, s.Slot = hub.ID, item, plan.Slot
			if !s.valid(reachKey(s.Realm, s.Way), &h.ledger, nil) {
				t.Fatal("invalid", s)
			}
			if plan.Kind == outcrop {
				var mix [6]int
				for i := range mix {
					mix[i] = s.oreAt(i, 0)
				}
				deposits[mix] = true
			}
			s.deplete(now)
			if s.Until != now+int64(plan.Pause) || item == 5088 && s.Until != now+180 {
				t.Fatal(plan)
			}
			s.Slot = 1168
			if s.validDetector() {
				t.Fatal("unexpected slot")
			}
		}
	}
	if len(deposits) != 7 {
		t.Fatal(deposits)
	}
}
