package sim

import (
	"bytes"
	"encoding/json"
	"fmt"
	"math"
	"os"
	"testing"
)

func requestDeparture(z *sector) Command {
	return Command{Op: "castoff", Origin: z.info.ID + 1, Item: z.info.Orbit, Target: z.port.ID}
}

func TestDepartureGeometry(t *testing.T) {
	var count, lanes int
	kinds := map[*metalMesh]bool{}
	for id, star := range geo.Stars {
		for way := range star.Ways {
			if !hasStation(id, way) {
				continue
			}
			h := radialAnchor(id, way)
			h.Kind = "station"
			h.Variant = codex.Sectors[id%len(codex.Sectors)].PortClass
			z := sector{port: h, info: SectorInfo{ID: id, Orbit: way}}
			body := z.solid()
			kinds[body.model] = true
			hub := axis3{h.X, h.Y, h.Z}
			for i := 1; i <= 25; i++ {
				track := z.departureSlot(body, i)
				leg := track.end.sub(track.start)
				if !inVolume(track.end.x, track.end.y, track.end.z) || math.Abs(leg.length()-departureRange) > 1e-9 || track.end.sub(hub).length() > 4.8 || track.start.sub(body.center).dot(leg) < 0 {
					t.Fatal("invalid lane", id, way, i, track)
				}
				if body.occupied(track.start, padKM) || body.cast(track.start, leg, padKM).hit() || body.occupied(track.end, padKM) {
					t.Fatal("metal within 400m", id, way, i)
				}
				if i == 1 && track.start != hub {
					t.Fatal("centre fix")
				}
				lanes++
			}
			count++
		}
	}
	if len(kinds) != gateModelStart || count != 15206 {
		t.Fatal(count, len(kinds))
	}
	t.Log(count, "stations", len(kinds), "models", lanes, "tracks swept at 400 m")
}

func TestDepartureDrive(t *testing.T) {
	type prediction struct {
		Drive             handling
		Frames            int
		Hull, Setup, Rank int
	}
	var comparisons []prediction
	w := New()
	p := join(t, w, "outbound", 0)
	z := p.grid
	c := requestDeparture(z)
	c.X, c.Y, c.Z, c.Lane, c.Value = 77, -160, 140, 25, 99
	for class := range 8 {
		for index, config := range []loadout{{}, {5}, {17}, {3}, {18, 17, 20}} {
			for _, rank := range []int{0, 4} {
				p.Active, p.Level = class, 1
				p.Ranks[12] = rank
				p.Installed[class] = config
				p.setStats()
				z.dock(p)
				z.command(p, c)
				a := p.departure
				if a.number != 1 || a.start != p.position() || p.velocity != (axis3{}) || p.Action != "castoff" || p.Docked {
					t.Fatal("order altered start", class, a, p.position())
				}
				dir := a.end.sub(a.start).direction()
				if p.face.vector().dot(dir) < .9999999 {
					t.Fatal("nose misaligned")
				}
				first, peak, maxAccel, braking, eta, n := 0, 0, 0, false, 0, 0
				for p.Action == "castoff" && n < 400 {
					before, v, m := p.position(), p.velocity, p.localDrive(p.drive())
					if math.Abs(m.limit*4-p.drive().limit) > 1e-9 {
						t.Fatal("port speed cap")
					}
					if n%6 == 0 {
						burn, guide := p.burn, p.guide
						z.command(p, c)
						if burn != p.burn || guide != p.guide || p.departure != a || p.position() != before {
							t.Fatal("duplicate request moved ship")
						}
					}
					route := p.helmReading()
					if route.Departure.Start != millimetres(a.start) || route.Departure.End != millimetres(a.end) || route.Percent != 25 || route.Position != millimetres(before) || route.Departure.Along != int(math.Round(v.dot(dir)*1e6)) {
						t.Fatal("scope", route)
					}
					if left := route.Departure.Ticks; left > 0 {
						if eta != 0 && eta != n+left {
							t.Fatal("changing ETA", eta, n+left)
						}
						eta = n + left
					}
					braking = braking || route.Departure.Phase == "brake"
					var jumps []*pilot
					prev := p.Speed
					z.fly(p, &jumps)
					n++
					checkFreeBerthingStep(t, p, m, before, v)
					if n == 1 {
						first = p.Speed
					}
					if p.position().sub(before).dot(dir) < -1e-9 || a.end.sub(p.position()).dot(dir) < -1e-9 || p.velocity.dot(dir) < -1e-8 || p.velocity.length() > m.limit+1e-6 {
						t.Fatal("reverse, overspeed or overshoot", n, class, p.velocity)
					}
					peak, maxAccel = max(peak, p.Speed), max(maxAccel, p.Speed-prev)
				}
				if eta != n || !braking || peak < 40 || first > 15 || n < 25 || p.Action != "idle" || p.position() != a.end || p.velocity != (axis3{}) || p.Docked || p.bumps != 0 || p.helmReading().Departure != (departureReading{}) || p.departure != (departureTrack{}) {
					t.Fatal(class, eta, n, braking, first, peak, p.position(), a.end, p.Action)
				}
				comparisons = append(comparisons, prediction{p.stats.Drive, n, class, index, rank})
				if index == 0 && rank == 0 {
					t.Logf("class %d from rest %d m/s @200ms, peak %d m/s, largest gain %d m/s per step, rest at %.1fs", class, first, peak, maxAccel, float64(n)*flightStep)
				}
			}
		}
	}
	if file := os.Getenv("STARWAKE_CASTOFF_TIMES"); file != "" {
		b, err := json.Marshal(comparisons)
		if err != nil {
			t.Fatal(err)
		}
		if err = os.WriteFile(file, b, 0600); err != nil {
			t.Fatal(err)
		}
	}
}

