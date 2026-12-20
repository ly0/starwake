package sim

import "math"

// Flight paths are shared by ship pilots and a station's own deck crew.
// Only the server selects a tube, computes the outward bearing and checks
// the exit. These are transient flight assignments, not extra owned items.
type launchRail struct {
	post int64
	tube int
	at   axis3
	exit axis3
}

func (z *sector) launchBase(p *pilot, post int64) *Entity {
	if post != 0 {
		if b := z.posts[post]; b != nil {
			return &b.Entity
		}
	}
	return &p.ship
}

func (z *sector) airHost(p *pilot, d *sortie) *Entity {
	return z.launchBase(p, d.post)
}

// The optical model extends beyond a single drone's central light. Reserve
// the radius of that model for traffic without changing weapon signatures.
func craftRadius(model int) float64 {
	if a := product(model); a != nil && a.Branch == "fighter" {
		return .082 + hullPadding
	}
	return .061 + hullPadding
}

func flightCenter(a *Entity) axis3 { return axis3{a.X, a.Y, a.Z} }

// A launch lock is surveyed in local hull coordinates. Convert it into
// grid axes on demand so the approach light turns with the carrier.
type flightLock struct{ origin, out axis3 }

// At a given range from the ship's centre, intersect the actual outward
// line with the safety sphere. A displaced lock is not a radial emitter.
// Keep the entire free-flying leg outside the protected hull.
func (l flightLock) marker(radius float64) axis3 {
	along := l.origin.dot(l.out)
	span := math.Sqrt(math.Max(0, radius*radius-l.origin.dot(l.origin)+along*along))
	return l.origin.add(l.out.mul(span - along))
}

func launchLock(p *pilot, host *Entity, tube, serial int) flightLock {
	if p == nil {
		// Station tubes are spread across the two sides of the service deck.
		// Departure keeps to its horizontal plane even at nonzero azimuth.
		nose := host.Face
		if !nose.valid() {
			nose = initialHeading
		}
		forward := nose.vector()
		side := axis3{z: 1}.cross(forward).direction()
		if side.length() < .5 {
			side = axis3{y: 1}
		}
		forward = side.cross(axis3{z: 1}).direction()
		yaw := float64((tube-1)/2-1) * .195
		if tube%2 == 0 {
			side = side.mul(-1)
		}
		return flightLock{out: side.add(forward.mul(yaw)).direction()}
	}
	if host == &p.ship && tube > 0 {
		if locks := carrierGalleries[p.Active]; tube <= len(locks) {
			f := locks[tube-1]
			forward, up, starboard := carrierAxes(p)
			grid := func(v axis3) axis3 {
				return forward.mul(v.x).add(up.mul(v.y)).add(starboard.mul(v.z))
			}
			return flightLock{grid(f.origin), grid(f.out).direction()}
		}
	}
	return flightLock{out: deckVector(p, host, tube, serial)}
}

func carrierAxes(p *pilot) (forward, up, starboard axis3) {
	nose := p.face
	if !nose.valid() {
		nose = initialHeading
	}
	forward = nose.vector()
	east, north := math.Sincos(float64(nose[0]) / angleSteps)
	starboard = axis3{north, -east, 0}
	up = starboard.cross(forward)
	return
}

func deckVector(p *pilot, host *Entity, tube, serial int) axis3 {
	if host != &p.ship {
		// Approach the operator's side of the installation, not a random
		// point on the other side of a nearly 300 km installation.
		out := separationVector(host, &p.ship).direction()
		along := out.cross(axis3{z: 1})
		if along.length() < .05 {
			along = out.cross(axis3{x: 1})
		}
		pitch := float64(tube) * 2.399963229728653
		lane := along.direction().mul(math.Cos(pitch)).add(out.cross(along.direction()).mul(math.Sin(pitch)))
		return out.mul(host.rim() + .65).add(lane.mul(1.4)).direction()
	}
	if tube == 0 {
		phase := float64(serial) * 2.4
		return (axis3{math.Cos(phase) * .75, math.Sin(phase) * .75, .4 * math.Cos(phase*.4)}).direction()
	}
	// Reserve the generic pattern for mixed-use hulls without a surveyed deck.
	forward, up, starboard := carrierAxes(p)
	switch tube {
	case 1:
		return forward.mul(.62).add(starboard).add(up.mul(.12)).direction()
	case 2:
		return forward.mul(.62).sub(starboard).add(up.mul(.12)).direction()
	case 3:
		return starboard.sub(forward.mul(.48)).sub(up.mul(.08)).direction()
	case 4:
		return starboard.mul(-1).sub(forward.mul(.48)).sub(up.mul(.08)).direction()
	default:
		return forward.add(up.mul(.3)).direction()
	}
}

