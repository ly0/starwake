package sim

import (
	"cmp"
	"math"
	"slices"
)

// Contact reports are short-lived, grouped observations. They deliberately
// contain neither actor IDs nor vectors from which the client can warp.
const (
	contactRange  = 2139249551 // round(14.3 * kmAU)
	contactFrames = 2000 / TickMS
)

type signalGroup struct {
	Kind  string `json:"kind"`
	Name  string `json:"name"`
	Count int    `json:"count"`
}
type contactEcho struct {
	point             axis3
	name, kind, owner string
	night             bool
}

func permittedAngle(tenths int) bool {
	switch tenths {
	case 50, 150, 300, 600, 900, 1800, 3600:
		return true
	}
	return false
}

func (l *listening) coneReport(traffic []broadcaster, aux []contactEcho) {
	r := &l.report
	if r.Problem != "" {
		return
	}
	night := uncharted(r.Way)
	eye := axis3{r.Eye[0], r.Eye[1], r.Eye[2]}
	ray := axis3{r.Axis[0], r.Axis[1], r.Axis[2]}
	cosine := math.Cos(math.Pi * float64(r.Angle) / 3600)
	counts := map[[2]string]int{}
	include := func(loc axis3, k, name string) {
		if containsSignal(loc.sub(eye), ray, float64(r.Range), cosine) {
			counts[[2]string{k, name}]++
		}
	}
	for _, b := range traffic {
		if b.night != night || b.sender == l.id || b.code != "" {
			continue
		}
		include(b.where, "ship", codex.Hulls[b.hull].Name)
	}
	for _, v := range aux {
		if v.night != night || v.owner == l.id {
			continue
		}
		include(v.point, v.kind, v.name)
	}
	if !night {
		for _, way := range geo.Stars[r.System].Gates {
			dest := exitAt(r.System, way)
			if dest >= 0 {
				include(waySpace(r.System, way), "gate", "星门 · "+geo.Stars[dest].Name)
			}
		}
	}
	for key, n := range counts {
		r.Groups = append(r.Groups, signalGroup{key[0], key[1], n})
	}
	slices.SortFunc(r.Groups, func(a, b signalGroup) int {
		if c := cmp.Compare(a.Kind, b.Kind); c != 0 {
			return c
		}
		return cmp.Compare(a.Name, b.Name)
	})
}

// The same hexagon and two axial probes as in the instrument plot.
// Each body can enter or leave the receiver's cone independently.
func (v *surveyFlight) radiators(p *pilot, now int64, dst []contactEcho) []contactEcho {
	if v == nil || v.Queued || v.Realm != p.grid.realm() || v.Until <= now {
		return dst
	}
	item := product(v.Probe)
	if item == nil {
		return dst
	}
	ms := p.grid.world.gateTime()
	if ms/1000 != now {
		ms = now * 1000
	}
	for i := 0; i < v.Count; i++ {
		a := v.position(i, ms).mul(kmAU * .001)
		dst = append(dst, contactEcho{a, item.Name, item.Role, p.ID, v.Realm >= SectorCount})
	}
	return dst
}
func (root *sector) fixedEchoes(dst []contactEcho, now int64) []contactEcho {
	h := &root.world.hub
	h.Lock()
	defer h.Unlock()
	for _, x := range h.Yards {
		if x.Indoor || hostStar(x.Realm) != root.info.ID || x.expired(now) || x.received(now) || h.covered(x, now) {
			continue
		}
		name := x.Title
		if name == "" {
			name = x.model().Name
		}
		dst = append(dst, contactEcho{x.dot(), name, "structure", "", x.Realm >= SectorCount})
	}
	return dst
}
