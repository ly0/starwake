package sim

import (
	"math"
	"slices"
	"testing"
)

// A route longer than twice the receiver range has three distinct phases.
// The departing port fades, then neither end is audible, then the far gate
// appears. Another moving hull remains audible alongside the receiver.
// No interpolation or visibility table from the client is supplied.
func TestSweepOnARealFold(t *testing.T) {
	w := New()
	const dest = 35
	p := join(t, w, "moving", 0)
	q := join(t, w, "PrivatePilotTogether", 0)
	join(t, w, "PrivatePilotPier", 0)
	ringPilot(t, w, 0, geo.Stars[0].Links[slices.Index(geo.Stars[0].Gates, dest)], "PrivatePilotRemote", "")
	for _, x := range []*pilot{p, q} {
		w.Command(x.ID, Command{Op: "transferOrbit", Origin: 1, Value: dest})
		if x.Action != "spool" {
			t.Fatal("fold refused", x.Action)
		}
	}
	frame := flightTime(0, 0, dest)
	cmd := beamAt(0, 0, dest, 3600, 12)
	// Requests before leaving the grid keep normal observation semantics.
	if a := readBeam(t, w, p, cmd); a.Ride != nil || slices.Contains(a.Beacons, 0) || len(a.Crews) != 0 {
		t.Fatal(a)
	}
	steps(w, spoolTicks-1)
	var states []int
	prev := -1.
	for tick := 1; tick < frame; tick++ {
		if tick%sweepFrames != 1 {
			steps(w, 1)
			continue
		}
		a := readBeam(t, w, p, cmd)
		if a.Ride == nil || a.Ride.To != dest || a.Way != 0 || a.Range != cmd.RangeKM || a.Problem != "" || a.Ride.Fraction <= prev || a.Ride.Fraction > 1 {
			t.Fatalf("tick %d phase %+v report %+v", tick, a.Ride, a)
		}
		prev = a.Ride.Fraction
		got := axis3{a.Eye[0], a.Eye[1], a.Eye[2]}
		if err := got.sub(p.grid.pilotTrack(p).at(prev)).length(); err > 1e-5 {
			t.Fatal("receiver location", err)
		}
		for i := range geo.Stars[0].Ways {
			in := got.sub(waySpace(0, i)).length() <= float64(cmd.RangeKM)
			if slices.Contains(a.Beacons, i) != in {
				t.Fatal("wrong measured range", i, tick, in)
			}
		}
		hits := 0
		if slices.Contains(a.Beacons, 0) {
			hits |= 1
		}
		if slices.Contains(a.Beacons, dest) {
			hits |= 2
		}
		if len(states) == 0 || states[len(states)-1] != hits {
			states = append(states, hits)
		}
		local := 0
		if hits != 0 {
			local = 1
		}
		if !slices.Equal(a.Crews, []sweepCount{{Class: 0, Local: local, Crossing: 1}}) {
			t.Fatal("self, wing or endpoint contact", tick, hits, a.Crews)
		}
		if tick == 1 {
			// Repeated requests cannot outrun normal receiver recovery.
			if a := readBeam(t, w, p, cmd); a.Wait != 1200 || a.Problem == "" || a.Ride != nil || a.Beacons != nil {
				t.Fatal(a)
			}
			tick++
		}
	}
	if !slices.Equal(states, []int{1, 0, 2}) {
		t.Fatal(states)
	}
	steps(w, 1)
	if p.grid.info.Orbit != dest || p.Action != "idle" || p.grid != q.grid {
		t.Fatal("measurement altered flight")
	}
	steps(w, sweepFrames)
	if a := readBeam(t, w, p, beamAt(0, dest, 0, 3600, 12)); a.Ride != nil || len(a.Crews) != 0 || slices.Contains(a.Beacons, dest) {
		t.Fatal(a)
	}
	t.Logf("%.6f AU · %d frames · detected ends %v", orbitAU(0, 0, dest), frame, states)
}

func TestSweepInReverseAndLastFrame(t *testing.T) {
	w := New()
	p := join(t, w, "pilot", 0)
	const dest = 34
	w.Command(p.ID, Command{Op: "transferOrbit", Origin: 1, Value: dest})
	steps(w, spoolTicks)
	steps(w, nearestFlightSample(p.Inbound, orbitAU(0, 0, dest), .5)-1)
	a := readBeam(t, w, p, beamAt(0, 0, 0, 10, 12))
	if a.Ride == nil || math.Abs(a.Ride.Fraction-.5) > .04 || !slices.Contains(a.Beacons, 0) || slices.Contains(a.Beacons, dest) || len(a.Crews) != 0 {
		t.Fatal("aft measurement", a)
	}
	steps(w, p.voyage.Frames-p.slipTicks-1)
	// The last report precedes handoff, even though Step leaves us on the next grid.
	a = readBeam(t, w, p, beamAt(0, 0, dest, 3600, 6))
	if a.Ride == nil || a.Ride.Fraction != 1 || a.Way != 0 || !slices.Contains(a.Beacons, dest) || p.grid.info.Orbit != dest {
		t.Fatal("handoff", a)
	}
	a = readBeam(t, w, p, beamAt(0, 0, 0, 10, 12))
	if a.Problem == "" || a.Ride != nil {
		t.Fatal("stale grid", a)
	}
}
