package sim

import "math"

// The same stepper is used for flight and the owner's cut-thrust preview.
// No client mesh, collision report, timestamp, or velocity is accepted.
type freeFlight struct {
	body   structure
	radius float64
	limit  float64
}

func (f freeFlight) edgeLimit() float64 {
	if f.limit > 0 {
		return f.limit
	}
	return localLimitKM
}
func (f freeFlight) clip(x float64) float64 { r := f.edgeLimit(); return min(r, max(-r, x)) }
func (f freeFlight) holds(v axis3) bool     { return occupies(f.edgeLimit(), v.x, v.y, v.z) }

func (p *pilot) flightSpace() freeFlight {
	return freeFlight{p.grid.solid(), portLibrary().radius[p.Class] + hullPadding, p.grid.limitKM()}
}

type passageStep struct {
	pos, v   axis3
	first    axis3
	last     axis3
	travel   float64
	contacts int
	edge     bool
}

// Return 8% of inward speed along the surface normal. This small
// restitution separates a head-on impact without a second thrust order.
func glance(v, n axis3) axis3 {
	return v.sub(n.mul(1.08 * min(0., v.dot(n))))
}

// Integrate a step in free space once. Near a wall bound the maximum
// departure of a curved trajectory from its chord by |a|max*dt²/8.
// With zero demand the exact path is already straight, even if the
// speed changes substantially within one step.
func (f freeFlight) step(p, v axis3, m envelope, order axis3) passageStep {
	path := passageStep{pos: p, v: v}
	f.integrate(&path, m, order.clipped(m.limit), flightStep)
	if (order == (axis3{}) || path.contacts != 0) && path.v.length() < driftFloor {
		path.v = axis3{}
	}
	return path
}
func (f freeFlight) integrate(path *passageStep, m envelope, u axis3, dt float64) {
	p, v := path.pos, path.v
	dx, next := m.advance(v, u, dt)
	s := f.body
	var hit touch
	if s.model != nil {
		if u != (axis3{}) && dt > flightStep/64 {
			bound := v.sub(u).length() * dt * dt / (8 * m.tau)
			if bound > .00025 && s.cast(p, dx, f.radius+bound).hit() {
				f.integrate(path, m, u, dt/2)
				if path.contacts > 0 {
					u = axis3{}
				}
				f.integrate(path, m, u, dt/2)
				return
			}
		}
		hit = s.cast(p, dx, f.radius)
	}
	if !hit.hit() || dx == (axis3{}) {
		path.pos.x, path.v.x = wall(p.x, dx.x, next.x, f.edgeLimit())
		path.pos.y, path.v.y = wall(p.y, dx.y, next.y, f.edgeLimit())
		path.pos.z, path.v.z = wall(p.z, dx.z, next.z, f.edgeLimit())
		path.travel += path.pos.sub(p).length()
		path.edge = path.edge || path.pos != p.add(dx)
		return
	}
	// Work out how much time remains after the first contact. A glancing
	// ship loses inward speed but keeps the tangent, then coasts. On the
	// coast the distance fraction is not the time fraction.
	stop := p.add(dx.mul(hit.fraction))
	if path.contacts == 0 {
		path.first = stop
	}
	path.last = stop
	path.contacts++
	path.travel += stop.sub(p).length()
	path.pos = stop.add(hit.normal.mul(.000002))
	if path.contacts >= 6 {
		// Constrained by several faces in a corner: never resolve a final
		// unchecked displacement through the next wall.
		path.v = axis3{}
		return
	}
	elapsed := -m.tau * math.Log1p(hit.fraction*math.Expm1(-dt/m.tau))
	if u != (axis3{}) {
		left, right := 0., dt
		want := hit.fraction * dx.dot(dx)
		for i := 0; i < 22; i++ {
			mid := (left + right) * .5
			d, _ := m.advance(v, u, mid)
			if d.dot(dx) < want {
				left = mid
			} else {
				right = mid
			}
		}
		elapsed = (left + right) * .5
	}
	_, at := m.advance(v, u, elapsed)
	path.v = glance(at, hit.normal)
	if remain := dt - elapsed; remain > 1e-10 && path.v != (axis3{}) {
		f.integrate(path, m, axis3{}, remain)
	}
}

