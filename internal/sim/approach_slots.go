package sim

import (
	"errors"
	"fmt"
	"math"
)

var errApproachBusy = errors.New("出口航道繁忙，未扣除折航能量，请稍后再试")

func (q WingSeat) point() axis3 { return axis3{q.X, q.Y, q.Z} }

func (q WingSeat) notice() string {
	if q.ShiftM == 0 {
		return ""
	}
	return fmt.Sprintf(" · 落点避让 %d m", q.ShiftM)
}

// A reservation IS the endpoint of the committed flight. Recover claims
// directly from live transits so leaving mid-flight cannot strand a slot.
// Never wake a destination to read its traffic.
//
// Called only in Step or a committing CheckWing, under World.step and the
// membership read lock. One worker owns all grids of a star. It may take
// one additional grid mutex of that star at a time to read concurrent
// command state, never while holding the exchange lock. Commands and
// readers do not take a second grid lock.
// A warp exit has momentum. Reserve the whole natural braking segment,
// not just the first point on the sphere. For two radii a,b and unit
// directions u,v: |a*u-b*v|² = (a-b)² + a*b*|u-v|². Both terms have
// simple lower bounds for any two independently timed braking runs.
type arrivalHull struct {
	direction axis3
	radius    float64
	lo, hi    float64
}

func brakingSpan(p *pilot) float64 {
	if p == nil {
		return 0
	}
	exit := min(100., float64(p.stats.Drive.Cruise)/2)
	if p.Inbound != nil {
		exit = p.Inbound.Exit
	}
	return exit / 1000 * p.stats.Drive.cruise(false).tau
}

func (q arrivalHull) clearOf(dir axis3, lo, hi, own float64) bool {
	d := dir.sub(q.direction)
	radial := max(0., q.lo-hi, lo-q.hi)
	gap := max(receivingGap, own+q.radius+.06)
	return radial*radial+lo*q.lo*d.dot(d) >= gap*gap
}

func (z *sector) approachTraffic(to int, hub *Entity, radius, own, drift float64, traffic []arrivalHull) []arrivalHull {
	if z.world == nil || z.info.ID >= len(z.world.sectors) {
		return traffic
	}
	root := &z.world.sectors[z.info.ID]
	center := axis3{hub.X, hub.Y, hub.Z}
	check := func(v axis3, hull *Entity, run float64) {
		size := approachRadius(hull)
		gap := max(receivingGap, own+size+.06)
		r := v.sub(center)
		hi := r.length()
		lo := max(0., hi-run)
		if hi >= radius-drift-gap && lo <= radius+gap {
			traffic = append(traffic, arrivalHull{r.direction(), size, lo, hi})
		}
	}
	read := func(q *sector) {
		if q == nil || (len(q.pilots) == 0 && q.info.Orbit != to) {
			return
		}
		if q != z {
			q.Lock()
			defer q.Unlock()
		}
		if q.info.Orbit == to {
			for _, e := range q.objects {
				if e.Docked {
					continue
				}
				switch e.Kind {
				case "player":
					if a := q.players[e.ID]; a != nil && (a.masked() || a.crossing()) {
						continue
					}
				case "pirate", "trader", "guard":
				default:
					continue
				}
				span := 0.
				if p := q.players[e.ID]; p != nil && p.Action == "idle" && p.velocity != (axis3{}) {
					span = p.drive().tau * p.velocity.length()
				}
				check(axis3{e.X, e.Y, e.Z}, e, span)
			}
			return
		}
		for _, p := range q.pilots {
			if p.crossing() && p.voyage.To == to {
				check(p.destination(z.info.ID, q.info.Orbit, hub), &p.ship, brakingSpan(p))
				if p.launch != nil && p.Wing != nil && p.Wing == p.launch.group {
					check(p.Wing.Seats[1].point(), &p.launch.Entity, 0)
				}
			}
		}
	}
	read(root)
	for _, q := range root.outer {
		read(q)
	}
	for _, q := range root.deep {
		read(q)
	}
	return traffic
}

