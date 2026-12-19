package sim

import (
	"math"
	"strings"
	"testing"
)

func TestRackStockCustody(t *testing.T) {
	w := New()
	justiceClock(w)
	p := slotPilot(t, w, "rack", 0, 0)
	buy := func(i int) workRequest { return workRequest{Page: "survey", Action: "rackMount", Mode: "buy", Slot: i} }
	for _, n := range []int{math.MinInt, -1, 0, 1, 3, 7, 9, 16, math.MaxInt} {
		denyDeck(t, w, p, 7067, buy(n))
	}
	denyDeck(t, w, p, 7072, buy(2))
	denyDeck(t, w, p, 7065, buy(2))
	denyDeck(t, w, p, 7091, buy(9))
	denyDeck(t, w, p, 7085, buy(9))
	acquire(t, w, p, 7067, 1)
	acquire(t, w, p, 7069, 1)
	doDeck(t, w, p, 7069, workRequest{Action: "load", Count: 1})
	acquire(t, w, p, 7065, 5)
	req := workRequest{Page: "survey", Action: "supplyScan"}
	ticket, view := deckPreview(t, w, p, 0, req)
	q := view.Quote
	if q.Charge != 675+375 || q.Mounts.UsedCPU != 99 || q.Mounts.UsedPG != 21 || !q.Mounts.Fitted || q.Cargo[7065] != 8 || q.Changes[7065] != -5 || q.Cargo[7069] != -1 || q.Changes[7067] != -1 {
		t.Fatal(q)
	}
	old := p.Credits
	m := doDeck(t, w, p, 0, req)
	if p.Credits != old-q.Charge || len(m.Stock) != 0 || len(m.Cargo) != 1 || m.Cargo[7065] != 8 || p.Load.space() != 1 || p.Freight != 1 || !p.validEquipment() {
		t.Fatal("custody")
	}
	badDeck(t, w, p, ticket)
	if _, why := p.priceFitting(func() fittedShip { v := stockFit(); v.Slots[2] = 21; return v }()); why == "" {
		t.Fatal("regular fit overlaps an instrument")
	}
	toggle := workRequest{Action: "rackOff", Slot: 2}
	doDeck(t, w, p, 7067, toggle)
	if p.stats.Equipment.UsedCPU != 84 || p.instrument("scanner") {
		t.Fatal("dark")
	}
	ticket, _ = deckPreview(t, w, p, 7094, buy(2))
	v := stockFit()
	v.Slots[8] = 0
	fitNow(t, w, p, v)
	badDeck(t, w, p, ticket)
	doDeck(t, w, p, 7094, buy(2))
	if !p.instrument("scanner") || p.stats.Equipment.UsedCPU != 84 {
		t.Fatal("replacement")
	}
	dark := buy(2)
	dark.Action = "rackDark"
	doDeck(t, w, p, 7092, dark)
	denyDeck(t, w, p, 7092, workRequest{Action: "rackOn", Slot: 2})
	w = deckReload(t, w)
	p = w.registry["rack"]
	if p.Equipment.Instruments[0][2] != -7092 {
		t.Fatal("loss")
	}
	doDeck(t, w, p, 7092, workRequest{Action: "rackLeave", Slot: 2})
	for _, n := range []int{math.MinInt, -1, 1, math.MaxInt, 7065, 7068, -7073, 7092, 7072} {
		p.Equipment.Instruments[0][2] = n
		if p.validEquipment() {
			t.Fatalf("accepted invalid equipment %d", n)
		}
	}
	p.Equipment.Instruments[0][2] = 0
	for _, id := range []int{7067, 7092, 7094} {
		if w.hub.Markets.Investors[p.ID].kits(0)[id] != 1 {
			t.Fatal("lost", id)
		}
	}
	deckReload(t, w)
}
func TestRackProbeEnvelope(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "noise", 0, 0)
	p.deliverHull(6)
	fitNow(t, w, p, fittedShip{Hull: 6})
	doDeck(t, w, p, 7096, workRequest{Action: "rackMount", Slot: 0, Mode: "buy"})
	for id, n := range map[int]int{7107: 3, 7065: 3, 7066: 3} {
		acquire(t, w, p, id, n)
		doDeck(t, w, p, id, workRequest{Action: "load", Count: n})
	}
	p.grid.command(p, Command{Op: "undock"})
	pulse := Command{Mode: "pulse", Work: &workRequest{Mode: "focus"}}
	sounding(t, w, p, pulse, false)
	if p.instrument("tracker") {
		t.Fatal("cannot combine unlike probes")
	}
	p.rewardCargo(7107, 5)
	p.rewardCargo(7065, 5)
	pulse.Work.Node = 7107
	x := sounding(t, w, p, pulse, true)
	if x.Probe != 7107 || x.Radius != 500 || x.Array != 8 || x.Impulse < 33 || !p.instrument("tracker") {
		t.Fatal(x.Probe, x.Radius, x.Array, x.Impulse)
	}
	*now += 30
	steps(w, 1)
	pulse.Work.Node = 7065
	x = sounding(t, w, p, pulse, true)
	if x.Probe != 7065 || x.Radius != 250 || x.Impulse < 55 {
		t.Fatal(x.Probe, x.Radius, x.Impulse)
	}
	*now += 30
	pulse.Work.Node = 7066
	sounding(t, w, p, pulse, false)
	deckReload(t, w)
}
func TestRackHullAndProfile(t *testing.T) {
	w := New()
	justiceClock(w)
	p := slotPilot(t, w, "lens", 0, 0)
	p.deliverHull(3)
	fitNow(t, w, p, fittedShip{Hull: 3})
	doDeck(t, w, p, 7091, workRequest{Action: "rackMount", Slot: 8, Mode: "buy"})
	s := surveySite{Way: farWay(0, dataVault, 55, 0)}
	if d, f, b, n := s.analyzer(p); d != 10 || f != 45 || b != 80 || n != 3 {
		t.Fatal("specialist", d, f, b, n)
	}
	if p.stats.Equipment.UsedCPU != 0 {
		t.Fatal("cpu")
	}
	fitNow(t, w, p, fittedShip{})
	if !strings.Contains(p.hullReady(3), "勘探") || p.instrument("data") {
		t.Fatal("hull loss")
	}
	p.removeHull(3)
	if p.Equipment.Instruments[3] != (meterRack{}) {
		t.Fatal("ghost modules")
	}
	deckReload(t, w)
}
func TestRackSeparateCycles(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "pressure", 0, 0)
	p.Ranks[6] = 4
	p.setStats()
	teachDeck(t, w, p, 97, 2)
	fitNow(t, w, p, fittedShip{})
	bay := workRequest{Action: "rackMount", Mode: "buy"}
	denyDeck(t, w, p, 7101, bay)
	doDeck(t, w, p, 7070, bay)
	bay.Slot = 1
	doDeck(t, w, p, 7097, bay)
	bay.Slot = 2
	denyDeck(t, w, p, 7100, bay)
	p.grid.command(p, Command{Op: "undock"})
	s := w.hub.createSite(0, nebula, 1, *now)
	w.hub.setSite(s)
	w.shiftRealm(p, mouth{0, s.Way}, 1.2)
	steps(w, 6)
	lockSurvey(t, w, p)
	gas := Command{Mode: "gas", Ref: s.ID}
	x := sounding(t, w, p, gas, true)
	if len(x.Room.Collectors) != 2 || x.Room.Drift != 30 || x.Room.Collectors[1].Seconds != 40 {
		t.Fatal(x.Room.Collectors)
	}
	steps(w, 150)
	if p.Load[7073] != 10 {
		t.Fatal(p.Load)
	}
	steps(w, 50)
	if p.Load[7073] != 30 || s.Ore-w.hub.stage(0, s.Way).Ore != 70 {
		t.Fatal(p.Load, s.Ore, w.hub.stage(0, s.Way).Ore)
	}
	sounding(t, w, p, gas, true)
	steps(w, 205)
	if p.Load[7073] != 30 {
		t.Fatal("continued after stop")
	}
	deckReload(t, w)
}