func railAlternative(i, key int) axis3 {
	height := (float64(i)+.5)/32 - 1
	w := math.Sqrt(1 - height*height)
	s, c := math.Sincos((float64(i) + float64(key%60)) * 2.399963229728653)
	return axis3{w * c, w * s, height}
}

func (z *sector) planRail(p *pilot, u *airUnit, group []launchRail) (launchRail, bool) {
	v := product(u.Model)
	var rail launchRail
	if v != nil && v.Branch == "fighter" {
		if v.n("bay") == 1 {
			rail.post = z.commandPost
		}
		var busy uint32
		for _, d := range p.air {
			if d.post == rail.post {
				busy |= 1 << d.tube
			}
		}
		for _, d := range group {
			if d.post == rail.post {
				busy |= 1 << d.tube
			}
		}
		rail.tube = 1
		for busy&(1<<rail.tube) != 0 {
			rail.tube++
		}
	}
	return z.clearRail(p, u, group, z.launchBase(p, rail.post), rail)
}
func (z *sector) clearRail(p *pilot, u *airUnit, group []launchRail, home *Entity, rail launchRail) (launchRail, bool) {
	origin := flightCenter(home)
	flight := freeFlight{z.solid(), craftRadius(u.Model), z.limitKM()}
	admissible := func(at axis3) bool {
		if !flight.holds(at) || flight.body.occupied(at, flight.radius) {
			return false
		}
		if at.sub(origin).length() < approachRadius(home)+flight.radius {
			return false
		}
		if p != nil && home != &p.ship && at.sub(p.position()).length() < approachRadius(&p.ship)+flight.radius {
			return false
		}
		return true
	}
	if m := u.Moor; m != nil {
		// A previously abandoned squad remains at its recorded coordinates.
		// No launch teleport on relink, even for a nearby moving carrier.
		rail.at = axis3{m.Point[0], m.Point[1], m.Point[2]}
		if admissible(rail.at) {
			return rail, true
		}
		// Old saves can put the flight inside the former mother volume.
		// Other blocked links must not teleport a remote wing to the pilot.
		if rail.at.sub(origin).length() >= approachRadius(home)+flight.radius {
			return launchRail{}, false
		}
	}
	lock := launchLock(p, home, rail.tube, u.Serial)
	if u.Moor != nil {
		lock = flightLock{out: rail.at.sub(origin).direction()}
	}
	radius := approachRadius(home)
	gap := .65
	if rail.tube == 0 {
		rise := .4 * math.Cos(float64(u.Serial)*.96)
		gap = math.Hypot(.75, rise)
	}
	separated := func(at axis3) bool {
		for _, q := range group {
			if q.at.sub(at).length() < 2*flight.radius+.025 {
				return false
			}
		}
		for _, d := range z.patrols {
			if flightCenter(&d.Entity).sub(at).length() < craftRadius(d.Variant)+flight.radius+.025 {
				return false
			}
		}
		if p != nil {
			for _, d := range p.air {
				if flightCenter(&d.Entity).sub(at).length() < craftRadius(d.Variant)+flight.radius+.025 {
					return false
				}
			}
		}
		return true
	}
	// Sample the preferred ray first. At a world border or a blocked
	// launch shaft choose a free alternative rather than clipping the ship.
	for i := -1; i < 64; i++ {
		route := lock
		if i >= 0 {
			route = flightLock{out: railAlternative(i, u.Serial)}
		}
		station := origin.add(route.marker(radius + gap))
		if !admissible(station) || !separated(station) {
			continue
		}
		start := origin.add(route.marker(radius + flight.radius))
		if flight.body.cast(start, station.sub(start), flight.radius).hit() {
			continue
		}
		// An open rail can still point into a blind recess between two
		// galleries. Reserve the powered run-out and room for the normal
		// traffic pilot to turn. The ray starts on the lock axis, not at
		// the carrier's centre. An occupied lock keeps its tube number.
		if rail.tube > 0 && flight.body.model != nil {
			clear := station.add(route.out.mul(1.65))
			if !flight.holds(clear) || flight.body.cast(station, clear.sub(station), flight.radius+.16).hit() || flight.body.inPlating(station) {
				continue
			}
		}
		rail.at, rail.exit = station, route.out
		return rail, true
	}
	return launchRail{}, false
}
