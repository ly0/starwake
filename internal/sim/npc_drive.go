package sim

import "math"

// The local NPC is a persistent mover, not a succession of client-side
// positions. The hull determines response; the task determines commanded
// cruise speed. Scheduled inter-system lines have a separate ephemeris.
type npcHelm struct {
	lights   int32
	velocity axis3
	burn     manoeuvre
	lane     *trafficLane
	touch    [3]int16
}

func npcDrive(class int, speed float64) envelope {
	hull := codex.Hulls[class].Drive
	return envelope{speed / 1000, float64(hull.Mass) * hull.Inertia * 1e-6}
}

// Plan arrival of a launch which departs from rest. x+tau*v advances
// linearly until within one stopping arc of the target.
func (m envelope) arrivalTicks(km float64) int {
	if km < 1e-8 {
		return 0
	}
	cruise := max(0, int(math.Ceil((km/m.limit-m.tau-flightStep)/flightStep-1e-10)))
	dp, v := m.advance(axis3{}, axis3{x: m.limit}, float64(cruise)*flightStep)
	b := m.rendezvous(axis3{x: km}.sub(dp), v)
	return cruise + b.push + b.reverse
}

func (h *npcHelm) advance(f freeFlight, a *Entity, m envelope, order axis3) float64 {
	old := axis3{a.X, a.Y, a.Z}
	leg := f.step(old, h.velocity, m, order)
	a.X, a.Y, a.Z = leg.pos.x, leg.pos.y, leg.pos.z
	h.velocity = leg.v
	h.lights = exhaust(order, m.limit)
	if leg.contacts > 0 {
		h.lights = glanced
		h.touch = [3]int16{int16(math.Round(leg.first.x * 100)), int16(math.Round(leg.first.y * 100)), int16(math.Round(leg.first.z * 100))}
		h.burn, h.lane = manoeuvre{}, nil
	}
	movement := axis3{a.X, a.Y, a.Z}.sub(old)
	if movement.length() > .00001 {
		a.Face = a.Face.turned(movement)
	}
	return movement.length()
}

// Follow to an exact stop. Used for cargo, mining and rendezvous waypoints.
// Keep the chosen stopping point stable while the goal remains stationary.
func (h *npcHelm) berth(a, b *Entity, m envelope, radius float64) (float64, bool) {
	return h.land(freeFlight{}, a, b, m, radius)
}

func (h *npcHelm) land(f freeFlight, a, b *Entity, m envelope, radius float64) (float64, bool) {
	pos := axis3{a.X, a.Y, a.Z}
	d := separationVector(a, b)
	if d.length() <= radius+1e-8 && h.velocity.length() < 1e-8 {
		*h = npcHelm{}
		return 0, true
	}
	end := axis3{b.X, b.Y, b.Z}
	if radius > 0 {
		// Preserve the bearing through the braking arc.
		if h.burn.mode == m && h.burn.push+h.burn.reverse > 0 && math.Abs(h.burn.end.sub(end).length()-radius) < 1e-7 {
			end = h.burn.end
		} else {
			end = end.sub(d.direction().mul(min(d.length(), radius)))
		}
	}
	end = axis3{f.clip(end.x), f.clip(end.y), f.clip(end.z)}
	order := h.burn.order(m, end, pos, h.velocity)
	moved := h.advance(f, a, m, order)
	if end.sub(axis3{a.X, a.Y, a.Z}).length() < 1e-8 && h.velocity.length() < 1e-8 {
		a.X, a.Y, a.Z = end.x, end.y, end.z
		*h = npcHelm{}
		return moved, true
	}
	return moved, false
}

// Moving marks are updated each simulation tick. Preserve momentum
// across patrol and pursuit orders and reserve space for braking.
func (z *sector) follow(a *npc, b *Entity, m envelope, radius float64) (float64, bool) {
	h := &a.helm
	m = z.slowNPC(&a.Entity, z.windDrive(&a.Entity, m))
	d := separationVector(&a.Entity, b)
	f := z.trafficSpace(&a.Entity)
	// Weapon and recall ranges are hull-to-hull. Aiming six kilometres
	// from a titan's centre can put a pursuer inside its collision sphere.
	// Reserve the real radii and back out of a closing encounter. Waypoints
	// without a physical target still use the original centre coordinate.
	stop := min(d.length(), .86*radius)
	if radius > 0 && b.Kind == "player" && b.RimM > 0 {
		edge := approachRadius(b) + max(a.rim(), f.radius)
		stop = max(edge+min(.15, .5*radius), min(d.length(), b.rim()+a.rim()+.86*radius))
	}
	target := d.sub(d.direction().mul(stop))
	moved := h.track(f, &a.Entity, m, target)
	if h.lights&glanced != 0 {
		z.fresh = true
	}
	return moved, distance(&a.Entity, b) <= radius+1e-8
}
