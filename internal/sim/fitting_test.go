package sim

import (
	"bytes"
	"testing"
)

func fittingDock(t *testing.T) (*World, *pilot) {
	t.Helper()
	w := New()
	justiceClock(w)
	p := onSurvey(t, w, "new-fit", 0, 0)
	p.grid.dock(p)
	return w, p
}
func stockFit() fittedShip {
	return fittedShip{Primary: 1, Slots: [equipmentSlots]uint8{0: 21, 1: 27, 8: 32, 16: 33}}
}
func purchaseCommand(p *pilot, v fittedShip) Command {
	invoice, _ := p.priceFitting(v)
	return Command{Op: "outfit", Origin: p.grid.berth() + 1, Target: v.encode(), Price: invoice.cost, Ref: p.Equipment.Order,
		Fitting: &fittingBid{Current: p.installedKey(p.Active), Destination: p.installedKey(v.Hull), Battery: p.Rack.Order, Destroy: invoice.destroy}}
}
func fitNow(t *testing.T, w *World, p *pilot, v fittedShip) {
	t.Helper()
	c := purchaseCommand(p, v)
	before := p.Credits
	w.Command(p.ID, c)
	if p.installedKey(p.Active) != v.encode() || p.Credits != before-c.Price || !p.validEquipment() {
		t.Fatal("failed to fit", v, p.notices, p.Credits, before, c.Price, p.Equipment.Order)
	}
}
func noFitting(t *testing.T, w *World, p *pilot, c Command) {
	t.Helper()
	state := w.Save(p.ID)
	w.Command(p.ID, c)
	if after := w.Save(p.ID); !bytes.Equal(state, after) {
		t.Fatalf("partial mutation on rejection %+v", c)
	}
}
func TestEquipmentMountsAndPower(t *testing.T) {
	w, p := fittingDock(t)
	v := stockFit()
	data, why := v.inspect(p.Ranks)
	if why != "" || data.PG != 48 || data.UsedPG != 18 || data.CPU != 150 || data.UsedCPU != 44 || data.Turrets != 2 {
		t.Fatal(data, why)
	}
	c := purchaseCommand(p, v)
	if c.Price != 0 || len(c.Target) != 48 {
		t.Fatal(c)
	}
	bad := c
	bad.Target = bad.Target[:46] + "??"
	noFitting(t, w, p, bad)
	for _, test := range []struct{ slot, id int }{{2, 21}, {2, 22 | offline}, {7, 8}, {11, 4}, {16, 32}, {24, 57}, {24, 47 | offline}, {25, 94}, {1, 31}, {8, 42}, {27, 26}} {
		x := v
		x.Slots[test.slot] = uint8(test.id)
		noFitting(t, w, p, purchaseCommand(p, x))
	}
	overCPU := v
	overCPU.Slots = [equipmentSlots]uint8{0: 23, 1: 21, 2: 27, 8: 40, 9: 40, 10: 40, 16: 39, 17: 39, 18: 39}
	a, s := overCPU.inspect(p.Ranks)
	if a.UsedPG > a.PG || a.UsedCPU <= a.CPU || s == "" {
		t.Fatal("wrong CPU fixture", a, s)
	}
	noFitting(t, w, p, purchaseCommand(p, overCPU))
	overGrid := v
	overGrid.Slots[8] = 19
	overGrid.Slots[9] = 4
	overGrid.Slots[10] = 4
	a, s = overGrid.inspect(p.Ranks)
	if a.UsedPG <= a.PG || a.UsedCPU > a.CPU || s == "" {
		t.Fatal(a, s)
	}
	noFitting(t, w, p, purchaseCommand(p, overGrid))
	overGrid.Slots[10] |= offline
	a, s = overGrid.inspect(p.Ranks)
	if s != "" || a.UsedPG != 39 {
		t.Fatal(a, s)
	}
	for _, key := range []int{14, 15, 16, 18, 19} {
		p.Ranks[key] = 5
	}
	a, s = overGrid.inspect(p.Ranks)
	if s != "" || a.PG != 60 || a.CPU != 187.5 || a.UsedPG != 35.6 || a.UsedCPU != 8.25+12+32+25+11 {
		t.Fatal(a, s)
	}
	p.Ranks = [skillCount]int{}
	fitNow(t, w, p, overGrid)
	if p.MaxShield != 165 || p.stats.Receiver.Signature <= 40 || p.stats.Drive.Cost != 60 {
		t.Fatal(p.stats, p.MaxShield)
	}
	noFitting(t, w, p, c)
	noFitting(t, w, p, Command{Op: "install", Slot: 0, Item: 4})
}

