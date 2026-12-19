package sim

import "math"

// A point order includes a terminal speed of zero. A manual stop, on the
// other hand, requests zero thrust and lets the hull coast. They must not
// use the same endpoint constraint.
type manoeuvre struct {
	end           axis3
	mode          envelope
	ahead, brake  axis3
	push, reverse int
	taper         int
}

func (m envelope) rendezvous(r, v axis3) manoeuvre {
	return m.arrival(r, v, false)
}

func (m envelope) arrival(r, v axis3, soft bool) manoeuvre {
	// For one constant order u over h seconds, x + tau*v advances
	// exactly by h*u. Use this to solve for two bounded orders A and B:
	//   a*A+b*B = r - tau*v
	//   exp(-b/tau)*(1-exp(-a/tau))*A + (1-exp(-b/tau))*B
	//            = -exp(-(a+b)/tau)*v
	// An unconstrained long approach cruises towards the inertial aim point.
	// Leave sub-micrometre slack at the cruise boundary so the analytic
	// and repeated 200 ms advances engage braking on the same tick.
	// Close in, search the shortest integer-tick burn with a braking arc.
	offset := r.sub(v.mul(m.tau))
	course := manoeuvre{mode: m}
	brake := max(1, int(math.Round(m.tau*math.Ln2/flightStep)))
	if soft {
		brake = max(1, int(math.Round(2.5*m.tau/flightStep)))
	}
	if offset.length() > m.limit*(m.tau+flightStep)+1e-10 {
		course.ahead = offset.direction().mul(m.limit)
		course.push = 1
		return course
	}
	// Once both arcs are feasible, count down that immutable plan. Only a
	// new order, moving target, wall, or changed drive requires a fresh solve.
	// For guidance blend A into B and then idle along a quadratic
	// curve. At each held tick centre q=(k+.5)/j (k ticks left after
	// this one), u=q²*A+2q(1-q)*B. This is a convex combination of
	// bounded thrusts A, B, 0. Sum the displacement weights in closed
	// form, and the two exponentially weighted moments incrementally.
	first, second, decay := 0., 0., 1.
	inc := -math.Expm1(-flightStep / m.tau)
	terms := 0
	for n := 2; n <= int(math.Ceil(5*m.tau/flightStep))+6; n++ {
		j := min(n/2, brake)
		if soft {
			j = min(3*n/4, brake)
		}
		a, b := float64(n-j)*flightStep, float64(j)*flightStep
		ea, eb := math.Exp(-a/m.tau), math.Exp(-b/m.tau)
		x, y := eb*(1-ea), 1-eb
		if soft {
			for terms < j {
				q := float64(terms) + .5
				first += q * decay
				second += q * q * decay
				decay *= 1 - inc
				terms++
			}
			h := float64(j)
			x += inc * second / (h * h)
			y = 2 * inc * (first/h - second/(h*h))
			a += flightStep * (h/3 - 1/(12*h))
			b = flightStep * (h/3 + 1/(6*h))
		}
		d := a*y - b*x
		terminal := v.mul(-ea * eb)
		forward := offset.mul(y).sub(terminal.mul(b)).mul(1 / d)
		reverse := terminal.mul(a).sub(offset.mul(x)).mul(1 / d)
		if forward.dot(forward) > m.limit*m.limit*(1+1e-12) || reverse.dot(reverse) > m.limit*m.limit*(1+1e-12) {
			continue
		}
		course.ahead, course.brake = forward, reverse
		course.push, course.reverse = n-j, j
		if soft {
			course.taper = j
		}
		return course
	}
	// A sprint can expire while still well above cruise. Counter-thrust
	// into that velocity until the next solution is reachable.
	course.ahead = v.direction().mul(-m.limit)
	course.push = 1
	return course
}

func (b *manoeuvre) order(m envelope, end, pos, v axis3) axis3 {
	return b.orderFor(m, end, pos, v, false)
}
func (b *manoeuvre) orderFor(m envelope, end, pos, v axis3, soft bool) axis3 {
	if b.end != end || b.mode != m || b.push+b.reverse <= 0 {
		*b = m.arrival(end.sub(pos), v, soft)
		b.end = end
	}
	if b.push > 0 {
		b.push--
		return b.ahead
	}
	b.reverse--
	if b.taper > 0 {
		q := (float64(b.reverse) + .5) / float64(b.taper)
		return b.ahead.mul(q * q).add(b.brake.mul(2 * q * (1 - q)))
	}
	return b.brake
}

func (p *pilot) attain(m envelope, target axis3) bool {
	end := axis3{p.grid.clamp(target.x), p.grid.clamp(target.y), p.grid.clamp(target.z)}
	remaining := end.sub(p.position())
	if remaining.length() < 1e-8 && p.velocity.length() < 1e-8 {
		p.ship.X, p.ship.Y, p.ship.Z = end.x, end.y, end.z
		p.rest()
		p.burn = manoeuvre{}
		return true
	}
	b := &p.burn
	p.thrust(m, b.orderFor(m, end, p.position(), p.velocity, progressive(p.Action)))
	if b.push+b.reverse == 0 && end.sub(p.position()).length() < 1e-8 && p.velocity.length() < 1e-8 {
		p.ship.X, p.ship.Y, p.ship.Z = end.x, end.y, end.z
		p.rest()
		return true
	}
	return false
}

