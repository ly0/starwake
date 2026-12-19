package sim

import (
	"math"
	"testing"
)

// A ship can hold its selected beacon distance on a small circle of the
// same sphere. Rotating only the plane is insufficient at the new lip.
func TestStationOffsetRings(t *testing.T) {
	sites := physicalExamples(t, New())
	examined, raised := 0, 0
	for k, z := range sites[:gateModelStart] {
		port := &z.port
		center := flightCenter(port)
		for hull := range codex.Hulls {
			p := &pilot{grid: z}
			p.Active, p.Level = hull, 1
			p.setStats()
			f := p.flightSpace()
			for _, km := range []int{1, 2, 3, 5, 10, 20} {
				p.OrbitKM = km
				requested := float64(km) + p.ship.rim() + port.rim()
				n, gap := p.circlePlane(port, axis3{x: 1}, axis3{z: 1}, requested)
				if p.orbitLift > 0 {
					raised++
					if requested != gap || n != f.body.outbound() || p.orbitLift >= gap {
						t.Fatalf("range changed site=%d hull=%d gap=%.3f lift=%.3f", k, hull, gap, p.orbitLift)
					}
				}
				pivot := center.add(n.mul(p.orbitLift))
				r := math.Sqrt(gap*gap - p.orbitLift*p.orbitLift)
				u := normalTo(n).direction()
				v := n.cross(u)
				previous := pivot.add(u.mul(r))
				for i := 1; i <= 64; i++ {
					sin, cos := math.Sincos(math.Pi * float64(i) / 32)
					at := pivot.add(u.mul(r * cos)).add(v.mul(r * sin))
					if math.Abs(at.sub(center).length()-gap) > 1e-8 || f.body.cast(previous, at.sub(previous), f.radius).hit() {
						t.Fatalf("unsafe circle site=%d hull=%d km=%d lift=%v", k, hull, km, p.orbitLift)
					}
					previous = at
				}
				examined++
			}
		}
	}
	if raised == 0 {
		t.Fatal("no elevated orbit")
	}
	t.Log(examined, "swept rings;", raised, "outward along approach axis")
}

// Cross an installation at an oblique angle with the service pilot.
// Check actual motion independently of its predicted time of arrival.
func TestStationOppositeFace(t *testing.T) {
	sites := physicalExamples(t, New())
	count, flanks := 0, 0
	for k, z := range sites[:gateModelStart] {
		s := z.solid()
		m := npcDrive(0, 1650)
		for i := 0; i < 32; i++ {
			ray := railAlternative(i*2, k).mul(s.model.reach + 1)
			a, b := s.center.sub(ray), s.center.add(ray)
			boat := pilotBoat{Entity: Entity{Kind: "trader", Variant: launchVariant, X: a.x, Y: a.y, Z: a.z}}
			f := z.trafficSpace(&boat.Entity)
			if !s.cast(a, b.sub(a), f.radius).hit() {
				continue
			}
			dest := Entity{X: b.x, Y: b.y, Z: b.z}
			ticks := z.launchTicks(&boat, &dest, m, 0)
			for frame := 1; frame <= ticks; frame++ {
				was := flightCenter(&boat.Entity)
				_, done := z.guideBerth(&boat.helm, &boat.Entity, &dest, m, 0)
				if frame == 1 && boat.helm.lane != nil && boat.helm.lane.second != nil {
					flanks++
				}
				pos := flightCenter(&boat.Entity)
				if boat.helm.lights&glanced != 0 || s.cast(was, pos.sub(was), f.radius-1e-6).hit() || done != (frame == ticks) || pos.sub(was).length() > m.limit*flightStep+1e-8 {
					t.Fatalf("service passage %d/%d frame=%d/%d hit=%v done=%v", k, i, frame, ticks, boat.helm.lights&glanced != 0, done)
				}
			}
			if b.sub(flightCenter(&boat.Entity)).length() > 1e-8 || boat.helm.velocity != (axis3{}) {
				t.Fatal("bad arrival")
			}
			count++
		}
	}
	if flanks < 1 || count < 200 {
		t.Fatal("inadequate coverage", count, flanks)
	}
	t.Log(count, "service crossings", flanks, "two-turn clearances")
}

