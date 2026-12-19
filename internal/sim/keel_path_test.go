package sim

import (
	"math"
	"math/rand"
	"testing"
)

// Place a collision at a known time, then rewind both analytic burns.
// Kept well away from a grazing root so the known solution is unique.
func TestKeelPaths(t *testing.T) {
	r := rand.New(rand.NewSource(6128))
	vec := func() axis3 { return axis3{r.NormFloat64(), r.NormFloat64(), r.NormFloat64()}.direction() }
	errT, errR, errP, errE := 0., 0., 0., 0.
	lib := portLibrary()
	for i := 0; i < 16384; i++ {
		n := vec()
		side := vec().cross(n).direction()
		centre := vec().mul(r.Float64() * 164)
		moment := .001 + r.Float64()*.199
		burn := func(j int, direction float64) keelArc {
			d := codex.Hulls[j].Drive
			m := d.Mass
			if r.Intn(2) > 0 {
				m += d.Addition
			}
			a := keelArc{at: r.Float64() * .9 * moment, tau: float64(m) * d.Inertia * 1e-6,
				order: vec().mul(3.75 * r.Float64()), mass: float64(m), radius: lib.radius[j] + hullPadding}
			through := n.mul(direction * (4 + 24*r.Float64())).add(side.mul(.5 * r.NormFloat64()))
			dt := moment - a.at
			a.v = a.order.add(through.sub(a.order).mul(math.Exp(dt / a.tau)))
			a.start = centre.sub(n.mul(direction * a.radius)).sub(a.order.mul(dt)).add(through.sub(a.v).mul(a.tau))
			return a
		}
		a, b := burn(i%8, 1), burn(i/8%8, -1)
		x1, _ := a.sample(flightStep)
		x2, _ := b.sample(flightStep)
		if !a.bounds(x1).overlaps(b.bounds(x2)) {
			t.Fatal("missed broad phase", i)
		}
		tt, hit := keelTime(a, b)
		rev, rhit := keelTime(b, a)
		if !hit || !rhit || math.Abs(tt-rev) > 1e-12 {
			t.Fatal("asymmetric sweep", i, tt, rev, hit, rhit, moment)
		}
		x, u := a.sample(tt)
		y, w := b.sample(tt)
		errT = max(errT, math.Abs(tt-moment))
		errR = max(errR, math.Abs(x.sub(y).length()-(a.radius+b.radius)))
		normal := x.sub(y).direction()
		s, v := keelDeflect(u, w, normal, a.mass, b.mass)
		momentum := u.sub(s).mul(a.mass).add(w.sub(v).mul(b.mass))
		errP = max(errP, momentum.length()/(a.mass+b.mass))
		normalIn := u.sub(w).dot(normal)
		normalOut := s.sub(v).dot(normal)
		if math.Abs(normalOut+keelRebound*normalIn) > 1e-9 || u.sub(s).cross(normal).length() > 1e-8 || w.sub(v).cross(normal).length() > 1e-8 {
			t.Fatal("restitution or transverse change", i)
		}
		before := a.mass*u.dot(u) + b.mass*w.dot(w)
		after := a.mass*s.dot(s) + b.mass*v.dot(v)
		want := a.mass * b.mass / (a.mass + b.mass) * (1 - keelRebound*keelRebound) * normalIn * normalIn
		if after > before {
			t.Fatal("added energy", i)
		}
		errE = max(errE, math.Abs((before-after)-want)/before)
	}
	t.Logf("16384 known crossings, time %.3g s, distance %.3g m, momentum/mass %.3g m/s, relative energy %.3g", errT, errR*1000, errP*1000, errE)
	if errT > 1e-9 || errR > 1e-8 || errP > 1e-10 || errE > 5e-12 {
		t.Fatal("solver drift")
	}
}

func TestKeelFineMiss(t *testing.T) {
	a := keelArc{start: axis3{-2, 0, 0}, v: axis3{x: 20}, order: axis3{x: 20}, tau: 2, radius: .1}
	b := keelArc{start: axis3{z: .2}, tau: 3, radius: .1}
	for _, dz := range []float64{.0000001, .00001, .0001, .001, .02, .095} {
		b.start.z = .2 + dz
		if _, hit := keelTime(a, b); hit {
			t.Fatal("false contact", dz)
		}
		b.start.z = .2 - dz
		tm, hit := keelTime(a, b)
		expected := (2 - math.Sqrt(.2*.2-b.start.z*b.start.z)) / 20
		if !hit || math.Abs(tm-expected) > 1e-9 {
			t.Fatal("missed glancing event", dz, tm, expected)
		}
	}
	b.start = axis3{x: -2}
	if _, hit := keelTime(a, b); hit {
		t.Fatal("overlap at activation")
	}
	b.start = axis3{x: -2.2}
	if _, hit := keelTime(a, b); hit {
		t.Fatal("separating")
	}
	// Both endpoint chords pass above the sphere. The true curved
	// trajectory enters and leaves below the chord inside this step.
	a = keelArc{start: axis3{-.2, .227, 0}, v: axis3{2, -.7, 0}, order: axis3{2, 8, 0}, tau: 1, radius: .1}
	b.start = axis3{}
	mid, _ := a.sample(.1)
	if mid.y >= .2 {
		t.Fatal("bad fixture", mid)
	}
	if _, hit := keelTime(a, b); !hit {
		t.Fatal("missed arc with clear chord")
	}
	a.start.y = .172
	a.v.y = .7
	a.order.y = -8
	// The midpoint alone is insufficient. Closest range occurs at
	// 0.11036 s. Raising this arc by 13 m gives a clean miss while
	// the chord still cuts through the sphere.
	for i, y := range []float64{.172, .185} {
		shortest := math.Inf(1)
		a.start.y = y
		for j := range 10001 {
			tm := float64(j) / 50000
			shortest = min(shortest, math.Hypot(.2-2*tm, y-8*tm+8.7*(-math.Expm1(-tm))))
		}
		_, hit := keelTime(a, b)
		if hit != (shortest < .2) || hit != (i == 0) {
			t.Fatal("curve reference", shortest, hit)
		}
	}
	if _, hit := keelTime(a, b); hit {
		t.Fatal("false positive on chord without arc")
	}
}