// A gate accepts a moving hull. Intersect its interaction sphere with
// the final interval so a fast approach cannot skip a small trigger.
func (p *pilot) intercept(m envelope, e *Entity, radius float64, transfer bool) bool {
	start := p.position()
	toward := separationVector(&p.ship, e)
	d := toward.length()
	if d <= radius+1e-8 {
		if !transfer {
			p.thrust(m, axis3{})
			return centerDistance(&p.ship, e) <= radius+1e-8
		}
		return true
	}
	if transfer && p.flyPass(m, e, start.add(toward.mul((d-radius)/d))) {
		return false
	}
	// Remove only transverse drift from the aim. A velocity directly away
	// from the target should slow down, cross zero and reverse naturally.
	u := toward.mul(1 / d)
	side := p.velocity.sub(u.mul(p.velocity.dot(u)))
	course := toward.sub(side.mul(m.tau)).direction().mul(m.limit)
	p.thrust(m, course)
	if !transfer {
		return centerDistance(&p.ship, e) <= radius+1e-8
	}
	step := p.position().sub(start)
	a, b := step.dot(step), step.dot(toward)
	c := d*d - radius*radius
	disc := b*b - a*c
	if a <= 0 || b <= 0 || disc < 0 {
		return false
	}
	first := c / (b + math.Sqrt(disc))
	if first > 1+1e-7 {
		return false
	}
	contact := start.add(step.mul(min(1., first)))
	p.ship.X, p.ship.Y, p.ship.Z = contact.x, contact.y, contact.z
	return true
}

// Balance centripetal and tangential demand. At radius r the tangential
// speed w requires |order|² = w² + (tau*w²/r)². A heavy hull therefore
// cannot take a tight orbit at full straight-line speed. Radius and plane
// errors are corrected with the same bounded drive, never by projection.
func (p *pilot) circle(m envelope, e *Entity) { p.circleWith(m, e, axis3{}) }
func (p *pilot) circleWith(m envelope, e *Entity, lead axis3) {
	r := float64(max(1, p.OrbitKM)) + e.rim() + p.ship.rim()
	rel := separationVector(e, &p.ship)
	if p.orbitNormal == (axis3{}) {
		arm := rel.direction()
		tangent := axis3{-arm.y, arm.x, 0}.direction()
		p.orbitNormal, r = p.circlePlane(e, arm, arm.cross(tangent).direction(), r)
		p.pass.inspect = true
	}
	if p.orbitLift > 0 {
		rel = rel.sub(p.orbitNormal.mul(p.orbitLift))
		r = math.Sqrt(max(0., r*r-p.orbitLift*p.orbitLift))
	}
	if p.pass.inspect {
		p.pass.inspect = false
		p.ringEntry(m, e, r, rel)
	}
	if p.pass.capture {
		if !p.flyPass(m, e, p.pass.land) && p.attain(m, p.pass.land) {
			p.pass = localPass{}
		}
		return
	}
	if lead != (axis3{}) {
		p.movingRing(m, rel, lead, r)
		return
	}
	p.thrust(m, ringDemand(m, rel, p.velocity, p.orbitNormal, r))
}
func ringDemand(m envelope, rel, velocity, n axis3, r float64) axis3 {
	height := rel.dot(n)
	offset := rel.sub(n.mul(height))
	d := offset.length()
	u := offset.direction()
	if d < 1e-8 {
		u = normalTo(n)
	}
	tangent := n.cross(u)
	ratio := m.tau * m.limit / r
	// Leave 4% in reserve to stabilise the plane. The order is held
	// throughout dt while the local frame rotates. Solve its discrete
	// circular orbit, not the continuous approximation. In radial and
	// tangential coordinates represented by a complex number, w rotates
	// by one step. For a steady orbit v' = w*v and x' = w*r.
	speed := .96 * m.limit * math.Sqrt(2/(1+math.Sqrt(1+4*ratio*ratio)))
	sine, cosine := math.Sincos(speed * flightStep / r)
	w := complex(cosine, sine)
	fraction := -math.Expm1(-flightStep / m.tau)
	c := flightStep/fraction - m.tau
	steady := complex(r, 0) * (w - 1) / (complex(flightStep, 0) + complex(c, 0)*(w-1))

	// A constant feed-forward tangential order has a second equilibrium
	// on tight turns. Control the endpoint velocity in the *next* radial
	// frame. Eliminating the held drive order from the exact integrator:
	//
	//   x_next = x + (dt-c)*v + c*v_next
	//
	// The chord's intermediate point q determines that next frame. Its
	// tangential component is -c*vt_next. Rotate into that frame before
	// solving for the required drive. Never snap the ship onto the orbit.
	vr, vt := velocity.dot(u), velocity.dot(tangent)
	nextT := vt + fraction*(imag(steady)-vt)
	// The sampled velocity at a vertex has a small outward component.
	// Advance it with angular speed rather than taking it all at rest.
	trim := min(1., math.Abs(vt/imag(steady)))
	nextR := vr + fraction*(1.8*(r-d)/m.tau-2.55*(vr-real(steady)*trim*trim))
	chord := u.mul(d + (flightStep-c)*vr).add(tangent.mul((flightStep - c) * vt))
	nextU := u
	if span := chord.length(); span > 1e-8 {
		h := max(-1., min(1., c*nextT/span))
		nextU = chord.mul(math.Sqrt(max(0., 1-h*h)) / span).add(n.cross(chord).mul(h / span))
	}
	desire := nextU.mul(nextR).add(n.cross(nextU).mul(nextT))
	plane := u.mul(vr).add(tangent.mul(vt))
	vertical := -1.8*height/m.tau - 1.55*velocity.dot(n)
	return plane.add(desire.sub(plane).mul(1 / fraction)).add(n.mul(vertical))
}
