package sim

import "math"

// Readiness is a property of the actual velocity vector. A stationary
// ship's cosmetic facing, or the age of a command, cannot make it ready.
const alignRatio = .75

var alignCos = math.Cos(5 * math.Pi / 180)

type alignment struct {
	Runway bool    `json:"runway,omitempty"`
	Target heading `json:"target"`
	Limit  int     `json:"limit"`
	Angle  float64 `json:"angle"`
	Left   int     `json:"left"` // simulation ticks, accounting for boost expiry
	Ticks  int     `json:"ticks"`
}

func (m envelope) aligned(v, axis axis3) bool {
	speed := v.length()
	return m.limit > 0 && speed >= alignRatio*m.limit && v.dot(axis) >= alignCos*speed
}
func (m envelope) wait(v, axis axis3) int {
	if m.aligned(v, axis) {
		return 0
	}
	// Express the velocity at t as (a + (1/E-1)*V, b)*E in
	// track coordinates, E=exp(-t/tau). Solve the angular boundary first,
	// then the speed boundary. Check the rounded tick against both.
	a := v.dot(axis)
	side := v.sub(axis.mul(a)).length()
	t := m.tau * math.Log(max(1., 1+(side/math.Tan(5*math.Pi/180)-a)/m.limit))
	ticks := max(0, int(math.Ceil(t/flightStep)))
	u := axis.mul(m.limit)
	future := func(n int) axis3 { return u.add(v.sub(u).mul(math.Exp(-float64(n) * flightStep / m.tau))) }
	if !m.aligned(future(ticks), axis) {
		// A bracket rather than a difference of nearly equal quadratic roots
		// keeps opposite and almost parallel headings well conditioned.
		lo, hi := ticks, ticks+1
		for !m.aligned(future(hi), axis) && hi < 10000 {
			hi = lo + 2*(hi-lo)
		}
		for hi-lo > 1 {
			mid := (lo + hi) / 2
			if m.aligned(future(mid), axis) {
				hi = mid
			} else {
				lo = mid
			}
		}
		ticks = hi
	}
	return ticks
}
func (d handling) readyAfter(v, axis axis3, boost int) int {
	if boost > 0 {
		hot := d.cruise(true)
		if n := hot.wait(v, axis); n <= boost {
			return n
		}
		_, v = hot.advance(v, axis.mul(hot.limit), float64(boost)*flightStep)
	}
	return boost + d.cruise(false).wait(v, axis)
}
func (p *pilot) alignmentState() alignment {
	axis := p.turn.to.vector()
	m := p.drive()
	angle := 0.
	if speed := p.velocity.length(); speed > 0 {
		angle = math.Acos(max(-1., min(1., p.velocity.dot(axis)/speed))) * 180 / math.Pi
	}
	return alignment{Target: p.turn.to, Limit: int(math.Round(m.limit * 1000)), Angle: math.Round(angle*100) / 100, Left: p.flightHandling().readyAfter(p.velocity, axis, p.poweredTicks()), Ticks: p.slipTicks}
}
func (p *pilot) showAlignment() {
	state := p.alignmentState()
	if p.turn.recover {
		state.Runway = true
		state.Left = -1
		p.Alignment = &state
		p.Phase = 0
		return
	}
	p.Alignment = &state
	p.Phase = float64(p.slipTicks) / float64(max(1, p.slipTicks+state.Left))
	if state.Left == 0 {
		p.Phase = 1
	}
}
func (p *pilot) beginAlignment(to axis3, warm int) {
	p.turn = steering{from: p.face, to: p.face.turned(to)}
	p.slipTicks = warm
	if p.Action != "align" {
		p.runUp()
	}
	p.showAlignment()
}
func (p *pilot) readyForFold() bool {
	return !p.turn.recover && p.turn.to.valid() && p.drive().aligned(p.velocity, p.turn.to.vector())
}

// Integrate like normal flight. Only the visual nose slews from the old
// attitude. Redirecting a moving ship retains its full lateral motion.
func (p *pilot) lineUp(m envelope) bool {
	action := p.Action
	axis := p.turn.to.vector()
	if p.turn.recover {
		if p.attain(m, p.turn.runway) {
			p.turn.recover = false
			p.slipTicks = 0
			p.turn.from = p.face
			p.runUp()
		} else if p.velocity.length() > .001 {
			p.face = p.face.turned(p.velocity)
		}
		if p.Action != action {
			return false
		}
		p.showAlignment()
		return false
	}
	// Flight can be committed on the next tick if the pilot was already
	// moving correctly, even if the next cruise sample would hit the edge.
	if p.Action == "spool" && m.aligned(p.velocity, axis) {
		p.face = p.turn.to
		return true
	}
	p.thrust(m, axis.mul(m.limit))
	if p.Action != action {
		return false
	}
	p.slipTicks++
	p.showAlignment()
	u := p.Phase
	p.face = p.turn.from.toward(p.turn.to, u*u*(3-2*u))
	if p.readyForFold() {
		p.face = p.turn.to
		return true
	}
	if p.atEdge(axis) && p.Action == "spool" {
		p.runUp()
		p.showAlignment()
		return false
	}
	if p.slipTicks > 1200 || p.atEdge(axis) {
		p.stop()
		p.notice("已到航区边缘，先向内飞行再重新定向")
	}
	return false
}
func (p *pilot) atEdge(v axis3) bool {
	return math.Abs(p.ship.X) >= p.grid.limitKM() && p.ship.X*v.x > 0 || math.Abs(p.ship.Y) >= p.grid.limitKM() && p.ship.Y*v.y > 0 || math.Abs(p.ship.Z) >= p.grid.limitKM() && p.ship.Z*v.z > 0
}

