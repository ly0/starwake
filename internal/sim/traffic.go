package sim

import (
	"math"
	"strings"
)

// Physical model order follows the non-player hulls in web/vessels.js.
// Hull class controls response, while the *visible* hull determines clearance.
func trafficHull(a *Entity) int {
	switch a.Kind {
	case "warden":
		return 0
	case "guard":
		switch a.Flag {
		case "sentry":
			return 11
		case "marshal":
			return 12
		case "police":
			return 13
		}
		return 1
	case "trader":
		switch a.Variant {
		case 2:
			return 8
		case 3:
			return 9
		case rescueVariant:
			return 10
		case portWorker:
			if job := portJob(a); job != nil {
				return job.model - 8
			}
		}
		return 2
	case "pirate":
		if a.Variant == 2 || a.ID == "p2" || strings.HasSuffix(a.ID, "-p2") {
			return 4
		}
		return 3
	case "raider":
		switch a.Variant {
		case 2:
			return 6
		case 3:
			return 7
		}
		return 5
	}
	return 0
}
func (z *sector) trafficSpace(a *Entity) freeFlight {
	if a.Livery == opLivery && a.RimM > 0 {
		return freeFlight{z.solid(), a.rim() + hullPadding, z.limitKM()}
	}
	if a.Kind == "drone" {
		return freeFlight{z.solid(), craftRadius(a.Variant), z.limitKM()}
	}
	return freeFlight{z.solid(), portLibrary().traffic[trafficHull(a)] + hullPadding, z.limitKM()}
}

// Factories choose offsets relative to the docking light, but the gantries
// vary by port model. Fix an obstructed spawn and its respawn atomically.
func (z *sector) clearCrew() {
	for i := range z.crew {
		a := &z.crew[i]
		if a.HP <= 0 {
			continue
		}
		f := z.trafficSpace(&a.Entity)
		if f.body.model == nil {
			return
		}
		if a.Kind == "guard" && z.port.Kind == "station" {
			q := z.watchPoint(&z.port, 5*float64(z.info.ID))
			a.X, a.Y, a.Z = q.X, q.Y, q.Z
			a.home = a.Entity
		}
		f.radius += .024
		// A visiting patrol uses the entire 2 km circuit after a reset.
		// Keep the circle outside the structure, including its home point.
		if a.Kind == "pirate" && z.port.Kind == "station" {
			f.radius += 2.1
		}
		if q, changed := f.checkedFix(axis3{a.X, a.Y, a.Z}); changed {
			a.X, a.Y, a.Z = q.x, q.y, q.z
			a.home = a.Entity
		}
	}
}

// Static service trips reuse an exact approach until the target changes.
// A moving mark may use a temporary bend but never caches its final bearing.
type trafficLane struct {
	center, stop, via axis3
	reach             float64
	bend              bool
	second, third     *axis3
	orders            []axis3
}

// Two deep recesses on opposite sides of a port can hide both ends from
// a single pair of turns. In that case find one clear exit per endpoint
// and connect those exits outside the station. This service is limited to
// static destinations, so the pilot and its clock can plan the same stops.
func (f freeFlight) outerPassage(start, end axis3) (axis3, axis3, axis3, bool) {
	var zero axis3
	if f.body.model == nil || f.body.model.reach <= 10 || !f.holds(start) || !f.holds(end) || start.sub(end).length() < .001 {
		return zero, zero, zero, false
	}
	center := f.body.center
	// A grazing approach can start closer to a side wall than the
	// discretionary 12 m for cornering. Keep the padded hull in every
	// check. There is no rounded turn here, all three corners are stops.
	for _, margin := range [...]float64{trafficTurnReserve, .005, .001, 0} {
		r := f.radius + margin
		exterior := math.Sqrt2 * (f.body.model.reach + r + .02)
		clear := func(a, b axis3) bool {
			return f.holds(b) && !f.body.cast(a, b.sub(a), r).hit()
		}
		exit := func(p, other axis3) (axis3, bool) {
			from := p.sub(center)
			if f.body.occupied(p, r) {
				return zero, false
			}
			for i := -2; i < 64; i++ {
				dir := from.direction()
				if i == -1 {
					dir = p.sub(other).direction()
				} else if i >= 0 {
					dir = railAlternative(i, 0)
				}
				// Intersect an outward ray with the exterior sphere.
				// If already outside, keep the new stop distinct.
				gap := exterior*exterior - from.dot(from)
				projection := dir.dot(from)
				step := .5
				if gap > 0 {
					step = math.Max(step, math.Sqrt(projection*projection+gap)-projection)
				} else if projection < 0 {
					continue
				}
				q := p.add(dir.mul(step))
				if clear(p, q) {
					return q, true
				}
			}
			return zero, false
		}
		a, ok := exit(start, end)
		if !ok {
			continue
		}
		b, ok := exit(end, start)
		if !ok {
			continue
		}
		// Bisect the arc so each of the two exterior chords spans at
		// most a quarter turn. Verify both with the exact mesh too.
		u, v := a.sub(center).direction(), b.sub(center).direction()
		bisector := u.add(v)
		if bisector.length() < 1e-8 {
			bisector = normalTo(u)
		}
		mid := center.add(bisector.direction().mul(exterior))
		if mid.sub(a).length() < .25 || mid.sub(b).length() < .25 {
			mid = center.add(u.add(normalTo(u).direction()).direction().mul(exterior))
		}
		if clear(a, mid) && clear(b, mid) {
			return a, mid, b, true
		}
	}
	return zero, zero, zero, false
}

