package sim

import (
	"encoding/json"
	"fmt"
	"math"
	"testing"
)

// Use real racks, stores, commands and the same scheduler as a pilot.
// Include both marks of every module that changes displacement.
func TestSiegeMotion(t *testing.T) {
	for _, tc := range []struct{ id, hull int }{
		{7619, 156}, {7620, 156}, {7621, 180}, {7622, 180}, {7623, 151},
		{7624, 151}, {7625, 150}, {7626, 150}, {7627, 152}, {7628, 152},
	} {
		t.Run(fmt.Sprint(tc.id), func(t *testing.T) {
			w, p, _ := systemHull(t, tc.hull)
			mountSystem(t, w, p, 0, tc.id)
			fuel, units, _ := p.systemBill(product(tc.id), 0)
			supplyShip(t, p, fuel, units)
			systemsAway(t, w, p, -48, 46)
			c := launchDevice(p, 0)
			base := p.stats.Drive
			origin := p.position()
			v := axis3{.087, -.043, .015}
			p.velocityAt(v)
			p.BoostTicks = 12
			p.boostHot = true
			p.stats.Drive.overdrive(0)
			run := fireDevice(t, w, p, c)
			h := p.helmReading()
			b := h.Ballast
			if b.ID != tc.id || b.Mass != 10*base.Mass || p.launchMass() != b.Mass || b.Inertia != base.Inertia || b.Ticks != run.Length-1 || h.Motion != millimetresPerSecond(v) || p.velocity != v || p.position() != origin || p.poweredTicks() != 0 {
				t.Fatal("transition", h, base, p.velocity, run)
			}
			raw, err := json.Marshal(h)
			var copy helmReading
			if err != nil || json.Unmarshal(raw, &copy) != nil || h != copy {
				t.Fatalf("owner round trip: %s", raw)
			}
			tau := float64(10*base.Mass) * base.Inertia * 1e-6
			check := func(pos, vel axis3) {
				t.Helper()
				if p.velocity.sub(vel).length() > 1e-10 || p.position().sub(pos).length() > 1e-10 || p.stats.Drive != base || p.lights != 0 || p.Action != "idle" {
					t.Fatalf("unexpected coast: position %v vs %v, velocity %v vs %v, drive %+v vs %+v, lights %d, action %s", p.position(), pos, p.velocity, vel, p.stats.Drive, base, p.lights, p.Action)
				}
			}
			w.Command(p.ID, Command{Op: "cruise", X: 1})
			for i := 1; i <= 25; i++ {
				w.Tick(nil)
				expected := v.mul(math.Exp(-flightStep * float64(i) / tau))
				check(origin.add(v.sub(expected).mul(tau)), expected)
				if p.helmReading().Ballast.Ticks != b.Ticks-i || p.flightHandling().Mass != b.Mass {
					t.Fatal("cycle drift", i, p.helmReading())
				}
			}
			// A final paid frame then a cold frame. Neither transition
			// rescales speed or applies the factor to the fit a second time.
			run.Left = 2
			w.Tick(nil)
			last, vel := p.position(), p.velocity
			if p.helmReading().Ballast.Ticks != 0 || p.launchMass() != b.Mass {
				t.Fatal("last frame", p.helmReading())
			}
			w.Tick(nil)
			m := base.cruise(false)
			end := vel.mul(math.Exp(-flightStep / m.tau))
			check(last.add(vel.sub(end).mul(m.tau)), end)
			if p.helmReading().Ballast != (ballastReading{}) || p.flightHandling() != base || p.launchMass() != base.Mass {
				t.Fatal("cold restoration", p.helmReading(), p.flightHandling())
			}
		})
	}
}