// Predict the physical run to the first eligible tick. A pilot at the
// very edge can still return home. If a normal run would leave the local
// coordinate volume, first back clear of that wall and come to rest.
func (d handling) project(v, axis axis3, boost, steps int) (dx, velocity axis3) {
	dx, velocity = axis3{}, v
	hot := min(steps, boost)
	for _, segment := range [...]struct {
		n      int
		active bool
	}{{hot, true}, {steps - hot, false}} {
		if segment.n <= 0 {
			continue
		}
		drive := d.cruise(segment.active)
		add, w := drive.advance(velocity, axis.mul(drive.limit), flightStep*float64(segment.n))
		dx = dx.add(add)
		velocity = w
	}
	return
}
func (p *pilot) runUp() {
	direction := p.turn.to.vector()
	d := p.flightHandling()
	n := d.readyAfter(p.velocity, direction, p.poweredTicks())
	if n == 0 {
		return
	}
	dx, _ := d.project(p.velocity, direction, p.poweredTicks(), n)
	finish := p.position().add(dx)
	if p.grid.inside(finish.x, finish.y, finish.z) {
		// An outward-looking undock point does not guarantee enough room
		// for a massive ship to reach warp speed on the requested bearing.
		// From rest both burns are straight, so the swept mesh test is exact.
		if p.velocity == (axis3{}) && p.grid != nil && p.grid.port.Kind == "station" {
			f := p.flightSpace()
			if f.body.cast(p.position(), dx, f.radius).hit() {
				if pt, ok := f.alignFromApron(p.position(), dx); ok {
					p.turn.runway, p.turn.recover = pt, true
					p.burn = manoeuvre{}
				}
			}
		}
		return
	}
	// A reserve of two ticks keeps prealigned participants free to commit.
	// Consider both drive settings in case a pulse ends during the turn.
	rest := d.readyAfter(axis3{}, direction, 0)
	run, _ := d.project(axis3{}, direction, 0, rest+2)
	if p.poweredTicks() > 0 {
		hot := d.readyAfter(axis3{}, direction, p.poweredTicks())
		alt, _ := d.project(axis3{}, direction, p.poweredTicks(), hot+2)
		if alt.length() > run.length() {
			run = alt
		}
	}
	point := p.position()
	aim := func(now, leg float64) float64 {
		if leg >= 0 {
			return min(now, p.grid.limitKM()-leg-.01)
		}
		return max(now, -p.grid.limitKM()-leg+.01)
	}
	p.turn.runway = axis3{aim(point.x, run.x), aim(point.y, run.y), aim(point.z, run.z)}
	p.turn.recover = true
	p.burn = manoeuvre{}
}

// Find a clear run-up without moving the ship or changing its propulsion.
// The first leg backs out under normal thrust and brakes to rest. The
// second is the complete projected acceleration to the alignment tick.
func (f freeFlight) alignFromApron(start, run axis3) (axis3, bool) {
	away := start.sub(f.body.center).direction()
	back := run.direction().mul(-1)
	side := normalTo(away).direction()
	up := away.cross(side)
	best := math.Inf(1)
	var next axis3
	test := func(dir axis3) {
		if dir == (axis3{}) {
			return
		}
		limit := min(best, run.length()+f.radius+8.)
		valid := func(dist float64) bool {
			delta := dir.mul(dist)
			a := start.add(delta)
			b := a.add(run)
			return f.holds(a) && f.holds(b) &&
				!f.body.cast(start, delta, f.radius).hit() && !f.body.cast(a, run, f.radius+.025).hit()
		}
		if !valid(limit) {
			return
		}
		lo, hi := 0., limit
		for range 14 {
			probe := (lo + hi) * .5
			if valid(probe) {
				hi = probe
			} else {
				lo = probe
			}
		}
		if hi < best {
			best, next = hi, start.add(dir.mul(hi))
		}
	}
	test(back)
	test(away)
	test(back.add(away).direction())
	if math.IsInf(best, 1) {
		for i := range 12 {
			sn, cs := math.Sincos(float64(i) * math.Pi / 6)
			test(away.add(side.mul(cs)).add(up.mul(sn)).direction())
		}
	}
	if math.IsInf(best, 1) {
		// A crowded berth can leave a capital ship off-centre inside
		// the mouth. A line parallel to the bore still clips a taper.
		// Aim inwards while clearing the lip, then turn for the warp.
		axis := f.body.outbound()
		offset := start.sub(f.body.center)
		across := offset.sub(axis.mul(offset.dot(axis)))
		for _, span := range [...]float64{run.length() + f.radius + 8, run.length() + f.radius, f.radius} {
			test(axis.mul(span).sub(across).direction())
		}
		test(axis)
	}
	return next, !math.IsInf(best, 1)
}
