package sim

import (
	"math"
	"testing"
)

func TestDriveReadyBoundaries(t *testing.T) {
	m := envelope{limit: 2, tau: 1.8}
	axis := axis3{1, 0, 0}
	for _, test := range []struct {
		speed, angle float64
		want         bool
	}{
		{0, 0, false}, {1.49999999, 0, false}, {1.5, 0, true}, {1.51, 4.99999, true},
		{1.51, 5.00001, false}, {2, 90, false}, {2, 180, false}, {6, 4, true},
	} {
		a := test.angle * math.Pi / 180
		v := axis3{math.Cos(a) * test.speed, 0, math.Sin(a) * test.speed}
		if m.aligned(v, axis) != test.want || (m.wait(v, axis) == 0) != test.want {
			t.Fatal(test, v, m.wait(v, axis))
		}
	}
	if m.wait(axis.mul(-2), axis) <= m.wait(axis3{}, axis) {
		t.Fatal("opposing velocity should take longer than a cold start")
	}
}

func TestDriveManualAndReverse(t *testing.T) {
	w := New()
	p := join(t, w, "rudder", 0)
	cmd := Command{Op: "cruise", Origin: 1, Value: 70, Mode: "along", X: .8, Z: .6}
	w.Command(p.ID, cmd)
	steps(w, 21)
	d := p.courseAxis
	initial := p.velocity
	if d != (axis3{.8, 0, .6}) || initial.dot(d) <= 0 {
		t.Fatal(d, initial)
	}
	for i := 0; i < 9; i++ {
		malformed := cmd
		switch i {
		case 0:
			malformed.Value = 0
		case 1:
			malformed.Value = 101
		case 2:
			malformed.Item = 1
		case 3:
			malformed.Origin = 2
		case 4:
			malformed.Mode = "warp"
		case 5:
			malformed.X = 0
			malformed.Z = 0
		case 6:
			malformed.X = 10
		case 7:
			malformed.Origin = 0
		case 8:
			malformed.Z = math.NaN()
		}
		malformed.Y = .1
		w.Command(p.ID, malformed)
		if p.Action != "cruise" || p.courseAxis != d || p.throttle != 70 || p.velocity != initial {
			t.Fatal(i, p.Self)
		}
	}
	cmd.Mode = "reverse"
	w.Command(p.ID, cmd)
	if p.courseAxis != d.mul(-1) || p.velocity != initial {
		t.Fatal("velocity changed on input")
	}
	for i := 1; i < 32; i++ {
		w.Tick(nil)
		want := -1.26 + (initial.dot(d)+1.26)*math.Exp(-float64(i)*flightStep/1.8)
		if p.velocity.sub(d.mul(want)).length() > 1e-9 {
			t.Fatal(i, p.velocity, want)
		}
	}
}

func TestDriveBoostAndDirection(t *testing.T) {
	w := New()
	p := join(t, w, "drift", 0)
	gate := gateGrid(0, 16)
	cmd := Command{Op: "standby", Origin: 1, Value: gate}
	w.Command(p.ID, cmd)
	axis := p.turn.to.vector()
	steps(w, 14)
	if p.Phase != 1 || !p.readyForFold() {
		t.Fatal(p.Self)
	}
	v := p.velocity
	w.Command(p.ID, Command{Op: "boost"})
	if p.readyForFold() || p.velocity != v || p.Energy != 70 {
		t.Fatal("recheck active limit", p.Self)
	}
	w.Tick(nil)
	if p.Alignment == nil || p.Alignment.Limit != p.stats.Drive.Peak || p.Alignment.Left < 1 || p.Phase >= 1 {
		t.Fatal("booster did not reset readiness", p.Self)
	}
	remaining := p.Alignment.Left
	steps(w, remaining-1)
	if p.readyForFold() {
		t.Fatal("premature")
	}
	w.Tick(nil)
	if !p.readyForFold() {
		t.Fatal("late")
	}
	w.Command(p.ID, Command{Op: "stop"})
	// Recompute the departure tangent after the forward run. The track
	// starts at the actual, now displaced, local departure point.
	axis = p.face.turned(foldDirection(p.grid.pilotTrack(p), false)).vector()
	p.velocityAt(axis.mul(-2.95))
	p.face = p.face.turned(axis)
	w.Command(p.ID, cmd)
	if p.Alignment.Angle < 179.99 || p.readyForFold() {
		t.Fatal("nose substituted for velocity", p.turn, *p.Alignment, axis, p.velocity)
	}
	expected := p.Alignment.Left
	cmd.Op = "transferOrbit"
	w.Command(p.ID, cmd)
	if !p.turn.to.valid() || p.Alignment.Left != expected {
		t.Fatal(p.Self)
	}
	steps(w, expected-1)
	if p.Action != "spool" || p.readyForFold() {
		t.Fatal("reversal launched early", p.Self)
	}
	w.Tick(nil)
	if !p.crossing() {
		t.Fatal("reversal failed", p.Self)
	}
}

func TestDriveRecoveryAndHull(t *testing.T) {
	for i := range codex.Hulls {
		w := New()
		p := join(t, w, "outer", 0)
		p.Active = i
		p.Installed[i] = loadout{5, 19}
		p.setStats()
		cmd := Command{Op: "standby", Origin: 1, Value: gateGrid(0, 16)}
		w.Command(p.ID, cmd)
		d := p.turn.to.vector()
		w.Command(p.ID, Command{Op: "stop"})
		wall := func(a float64) float64 { return math.Copysign(localLimitKM-.005, a) }
		p.ship.X, p.ship.Y, p.ship.Z = wall(d.x), wall(d.y), wall(d.z)
		w.Command(p.ID, Command{Op: "boost"})
		w.Command(p.ID, cmd)
		if !p.turn.recover || !p.Alignment.Runway || p.Alignment.Left != -1 {
			t.Fatal("no clearance scheduled", i, p.Self)
		}
		time := 0
		for ; time < max(550, int(15*p.drive().tau/flightStep)) && p.Action == "standby" && !p.readyForFold(); time++ {
			w.Tick(nil)
			if !inVolume(p.ship.X, p.ship.Y, p.ship.Z) {
				t.Fatal("escape", i, time, p.ship)
			}
		}
		if !p.readyForFold() || p.Alignment.Left != 0 {
			t.Fatal(i, time, p.Self, p.position(), p.turn)
		}
		cmd.Op = "transferOrbit"
		w.Command(p.ID, cmd)
		w.Tick(nil)
		if !p.crossing() {
			t.Fatal("could not launch", i, time, p.Self)
		}
	}
}