// Only a non-straight coast needs extra metadata. The positions are the
// centres of the ship at first/last contact and at rest, in millimetres.
// The length includes each tangential leg. No simulation state is mutated.
type coastStrike struct {
	First    [3]int32 `json:"first"`
	Last     [3]int32 `json:"last,omitzero"`
	End      [3]int32 `json:"end"`
	Distance int      `json:"distance"`
	Steps    int      `json:"steps"`
	Until    int      `json:"until"`
}

func (f freeFlight) forecast(pos, v axis3, d handling, boost int) coastStrike {
	if f.body.model == nil || v.dot(v) < driftFloor*driftFloor {
		return coastStrike{}
	}
	cold := d.cruise(false)
	hot := d.cruise(true)
	// A free cut is a ray. Most forecasts miss all metal. The integral
	// to infinite time safely bounds a pulse as well as its unpowered tail.
	scale := cold.tau
	if boost > 0 {
		scale += (hot.tau - cold.tau) * -math.Expm1(-flightStep*float64(boost)/hot.tau)
	}
	if !f.body.cast(pos, v.mul(scale), f.radius).hit() {
		return coastStrike{}
	}
	// Any contact removes velocity. The unimpeded exponential decay
	// is an upper bound, including for a capital that coasts for minutes.
	_, _, _, cue := f.coast(pos, v, d, boost, d.coastLimit(v, boost))
	return cue
}

func (d handling) coastLimit(v axis3, boost int) int {
	if v.length() <= driftFloor {
		return 1
	}
	return boost + 2 + int(math.Ceil(d.cruise(false).tau*math.Log(v.length()/driftFloor)/flightStep))
}

// Integrate at most stop steps. The live forecast and a recovered pilot
// share the same gravity-free path, including glancing blows, local walls
// and the last heavy step. Only an uninterrupted ray can skip whole ticks.
func (f freeFlight) coast(pos, v axis3, d handling, boost, stop int) (axis3, axis3, float64, coastStrike) {
	cold, hot := d.cruise(false), d.cruise(true)
	var cue coastStrike
	var distance float64
	for tick := 1; tick <= stop; tick++ {
		m := cold
		if tick <= boost {
			m = hot
		}
		// A zero-thrust trajectory is straight until a contact, wall or
		// pulse expiry. Integrate whole clear ticks at once, leaving the
		// contact and stop ticks to exactly the same stepper as gameplay.
		span := min(stop-tick-1, int(math.Floor(m.tau*math.Log(v.length()/driftFloor)/flightStep))-1)
		if tick <= boost {
			span = min(span, boost-tick+1)
		}
		if span >= 6 {
			duration := float64(span) * flightStep
			dx, next := m.advance(v, axis3{}, duration)
			end := pos.add(dx)
			if f.holds(end) {
				if hit := f.body.cast(pos, dx, f.radius); hit.hit() {
					before := -m.tau * math.Log1p(hit.fraction*math.Expm1(-duration/m.tau))
					span = max(0, min(span, int(before/flightStep)-2))
					dx, next = m.advance(v, axis3{}, float64(span)*flightStep)
				}
				if span > 0 {
					distance += dx.length()
					pos, v = pos.add(dx), next
					tick += span
					if tick > boost {
						m = cold
					}
				}
			}
		}
		leg := f.step(pos, v, m, axis3{})
		if leg.contacts != 0 {
			if cue.Until == 0 {
				cue.Until = tick
				cue.First = millimetres(leg.first)
			}
			if last := millimetres(leg.last); last != cue.First {
				cue.Last = last
			}
		}
		distance += leg.travel
		pos, v = leg.pos, leg.v
		if v == (axis3{}) {
			if cue.Until == 0 {
				break
			}
			cue.End = millimetres(pos)
			cue.Distance = int(math.Round(distance * 1e6))
			cue.Steps = tick
			return pos, v, distance, cue
		}
	}
	return pos, v, distance, coastStrike{}
}
