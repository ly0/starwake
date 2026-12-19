package sim

import (
	"math"
	"testing"
)

func gateOrderForTest(id, dest int, auto bool) Command {
	c := Command{Op: "jump", Origin: id + 1, Target: gateID(id, dest), Value: dest}
	if auto {
		c.Mode = "auto"
	}
	return c
}

// Follow both clients in the same world. The handoff uses the same ships,
// fit and phase clock. Only their explicit decision may alter the endpoint.
func TestGateHandVsRoute(t *testing.T) {
	w := New()
	a := join(t, w, "hand", 0)
	b := join(t, w, "route", 0)
	for _, p := range []*pilot{a, b} {
		w.Command(p.ID, gateOrderForTest(0, 16, p == b))
		if p.Action != "spool" || p.voyage.After != "jump" {
			t.Fatal("bad departure", p.Self)
		}
	}
	if a.OrbitKM != 2 || b.OrbitKM != 10 {
		t.Fatal("wrong exit order", a.OrbitKM, b.OrbitKM)
	}
	gate := gateGrid(0, 16)
	steps(w, alignTicks+flightTime(0, 0, gate))
	check := func(p *pilot, km float64) {
		t.Helper()
		if p.Action != "jump" || p.grid.info.Orbit != gate || p.Speed != 100 || math.Abs(distance(&p.ship, &p.grid.gate)-km) > 1e-7 {
			t.Fatal("drop", km, p.Self, p.ship)
		}
	}
	check(a, 2)
	check(b, 10)
	ticks := 0
	for b.sector == 0 && ticks < 90 {
		prev := b.ship
		w.Tick(nil)
		ticks++
		if a.sector != 16 || math.Abs(distance(&a.ship, &a.grid.gate)-12) > 1e-6 || !a.receiving() {
			t.Fatal("manual transit", a.Self)
		}
		if b.sector == 0 {
			if b.Action != "jump" || b.Speed == 0 || distance(&prev, &b.ship) > .361 || distance(&b.ship, &b.grid.gate) <= 2.5-1e-6 {
				t.Fatal("not on normal drive", ticks, b.Self)
			}
		}
	}
	if b.sector != 16 || b.entry.Steps != 300 || ticks < 22 || math.Abs(distance(&b.ship, &b.grid.gate)-12) > 1e-7 {
		t.Fatal("route duration or receiving pad", ticks, b.Self, b.entry)
	}
	t.Log("ticks to handover after landing, manual", 1, "autopilot", ticks)
}
func TestGateLocalRangeAndCancel(t *testing.T) {
	w := New()
	p := join(t, w, "shore", 0)
	to := gateGrid(0, 16)
	w.Command(p.ID, Command{Op: "arrivalOrbit", Origin: 1, Item: 0, Value: to, RangeKM: 10})
	steps(w, alignTicks+flightTime(0, 0, to))
	if p.Action != "idle" || p.sector != 0 || math.Abs(distance(&p.ship, &p.grid.gate)-10) > 1e-6 {
		t.Fatal("observation landing")
	}
	send := gateOrderForTest(0, 16, false)
	w.Command(p.ID, send)
	steps(w, 6)
	if p.Action != "jump" || p.Speed == 0 || distance(&p.ship, &p.grid.gate) < 8 || p.Energy < 35 {
		t.Fatal("normal drive only", p.Self)
	}
	w.Command(p.ID, Command{Op: "stop"})
	steps(w, 92)
	if p.sector != 0 || p.Action != "idle" || p.GateMode != "" || p.Speed != 0 {
		t.Fatal("couldn't cancel", p.Self)
	}
	e := &p.grid.gate
	for _, tc := range []struct {
		d      float64
		auto   bool
		action string
		end    float64
	}{
		{149.999, false, "jump", 0}, {150, true, "align", 10}, {172, false, "align", 2},
	} {
		p.ship.X, p.ship.Y, p.ship.Z = e.X, e.Y, e.Z+tc.d+e.rim()
		p.Energy = 100
		w.Command(p.ID, gateOrderForTest(0, 16, tc.auto))
		if p.Action != tc.action {
			t.Fatal(tc, p.Self)
		}
		if tc.action == "align" {
			completeSlip(t, w, p)
			if p.Action != "jump" || math.Abs(distance(&p.ship, e)-tc.end) > 1e-6 {
				t.Fatal("slip handoff", tc, p.Self)
			}
		}
		w.Command(p.ID, Command{Op: "stop"})
	}
	for _, d := range []float64{2.5001, 2.5, 2.0} {
		p.ship.X, p.ship.Y, p.ship.Z = e.X, e.Y, e.Z+d+e.rim()
		if d > 2.5 {
			if p.intercept(p.drive(), e, gateUseKM+e.rim(), true) && distance(&p.ship, e) > 2.5+1e-8 {
				t.Fatal("early transfer")
			}
			p.rest()
			continue
		}
		if !p.intercept(p.drive(), e, gateUseKM+e.rim(), true) {
			t.Fatal("late transfer", d)
		}
	}
}
func TestGateQueuedArrival(t *testing.T) {
	w := New()
	p := join(t, w, "queue", 16)
	to := gateGrid(16, 0)
	w.Command(p.ID, Command{Op: "arrivalOrbit", Value: to, Origin: 17, RangeKM: 20})
	steps(w, alignTicks+2)
	if p.Action != "cross" {
		t.Fatal("no flight", p.Self)
	}
	old := p.voyage
	for _, op := range []Command{gateOrderForTest(16, 48, false), gateOrderForTest(16, 0, true), {Op: "jump", Origin: 1, Target: gateID(16, 0), Value: 0}} {
		w.Command(p.ID, op)
		if p.voyage != old || p.GateMode != "" {
			t.Fatal("invalid queue accepted", op)
		}
	}
	w.Command(p.ID, gateOrderForTest(16, 0, false))
	if p.GateMode != "queued" || p.voyage.After != "jump" || p.OrbitKM != 20 || p.voyage.Gate != 0 {
		t.Fatal("zero ID or landing lost", p.Self)
	}
	steps(w, flightTime(16, 0, to)-2)
	if p.Action != "jump" || p.sector != 16 || math.Abs(distance(&p.ship, &p.grid.gate)-20) > .01 {
		t.Fatal("queued flight changed endpoint", p.Self)
	}
	steps(w, 85)
	if p.sector != 0 || !p.receiving() || p.GateMode != "" {
		t.Fatal("queue didn't reach reciprocal gate", p.Self)
	}
}
