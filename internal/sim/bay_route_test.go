package sim

import (
	"math"
	"testing"
)

func deckWorld(t *testing.T, hull int) (*World, *pilot) {
	w := New()
	p := join(t, w, "sortie", 0)
	p.Active = hull
	p.setStats()
	p.Docked = false
	p.ship.X, p.ship.Y, p.ship.Z = -68, 52, 17
	return w, p
}
func addFlight(p *pilot, k, n, serial int) *airUnit {
	p.Bay.Sequence = max(p.Bay.Sequence, serial)
	u := airUnit{Serial: serial, Model: k, Ship: p.Active, Count: n}
	u.Shield = u.shieldMax()
	p.Bay.Units = append(p.Bay.Units, u)
	return p.unit(serial)
}
func TestDeckMotherVolume(t *testing.T) {
	_, p := deckWorld(t, 189)
	u := addFlight(p, 6713, 6, 1)
	z := p.grid
	z.launchCraft(p, u)
	a := p.air[u.Serial]
	minGap := math.Inf(1)
	inside := 0
	for i := 0; i <= 300; i++ {
		d := centerDistance(&p.ship, &a.Entity)
		gap := d - p.ship.rim()
		if gap < 0 {
			inside++
		}
		minGap = min(minGap, gap)
		if i == 0 || i == 10 || i == 50 || i == 300 {
			t.Logf("step %d SC-74 centre %.3f km, boundary %.3f km, clearance %.3f km", i, d, p.ship.rim(), gap)
		}
		if i < 300 {
			z.moveCraft(p, u, a, uint64(i+1))
		}
	}
	if minGap < .061 {
		t.Errorf("inside mother volume in %d of 301 steps, minimum signed distance %.4f km", inside, minGap)
	}
}

func (z *sector) launchCraft(p *pilot, u *airUnit) {
	rail, ok := z.planRail(p, u, nil)
	if !ok {
		panic("blocked test launch")
	}
	z.assignFlight(p, u, rail)
}

func TestDeckRecallBoundary(t *testing.T) {
	for _, tc := range []struct {
		label string
		model int
		at    float64
		field *signalField
		want  bool
	}{
		{"inside", 6713, 299.99, nil, false},
		{"exactly", 6713, 300, nil, false},
		{"outside", 6713, 300.01, nil, true},
		{"distant", 6713, 342, nil, true},
		{"point", 6713, 342, &signalField{points: 1, web: 1}, false},
		{"scram", 6713, 342, &signalField{scram: true, web: 1}, false},
		{"web", 6713, 342, &signalField{web: .42}, true},
		{"drone", patrolOne(), 342, nil, false},
	} {
		t.Run(tc.label, func(t *testing.T) {
			w, p := deckWorld(t, 189)
			z := p.grid
			p.ship.X = -170
			u := addFlight(p, tc.model, 1, 1)
			z.launchCraft(p, u)
			a := p.air[1]
			a.X, a.Y, a.Z = p.ship.X+p.ship.rim()+tc.at, p.ship.Y, p.ship.Z
			if !z.inside(a.X, a.Y, a.Z) {
				t.Fatal("bad test origin")
			}
			if tc.field != nil {
				z.spectra = map[*Entity]*signalField{&a.Entity: tc.field}
			}
			if s := z.orderCraft(p, Command{Mode: "recall"}, w.now()); s != "" {
				t.Fatal(s)
			}
			fast, approached := 0, 0
			maxLeg := 0.
			var last, left int
			before := flightCenter(&a.Entity)
			for i := 1; i < 800 && p.air[1] != nil; i++ {
				z.moveCraft(p, u, a, uint64(i))
				after := flightCenter(&a.Entity)
				l := after.sub(before).length()
				if i == 1 && (a.recovery != nil || l > .5 || p.air[1] == nil) {
					t.Fatal("immediate recall or acceleration", i, l)
				}
				if centerDistance(&a.Entity, &p.ship) < p.ship.rim()+craftRadius(u.Model) {
					t.Fatal("hull crossing", i)
				}
				if a.recovery != nil {
					fast++
					if a.Action != "slip" || z.scannable(p, &a.Entity) || z.objects[a.ID] != &a.Entity {
						t.Fatal("unprotected or vanished transit", i)
					}
					read := p.airReport(w.now()).Crew[0]
					left = read.ReturnTicks
					if read.ReturnStage != "slip" || left < 1 || last != 0 && last-left != 1 || read.Tube != 1 {
						t.Fatal("countdown", last, read)
					}
					if fast == 1 {
						if s := z.orderCraft(p, Command{Mode: "work", Slot: 1}, w.now()); s == "" {
							t.Fatal("changed a committed leg")
						}
						if s := z.orderCraft(p, Command{Mode: "recall", Slot: 1}, w.now()); s != "" {
							t.Fatal("duplicate recall", s)
						}
					}
					last = left
					if after.x >= before.x {
						t.Fatal("not monotonic")
					}
					maxLeg = max(maxLeg, l)
				} else if fast > 0 {
					approached++
					if approached == 1 && (math.Abs(distance(&a.Entity, &p.ship)-recoveryExit) > .00001 || last != 1 || !z.scannable(p, &a.Entity)) {
						t.Fatal("wrong exit", last, distance(&a.Entity, &p.ship))
					}
				}
				before = after
				if i >= 95 && !tc.want {
					break
				}
			}
			if tc.want {
				if fast < 4 || approached < 3 || maxLeg < 10 || p.air[1] != nil || z.objects[a.ID] != nil || u.Rest <= w.now() {
					t.Fatalf("recall failed fast %d approach %d longest %.3f remain %t, gap %.3f", fast, approached, maxLeg, p.air[1] != nil, distance(&a.Entity, &p.ship))
				}
				t.Logf("%d transit ticks, %d approach ticks, peak step %.2f km", fast, approached, maxLeg)
			} else if fast != 0 || p.air[1] == nil || distance(&a.Entity, &p.ship) >= tc.at {
				t.Fatal("wrong sublight recall", fast, distance(&a.Entity, &p.ship))
			}
		})
	}
}

