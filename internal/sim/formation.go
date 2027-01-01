package sim

import "math"

// Read all target kinematics before the rotating first mover advances.
// Only automatic steering needs this short-lived, sector-local sample.
// In particular, do not use the other pilot's next command or loadout.
type formationRef struct {
	id     string
	pos, v axis3
}

func (z *sector) movingMark(e *Entity) formationRef {
	if e == nil {
		return formationRef{}
	}
	at := func(v axis3) formationRef { return formationRef{e.ID, axis3{e.X, e.Y, e.Z}, v} }
	if (z.armada != nil || z.assault != nil) && fleetContact(e) {
		return at(axis3{float64(e.Wake[0]), float64(e.Wake[1]), float64(e.Wake[2])}.mul(.0001))
	}
	if r := z.portShip(e); r != nil {
		return at(r.helm.velocity)
	}
	if r := z.rescue; r != nil && e == &r.ship {
		return at(r.helm.velocity)
	}
	if e.Kind == "drone" {
		if _, _, a := z.airborne(e); a != nil {
			return at(a.helm.velocity)
		}
		if q := z.principal(e); q != nil && q.winglets != nil {
			for i := range q.winglets.members {
				a := &q.winglets.members[i]
				if e == &a.Entity {
					return at(a.helm.velocity)
				}
			}
		}
	}
	if e.Kind == "player" {
		if other := z.players[e.ID]; other != nil && !other.Docked && !other.masked() && !other.crossing() && other.Action != "slip" {
			return at(other.velocity)
		}
		return formationRef{}
	}
	if e.Kind == "trader" && e.Variant == launchVariant {
		for _, other := range z.pilots {
			if other.launch != nil && &other.launch.Entity == e {
				return at(other.launch.helm.velocity)
			}
		}
	}
	for i := range z.crew {
		if e == &z.crew[i].Entity {
			return at(z.crew[i].helm.velocity)
		}
	}
	if c := z.convoy; c != nil {
		if e == &c.vessel {
			return at(c.helm.velocity)
		}
		for _, raider := range c.foes {
			if e == &raider.Entity {
				return at(raider.helm.velocity)
			}
		}
	}
	if raid := z.space.raid; raid != nil {
		for _, a := range raid.units {
			if e == &a.Entity {
				return at(a.helm.velocity)
			}
		}
	}
	return formationRef{}
}

// In the translating frame the state is (position error, relative
// velocity). For the exact exponential integrator let a=1-exp(-h/tau),
// b=h-a*tau. The held relative order u changes this state by
//
//	error' = error - (h-b)*relative - b*u
//	relative' = (1-a)*relative + a*u
//
// Choose the two gains to put both poles at exp(-1.45*h/tau).
// A critically damped capture can match speed without repeatedly aiming
// to stop at an old point. The final order is still thrust limited.
func (m envelope) followDemand(error, relative, lead axis3) axis3 {
	a := -math.Expm1(-flightStep / m.tau)
	b := flightStep - a*m.tau
	decay := -math.Expm1(-1.45 * flightStep / m.tau)
	kp := decay * decay / (flightStep * a)
	kd := (a - 2*decay + b*kp) / a
	return lead.add(error.mul(kp)).add(relative.mul(kd)).clipped(m.limit)
}

func (p *pilot) matchFlight(m envelope, end, lead axis3) {
	p.burn = manoeuvre{}
	bounded := axis3{p.grid.clamp(end.x), p.grid.clamp(end.y), p.grid.clamp(end.z)}
	order := m.followDemand(bounded.sub(p.position()), p.velocity.sub(lead), lead)
	p.thrust(m, order)
}

// The plane-normal component of a moving centre consumes a fixed part
// of the available thrust. The in-plane component can line up with the
// tangential and centripetal demand once each revolution. Reserve both
// before asking for the fastest sustainable circle.
func (p *pilot) movingRing(m envelope, rel, lead axis3, r float64) {
	normal := p.orbitNormal
	vertical := normal.dot(lead)
	plane := lead.sub(normal.mul(vertical)).length()
	spare := math.Sqrt(max(0., m.limit*m.limit-vertical*vertical)) - plane
	if spare < .0005 {
		// No power remains for a complete turn. Keep chasing the nearest
		// point on the ring. A faster leader can open the distance.
		arm := rel.sub(normal.mul(rel.dot(normal)))
		if arm.length() < 1e-9 {
			arm = normalTo(normal)
		}
		error := arm.direction().mul(r).sub(rel)
		p.thrust(m, m.followDemand(error, p.velocity.sub(lead), lead))
		return
	}
	order := ringDemand(envelope{limit: spare, tau: m.tau}, rel, p.velocity.sub(lead), normal, r)
	p.thrust(m, order.add(lead).clipped(m.limit))
}
