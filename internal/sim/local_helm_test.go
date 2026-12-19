package sim

import (
	"encoding/json"
	"math"
	"testing"
)

func TestGovernorPreservesOrders(t *testing.T) {
	w := New()
	p := join(t, w, "helmsman", 0)
	z := p.grid
	w.Command(p.ID, Command{Op: "cruise", Origin: 1, Value: 75, Mode: "along", X: 1})
	steps(w, 9)
	start := p.velocity
	w.Command(p.ID, Command{Op: "orbit", Target: "port", Value: 5})
	if p.setting() != 75 || p.Target != "port" || p.velocity != start {
		t.Fatal("failed to take over existing power", p.Self, p.setting())
	}
	steps(w, 17)
	normal, old := p.orbitNormal, p.velocity
	command := Command{Op: "trim", Target: "port", Value: 25, Origin: 1, Mode: "orbit"}
	for _, x := range []func(*Command){
		func(c *Command) { c.Value = 101 }, func(c *Command) { c.Value = 0 }, func(c *Command) { c.Value = -1 },
		func(c *Command) { c.Target = "a1" }, func(c *Command) { c.Mode = "hold" }, func(c *Command) { c.Origin = 2 }, func(c *Command) { c.Item = 16 },
	} {
		invalid := command
		x(&invalid)
		w.Command(p.ID, invalid)
		if p.setting() != 75 || p.velocity != old || p.Action != "orbit" || p.OrbitKM != 5 || p.orbitNormal != normal {
			t.Fatal("outdated trim disturbed orbit", invalid)
		}
	}
	w.Command(p.ID, command)
	if p.velocity != old || p.setting() != 25 || p.orbitNormal != normal {
		t.Fatal("trim reset the control plane")
	}
	var owner Self
	w.Tick(func(id string, data []byte) {
		if id == p.ID && len(data) > 16 && string(data[:14]) == "{\"type\":\"self\"" {
			if json.Unmarshal(data, &owner) != nil {
				t.Fatal("owner")
			}
		}
	})
	if owner.Helm.Percent != 25 || owner.Helm.Motion != millimetresPerSecond(p.velocity) || owner.Helm.Command != millimetresPerSecond(p.demand) {
		t.Fatal("telemetry", owner.Helm, p.helmReading())
	}
	if p.velocity.sub(old).length() > (old.length()+.45)*-math.Expm1(-flightStep/p.drive().tau)+1e-12 {
		t.Fatal("instant change")
	}
	steps(w, 220)
	if math.Abs(distance(&p.ship, &z.port)-5) > 1e-5 || math.Abs(float64(p.Speed-427)) > 1 {
		t.Fatal("trimmed orbit", p.Self, p.ship)
	}
	w.Command(p.ID, Command{Op: "hold", Target: "port", Value: 8})
	if p.setting() != 25 {
		t.Fatal("lost throttle")
	}
	steps(w, 6)
	arm := p.arm
	command.Mode = "hold"
	command.Value = 90
	w.Command(p.ID, command)
	if p.arm != arm || !p.approachSet || p.OrbitKM != 8 || p.setting() != 90 || p.Action != "hold" {
		t.Fatal("reset hold")
	}
	steps(w, 100)
	if math.Abs(distance(&p.ship, &z.port)-8) > 1e-7 || p.Speed != 0 {
		t.Fatal("unstable hold", p.Self)
	}
	w.Command(p.ID, Command{Op: "approach", Target: "port"})
	command.Mode = "approach"
	command.Value = 50
	w.Command(p.ID, command)
	if p.setting() != 50 {
		t.Fatal("wrong target")
	}
	for i := 0; i < 100 && p.Action != "idle"; i++ {
		w.Tick(nil)
		if p.Speed > 900 {
			t.Fatal("exceeded 50% setting")
		}
	}
	if p.Action != "idle" || p.velocity != (axis3{}) || math.Abs(distance(&p.ship, &z.port)-1) > 1e-7 {
		t.Fatal("failed approach", p.Self)
	}
	// The first real packet after the last published leg carries a
	// high-precision rest coordinate. Subsequent packets are compact.
	lastPosition := millimetres(p.position())
	w.Tick(func(string, []byte) {})
	if p.last.Helm.Position != lastPosition || p.last.Helm.Percent != 0 || p.last.Helm.Motion != ([3]int32{}) {
		t.Fatal("missing final position", p.last.Helm)
	}
	w.Tick(func(string, []byte) {})
	if p.last.Helm != (helmReading{}) {
		t.Fatal("repeated resting fix", p.last.Helm)
	}
	w.Command(p.ID, command)
	if p.Action != "idle" || p.setting() != 100 || p.helmReading() != (helmReading{}) {
		t.Fatal("rest", p.Self)
	}
}