const trafficTurnReserve = .012

func (f freeFlight) serviceLane(pos, center axis3, r float64) *trafficLane {
	plan := &trafficLane{center: center, stop: center, reach: r}
	hull := f
	f.radius += trafficTurnReserve
	arm := pos.sub(center)
	if r > 0 && arm.length() > r {
		plan.stop = center.add(f.standOff(pos, center, arm.direction(), r))
	} else if arm.length() <= r {
		plan.stop = pos
	}
	plan.via, plan.bend = f.bend(pos, plan.stop)
	if !plan.bend && f.body.model != nil && f.body.model.reach > 10 && f.body.cast(pos, plan.stop.sub(pos), f.radius).hit() {
		if a, b, ok := f.clearFlank(pos, plan.stop); ok {
			plan.via, plan.second, plan.bend = a, &b, true
		} else if a, b, c, ok := hull.outerPassage(pos, plan.stop); ok {
			plan.via, plan.second, plan.third, plan.bend = a, &b, &c, true
		}
	}
	return plan
}

func (z *sector) guideBerth(h *npcHelm, a, b *Entity, m envelope, r float64) (float64, bool) {
	m = z.slowNPC(a, m)
	f := z.trafficSpace(a)
	if f.body.model == nil {
		return h.land(f, a, b, m, r)
	}
	key := axis3{b.X, b.Y, b.Z}
	l := h.lane
	if l == nil || l.center != key || l.reach != r {
		start := axis3{a.X, a.Y, a.Z}
		l = f.serviceLane(start, key, r)
		if l.bend && l.second == nil && h.velocity == (axis3{}) {
			l.orders = f.roundBend(m, start, l.via, l.stop)
		}
		h.lane = l
	}
	if len(l.orders) > 0 {
		order := l.orders[0]
		l.orders = l.orders[1:]
		moved := h.advance(f, a, m, order)
		if h.lights&glanced != 0 {
			z.fresh = true
			return moved, false
		}
		if len(l.orders) > 0 {
			return moved, false
		}
		h.lane = nil
		if l.stop.sub(axis3{a.X, a.Y, a.Z}).length() < 1e-8 && h.velocity.length() < 1e-8 {
			*h = npcHelm{}
			a.X, a.Y, a.Z = l.stop.x, l.stop.y, l.stop.z
			return moved, true
		}
		return moved, false
	}
	q := l.stop
	if l.bend {
		q = l.via
	}
	moved, done := h.land(f, a, &Entity{X: q.x, Y: q.y, Z: q.z}, m, 0)
	if h.lights&glanced != 0 {
		z.fresh = true
	}
	if done && l.bend {
		if l.second != nil {
			l.via, l.second, l.third = *l.second, l.third, nil
		} else {
			l.bend = false
		}
		h.lane = l
		return moved, false
	}
	return moved, done && distance(a, b) <= r+1e-8
}

