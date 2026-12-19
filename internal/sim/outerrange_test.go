package sim

import (
	"math"
	"testing"
)

// Keep the test independent from camera culling and flight-marker code.
// The central object radii are the measured rendering convention in
// web/parallax.js. Planet and moon radii belong to the immutable chart.
func TestExpandedLocalVolumes(t *testing.T) {
	primary := []float64{695700, 1120000, 3100000, 7300, 670000, 50, 18}
	if localLimitKM*100 > math.MaxInt16 {
		t.Fatal("stream coordinate overflow")
	}
	n, gates, ports := 0, 0, 0
	minGap, minHeight := math.Inf(1), math.Inf(1)
	outside := func(v axis3, extent float64) float64 {
		return axis3{max(0, math.Abs(v.x)-extent), max(0, math.Abs(v.y)-extent), max(0, math.Abs(v.z)-extent)}.length()
	}
	for id, a := range geo.Stars {
		var boxes []axis3
		for i := range a.Ways {
			origin := gridOrigin(id, i)
			limit := chartLimit(id, i)
			if limit < 192 || limit > localLimitKM {
				t.Fatal("bad envelope", id, i, limit)
			}
			n++
			if hasStation(id, i) {
				ports++
			}
			if exitAt(id, i) >= 0 {
				gates++
			}
			for j, b := range boxes {
				gap := outside(origin.sub(b), limit+chartLimit(id, j))
				if gap <= 0 {
					t.Fatal("overlapping fixed grids", id, j, i)
				}
				minGap = min(minGap, gap)
			}
			boxes = append(boxes, origin)
			verify := func(j int, c axis3, r float64) {
				gap := outside(origin.sub(c), limit) - r
				if gap <= 0 {
					t.Fatal("grid intersects solid", id, i, j, gap)
				}
				minHeight = min(minHeight, gap)
			}
			verify(-1, axis3{}, primary[a.Star])
			for j, b := range a.Bodies {
				verify(j, axis3{float64(b[0]), float64(b[1]), float64(b[2])}, float64(b[3]))
			}
		}
	}
	if gates != 11088 || ports != 15206 || n != 115712 {
		t.Fatal(n, gates, ports)
	}
	t.Logf("static sites=%d, port=%d, gate=%d, gap to other volume %.4f km, solid clearance %.4f km", n, ports, gates, minGap, minHeight)
}

func TestOuterRangeHandoverAndSave(t *testing.T) {
	r := berth(t)
	r.do(Command{Op: "undock"})
	for _, sign := range []float64{1, -1} {
		x := sign * localLimitKM
		// A manual point order flies straight. The diagonal between
		// opposite corners now crosses the station. Fly the outer edge
		// first and keep testing all six signed limits.
		if sign < 0 {
			r.do(Command{Op: "move", X: -x, Y: -x, Z: -x})
			for i := 0; i < 4200 && r.p.Action != "idle"; i++ {
				r.World.Tick(nil)
			}
			if r.p.position() != (axis3{-x, -x, -x}) || r.p.velocity != (axis3{}) {
				t.Fatal("corner", r.p.position())
			}
		}
		r.do(Command{Op: "move", X: x, Y: -x, Z: x})
		for i := 0; i < 4200 && r.p.Action != "idle"; i++ {
			r.World.Tick(nil)
		}
		at := func() {
			a := r.p.ship
			if a.X != x || a.Y != -x || a.Z != x {
				t.Fatal("drift", x, a.X, a.Y, a.Z)
			}
		}
		at()
		r.do(Command{Op: "bookmark", Mode: "add", Note: "远望"})
		r.reload(t, 1)
		at()
		for _, value := range []float64{localLimitKM + .001, -localLimitKM - .001, math.Inf(1), math.NaN()} {
			if inVolume(x, x, value) || inVolume(x, value, x) || inVolume(value, x, x) {
				t.Fatal("invalid bound")
			}
		}
	}
	if len(r.p.Markers) != 2 {
		t.Fatal(r.p.Markers)
	}
	p := r.p
	gate := gateGrid(0, 16)
	r.do(Command{Op: "arrivalOrbit", Origin: 1, Value: gate, RangeKM: 100, Lane: laneAbove})
	if p.Alignment == nil || !p.Alignment.Runway || p.Alignment.Left != -1 {
		t.Fatal("missing clearance maneuver", p.Alignment)
	}
	for i := 0; i < 128 && p.Action == "spool"; i++ {
		prev := p.ship
		r.World.Tick(nil)
		if distance(&p.ship, &prev) > .36001 || !inVolume(p.ship.X, p.ship.Y, p.ship.Z) {
			t.Fatal("impossible clearance", prev, p.ship)
		}
	}
	if !p.crossing() {
		t.Fatal("failed to gain clearance", p.Self)
	}
	steps(r.World, flightTime(0, 0, gate))
	perch := 100 + p.grid.gate.rim()
	if p.grid.info.Orbit != gate || math.Abs(distance(&p.ship, &p.grid.gate)-100) > 1e-8 || p.ship.Z != perch {
		t.Fatal("incorrect gate arrival", p.ship, p.grid.info)
	}
	// An immediate handover must preserve both the exact perch and
	// the signed exit vector. A full second offline then covers five
	// unpowered steps. Independently integrate that clear radial arc.
	start, exit, drive := p.position(), p.velocity, p.drive()
	if exit.z >= -driftFloor {
		t.Fatal("missing inbound velocity at the gate", exit)
	}
	r.reload(t, 0)
	if r.p.ship.Z != perch || r.p.grid.info.Orbit != gate || r.p.velocity != exit {
		t.Fatal("lost 100 km perch or exit velocity")
	}
	r.do(Command{Op: "slip", Target: r.p.grid.gate.ID})
	if r.p.Action != "idle" || r.p.ship.Z != perch || r.p.velocity != exit {
		t.Fatal("arrival range cannot be used to start a short slip", r.p.ship)
	}
	r.reload(t, 1)
	delta, residual := drive.advance(exit, axis3{}, 1)
	want := start.add(delta)
	if r.p.grid.info.Orbit != gate || r.p.ship.Z >= perch || r.p.position().sub(want).length() > 1e-9 || r.p.velocity.sub(residual).length() > 1e-10 {
		t.Fatal("inbound coast on rejoin", r.p.position(), want, r.p.velocity, residual)
	}
	resumed := r.p.position()
	r.do(Command{Op: "slip", Target: r.p.grid.gate.ID})
	if r.p.Action != "idle" || r.p.position() != resumed {
		t.Fatal("residual drift incorrectly enabled short slip")
	}
	r.do(Command{Op: "approach", Target: r.p.grid.gate.ID})
	for n := 0; n < 460 && r.p.Action == "approach"; n++ {
		prev := r.p.ship
		steps(r.World, 1)
		if distance(&prev, &r.p.ship) > .36001 {
			t.Fatal("100 km perch must be left under normal thrust")
		}
	}
	if distance(&r.p.ship, &r.p.grid.gate) > gateUseKM || r.p.Action != "idle" {
		t.Fatal("must return to transfer area", r.p.ship)
	}
}
