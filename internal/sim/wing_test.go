package sim

import (
	"fmt"
	"math"
	"sync"
	"testing"
)

func TestWingBands(t *testing.T) {
	var gates, stations int
	minKM := math.Inf(1)
	for id, s := range geo.Stars {
		for way := range s.Ways {
			if hasStation(id, way) {
				stations++
			} else if exitAt(id, way) >= 0 {
				gates++
			} else {
				continue
			}
			hub := radialAnchor(id, way)
			l := ConvoyLeg{System: id, To: way}
			var group [FleetLimit]axis3
			for n := range group {
				q := l.seat("", n)
				a := axis3{q.X, q.Y, q.Z}
				if math.Abs(q.X) > 48 || math.Abs(q.Y) > 48 || math.Abs(q.Z) > 48 || math.Abs(a.sub(axis3{hub.X, hub.Y, hub.Z}).length()-hub.rim()-gateDropKM) > 1e-8 {
					t.Fatal(id, way, n, a)
				}
				for _, b := range group[:n] {
					minKM = min(minKM, a.sub(b).length())
				}
				group[n] = a
			}
		}
	}
	t.Logf("%d stations + %d gates · %.5f km minimum spacing", stations, gates, minKM)
	if gates == 0 || stations == 0 || minKM < 1.5 {
		t.Fatal("approaches")
	}
}

func TestWingHandover(t *testing.T) {
	w := New()
	var ids []string
	var ships []*pilot
	slow := 0
	for i := range FleetLimit {
		name := fmt.Sprintf("pilot-%02d", i)
		p := join(t, w, name, 0)
		p.Class = i % len(geo.WarpSpeed)
		p.ship.Class = p.Class
		if geo.WarpSpeed[p.Class] < geo.WarpSpeed[slow] {
			slow = p.Class
		}
		ids = append(ids, name)
		ships = append(ships, p)
	}
	observer := join(t, w, "observer", 0)
	here := 0
	for j, to := range []int{gateGrid(0, 16), gateGrid(0, 1), 18, 0} {
		l := ConvoyLeg{int64(j + 1), 0, here, to}
		for _, p := range ships {
			p.Energy = 100
			if err := w.EnrolWing(p.ID, l); err != nil {
				t.Fatal(err)
			}
		}
		if _, _, err := w.CheckWing(l, ids, true); err == nil {
			t.Fatal("cold start")
		}
		steps(w, readyTicks)
		list, pace, err := w.CheckWing(l, ids, true)
		if err != nil || len(list) != FleetLimit || pace != slow {
			t.Fatal(list, pace, err)
		}
		// The fixture changes the hull id but retains the test pilot's
		// fitted sublight drive. The common flight must use both.
		clock := flightSpec{Rate: geo.WarpSpeed[slow], Cruise: float64(ships[slow].stats.Drive.Cruise)}
		frames := inboundCurve(orbitAU(0, here, to)*kmAU*1000, clock.Rate, clock.Cruise).Ticks
		var ends [FleetLimit]axis3
		for i, p := range ships {
			_, _, flying, leg := w.FormationPosition(p.ID)
			charge := 100 - foldCost(l.System, here, to, p.Class)
			if !flying || leg == nil || leg.Pace == nil || *leg.Pace != slow || leg.Class != p.Class || leg.Clock == nil || *leg.Clock != clock || !p.crossing() || p.Wing == nil || p.Wing != ships[0].Wing || p.voyage.Frames != frames || p.Energy != charge || p.bound != 0 || p.Fix != nil {
				t.Fatal("formation", i, p.Self)
			}
			ends[i] = p.grid.pilotTrack(p).at(1)
		}
		markStep := nearestFlightSample(ships[0].Inbound, orbitAU(0, here, to), .5)
		steps(w, markStep)
		if j == 0 {
			for _, p := range ships {
				w.Command(p.ID, Command{Op: "bookmark", Mode: "pass", Origin: 1, Item: here, Value: to})
				if len(p.Markers) != 1 {
					t.Fatal("midpoint", p.notices)
				}
				m := p.Markers[0]
				if m.Orbit != ships[0].Markers[0].Orbit {
					t.Fatal("profile mismatch")
				}
				pt := waySpace(0, m.Orbit).add(axis3{m.X, -m.Y, m.Z})
				if pt.sub(p.grid.pilotTrack(p).at(p.crossingFraction(markStep))).length() > 1e-4 {
					t.Fatal("midcourse mark drift")
				}
			}
		}
		steps(w, frames-markStep-1)
		for _, p := range ships {
			if !p.crossing() || p.grid.info.Orbit != here || p.slipTicks != frames-1 {
				t.Fatal("early")
			}
		}
		steps(w, 1)
		for i, p := range ships {
			if p.crossing() || p.Wing != nil || p.Action != "idle" || p.grid.info.Orbit != to || p.sector != 0 || p.Docked {
				t.Fatal("late / automatic onward motion", p.Self)
			}
			if p.grid.chartPosition(&p.ship).sub(ends[i]).length() > 1e-4 {
				t.Fatal("missed drop")
			}
			hub := radialAnchor(0, to)
			if math.Abs(distance(&p.ship, &hub)-gateDropKM) > 1e-8 {
				t.Fatal("radius")
			}
		}
		if observer.Action != "idle" || observer.grid.info.Orbit != 0 || observer.Wing != nil {
			t.Fatal("observer affected")
		}
		here = to
	}
}