func TestDeckAllGalleries(t *testing.T) {
	_, p := deckWorld(t, 189)
	z := p.grid
	n, goes := 0, 0
	for i := range codex.Hulls {
		h := hangarAt(i, "")
		if h.Tubes == 0 {
			continue
		}
		n++
		p.Active = i
		p.setStats()
		for _, face := range []heading{{12, 9000}, {413, -9000}, {8750, 2730}, {36000, 0}} {
			p.face = face
			p.Bay.Units = nil
			p.ship.X, p.ship.Y, p.ship.Z = -68, 52, 17
			p.velocity = face.vector().mul(.10)
			for j := 1; j <= h.Tubes; j++ {
				k := 6747
				if j > h.Classes[0] {
					k = 6787
					if h.Classes[1] == 0 {
						k = 6713
					}
				}
				u := addFlight(p, k, 2, j)
				z.launchCraft(p, u)
				d := p.air[j]
				if d.tube != j || d.post != 0 || math.Abs(centerDistance(&p.ship, &d.Entity)-approachRadius(&p.ship)-.65) > .00001 {
					t.Fatal("wrong tube", i, d.tube)
				}
				for k := 1; k < j; k++ {
					if centerDistance(&p.air[k].Entity, &d.Entity) < .2 {
						t.Fatal("tube overlap", i, j, k)
					}
				}
				goes++
			}
			for frame := 1; frame <= 1150 && len(p.air) != 0; frame++ {
				v := p.velocity.mul(flightStep)
				p.ship.X += v.x
				p.ship.Y += v.y
				p.ship.Z += v.z
				for k := 1; k <= h.Tubes; k++ {
					d := p.air[k]
					if d == nil {
						continue
					}
					if frame == 30 {
						d.boost = 65
					}
					if frame == 90 {
						d.mode = "recall"
					}
					z.moveCraft(p, p.unit(k), d, uint64(frame))
					gap := centerDistance(&p.ship, &d.Entity) - approachRadius(&p.ship)
					if !(gap >= craftRadius(d.Variant)-1e-7) {
						t.Fatalf("hull %d tube %d frame %d gap %.5f", i, k, frame, gap)
					}
					if p.air[k] == nil {
						pt, _ := z.landingLight(p, d, &p.ship)
						if frame <= 90 || flightCenter(&d.Entity).sub(pt).length() > tubeCapture {
							t.Fatal("instant or wrong recovery", i, k, frame)
						}
					}
				}
			}
			if len(p.air) > 0 {
				for k, d := range p.air {
					pt, _ := z.landingLight(p, d, &p.ship)
					t.Log(i, k, face, pt.sub(flightCenter(&d.Entity)), d.helm.velocity)
				}
				t.Fatal("failed to dock", i, face)
			}
		}
	}
	t.Logf("%d hulls, %d launches and moving recoveries", n, goes)
	if n != 17 || goes != 276 {
		t.Fatal(n)
	}
}

