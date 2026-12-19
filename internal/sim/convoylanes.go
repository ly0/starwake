package sim

import "math"

func (w waypoint) point() axis3 { return axis3{w.X, w.Y, w.Z} }

// The freighter and its formation now fly around metal at the actual
// installation. A turn is a normal inertial rendezvous, not a mission
// checkpoint, and must never advance a defence wave or pay a reward.
func (z *sector) plotConvoy(c *escortRoute) bool {
	f := freeFlight{z.solid(), padKM, z.limitKM()}
	// The authored loop is relative to the first station, with its
	// outbound leg at a bearing of 152 degrees. Use each station's
	// local bearing and mirror the loop to face its actual freight buoy.
	s, co := math.Sincos(stationYaw(&z.port))
	n, tangent := axis3{s, -co, 0}, axis3{co, s, 0}
	hub := flightCenter(&z.port)
	if flightCenter(&z.gate).sub(hub).dot(tangent) < 0 {
		tangent = tangent.mul(-1)
	}
	s, co = math.Sincos(28 * math.Pi / 180)
	for _, index := range [...]int{1, 2, 4} {
		point := &c.Path[index]
		arm := point.point().sub(c.Path[0].point())
		at := hub.add(n.mul(-co*arm.x + s*arm.y)).add(tangent.mul(s*arm.x + co*arm.y))
		point.X, point.Y = at.x, at.y
	}
	c.Path[0] = waypoint{Name: z.port.Name, X: z.port.X, Y: z.port.Y}
	c.Path[3] = waypoint{Name: z.gate.Name, X: z.gate.X, Y: z.gate.Y}
	c.Path[5] = c.Path[0]
	c.length = 0
	for j := 1; j < len(c.Path); j++ {
		dest := &c.Path[j]
		a := c.Path[j-1].point()
		b, adjusted := f.checkedFix(dest.point())
		if adjusted {
			dest.X, dest.Y, dest.Z = b.x, b.y, b.z
		}
		if f.body.cast(a, b.sub(a), f.radius).hit() {
			turn, ok := f.bend(a, b)
			if !ok {
				return false
			}
			dest.Via = [3]float64{turn.x, turn.y, turn.z}
			c.length += turn.sub(a).length()
			a = turn
		}
		c.length += b.sub(a).length()
	}
	return true
}

func (p *pilot) escortPoint(vessel *Entity, angle, span float64) axis3 {
	f := p.flightSpace()
	pos := p.position()
	lead := axis3{vessel.X, vessel.Y, vessel.Z}
	for i := 0; i < 16; i++ {
		a := float64((i+1)/2) * math.Pi / 8
		if i%2 == 1 {
			a = -a
		}
		sn, cs := math.Sincos(angle + a)
		goal := lead.add(axis3{cs * span, sn * span, 0})
		if !f.body.cast(pos, goal.sub(pos), f.radius).hit() && !f.body.occupied(goal, f.radius+.03) {
			return goal
		}
	}
	// The freighter may be on the opposite side. Keep the active escort
	// order and use the nearest reachable side of a detour until visible.
	if via, ok := f.bend(pos, lead); ok {
		return via
	}
	return lead
}
