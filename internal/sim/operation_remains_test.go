package sim

import "testing"

// Damage credit, not the last hit, assigns a wreck. The recovery panel,
// stack transaction and frozen scene deliberately cross a save boundary.
func TestOperationSalvageRights(t *testing.T) {
	w := New()
	now := justiceClock(w)
	a, b := onSurvey(t, w, "firstgun", 1, 0), onSurvey(t, w, "lastgun", 1, 0)
	g := operationStart(t, w, a, opPatrol)
	if operationStart(t, w, b, opPatrol) != g {
		t.Fatal("separate operation")
	}
	z := a.grid
	mark := Command{Mode: "mark", Ref: g.record.ID, X: 120, Y: 120, Z: 120}
	rejectOrder(t, w, a, mark)
	e := &g.raid.units[0].Entity
	n := e.HP + e.Shield - 1
	z.hitInvader(a, e, n)
	w.Tick(nil)
	before := w.hub.Battles[g.record.key()]
	if before.Forces[0].Damage[a.ID] != n || len(w.hub.Wrecks) != 0 {
		t.Fatal("premature cargo")
	}
	w = deckReload(t, w)
	a, b = w.registry[a.ID], w.registry[b.ID]
	z = a.grid
	z.openOperation()
	g = z.battle
	victim := &g.raid.units[0].Entity
	z.hitInvader(b, victim, 100)
	z.hitInvader(b, victim, 100)
	w.Tick(nil)
	if len(before.Forces[0].Damage) != 1 || len(w.hub.Wrecks) != 1 || len(z.space.finds) != 1 {
		t.Fatal("credit alias or extra wreck")
	}
	v := z.space.finds[0]
	id := v.recovered.Site
	wa := w.hub.Wrecks[id]
	if wa.Mission != g.record.ID || wa.Plan != opPatrol || v.Principal != a.ID || wa.Hull != victim.Class || wa.Call != victim.Name || wa.Lot.Expiry != *now+7200 || distance(victim, &v.Entity) > .01 || len(w.hub.Losses) != 0 {
		t.Fatal("wrong origin", wa)
	}
	take := Command{Mode: "takeWreck", Target: v.ID, Ref: id, Note: "stack", Trade: 1, Slot: titanium, Price: 1}
	nearLoss(b, v, 2.501)
	far := sounding(t, w, b, take, false)
	if far.Recovery == nil || len(far.Recovery.Entries) != 1 {
		t.Fatal("missing recovery panel")
	}
	r := far.Recovery.Entries[0]
	if r.Player || r.Operation != opPatrol || r.Access != "other" || r.Risk != suspect || r.Items != nil || r.Revision != 0 || !r.Full {
		t.Fatal("leaked cargo", r)
	}
	nearLoss(b, v, 2.499)
	blocked := sounding(t, w, b, take, false)
	r = blocked.Recovery.Entries[0]
	if r.Player || !r.Inside || r.Items == nil || r.Revision != 1 || b.Law.Suspect != 0 {
		t.Fatal("failed transfer changed rights", r)
	}
	take.Party = []string{a.ID, b.ID}
	beforeOre := b.available(titanium)
	original := wa.Stacks[titanium]
	sounding(t, w, b, take, true)
	sounding(t, w, b, take, false)
	if b.available(titanium) != beforeOre+1 || w.hub.Wrecks[id].Stacks[titanium] != original-1 || wa.Stacks[titanium] != original || b.Law.Suspect != 0 {
		t.Fatal("receipt replay")
	}
	for i := 0; i < 80 && g.record.Finish == 0; i++ {
		opFire(z, a, g)
		w.Tick(nil)
	}
	mark.Ref++
	rejectOrder(t, w, a, mark)
	mark.Ref--
	replay := runOrder(t, w, a, mark)
	if replay.Salvage[g.record.ID] != z.info.Orbit || len(a.Markers) != 1 || a.Markers[0].X != a.ship.X || a.Markers[0].Y != a.ship.Y || a.Markers[0].Z != a.ship.Z {
		t.Fatal("saved an invalid measurement")
	}
	rejectOrder(t, w, a, mark)
	if other := runOrder(t, w, b, Command{Mode: "list"}); len(other.Salvage) != 0 || len(b.Markers) != 0 {
		t.Fatal("shared unrequested marks")
	}
	*now += 62
	w.Tick(nil)
	if z.battle != nil || z.find(v.ID) == nil || len(w.hub.Wrecks) != 3 {
		t.Fatal("remains vanished when the battle ended")
	}
	w = deckReload(t, w)
	a = w.registry[a.ID]
	if len(w.hub.Wrecks) != 3 || a.grid.find(v.ID) == nil || w.hub.Wrecks[id].Stacks[titanium] != original-1 {
		t.Fatal("restore resurrected cargo")
	}
	rejectOrder(t, w, a, mark)
	if sheet := runOrder(t, w, a, Command{Mode: "list"}); sheet.Salvage[g.record.ID] != z.info.Orbit || len(a.Markers) != 1 {
		t.Fatal("lost journal after restart")
	}
	a.bookmark(Command{Mode: "remove", Note: a.Markers[0].Name})
	if sheet := runOrder(t, w, a, Command{Mode: "list"}); len(sheet.Salvage) > 0 {
		t.Fatal("stale pin after delete")
	}
	*now += 7200
	w.sweepWrecks()
	if len(w.hub.Wrecks) != 0 || a.grid.find(v.ID) != nil {
		t.Fatal("expired remains")
	}
}
func TestOperationAlarmNoFarming(t *testing.T) {
	w, p, _ := shipwright(t, 1)
	g := operationStart(t, w, p, opCode)
	g.spawn(p.grid, "light")
	alarm := g.raid.units[len(g.raid.units)-1]
	p.grid.hitInvader(p, &alarm.Entity, 10000)
	w.Tick(nil)
	if len(w.hub.Wrecks) != 0 {
		t.Fatal("alarm drone dropped a second shipment")
	}
}