func TestDeckSweptAndOpposite(t *testing.T) {
	_, p := deckWorld(t, 189)
	z := p.grid
	u := addFlight(p, 6747, 6, 1)
	z.launchCraft(p, u)
	a := p.air[1]
	r := approachRadius(&p.ship) + craftRadius(u.Model)
	body := p.position()
	for i := 0; i < 64; i++ {
		bearing := railAlternative(i, 0)
		from := body.sub(bearing.mul(r + 3))
		to := body.add(bearing.mul(r + 3))
		a.X, a.Y, a.Z = to.x, to.y, to.z
		a.helm.velocity = bearing.mul(100)
		wingSpace(p, &a.npc, &p.ship, nil).sweep(&a.npc, z.trafficSpace(&a.Entity), from)
		if flightCenter(&a.Entity).sub(body).dot(bearing) > -r+1e-7 || a.helm.velocity.length() > .0001 {
			t.Fatal("boost swept right through", i)
		}
	}
	a.helm = npcHelm{}
	a.X, a.Y, a.Z = body.x-r-1, body.y, body.z
	target := &Entity{Kind: "player", X: body.x + 30, Y: body.y, Z: body.z, RimM: 7950}
	vel := envelope{limit: 5.5, tau: .54}
	near := 100.
	for i := 0; i < 670; i++ {
		start := flightCenter(&a.Entity)
		z.orbitCraft(p, a, target, vel, 1.6, uint64(i), u.Serial)
		end := flightCenter(&a.Entity)
		for _, e := range []*Entity{&p.ship, target} {
			c := flightCenter(e)
			if segmentPoint(c, start, end).sub(c).length() < approachRadius(e)+craftRadius(u.Model)-1e-7 {
				t.Fatal("corner cut", i)
			}
		}
		near = min(near, distance(&a.Entity, target))
	}
	if near > 2.3 {
		t.Fatal("could not reach far side", near)
	}
	// A stopped fighter at the centreline of an approaching hull.
	a.mode = "hold"
	a.X, a.Y, a.Z = body.x+.5, body.y, body.z
	z.moveCraft(p, u, a, 678)
	if centerDistance(&p.ship, &a.Entity) < r {
		t.Fatal("stationary overlap")
	}
}

func TestDeckImpediments(t *testing.T) {
	for _, way := range []int{0, gateGrid(0, 16)} {
		w, p := deckWorld(t, 189)
		if way != 0 {
			w.shiftRealm(p, mouth{0, way}, 18)
		}
		z := p.grid
		s := z.solid()
		u := addFlight(p, 6747, 6, 1)
		r := approachRadius(&p.ship)
		checks := 0
		for i := 0; i < 288 && checks < 12; i++ {
			p.face = initialHeading.turned(railAlternative(i%64, i/64))
			out := launchLock(p, &p.ship, 1, 1).marker(r + .65).direction()
			radius := max(10., s.model.reach+r+1)
			start := s.center.sub(out.mul(radius))
			segment := out.mul(2 * radius)
			h := s.cast(start, segment, .025)
			if !h.hit() {
				continue
			}
			block := start.add(segment.mul(h.fraction))
			centre := block.sub(out.mul(r + .65))
			if s.occupied(centre, r) || !s.occupied(block, craftRadius(u.Model)) {
				continue
			}
			p.ship.X, p.ship.Y, p.ship.Z = centre.x, centre.y, centre.z
			rail, ok := z.planRail(p, u, nil)
			if !ok || rail.at.sub(block).length() < .1 || s.occupied(rail.at, craftRadius(u.Model)) {
				t.Fatal("no safe alternate", i, way, ok)
			}
			z.assignFlight(p, u, rail)
			d := p.air[1]
			for j := 1; j < 1110 && p.air[1] != nil; j++ {
				if j == 55 {
					d.mode = "recall"
				}
				z.moveCraft(p, u, d, uint64(j))
				if s.occupied(flightCenter(&d.Entity), craftRadius(u.Model)-1e-5) || centerDistance(&p.ship, &d.Entity) < r+craftRadius(u.Model)-1e-6 {
					t.Fatal("contact", way, i, j)
				}
			}
			if p.air[1] != nil {
				t.Fatal("failed to recover", way, i, distance(&p.ship, &d.Entity))
			}
			u.Rest = 0
			checks++
		}
		t.Log("grid", way, "blocked exits tested", checks)
		if checks < 8 {
			t.Fatal("insufficient blocked cases", way, checks)
		}
	}
}

func TestDeckBlockedRelink(t *testing.T) {
	_, p := deckWorld(t, 189)
	z := p.grid
	u := addFlight(p, 6747, 6, 1)
	origin := p.position().add(axis3{8, 14, 2})
	u.Moor = &stray{Point: [3]float64{origin.x, origin.y, origin.z}}
	a, ok := z.planRail(p, u, nil)
	if !ok || a.at != origin {
		t.Fatal("relinked remotely", a.at, origin)
	}
	u.Moor.Point[2] = z.limitKM() + 1
	if _, ok = z.planRail(p, u, nil); ok {
		t.Fatal("teleported illegal position to operator")
	}
	u.Moor.Point = [3]float64{p.ship.X, p.ship.Y + .123, p.ship.Z}
	a, ok = z.planRail(p, u, nil)
	if !ok || math.Abs(a.at.y-p.ship.Y-approachRadius(&p.ship)-.65) > 1e-6 {
		t.Fatal("old save overlap", a.at)
	}
	u.Moor = nil
	for _, i := range []int{-1, 1} {
		for _, j := range []int{-1, 1} {
			for _, k := range []int{-1, 1} {
				m := z.limitKM()
				p.ship.X, p.ship.Y, p.ship.Z = float64(i)*m, float64(j)*m, float64(k)*m
				var rails []launchRail
				for slot := 1; slot <= 5; slot++ {
					a, ok = z.planRail(p, u, rails)
					if !ok || a.tube != slot || !z.inside(a.at.x, a.at.y, a.at.z) {
						t.Fatal("corner launch", p.position(), slot)
					}
					rails = append(rails, a)
				}
			}
		}
	}
}
