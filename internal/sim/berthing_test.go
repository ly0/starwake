package sim

import (
	"encoding/json"
	"math"
	"os"
	"testing"
)

// Test the action after the flight has actually ended. Exiting the service
// sphere at high speed must not let a transaction execute a step early.
func requireBerth(t testing.TB, w *World, limit int, ps ...*pilot) {
	t.Helper()
	for i := 0; i <= limit; i++ {
		complete := true
		for _, p := range ps {
			if !p.Docked {
				if p.Action != "dock" && p.Action != "spool" && p.Action != "cross" {
					t.Fatalf("berth interrupted at %d: %s, %s", i, p.Action, p.Target)
				}
				complete = false
			} else if p.Speed != 0 || p.velocity != (axis3{}) || p.Action != "docked" || distance(&p.ship, &p.grid.port) > 1e-8 {
				t.Fatal("invalid berth", p.Action, p.Speed, p.position())
			}
		}
		if complete {
			return
		}
		if i < limit {
			w.Tick(nil)
		}
	}
	for _, p := range ps {
		if !p.Docked {
			t.Fatalf("not berthed after %d steps: %s %.4f km %d m/s", limit, p.Action, distance(&p.ship, &p.grid.port), p.Speed)
		}
	}
}

// Recover the only constant drive command compatible with the two observed
// velocities. Check it against thrust limits and integrate its displacement
// independently of the planner. This detects both snapping and velocity cuts.
func checkFreeBerthingStep(t testing.TB, p *pilot, m envelope, start, v axis3) {
	t.Helper()
	decay := math.Exp(-flightStep / m.tau)
	u := p.velocity.sub(v.mul(decay)).mul(1 / (1 - decay))
	if u.length() > m.limit+1e-7 {
		t.Fatal("unbounded docking thrust", v, p.velocity, u, m)
	}
	want := start.add(u.mul(flightStep)).sub(p.velocity.sub(v).mul(m.tau))
	if dx := p.position().sub(want).length(); dx > 1e-7 {
		t.Fatalf("docking displacement error %.6f metres", dx*1000)
	}
}

func TestBerthRestingAndMoving(t *testing.T) {
	w := New()
	p := join(t, w, "arrival", 0)
	port := p.grid.port
	c := axis3{port.X, port.Y, port.Z}
	p.ship.X, p.ship.Y, p.ship.Z = c.x, c.y, c.z+.82
	p.rest()
	w.Command(p.ID, Command{Op: "dock"})
	requireBerth(t, w, 1, p)
	steps(w, p.PortClock.Hold)
	w.Command(p.ID, Command{Op: "undock"})
	steps(w, p.PortClock.Hold)
	p.ship.X, p.ship.Y, p.ship.Z = c.x, c.y, c.z+.82
	p.velocityAt(axis3{z: -.35})
	w.Command(p.ID, Command{Op: "dock"})
	start, v, m := p.position(), p.velocity, p.drive()
	w.Tick(nil)
	if p.Docked || p.Speed == 0 || p.Action != "dock" {
		t.Fatal("moving arrival captured too soon")
	}
	checkFreeBerthingStep(t, p, m, start, v)
	w.Command(p.ID, Command{Op: "stop"})
	speed := p.Speed
	w.Tick(nil)
	if p.Action != "idle" || p.Speed == 0 || p.Speed >= speed || p.Docked {
		t.Fatal("no inertial abort", p.Self)
	}
	w.Command(p.ID, Command{Op: "dock"})
	requireBerth(t, w, 65, p)
}

