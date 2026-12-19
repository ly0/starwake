package sim

import (
	"bytes"
	"encoding/json"
	"math"
	"testing"
)

func TestSlipMotion(t *testing.T) {
	w := New()
	p := join(t, w, "pilot", 0)
	z := &w.sectors[0]
	p.ship.Z = 165 // Clear line to the beacon above the commercial quay.
	origin := p.ship
	target := &z.gate
	w.Command(p.ID, Command{Op: "slip", Target: "beacon", X: 42, Y: -42, Value: 5})
	for i := 1; i < alignTicks; i++ {
		w.Tick(nil)
		if p.Action != "align" || p.Phase != float64(i)/alignTicks || math.Abs(distance(&origin, &p.ship)-starterDistance(i)) > 1e-6 || p.Speed != int(math.Round(1800*(1-math.Exp(-float64(i)/9)))) || p.Energy != 100 {
			t.Fatalf("alignment tick %d: %+v", i, p.Self)
		}
	}
	w.Tick(nil)
	if p.Action != "slip" || p.Energy != 65 || p.Phase != 0 || math.Abs(distance(&origin, &p.ship)-starterDistance(alignTicks)) > 1e-6 {
		t.Fatalf("launch: %+v", p.Self)
	}
	origin = p.ship
	before := distance(&origin, target)
	f := p.Inbound
	if f == nil || f.Kind != "local" || f.Entry != 1350 || f.Exit != 100 || math.Abs(f.Metres-(before-2)*1000) > .0001 {
		t.Fatal(f)
	}
	previous := p.Speed
	rising, falling := 0, 0
	for i := 1; i < f.Ticks; i++ {
		w.Command(p.ID, Command{Op: "stop"})
		w.Command(p.ID, Command{Op: "jump", Value: 1})
		w.Tick(nil)
		progress := float64(i) / float64(f.Ticks)
		expected, v := localSample(t, f, i)
		if p.Action != "slip" || p.Phase != progress || math.Abs(distance(&origin, &p.ship)-expected) > 1e-8 || p.Speed <= 0 {
			t.Fatalf("position or progress at %d: %+v", i, p.Self)
		}
		if p.Speed != v {
			t.Fatal("instantaneous speed", p.Speed, v)
		}
		if p.Speed > previous {
			if falling > 0 {
				t.Fatal("uncommanded acceleration during descent")
			}
			rising++
		} else {
			falling++
		}
		previous = p.Speed
	}
	w.Tick(nil)
	if p.Action != "idle" || p.Target != "" || p.Phase != 0 || p.Speed != 100 || p.Energy != min(100, 65+f.Ticks) || rising < 2 || falling < 2 || p.sector != 0 || math.Abs(distance(&p.ship, target)-2) > 1e-8 {
		t.Fatalf("arrival: %+v %+v", p.Self, p.ship)
	}
	b, _ := json.Marshal(p.Self)
	if bytes.Contains(b, []byte("phase")) {
		t.Fatal("inactive pilot sent a phase")
	}
}

// Observe the same beacon from behind the freight concourse.
func TestSlipBehindExchange(t *testing.T) {
	w := New()
	p := join(t, w, "pilot", 0)
	body := p.grid.solid()
	stop := flightCenter(&p.grid.port).sub(body.outbound().mul((stationLeadM + stationDepthM) * .001))
	beam := stop.sub(flightCenter(&p.grid.gate)).direction()
	start := stop.add(beam.mul(165))
	p.ship.X, p.ship.Y, p.ship.Z = start.x, start.y, start.z
	w.Command(p.ID, Command{Op: "slip", Target: "beacon"})
	steps(w, alignTicks-1)
	if p.Action != "align" {
		t.Fatal("never aligned")
	}
	chord := separationVector(&p.ship, &p.grid.gate)
	f := p.flightSpace()
	if !f.body.cast(p.position(), chord.mul(1-2/chord.length()), f.radius).hit() {
		t.Fatal("fixture misses the exchange")
	}
	w.Tick(nil)
	if p.Action != "idle" || p.Inbound != nil || p.Target != "" || p.Energy != 100 {
		t.Fatal("obstructed departure", p.Action, p.Energy)
	}
}

