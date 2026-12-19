package sim

import (
	"math"
	"strconv"
	"testing"
)

// Drive the public command and tick paths. No tests call advanceSlip or
// edit the distance the server selected after accepting an order.
func TestSlipStandoffAcrossGates(t *testing.T) {
	for _, dest := range []int{16, 64, 1} {
		t.Run(strconv.Itoa(dest), func(t *testing.T) {
			w := New()
			p := join(t, w, "test", 0)
			to := gateGrid(0, dest)
			w.Command(p.ID, Command{Op: "arrivalOrbit", Origin: 1, Value: to, RangeKM: 50})
			steps(w, alignTicks+flightTime(0, 0, to))
			if p.Action != "idle" || p.grid.info.Orbit != to {
				t.Fatal("not at gate", p.Self)
			}
			hub := &p.grid.gate
			for k := 2; k <= 100; k++ {
				d := float64(150+(k%29)) + hub.rim()
				if k%2 == 1 {
					d = -d
				}
				p.ship.X, p.ship.Y, p.ship.Z = hub.X, hub.Y, hub.Z+d
				p.Energy = 100
				leg := Command{Op: "slip", Origin: 1, Item: to, Target: hub.ID, RangeKM: k}
				w.Command(p.ID, leg)
				if p.Action != "align" || p.OrbitKM != k || p.GateMode != "" || p.Energy != 100 {
					t.Fatal("request", k, p.Action, p.OrbitKM, p.GateMode, p.Energy, p.notices)
				}
				steps(w, max(1, p.Alignment.Left))
				if p.Action != "slip" || p.OrbitKM != k || p.Energy != 65 || p.GateMode != "" {
					t.Fatal("launch", k, p.Self)
				}
				oldGap := distance(&p.ship, hub)
				// A further drag after the transition cannot move the endpoint.
				leg.RangeKM = 100 - k%99
				w.Command(p.ID, leg)
				f := p.Inbound
				for i := 1; i <= f.Ticks; i++ {
					w.Tick(nil)
					d, v := localSample(t, f, i)
					if p.Speed != v {
						t.Fatal("instantaneous speed", p.Speed, v)
					}
					expect := oldGap - d
					if diff := distance(&p.ship, hub) - expect; math.Abs(diff) > 1e-7 {
						t.Fatalf("gap %d tick %d delta %.9f", k, i, diff)
					}
				}
				if p.Action != "idle" || p.OrbitKM != 0 || p.slipStandOff != 0 || p.Speed != 100 || p.GateMode != "" || p.sector != 0 ||
					math.Abs(centerDistance(&p.ship, hub)-hub.rim()-float64(k)) > 1e-7 {
					t.Fatal("arrival", k, p.Self)
				}
			}
		})
	}
}

func TestSlipStandoffValidate(t *testing.T) {
	w := New()
	p := join(t, w, "test", 0)
	hub := &p.grid.gate
	p.ship.X, p.ship.Y, p.ship.Z = hub.X, hub.Y, hub.Z+160
	c := Command{Op: "slip", Target: hub.ID, Origin: 1, RangeKM: 70}
	w.Command(p.ID, Command{Op: "hold", Target: hub.ID, Value: 18})
	expect := p.ship
	reject := func(other Command) {
		t.Helper()
		e := p.Energy
		w.Command(p.ID, other)
		if p.Action != "hold" || p.OrbitKM != 18 || p.Target != hub.ID || p.ship != expect || p.Energy != e || p.slipStandOff != 0 {
			t.Fatal("changed prior order", other, p.Self)
		}
	}
	for _, k := range []int{-1, 1, 101, 500, 1 << 30} {
		bad := c
		bad.RangeKM = k
		reject(bad)
	}
	for _, edit := range []func(*Command){
		func(a *Command) { a.Target = "absent" },
		func(a *Command) { a.Origin = 2 },
		func(a *Command) { a.Origin = 0 },
		func(a *Command) { a.Item = 1 },
		func(a *Command) { a.Lane = 1 },
		func(a *Command) { a.Mode = "auto" },
		func(a *Command) { a.Target = p.ID },
	} {
		bad := c
		edit(&bad)
		reject(bad)
	}
	p.Energy = 34
	reject(c)
	p.Energy = 100
	p.ship.Z = hub.Z + 149.999
	expect = p.ship
	reject(c)
	p.ship.Z = hub.Z + 150
	w.Command(p.ID, c)
	if p.Action != "align" || p.OrbitKM != 70 {
		t.Fatal("exact boundary", p.Self)
	}
	steps(w, 3)
	w.Command(p.ID, Command{Op: "stop"})
	if p.Action != "idle" || p.OrbitKM != 0 || p.slipStandOff != 0 || p.Energy != 100 {
		t.Fatal("cancel", p.Self)
	}
	p.rest()
	p.ship.Z = hub.Z + 160
	// Without an override the original client still lands at 2 km.
	w.Command(p.ID, Command{Op: "slip", Target: hub.ID})
	completeSlip(t, w, p)
	if math.Abs(distance(&p.ship, hub)-2) > 1e-8 {
		t.Fatal("legacy", p.Self, p.ship)
	}
}

