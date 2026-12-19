package sim

import "testing"

func TestRemoteCloneBerth(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "aster", 0, 0)
	teachDeck(t, w, p, 65, 1)
	teachDeck(t, w, p, 66, 1)
	doDeck(t, w, p, 0, workRequest{Action: "clone"})
	start := p.grid
	w.shiftRealm(p, mouth{1, 0}, 0)
	p.grid.dock(p)
	c := workRequest{Action: "swap", Node: 1}
	denyDeck(t, w, p, 0, c)
	c.Mode = "purchase"
	c.Slot = 1
	old := p.Credits
	p.Cargo = 1
	denyDeck(t, w, p, 0, c)
	p.Cargo = 0
	q := doDeck(t, w, p, 0, c)
	if p.grid != start || !p.Docked || p.Active != 1 || p.Berths[0] != 2 || p.Credits != old-codex.Hulls[1].Price || p.Institute.Cooldown != *now+23*3600 || q.Port != 0 || p.Institute.Clones[0].Port != 1 {
		t.Fatal("invalid remote", p.Active, p.Berths, p.grid.info.ID, p.Credits, p.Institute.Cooldown, q.Port)
	}
	w = deckReload(t, w)
	p = w.registry["aster"]
	denyDeck(t, w, p, 0, c)
	*now += 23 * 3600
	c.Mode = ""
	doDeck(t, w, p, 0, c)
	if p.sector != 1 || p.Berths[1] != 1 || p.Active != 0 || !p.Docked {
		t.Fatal("return", p.sector, p.Berths)
	}
	deckReload(t, w)
}