func TestEquipmentStockRigsAndJournal(t *testing.T) {
	w, p := fittingDock(t)
	p.Credits = 120000
	v := stockFit()
	v.Slots[16], v.Slots[17] = 17, 17
	v.Slots[24], v.Slots[25], v.Slots[26] = 47, 48, 49
	bad := v
	bad.Slots[24], bad.Slots[25], bad.Slots[26] = 55, 55, 55
	noFitting(t, w, p, purchaseCommand(p, bad))
	c := purchaseCommand(p, v)
	if c.Price != 7200+2900+2450+3100 {
		t.Fatal(c.Price)
	}
	c.Price--
	noFitting(t, w, p, c)
	fitNow(t, w, p, v)
	if p.Equipment.Copies[17] != 0 || p.Equipment.Paid[0] != 3<<16 || p.stats.Equipment.Calibration != 350 || p.stats.Drive.Inertia < 1.03 || p.stats.Drive.Inertia > 1.05 {
		t.Fatal(p.Equipment, p.stats)
	}
	next := v
	next.Slots[16], next.Slots[17], next.Slots[25] = 0, 0, 0
	cmd := purchaseCommand(p, next)
	if cmd.Price != 0 || cmd.Fitting.Destroy != 2 {
		t.Fatal(cmd)
	}
	cmd.Fitting.Destroy = 0
	noFitting(t, w, p, cmd)
	fitNow(t, w, p, next)
	if p.localParts()[17] != 2 || purchaseCommand(p, v).Price != 2450 {
		t.Fatal("ordinary items not returned or removed rig survived")
	}
	fitNow(t, w, p, v)
	if len(p.Journal) != 2 || p.Journal[0].Delta != -15650 || p.Journal[1].Delta != -2450 {
		t.Fatal(p.Journal)
	}
	// The paired lock guard prevents an old quote from repurchasing an item.
	noFitting(t, w, p, cmd)
	w.Command(p.ID, Command{Op: "design", Mode: "save", Note: "双稳态", Target: v.encode()})
	if len(p.Designs) != 1 {
		t.Fatal(p.notices)
	}
	state := w.Leave(p.ID)
	if err := w.Join(p.ID, "new-fit", 0, state); err != nil {
		t.Fatal(err)
	}
	q := w.registry[p.ID]
	if q.stats.Equipment == nil || q.Designs[0].Code != v.encode() || q.Equipment != p.Equipment || q.stats.Drive != p.stats.Drive || !bytes.Equal(w.Save(q.ID), state) {
		t.Fatal("round trip")
	}
}

func TestEquipmentHoldAndUnownedDraft(t *testing.T) {
	w, p := fittingDock(t)
	v := stockFit()
	v.Slots[16] = 1
	fitNow(t, w, p, v)
	p.Cargo = p.Capacity
	if p.Cargo != 192 {
		t.Fatal(p.Cargo)
	}
	noFitting(t, w, p, purchaseCommand(p, stockFit()))
	x := v
	x.Hull = 2
	x.Slots[1] = 31
	x.Slots[24] = 59
	noFitting(t, w, p, purchaseCommand(p, x))
	w.Command(p.ID, Command{Op: "undock"})
	noFitting(t, w, p, purchaseCommand(p, v))
	w.Command(p.ID, Command{Op: "design", Mode: "save", Note: "深采", Target: x.encode()})
	if len(p.Designs) != 1 || p.Designs[0].Code != x.encode() || p.owns(2) {
		t.Fatal("projection became a purchase")
	}
	p.grid.dock(p)
	p.Owned |= 4
	p.Credits = 90000
	noFitting(t, w, p, purchaseCommand(p, x))
	p.Ranks[6] = 2
	fitNow(t, w, p, x)
	if p.Class != 2 || p.stats.Mine != 30 || p.stats.Equipment.Miners != 1 {
		t.Fatal(p.stats)
	}
}
