package sim

import (
	"math"
	"testing"
)

func physicalExamples(t *testing.T, w *World) [structureCount]*sector {
	var all [structureCount]*sector
	var found int
	for id, a := range geo.Stars {
		for way := range a.Ways {
			if found == structureCount {
				return all
			}
			var k int
			if hasStation(id, way) {
				k = portModel(id, way, codex.Sectors[id%len(codex.Sectors)].PortClass)
			} else if d := exitAt(id, way); d >= 0 {
				s := gateBody(id, way, d)
				for k = gateModelStart; k < structureCount && s.model != &portLibrary().models[k]; k++ {
				}
			} else {
				continue
			}
			if all[k] != nil {
				continue
			}
			if w.sectors[id].objects == nil {
				w.sectors[id].init()
			}
			z := w.sectors[id].arrival(way)
			if z.solid().model != &portLibrary().models[k] {
				t.Fatal(k, id, way, z.port.Variant)
			}
			all[k] = z
			found++
		}
	}
	t.Fatal("missing sites", found)
	return all
}

// Layer the physical-site cases on top of the free-space radius and
// trim tests. Every manoeuvre must finish without snapping to the beacon
// or dropping the command on a gantry.
func TestSiteRings(t *testing.T) {
	w := New()
	sites := physicalExamples(t, w)
	total, redirected := 0, 0
	for k, z := range sites {
		s := z.solid()
		e := &z.port
		if k >= gateModelStart {
			e = &z.gate
		}
		center := axis3{e.X, e.Y, e.Z}
		run := func(class int, start, initial axis3, hot int) {
			t.Helper()
			// Restore old local positions using the live insertion policy.
			// Some historical points are now inside the loading collar.
			space := freeFlight{s, portLibrary().radius[class] + hullPadding, z.limitKM()}
			if hot > 0 {
				// Give a pulse-driven vessel a full braking corridor.
				// A forced launch into plating is a separate collision test.
				departure := space
				departure.radius += 1.35
				start, _ = departure.checkedFix(start)
			} else {
				start, _ = space.checkedFix(start)
			}
			if s.occupied(start, space.radius) || s.inPlating(start) {
				t.Fatal("failed to clear origin", k, class, start)
			}
			for i, act := range [...]string{"dock", "approach", "hold", "orbit", "orbit"} {
				if k >= gateModelStart && act == "dock" {
					act = "jump"
				}
				p := &pilot{grid: z, sector: z.info.ID}
				p.Level, p.Active = 1, class
				p.setStats()
				p.ship.X, p.ship.Y, p.ship.Z = start.x, start.y, start.z
				p.course(act, e.ID)
				p.velocityAt(initial.mul(p.drive().limit))
				p.BoostTicks = hot
				requested := [...]int{0, 0, 2, 1, 5}[i]
				p.OrbitKM = requested
				var jumps []*pilot
				ok := false
				// Preserve the ordinary flight budget. Allow a flank passage
				// across the full enlarged city at the unboosted speed.
				ticks := 800 + int(math.Ceil(max(0., start.sub(center).length()-10)*2/(p.drive().limit*flightStep)))
				for tick := 0; tick < ticks; tick++ {
					z.fly(p, &jumps)
					switch act {
					case "dock":
						ok = p.Docked
					case "jump":
						ok = len(jumps) > 0
					case "approach":
						ok = p.Action == "idle" && p.Speed == 0 && math.Abs(distance(&p.ship, e)-1) < 1e-5
					case "hold":
						ok = p.Action == act && p.Speed == 0 && math.Abs(distance(&p.ship, e)-2) < 1e-5
					case "orbit":
						ok = tick >= 520 && p.Action == act && math.Abs(distance(&p.ship, e)-float64(p.OrbitKM)) < .005
					}
					if ok || p.Action == "idle" {
						break
					}
				}
				if !ok || s.occupied(p.position(), p.flightSpace().radius) {
					t.Fatalf("blocked model=%d hull=%d start=%v pulse=%d command=%s radius=%d position=%v action=%s touches=%d", k, class, start, hot, act, requested, p.position(), p.Action, p.bumps)
				}
				if act == "orbit" && p.OrbitKM != requested {
					if p.OrbitKM <= requested || p.OrbitKM > 7 {
						t.Fatal("invalid clearance orbit", requested, p.OrbitKM)
					}
					redirected++
				}
				total++
			}
		}
		for _, class := range []int{0, 7} {
			back := s.center.mul(2).sub(center).add(s.center.sub(center).direction().mul(3))
			if k >= gateModelStart {
				back = center.add(axis3{6, 3, 1})
			}
			for _, source := range [...]axis3{{}, back, center.add(axis3{z: 8}), center.add(axis3{3, -8, -1})} {
				run(class, source, axis3{}, 0)
			}
			if testing.Short() {
				continue
			}
			for j := 0; j < 48; j++ {
				phase := float64(j) * 2.3999632
				h := (float64(j) - 23.5) / 24
				c := math.Sqrt(1 - h*h)
				start := center.add(axis3{c * math.Cos(phase), c * math.Sin(phase), h}.mul(8))
				run(class, start, axis3{}, 0)
				run(class, start, axis3{math.Cos(phase + 1.6), math.Sin(phase + 1.6), 0}.mul(.76), 30)
			}
		}
	}
	t.Log(total, "local approaches in", structureCount, "structures,", redirected, "wider orbits")
}

