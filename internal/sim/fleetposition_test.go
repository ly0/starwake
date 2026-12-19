package sim

import (
	"sync"
	"testing"
)

func TestFormationPosition(t *testing.T) {
	w := New()
	p := join(t, w, "captain", 0)
	gate := gateGrid(0, 16)
	check := func(orbit int, moving bool, open bool) {
		t.Helper()
		a, way, active, leg := w.FormationPosition(p.ID)
		if a != 0 || way != orbit || moving != active || open != (leg != nil) {
			t.Fatal(a, way, active, leg)
		}
		if leg != nil && (leg.Class != p.Class || leg.From != 0 || leg.To != gate || leg.Frames != flightTime(0, 0, gate) || leg.Elapsed != p.slipTicks) {
			t.Fatal(leg)
		}
	}
	check(0, false, false)
	w.Command(p.ID, Command{Op: "arrivalOrbit", Origin: 1, Value: gate, Lane: laneAbove, RangeKM: 14})
	steps(w, spoolTicks-1)
	check(0, false, false)
	steps(w, 1)
	for t := 0; t < flightTime(0, 0, gate); t++ {
		check(-1, true, true)
		w.Tick(nil)
	}
	check(gate, false, false)
	mark := bookmark{Orbit: 33832974, X: 1.51, Y: .9, Z: -.7, Name: "私人航点"}
	p.Markers = []bookmark{mark}
	w.Command(p.ID, backToMark(mark, 0, gate))
	steps(w, spoolTicks)
	check(-1, true, false)
	steps(w, p.voyage.Frames)
	check(-1, false, false)
	w.Command(p.ID, Command{Op: "transferOrbit", Origin: 1, Item: mark.Orbit, Value: 0})
	steps(w, spoolTicks)
	check(-1, true, false)
	steps(w, p.voyage.Frames)
	check(0, false, false)
	pin := bookmark{Orbit: gate, X: 1.6, Y: .82, Z: 3.12, Name: "门外坐标"}
	p.Markers = []bookmark{pin}
	w.Command(p.ID, backToMark(pin, 0, 0))
	steps(w, spoolTicks)
	check(-1, true, false)
	steps(w, p.voyage.Frames)
	check(gate, false, false)
	w.Leave(p.ID)
	if a, _, b, c := w.FormationPosition(p.ID); a != -1 || b || c != nil {
		t.Fatal("offline")
	}
}

func TestFormationAcrossSteps(t *testing.T) {
	w := New()
	p := join(t, w, "courier", 0)
	gate := gateGrid(0, 16)
	var g sync.WaitGroup
	g.Add(2)
	go func() {
		defer g.Done()
		for n := 0; n < 30; n++ {
			a, b := 0, gate
			if n%2 == 1 {
				a, b = b, a
			}
			w.Command(p.ID, Command{Op: "transferOrbit", Origin: 1, Item: a, Value: b})
			steps(w, spoolTicks+flightTime(0, a, b)+3)
		}
	}()
	go func() {
		defer g.Done()
		for i := 0; i < 15000; i++ {
			a, b, on, leg := w.FormationPosition(p.ID)
			if a != 0 || on != (b < 0) || on != (leg != nil) || leg != nil && (leg.Elapsed > leg.Frames || leg.From == leg.To) {
				t.Error(a, b, on, leg)
				return
			}
		}
	}()
	g.Wait()
}
