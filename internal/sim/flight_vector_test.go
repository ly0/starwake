package sim

import (
	"math"
	"testing"
)

func vectorOrder(d *sortie, slot int, delta axis3) Command {
	return Command{Mode: "vector", Slot: slot, RunID: d.flightID, X: delta.x, Y: delta.y, Z: delta.z}
}

func TestDeckPointOrder(t *testing.T) {
	w, p := deckWorld(t, 189)
	z := p.grid
	for i := 1; i <= 2; i++ {
		z.launchCraft(p, addFlight(p, 6713, 6, i))
	}
	a, b := p.air[1], p.air[2]
	fix := flightCenter(&a.Entity)
	delta := a.departure.mul(15).add(axis3{z: 9})
	end := fix.add(delta)
	before := p.position()
	cmd := vectorOrder(a, 1, delta)
	reply := airOrder(t, w, p, cmd, true)
	v := reply.Crew[0]
	if v.Destination == nil || *v.Destination != [3]float64{end.x, end.y, end.z} || math.Abs(v.Remaining-delta.length()) > 1e-7 || v.Order != "vector" || v.FlightID <= 0 || v.FlightID == reply.Crew[1].FlightID || reply.Crew[1].Destination != nil || a.mark != nil || b.mode != "circle" || a.departureTicks != 0 || flightCenter(&a.Entity) != fix || a.helm.velocity != (axis3{}) {
		t.Fatal("bad flight telemetry or immediate motion", v, reply.Crew[1])
	}
	// A stale selection must not be interpreted as a fleet-wide order.
	for i, wrong := range []Command{
		{Mode: "vector", Slot: 1, RunID: b.flightID, X: 2},
		{Mode: "vector", Slot: 0, RunID: a.flightID, X: 3},
		{Mode: "vector", Slot: 1, X: 4},
		{Mode: "vector", Slot: 1, RunID: a.flightID, Ref: 1, X: 4},
		{Mode: "vector", Slot: 1, RunID: a.flightID, Target: b.ID, X: 4},
		vectorOrder(a, 1, axis3{z: 1e18}),
		vectorOrder(a, 1, axis3{x: math.NaN()}),
		vectorOrder(a, 1, axis3{y: math.Inf(1)}),
		vectorOrder(a, 1, axis3{z: .004}),
		vectorOrder(a, 1, before.sub(fix)),
	} {
		if z.orderCraft(p, wrong, w.now()) == "" || a.destination != end || a.mode != "vector" || b.mode != "circle" {
			t.Fatal("accepted invalid flight", i)
		}
	}
	peak, first, last := 0., 0., 0.
	for j := 1; j <= 260 && a.mode == "vector"; j++ {
		z.moveCraft(p, p.unit(1), a, uint64(j))
		cur := a.helm.velocity.length()
		if j == 1 {
			first = cur
		}
		if cur > 0 {
			last = cur
		}
		peak = max(cur, peak)
	}
	if !(first > 0 && peak > first*1.6 && last < peak*.7) || a.mode != "hold" || flightCenter(&a.Entity).sub(end).length() > 1e-7 || a.helm.velocity != (axis3{}) || p.position() != before || b.mode != "circle" || z.objects[a.ID] != &a.Entity {
		t.Fatal(a.mode, first, peak, last, flightCenter(&a.Entity), end, p.position())
	}
	if p.airReport(w.now()).Crew[0].Destination != nil {
		t.Fatal("stale point")
	}
	// Cut thrust while moving. The first coasting step must preserve
	// momentum and the old waypoint must no longer appear on the bridge.
	airOrder(t, w, p, cmd, true)
	for j := 0; j < 8; j++ {
		z.moveCraft(p, p.unit(1), a, uint64(j))
	}
	fast := a.helm.velocity
	at := flightCenter(&a.Entity)
	airOrder(t, w, p, Command{Mode: "hold", Slot: 1}, true)
	z.moveCraft(p, p.unit(1), a, 9)
	if a.helm.velocity.dot(fast) <= 0 || a.helm.velocity.length() >= fast.length() || at == flightCenter(&a.Entity) {
		t.Fatal("cut thrust", fast, a.helm.velocity, at)
	}
	airOrder(t, w, p, Command{Mode: "recall", Slot: 1}, true)
	airOrder(t, w, p, cmd, false)
	if a.mode != "recall" || b.mode != "circle" {
		t.Fatal("recall overridden")
	}
}

func TestDeckPointRoutes(t *testing.T) {
	hosts := 0
	for hull := range codex.Hulls {
		if hangarAt(hull, "").Tubes == 0 {
			continue
		}
		hosts++
		w, p := deckWorld(t, hull)
		z := p.grid
		if p.hangarLimits().Tubes == 0 {
			t.Fatal("missing tubes", hull)
		}
		u := addFlight(p, 6713, 6, 1)
		z.launchCraft(p, u)
		d := p.air[1]
		centre := p.position()
		prev := flightCenter(&d.Entity)
		r := approachRadius(&p.ship) + craftRadius(u.Model)
		for j := 0; j < 24; j++ {
			dir := centre.sub(prev).direction()
			if j%3 != 0 {
				az := float64(j) * 2.399963
				dir = axis3{math.Sin(az), math.Cos(az), math.Cos(az * 3)}.direction()
			}
			end := centre.add(dir.mul(r + 7 + float64(j%5)))
			m := z.orderCraft(p, vectorOrder(d, 1, end.sub(prev)), w.now())
			if m != "" {
				t.Fatal(hull, j, m, centre, prev, end)
			}
			for k := 0; k < 960 && d.mode == "vector"; k++ {
				z.moveCraft(p, u, d, uint64(k))
				q := flightCenter(&d.Entity)
				if v := segmentPoint(centre, prev, q).sub(centre).length(); v < r-1e-5 {
					t.Fatal("crossing", hull, j, k, v, r)
				}
				prev = q
			}
			if d.mode != "hold" || prev.sub(end).length() > 1e-7 || d.helm.velocity.length() > 1e-7 {
				t.Fatal("no arrival", hull, j, prev, end, d.helm.velocity)
			}
		}
	}
	if hosts != 17 {
		t.Fatal("launch platform coverage", hosts)
	}
}