func TestPhysicalClearance(t *testing.T) {
	lib := portLibrary()
	for class, r := range lib.radius {
		if class == capsuleClass {
			if r != .002 || r+hullPadding >= padKM {
				t.Fatal("unsupported capsule radius", r)
			}
			continue
		}
		if r <= 0 || class < legacyShips && r+hullPadding >= padKM ||
			class >= legacyShips && (r < float64(codex.Hulls[class].Length)*.0005 || r+hullPadding >= gateArrivalKM) {
			t.Fatal("unsupported hull", class, r)
		}
	}
	for i := range lib.models {
		m := &lib.models[i]
		limit := 2.4
		if i < len(stationRadii) {
			limit = float64(stationRadii[i]) / 1000
		}
		for k := 0; k < len(m.faces); k += 6 {
			if vertexAt(m.faces[k:], m.unit).length() >= limit {
				t.Fatal("model exceeds clear zone", i)
			}
		}
	}
	count := 0
	for id, a := range geo.Stars {
		for way := range a.Ways {
			if !hasStation(id, way) {
				continue
			}
			h := radialAnchor(id, way)
			h.Variant = codex.Sectors[id%len(codex.Sectors)].PortClass
			s := portBody(id, way, &h)
			if s.cast(axis3{}, axis3{h.X, h.Y, h.Z}, padKM).hit() {
				t.Fatal("centre approach obstructed", id, way)
			}
			count++
		}
	}
	t.Log(count, "station beacon approaches clear at 400 m")
}

func TestSavedHarbourFix(t *testing.T) {
	w := New()
	hub := radialAnchor(0, 0)
	hub.Variant = codex.Sectors[0].PortClass
	out := portBody(0, 0, &hub).outbound()
	stop := flightCenter(&hub).sub(out.mul((stationLeadM + stationDepthM) * .001))
	old := profile{Version: 1, Sector: 0, Level: 1, Hull: 76, Shield: 99, Energy: 57, Credits: 234567, X: stop.x, Y: stop.y, Z: stop.z}
	enter := func(data []byte) *pilot {
		t.Helper()
		if err := w.JoinSession("retro", "retro", 0, data, "s3"); err != nil {
			t.Fatal(err)
		}
		p := w.registry["retro"]
		if p.Credits != old.Credits || p.Energy != old.Energy || p.Shield != old.Shield || p.Hull != old.Hull {
			t.Fatal("save fields changed", p.profile())
		}
		return p
	}
	p := enter(old.encode())
	before := axis3{old.X, old.Y, old.Z}
	f := p.flightSpace()
	if !f.body.occupied(before, f.radius) {
		t.Fatal("bad fixture: expected the ship stop here")
	}
	after := p.position()
	if before == after || f.body.occupied(after, f.radius) || after.sub(before).length() > 1 {
		t.Fatal("expected a nearby, clear fix", before, after)
	}
	p = enter(w.Leave(p.ID))
	if p.position() != after {
		t.Fatal("valid fix changed during rejoin", after, p.position())
	}
	t.Logf("legacy fix displaced %.2f m, stable on rejoin", after.sub(before).length()*1000)
}

