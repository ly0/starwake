package sim

import (
	"cmp"
	"slices"
)

// A rotating distress call pays an additional quarter of the local award.
// No phantom pilots, fabricated ship counts or allocations on list requests.
// A public site's premium is fixed at its server-side creation time.
func operationDispatch(star int, now int64) int {
	if schoolSpace(star) || !validSector(star) {
		return 0
	}
	h := riftMix(star+61, int(now/3600)^0x3197)
	if h%4 != 0 {
		return 0
	}
	choices := [...]int{opCache, opFoundry, opNest, opAid, opTransfer, opCode, opFreight, opVein, opSample, opStronghold}
	n := len(choices)
	if geo.Stars[star].Security >= .5 {
		if h&16 != 0 {
			return [...]int{opDrives, opDampers, opCustoms}[int(h>>8)%3]
		}
		n--
	}
	return choices[int(h>>2)%n]
}
func (a *operationPlan) premium(star int, now int64, site *operationRecord) int {
	if site != nil {
		star, now = site.Star, site.Born
	}
	if (a.Family == "rescue" || a.Family == "alert") && operationDispatch(star, now) == a.ID {
		return a.Pay / 4
	}
	return 0
}

const operationRadius = 5

type operationTrace struct {
	Plan       int   `json:"plan"`
	Star       int   `json:"star"`
	Jumps      int   `json:"jumps"`
	Route      []int `json:"route,omitempty"`
	Restricted bool  `json:"restricted,omitempty"`
	Until      int64 `json:"until"`
	Started    bool  `json:"started,omitempty"`
	Live       bool  `json:"live,omitempty"`
	Wave       int   `json:"wave,omitempty"`
	Units      int   `json:"units,omitempty"`
	Fleet      bool  `json:"fleet,omitempty"`
	Personal   bool  `json:"personal,omitempty"`
	Premium    int   `json:"premium,omitempty"`
}
type operationVicinity struct {
	Systems int              `json:"systems"`
	Match   int              `json:"match"`
	Calls   []operationTrace `json:"calls"`
}
type operationPath struct {
	star, depth, previous, risk int
}

// Same gate-count and exposure tie break as the chart. A battleship and a
// dreadnought may have entirely different routes to the same distress call.
// Paths omit the origin. The permission on a real jump is checked again.
func operationPaths(start, hull int) []operationPath {
	var mark [SectorCount]uint16
	paths := []operationPath{{star: start}}
	mark[start] = 1
	for i := 0; i < len(paths) && paths[i].depth < operationRadius; i++ {
		prev := paths[i]
		for _, dst := range geo.Stars[prev.star].Links {
			if capitalEntry(hull, dst) != "" {
				continue
			}
			risk := prev.risk
			if geo.Stars[dst].Security < .5 {
				risk++
			}
			link := operationPath{dst, prev.depth + 1, i, risk}
			if k := int(mark[dst]) - 1; k >= 0 {
				old := paths[k]
				if old.depth == link.depth && old.risk > risk {
					paths[k] = link
				}
			} else {
				paths = append(paths, link)
				mark[dst] = uint16(len(paths))
			}
		}
	}
	if capital(hull) {
		// Retain a disabled row if a signal exists behind a high-sec border.
		for _, leg := range nearbyGates(start, operationRadius) {
			if mark[leg.Realm] == 0 {
				paths = append(paths, operationPath{star: leg.Realm, depth: leg.Jumps, previous: -1})
			}
		}
	}
	return paths
}
func opTraceOrder(a, b operationTrace) int {
	for _, n := range [...]int{cmp.Compare(rankTrace(a), rankTrace(b)), a.Jumps - b.Jumps, a.Star - b.Star, a.Plan - b.Plan} {
		if n != 0 {
			return n
		}
	}
	return 0
}
func rankTrace(x operationTrace) int {
	switch {
	case x.Fleet || x.Personal:
		return 0
	case x.Live:
		return 1
	default:
		return 2
	}
}
func (h *clearingHouse) vicinity(p *pilot, party []string, now int64, paths []operationPath) *operationVicinity {
	out := &operationVicinity{Systems: len(paths), Calls: []operationTrace{}}
	if len(paths) == 0 {
		return out
	}
	h.indexOperations()
	for i, leg := range paths {
		star := leg.star
		var route []int
		add := func(a *operationPlan, v *operationRecord) {
			if leg.previous != -1 && leg.depth > 0 && route == nil {
				route = make([]int, leg.depth)
				for j := i; j != 0; j = paths[j].previous {
					route[paths[j].depth-1] = paths[j].star
				}
			}
			x := operationTrace{Star: star, Plan: a.ID, Jumps: leg.depth, Route: route, Restricted: leg.previous < 0, Until: (now/3600 + 1) * 3600, Premium: a.premium(star, now, v)}
			if v != nil {
				x.Live, x.Started = true, v.Start != 0
				x.Until, x.Wave, x.Units = v.Limit, v.Wave, len(v.Forces)
				x.Personal = v.Originator == p.ID
				x.Fleet = !x.Personal && slices.Contains(party, v.Originator)
			}
			out.Calls = append(out.Calls, x)
		}
		// Walk only the slots which can be observed in this system.
		// Never expose a contractor's coordinates, pilot ID or cargo.
		dispatch := operationDispatch(star, now)
		for key := range h.opRegions[star] {
			v := h.Battles[key]
			if v == nil || !v.live(now) {
				continue
			}
			a := v.plan()
			if a.solo() || a.siege() {
				if h.operationIn(star, a, p.ID, party, now) != v {
					continue
				}
			}
			add(a, v)
		}
		if dispatch != 0 {
			a := planFor(dispatch)
			if h.operationIn(star, a, p.ID, party, now) == nil {
				add(a, nil)
			}
		}
	}
	return out
}
func (o *operationVicinity) sorted() {
	slices.SortFunc(o.Calls, opTraceOrder)
	o.Match = len(o.Calls)
	o.Calls = o.Calls[:min(96, o.Match)]
}
