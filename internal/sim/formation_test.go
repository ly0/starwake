package sim

import (
	"fmt"
	"math"
	"testing"
)

// A leader's order is not shared with the trailing ship. Flights should
// converge from the speed and location available at the start of each tick.
func pairedFlight(t *testing.T, reverse bool, throttle int, op string) ([]axis3, []float64, []float64) {
	w := New()
	first := join(t, w, "lead", 0)
	second := join(t, w, "wing", 0)
	if reverse {
		first, second = second, first
	}
	first.ship.X, first.ship.Y, first.ship.Z = 27, 42, 25
	second.ship.X, second.ship.Y, second.ship.Z = 15, 42, 25
	w.Command(first.ID, Command{Op: "cruise", Origin: 1, Value: throttle, Mode: "along", X: .36, Y: .48, Z: .8})
	w.Command(second.ID, Command{Op: op, Target: first.ID, Value: 5})
	var path []axis3
	var gap, rate []float64
	for j := 0; j < 420; j++ {
		w.Tick(nil)
		if first.Action != "cruise" || second.Action != op || first.bumps != 0 || second.bumps != 0 {
			t.Fatal("unexpected order", j, first.Action, second.Action, first.bumps, second.bumps)
		}
		if second.demand.length() > 1.800001 {
			t.Fatal("exceeded cruise envelope", second.demand)
		}
		path = append(path, second.position())
		gap = append(gap, distance(&first.ship, &second.ship))
		rate = append(rate, first.velocity.sub(second.velocity).length()*1000)
	}
	return path, gap, rate
}
func TestFormationCapture(t *testing.T) {
	for _, op := range []string{"hold", "approach", "orbit"} {
		radius := 5.
		if op == "approach" {
			radius = 1
		}
		lastSpeed := math.Inf(1)
		for _, n := range []int{1, 25, 50, 75} {
			a, r, s := pairedFlight(t, false, n, op)
			b, _, _ := pairedFlight(t, true, n, op)
			var deviation, speed, init, maxGap float64
			for j := range r {
				init = max(init, a[j].sub(b[j]).length())
				if j > 300 {
					deviation = max(deviation, math.Abs(r[j]-radius))
					speed = max(speed, s[j])
					maxGap = max(maxGap, r[j])
				}
			}
			if deviation > .00001 || init > 1e-9 || op != "orbit" && speed > .01 {
				t.Error("failure to capture or biased initiative", op, n, deviation, speed, init)
			}
			if op == "orbit" {
				if speed < 1 || speed >= lastSpeed {
					t.Fatal("no translating thrust reserve", speed, lastSpeed)
				}
				lastSpeed = speed
			}
			t.Logf("%s %d%%, late range %.3f km, radius error %.4f m, relative speed %.4f m/s, join-order effect %.4f m", op, n, maxGap, 1000*deviation, speed, init*1000)
		}
	}
}