func TestObstructedHarbourSlip(t *testing.T) {
	w := New()
	// This mark is well outside the facility and over 150 km away.
	// The line to it, after alignment, cuts through the rear arrestor.
	hub := radialAnchor(0, 0)
	hub.Variant = codex.Sectors[0].PortClass
	out := portBody(0, 0, &hub).outbound()
	stop := flightCenter(&hub).sub(out.mul((stationLeadM + stationDepthM) * .001))
	saved := profile{Version: 1, Sector: 0, Level: 1, Hull: 150, Shield: 100, Energy: 100, X: stop.x, Y: stop.y, Z: 100}
	if err := w.JoinSession("slip", "slip", 0, saved.encode(), "s3"); err != nil {
		t.Fatal(err)
	}
	p := w.registry["slip"]
	w.Command(p.ID, Command{Op: "bookmark", Mode: "add", Note: "港区上空"})
	at := p.Markers[0]
	p.ship.Z = -100
	w.Command(p.ID, slipToMark(at, 0, 0))
	if p.Action != "align" {
		t.Fatal("not aligned", p.Action)
	}
	for tick := 0; tick < 100 && p.Action == "align"; tick++ {
		steps(w, 1)
	}
	if p.Action != "idle" || p.Energy != 100 || p.Markers[0] != at || p.ship.Z > -80 || p.Target != "" {
		t.Fatal("expected blocked mark, unspent capacitor, unchanged endpoint", p.Action, p.Energy, p.Markers[0], p.position())
	}
	if p.velocity.length() == 0 {
		t.Fatal("should continue coasting after cancellation")
	}
	// A different chord to the same target still works.
	p.ship.X, p.ship.Y, p.ship.Z = 42, 14, -100
	p.rest()
	w.Command(p.ID, slipToMark(at, 0, 0))
	for tick := 0; tick < 100 && p.Action != "idle"; tick++ {
		steps(w, 1)
	}
	if p.position() != (axis3{at.X, at.Y, at.Z}) || p.Markers[0] != at || p.Energy >= 100 {
		t.Fatal("unobstructed mark was not reached", p.Action, p.position(), p.Energy)
	}
}

// The forecast runs for a moving pilot only. Keep common empty-space
// cost separate from the two-wall path that requires resolution.
func BenchmarkHarbourPrediction(b *testing.B) {
	w := New()
	if err := w.JoinSession("run", "run", 0, nil, "s3"); err != nil {
		b.Fatal(err)
	}
	p := w.registry["run"]
	a := 164 * math.Pi / 180
	direction := axis3{math.Sin(a), math.Cos(a), 0}
	point := axis3{-8.12341, 8.91761, 0}
	for _, q := range []struct {
		name   string
		km     float64
		speed  float64
		boost  int
		strike bool
	}{
		{"Distant", 27, 1.6, 0, false}, {"Overhead", 4, 1.5, 0, false}, {"Glancing", 1.65, 1.338, 0, true}, {"UnderPower", 5, 3.45, 17, true},
	} {
		b.Run(q.name, func(b *testing.B) {
			p.ship.X, p.ship.Y, p.ship.Z = point.x-direction.x*q.km, point.y-direction.y*q.km, 0
			p.velocityAt(direction.mul(q.speed))
			p.BoostTicks = q.boost
			sample := p.helmReading()
			if (sample.Strike.Steps > 0) != q.strike {
				b.Fatal(sample)
			}
			b.ReportAllocs()
			b.ResetTimer()
			for i := 0; i < b.N; i++ {
				m := p.helmReading()
				if m.Strike.Steps != sample.Strike.Steps {
					b.Fatal("unstable projection")
				}
			}
		})
	}
}