// Spherical spiral, starting on the traffic side. cos and sin express
// the rotation from the original centre, not new polar angles per hull.
var approachTurns = func() (out [4096]struct{ cos, sin, x, y float64 }) {
	for i := range out {
		c := 1 - (2*float64(i)+1)/float64(len(out))
		s, t := math.Sincos(float64(i) * math.Pi * (3 - math.Sqrt(5)))
		out[i].cos, out[i].sin, out[i].x, out[i].y = c, math.Sqrt(1-c*c), t, s
	}
	return
}()

// Rotate all seats rigidly around the beacon before the first ship
// commits. Preserve radii, pairwise separation and the launch's two
// distinct tracks. No corrections to the last sample at transfer.
func (z *sector) fitApproach(to int, seats []WingSeat, guide *pilot) bool {
	hub := radialAnchor(z.info.ID, to)
	h := axis3{hub.X, hub.Y, hub.Z}
	radius := seats[0].point().sub(h).length()
	var sizes [FleetLimit]float64
	var own, drift float64
	for i, seat := range seats {
		sizes[i] = padKM
		if p := z.players[seat.Pilot]; p != nil {
			sizes[i] = approachRadius(&p.ship)
			drift = max(drift, brakingSpan(p))
		}
		own = max(own, sizes[i])
	}
	var nearby [2*SectorLimit + 8]arrivalHull
	traffic := z.approachTraffic(to, &hub, radius, own, drift, nearby[:0])
	clearAt := func(v axis3, own float64) bool {
		d := v.sub(h)
		hi := d.length()
		lo := max(0., hi-drift)
		dir := d.direction()
		for _, q := range traffic {
			if !q.clearOf(dir, lo, hi, own) {
				return false
			}
		}
		return true
	}
	blocked := false
	for i, seat := range seats {
		if !clearAt(seat.point(), sizes[i]) {
			blocked = true
			break
		}
	}
	if !blocked {
		return true
	}

	axis := axis3{-h.x, -h.y, 0}.direction()
	if len(seats) == 1 {
		axis = seats[0].point().sub(h).direction()
	}
	side := normalTo(axis).direction()
	up := axis.cross(side)
	var base, trial [FleetLimit]axis3
	station := hasStation(z.info.ID, to)
	var body structure
	if station {
		near := hub
		near.Variant = codex.Sectors[z.info.ID%len(codex.Sectors)].PortClass
		body = portBody(z.info.ID, to, &near)
	}
	for k, q := range seats {
		base[k] = q.point().sub(h)
	}
	minimum := 1.35
	if guide != nil {
		a := z.trackBetween(&guide.ship, to, seats[0].point())
		b := z.trackBetween(&guide.launch.Entity, to, seats[1].point())
		minimum = min(minimum, launchClearance(a, b)-1e-4)
	}
	// A minimum-rotation swing is sufficient in ordinary traffic. If
	// the port is heavily occupied, allow a roll around the radial axis.
	for _, roll := range [...]float64{0, 1.2, -1.2, 2.4, -2.4} {
		if roll != 0 && len(seats) == 1 {
			break
		}
		s, c := math.Sincos(roll)
		var rotated [FleetLimit]axis3
		for i, v := range base[:len(seats)] {
			rotated[i] = v.mul(c).add(axis.cross(v).mul(s)).add(axis.mul(axis.dot(v) * (1 - c)))
		}
	next:
		for _, turn := range &approachTurns {
			t := side.mul(turn.x).add(up.mul(turn.y))
			for i, v := range rotated[:len(seats)] {
				a, b := v.dot(axis), v.dot(t)
				r := v.add(axis.mul(a*(turn.cos-1) - b*turn.sin)).add(t.mul(b*(turn.cos-1) + a*turn.sin))
				if station && body.clearRay(h, h.add(r), r.length(), sizes[i]+.012).sub(h.add(r)).length() > 1e-8 {
					continue next
				}
				pt := h.add(r)
				// Keep a close manual insertion clear of the actual ring even
				// when it had to be displaced to make room for another ship.
				if !station && radius < 3 {
					pt = servedPoint(z.info.ID, to, &hub, pt, radius)
				}
				if !clearAt(pt, sizes[i]) {
					continue next
				}
				trial[i] = pt
			}
			if guide != nil {
				a := z.trackBetween(&guide.ship, to, trial[0])
				b := z.trackBetween(&guide.launch.Entity, to, trial[1])
				if launchClearance(a, b) < minimum {
					continue
				}
			}
			for i, q := range seats {
				p := trial[i]
				seats[i] = WingSeat{Pilot: q.Pilot, X: p.x, Y: p.y, Z: p.z, ShiftM: int(math.Round(1000 * p.sub(q.point()).length()))}
			}
			return true
		}
	}
	return false
}

