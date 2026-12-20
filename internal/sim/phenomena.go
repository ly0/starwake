package sim

import (
	"fmt"
	"slices"
)

type areaID int64
type surveySite struct {
	Resting    *restingField `json:"resting,omitempty"`
	Mission    directive     `json:"mission,omitzero"`
	Frontier   prismShelf    `json:"crystals,omitzero"`
	Log        *itinerary    `json:"log,omitempty"`
	ArrayID    int64         `json:"arrayId,omitempty"`
	Detector   int           `json:"detector,omitempty"`
	Slot       int           `json:"slot,omitempty"`
	Credential int           `json:"credential,omitempty"`
	Holds      [3][3]coffer  `json:"holds,omitzero"`
	ID         int64         `json:"id"`
	Realm      int           `json:"realm"`
	Way        int           `json:"way"`
	Tier       int           `json:"tier"` // graded operations 1..10, abyssal weather 0..6
	Rooms      int           `json:"rooms"`
	Clear      int           `json:"clear"`
	Wave       int           `json:"wave,omitempty"`
	Reef       int           `json:"reef,omitempty"`
	Watch      int64         `json:"watch,omitempty"`
	Unlatched  int           `json:"unlatched,omitempty"`
	Caches     int           `json:"caches,omitempty"`
	Spoiled    int           `json:"spoiled,omitempty"`
	Ore        int           `json:"ore,omitempty"`
	Seam       uint8         `json:"seam,omitempty"`
	Hearts     [6]int        `json:"hearts,omitzero"`
	Born       int64         `json:"born"`
	Until      int64         `json:"until"`
	Empty      int64         `json:"empty,omitempty"`
	Supplied   int           `json:"supplied,omitempty"`
	Expended   int           `json:"expended,omitempty"`
	Owner      string        `json:"owner,omitempty"`
	Weather    int           `json:"weather,omitempty"`
	Origin     int           `json:"origin,omitempty"`
	Pad        [3]float64    `json:"pad,omitzero"`
	Capacity   int           `json:"capacity,omitempty"`
	Crew       [3]string     `json:"crew,omitzero"`
}

