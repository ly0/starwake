package sim

import (
	"math"
	"testing"
)

// Cross the window wall from above, below and both sides. Inspect the
// physical movement and the pilot-only readout throughout the turn.
func TestBerthSidePort(t *testing.T) {
	sites := physicalExamples(t, New())
	flights, stops, dreads := 0, 0, 0
	for profile, z := range sites[:len(stationRadii)] {
		body := z.solid()
		out := body.outbound()
		if math.Abs(out.z) > math.Sin(12*math.Pi/180)+1e-6 || math.Abs(out.length()-1) > 1e-6 {
			t.Fatal(profile, out)
		}
		hub := flightCenter(&z.port)
		up := out.cross(body.x)
		for _, hull := range []int{0, 166} {
			if berthRule(hull, z.berth()) != "" {
				// Use a battleship at restricted customs offices.
				hull = 103
			} else if hull == 166 {
				dreads++
			}
			p := &pilot{grid: z, sector: z.info.ID}
			p.Level, p.Active = 1, hull
			p.setStats()
			for i, side := range []axis3{body.x, up, body.x.mul(-1), up.mul(-1)} {
				p.stop()
				p.rest()
				p.clearPortClock()
				p.Docked, p.Energy = false, 100
				p.bumps = 0
				start := hub.add(out.mul(p.ship.rim() + 4)).add(side.mul(8))
				p.ship.X, p.ship.Y, p.ship.Z = start.x, start.y, start.z
				z.requestBerth(p, &z.port)
				var jumps []*pilot
				seen, onAxis := false, false
				for n := 0; n < 3000 && !p.Docked; n++ {
					pos, v := p.position(), p.velocity
					z.fly(p, &jumps)
					if p.bumps != 0 || len(jumps) > 0 {
						t.Fatal("unobstructed path touched metal", profile, hull, i, n)
					}
					if p.Docked {
						break
					}
					checkFreeBerthingStep(t, p, p.drive(), pos, v)
					status := p.berthStatus()
					if status.Lead {
						if onAxis || status.Phase != "via" || status.Ticks != 0 || status.Via != millimetres(p.landing.turn) || p.landing.turn.sub(hub).cross(out).length() > 1e-6 {
							t.Fatal("wrong lead", profile, hull, i, status)
						}
						seen = true
						if n == 21 && i == 0 {
							speed := p.velocity.length()
							z.command(p, Command{Op: "stop"})
							z.fly(p, &jumps)
							if p.velocity.length() <= 0 || p.velocity.length() >= speed || p.berthStatus().Lead || p.landing.turn != (axis3{}) {
								t.Fatal("cancel", profile, hull, speed, p.velocity.length())
							}
							z.requestBerth(p, &z.port)
							stops++
						}
					} else {
						if !seen || p.position().sub(hub).cross(out).length() > 1e-6 || p.velocity.cross(out).length() > 1e-6 || p.velocity.dot(out) > 1e-6 {
							t.Fatal("off course", profile, hull, i, n, status)
						}
						onAxis = true
					}
				}
				if !p.Docked || !seen || !onAxis || p.Speed != 0 {
					t.Fatal("incomplete", profile, hull, i, p.Action, p.position(), p.Speed)
				}
				flights++
			}
		}
	}
	if dreads == 0 || stops != 2*len(stationRadii) {
		t.Fatal("missing trials", dreads, stops)
	}
	t.Log("flights", flights, "interruptions", stops, "dreadnought flights", 4*dreads)
}