// Approach from both sides of a real mesh. A 700 m setback along a ray
// can still leave only metres of side clearance under an overhang.
func TestServiceRecesses(t *testing.T) {
	sites := physicalExamples(t, New())
	swept, outer, openings := 0, 0, 0
	for k, z := range sites[:len(stationRadii)] {
		body := z.solid()
		m := npcDrive(0, 1650)
		for i := 0; i < 64; i++ {
			ray := railAlternative(i, k).mul(body.model.reach + 1)
			pivot := body.center
			// Sample chords across the actual face, too. A city may have
			// an uninterrupted central mass with the gaps at the rim.
			if i%8 == 0 {
				pivot = pivot.add(body.outbound().mul(body.model.scale - stationSetbackM*.001))
				sn, cs := math.Sincos(math.Pi*float64(i)/64)
				ray = body.x.mul(cs).add(body.outbound().cross(body.x).mul(sn)).mul(ray.length())
			}
			a, b := pivot.sub(ray), pivot.add(ray)
			boat := pilotBoat{Entity: Entity{Kind: "trader", Variant: launchVariant}}
			f := z.trafficSpace(&boat.Entity)
			d := b.sub(a)
			front, back := body.cast(a, d, f.radius), body.cast(b, d.mul(-1), f.radius)
			if front.hit() != back.hit() {
				t.Fatal("one-sided crossing", k, i)
			}
			if !front.hit() {
				// A chord can now pass completely through the open district.
				// Keep all 64 obstruction trials by translating the same ray
				// through the physical stop, well outside at either end.
				openings++
				stop := body.center.add(body.outbound().mul(body.model.scale - (stationSetbackM+stationDepthM)*.001))
				ray = ray.mul(2)
				a, b = stop.sub(ray), stop.add(ray)
				d = b.sub(a)
				front, back = body.cast(a, d, f.radius), body.cast(b, d.mul(-1), f.radius)
				if !front.hit() || !back.hit() {
					t.Fatal("missing stop", k, i)
				}
			}
			a = a.add(d.mul(front.fraction)).sub(d.direction().mul(.7))
			b = b.sub(d.mul(back.fraction)).add(d.direction().mul(.7))
			if body.occupied(a, f.radius) || body.occupied(b, f.radius) || !body.cast(a, b.sub(a), f.radius).hit() {
				t.Fatal("invalid service endpoints", k, i)
			}
			boat.X, boat.Y, boat.Z = a.x, a.y, a.z
			dest := Entity{X: b.x, Y: b.y, Z: b.z}
			ticks := z.launchTicks(&boat, &dest, m, 0)
			if ticks <= 0 || ticks > 4000 {
				t.Fatal("invalid passage duration", k, i, ticks)
			}
			for frame := 1; frame <= ticks; frame++ {
				was := flightCenter(&boat.Entity)
				_, done := z.guideBerth(&boat.helm, &boat.Entity, &dest, m, 0)
				if frame == 1 && boat.helm.lane != nil && boat.helm.lane.third != nil {
					outer++
				}
				here := flightCenter(&boat.Entity)
				if boat.helm.lights&glanced != 0 || body.cast(was, here.sub(was), f.radius).hit() ||
					done != (frame == ticks) || !f.holds(here) || here.sub(was).length() > m.limit*flightStep+1e-8 {
					t.Fatalf("unsafe ferry %d/%d frame %d/%d", k, i, frame, ticks)
				}
			}
			if b.sub(flightCenter(&boat.Entity)).length() > 1e-8 || boat.helm.velocity != (axis3{}) {
				t.Fatal("missed berth", k, i)
			}
			swept++
		}
	}
	if swept != len(stationRadii)*64 || outer == 0 || openings == 0 {
		t.Fatal("insufficient coverage", swept, outer, openings)
	}
	t.Log(swept, "recess crossings", outer, "exterior connections", openings, "open chords")
}
