package sim

import "math"

const operationMarkerM = 240

func siteRadius(way int) float64 {
	if farKind(way) == controlSite {
		return float64(controlRadiusM) / 1000
	}
	return float64(operationMarkerM) / 1000
}

// A signal has no gate tangent. The residual velocity follows the incoming
// course, so use finite swept hulls in grid coordinates (km). Comparing
// every pair of points on the two segments permits staggered arrivals.
type operationLane struct {
	first, last axis3
	hull        float64
}

func (l operationLane) near(p axis3, d2 float64) bool {
	v := p.sub(segmentPoint(p, l.first, l.last))
	return v.dot(v) < d2
}

func (l operationLane) meets(other operationLane) bool {
	gap := max(receivingGap, l.hull+other.hull+.06)
	// Coarse rejection before the finite line test.
	if max(l.first.x, l.last.x)+gap < min(other.first.x, other.last.x) ||
		max(other.first.x, other.last.x)+gap < min(l.first.x, l.last.x) ||
		max(l.first.y, l.last.y)+gap < min(other.first.y, other.last.y) ||
		max(other.first.y, other.last.y)+gap < min(l.first.y, l.last.y) ||
		max(l.first.z, l.last.z)+gap < min(other.first.z, other.last.z) ||
		max(other.first.z, other.last.z)+gap < min(l.first.z, l.last.z) {
		return false
	}
	d2 := gap * gap
	if l.near(other.first, d2) || l.near(other.last, d2) || other.near(l.first, d2) || other.near(l.last, d2) {
		return true
	}
	// Parallel segments and stationary contacts have already been covered.
	a, b := l.last.sub(l.first), other.last.sub(other.first)
	n := a.cross(b)
	n2 := n.dot(n)
	if n2 <= 1e-22 {
		return false
	}
	v := other.first.sub(l.first)
	x, y := v.cross(b).dot(n), v.cross(a).dot(n)
	if x <= 0 || x >= n2 || y <= 0 || y >= n2 {
		return false
	}
	s := v.dot(n)
	return s*s < d2*n2
}

func (z *sector) operationCoast(p *pilot, at axis3) operationLane {
	dir := p.face.turned(foldDirection(z.trackBetween(&p.ship, p.voyage.To, at), true)).vector()
	return operationLane{at, at.add(dir.mul(brakingSpan(p))), approachRadius(&p.ship)}
}

// The step owner holds the origin grid. Snapshot the site description under
// the ledger, release it, then inspect at most one other grid lock at a time.
// The world membership lock keeps the grid set stable. Do not wake an empty
// pocket, persist a seat or disclose a hidden pilot through a diversion.
func (z *sector) operationTraffic(to int, lanes []operationLane) []operationLane {
	point := func(at axis3, size float64) { lanes = append(lanes, operationLane{at, at, size}) }
	point(axis3{}, siteRadius(to))
	h := &z.world.hub
	h.Lock()
	v := h.Battles[reachKey(z.info.ID, to)]
	var a *operationPlan
	unstarted := false
	if v != nil {
		a = v.plan()
		unstarted = v.Start == 0
	}
	h.Unlock()
	if a != nil {
		point(operationGroundCenter(a.ID), float64(opGrounds[a.ID].radius)/1000)
		if unstarted {
			switch a.Rule {
			case "guard", "charge", "haul", "recover", "mine", "research":
				e := a.allyHull()
				point(axis3{e.X, e.Y, e.Z}, e.rim())
			}
		}
	}
	visit := func(q *sector) {
		if q == nil || (len(q.pilots) == 0 && q.info.Orbit != to) {
			return
		}
		if q != z {
			q.Lock()
			defer q.Unlock()
		}
		if q.info.Orbit == to {
			for _, e := range q.objects {
				if e.Docked || e.Kind == "player" || e == q.riftBeacon || e == q.linkNode || (q.battle != nil && e == q.battle.ground) {
					continue
				}
				if e.RimM > 0 {
					point(axis3{e.X, e.Y, e.Z}, e.rim())
				}
			}
			for _, p := range q.pilots {
				if p.Docked || p.crossing() || p.masked() {
					continue
				}
				at := p.position()
				end := at
				if p.Action == "idle" {
					end = at.add(p.velocity.mul(p.drive().tau))
				}
				lanes = append(lanes, operationLane{at, end, approachRadius(&p.ship)})
			}
			return
		}
		for _, p := range q.pilots {
			if p.crossing() && p.voyage.To == to {
				hub := radialAnchor(z.info.ID, to)
				at := p.destination(z.info.ID, q.info.Orbit, &hub)
				lanes = append(lanes, q.operationCoast(p, at))
			}
		}
	}
	root := &z.world.sectors[z.info.ID]
	visit(root)
	for _, q := range root.outer {
		visit(q)
	}
	for _, q := range root.deep {
		visit(q)
	}
	return lanes
}

// Retain the requested range measured between hull and beacon surfaces.
// Warp-to-zero may move out to the next clear shell. A manual stand-off
// can change bearing only. The seat becomes the flight's actual endpoint
// before departure, not a teleport when the destination is rendered.
func (z *sector) operationDrop(p *pilot) (*WingSeat, bool) {
	to := p.voyage.To
	hub := radialAnchor(z.info.ID, to)
	original := p.destination(z.info.ID, z.info.Orbit, &hub)
	var local [32]operationLane
	traffic := z.operationTraffic(to, local[:0])
	hull := approachRadius(&p.ship)
	r := max(original.length(), hull+siteRadius(to)+.08)
	if p.OrbitKM > 0 {
		r = float64(p.OrbitKM) + p.ship.rim() + siteRadius(to)
	}
	axis := original.direction()
	if axis == (axis3{}) {
		axis = axis3{x: 1}
	}
	side := normalTo(axis).direction()
	up := axis.cross(side)
	check := func(pt axis3) bool {
		if !fitsChart(z.info.ID, to, pt.x, pt.y, pt.z) {
			return false
		}
		lane := z.operationCoast(p, pt)
		for _, other := range traffic {
			if lane.meets(other) {
				return false
			}
		}
		return true
	}
	found := func(v axis3) (*WingSeat, bool) {
		return &WingSeat{Pilot: p.ID, X: v.x, Y: v.y, Z: v.z, ShiftM: int(math.Round(1000 * v.sub(original).length()))}, true
	}
	// The first pole points at the old pad. A small precomputed spherical
	// spiral fills successive shells, preserving the fleet's requested range
	// whenever physically possible. Work stays bounded at system capacity.
	for shell := 0; shell < 48; shell++ {
		if p.OrbitKM == 0 && r > opPayKM {
			return nil, false
		}
		if at := axis.mul(r); check(at) {
			return found(at)
		}
		for _, u := range operationDirections {
			d := axis.mul(u.x).add(side.mul(u.y)).add(up.mul(u.z))
			if at := d.mul(r); check(at) {
				return found(at)
			}
		}
		if p.OrbitKM > 0 {
			return nil, false
		}
		r += max(.96, hull+.15)
	}
	return nil, false
}

var operationDirections = func() (v [192]axis3) {
	for i := range v {
		u := 1 - (2*float64(i)+1)/float64(len(v))
		a, b := math.Sincos(float64(i) * math.Pi * (3 - math.Sqrt(5)))
		d := math.Sqrt(1 - u*u)
		v[i] = axis3{u, a * d, b * d}
	}
	return
}()