func TestDeckPointRelink(t *testing.T) {
	w, p, clock := fleetOwner(t)
	equipSquad(t, w, p, 6713, *clock)
	z := p.grid
	z.command(p, Command{Op: "undock"})
	p.ship.X, p.ship.Y, p.ship.Z = -80, 52, 5
	airOrder(t, w, p, Command{Mode: "launch", Slot: 1}, true)
	a := p.air[1]
	a.X, a.Y, a.Z = 64, 52, 5
	here := flightCenter(&a.Entity)
	stale := vectorOrder(a, 1, axis3{y: 10})
	z.standDown(p)
	u := p.unit(1)
	if u.Moor == nil || u.Moor.Until != w.now()+7200 || p.hangarLimits().Reach >= 144 {
		t.Fatal("bad relink fixture")
	}
	airOrder(t, w, p, Command{Mode: "link", Slot: 1}, true)
	b := p.air[1]
	if flightCenter(&b.Entity) != here || b.flightID == a.flightID || b.departureTicks != 0 || u.Moor != nil {
		t.Fatal("remote squad duplicated, moved or went through a new launch")
	}
	airOrder(t, w, p, stale, false)
	if b.mode != "circle" {
		t.Fatal("stale command after relink")
	}
	airOrder(t, w, p, vectorOrder(b, 1, axis3{z: 16}), true)
	z.standDown(p)
	u.Moor.Orbit++
	airOrder(t, w, p, Command{Mode: "link", Slot: 1}, false)
	u.Moor.Orbit--
	u.Moor.Until = w.now()
	airOrder(t, w, p, Command{Mode: "link", Slot: 1}, false)
	if p.unit(1) != nil {
		t.Fatal("expired flight was retained")
	}
	// Drones still need radio range and cannot accept tactical coordinates.
	w, p = deckWorld(t, 189)
	z = p.grid
	u = addFlight(p, patrolOne(), 1, 1)
	z.launchCraft(p, u)
	d := p.air[1]
	if z.orderCraft(p, Command{Mode: "vector", Slot: 1, RunID: 1, Y: 5}, w.now()) == "" {
		t.Fatal("drone took fighter order")
	}
	d.X = p.ship.X + 144
	z.standDown(p)
	if z.orderCraft(p, Command{Mode: "link", Slot: 1}, w.now()) != "失联机体不在控制范围内" {
		t.Fatal("radio limit bypassed")
	}
}

// Static obstructions are meshes. A valid stop on the far side should be
// reachable even when a direct interpolation would pass through metal.
func TestDeckPointObstacles(t *testing.T) {
	for _, way := range []int{0, gateGrid(0, 16)} {
		w, p := deckWorld(t, 189)
		if way != 0 {
			w.shiftRealm(p, mouth{0, way}, 18)
		}
		z := p.grid
		p.ship.X, p.ship.Y, p.ship.Z = -58, 55, 19
		u := addFlight(p, 6713, 6, 1)
		z.launchCraft(p, u)
		a := p.air[1]
		s := z.solid()
		n := 0
		for k := 0; k < 192 && n < 24; k++ {
			bearing := railAlternative(k%64, k/64)
			extent := max(12., s.model.reach+1)
			start := s.center.sub(bearing.mul(extent))
			end := s.center.add(bearing.mul(extent))
			span := end.sub(start)
			hit := s.cast(start, span, .01)
			if !hit.hit() || s.occupied(start, .3) || s.occupied(end, .3) {
				continue
			}
			a.X, a.Y, a.Z = start.x, start.y, start.z
			if z.orderCraft(p, vectorOrder(a, 1, span.mul(hit.fraction)), w.now()) == "" {
				t.Fatal("ordered into structure", way, k)
			}
			if why := z.orderCraft(p, vectorOrder(a, 1, span), w.now()); why != "" {
				t.Fatal(why)
			}
			prev := start
			for j := 0; j < 900 && a.mode == "vector"; j++ {
				z.moveCraft(p, u, a, uint64(j))
				at := flightCenter(&a.Entity)
				if s.cast(prev, at.sub(prev), craftRadius(u.Model)-1e-5).hit() || s.occupied(at, craftRadius(u.Model)-1e-5) {
					t.Fatal("flight entered structure", way, k, j)
				}
				prev = at
			}
			if prev.sub(end).length() > 1e-6 || a.mode != "hold" {
				t.Fatal("failed detour", way, k, prev, end, a.mode, a.helm.velocity)
			}
			n++
		}
		if n < 16 {
			t.Fatal("few obstructions", way, n)
		}
		// Move the mother ship onto a previously clear waypoint.
		home := p.position()
		goal := home.add(axis3{x: 16})
		if why := z.orderCraft(p, vectorOrder(a, 1, goal.sub(flightCenter(&a.Entity))), w.now()); why != "" {
			t.Fatal(why)
		}
		p.ship.X = goal.x
		z.moveCraft(p, u, a, 1)
		if a.mode != "hold" || p.airReport(w.now()).Crew[0].Destination != nil {
			t.Fatal("blocked goal not cancelled")
		}
	}
}