// A manual range, a side selection or a saved coordinate is a firm order.
// Only ordinary arrivals at public installations can be re-assigned.
func (z *sector) chooseDrop(p *pilot) (*WingSeat, bool) {
	to := p.voyage.To
	if (farKind(to) == operationField || farKind(to) == controlSite) && p.Fix == nil {
		return z.operationDrop(p)
	}
	scheduled := p.voyage.After == "jump" && (p.GateMode == "auto" || p.GateMode == "manual")
	if p.Fix != nil || !validOrbit(z.info.ID, to) ||
		(!hasStation(z.info.ID, to) && exitAt(z.info.ID, to) < 0) {
		return nil, true
	}
	firm := p.OrbitKM != 0 && !scheduled || p.Lane != 0
	if firm && p.ship.RimM == 0 {
		return nil, true
	}
	hub := radialAnchor(z.info.ID, to)
	pt := p.destination(z.info.ID, z.info.Orbit, &hub)
	seats := [1]WingSeat{{Pilot: p.ID, X: pt.x, Y: pt.y, Z: pt.z}}
	if !firm && !z.fitApproach(to, seats[:], nil) {
		return nil, false
	}
	// Even without a traffic diversion a large hull has its own arrival
	// radius and may require a different clear ray. Publish this endpoint
	// to the owner with zero ShiftM so the lens and course meet the ship.
	if seats[0].ShiftM == 0 && p.ship.RimM == 0 {
		return nil, true
	}
	return &seats[0], true
}

// Keep the close chevron for light traffic. Above its clearance, the
// vertices of a regular icosahedron provide twelve equally safe pads.
// Opposite pairs leave the largest separation for two-ship convoys.
func (z *sector) spaceWing(to int, seats []WingSeat) {
	var largest float64
	for _, s := range seats {
		if p := z.players[s.Pilot]; p != nil {
			largest = max(largest, p.ship.rim())
		}
	}
	if largest == 0 {
		return
	}
	hub := radialAnchor(z.info.ID, to)
	h := axis3{hub.X, hub.Y, hub.Z}
	r := gateDropKM + hub.rim() + largest
	spread := largest > .51
	if spread {
		r = max(r, 2.18*largest+.53, 9.1+largest)
	}
	const phi = 1.618033988749895
	dirs := [...]axis3{
		{-1, phi, 0}, {1, -phi, 0}, {-1, -phi, 0}, {1, phi, 0},
		{0, -1, phi}, {0, 1, -phi}, {0, -1, -phi}, {0, 1, phi},
		{phi, 0, -1}, {-phi, 0, 1}, {phi, 0, 1}, {-phi, 0, -1},
	}
	for i, s := range seats {
		u := s.point().sub(h).direction()
		if spread {
			u = dirs[i].direction()
		}
		a := h.add(u.mul(r))
		seats[i] = WingSeat{Pilot: s.Pilot, X: a.x, Y: a.y, Z: a.z, ShiftM: int(math.Round(1000 * a.sub(s.point()).length()))}
	}
}