func TestSlipStandoffQueuedGate(t *testing.T) {
	w := New()
	p := join(t, w, "return", 16)
	to := gateGrid(16, 0)
	w.Command(p.ID, Command{Op: "transferOrbit", Origin: 17, Value: to})
	steps(w, alignTicks+flightTime(16, 0, to))
	hub := &p.grid.gate
	p.ship.X, p.ship.Y, p.ship.Z = hub.X, hub.Y, hub.Z-170
	p.Energy = 100
	w.Command(p.ID, Command{Op: "slip", Target: hub.ID, Origin: 17, Item: to, RangeKM: 15})
	steps(w, alignTicks+1)
	w.Command(p.ID, gateOrderForTest(16, 0, false))
	if p.OrbitKM != 15 || p.GateMode != "queued" || p.Action != "slip" {
		t.Fatal("lost approach", p.Self)
	}
	completeSlip(t, w, p)
	if p.sector != 16 || p.Action != "jump" || math.Abs(distance(&p.ship, hub)-15) > 1e-7 {
		t.Fatal("arrival", p.Self, p.ship)
	}
	steps(w, 85)
	if p.sector != 0 || !p.receiving() {
		t.Fatal("handoff", p.Self)
	}
}

// An S3 client may use a different standoff for every manoeuvre.
// Where the direct line crosses the station we must see a larger gap,
// never a position inside the asset or a second charge at the last tick.
func TestSlipStandoffHarbour(t *testing.T) {
	w := New()
	if err := w.JoinSession("ferry", "ferry", 0, nil, "s3"); err != nil {
		t.Fatal(err)
	}
	p := w.registry["ferry"]
	target := &p.grid.port
	f := p.flightSpace()
	if target.Kind != "station" || f.body.model == nil {
		t.Fatal("no physical port in test grid")
	}
	var adjusted, exact int
	for _, gap := range []int{2, 6, 25, 100} {
		for i := 0; i < 32; i++ {
			p.rest()
			p.stop()
			p.Energy = 100
			// Include chords towards the physical station centre, not just
			// the open side of its docking reference.
			phi := float64(i) * math.Pi / 16
			arm := axis3{math.Cos(phi), math.Sin(phi), .18 * math.Sin(3*phi)}.direction()
			if i == 0 {
				arm = f.body.center.sub(axis3{target.X, target.Y, target.Z}).direction()
			}
			a := axis3{target.X, target.Y, target.Z}.add(arm.mul(167))
			p.ship.X, p.ship.Y, p.ship.Z = a.x, a.y, a.z
			w.Command(p.ID, Command{Op: "slip", Origin: 1, Item: p.grid.info.Orbit, Target: target.ID, RangeKM: gap})
			if p.Action != "align" || p.OrbitKM != gap {
				t.Fatalf("station request declined %d: %+v", gap, p.Self)
			}
			for j := 0; j < 70 && p.Action == "align"; j++ {
				w.Tick(nil)
			}
			if p.Action != "slip" || p.Energy != 65 {
				t.Fatalf("failed to leave %d: %+v", gap, p.Self)
			}
			last := p.position()
			frames := p.Inbound.Ticks
			for tick := 0; tick < frames; tick++ {
				w.Tick(nil)
				if f.body.occupied(p.position(), f.radius) || f.body.cast(last, p.position().sub(last), f.radius).hit() {
					t.Fatalf("station intersection on leg %d tick %d", i, tick)
				}
				last = p.position()
			}
			landed := distance(&p.ship, target)
			if landed+1e-5 < float64(gap) || p.Speed != 100 || p.Action != "idle" || p.Docked || p.slipStandOff != 0 || p.OrbitKM != 0 || p.Energy < 65 {
				t.Fatalf("invalid standoff %.6f, want %d or clear: %+v", landed, gap, p.Self)
			}
			if landed > float64(gap)+1e-5 {
				adjusted++
			} else {
				exact++
			}
		}
	}
	if adjusted == 0 || exact < 96 {
		t.Fatalf("expected hits and clear paths: %d adjusted, %d exact", adjusted, exact)
	}
	t.Logf("station approaches: %d safety clearances, %d exact exits", adjusted, exact)
}

func TestSlipStandoffOtherAnchors(t *testing.T) {
	w := New()
	p := join(t, w, "assay", 0)
	z := p.grid
	// Keep the rest of this fixture well away from the station model.
	e := &Entity{ID: "fixed", X: 44, Y: 25, Z: 86, HP: 40}
	z.objects[e.ID] = e
	for _, kind := range []string{"beacon", "asteroid", "siphon", "ferry", "landmark", "echo", "breach"} {
		for _, gap := range []int{2, 23, 100} {
			p.rest()
			p.stop()
			p.Energy = 100
			p.ship.X, p.ship.Y, p.ship.Z = e.X, e.Y, -90
			e.Kind = kind
			w.Command(p.ID, Command{Op: "slip", Target: e.ID, Origin: 1, RangeKM: gap})
			if p.Action != "align" || p.OrbitKM != gap {
				t.Fatal(kind, p.Self)
			}
			completeSlip(t, w, p)
			if p.Action != "idle" || p.OrbitKM != 0 || math.Abs(distance(&p.ship, e)-float64(gap)) > 1e-6 {
				t.Fatal(kind, p.Self, distance(&p.ship, e))
			}
		}
	}
}