func TestWingWithdrawAndRefuse(t *testing.T) {
	w := New()
	a, b := join(t, w, "first", 0), join(t, w, "second", 0)
	l := ConvoyLeg{47, 0, 0, gateGrid(0, 16)}
	for _, q := range []ConvoyLeg{{0, 0, 0, l.To}, {1, 0, 0, 0}, {1, 0, 0, 1}, {1, 0, 1, l.To}, {1, 0, 0, 33832974}, {1, 4096, 0, 10}, {1, -1, 0, -1}} {
		if w.EnrolWing(a.ID, q) == nil {
			t.Fatal("bad course", q)
		}
	}
	b.Docked = true
	if w.EnrolWing(b.ID, l) == nil {
		t.Fatal("docked")
	}
	b.Docked = false
	for _, p := range []*pilot{a, b} {
		if err := w.EnrolWing(p.ID, l); err != nil {
			t.Fatal(err)
		}
	}
	steps(w, readyTicks)
	guard := func(ids ...string) {
		if _, _, err := w.CheckWing(l, ids, true); err == nil || a.Energy != 100 || a.crossing() || b.crossing() {
			t.Fatal("partial departure")
		}
	}
	guard(a.ID)
	guard(a.ID, a.ID)
	guard(a.ID, "gone")
	b.Energy = 27
	guard(a.ID, b.ID)
	b.Energy = 100
	w.Command(b.ID, Command{Op: "stop"})
	w.Command(b.ID, Command{Op: "standby", Origin: 1, Value: l.To})
	steps(w, readyTicks)
	guard(a.ID, b.ID)
	w.WithdrawWing(b.ID, l.Ref)
	w.WithdrawWing(a.ID, l.Ref+1)
	if b.Action != "standby" || a.bound != l.Ref {
		t.Fatal("stale cancellation")
	}
	w.WithdrawWing(a.ID, l.Ref)
	if a.Action != "idle" {
		t.Fatal("stuck on course")
	}
}

func TestWingAtomicStep(t *testing.T) {
	w := New()
	ids := []string{"left", "right"}
	l := ConvoyLeg{1, 0, 0, gateGrid(0, 16)}
	for _, id := range ids {
		join(t, w, id, 0)
		if err := w.EnrolWing(id, l); err != nil {
			t.Fatal(err)
		}
	}
	steps(w, readyTicks)
	var g sync.WaitGroup
	g.Add(3)
	go func() { defer g.Done(); steps(w, 5) }()
	go func() { defer g.Done(); w.Command(ids[1], Command{Op: "stop"}) }()
	go func() { defer g.Done(); w.CheckWing(l, ids, true) }()
	g.Wait()
	a, b := w.registry[ids[0]], w.registry[ids[1]]
	if a.crossing() != b.crossing() || (a.crossing() && a.Phase != b.Phase) {
		t.Fatal("non-atomic commit")
	}
}

func TestWingUndock(t *testing.T) {
	for _, id := range []int{0, 1, 20, 2047, 4095} {
		w := New()
		var crew []*pilot
		for i := 0; i < SectorLimit; i++ {
			p := join(t, w, fmt.Sprintf("depart-%d", i), id)
			p.grid.dock(p)
			crew = append(crew, p)
		}
		for i, p := range crew {
			w.Command(p.ID, Command{Op: "undock"})
			z := p.grid
			if p.Docked || distance(&p.ship, &z.port) > 4.89 || !p.face.valid() {
				t.Fatal(id, i, "outside apron")
			}
			if i == 0 && p.position().sub(flightCenter(&z.port)).sub(z.solid().outbound().mul(math.Sqrt2)).length() > 1e-9 {
				t.Fatal("first ship missed the axis")
			}
			for _, q := range crew[:i] {
				if d := distance(&p.ship, &q.ship); d < .88 {
					t.Fatal(id, i, "overlap", d)
				}
			}
		}
	}
}