func TestDepartureTraffic(t *testing.T) {
	w := New()
	group := []*pilot{}
	for i := 0; i < 26; i++ {
		p := join(t, w, fmt.Sprintf("cast-%d", i), 0)
		p.grid.dock(p)
		group = append(group, p)
	}
	z := group[0].grid
	c := requestDeparture(z)
	for i, p := range group {
		w.Command(p.ID, c)
		if i == 25 {
			if !p.Docked || p.Action != "docked" {
				t.Fatal("should queue at berth")
			}
			continue
		}
		if p.Docked || p.Action != "castoff" || p.departure.number != i+1 {
			t.Fatal(i, p.Action, p.departure)
		}
		for _, other := range group[:i] {
			if other.departure.near(p.position()) || p.departure.near(other.departure.end) {
				t.Fatal("shared channel")
			}
		}
	}
	for i := 0; i < 110; i++ {
		w.Tick(nil)
		for j, p := range group[:25] {
			for _, q := range group[:j] {
				if distance(&p.ship, &q.ship) < departurePitch-1e-8 {
					t.Fatal("crowded", i, j)
				}
			}
		}
	}
	if group[0].Action != "idle" {
		t.Fatal("no exit")
	}
	w.Command(group[25].ID, c)
	if !group[25].Docked {
		t.Fatal("occupied ends")
	}
	w.Command(group[0].ID, Command{Op: "dock"})
	requireBerth(t, w, 100, group[0])
	w.Command(group[25].ID, c)
	if group[25].departure.number != 1 {
		t.Fatal("slot release")
	}
}

