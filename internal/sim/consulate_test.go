package sim

import (
	"math"
	"testing"
)

func barterRequest(i int) workRequest {
	return workRequest{Page: "consulate", Action: "barter", Slot: i, Count: 1}
}

func TestConsulateKiosk(t *testing.T) {
	w := New()
	justiceClock(w)
	p := slotPilot(t, w, "collector", consulateRealm, 0)
	p.Credits = 300000000
	old := p.Credits
	v := product(sealFirst)
	req := barterRequest(0)
	for i := sealFirst; i < copyFirst+4; i++ {
		denyDeck(t, w, p, i, workRequest{Action: "dealer", Count: 1, Price: product(i).Price})
	}
	denyDeck(t, w, p, v.ID, req)
	p.grid.command(p, Command{Op: "undock"})
	if !p.rewardCargo(archiveKey, 721) || !p.rewardCargo(annals, 25) {
		t.Fatal("cargo")
	}
	for i := range exchanges {
		way := kioskWay(i)
		if !farValid(consulateRealm, way) || farValid(consulateRealm+1, way) || farValid(consulateRealm, way+1) || farValid(consulateRealm, way+nightBit) || farValid(consulateRealm, kioskWay(i+2)) {
			t.Fatal("address")
		}
		for k := range geo.Stars[consulateRealm].Ways {
			if orbitAU(consulateRealm, way, k) < .22 {
				t.Fatal("site overlaps another orbit")
			}
		}
		if x := orbitAU(consulateRealm, kioskWay(1-i), way); x < .22 {
			t.Fatal("overlap", x)
		}
	}
	w.shiftRealm(p, mouth{consulateRealm, kioskWay(0)}, 1)
	steps(w, 7)
	if p.grid.riftBeacon == nil || !p.grid.riftBeacon.Immortal {
		t.Fatal("no kiosk")
	}
	p.ship.X, p.ship.Y = 5, 0
	ticket, b := deckPreview(t, w, p, v.ID, req)
	if ticket.Target == "" || b.Quote.Cargo[v.ID] != 1 || b.Quote.Cargo[archiveKey] != -360 || p.Load[archiveKey] != 721 {
		t.Fatal("bad seal", b.Quote)
	}
	p.ship.X = math.Nextafter(5, 6)
	badDeck(t, w, p, ticket)
	p.ship.X = 5
	for _, i := range []int{-1, 1, 2, math.MaxInt} {
		denyDeck(t, w, p, v.ID, barterRequest(i))
	}
	for _, k := range []int{archiveKey, lensFirst, annals, copyFirst + 4} {
		denyDeck(t, w, p, k, req)
	}
	for _, n := range []int{-1, 0, 3, 101, math.MaxInt} {
		r := req
		r.Count = n
		denyDeck(t, w, p, v.ID, r)
	}
	p.course("spool", "")
	denyDeck(t, w, p, v.ID, req)
	p.stop()
	doDeck(t, w, p, v.ID, req)
	badDeck(t, w, p, ticket)
	if p.Credits != old || p.Load[archiveKey] != 361 || p.Load[annals] != 25 || p.Load[v.ID] != 1 {
		t.Fatal("committed twice or mixed tenders", p.Load)
	}
	w.shiftRealm(p, mouth{consulateRealm, kioskWay(1)}, 3)
	denyDeck(t, w, p, v.ID, req)
	doDeck(t, w, p, sealFirst+1, barterRequest(1))
	if p.Load[annals] != 0 || p.Load[archiveKey] != 361 || p.Load[sealFirst+1] != 1 {
		t.Fatal("tender", p.Load)
	}
	who := p.ID
	w = deckReload(t, w)
	p = w.registry[who]
	if p.Load[sealFirst+1] != 1 || p.Load[sealFirst] != 1 || p.Load[archiveKey] != 361 || p.Freight != p.Load.space() || p.grid.info.Orbit != kioskWay(1) {
		t.Fatal("restore", p.Load)
	}
}

func TestConsulateFreight(t *testing.T) {
	w, p, now := fleetOwner(t)
	p.deliverHull(5)
	p.equip(Command{Op: "board", Item: 5}, *now, 0)
	if p.Active != 5 {
		t.Fatal("transport")
	}
	w.hub.Markets.account(p.ID).at(0).addTraded(archiveKey, 67200)
	doDeck(t, w, p, archiveKey, workRequest{Action: "yardLoad", Count: 67173})
	doDeck(t, w, p, archiveKey, workRequest{Action: "load", Count: 27})
	p.grid.command(p, Command{Op: "undock"})
	w.shiftRealm(p, mouth{consulateRealm, kioskWay(0)}, 4)
	before := p.Freight
	req := barterRequest(0)
	_, view := deckPreview(t, w, p, 7321, req)
	if view.Quote.Cargo[archiveKey] != -27 || view.Quote.Bulk[archiveKey] != -67173 || view.Quote.Cargo[7321] != 1 || view.Quote.Charge != 0 {
		t.Fatal(view.Quote)
	}
	doDeck(t, w, p, 7321, req)
	if len(p.Truss) != 0 || p.Load[7321] != 1 || p.Load[archiveKey] != 0 || p.Freight != before-2 {
		t.Fatal("wrong freight", p.Freight, before, p.Load, p.Truss)
	}
	// Payment from the separate rack must not create fictional hold capacity.
	p.Truss.add(archiveKey, 360)
	full := p.room()
	if full <= 0 || !p.rewardCargo(7073, full) || p.room() != 0 {
		t.Fatal("fill")
	}
	denyDeck(t, w, p, sealFirst, req)
	if p.Truss[archiveKey] != 360 {
		t.Fatal("hold full")
	}
	w = deckReload(t, w)
	p = w.registry[p.ID]
	if p.Active != 5 || p.room() != 0 || p.Truss[archiveKey] != 360 || p.Load[7321] != 1 {
		t.Fatal("rack on restore")
	}
}

