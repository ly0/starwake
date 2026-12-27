package sim

import (
	"math"
	"testing"
)

// A ground anchor at A-01, a chart relative to the local horizon and a
// transponder fixed to 10 m must agree. Check both sides of the ecliptic.
func TestHeadhouseProjection(t *testing.T) {
	tested := 0
	for i := 0; i < 16; i++ {
		for j := 1; j <= 8; j++ {
			b, ok := bodyAt(i, j)
			if !ok || b.Moon != 0 {
				continue
			}
			c := airChart(b)
			if c == nil || !c.solid() {
				continue
			}
			f := freightTerminal(c)
			if f == nil {
				continue
			}
			tested++
			d := skyFix(c)
			s := liftBody(&Entity{X: d.center.x, Y: d.center.y, Z: d.center.z, Face: d.normal})
			// Avoid using skyFix's expression for the location a second time.
			tip := axis3{f.Cable[0], mastTop + f.Cable[1], f.Cable[2] - 3260}
			at, h := f.world(c, tip)
			u := at.up().mul((c.Radius + h) * .001).sub(c.Home.up().mul((c.Radius + c.Start) * .001))
			if err := surfaceToSpace(u).sub(s.center).length(); err > .009 {
				t.Fatal("disconnected", i, j, err)
			}
			p := f.right.mul(f.Across[0]).add(f.up.mul(f.Across[1])).add(f.aft.mul(f.Across[2]))
			if err := surfaceToSpace(p).sub(s.x).length(); err > 1e-9 || math.Abs(s.z.length()-1) > 1e-9 {
				t.Fatal("roll", i, j, err)
			}
			toward := b.position().sub(b.Center).direction()
			if s.y.dot(axis3{toward.x, -toward.y, toward.z}) < .996 {
				t.Fatal("wrong hemisphere", i, j)
			}
			if s.occupied(axis3{}, 1) || d.center.length() < 18 || d.center.length() > 32 {
				t.Fatal("arrival", i, j, d.center)
			}
			if s.model.count != 99828 || s.model.reach != liftBound*.001 {
				t.Fatal("wrong skin", s.model.count, s.model.reach)
			}
		}
	}
	if tested < 24 {
		t.Fatal(tested)
	}
	t.Log("aligned terminals", tested)
}

func TestHeadhouseMetal(t *testing.T) {
	for _, face := range []heading{{36000, 0}, {9000, 9000}, {13510, -4815}, {19000, 3394}} {
		s := liftBody(&Entity{X: 23.5, Y: -14, Z: 3.2, Face: face})
		for _, q := range []struct {
			a, d axis3
			r    float64
			want bool
		}{
			{axis3{20, liftAxis, 0}, axis3{-40, 0, 0}, 2.08, false},
			{axis3{-16, liftAxis, 0}, axis3{34, 0, 0}, 1.92, false},
			{axis3{.527, liftAxis, 2.56}, axis3{0, 0, .13}, .013, true},
			{axis3{-.527, liftAxis, -2.56}, axis3{0, 0, -.13}, .013, true},
			{axis3{.27, liftAxis, 2.56}, axis3{.37, 0, 0}, .013, false},
			{axis3{-17, liftAxis, 3.2}, axis3{35, 0, 0}, .024, true},
			{axis3{-8.9, liftAxis, 0}, axis3{0, -6, 0}, .071, true},
			{axis3{0, liftAxis, 0}, axis3{0, 7, 0}, .056, true},
			{axis3{0, -4, 17}, axis3{0, 0, -13}, .086, true},
			{axis3{-2, -184, .24}, axis3{4, 0, 0}, .067, false},
			{axis3{-2, -304, .01}, axis3{4, 0, 0}, .045, true},
			{axis3{.08, -46, 0}, axis3{}, .023, true},
			{axis3{.09, -70, 0}, axis3{}, .023, false},
			{axis3{-1, -7.952, 0}, axis3{2, 0, 0}, .01, true},
		} {
			got := s.cast(s.center.add(s.world(q.a)), s.world(q.d), q.r)
			if got.hit() != q.want || got.hit() && (math.Abs(got.normal.length()-1) > .001 || got.fraction < 0 || got.fraction > 1) {
				t.Fatal(face, q, got)
			}
		}
		if s.inPlating(s.center.add(s.y.mul(liftAxis))) {
			t.Fatal("closed tunnel", face)
		}
	}
}

// Measured stations on the fifth lower transverse rail, 894 m jaw.
// Sweep across both windows and repeat over solid hardware. A bounding
// box over either opening makes these legal passes disappear.
func TestHeadhouseBite(t *testing.T) {
	s := liftBody(&Entity{X: 7.3, Y: 2.9, Z: 81, Face: heading{27662, -3201}})
	a := 5 * math.Pi / 3
	sn, cs := math.Sincos(a)
	for _, q := range []struct {
		run, height float64
		want        bool
	}{
		{.913, .179, false}, {.913, .079, true}, {.913, .278, true},
		{.541, .128, false}, {.541, .248, true}, {.541, .056, true},
		{.737, .181, true},
	} {
		r := 3.121 - .894*q.run
		z := (q.height - .214) * .894
		start := axis3{3.901 - .233, liftAxis + r*cs + z*sn, r*sn - z*cs}
		hit := s.cast(s.center.add(s.world(start)), s.x.mul(.466), .009)
		if hit.hit() != q.want {
			t.Fatalf("station %v contact %v", q, hit)
		}
	}
}