// A low setting cannot pull a leader back, nor may enabling the pulse
// snap to its velocity. Check every actual displacement against the
// independent integral of the demand under that tick's envelope.
func TestFormationReserve(t *testing.T) {
	for _, action := range []string{"hold", "orbit", "approach"} {
		w := New()
		leader := join(t, w, "main", 0)
		p := join(t, w, "trailing", 0)
		leader.ship.X, leader.ship.Y, leader.ship.Z = 26, 23, 31
		p.ship.X, p.ship.Y, p.ship.Z = 21, 23, 31
		w.Command(leader.ID, Command{Op: "cruise", Mode: "along", Origin: 1, X: 1, Value: 50})
		w.Command(p.ID, Command{Op: action, Target: leader.ID, Value: 5})
		cap := func(n int) {
			w.Command(p.ID, Command{Op: "trim", Origin: 1, Mode: action, Target: leader.ID, Value: n})
		}
		cap(25)
		var far float64
		for i := 0; i < 430; i++ {
			switch i {
			case 60:
				far = distance(&p.ship, &leader.ship)
				cap(100)
			case 65:
				w.Command(p.ID, Command{Op: "boost"})
			case 180:
				w.Command(leader.ID, Command{Op: "cruise", Mode: "along", Origin: 1, X: -.36, Y: .48, Z: .8, Value: 32})
			}
			from, before := p.position(), p.velocity
			env := p.localDrive(p.drive())
			w.Tick(nil)
			if i == 65 && p.BoostTicks == 0 {
				t.Fatal("pulse not engaged")
			}
			u := p.demand
			if p.Action != action || u.length() > env.limit+1e-9 || p.bumps > 0 {
				t.Fatal(action, i, p.Action, p.bumps, u.length(), env.limit)
			}
			want := u.add(before.sub(u).mul(math.Exp(-.2 / env.tau)))
			delta := u.mul(.2).add(before.sub(want).mul(env.tau))
			if p.velocity.sub(want).length() > 1e-9 || p.position().sub(from).sub(delta).length() > 1e-9 {
				t.Fatalf("snap at %d: %v", i, p.position())
			}
			if i == 175 && action == "orbit" && p.helmReading().Plane == ([3]int32{}) {
				t.Fatal("missing orbit normal")
			}
		}
		goal := 5.
		if action == "approach" {
			goal = 1
		}
		gap := distance(&p.ship, &leader.ship)
		t.Logf("%s at 25%% power %.2f km then %.4f km after turn", action, far, gap)
		if far < 8 || math.Abs(gap-goal) > .001 {
			t.Error("pursuit, turn or limits", action, far, gap)
		}
		w.Command(p.ID, Command{Op: "stop"})
		before := p.velocity
		w.Tick(nil)
		if p.formation.id != "" || p.Action != "idle" || p.velocity.length() >= before.length() || p.velocity.length() < .1 {
			t.Fatal("order did not disengage", p.velocity, before)
		}
	}
}

// Partition by hull; each worker owns its worlds, pilots, and clock.
// No trajectory, fitting or stop assertion is sampled out.
const flightGroups = 12

func fleetCases(t *testing.T, run func(t *testing.T, start int)) {
	for first := range flightGroups {
		t.Run(fmt.Sprintf("group-%02d", first), func(t *testing.T) {
			t.Parallel()
			run(t, first)
		})
	}
}

func TestFormationHulls(t *testing.T) {
	fleetCases(t, func(t *testing.T, first int) {
		for i := first; i < len(codex.Hulls); i += flightGroups {
			for _, fit := range []loadout{{}, {5}, {17}, {18}, {20}} {
				w := New()
				p := join(t, w, "match", 0)
				leader := join(t, w, "leader", 0)
				p.Active = i
				p.Installed[i] = fit
				p.setStats()
				p.ship.X, p.ship.Y, p.ship.Z = -42, 55, 34
				leader.ship.X, leader.ship.Y, leader.ship.Z = -36+p.ship.rim(), 55, 34
				// The leader must have a cruise speed the follower can sustain.
				pace := min(30, max(1, 50*p.MaxSpeed/leader.MaxSpeed))
				w.Command(leader.ID, Command{Op: "cruise", Mode: "along", Origin: 1, Y: 1, Value: pace})
				w.Command(p.ID, Command{Op: "hold", Target: leader.ID, Value: 5})
				steps(w, max(600, int(14*p.drive().tau/flightStep)))
				if e := math.Abs(distance(&p.ship, &leader.ship) - 5); e > .001 || p.velocity.sub(leader.velocity).length() > .001 || p.bumps > 0 {
					t.Fatal(i, fit, p.stats.Drive, e, p.velocity, leader.velocity)
				}
				w.Command(leader.ID, Command{Op: "stop"})
				steps(w, max(600, int(14*p.drive().tau/flightStep)))
				if e := math.Abs(distance(&p.ship, &leader.ship) - 5); e > .001 || p.Speed != 0 || p.Action != "hold" {
					t.Fatal(i, "held after stop", e, p.velocity)
				}
			}
		}
	})
}
