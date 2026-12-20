package sim

import "math"

// The three protected volumes are the launch platform, the operator
// and the current target. Only one squadron entity moves per flight.
type deckSpace struct {
	bodies [3]*Entity
	hull   float64
}

func wingSpace(p *pilot, d *npc, host, aim *Entity) deckSpace {
	space := deckSpace{hull: craftRadius(d.Variant)}
	add := func(e *Entity) {
		if e == nil || e == &d.Entity {
			return
		}
		if e.RimM == 0 && e.Kind != "player" {
			return
		}
		for i, a := range space.bodies {
			if a == e {
				return
			}
			if a == nil {
				space.bodies[i] = e
				return
			}
		}
	}
	add(host)
	if p != nil {
		add(&p.ship)
	}
	add(aim)
	return space
}

// Advance from the current radial direction instead of chasing a clock
// on the far side of the hull. The tangent lead is in km, so a heavy
// squadron orbiting a Titan does not need an impossible angular velocity.
func circuitPoint(d *npc, aim *Entity, vel envelope, gap float64, frame uint64, key int) axis3 {
	body := flightCenter(aim)
	offset := float64(key) * 2.4
	if aim.RimM == 0 && aim.Kind != "player" {
		a := offset + float64(frame%210)*math.Pi/105
		return body.add(axis3{gap * math.Cos(a), gap * math.Sin(a), .28 * gap * math.Sin(a*2)})
	}
	radius := approachRadius(aim) + max(gap, craftRadius(d.Variant)+.08)
	axis := axis3{.32 * math.Cos(offset), .32 * math.Sin(offset), 1}.direction()
	out := separationVector(aim, &d.Entity).direction()
	tangent := axis.cross(out)
	if tangent.length() < 1e-5 {
		tangent = out.cross(axis3{x: 1})
	}
	lead := min(vel.limit*.84, radius*(math.Pi/21)) * vel.tau
	return body.add(out.mul(radius)).add(tangent.direction().mul(lead))
}

// Deflect the waypoint into the local tangent half-space if the straight
// chord would cut through a protected hull's bounding sphere. The
// existing helm still handles inertia, speed limits, actual port metal
// and the sector boundary.
func (s deckSpace) waypoint(start, goal axis3) axis3 {
	for _, e := range s.bodies {
		if e == nil {
			break
		}
		center := flightCenter(e)
		radius := approachRadius(e) + s.hull + .025
		nearest := segmentPoint(center, start, goal)
		if nearest.sub(center).length() >= radius {
			continue
		}
		normal := start.sub(center).direction()
		delta := goal.sub(start)
		along := delta.dot(normal)
		if along >= 0 {
			continue
		}
		tangent := delta.sub(normal.mul(along))
		if tangent.length() < 1e-6 {
			tangent = normal.cross(axis3{z: 1})
		}
		if tangent.length() < 1e-6 {
			tangent = normal.cross(axis3{y: 1})
		}
		goal = center.add(normal.mul(radius + .16)).add(tangent.direction().mul(max(.4, radius)))
	}
	return goal
}

// At high boost the braking arc may still enter a volume despite a
// clear waypoint. Clip the swept motion to the tangent plane at entry.
// A craft cannot pass through both sides in one tick. Keep the tangential
// velocity so it can move around the obstruction on the next tick.
func (s deckSpace) sweep(d *npc, f freeFlight, start axis3) {
	end := flightCenter(&d.Entity)
	for _, b := range s.bodies {
		if b == nil {
			break
		}
		center := flightCenter(b)
		radius := approachRadius(b) + s.hull
		foot := segmentPoint(center, start, end).sub(center)
		if foot.dot(foot) >= radius*radius {
			continue
		}
		u := start.sub(center)
		normal := u.direction()
		v := end.sub(start)
		if length := v.length(); length > 1e-9 && u.dot(u) > radius*radius {
			dir := v.mul(1 / length)
			along := -u.dot(dir)
			entry := along - math.Sqrt(max(0, along*along-u.dot(u)+radius*radius))
			normal = u.add(dir.mul(max(0, entry))).direction()
		}
		// A moving deck may have swept over a stationary craft. Resolve
		// only its overlap. Never teleport the ship itself.
		correction := radius + .0001 - end.sub(center).dot(normal)
		// The platform advanced before the squad did. If the squad has
		// already flown out under its own power, never pull it back.
		if correction <= 0 {
			continue
		}
		point := end.add(normal.mul(correction))
		clear := func(q axis3) bool { return f.holds(q) && !f.body.cast(start, q.sub(start), f.radius).hit() }
		if !clear(point) {
			point = center.add(u.direction().mul(radius + .0001))
			if !clear(point) {
				point = start
			}
		}
		d.X, d.Y, d.Z = point.x, point.y, point.z
		d.helm.velocity = d.helm.velocity.sub(normal.mul(min(0, d.helm.velocity.dot(normal))))
		d.helm.burn = manoeuvre{}
		d.helm.lane = nil
		end = point
	}
}

// The ordinary traffic planner reserves an extra bend margin. After a
// grazing contact that margin can include the start of every possible
// bend. First fly clear of the wall under power, using the actual hull
// radius for the outward leg. Prefer an exit with line of sight to the
// next waypoint. Never cut through the launch ship to reach one.
func (s deckSpace) unpin(f freeFlight, start, goal axis3) *trafficLane {
	if !f.body.cast(start, goal.sub(start), f.radius).hit() {
		return nil
	}
	clear := func(end axis3) bool {
		if !f.holds(end) || f.body.occupied(end, f.radius+.16) {
			return false
		}
		for _, e := range s.bodies {
			if e == nil {
				break
			}
			centre := flightCenter(e)
			if segmentPoint(centre, start, end).sub(centre).length() < approachRadius(e)+s.hull-1e-7 {
				return false
			}
		}
		return !f.body.cast(start, end.sub(start), f.radius).hit()
	}
	best := math.Inf(1)
	var via axis3
	for _, r := range [...]float64{.48, 1.05, 2.2, 4.8} {
		if r >= best {
			break
		}
		for i := 0; i < 64; i++ {
			point := start.add(railAlternative(i, 0).mul(r))
			length := r + goal.sub(point).length()
			if length >= best || !clear(point) {
				continue
			}
			if f.body.cast(point, goal.sub(point), f.radius+.15).hit() {
				length += 10
			}
			if length < best {
				via, best = point, length
			}
		}
		if best < 10 {
			break
		}
	}
	if math.IsInf(best, 1) {
		return nil
	}
	return &trafficLane{via: via, bend: true}
}

func (z *sector) steerFlight(p *pilot, d *npc, home, aim *Entity, vel envelope, goal axis3) {
	start := flightCenter(&d.Entity)
	space := wingSpace(p, d, home, aim)
	q := space.waypoint(start, goal)
	if d.helm.lights&glanced != 0 && d.helm.lane == nil {
		d.helm.lane = space.unpin(z.trafficSpace(&d.Entity), start, q)
	}
	waypoint := Entity{X: z.clamp(q.x), Y: z.clamp(q.y), Z: z.clamp(q.z)}
	z.follow(d, &waypoint, vel, 0)
	space.sweep(d, z.trafficSpace(&d.Entity), start)
}
