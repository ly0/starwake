package sim

import (
	"math"
	"os"
	"testing"
)

// Check gallery registration independently of the server rotation helper.
// The local coordinate order is the one in the Blender exports.
func TestDeckRegistration(t *testing.T) {
	_, p := deckWorld(t, 172)
	z := p.grid
	n := 0
	headings := []heading{{36000, 0}, {9000, 0}, {18603, 9000}, {13055, -9000}, {17999, 5400}, {26927, -8318}}
	for k := range codex.Hulls {
		locks := carrierGalleries[k]
		if len(locks) == 0 {
			continue
		}
		p.Active = k
		p.setStats()
		if len(locks) != hangarAt(k, "").Tubes {
			t.Fatal(k, "missing launch station")
		}
		for h, nose := range headings {
			p.face = nose
			// Convert a grid-space point back into the ship's local coordinates.
			local := func(point axis3) axis3 {
				yaw, pitch := float64(p.face[0])/angleSteps, float64(p.face[1])/angleSteps
				m := point.sub(p.position())
				f := m.x*math.Sin(yaw) + m.y*math.Cos(yaw)
				return axis3{f*math.Cos(pitch) + m.z*math.Sin(pitch), m.z*math.Cos(pitch) - f*math.Sin(pitch), m.x*math.Cos(yaw) - m.y*math.Sin(yaw)}
			}
			p.Bay.Units = nil
			for i, lock := range locks {
				u := addFlight(p, 6747, 2, i+1)
				z.launchCraft(p, u)
				d := p.air[i+1]
				at := flightCenter(&d.Entity)
				step := local(at).sub(lock.origin)
				look := local(p.position().add(d.Face.vector()))
				if step.dot(lock.out) <= 0 || step.cross(lock.out).length() > 1e-7 ||
					look.separation(lock.out) > .00014 || d.departureTicks != 5 || d.tube != i+1 {
					t.Fatal(k, h, i, "off axis", step, lock, look)
				}
				speed := 0.
				for tick := 1; tick <= 5; tick++ {
					z.moveCraft(p, u, d, uint64(tick))
					delta := flightCenter(&d.Entity).sub(at)
					next := d.helm.velocity.length()
					if speed >= next || delta.separation(d.departure) > 1e-6 ||
						d.departureTicks != 5-tick || d.Action != "approach" {
						t.Fatal(k, h, i, tick, "off launch bearing", delta, d.departure, next, speed)
					}
					speed = next
				}
				// A 3-D turn changes the ship-fixed recovery point. The
				// initial geographic bearing must never override the lock.
				p.face = headings[(h+1)%len(headings)]
				point, ok := z.landingLight(p, d, &p.ship)
				offset := local(point).sub(lock.origin)
				if !ok || offset.dot(lock.out) <= 0 || offset.cross(lock.out).length() > 1e-7 ||
					math.Abs(local(point).length()-approachRadius(&p.ship)-tubeStandOff) > 1e-7 {
					t.Fatal(k, h, i, "wrong landing light", local(point), lock)
				}
				p.face = nose
				n++
			}
			for key, d := range p.air {
				delete(z.objects, d.ID)
				delete(p.air, key)
			}
		}
	}
	if len(carrierGalleries) != 14 || n != 62*len(headings) {
		t.Fatal(n)
	}
	t.Log(n, "launch paths and turns across 62 flight locks")
}

// Place station or gate metal directly over every surveyed exit. A
// returning squad must also find an approach with room to brake.
func TestDeckObstructedGalleries(t *testing.T) {
	total := 0
	w, p := deckWorld(t, 172)
	worlds := []mouth{{0, 0}, {0, gateGrid(0, 16)}}
	full := os.Getenv("STARWAKE_TRAFFIC_LANES") != ""
	if full {
		worlds = nil
		for _, site := range physicalExamples(t, w) {
			worlds = append(worlds, mouth{site.info.ID, site.info.Orbit})
		}
	}
	for way, site := range worlds {
		before := total
		if p.grid.info.ID != site.Realm || p.grid.info.Orbit != site.Way {
			w.shiftRealm(p, site, 18)
		}
		if full && p.grid.solid().model != &portLibrary().models[way] {
			t.Fatal("unexpected assembly", way)
		}

		z := p.grid
		s := z.solid()
		for k := range codex.Hulls {
			if len(carrierGalleries[k]) == 0 {
				continue
			}
			p.Active = k
			p.setStats()
			p.Bay.Units = nil
			r := approachRadius(&p.ship)
			u := addFlight(p, 6747, 6, 1)
			previous := []launchRail{}
			for j := range carrierGalleries[k] {
				checks := 0
				for i := 0; i < 768 && (full || checks < 3); i++ {
					p.face = initialHeading.turned(railAlternative(i%64, j*13+k+i/64))
					ray := launchLock(p, &p.ship, j+1, 1)
					offset := ray.marker(r + .65)
					out := offset.direction()
					extent := max(10., s.model.reach+r+1)
					start, line := s.center.sub(out.mul(extent)), out.mul(2*extent)
					hit := s.cast(start, line, .025)
					if !hit.hit() {
						continue
					}
					block := start.add(line.mul(hit.fraction))
					centre := block.sub(offset)
					if s.occupied(centre, r) || !s.occupied(block, craftRadius(u.Model)) {
						continue
					}
					p.ship.X, p.ship.Y, p.ship.Z = centre.x, centre.y, centre.z
					rail, ok := z.planRail(p, u, previous)
					if !ok || rail.tube != j+1 || s.occupied(rail.at, craftRadius(u.Model)) {
						t.Fatal("no alternate", way, k, j, i)
					}
					z.assignFlight(p, u, rail)
					d := p.air[1]
					for frame := 1; frame <= 600 && p.air[1] != nil; frame++ {
						if frame == 40 {
							d.mode = "recall"
						}
						z.moveCraft(p, u, d, uint64(frame))
						at := flightCenter(&d.Entity)
						if s.occupied(at, craftRadius(u.Model)-1e-5) || at.sub(centre).length() < r+craftRadius(u.Model)-1e-5 {
							t.Fatalf("hull contact grid=%d k=%d lock=%d i=%d frame=%d", way, k, j+1, i, frame)
						}
					}
					if p.air[1] != nil {
						q, yes := z.landingLight(p, d, &p.ship)
						t.Errorf("failed grid=%d k=%d lock=%d i=%d gap=%.3f dest=%.3f ok=%v", way, k, j+1, i, distance(&p.ship, &d.Entity), q.sub(flightCenter(&d.Entity)).length(), yes)
						delete(z.objects, d.ID)
						delete(p.air, 1)
					}
					u.Rest = 0
					checks++
					total++
				}
				previous = append(previous, launchRail{tube: j + 1, at: axis3{120, 120, 120}})
				if checks == 0 || !full && checks != 3 {
					t.Fatal("too few blocked galleries", k, j, way, checks)
				}
			}
		}
		t.Log("site", site, total-before, "obstructed approaches")
	}
	if (!full && total != 372) || (full && total < 90000) {
		t.Fatal(total)
	}
	t.Log(total, "obstructed approaches")
}