func reachKey(realm, way int) areaID { return areaID((int64(realm) << 32) + int64(farOrigin(way))) }
func (h *clearingHouse) stage(realm, way int) surveySite {
	return h.Sites[reachKey(realm, way)]
}
func (h *clearingHouse) setSite(s surveySite) {
	if h.Sites == nil {
		h.Sites = map[areaID]surveySite{}
	}
	h.Sites[reachKey(s.Realm, s.Way)] = s
}
func (s surveySite) live(now int64) bool { return s.ID != 0 && s.Until > now }
func (s surveySite) occupied() bool      { return s.Empty == 0 }
func (s surveySite) valid(k areaID, l *ledger, known map[string]string) bool {
	if !knownRealm(s.Realm) || s.ID < 1 || s.ID > l.Serial || !farValid(hostStar(s.Realm), s.Way) || farStage(s.Way) != 0 || k != reachKey(s.Realm, s.Way) || s.Born <= 0 || s.Born >= s.Until || s.Until > 1<<52 || s.Tier < 0 || s.Tier > 10 || s.Rooms < 1 || s.Rooms > 7 || s.Clear < 0 || s.Clear > s.Rooms || s.Wave < 0 || s.Wave > 3 || s.Empty < 0 || s.Empty > s.Until || s.Ore < 0 || s.Ore > maxDeposit || s.Caches < 0 || s.Caches > 63 || s.Spoiled < 0 || s.Spoiled > 4095 || s.Supplied < 0 || s.Supplied > 255 || s.Expended < 0 || s.Expended > 255 || s.Owner != "" && known[s.Owner] == "" {
		return false
	}
	if s.Credential != 0 && s.Credential != s.gatePolicy() {
		return false
	}
	if !s.validEnclave() || !s.validRecoveries(known) || !s.validDirective(l) || !s.validFrontier() || !s.validClue() || !s.validDetector() || !s.validCrates() || !s.boxesValid() || s.Expended&^s.Supplied != 0 || s.Watch < 0 || s.Watch > 1<<52 || farKind(s.Way) == frostField && !shattered(s.Realm) {
		return false
	}
	if !s.validSeam() || !s.validLab() {
		return false
	}
	if hasOre(s.Way) {
		sum := 0
		for _, n := range s.Hearts {
			if n < 0 || n > maxDeposit {
				return false
			}
			sum += n
		}
		if sum != s.Ore {
			return false
		}
	}
	if s.Way != farWay(s.Realm, farKind(s.Way), int(s.ID), 0) {
		return false
	}
	if farKind(s.Way) == abyss {
		if s.Tier > 6 || s.Capacity < 1 || s.Capacity > 3 || s.Weather < 0 || s.Weather > 4 || s.Owner == "" || s.Crew[0] != s.Owner || s.Rooms != 3 || !fitsChart(hostStar(s.Realm), s.Origin, s.Pad[0], s.Pad[1], s.Pad[2]) || !validPosition(hostStar(s.Realm), s.Origin) || farKind(s.Origin) == abyss {
			return false
		}
		for _, id := range s.Crew {
			if id != "" && known[id] == "" {
				return false
			}
		}
	}
	return true
}
func (s surveySite) title() string {
	if s.Reef > 0 {
		return s.enclaveName()
	}
	if s.Log != nil {
		return s.clueTitle()
	}
	if s.Detector >= 5080 && s.Detector <= 5109 {
		return product(s.Detector).Name + " · " + siteApproach(s.Way)
	}
	switch farKind(s.Way) {
	case dispatchSite:
		return s.Mission.title()
	case prismField:
		return "虹析裂隙 · 相位矿场"
	case outcrop:
		if shattered(s.Realm) {
			return "断层潮汐 · 碎星富矿"
		}
		return "碎星潮汐 · 含矿陨石群"
	case frostField:
		return "星核残影 · 碎冰带"
	case skirmish:
		return "失守的灯塔 · 前哨异常"
	case compound:
		return fmt.Sprintf("白夜禁航区 · %d/10", s.Tier)
	case recess:
		return "拾荒者的走廊 · 未评级"
	case dataVault:
		return "白银机房 · 数据站"
	case artifact:
		return "沉没的回廊 · 遗迹"
	case nebula:
		if s.Seam != 0 {
			return s.seamTitle()
		}
		return "燃冰云海 · 云气"
	case chemicalLab, digitalLab:
		return s.labTitle()
	case derelict:
		return "余烬船坞 · 防卫秘库"
	case blackout:
		return [...]string{"外环", "潮礁", "断层", "幽海"}[s.covertRank()] + " · 静默实验场"
	case expeditionTrail:
		return fmt.Sprintf("夜航者的密令 · %d/10", s.Tier)
	case abyss:
		return fmt.Sprintf("深渊 · %s T%d", [...]string{"电暴", "霜雾", "星火", "暗潮", "引力"}[s.Weather], s.Tier)
	}
	return "残余信号"
}
func tagFor(id int64, realm int) string {
	v := riftMix(int(id), realm)
	return fmt.Sprintf("%c%c%c-%03d", 'A'+v%26, 'A'+v/26%26, 'A'+v/676%26, v/17576%1000)
}
func (s surveySite) public(now int64) bool {
	if farKind(s.Way) == dispatchSite {
		return s.Watch != 0 && s.Watch <= now
	}
	if farKind(s.Way) == prismField {
		return s.revealed(now)
	}
	return farKind(s.Way) == skirmish || farKind(s.Way) == outcrop || farKind(s.Way) == frostField
}
func (h *clearingHouse) createSite(realm, kind, tier int, now int64) surveySite {
	id := h.next()
	way := farWay(realm, kind, int(id), 0)
	s := surveySite{ID: id, Realm: realm, Way: way, Tier: tier, Rooms: 1, Born: now, Until: now + 72*3600, Reef: newEnclave(realm, kind, id)}
	switch kind {
	case compound, recess, expeditionTrail:
		s.Rooms = 2 + (tier-1)/3
		s.Credential = s.gatePolicy()
		if kind == expeditionTrail {
			s.Until = now + 86400
		}
	case dataVault, artifact:
		s.Caches = 7
	case derelict:
		s.Caches = 31
	case chemicalLab, digitalLab, blackout:
		s.Caches = 15
	case prismField:
		s.populateVein()
	case outcrop, nebula, frostField:
		s.Ore = 1200 * (1 + tier)
		if kind == nebula {
			s.fillClouds()
		}
		if kind == outcrop || kind == frostField {
			if shattered(realm) {
				s.Ore *= 3
			}
			for i := range s.Hearts {
				s.Hearts[i] = s.Ore / 6
			}
		}
	case abyss:
		s.Rooms = 3
		s.Until = now + 1200
	}
	return s
}
func (h *clearingHouse) sitesIn(realm int, id string, now int64) []surveySite {
	var sites []surveySite
	var found [32]int
	var natural int
	var occupied map[detectorKey]bool
	for k, v := range h.Sites {
		if v.Realm != realm {
			continue
		}
		kind := farKind(v.Way)
		if v.Until <= now {
			if (kind != abyss || v.Until+86400*30 <= now) && !v.hasRemains(now) {
				delete(h.Sites, k)
			}
			continue
		}
		if kind == dispatchSite && !v.public(now) || kind == abyss || v.hasClue() || v.Owner != "" && v.Owner != id {
			continue
		}
		if v.ArrayID != 0 {
			if occupied == nil {
				occupied = make(map[detectorKey]bool)
			}
			occupied[detectorKey{v.ArrayID, v.Slot}] = true
		} else if v.Owner == "" && kind != expeditionTrail && kind != dispatchSite {
			natural++
			found[kind]++
		}
		if v.occupied() {
			sites = append(sites, v)
		}
	}
	types := ambientFields(realm, now)
	for _, kind := range types {
		if natural >= len(types) {
			break
		}
		if found[kind] > 0 {
			found[kind]--
			continue
		}
		grade := fieldTier(realm, kind, int(riftMix(realm, int(h.Serial)+kind)))
		s := h.createSite(realm, kind, grade, now)
		h.setSite(s)
		sites = append(sites, s)
		natural++
	}
	sites = h.appendFields(realm, now, occupied, sites)
	slices.SortFunc(sites, func(a, b surveySite) int {
		if farKind(a.Way) != farKind(b.Way) {
			return farKind(a.Way) - farKind(b.Way)
		}
		return int(a.ID - b.ID)
	})
	return sites
}
func (s *surveySite) deplete(now int64) {
	s.Empty = now
	s.Until = max(now+1, min(s.Until, now+int64(refillSeconds(s.Detector))))
}
func siteApproach(way int) string {
	switch farKind(way) {
	case aperture:
		return "虫洞"
	case dataVault, digitalLab:
		return "数据"
	case artifact:
		return "遗迹"
	case derelict:
		return "秘库"
	case blackout:
		return "限时数据"
	case nebula, chemicalLab:
		return "云气"
	case prismField:
		return "相位矿场"
	case outcrop, frostField:
		return "矿群"
	case dispatchSite:
		return "边卫委托"
	case skirmish:
		return "战斗异常"
	case trace:
		return "深渊余迹"
	case moored, mooringArc:
		return "建筑"
	}
	return "战斗"
}
