package sim

import (
	"math"
	"testing"
)

// Use a real XL launcher and advance only the moving target and ordnance.
// Any invisible retarget, rolled-on-launch damage or frozen visual trace
// shows up here before an explosion can be drawn in the client.
func TestHeavyPursuit(t *testing.T) {
	for _, lane := range []struct {
		name       string
		rangeRatio float64
		speed      axis3
		expect     bool
	}{
		{"beam", .3, axis3{0, .14, -.08}, true},
		{"inbound", 1.04, axis3{-.15, 0, 0}, true},
		{"receding", .95, axis3{.20, 0, 0}, false},
		{"stationary", .55, axis3{}, true},
		{"breakaway", .7, axis3{}, false},
		{"braking", .7, axis3{.12, 0, 0}, true},
		{"accelerating", .32, axis3{}, true},
	} {
		t.Run(lane.name, func(t *testing.T) {
			w, p, _ := systemHull(t, 159)
			z := p.grid
			const unit, round = 7841, 7892
			armGun(t, w, p, 1, unit, round, 6)
			systemsAway(t, w, p, -60, 72)
			z.info.Security = 0
			q := systemsMate(t, w, p, "transverse", 156, 16)
			targetDevice(t, w, p, &q.ship)
			s := p.heavyProfile(product(unit), product(round), 0)
			q.ship.X = p.ship.X + lane.rangeRatio*s.Reach*.001 + p.ship.rim() + q.ship.rim()
			q.velocity = lane.speed.mul(s.Velocity * .001)
			q.battle, p.battle = nil, nil
			g := z.predictHeavy(p, &q.ship, s)
			initialHit := lane.expect || lane.name == "breakaway"
			if initialHit != (g.Chance == 1) || initialHit != (g.Time > 0) {
				t.Fatalf("forecast %+v", g)
			}
			if math.Abs(g.Angular-q.velocity.cross(axis3{1, 0, 0}).length()/(q.ship.X-p.ship.X)) > 1e-9 {
				t.Fatal("transversal")
			}
			cmd := launchDevice(p, 1)
			cmd.Target, cmd.Charge = q.ID, round
			r := fireDevice(t, w, p, cmd)
			start := w.frame
			shots := z.signalsInFlight()
			if r.Launch == 0 || len(shots) != 1 || r.Launch != shots[0].Seq || shots[0].Unit != unit || r.Slot != 1 || p.magazine(1).Units != 5 {
				t.Fatal("unlinked launch")
			}
			if p.controlView(true).Runs[0].Launch != 0 || p.controlView(false).Runs[0].Launch == 0 {
				t.Fatal("private trail escaped")
			}
			if math.Abs(shots[0].From[0]-p.ship.X-p.ship.rim()) > 1e-8 {
				t.Fatal("spawned inside hull")
			}
			// Lock loss ends future activations, never the current missile.
			w.Command(p.ID, Command{Op: "unlock", Origin: p.sector + 1, Item: z.info.Orbit, Target: q.ID})
			var changed bool
			n := 0
			for p.Combat.Queued > 0 {
				if n == 2 {
					switch lane.name {
					case "breakaway":
						q.velocity.x = s.Velocity * .0009
						changed = true
					case "braking":
						q.velocity = axis3{}
						changed = true
					case "accelerating":
						q.velocity.y = s.Velocity * .00043
						changed = true
					}
				}
				n++
				if n > int(shots[0].End-start) {
					t.Fatal("lifetime exceeded")
				}
				previous := *z.transitEffects[0].rocket
				a := z.signalsInFlight()[0]
				b := z.signalsInFlight()[0]
				if previous != *z.transitEffects[0].rocket || a != b {
					t.Fatal("view mutated live round")
				}
				if p.battle != nil || q.battle != nil {
					t.Fatal("damage before contact")
				}
				delta := axis3{a.Step[0], a.Step[1], a.Step[2]}
				if delta.length() > s.Velocity*.001*flightStep+1e-8 {
					t.Fatal("excessive velocity")
				}
				q.setLocationForHeavyTest(q.position().add(q.velocity.mul(flightStep)))
				w.frame++
				z.advanceEffects(w.frame)
				if p.Combat.Queued > 0 {
					after := z.signalsInFlight()[0]
					for i, from := range a.From {
						if math.Abs(after.From[i]-from-a.Step[i]) > 1e-8 {
							t.Fatalf("missile forecast %v %v", a, after)
						}
					}
				}
			}
			if len(z.signalsInFlight()) != 0 || len(z.transitEffects) != 0 || p.battle == nil || len(p.battle.Rows) != 1 || q.battle == nil || len(q.battle.Rows) != 1 {
				t.Fatal("unfinished trajectory")
			}
			out := p.battle.Rows[0]
			if out.Fire == nil || out.Fire.Group != 2 || out.Fire.Delay != n*TickMS || out.Fire.Unit != unit || out.Fire.Charge != round || q.battle.Rows[0].Fire != nil {
				t.Fatalf("incorrect/private log %+v", out)
			}
			if !changed && lane.expect && math.Abs(g.Time-float64(n)*flightStep) > 1e-7 {
				t.Fatal("forecast and impact differ", g.Time, n)
			}
			if lane.expect {
				if out.Applied.sum() <= 0 {
					t.Fatal("no contact", out)
				}
				ratio := s.yieldAt(float64(z.signature(&q.ship)), 1000*q.velocity.length())
				if out.Fire.Efficiency != int(math.Round(100*ratio)) {
					t.Fatal("used launch speed")
				}
				if changed && math.Abs(ratio-g.Applied) < .00001 {
					t.Fatal("motion did not affect hit quality", ratio)
				}
			} else if out.Effect != "miss" || out.Applied.sum() != 0 || w.frame != shots[0].End || out.Fire.Efficiency != 0 {
				t.Fatal("miss resolved incorrectly", out)
			}
			t.Logf("target %.1f km • prediction %.1f s • elapsed %.1f s • application %d%%", g.Range*.001, g.Time, float64(n)*flightStep, out.Fire.Efficiency)
		})
	}
}
func (p *pilot) setLocationForHeavyTest(v axis3) { p.ship.X, p.ship.Y, p.ship.Z = v.x, v.y, v.z }

func TestHeavyRocketLimits(t *testing.T) {
	v := gunSolution{Velocity: 1000, Duration: .25, fuseMetres: 35}
	r := heavyRocket{profile: v}
	d, dt, hit := r.flightStep(axis3{0, 1, 0}, .5)
	if dt != flightStep || hit || d != (axis3{0, .2, 0}) {
		t.Fatal(dt, d, hit)
	}
	r.point, r.flown = d, dt
	for _, c := range []struct {
		m   float64
		hit bool
	}{{.785, true}, {.785001, false}} {
		d, dt, hit = r.flightStep(axis3{0, c.m, 0}, .5)
		if math.Abs(dt-.05) > 1e-9 || math.Abs(d.y-.05) > 1e-9 || hit != c.hit {
			t.Fatal(c, dt, d, hit)
		}
	}
	r.flown = v.Duration
	if d, dt, hit := r.flightStep(axis3{0, .2, 0}, .5); hit || dt != 0 || d != (axis3{}) {
		t.Fatal("spent round")
	}
}