func TestDepartureHandoff(t *testing.T) {
	w := New()
	p := join(t, w, "mooring", 0)
	z := p.grid
	z.dock(p)
	c := requestDeparture(z)
	for _, bad := range []Command{{Op: c.Op}, {Op: c.Op, Origin: c.Origin, Target: "other"}, {Op: c.Op, Origin: c.Origin, Target: c.Target, Item: 2}} {
		w.Command(p.ID, bad)
		if !p.Docked {
			t.Fatal("wrong berth accepted")
		}
	}
	w.Command(p.ID, c)
	steps(w, 12)
	q := join(t, w, "direct", 0)
	z.dock(q)
	w.Command(q.ID, Command{Op: "undock"})
	if p.departure.near(q.position()) || q.Docked || q.Action != "idle" {
		t.Fatal("ordinary departure intruded")
	}
	v := p.velocity
	if v.length() < .05 || p.Action != "castoff" {
		t.Fatal("failed to leave", v)
	}
	save := w.Save(p.ID)
	if len(save) == 0 || bytes.Contains(save, []byte("castoff")) || bytes.Contains(save, []byte("departure")) {
		t.Fatal("transient guidance saved")
	}
	w.Command(p.ID, Command{Op: "stop"})
	if p.velocity != v || p.Action != "idle" || p.departure.number != 0 || p.helmReading().Departure.Number != 0 {
		t.Fatal("instant stop")
	}
	steps(w, 1)
	if p.velocity.length() >= v.length() || p.velocity == (axis3{}) {
		t.Fatal("no coast")
	}
	steps(w, p.PortClock.Hold)
	w.Command(p.ID, Command{Op: "dock"})
	requireBerth(t, w, 145, p)
	steps(w, p.PortClock.Hold)
	w.Command(p.ID, c)
	steps(w, 12)
	v = p.velocity
	w.Command(p.ID, Command{Op: "approach", Target: z.port.ID})
	if p.velocity != v || p.Action != "approach" || p.departure.number != 0 {
		t.Fatal("failed takeover", p.Action)
	}
	w.Leave(p.ID)
	if err := w.Join(p.ID, p.ID, 0, save); err != nil {
		t.Fatal(err)
	}
	r := w.registry[p.ID]
	if r.Docked || r.Action != "idle" || r.departure.number != 0 {
		t.Fatal("resumed uncommitted route")
	}
}

// Change live mass at different points of a burn. No tick may teleport,
// rotate the track, exceed the safety apron or lose the endpoint.
func TestDeparturePulse(t *testing.T) {
	w := New()
	p := join(t, w, "booster", 0)
	z := p.grid
	c := requestDeparture(z)
	count := 0
	var maxDist, reverse float64
	for class := range 8 {
		for _, config := range []loadout{{}, {5}, {3}, {18, 17, 20}} {
			p.Active, p.Level = class, 1
			p.Installed[class] = config
			p.setStats()
			for activate := 0; activate < 195; activate += 4 {
				z.dock(p)
				z.command(p, c)
				a := p.departure
				dir := a.end.sub(a.start).direction()
				var fired bool
				for n := 0; p.Action == "castoff" && n < 400; n++ {
					pos, v := p.position(), p.velocity
					if n == activate {
						z.command(p, Command{Op: "boost"})
						if p.velocity != v || p.BoostTicks != 30 {
							t.Fatal("instant pulse or no boost", class, activate, n)
						}
						fired = true
					}
					m := p.localDrive(p.drive())
					var jumps []*pilot
					z.fly(p, &jumps)
					checkFreeBerthingStep(t, p, m, pos, v)
					d := p.position().sub(a.start).dot(dir)
					maxDist = max(maxDist, d)
					reverse = min(reverse, p.velocity.dot(dir))
					if d < -1e-7 || d > departureRange+.00001 || p.velocity.dot(dir) < -.0001 || p.bumps != 0 {
						t.Fatal("outside departure volume", class, activate, n, d)
					}
				}
				if p.Action != "idle" || p.position() != a.end || p.velocity != (axis3{}) {
					t.Fatal("wrong endpoint")
				}
				if !fired {
					break
				}
				count++
			}
		}
	}
	t.Logf("%d boosted runs. Longest distance %.3f metres, lowest axial rate %.4f m/s", count, maxDist*1000, reverse*1000)
}
