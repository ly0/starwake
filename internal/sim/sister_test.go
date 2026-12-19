package sim

import "testing"

// Two independent ships of the same model. Neither an offer nor a licence
// may be silently substituted for the ship in station custody.
func twinFrame(t *testing.T, w *World, p *pilot) int64 {
	t.Helper()
	h := 6
	p.deliverHull(h)
	p.equip(Command{Op: "board", Item: h}, w.now(), 0)
	old := p.reserveHull(p.berth(), h)
	fresh := civilianFitting(h, 0)
	fresh.Slots[0] = 23
	fresh.Slots[9] = 40
	fresh.Slots[17] = 35
	fresh.Slots[24] = 59
	p.installDeed(fresh)
	p.Berths[h] = 0
	p.Rack.Stock[2] += 8
	other := p.reserveHull(p.berth(), h)
	p.Lockers = append(p.Lockers, other)
	p.restoreHull(old)
	p.setStats()
	p.restore()
	p.dirty()
	if !p.validEquipment() || !p.validLockers() || !p.career.valid() || !p.Rack.valid(p) {
		t.Fatal("test assembly")
	}
	return other.Serial
}

func TestWardSisterShips(t *testing.T) {
	w := New()
	justiceClock(w)
	p := slotPilot(t, w, "twin", 0, 0)
	ticket := twinFrame(t, w, p)
	old, newer := p.Equipment.Ships[6], p.Lockers[0].Fit
	if old == newer {
		t.Fatal("identical test ships")
	}
	take := func() workRequest {
		return workRequest{Page: "clinic", Action: "reclaimStarter", Ticket: p.Lockers[0].Serial, Link: int(p.Equipment.Order)}
	}
	before := take()
	if before.Ticket != ticket {
		t.Fatal(ticket)
	}
	p.Cargo = 1
	denyDeck(t, w, p, 0, before)
	p.Cargo = 0
	doDeck(t, w, p, 0, before)
	denyDeck(t, w, p, 0, before)
	w = deckReload(t, w)
	p = w.registry["twin"]
	if p.Active != 6 || p.Equipment.Ships[6] != newer || p.Lockers[0].Fit != old || p.Lockers[0].Hull != 6 || p.Rack.Loaded[6] != 8 || p.Rack.Stock[2] != 0 || p.Equipment.Paid[6] != 1<<0|1<<9|1<<17 {
		t.Fatal("new hull, fit or inventory")
	}
	p.equip(Command{Op: "board", Item: 0}, w.now(), 0)
	w.shiftRealm(p, mouth{1, 0}, 0)
	p.grid.dock(p)
	denyDeck(t, w, p, 0, take())
	w.shiftRealm(p, mouth{0, 0}, 0)
	p.grid.dock(p)
	doDeck(t, w, p, 0, take())
	if p.Active != 0 || p.Equipment.Ships[6] != old || p.Lockers[0].Fit != newer || p.Rack.Stock[2] != 8 || p.Berths[6] != 1 {
		t.Fatal("parked ship did not return")
	}
	p.removeHull(6)
	doDeck(t, w, p, 0, take())
	if p.Active != 0 || len(p.Lockers) != 0 || !p.owns(6) || p.Equipment.Ships[6] != newer || p.Berths[6] != 1 || p.Rack.Loaded[6] != 8 {
		t.Fatal("retrieval to empty berth")
	}
	w = deckReload(t, w)
	p = w.registry["twin"]
	p.equip(Command{Op: "board", Item: 6}, w.now(), 0)
	if p.Active != 6 || !p.Rack.valid(p) {
		t.Fatal("cannot board")
	}
}
func TestWardFalseRecords(t *testing.T) {
	w := New()
	justiceClock(w)
	p := slotPilot(t, w, "twins", 0, 0)
	twinFrame(t, w, p)
	base := p.Lockers[0]
	for _, bad := range []int{-1, 0, 1, hullCount, 1 << 45} {
		p.Lockers[0].Hull = bad
		if p.validLockers() {
			t.Fatal("wrong type accepted", bad)
		}
	}
	p.Lockers[0] = base
	p.Lockers = append(p.Lockers, base)
	if p.validLockers() {
		t.Fatal("repeated custody")
	}
}