func TestConsulateManufacturing(t *testing.T) {
	w, p, now, x := tradingBase(t)
	service := pickArticle("service", "forge")
	acquire(t, w, p, service, 1)
	doDeck(t, w, p, service, workRequest{Action: "yardFit", Ticket: x.ID})
	doDeck(t, w, p, service, workRequest{Action: "yardEnable", Ticket: x.ID, Node: 1})
	b := slotPilot(t, w, "expedition", 0, 0)
	b.grid.command(b, Command{Op: "undock"})
	w.shiftRealm(b, mouth{consulateRealm, kioskWay(1)}, 3)
	if !b.rewardCargo(annals, 15) {
		t.Fatal("tender")
	}
	doDeck(t, w, b, sealFirst, barterRequest(1))
	w.shiftRealm(b, mouth{0, 0}, 2)
	b.grid.dock(b)
	doDeck(t, w, b, sealFirst, workRequest{Action: "store", Count: 1})
	sold := doDeck(t, w, b, sealFirst, workRequest{Action: "ask", Count: 1, Days: 1, Price: 1400000})
	if len(sold.Open) != 1 {
		t.Fatal("no market", sold.Open)
	}
	doDeck(t, w, p, sealFirst, workRequest{Action: "takeAsk", Count: 1, Ticket: sold.Open[0].ID, Price: 1400000})
	id := x.ID
	for k := lensFirst; k < copyFirst; k++ {
		v := product(k)
		x = w.hub.Yards[id]
		tx := workTx{p: p, z: p.grid, item: v, now: *now}
		spec := tx.productionSheet(x, v, 1)
		if spec == nil || spec.Why != "" || spec.Ceiling != 1 || spec.Inputs[k-6] != 1 || spec.Measured || len(spec.Inputs) != 4 || spec.Units != product(k-6).n("lotSize") {
			t.Fatal("plan", k, spec)
		}
		yard := workRequest{Action: "yardBuild", Ticket: id, Count: 2}
		vault := w.hub.Markets.account(p.ID).at(0)
		for i, n := range spec.Inputs {
			if k != lensFirst || i != sealFirst {
				vault.addTraded(i, n)
			}
		}
		denyDeck(t, w, p, k, yard)
		yard.Count = 1
		doDeck(t, w, p, k, yard)
		if w.hub.Markets.Investors[p.ID].kits(0)[k-6] != 0 {
			t.Fatal("copied die")
		}
		x = w.hub.Yards[id]
		if len(x.Jobs) != 1 {
			t.Fatal("job", k)
		}
		j := x.Jobs[0]
		get := workRequest{Action: "yardDeliver", Ticket: id, Node: int(j.ID)}
		denyDeck(t, w, p, k, get)
		w = deckReload(t, w)
		p = w.registry[p.ID]
		*now = j.Until
		done := doDeck(t, w, p, k, get)
		if done.Stock[k] != spec.Units || done.Stock[k-6] != 0 {
			t.Fatal("die returned", k, done.Stock)
		}
		denyDeck(t, w, p, k, get)
	}
}

func TestConsulateScience(t *testing.T) {
	w, p, clock := fleetOwner(t)
	p.Institute = p.academyCopy(*clock)
	p.Institute.Bank = 50000000
	for i := 124; i < 128; i++ {
		k := harbors.Courses[i].Item
		w.hub.Markets.account(p.ID).at(0).addTraded(k, 1)
		denyDeck(t, w, p, k, workRequest{Action: "train", Slot: 1, Course: i})
		doDeck(t, w, p, k, workRequest{Action: "inject", Course: i})
		denyDeck(t, w, p, k, workRequest{Action: "inject", Course: i})
	}
	for _, i := range []int{78, 94, 95, 96, 97} {
		c := harbors.Courses[i]
		if c.Bridge == 0 {
			p.Institute.Injected[i] = true
			p.Institute.Points[i] = courseThreshold(i, 5)
		} else {
			p.Ranks[c.Bridge-1] = 5
		}
	}
	for i := 124; i < 128; i++ {
		teachDeck(t, w, p, i, 5)
	}
	for k := lensFirst; k < copyFirst; k++ {
		v := product(k)
		if p.unmet(v.Need) != "" || p.analysisGrade(v) != 5 {
			t.Fatal(k, p.unmet(v.Need))
		}
	}
	if p.gasOutput(product(7327)) != 120 || p.gasOutput(product(7103)) != 100 || p.lunarGain(product(7326)) != 20 || p.lunarGain(product(7171)) != 10 {
		t.Fatal("wrong specialization")
	}
	w = deckReload(t, w)
	p = w.registry[p.ID]
	for i := 124; i < 128; i++ {
		if p.subject(i) != 5 {
			t.Fatal("grade after load")
		}
	}
	p.Equipment.Instruments[p.Active][2] = 7324
	p.Equipment.Instruments[p.Active][8] = 7325
	s := surveySite{Way: farWay(0, artifact, 1, 0)}
	d, burst, health, n := s.analyzer(p)
	if d != 6 || burst != 35 || health != 60 || n != 2 {
		t.Fatal(d, burst, health, n)
	}
	p.rewardCargo(7322, 8)
	p.rewardCargo(7105, 8)
	_, _, strong, _, _ := p.sensorsOnline(7322)
	_, _, base, _, _ := p.sensorsOnline(7105)
	p.Equipment.Instruments[p.Active][2] = 7096
	_, _, old, _, _ := p.sensorsOnline(7105)
	if strong <= base || base <= old || old <= 0 {
		t.Fatal(strong, base, old)
	}
}
