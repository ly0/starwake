package sim

import (
	"encoding/json"
	"testing"
)

func TestCapsuleFreightAtCitadel(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "lifter", 1, 0)
	x := openHaven(t, w, p)
	p.deliverHull(192)
	w.Command(p.ID, Command{Op: "board", Item: 192})
	w.Command(p.ID, Command{Op: "undock"})
	orderCitadel(w, p, x)
	untilMoored(t, w, p, x)
	here := p.berth()
	p.Engine.Tanks[192][3] = 41
	p.Cargo = 17
	p.adjust(ice, 3)
	h := &w.hub
	drawing := h.next()
	a := h.Markets.account(p.ID)
	a.Press = &printStore{Ref: 1, Blueprints: []blueprint{{ID: drawing, Port: printHold, Item: 77, ME: 4, TE: 10}}}
	a.Press.sync(p, *now)
	order := leaveAt(p)
	if order.Value != 21 {
		t.Fatal(order.Value)
	}
	p.ship.Offer, p.ship.Units = 125, 1
	w.Command(p.ID, order)
	if p.inCapsule() || p.loaded() != 21 || p.printCargo != 1 || len(p.berthReceipts()) != 0 {
		t.Fatal("reserved goods should block departure")
	}
	p.ship.Offer, p.ship.Units = 0, 0
	p.Sealed = 1
	w.Command(p.ID, order)
	if p.inCapsule() || p.loaded() != 21 || p.printCargo != 1 || len(p.berthReceipts()) != 0 {
		t.Fatal("sealed courier items")
	}
	p.Sealed = 0
	w.Command(p.ID, order)
	if !p.inCapsule() || p.loaded() != 0 || p.printCargo != 0 || len(a.Press.Blueprints) != 0 || p.Engine.Tanks[192][3] != 41 || p.Berths[192] != here+1 || p.Quays[192] != x.ID {
		t.Fatal("incomplete custody", p.notices)
	}
	list := p.berthReceipts()
	if len(list) != 1 || !list[0].local(p) || list[0].Hull != 192 || list[0].Space != 21 {
		t.Fatal("bad receipt", list)
	}
	var wire brief
	if err := json.Unmarshal(w.Details(p.ID, Command{}), &wire); err != nil || len(wire.Receipts) != 1 || wire.Receipts[0] != list[0] {
		t.Fatal("receipt missing", err)
	}
	w = checkpointPress(t, w, now)
	p = w.registry[p.ID]
	*now += 11
	w.Command(p.ID, Command{Op: "undock"})
	w.Command(p.ID, Command{Op: "dock", Mode: "port", Origin: 2, Item: p.grid.info.Orbit})
	for i := 0; i < 5000 && !p.Docked; i++ {
		w.Tick(nil)
	}
	if !p.Docked || p.berth() != 1 || p.loaded() != 0 {
		t.Fatal("cannot visit regular station", p.notices)
	}
	steps(w, p.PortClock.Hold)
	w.Command(p.ID, Command{Op: "board", Item: 0})
	*now += 11
	w.Command(p.ID, Command{Op: "collectBerth", Origin: p.berth() + 1, Item: 0, Mode: "hangar", Ref: list[0].Ticket})
	if p.loaded() != 0 || p.inCapsule() || len(p.berthReceipts()) != 1 {
		t.Fatal("moved cargo to another station")
	}
	w.Command(p.ID, leaveAt(p))
	*now += 11
	w.Command(p.ID, Command{Op: "undock"})
	orderCitadel(w, p, x)
	untilMoored(t, w, p, x)
	frozen := w.Freeze()
	w.Command(p.ID, Command{Op: "board", Item: 192})
	if p.Active != 192 || p.loaded() != 21 || p.Cargo != 17 || p.Items[ice] != 3 || p.printCargo != 1 || p.Engine.Tanks[192][3] != 41 || len(p.berthReceipts()) != 0 {
		t.Fatal("missing cargo", p.Active, p.Cargo, p.loaded(), p.notices)
	}
	_, old := frozen()
	dest := New()
	if err := dest.Restore(old, w.hub.names); err != nil || len(dest.hub.BerthCargo[p.ID]) != 1 {
		t.Fatal("frozen cargo changed after delivery", err)
	}
	w = checkpointPress(t, w, now)
	p = w.registry[p.ID]
	b := w.hub.Markets.prints(p.ID).sheet(drawing)
	if p.loaded() != 21 || b == nil || b.Port != printHold || b.ME != 4 || b.TE != 10 || p.printCargo != 1 {
		t.Fatal("lost physical drawing", p.loaded(), b)
	}
}
func TestCapsuleCollectAtOriginalPort(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "delivery", 1, 0)
	q := slotPilot(t, w, "other", 1, 0)
	p.deliverHull(1)
	p.Cargo = 4
	w.Command(p.ID, leaveAt(p))
	if len(p.berthReceipts()) != 1 {
		t.Fatal("not sealed", p.notices)
	}
	ticket := p.berthReceipts()[0].Ticket
	pick := Command{Op: "collectBerth", Origin: p.berth() + 1, Item: q.Active, Mode: "hangar", Ref: ticket}
	w.Command(q.ID, pick)
	if q.loaded() != 0 || len(q.berthReceipts()) != 0 || len(p.berthReceipts()) != 1 {
		t.Fatal("claimed someone else's cargo")
	}
	*now += 11
	w.Command(p.ID, Command{Op: "board", Item: 1})
	if p.Active != 1 || p.loaded() != 0 || len(p.berthReceipts()) != 1 {
		t.Fatal("unrelated ship got freight")
	}
	pick.Item = 1
	p.Cargo = 2
	w.Command(p.ID, pick)
	if p.loaded() != 2 || len(p.berthReceipts()) != 1 {
		t.Fatal("overwrote current hold")
	}
	p.Cargo = 0
	w.Command(p.ID, pick)
	if p.loaded() != 4 || len(p.berthReceipts()) != 0 {
		t.Fatal("wrong delivery", p.notices)
	}
	p.Cargo = 0
	w.Command(p.ID, pick)
	if p.loaded() != 0 {
		t.Fatal("duplicate delivery")
	}
	checkpointPress(t, w, now)
}