func TestGovernorLocomotionTelemetry(t *testing.T) {
	w := New()
	p := join(t, w, "end-step", 0)
	w.Command(p.ID, Command{Op: "cruise", Origin: 1, Value: 73, Mode: "along", X: .6, Z: .8})
	w.Tick(nil)
	if p.helmReading().Command != ([3]int32{788400, 0, 1051200}) {
		t.Fatal(p.helmReading())
	}
	w.Command(p.ID, Command{Op: "boost"})
	w.Tick(nil)
	if p.helmReading().Percent != 73 || p.helmReading().Command != millimetresPerSecond(p.courseAxis.mul(p.drive().limit*.73)) {
		t.Fatal("pulse", p.helmReading())
	}
	w.Command(p.ID, Command{Op: "stop"})
	w.Tick(nil)
	if p.helmReading().Motion == ([3]int32{}) || p.helmReading().Command != ([3]int32{}) || p.helmReading().Percent != 0 {
		t.Fatal("coast", p.helmReading())
	}
	steps(w, 200)
	if p.helmReading() != (helmReading{}) {
		t.Fatal("stale after coast")
	}
}

func TestGovernorVeryLowTrimAndPulse(t *testing.T) {
	w := New()
	p := join(t, w, "tender", 0)
	z := p.grid
	for class := range codex.Hulls {
		p.Active = class
		p.setStats()
		for _, percent := range []int{1, 5, 25, 50, 75, 100} {
			p.stop()
			p.rest()
			// The approach begins one kilometre outside the selected
			// standoff, on the sky side of the physical dock.
			arm := (axis3{.6, 0, .8}).mul(3 + p.ship.rim())
			p.ship.X, p.ship.Y, p.ship.Z = z.port.X+arm.x, z.port.Y, z.port.Z+arm.z
			z.command(p, Command{Op: "hold", Value: 2, Target: "port"})
			z.command(p, Command{Op: "trim", Origin: 1, Mode: "hold", Target: "port", Value: percent})
			p.BoostTicks = 30
			if p.setting() != percent {
				t.Fatal("trim ignored", class, percent)
			}
			// Resolve the real hold controller without third-party traffic.
			for n := 0; n < max(1600, int((2/p.localDrive(p.drive()).limit+10*p.drive().tau)/flightStep)); n++ {
				maxCommand := p.drive().limit * float64(percent) / 100
				z.fly(p, nil)
				if p.demand.length() > maxCommand+1e-10 || p.Action != "hold" {
					t.Fatal(class, percent, p.demand)
				}
				if n > 30 && p.velocity == (axis3{}) {
					break
				}
			}
			if math.Abs(distance(&p.ship, &z.port)-2) > 1e-7 || p.velocity != (axis3{}) {
				t.Fatal("capture", class, percent, p.ship, p.velocity)
			}
			// Start the orbit through the normal helm so that holding,
			// tangent capture and collision clearance have independent state.
			z.command(p, Command{Op: "orbit", Value: 2, Target: "port"})
			z.command(p, Command{Op: "trim", Origin: 1, Mode: "orbit", Target: "port", Value: percent})
			d := p.localDrive(p.drive())
			for n := 0; n < max(1500, int((24*d.tau+8/d.limit)/flightStep)); n++ {
				p.circle(d, &z.port)
			}
			r := distance(&p.ship, &z.port)
			if math.Abs(r-float64(p.OrbitKM)) > .001 || p.velocity.length() > d.limit*1.001 {
				t.Fatal("circle", class, percent, r, p.velocity, d, p.OrbitKM, p.position(), p.Action, p.pass.capture, p.bumps)
			}
		}
	}
}