func TestSlipValidationAndCancellation(t *testing.T) {
	w := New()
	p := onSeam(t, w, "pilot", 0)
	onSeam(t, w, "escort", 0)
	z := p.grid
	slip := func(target string) { w.Command(p.ID, Command{Op: "slip", Target: target}) }
	p.ship.Z = -165
	z.rocks[1].HP = 0
	for _, target := range []string{"", "escort", "o14-t1", "o14-g1", "o14-a2", "missing"} {
		slip(target)
		if p.Action != "idle" {
			t.Fatalf("bad destination accepted: %q", target)
		}
	}
	p.Energy = 34
	slip("o14-beacon")
	if p.Action != "idle" || p.Energy != 34 {
		t.Fatal("accepted underpowered drive")
	}
	p.Energy = 100
	slip("o14-a1")
	steps(w, 11)
	w.Command(p.ID, Command{Op: "stop"})
	if p.Action != "idle" || p.Phase != 0 || p.Energy != 100 {
		t.Fatal("stop failed to cancel free alignment")
	}
	p.rest() // Start a fresh alignment below the launch threshold.
	slip("o14-a1")
	steps(w, 1)
	still := p.velocity
	slip("o14-port")
	if p.velocity != still {
		t.Fatal("retarget reset velocity")
	}
	if p.Phase != 0 || p.Target != "o14-port" || p.Action != "align" {
		t.Fatal("retarget did not restart alignment")
	}
	steps(w, 4)
	w.Command(p.ID, Command{Op: "move", X: 1})
	if p.Phase != 0 || p.Action != "move" || p.Energy != 100 {
		t.Fatal("normal move did not cancel alignment")
	}
	// Moving the test pilot back to the cluster must not turn an
	// existing conventional course into a short jump.
	p.ship.Z = 0
	slip("o14-a1")
	if p.Action != "move" {
		t.Fatal("accepted close vector")
	}
	p.ship.X, p.ship.Y, p.ship.Z = 0, 0, -165
	p.rest()
	slip("o14-a1")
	if p.Action != "align" {
		t.Fatal("retarget refused", p.Action, p.Energy, distance(&p.ship, &z.rocks[0].Entity))
	}
	z.rocks[0].HP = 0
	steps(w, 12)
	if p.Action != "idle" || p.Energy != 100 {
		t.Fatal("depletion during alignment should cancel", p.Action, p.Energy, p.Speed)
	}
	p.rest()
	p.Energy = 35
	slip("o14-a3")
	w.Command(p.ID, Command{Op: "boost"})
	steps(w, 18)
	if p.Action != "idle" || p.Energy != 23 || p.Speed == 0 {
		t.Fatal("launch failed to recheck energy")
	}
	p.Energy = 100
	p.rest()
	p = join(t, w, "station-fix", 0)
	z = p.grid
	p.ship.X, p.ship.Y, p.ship.Z = z.port.X+149.999, z.port.Y, z.port.Z
	slip("port")
	if p.Action != "idle" {
		t.Fatal("accepted destination closer than 150 km")
	}
	p.ship.X = z.port.X + 150
	slip("port")
	completeSlip(t, w, p)
	if p.Action != "idle" || p.Docked || math.Abs(distance(&p.ship, &z.port)-2) > 1e-8 {
		t.Fatal("150 km slip must stop outside the station")
	}
}

func TestSlipCombatAndDepletion(t *testing.T) {
	w := New()
	p := onSurvey(t, w, "pilot", 1, 13)
	a := onSurvey(t, w, "adversary", 1, 13)
	z := p.grid
	p.ship.X, p.ship.Y = -32, -10
	a.ship.X, a.ship.Y = -29, -11
	p.ship.Z, a.ship.Z = -165, -165
	acquireForTest(t, z, a, &p.ship)
	w.Command(p.ID, Command{Op: "slip", Target: "o13-a2"})
	steps(w, alignTicks)
	// Depletion after launch cannot change the committed trajectory.
	z.rocks[1].HP = 0
	w.Command(a.ID, Command{Op: "attack", Target: p.ID})
	w.Tick(nil)
	if p.Action != "slip" || p.Shield != p.MaxShield || a.contactFor(p.ID) != nil || a.Fire != "" {
		t.Fatal("committed slip retained a local target lock")
	}
	completeSlip(t, w, p)
	if p.Action != "idle" || math.Abs(distance(&p.ship, &z.rocks[1].Entity)-2) > 1e-8 {
		t.Fatal("depletion interrupted flight")
	}
}
