package sim

import "math"

// Rates in km/s, distances in km and time measured from the beginning of
// this simulation tick. A pulse ending this tick retains its hot mass for
// the entire arc, just as in pilot.thrust.
type keelArc struct {
	start, v, order       axis3
	at, tau, radius, mass float64
}

func (a keelArc) sample(t float64) (axis3, axis3) {
	dt := t - a.at
	if dt <= 0 {
		return a.start, a.v
	}
	dv := a.order.sub(a.v).mul(-math.Expm1(-dt / a.tau))
	return a.start.add(a.order.mul(dt).sub(dv.mul(a.tau))), a.v.add(dv)
}

// An upper bound on the distance from the chord at the same instant.
// The magnitude of acceleration decreases along an exponential burn.
func (a keelArc) bow(dt float64) float64 {
	return a.order.sub(a.v).length() * dt * dt / (8 * a.tau)
}

type keelBox struct{ lo, hi axis3 }

func (a keelArc) bounds(end axis3) keelBox {
	p := a.start
	w := a.radius + a.bow(flightStep-a.at) + 1e-10
	return keelBox{axis3{min(p.x, end.x) - w, min(p.y, end.y) - w, min(p.z, end.z) - w},
		axis3{max(p.x, end.x) + w, max(p.y, end.y) + w, max(p.z, end.z) + w}}
}

func (b keelBox) overlaps(c keelBox) bool {
	return b.lo.x <= c.hi.x && c.lo.x <= b.hi.x &&
		b.lo.y <= c.hi.y && c.lo.y <= b.hi.y &&
		b.lo.z <= c.hi.z && c.lo.z <= b.hi.z
}

// Conservatively prune every time interval whose expanded chord misses.
// For a possible crossing, descend earlier halves first. Endpoint-only
// checks miss two fast ships which swap sides inside a 200 ms tick.
// At the final 0.01 mm geometric tolerance, bracket entry against a point
// inside the combined sphere and refine time on the real inertial paths.
func keelTime(a, b keelArc) (float64, bool) {
	t := max(a.at, b.at)
	if t >= flightStep {
		return 0, false
	}
	pa, va := a.sample(t)
	pb, vb := b.sample(t)
	sep := pa.sub(pb)
	radius := a.radius + b.radius
	r2 := radius * radius
	// A spawn, restored profile or newly active ship can already be
	// inside another shield. Let them separate without a synthetic push.
	if sep.dot(sep) < (radius-1e-8)*(radius-1e-8) {
		return 0, false
	}
	if sep.dot(sep) <= r2 && sep.dot(va.sub(vb)) < -1e-12 {
		return t, true
	}
	endA, _ := a.sample(flightStep)
	endB, _ := b.sample(flightStep)
	diff := func(t float64) axis3 {
		x, _ := a.sample(t)
		y, _ := b.sample(t)
		return x.sub(y)
	}
	// Equal time constants give a single exponential for relative
	// acceleration. This is important for two ships flying in formation.
	k := a.order.sub(va).length()/a.tau + b.order.sub(vb).length()/b.tau
	if a.tau == b.tau {
		k = a.order.sub(va).sub(b.order.sub(vb)).length() / a.tau
	}
	var find func(float64, float64, axis3, axis3) (float64, bool)
	find = func(low, high float64, x, y axis3) (float64, bool) {
		dt := high - low
		delta := y.sub(x)
		s := 1.
		if d := delta.dot(delta); d > 0 {
			s = max(0., min(1., -x.dot(delta)/d))
		}
		near := x.add(delta.mul(s))
		error := k * dt * dt / 8
		wide := radius + error + 1e-12
		if near.dot(near) > wide*wide {
			return 0, false
		}
		if error > 1e-8 && dt > 1e-7 {
			middle := (low + high) * .5
			m := diff(middle)
			if entry, hit := find(low, middle, x, m); hit {
				return entry, true
			}
			return find(middle, high, m, y)
		}
		if y.dot(y) > r2 {
			if s == 0 || s == 1 {
				return 0, false
			}
			high = low + s*dt
			inside := diff(high)
			if inside.dot(inside) > r2 {
				return 0, false
			}
		}
		if x.dot(x) <= r2 {
			ax, av := a.sample(low)
			bx, bv := b.sample(low)
			return low, ax.sub(bx).dot(av.sub(bv)) < -1e-12
		}
		for i := 0; i < 36; i++ {
			middle := (low + high) * .5
			d := diff(middle)
			if d.dot(d) <= r2 {
				high = middle
			} else {
				low = middle
			}
		}
		ax, av := a.sample(high)
		bx, bv := b.sample(high)
		return high, ax.sub(bx).dot(av.sub(bv)) < -1e-12
	}
	return find(t, flightStep, sep, endA.sub(endB))
}

// Game tuning, independent of the eight percent rebound against a fixed
// structure. Only the closing component changes at the instant of impact.
// The subsequent coast is integrated separately from the impulse.
const keelRebound = .22

func keelDeflect(va, vb, n axis3, ma, mb float64) (axis3, axis3) {
	speed := -(1 + keelRebound) * min(0., va.sub(vb).dot(n))
	return va.add(n.mul(speed * mb / (ma + mb))), vb.sub(n.mul(speed * ma / (ma + mb)))
}