// Compare the bridge estimator to complete server flights, including a
// variety of inertias, equipment, trained pilots and noninteger distances.
// Only dump the fixture when invoked by the cross-runtime test.
func TestBerthCatalogue(t *testing.T) {
	w := New()
	p := join(t, w, "lantern", 0)
	z := p.grid
	port := &z.port
	center := axis3{port.X, port.Y, port.Z}
	axis := center.mul(-1).direction()
	distances := []float64{.75, 1, 1.001, 1.25, math.Sqrt(2), 1.8, 2.9, 3, 4.4, 5.14, 7.2, 7.8, math.Sqrt(74), 10.25, 12.8, 14, 18, 27, 42, 80}
	for n := range 24 {
		distances = append(distances, 1.01+math.Mod(float64(n+1)*math.Phi*10.25, 33))
	}
	type entry struct {
		Hull    int      `json:"hull"`
		Setup   int      `json:"setup"`
		Trained bool     `json:"trained"`
		Drive   handling `json:"drive"`
		Ticks   []int    `json:"ticks"`
	}
	rows := []entry{}
	traces, clocks, stepsInside := 0, 0, 0
	maxObserved := 0
	for class := range 8 {
		for index, config := range []loadout{{}, {5}, {17}, {3}, {18, 17, 20}} {
			for _, rank := range []int{0, 4} {
				p.Active, p.Level = class, 1
				p.Ranks[12] = rank
				p.Installed[class] = config
				p.setStats()
				row := entry{Hull: class, Setup: index, Trained: rank > 0, Drive: p.stats.Drive}
				for _, km := range distances {
					p.clearPortClock()
					p.Docked = false
					p.rest()
					p.stop()
					p.Energy = 100
					start := center.add(axis.mul(km))
					p.ship.X, p.ship.Y, p.ship.Z = start.x, start.y, start.z
					p.course("dock", port.ID)
					var jumps []*pilot
					predicted, n, peak := 0, 0, 0
					for !p.Docked && n < 850 {
						pos, v, m := p.position(), p.velocity, p.drive()
						if n > 0 && n%7 == 0 {
							prior, old := p.burn, p.guide
							z.command(p, Command{Op: "dock"})
							if p.burn != prior || p.guide != old {
								t.Fatal("repeated order restarted approach")
							}
						}
						z.fly(p, &jumps)
						n++
						if km <= 1 {
							if n != 1 || !p.Docked {
								t.Fatal("resting berth")
							}
							break
						}
						checkFreeBerthingStep(t, p, m, pos, v)
						peak = max(peak, p.Speed)
						if p.Docked {
							if predicted > 0 && predicted != n {
								t.Fatal("changed arrival tick", predicted, n)
							}
							if p.Speed != 0 || p.berthStatus().Phase != "" {
								t.Fatal("residual approach")
							}
							break
						}
						status := p.berthStatus()
						if status.Phase != "approach" && status.Phase != "brake" {
							t.Fatal("unexpected route", km, status)
						}
						if status.Point != millimetres(center) {
							t.Fatal("wrong physical berth", status)
						}
						if status.Closing < -1 || distance(&p.ship, port) > pos.sub(center).length()+1e-8 {
							t.Fatal("reversed from rest", class, index, rank, km, n, status, p.Speed)
						}
						if status.Ticks > 0 {
							if predicted != 0 && predicted != n+status.Ticks {
								t.Fatal("jumping countdown", predicted, n, status)
							}
							predicted = n + status.Ticks
							clocks++
						}
						if distance(&p.ship, port) < 1 && p.Speed > 0 {
							stepsInside++
						}
					}
					if !p.Docked || len(jumps) > 0 || p.bumps != 0 {
						t.Fatal("incomplete", row.Hull, index, km, n)
					}
					maxObserved = max(maxObserved, peak)
					row.Ticks = append(row.Ticks, n)
					traces++
				}
				rows = append(rows, row)
			}
		}
	}
	if clocks < 400 || stepsInside < 400 {
		t.Fatal(clocks, stepsInside)
	}
	t.Logf("%d flights, %d clock readings, %d moving samples inside 1 km, peak %d", traces, clocks, stepsInside, maxObserved)
	if file := os.Getenv("STARWAKE_DOCK_TIMES"); file != "" {
		payload, err := json.Marshal(map[string]any{"km": distances, "configs": rows})
		if err != nil {
			t.Fatal(err)
		}
		out, err := os.OpenFile(file, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
		if err != nil {
			t.Fatal(err)
		}
		_, err = out.Write(payload)
		if closeErr := out.Close(); closeErr != nil {
			t.Fatal(closeErr)
		}
		if err != nil {
			t.Fatal(err)
		}
	}
}

// Heat may end during the final approach. A committed clock is valid
// through that interval only if the installed drive can finish the plan.
// Cover oblique entries, high-speed releases, heavy freighters and the
// far side of every physical port model.
func TestBerthPasses(t *testing.T) {
	w := New()
	sites := physicalExamples(t, w)
	total, turns, braking, movingAway, hot, veer, clocks := 0, 0, 0, 0, 0, 0, 0
	for model, z := range sites[:gateModelStart] {
		port := &z.port
		c := axis3{port.X, port.Y, port.Z}
		body := z.solid()
		front := body.outbound()
		up := front.cross(body.x)
		for class := range 8 {
			p := &pilot{grid: z, sector: z.info.ID}
			p.Level, p.Active = 1, class
			if class%2 == 0 {
				p.Installed[class] = loadout{18, 17, 20}
			}
			p.setStats()
			for j := range 12 {
				p.stop()
				p.clearPortClock()
				p.Docked, p.Energy = false, 100
				p.bumps = 0
				p.BoostTicks = []int{0, 2, 10, 30}[j%4]
				var pos axis3
				cp := float64(j) * math.Phi
				switch j {
				case 0, 1, 2, 3:
					pos = c.add(front.mul(.5 + float64(j)*.15))
				case 4, 5, 6, 7:
					// Cross the aperture at right angles to its actual axis.
					pos = c.sub(front.mul(5)).add(body.x.mul(math.Sin(cp) * 7)).add(up.mul(math.Cos(cp) * 7))
				default:
					pos = c.add(axis3{math.Sin(cp), math.Cos(cp), math.Sin(cp * 2)}.mul(10))
				}
				// Restore a valid start as the live save reader does. An
				// arbitrary trial point may be under the skin of a tower.
				pos, _ = p.flightSpace().checkedFix(pos)
				p.ship.X, p.ship.Y, p.ship.Z = pos.x, pos.y, pos.z
				initial := axis3{math.Cos(cp), -math.Sin(cp), math.Cos(cp * 2)}.direction().mul(.64 * p.drive().limit)
				if j < 4 {
					initial = front.mul(.23 * p.drive().limit)
				}
				p.velocityAt(initial)
				p.course("dock", port.ID)
				var jumps []*pilot
				deadline := 0
				for n := 1; n <= 850; n++ {
					before, v, m, contacts := p.position(), p.velocity, p.drive(), p.bumps
					z.fly(p, &jumps)
					if contacts == p.bumps {
						if p.Docked && before.sub(c).length() > 1e-5 && v == (axis3{}) {
							t.Fatalf("premature berth at a waypoint: port %d hull %d j %d tick %d gap %.3f", model, class, j, n, before.sub(c).length())
						}
						checkFreeBerthingStep(t, p, m, before, v)
					}
					if p.Docked {
						if deadline != 0 && deadline != n || p.Speed != 0 || p.velocity != (axis3{}) || p.position() != c {
							t.Fatal("incorrect transfer", model, class, j, deadline, n, p.position(), c)
						}
						break
					}
					if p.Action != "dock" || len(jumps) > 0 {
						t.Fatal("failed docking", model, class, j, n, p.Action, p.bumps)
					}
					status := p.helmReading()
					if status.Percent != 0 || status.Position != millimetres(p.position()) || status.Motion != millimetres(p.velocity) || status.Command != millimetres(p.demand) {
						t.Fatal("stale helm readout", status)
					}
					r := status.Berth
					if r.Point != millimetres(c) {
						t.Fatal("diverted transponder", r)
					}
					if r.Closing < 0 {
						movingAway++
					}
					if p.BoostTicks > 0 {
						hot++
					}
					switch r.Phase {
					case "via":
						turns++
						expected := p.pass.via
						if r.Lead {
							expected = p.landing.turn
							if p.pass.leg || expected == (axis3{}) || expected.sub(c).direction().dot(front) < .99999 {
								t.Fatal("wrong lead-in", r, port.ID)
							}
						}
						if r.Via != millimetres(expected) || r.Ticks != 0 {
							t.Fatal("incorrect clearance point", r)
						}
					case "clear":
						veer++
						if r.Ticks != 0 {
							t.Fatal("premature clock", r)
						}
					case "brake":
						braking++
					case "approach":
					default:
						t.Fatal("missing phase", r)
					}
					if r.Ticks > 0 {
						if deadline != 0 && deadline != n+r.Ticks {
							t.Fatal("revised clock", model, class, j, deadline, n, r)
						}
						deadline = n + r.Ticks
						clocks++
					} else if deadline != 0 {
						t.Fatal("lost clock", model, class, j, deadline, n, r)
					}
				}
				if !p.Docked {
					t.Fatal("did not dock", model, class, j)
				}
				total++
			}
		}
	}
	if turns == 0 || movingAway == 0 || braking == 0 || hot == 0 || veer == 0 || clocks == 0 {
		t.Fatal(turns, movingAway, braking, hot, veer, clocks)
	}
	t.Logf("%d passages, %d via, %d braking, %d recession, %d boost, %d evasive, %d timed samples", total, turns, braking, movingAway, hot, veer, clocks)
}

// Stopping behind a truss must not trigger the short stationary handoff.
// A completed brake is only an intermediate fix of the original order.
func TestBerthBrakeInsideApron(t *testing.T) {
	w := New()
	p := join(t, w, "apron", 0)
	z := p.grid
	c := axis3{z.port.X, z.port.Y, z.port.Z}
	start := c.add(axis3{z: .78})
	p.ship.X, p.ship.Y, p.ship.Z = start.x, start.y, start.z
	p.velocityAt(axis3{z: -.01})
	p.course("dock", z.port.ID)
	p.pass = localPass{planned: true, braking: true}
	var jumps []*pilot
	z.fly(p, &jumps)
	if p.velocity != (axis3{}) || p.Docked || p.Action != "dock" || p.position().sub(c).length() < .77 {
		t.Fatal(p.position(), p.velocity, p.Action)
	}
	for step := 0; !p.Docked && step < 60; step++ {
		before, v, m := p.position(), p.velocity, p.drive()
		z.fly(p, &jumps)
		checkFreeBerthingStep(t, p, m, before, v)
	}
	if !p.Docked {
		t.Fatal("no transfer")
	}
}