func TestSiegeMotionRenewal(t *testing.T) {
	w, p, _ := systemHull(t, 156)
	mountSystem(t, w, p, 0, 7619)
	supplyShip(t, p, 7689, 250)
	systemsAway(t, w, p, -48, 46)
	origin, base := p.position(), p.stats.Drive
	c := launchDevice(p, 0)
	c.Pulse = 2
	r := fireDevice(t, w, p, c)
	h := p.helmReading()
	if h.Position != millimetres(origin) || h.Ballast.Mass != 10*base.Mass || h.Ballast.Ticks != 1499 {
		t.Fatal("standstill", h)
	}
	steps(w, 5)
	if p.velocity != (axis3{}) || p.position() != origin {
		t.Fatal("movement at standstill")
	}
	r.Left = 1
	v := axis3{x: .07}
	p.velocityAt(v)
	w.Tick(nil)
	next := p.helmReading().Ballast
	if p.Load[7689] != 0 || next != h.Ballast || math.Abs(p.velocity.x-v.x*math.Exp(-flightStep/(10*base.cruise(false).tau))) > 1e-12 {
		t.Fatal("renewal", p.Load, next, p.velocity)
	}
	p.systems.slots[0].Left = 1
	w.Tick(nil)
	if p.helmReading().Ballast != (ballastReading{}) || p.anchored() || p.flightHandling() != base || p.velocity == (axis3{}) {
		t.Fatal("empty store", p.helmReading(), p.velocity)
	}
	p.systems = &shipController{}
	p.systems.slots[0].ID, p.systems.slots[0].Left = 7619, 5
	p.systems.slots[0].Cold = true
	if p.flightHandling() != base {
		t.Fatal("cancelled effect")
	}
	p.systems.slots[0].ID, p.systems.slots[0].Cold = 7634, false
	if !p.anchored() || p.flightHandling() != base {
		t.Fatal("unrelated movement lock")
	}
}

func TestSiegeMotionCollision(t *testing.T) {
	w, p, _ := systemHull(t, 156)
	mountSystem(t, w, p, 0, 7619)
	supplyShip(t, p, 7689, 125)
	systemsAway(t, w, p, -48, 46)
	q := systemsMate(t, w, p, "peer", 156, 10)
	fireDevice(t, w, p, launchDevice(p, 0))
	center := axis3{-48, 46, 20}
	u := [2]float64{.09, -.09}
	common := (10*u[0] + u[1]) / 11
	const hit = .12
	for i, ship := range []*pilot{p, q} {
		tau := ship.drive().tau
		start := u[i] * math.Exp(hit/tau)
		ship.velocityAt(axis3{x: start})
		ship.ship.X = center.x - float64(1-2*i)*(portLibrary().radius[ship.Class]+hullPadding) - (start-u[i])*tau
		ship.ship.Y, ship.ship.Z = center.y, center.z
	}
	w.Tick(nil)
	for i, ship := range []*pilot{p, q} {
		k := ship.keel
		expected := (common - keelRebound*(u[i]-common)) * math.Exp(-(flightStep-hit)/ship.drive().tau)
		if k == nil || k.Mass != ship.stats.Drive.Mass*[]int{10, 1}[i] || k.Count != 1 || k.At != 120000 || math.Abs(ship.velocity.x-expected) > 1e-9 {
			t.Fatal("inertial collision", i, k, ship.velocity, expected)
		}
	}
}

func TestSiegeMotionPort(t *testing.T) {
	w, p, _ := systemHull(t, 156)
	mountSystem(t, w, p, 0, 7619)
	supplyShip(t, p, 7689, 125)
	systemsAway(t, w, p, -48, 46)
	run := fireDevice(t, w, p, launchDevice(p, 0))
	f := p.flightSpace()
	s := f.body
	if s.model == nil {
		t.Fatal("missing port")
	}
	// Aim through a known hull plate, not a generic enclosing sphere.
	start := s.center.add(axis3{35, 19, -7})
	dir := s.center.add(s.world(vertexAt(s.model.faces, s.model.unit))).sub(start)
	hit := s.cast(start, dir, f.radius)
	if !hit.hit() {
		t.Fatal("no solid")
	}
	axis := dir.direction()
	impact := start.add(dir.mul(hit.fraction))
	for _, left := range []int{2, 46, 160} {
		run.Left = left
		pos := impact.sub(axis.mul(1.2))
		v := axis.mul(.14)
		p.ship.X, p.ship.Y, p.ship.Z = pos.x, pos.y, pos.z
		p.velocityAt(v)
		strike := p.helmReading().Strike
		if strike.Steps <= left || strike.Until <= 0 {
			t.Fatal("no transition across contact", left, strike)
		}
		// Integrate a step at a time through the real expiry boundary
		// instead of reusing the predictor's ray and exponential shortcuts.
		var track float64
		var first, tick int
		for v != (axis3{}) && tick < 10000 {
			tick++
			run.Left = max(0, left-tick)
			leg := f.step(pos, v, p.drive(), axis3{})
			if first == 0 && leg.contacts > 0 {
				first = tick
			}
			track += leg.travel
			pos, v = leg.pos, leg.v
		}
		if tick != strike.Steps || first != strike.Until || millimetres(pos) != strike.End || int(math.Round(track*1e6)) != strike.Distance {
			t.Fatal("berth trajectory", left, tick, first, track, pos, strike)
		}
		t.Logf("paid steps %d, first hit %d, rest %d, travel %.6f km", left-1, first, tick, track)
	}
}
