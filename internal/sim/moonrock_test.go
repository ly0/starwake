package sim

import "testing"

func releaseMoon(t *testing.T, w *World, p *pilot, now *int64, x *stead) {
	t.Helper()
	ask := yardCall(x, "yardMine")
	ask.Days = 6
	doDeck(t, w, p, 0, ask)
	*now = w.hub.Yards[x.ID].Cultivation
	doDeck(t, w, p, 0, yardCall(x, "yardCut"))
	p.grid.command(p, Command{Op: "undock"})
	w.shiftRealm(p, mouth{x.Realm, x.Way}, 16)
	steps(w, 10)
	if len(p.grid.rocks) < 2 || p.grid.strata.ID != x.ID {
		t.Fatal("no beds", p.grid.info, p.grid.strata)
	}
}
func TestLunarHarvest(t *testing.T) {
	w, p, now := fleetOwner(t)
	x := manualSite(t, w, p, now, 2000)
	guest := slotPilot(t, w, "guest", 240, 0)
	releaseMoon(t, w, p, now, x)
	guest.grid.command(guest, Command{Op: "undock"})
	w.shiftRealm(guest, mouth{x.Realm, x.Way}, 18)
	z := p.grid
	e := &z.rocks[0].Entity
	start, k := e.HP, moonLot(e)
	stale := *e
	if z.extract(e, 99) != 0 || z.mineMoon(p, &stale, 800, 5, false) != 0 || z.mineMoon(p, e, 0, 1, false) != 0 {
		t.Fatal("wrong settlement")
	}
	for _, m := range []*pilot{p, guest} {
		nearDeposit(m, e)
		cmd := miningBid(m, e, 3)
		w.Command(m.ID, cmd)
		if m.Mining.Lunar != k || m.Mining.Goal != 3 {
			t.Fatal("order", m.Mining, m.notices)
		}
	}
	for i := 0; i < 150 && (p.Load[k] < 3 || guest.Load[k] < 3); i++ {
		steps(w, 1)
	}
	for _, m := range []*pilot{p, guest} {
		if m.Load[k] != 3 || m.Freight != 30 || m.Cargo != 0 || m.History.Mined != 3 || z.moonCargo(m).Ore[0][1] != 3 {
			t.Fatal("harvest", m.Load, m.Mining, m.Freight, m.notices)
		}
	}
	y := w.hub.Yards[x.ID]
	d := y.Lunar
	if len(d.Logs) != 2 || d.Logs[0].Who == d.Logs[1].Who || d.Logs[0].Units != 3 || d.Logs[1].Units != 3 || d.Belt.Beds[0].Left != start-6 || e.HP != start-6 {
		t.Fatal(d, e)
	}
	c := y.clone()
	c.Lunar.Logs[0].Units = 0
	c.Lunar.Belt.Beds[0].Left = -1
	if c.soundMoon(w.hub.names) || d.Belt.Beds[0].Left != e.HP || d.Logs[0].Units != 3 {
		t.Fatal("shared write")
	}
	if v := deckReload(t, w).hub.Yards[x.ID].Lunar; v.Belt.Beds[0].Left != e.HP || len(v.Logs) != 2 {
		t.Fatal("persistence", v)
	}
	if z.mineMoon(guest, e, 0, start, true) != start-6 || z.mineMoon(p, e, 10, 1, false) != 0 {
		t.Fatal("depletion")
	}
	steps(w, 100)
	if e.HP != 0 || z.objects[e.ID] != nil || w.hub.Yards[x.ID].Lunar.Logs[0].Units != 3 {
		t.Fatal("respawn or waste")
	}
	end := &z.rocks[1].Entity
	*now = d.Belt.Close
	if z.mineMoon(p, end, 20, 2, false) != 0 {
		t.Fatal("post-expiry")
	}
	steps(w, 6)
	if len(z.rocks) != 0 || z.strata.ID != 0 || z.objects[end.ID] != nil {
		t.Fatal("leaked ore")
	}
	*now = (d.Logs[0].Day + 90) * refineryDay
	if len(w.hub.yard(x.ID, *now).Lunar.Logs) != 0 {
		t.Fatal("retention")
	}
}
func TestLunarDrones(t *testing.T) {
	w, p, now := fleetOwner(t)
	x := manualSite(t, w, p, now, 5000)
	p.Ranks[6] = 3
	p.setStats()
	teachDeck(t, w, p, 30, 1)
	k := matchArticle("harvest", func(a article) bool { return a.Role == "mine" && a.Volume == 5000 && a.Tier == 1 && !a.Field })
	airframe(t, w, p, k, 1)
	releaseMoon(t, w, p, now, x)
	e := &p.grid.rocks[0].Entity
	nearDeposit(p, e)
	start, ore := e.HP, moonLot(e)
	airOrder(t, w, p, Command{Mode: "launch"}, true)
	fixCraft(t, w, p, e)
	airOrder(t, w, p, Command{Mode: "work", Target: e.ID}, true)
	for i := 0; i < 1800 && p.Load[ore] == 0; i++ {
		steps(w, 1)
	}
	if p.Load[ore] == 0 || p.Freight != 10*p.Load[ore] || e.HP > start-p.Load[ore] || p.Cargo != 0 {
		t.Fatal("cargo", p.Load, e, p.notices)
	}
	airOrder(t, w, p, Command{Mode: "recall"}, true)
	waitCraft(t, w, p)
	deckReload(t, w)
}
