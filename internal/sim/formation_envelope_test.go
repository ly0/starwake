package sim

import (
	"math"
	"testing"
)

func TestWingEnvelope(t *testing.T) {
	_, p, _ := fleetOwner(t)
	z := p.grid
	n, regular, defender := 0, 0, 0
	var drives [4]int
	effects := map[string]int{}
	for i := range harbors.Articles {
		x := &harbors.Articles[i]
		if x.Group != "drone" {
			continue
		}
		n++
		f := z.workCurve(p, x)
		if f.Optimal <= 0 || f.Limit <= 0 || !f.reachable(x, .001) || f.Total <= 0 {
			t.Fatal(x.ID, x.Role, f)
		}
		if x.Branch == "fighter" {
			drives[x.fleetMode()]++
			if x.Role == "support" {
				if f.Kind == "" || f.Effect <= 0 || f.Interval < 10 {
					t.Fatal(x.ID, f)
				}
				effects[f.Kind]++
			} else if f.Special > 0 {
				defender++
			}
		}
		if x.Stats["tracking"] > 0 {
			if x.Stats["resolution"] <= 0 || x.Stats["orbit"] <= 0 || f.Limit < f.Optimal || f.Falloff <= 0 {
				t.Fatal(x.ID, f)
			}
			regular++
		}
	}
	if n != 239 || regular != 93 || drives != [4]int{0, 58, 20, 16} || len(effects) != 4 || defender != 72 {
		t.Fatal(n, regular, drives, effects, defender)
	}
	t.Log(n, regular, drives, effects, defender)
}
func TestWingMotion(t *testing.T) {
	_, p, _ := fleetOwner(t)
	z := p.grid
	x := product(6661)
	f := z.workCurve(p, x)
	if f.Limit != 250 || f.Optimal != 35 || f.Falloff != 10 || f.Total != 20 {
		t.Fatal(f)
	}
	d := &sortie{}
	e := &Entity{X: f.Optimal, Kind: "raider"}
	at := func(km float64) float64 { e.X = km; return z.efficiency(d, e, x, f) }
	if at(35) != 1 || at(45) != .5 || at(55) != .0625 || at(251) != 0 {
		t.Fatal("falloff")
	}
	d.helm.velocity = axis3{y: .28}
	if a := at(35); a <= 0 || a >= .5 {
		t.Fatal("lateral motion", a)
	}
	d.helm.velocity = axis3{x: .28}
	if at(35) != 1 {
		t.Fatal("parallel crossing")
	}
	sample := product(6759)
	d.boost = 56
	if v, g, u := d.boostStats(sample, 55); v != 3 || math.Abs(g-.2) > 1e-6 || u != .5 {
		t.Fatal(v, g, u)
	}
	if v, g, u := d.boostStats(sample, 56); v*g*u != 1 {
		t.Fatal(v, g, u)
	}
}
func TestWingInterference(t *testing.T) {
	_, p, _ := fleetOwner(t)
	z := p.grid
	p.grid.command(p, Command{Op: "undock"})
	steps(z.world, p.PortClock.Guard)
	interval := p.radioReach()
	z.effectCraft(product(6788), &p.ship, "displace", 10, 0, 1)
	if !z.held(p, "slip", 1) || !z.held(p, "transferOrbit", 1) || z.held(p, "attack", 1) {
		t.Fatal("intercept")
	}
	p.haze.apply(1, 20, 30)
	p.haze.apply(1, 5, 100)
	p.haze.apply(0, 17, 20)
	for range 10 {
		p.haze.elapse()
	}
	if z.held(p, "slip", 1) || p.haze.Pull != 17 || p.radioReach() != interval*.8 {
		t.Fatal(p.haze)
	}
	for range 10 {
		p.haze.elapse()
	}
	if p.haze.Pull != 0 || p.haze.Haze != 20 {
		t.Fatal(p.haze)
	}
	for range 10 {
		p.haze.elapse()
	}
	if p.haze.Fade != 0 || p.radioReach() != interval {
		t.Fatal(p.haze)
	}
}

func equipSquad(t *testing.T, w *World, p *pilot, k int, now int64) {
	t.Helper()
	// This hull is normally delivered by the industrial line.
	p.Owned |= 1 << 7
	p.equip(Command{Op: "board", Item: 7}, now, 0)
	if p.Active != 7 {
		t.Fatal("board", p.notices)
	}
	p.Institute = p.academyCopy(now)
	p.Institute.Bank = 50000000
	for _, req := range [][2]int{{12, 5}, {60, 5}, {84, 5}, {15, 1}, {26, 1}, {19, 1}, {48, 1}} {
		teachDeck(t, w, p, req[0], req[1])
	}
	airframe(t, w, p, k, 2)
}
func TestWingRenewal(t *testing.T) {
	w, p, clock := fleetOwner(t)
	equipSquad(t, w, p, 6713, *clock)
	p.grid.command(p, Command{Op: "undock"})
	s := w.hub.createSite(0, skirmish, 4, *clock)
	w.hub.setSite(s)
	w.shiftRealm(p, mouth{0, s.Way}, 8)
	steps(w, 17)
	z := p.grid
	a := airOrder(t, w, p, Command{Mode: "launch", Slot: 1}, true)
	if a.Load.Tubes != 1 {
		t.Fatal(a)
	}
	dash := Command{Mode: "burst", Slot: 1}
	a = airOrder(t, w, p, dash, true)
	if a.Crew[0].Burst != 300 || a.Crew[0].DriveLeft != 100 || a.Crew[0].Engine != *clock+60 {
		t.Fatal(a.Crew[0])
	}
	airOrder(t, w, p, dash, false)
	e := &z.space.raid.units[0].Entity
	relay := Command{Mode: "relay", Slot: 1, Target: e.ID}
	airOrder(t, w, p, relay, false)
	fixCraft(t, w, p, e)
	airOrder(t, w, p, Command{Mode: "work", Slot: 1, Target: e.ID}, true)
	d := p.air[1]
	d.X, d.Y, d.Z = e.X+12, e.Y, e.Z
	airOrder(t, w, p, relay, false)
	d.X = e.X + 1
	airOrder(t, w, p, Command{Mode: "relay", Slot: 1, Target: "gone"}, false)
	a = airOrder(t, w, p, relay, true)
	if a.Crew[0].Relay != *clock+40 {
		t.Fatal(a)
	}
	airOrder(t, w, p, relay, false)
	airOrder(t, w, p, Command{Mode: "recall"}, true)
	d.X, d.Y, d.Z = p.ship.X, p.ship.Y, p.ship.Z
	waitCraft(t, w, p)
	w = deckReload(t, w)
	p = w.registry[p.ID]
	if p.unit(1) == nil || p.unit(1).Relay == 0 || p.unit(1).Engine == 0 {
		t.Fatal("lost timers")
	}
	*clock += 23
	p.bayClock(*clock)
	airOrder(t, w, p, Command{Mode: "launch", Slot: 1}, true)
	airOrder(t, w, p, dash, false)
	*clock += 38
	p.bayClock(*clock)
	airOrder(t, w, p, dash, true)
}