func (h *npcHelm) track(f freeFlight, a *Entity, m envelope, target axis3) float64 {
	if f.body.model != nil {
		pos := axis3{a.X, a.Y, a.Z}
		if h.lane == nil {
			guide := f
			guide.radius += .15
			if q, ok := guide.bend(pos, pos.add(target)); ok {
				h.lane = &trafficLane{via: q, bend: true}
			} else if guide.body.model.reach > 10 && guide.body.cast(pos, target, guide.radius).hit() && !guide.body.occupied(pos, guide.radius) {
				// Only commit the first turn. Reacquire a moving target
				// once the vessel reaches the flank of the station.
				if q, _, ok := guide.clearFlank(pos, pos.add(target)); ok {
					h.lane = &trafficLane{via: q, bend: true}
				}
			}
		}
		if h.lane != nil {
			q := h.lane.via
			moved, _ := h.land(f, a, &Entity{X: q.x, Y: q.y, Z: q.z}, m, 0)
			return moved
		}
	}
	desired := target.mul(2.4 / m.tau).sub(h.velocity.mul(1.4))
	h.burn = manoeuvre{}
	return h.advance(f, a, m, desired)
}

// Estimate exactly the ordered legs that the boat will fly, including
// the deceleration to rest at each turn. Called only while stationary.
func (z *sector) launchTicks(b *pilotBoat, to *Entity, m envelope, r float64) int {
	p := axis3{b.X, b.Y, b.Z}
	q := axis3{to.X, to.Y, to.Z}
	lane := z.trafficSpace(&b.Entity).serviceLane(p, q, r)
	if lane.bend {
		if lane.second != nil {
			// Include each full stop, including the outer chord if present.
			ticks := m.arrivalTicks(p.sub(lane.via).length()) + m.arrivalTicks(lane.via.sub(*lane.second).length())
			last := *lane.second
			if lane.third != nil {
				ticks += m.arrivalTicks(last.sub(*lane.third).length())
				last = *lane.third
			}
			return ticks + m.arrivalTicks(last.sub(lane.stop).length())
		}
		if turn := z.trafficSpace(&b.Entity).roundBend(m, p, lane.via, lane.stop); len(turn) > 0 {
			return len(turn)
		}
		return m.arrivalTicks(p.sub(lane.via).length()) + m.arrivalTicks(lane.stop.sub(lane.via).length())
	}
	return m.arrivalTicks(p.sub(lane.stop).length())
}

// A stationary route is two rest-to-rest legs. Superpose the final
// counter-thrust of the first with the first burn of the second.
// The drive equation is linear, so this rounds the turn and preserves
// both the exact endpoint and terminal velocity. Reject any overlap
// that would saturate the engine or graze the quay. A tight passage
// can still be flown by stopping at the intermediate point.
func (f freeFlight) roundBend(m envelope, p, via, end axis3) []axis3 {
	a, brakes := m.legOrders(via.sub(p))
	b, _ := m.legOrders(end.sub(via))
	if len(a) == 0 || len(b) == 0 {
		return nil
	}
	f.radius += .006
trials:
	for overlap := min(brakes, len(b)-1); overlap > 0; overlap-- {
		j := len(a) - overlap
		for k := 0; k < overlap; k++ {
			if a[j+k].add(b[k]).length() > m.limit*(1+1e-12) {
				continue trials
			}
		}
		pos, v := p, axis3{}
		for n := 0; n < j+len(b); n++ {
			u := axis3{}
			if n < len(a) {
				u = a[n]
			}
			if n >= j {
				u = u.add(b[n-j])
			}
			step := f.step(pos, v, m, u)
			if step.contacts != 0 || step.edge {
				continue trials
			}
			pos, v = step.pos, step.v
		}
		if pos.sub(end).length() > 1e-8 || v.length() > 1e-8 {
			continue
		}
		for k := 0; k < overlap; k++ {
			b[k] = b[k].add(a[j+k])
		}
		return append(a[:j], b...)
	}
	return nil
}

func (m envelope) legOrders(d axis3) ([]axis3, int) {
	n := m.arrivalTicks(d.length())
	if n < 2 {
		return nil, 0
	}
	path := make([]axis3, n)
	var pos, v axis3
	var burn manoeuvre
	for k := range path {
		path[k] = burn.order(m, d, pos, v)
		if burn.reverse > 0 && burn.push == 0 {
			for j := k + 1; j < n; j++ {
				path[j] = burn.brake
			}
			return path, burn.reverse
		}
		dp, nv := m.advance(v, path[k], flightStep)
		pos, v = pos.add(dp), nv
	}
	return nil, 0
}
