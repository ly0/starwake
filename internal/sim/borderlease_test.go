package sim

import (
	"testing"
)

func TestOutpostCycles(t *testing.T) {
	for _, id := range []int{5034, 5035} {
		begin := int64(1050000)
		x := &stead{ID: 13, Item: id, Finish: begin, Den: outpost{Host: 12, Tick: begin + growthPeriod}}
		for _, delta := range []int64{0, 1, 3599} {
			if x.evolve(begin+delta) != x {
				t.Fatal("early")
			}
		}
		fast := x.evolve(begin + 192*3600)
		if fast.Den.Disorder != 40 || fast.Den.Growth != 40 || workforceLoss(fast.Den.Disorder) != 10 || yieldBonus(fast.Den.Growth) != 10 {
			t.Fatal("week", fast.Den)
		}
		if fast.Locker[archiveKey] < 192*65 || fast.Locker[archiveKey] > 192*110 {
			t.Fatal("base", fast.Locker)
		}
		slow := x
		for j := int64(171); j <= 192*hourDen; j += 171 {
			slow = slow.evolve(begin + j)
		}
		slow = slow.evolve(begin + 192*hourDen)
		if slow.Den != fast.Den || slow.Locker[archiveKey] != fast.Locker[archiveKey] || len(x.Locker) != 0 || slow.evolve(begin+192*hourDen) != slow {
			t.Fatal("checkpoint drift")
		}
		full := x.evolve(begin + 3600*24*365*500)
		if full.Locker[archiveKey] != 30000 || full.Den.Growth != 100 || full.Den.Disorder != 100 {
			t.Fatal("capacity", full.Den, full.Locker)
		}
		full.Locker = nil
		if full.evolve(begin + 3600*24*365*500 + 3599).Locker[archiveKey] != 0 {
			t.Fatal("backlog")
		}
		next := full.evolve(begin + 3600*24*365*500 + 3600)
		if n := next.Locker[archiveKey]; n < 78 || n > 120 {
			t.Fatal("bonus", n)
		}
	}
	for i, n := range []int{0, 20, 40, 70, 100} {
		if outpostLevel(n) != i || n > 0 && outpostLevel(n-1) != i-1 || yieldBonus(n) != 5*i || workforceLoss(n) != []int{0, 0, 10, 20, 40}[i] {
			t.Fatal(n)
		}
	}
}
func denWorld() (int, []int) {
	for _, id := range moveBand(9) {
		var planets []int
		for no := 1; no <= numWorlds(id); no++ {
			if climate(id, no) == 1 && planetFlux(id, no).People > 0 {
				planets = append(planets, no)
			}
		}
		if len(planets) > 1 {
			return id, planets
		}
	}
	return 0, nil
}
func anchorHook(t *testing.T, w *World, p *pilot, planet int) *stead {
	t.Helper()
	acquire(t, w, p, 6833, 1)
	return authorizeYard(t, w, p, 6833, workRequest{Action: "yardDeploy", Mode: "public", Planet: planet})
}

