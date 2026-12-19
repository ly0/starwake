package sim

import (
	"math"
	"testing"
)

func TestGuidedControlsFromRest(t *testing.T) {
	w := New()
	p := onSeam(t, w, "helm", 0)
	rock := p.grid.objects["o14-a3"]
	for _, op := range []string{"approach", "orbit", "hold", "mine"} {
		p.ship.X, p.ship.Y, p.ship.Z = rock.X, rock.Y, rock.Z+27
		p.stop()
		p.rest()
		cmd := Command{Op: op, Target: rock.ID, Value: 5}
		w.Command(p.ID, cmd)
		start := p.position()
		if p.velocity != (axis3{}) || p.position() != start {
			t.Fatal("order moved ship", op)
		}
		for i, want := range []int{5, 21, 55, 108, 180, 272, 379, 497, 620, 741} {
			// Key repeat should neither bypass the ramp nor strand the ship.
			if i == 2 {
				w.Command(p.ID, cmd)
			}
			pos, v, m := p.position(), p.velocity, p.drive()
			steps(w, 1)
			if p.Speed != want || p.Target != rock.ID || p.Action != op || p.demand.length() > m.limit+1e-10 || p.helmReading().Command != millimetres(p.demand) {
				t.Fatal(op, i, p.Speed, p.Action, p.demand)
			}
			displacement := p.position().sub(pos)
			if displacement.sub(p.demand.mul(flightStep).add(v.sub(p.velocity).mul(m.tau))).length() > 1e-9 {
				t.Fatal("position integration", op, i, displacement)
			}
			if i == 0 && displacement.length() > .0005 {
				t.Fatal("first step over half a metre", op, displacement)
			}
		}
		v := p.velocity
		w.Command(p.ID, Command{Op: "stop"})
		if p.velocity != v {
			t.Fatal("instant stop", op)
		}
		for i := 1; i <= 16; i++ {
			steps(w, 1)
			want := v.mul(math.Exp(-float64(i) * flightStep / p.drive().tau))
			if p.velocity.sub(want).length() > 1e-10 || p.demand != (axis3{}) {
				t.Fatal("incorrect free coast", op, i, p.velocity, want)
			}
		}
	}
}

func TestGuidedHandlingByHullAndFit(t *testing.T) {
	w := New()
	p := onSeam(t, w, "helmsman", 0)
	e := p.grid.objects["o14-a3"]
	for i, h := range codex.Hulls {
		speedAtOne := func(module int, boost bool) float64 {
			p.stop()
			p.rest()
			p.Active = i
			p.Installed[i] = loadout{module}
			p.setStats()
			p.BoostTicks = 0
			p.ship.X, p.ship.Y, p.ship.Z = e.X, e.Y, e.Z+27
			w.Command(p.ID, Command{Op: "approach", Target: e.ID})
			if boost {
				p.Energy = 100
				w.Command(p.ID, Command{Op: "boost"})
			}
			steps(w, 5)
			return p.velocity.length()
		}
		normal, plate, fin := speedAtOne(0, false), speedAtOne(5, false), speedAtOne(17, false)
		hot := speedAtOne(0, true)
		if !(0 < plate && plate < normal && normal < fin) || hot == normal {
			t.Fatal(i, h.Name, normal, plate, fin, hot)
		}
		t.Logf("%s at 1s: %.1f m/s, plated %.1f, fins %.1f, boost %.1f", h.Name, 1000*normal, 1000*plate, 1000*fin, 1000*hot)
	}
}

func TestGuidedFinalLeg(t *testing.T) {
	// Examine the physical endpoint, not a rounded speed readout.
	w := New()
	p := onSeam(t, w, "pilot", 0)
	e := p.grid.objects["o14-a3"]
	for _, op := range []string{"approach", "mine", "hold", "orbit"} {
		p.stop()
		p.rest()
		p.ship.X, p.ship.Y, p.ship.Z = e.X, e.Y, e.Z+27
		w.Command(p.ID, Command{Op: op, Target: e.ID, Value: 5})
		reductions := 0
		peak, lastDrop := 0., 0.
		for tick := 0; tick < 520; tick++ {
			prev := p.velocity.length()
			steps(w, 1)
			now := p.velocity.length()
			peak = max(peak, now)
			if prev > now {
				reductions++
				lastDrop = prev - now
				if lastDrop > .135 {
					t.Fatal("sudden deceleration", op, tick, lastDrop)
				}
			}
			if p.bumps != 0 {
				t.Fatal("clipped station in mining area", op, tick)
			}
			if op != "orbit" && now == 0 {
				break
			}
		}
		gap := distance(&p.ship, e)
		if peak < 1.6 || reductions < 12 {
			t.Fatal(op, peak, reductions)
		}
		if op == "orbit" {
			if p.Action != "orbit" || math.Abs(gap-5) > .001 || p.Speed < 1450 {
				t.Fatal("unstable orbit", p.Self, gap)
			}
			continue
		}
		want := map[string]float64{"mine": 1.3, "approach": 1, "hold": 5}[op]
		if lastDrop > .012 || p.velocity != (axis3{}) || math.Abs(want-gap) > 1e-7 {
			t.Fatal("terminal approach", op, lastDrop, p.velocity, gap)
		}
	}
}

func TestGuidedRetargetFromCoast(t *testing.T) {
	w := New()
	p := onSeam(t, w, "return", 0)
	rock := p.grid.objects["o14-a3"]
	for i := range codex.Hulls {
		p.Active = i
		p.setStats()
		m := p.drive()
		for _, op := range []string{"approach", "hold", "mine", "orbit"} {
			for _, heading := range []axis3{{z: 1}, {x: .99, z: .01}, {x: -.28, y: .07, z: .96}, {z: -1}} {
				if (freighter(i) || codex.Hulls[i].NoLock) && op == "mine" {
					continue
				} // no turrets or targeting sensors
				for _, prev := range []string{"idle", "orbit", "hold"} {
					p.stop()
					if prev != "idle" {
						p.course(prev, "o14-a2")
						p.guide.phase = 1
					}
					p.ship.X, p.ship.Y, p.ship.Z = rock.X, rock.Y, rock.Z+20
					p.velocityAt(heading.direction().mul(.03))
					old := p.velocity
					w.Command(p.ID, Command{Op: op, Target: rock.ID})
					steps(w, 1)
					if p.Action != op || p.demand.length() > .03+.045*m.limit || p.velocity.length() > .03+.045*m.limit*(-math.Expm1(-flightStep/m.tau))+1e-9 {
						t.Fatal("low-speed turn bypassed ramp", i, prev, op, old, p.demand, p.velocity)
					}
				}
			}
		}
	}
}