func TestHeadhouseCharter(t *testing.T) {
	w, p, now := fleetOwner(t)
	x := customsLanding(t, w, p, now, 3)
	pilot := aboveOrbit(t, w, "flyover", 3)
	z := pilot.grid
	steps(w, 6)
	if z.hoist != nil {
		t.Fatal("a customs office alone must not commission an elevator")
	}
	openLanding(t, w, p, now, x, 0)
	*now--
	steps(w, 6)
	if z.hoist != nil {
		t.Fatal("unfinished")
	}
	*now++
	steps(w, 6)
	e := z.hoist
	if e == nil || !e.Immortal || e.Variant != liftBeacon || z.objects[e.ID] != e || e.Kind != "beacon" || e.RimM != liftBound {
		t.Fatal("installation", e)
	}
	count := 0
	z.showPosts(func(v Entity) {
		if v.ID == e.ID {
			count++
		}
	})
	if count != 1 {
		t.Fatal("duplicate terminal", count)
	}
	s := z.solid()
	call := Command{Op: "move", Mode: "skyway", Target: e.ID, Origin: pilot.sector + 1, Item: z.info.Orbit, Value: pilot.Active}
	stale := call
	stale.Target = "past"
	w.Command(pilot.ID, stale)
	if pilot.Action == "move" {
		t.Fatal("old terminal")
	}
	w.Command(pilot.ID, call)
	if pilot.Action != "move" {
		t.Fatal("command", pilot.notices)
	}
	start := s.local(pilot.position().sub(s.center))
	fix := s.local(axis3{pilot.point.X, pilot.point.Y, pilot.point.Z}.sub(s.center))
	if math.Abs(fix.y-liftAxis) > .0001 || math.Abs(fix.z) > .0001 {
		t.Fatal("wrong bore", start, fix)
	}
	if start.x*fix.x >= 0 {
		t.Fatal("expected a through passage", start, fix)
	}
	n := 0
	peak := 0.
	for n < 3900 && pilot.Action == "move" {
		last := pilot.position()
		steps(w, 1)
		n++
		if s.cast(last, pilot.position().sub(last), pilot.flightSpace().radius*.98).hit() {
			t.Fatal("clipping", n)
		}
		at := s.local(pilot.position().sub(s.center))
		if math.Abs(at.x) < 10 {
			peak = max(peak, math.Hypot(at.y-liftAxis, at.z))
		}
	}
	final := s.local(pilot.position().sub(s.center))
	if n < 30 || n == 3900 || math.Abs(final.x-fix.x) > .33 || peak > 2.1 || peak < 1.73 || pilot.hoistRun {
		t.Fatal("incomplete", n, start, fix, final, peak, pilot.notices)
	}
	t.Log("freight run", n, start, final, peak)
	// Use the ordinary steering commands in both directions. After a
	// manual stop the following point order may not inherit the bend.
	w.Command(pilot.ID, call)
	if !pilot.hoistRun || pilot.Action != "move" {
		t.Fatal("return order", pilot.notices)
	}
	steps(w, 9)
	w.Command(pilot.ID, Command{Op: "stop"})
	if pilot.hoistRun || pilot.Action != "idle" {
		t.Fatal("helm did not release")
	}
	w.Command(pilot.ID, call)
	seenEast, seenWest := false, false
	for j := 0; j < 1100 && pilot.Action == "move"; j++ {
		steps(w, 1)
		q := s.local(pilot.position().sub(s.center))
		if math.Abs(q.x) < 11 {
			if math.Hypot(q.y-liftAxis, q.z) > 2.1 {
				t.Fatal("out of lane", q)
			}
			seenEast = seenEast || (q.x > 3 && q.y > liftAxis+.5)
			seenWest = seenWest || (q.x < -3 && q.y < liftAxis-.5)
		}
	}
	final = s.local(pilot.position().sub(s.center))
	if !seenEast || !seenWest || pilot.hoistRun || pilot.Action != "idle" || math.Abs(final.x-16.25) > .1 {
		t.Fatal("return pass", final, seenEast, seenWest, pilot.notices)
	}

	d := &planetDistrict{}
	d.Annexes = []annexStation{{Area: 1, Station: &landingStation{Ready: 1}}}
	if d.overhead(5) {
		t.Fatal("wrong site")
	}
	d.Annexes[0].Area = 0
	d.Annexes[0].Station.Former = true
	b, _ := bodyAt(0, 3)
	z.serviceLift(b, d, 5)
	if z.hoist != e {
		t.Fatal("changed ID at transfer")
	}
	z.serviceLift(b, nil, 10)
	if z.hoist != nil || z.objects[e.ID] != nil || z.solid().model != nil {
		t.Fatal("stale installation")
	}
}