func preparePier(t *testing.T, w *World, p *pilot, tm *int64, slot int) (*stead, *stead) {
	t.Helper()
	id, list := denWorld()
	if len(list) < 2 || id != p.sector {
		t.Fatal("temperate workforce", id, len(list))
	}
	g := w.hub.Network.member(p.ID)
	if g == nil {
		g = found(t, w, p, "MOSS")
		*tm += anchorWeek
	}
	w.hub.Network.Frontier[id] = &territory{Sector: id, Owner: g.ID, Name: g.Name}
	p.Credits = maxBalance / 2
	p.Institute = p.academyCopy(*tm)
	p.Institute.Bank = 10_000_000
	teachDeck(t, w, p, 3, 3)
	teachDeck(t, w, p, 47, 3)
	teachDeck(t, w, p, liaisonSkill, 3)
	teachDeck(t, w, p, outpostSkill, 1)
	hook := anchorHook(t, w, p, list[0])
	second := anchorHook(t, w, p, list[1])
	acquire(t, w, p, slot, 2)
	doDeck(t, w, p, slot, workRequest{Action: "load", Count: 2})
	p.grid.command(p, Command{Op: "undock"})
	r := workRequest{Action: "yardDeploy", Mode: "public"}
	denyDeck(t, w, p, slot, r)
	visitHook(t, w, p, hook, 1)
	denyDeck(t, w, p, slot, r)
	*tm = hook.Finish
	visitHook(t, w, p, hook, 9.01)
	denyDeck(t, w, p, slot, r)
	p.ship.X = hook.Pad[0] + 9
	den := authorizeYard(t, w, p, slot, r)
	if den.Policy != "private" || den.Den.Host != hook.ID || den.MaxAge != 0 || den.alignmentGap(hook) != 10 {
		t.Fatal("attachment", den)
	}
	p.ship.X = hook.Pad[0] - 9
	denyDeck(t, w, p, slot, r)
	visitHook(t, w, p, second, 4)
	denyDeck(t, w, p, slot, r)
	visitHook(t, w, p, hook, 8)
	*tm = den.Finish
	steps(w, 5)
	return hook, den
}
func visitHook(t *testing.T, w *World, p *pilot, x *stead, dx float64) {
	t.Helper()
	if p.grid.info.Orbit != x.Way || p.sector != x.Realm {
		w.shiftRealm(p, mouth{x.Realm, x.Way}, 2)
	}
	p.ship.X, p.ship.Y, p.ship.Z = x.Pad[0]+dx, x.Pad[1], x.Pad[2]
	p.rest()
}
func TestOutpostLease(t *testing.T) {
	id, _ := denWorld()
	for _, slot := range []int{5034, 5035} {
		w := New()
		tm := justiceClock(w)
		owner := slotPilot(t, w, "keeper", id, 0)
		hook, x := preparePier(t, w, owner, tm, slot)
		visitor := launchSurvey(t, w, "inspector", id)
		visitHook(t, w, visitor, hook, 8)
		z := owner.grid
		take := workRequest{Action: "yardTake", Count: 1, Ticket: x.ID}
		denyDeck(t, w, owner, archiveKey, take)
		*tm += 8 * 86400
		g := w.hub.yard(x.ID, *tm)
		if g.Den.Growth != 40 || g.Den.Disorder != 40 {
			t.Fatalf("%+v", g.Den)
		}
		energy := w.hub.energyAccount(&stead{Realm: id, Corporation: hook.Corporation}, *tm)
		full := planetFlux(id, hook.Planet).People
		if left, loss := w.hub.headcount(hook, *tm); loss != 10 || left != full*9/10 || energy.Labor <= 0 {
			t.Fatal("missing lost workers", left, loss, full, energy)
		}
		denyDeck(t, w, visitor, archiveKey, take)
		denyDeck(t, w, owner, 0, workRequest{Action: "yardGuest", Aim: visitor.ID, Ticket: x.ID, Mode: "allow"})
		doDeck(t, w, owner, archiveKey, take)
		if owner.Load[archiveKey] != 1 || w.hub.Yards[x.ID].Locker[archiveKey] != g.Locker[archiveKey]-1 {
			t.Fatal("transfer")
		}
		denyDeck(t, w, owner, archiveKey, workRequest{Action: "yardKeep", Ticket: x.ID, Count: 1})
		if z.posts[x.ID] == nil {
			t.Fatal("no den actor")
		}
		hit := func(n int) { z.damagePost(visitor, &z.posts[x.ID].Entity, n, &visitor.ship, "arc") }
		hit(1000)
		if w.hub.Yards[x.ID].Wounds[0] != 1000-10*product(slot).n("absorb") {
			t.Fatal("resistance")
		}
		hit(2400000)
		frozen := w.hub.Yards[x.ID]
		if frozen.Reinforced < *tm+21*3600 || frozen.Reinforced > *tm+27*3600 || frozen.Wounds[1] > 0 {
			t.Fatal("window", frozen.Reinforced-*tm)
		}
		hit(3000000)
		*tm = frozen.Reinforced - 1
		denyDeck(t, w, owner, archiveKey, take)
		paused := w.hub.Yards[x.ID]
		if paused.Den.Growth != 40 || paused.Den.Disorder != 40 || paused.Locker[archiveKey] <= frozen.Locker[archiveKey] {
			t.Fatal("suspension", paused.Den)
		}
		*tm = frozen.Reinforced + 12*3600
		denyDeck(t, w, owner, archiveKey, take)
		*tm += 60
		doDeck(t, w, owner, archiveKey, take)
		if w.hub.Yards[x.ID].Reinforced != 0 {
			t.Fatal("shield")
		}
		w2 := deckReload(t, w)
		if a := w2.hub.Yards[x.ID]; a.Den != w.hub.Yards[x.ID].Den || a.Locker[archiveKey] != w.hub.Yards[x.ID].Locker[archiveKey] {
			t.Fatal("lease checkpoint")
		}
		w.hub.dismissPost(hook)
		before := w.hub.Yards[x.ID]
		if !before.Den.Detached || w.hub.yard(x.ID, *tm+5*86400).Locker[archiveKey] != before.Locker[archiveKey] {
			t.Fatal("detachment")
		}
		deckReload(t, w)
	}
}
