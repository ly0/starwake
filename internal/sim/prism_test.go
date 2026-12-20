package sim

import (
	"encoding/json"
	"math"
	"reflect"
	"testing"
	"time"
)

func atelierPair(t *testing.T, w *World, ids []string) (*pilot, *pilot) {
	t.Helper()
	p, q := dictorPair(t, w, ids, 1090, 100, 0, true)
	q.Credits = 300000000
	for _, v := range []*pilot{p, q} {
		a := w.hub.Markets.account(v.ID).at(v.berth())
		for _, id := range []int{8159, 8160, 8188, 8214, 8264, 8270, 8288, 7138} {
			a.Kits.add(id, 12)
		}
		v.dirty()
	}
	return p, q
}
func atelier(t *testing.T) (*World, *pilot, *pilot, *int64) {
	t.Helper()
	w := New()
	clock := justiceClock(w)
	*clock = time.Now().Unix()
	w.millis = func() int64 { return *clock * 1000 }
	p, q := atelierPair(t, w, []string{"pilot", "companion"})
	return w, p, q, clock
}
func prCreate() workRequest {
	return workRequest{Page: "prism", Action: "prismCreate", Link: 8159, Mode: "vault"}
}
func prMake(t *testing.T, w *World, p *pilot) prismPiece {
	t.Helper()
	v := doDeck(t, w, p, 8288, prCreate())
	if v.Made == nil || !v.Made.valid() || w.hub.PrismBank[v.Made.Serial].Piece != *v.Made {
		t.Fatal("lost output")
	}
	return *v.Made
}
func prOrder(u prismPiece, action string) workRequest {
	return workRequest{Page: "prism", Action: action, Profile: u.Serial}
}
func TestPrismRollAndCustody(t *testing.T) {
	w, p, _, _ := atelier(t)
	site := p.berth()
	rr := prCreate()
	first, preview := deckPreview(t, w, p, 8288, rr)
	if preview.Quote.Piece.Serial != 0 || preview.Quote.Piece.Rolls != [6]int{} || preview.Quote.Changes[8159] != -1 || preview.Quote.Changes[8288] != -1 || first.Target == "" {
		t.Fatal(preview.Quote)
	}
	serial := w.hub.Serial
	for range 4 {
		repeated, _ := deckPreview(t, w, p, 8288, rr)
		if first.Target != repeated.Target || serial != w.hub.Serial {
			t.Fatal("random quote")
		}
	}
	for _, id := range []int{8210, 8133, 8258, 8158, 0, -1, math.MaxInt} {
		r := rr
		r.Link = id
		denyDeck(t, w, p, 8288, r)
	}
	u := prMake(t, w, p)
	badDeck(t, w, p, first)
	a := w.hub.Markets.Investors[p.ID].kits(site)
	if a[8159] != 11 || a[8288] != 11 || u.Base != 8159 || u.Dose != 8288 {
		t.Fatal(a, u)
	}
	v := u.apply(product(8159))
	if v == product(8159) || product(8159).n("radiusM") != 3000 || v.n("radiusM") < 2100 || v.n("radiusM") > 3600 || v.Stats["drawGJ"] < 24 || v.Stats["drawGJ"] > 45 {
		t.Fatal(v)
	}
	denyDeck(t, w, p, u.Base, workRequest{Action: "prismMount", ProfileRevision: p.Equipment.Order, Mode: "vault", Profile: u.Serial, Slot: 8})
	old := p.Freight
	doDeck(t, w, p, 0, prOrder(u, "prismLoad"))
	if len(p.Prisms) != 1 || p.Prisms[0] != u || p.Freight-old != 5 || len(w.hub.PrismBank) != 0 {
		t.Fatal("load", p.Freight, p.Prisms)
	}
	denyDeck(t, w, p, 0, prOrder(u, "prismLoad"))
	w = deckReload(t, w)
	p = w.registry[p.ID]
	if p.Prisms[0] != u || p.Freight != old+5 {
		t.Fatal("cargo restore")
	}
	m := prOrder(u, "prismMount")
	m.Mode = "cargo"
	m.ProfileRevision = p.Equipment.Order
	doDeck(t, w, p, 0, m)
	if p.Equipment.Prismatic[p.Active].at(0) != u || !p.validEquipment() || p.Freight != old || len(p.Prisms) != 0 {
		t.Fatal("fit")
	}
	for _, action := range []string{"rackLeave", "rackMount", "rackDark"} {
		denyDeck(t, w, p, 8188, workRequest{Action: action, Slot: 0, Mode: "vault"})
	}
	denyDeck(t, w, p, 8159, workRequest{Action: "rackLeave"})
	doDeck(t, w, p, 8159, workRequest{Action: "rackOff"})
	dark := p.scienceView()
	doDeck(t, w, p, 8159, workRequest{Action: "rackOn"})
	light := p.scienceView()
	if math.Abs(light.UsedCPU-dark.UsedCPU-rounded(v.Stats["cpu"])) > 1e-6 || math.Abs(light.UsedPG-dark.UsedPG-rounded(v.Stats["mw"])) > 1e-6 {
		t.Fatal("incorrect CPU or grid", light, dark, v.Stats)
	}
	before := p.reserveHull(p.berth(), p.Active)
	p.restoreHull(before)
	w = deckReload(t, w)
	p = w.registry[p.ID]
	if p.Equipment.Prismatic[p.Active].at(0) != u || before.Prismatic.at(0) != u {
		t.Fatal("fitted restore")
	}
	if p.Equipment.Order == m.ProfileRevision {
		t.Fatal("generation")
	}
	m.Action = "prismRemove"
	denyDeck(t, w, p, 0, m)
	m.ProfileRevision = p.Equipment.Order
	m.Mode = "vault"
	doDeck(t, w, p, 0, m)
	if len(p.Prisms) != 0 || w.hub.PrismBank[u.Serial].Piece != u || p.Equipment.Prismatic[p.Active] != nil || p.Equipment.Instruments[p.Active][0] != 0 || before.Prismatic.at(0) != u {
		t.Fatal("unload")
	}
	v2 := prMake(t, w, p)
	melt := prOrder(u, "prismMelt")
	melt.Path = []int{int(u.Serial)}
	denyDeck(t, w, p, 0, melt)
	melt.Path = []int{int(v2.Serial)}
	_, terms := deckPreview(t, w, p, 0, melt)
	if !reflect.DeepEqual(terms.Quote.Changes, stockpile{7138: 50, 7139: 39, 7142: 3, 7143: 4, 7144: 2}) {
		t.Fatal(terms.Quote.Changes)
	}
	doDeck(t, w, p, 0, melt)
	if len(w.hub.PrismBank) > 0 || w.hub.Markets.Investors[p.ID].kits(site)[7138] != 62 {
		t.Fatal("scrap")
	}
	deckReload(t, w)
}
func TestPrismClosedFormula(t *testing.T) {
	h := clearingHouse{}
	n := 0
	for _, d := range byBranch["refraction"] {
		x := dose(d)
		for _, id := range x.Accepted {
			n++
			a := product(id)
			f := h.refract(id, d, "maker", 1)
			if !f.valid() {
				t.Fatal(f)
			}
			for i, span := range x.Bounds {
				invalid := f
				invalid.Rolls[i] = span[0]*100 - 1
				if invalid.valid() {
					t.Fatal(invalid)
				}
				f.Rolls[i] = span[1] * 100
			}
			r := f.apply(a)
			if !f.valid() || r.Volume != x.Litres || r.ID != id || r.Stats["cycleMS"] <= a.Stats["cycleMS"] || r.Stats["radiusM"] <= a.Stats["radiusM"] || r.Stats["cpu"] <= a.Stats["cpu"] || r.Stats["mw"] <= a.Stats["mw"] {
				t.Fatal(f)
			}
			band := pulseBands[product(d).n("waveType")]
			if math.Abs(r.factor(band)/a.factor(band)-float64(x.Bounds[5][1])/10000) > 1e-8 {
				t.Fatal("damage")
			}
		}
	}
	if n != 303 {
		t.Fatal(n)
	}
}
func TestPrismCombat(t *testing.T) {
	w, p, q, _ := ringExercise(t, 8159)
	u := w.hub.refract(8159, 8288, p.ship.Name, w.now())
	u.Rolls = [6]int{800000, 1500000, 1211111, 1290000, 1200000, 1100000}
	p.Equipment.Prismatic[p.Active] = (*prismRack)(nil).set(0, u)
	p.Equipment.Order++
	p.setStats()
	p.restore()
	p.dirty()
	p.Safety = safetyOff
	z := p.grid
	a := u.apply(product(u.Base))
	q.ship.X = p.ship.X + p.ship.rim() + q.ship.rim() + 3.45
	panel := systemsBoard{}
	if err := json.Unmarshal(z.readSystems(p, "", w.now()), &panel); err != nil {
		t.Fatal(err)
	}
	v := panel.Slots[0].Ring
	if v.Piece == nil || *v.Piece != u || v.Cost != a.Stats["drawGJ"] || v.Cycle != 9675 || v.Shell != 3600+p.ship.RimM || v.Count != 1 {
		t.Fatalf("bad ring %+v", v)
	}
	if k, _ := z.ringRead(p, product(8159), 0); k.Count != 0 {
		t.Fatal("comparison")
	}
	c := dischargeRing(p, 0)
	cost := v.Cost * p.systemGJ(1)
	p.Energy = int(cost)
	p.remainderGJ = cost - float64(p.Energy) - 1e-5
	w.Command(p.ID, c)
	if p.systems != nil || p.Law.Weapons != 0 {
		t.Fatal("base cost leaked")
	}
	p.Energy = 100
	p.remainderGJ = 0
	prior := q.Hull + q.Shield
	w.Command(p.ID, c)
	if p.systems == nil || p.systems.slots[0].Length != systemSteps(9675) || q.Hull+q.Shield >= prior || math.Abs(100-cost-float64(p.Energy)-p.remainderGJ) > 1e-6 {
		t.Fatal("missing pulse", p.notices, p.Energy, cost, p.remainderGJ, prior, q.Hull+q.Shield)
	}
	replay := deckReload(t, w)
	if replay.registry[p.ID].Equipment.Prismatic[p.Active].at(0) != u {
		t.Fatal("cycle restore")
	}
}

func TestPrismContract(t *testing.T) {
	w, p, q, clock := atelier(t)
	o := slotPilot(t, w, "third", p.sector, 0)
	u := prMake(t, w, p)
	offer := prOrder(u, "prismOffer")
	offer.Mode = "pilot"
	offer.Price = 1500000
	offer.Aim = q.ID
	offer.Days = 3
	offer.Link, offer.Node = 7138, 7
	before := p.Credits
	doDeck(t, w, p, 0, offer)
	sale := w.hub.PrismBank[u.Serial]
	if sale.Deal.Fee != 10000 || sale.Deal.Pledge != 0 || sale.Deal.Until != *clock+3*86400 || before-p.Credits != 10000 {
		t.Fatal(sale)
	}
	buy := prOrder(u, "prismBuy")
	buy.Price = sale.Deal.Price
	buy.ProfileRevision = sale.Deal.ID
	denyDeck(t, w, o, 0, buy)
	denyDeck(t, w, p, 0, buy)
	denyDeck(t, w, p, 0, prOrder(u, "prismLoad"))
	_, page := deckPreview(t, w, o, 0, workRequest{Page: "prism"})
	if page.Pages["prism"].(map[string]any)["bank"] != nil {
		t.Fatal("private contract leaked")
	}
	stale, _ := deckPreview(t, w, q, 0, buy)
	cancel := prOrder(u, "prismCancel")
	cancel.ProfileRevision = sale.Deal.ID
	doDeck(t, w, p, 0, cancel)
	badDeck(t, w, q, stale)
	doDeck(t, w, p, 0, offer)
	badDeck(t, w, q, stale)
	w = deckReload(t, w)
	p, q = w.registry[p.ID], w.registry[q.ID]
	buy.ProfileRevision = w.hub.PrismBank[u.Serial].Deal.ID
	before = q.Credits
	cmd, _ := deckPreview(t, w, q, 0, buy)
	// Contract proceeds never require a live seller or write to an offline profile.
	names := w.hub.names
	saved := w.Leave(p.ID)
	doDeck(t, w, q, 0, buy)
	badDeck(t, w, q, cmd)
	accounts := w.hub.Markets.Investors
	if q.Credits != before-buy.Price || accounts[p.ID].Proceeds != buy.Price || w.hub.PrismBank[u.Serial].Owner != q.ID || accounts[p.ID].kits(p.berth())[7138] != 19 || accounts[q.ID].kits(q.berth())[7138] != 5 {
		t.Fatal("delivery")
	}
	if err := w.JoinClient(p.ID, names[p.ID], 0, saved, "again", 143); err != nil {
		t.Fatal(err)
	}
	p = w.registry[p.ID]
	doDeck(t, w, p, 0, workRequest{Action: "settle"})
	denyDeck(t, w, p, 0, prOrder(u, "prismLoad"))
	if accounts[p.ID].Proceeds != 0 {
		t.Fatal("settle")
	}
	w = deckReload(t, w)
	q = w.registry[q.ID]
	doDeck(t, w, q, 0, prOrder(u, "prismLoad"))
	if len(q.Prisms) != 1 || q.Prisms[0] != u {
		t.Fatal("contract identity")
	}
}
func TestPrismExpiryAndRace(t *testing.T) {
	w, p, b, clock := atelier(t)
	q := slotPilot(t, w, "racing", p.sector, 0)
	u := prMake(t, w, p)
	issue := prOrder(u, "prismOffer")
	issue.Price = 1000000
	issue.Days = 1
	issue.Mode = "public"
	doDeck(t, w, p, 0, issue)
	d := w.hub.PrismBank[u.Serial].Deal
	if d.Pledge != 100000 || d.Fee != 10000 || d.Tax != 10000 || d.Net != 1090000 || p.maxPrismDeals() != 41 {
		t.Fatal(d)
	}
	buy := prOrder(u, "prismBuy")
	buy.Price = issue.Price
	buy.ProfileRevision = d.ID
	stale, _ := deckPreview(t, w, b, 0, buy)
	*clock = d.Until
	denyDeck(t, w, b, 0, buy)
	badDeck(t, w, b, stale)
	doDeck(t, w, p, 0, issue)
	buy.ProfileRevision = w.hub.PrismBank[u.Serial].Deal.ID
	first, _ := deckPreview(t, w, b, 0, buy)
	second, _ := deckPreview(t, w, q, 0, buy)
	old := b.Credits + q.Credits
	out := make(chan []byte, 2)
	go func() { out <- w.Command(b.ID, first) }()
	go func() { out <- w.Command(q.ID, second) }()
	n := 0
	for range 2 {
		var msg workView
		if e := json.Unmarshal(<-out, &msg); e != nil {
			t.Fatal(e)
		}
		if msg.Done == "prismBuy" {
			n++
		}
	}
	if n != 1 || b.Credits+q.Credits != old-issue.Price || w.hub.Markets.Investors[p.ID].Proceeds != d.Net || w.hub.PrismBank[u.Serial].Owner == p.ID {
		t.Fatal(n)
	}
	deckReload(t, w)
}
func TestPrismBallastAndEscrow(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "clerk", 1, 0)
	x := openHaven(t, w, p)
	p.deliverHull(192)
	w.Command(p.ID, Command{Op: "board", Item: 192})
	w.Command(p.ID, Command{Op: "undock"})
	orderCitadel(w, p, x)
	untilMoored(t, w, p, x)
	h := &w.hub
	x = h.Yards[x.ID].clone()
	for _, id := range []int{8159, 8288} {
		if !x.reserveFloor(p.ID, id, 2, false) {
			t.Fatal("floor")
		}
	}
	h.publishYard(x)
	r := prCreate()
	r.Ticket = x.ID
	f := doDeck(t, w, p, 8288, r).Made
	if f == nil || h.PrismBank[f.Serial].Yard != x.ID || h.Yards[x.ID].PrismLoads[p.ID] != 5 {
		t.Fatal("private refit")
	}
	w = deckReload(t, w)
	p = w.registry[p.ID]
	h = &w.hub
	cmd := prOrder(*f, "prismLoad")
	cmd.Ticket = x.ID
	doDeck(t, w, p, 0, cmd)
	if h.Yards[x.ID].PrismLoads[p.ID] != 0 || p.Freight != 5 {
		t.Fatal("remove")
	}
	cmd.Action = "prismUnload"
	doDeck(t, w, p, 0, cmd)
	yard := h.Yards[x.ID].clone()
	h.evacuate(yard, *now)
	if len(h.PrismBank) != 0 {
		t.Fatal("escaped ledger")
	}
	var item safetyLot
	for _, b := range h.Safety {
		if b.Piece.Serial == f.Serial {
			item = b
		}
	}
	if item.Piece != *f || item.Free {
		t.Fatal("compensation", item)
	}
	cmd = prOrder(*f, "prismClaim")
	cmd.Ticket = item.ID
	denyDeck(t, w, p, 0, cmd)
	*now += 6 * 86400
	p.Citadel = 0
	p.grid.dock(p)
	doDeck(t, w, p, 0, cmd)
	if len(h.PrismBank) != 1 || h.PrismBank[f.Serial].Piece != *f {
		t.Fatal("recovery")
	}
}
func TestPrismWreckTransfer(t *testing.T) {
	w, p, b, _ := ringExercise(t, 8159)
	h := &w.hub
	piece := h.refract(8159, 8288, p.ship.Name, w.now())
	p.Equipment.Prismatic[p.Active] = (*prismRack)(nil).set(0, piece)
	loose := h.refract(8159, 8264, p.ship.Name, w.now())
	p.Prisms = prismPack{loose}
	p.Freight += loose.space()
	loss := lossLog{Mode: "loss"}
	loss.equipment(p.reserveHull(p.berth(), p.Active), [4]int{})
	d := p.looseCargo()
	loss.unprotected(&d)
	if len(loss.Goods) < 2 {
		t.Fatal("missing serialized pieces")
	}
	seen := 0
	for j, g := range loss.Goods {
		if g.Piece != nil {
			loss.Goods[j].Status = "space"
			seen++
		}
	}
	goods := loss.remaining()
	if seen != 2 || goods[8159] != 0 {
		t.Fatal("stock leakage")
	}
	rec := flightWreck{Stacks: goods, Pieces: loss.fragments(), Revision: 1}
	for id, f := range rec.Pieces {
		after, why := rec.transfer(b, Command{Note: "stack", Trade: 1, Price: 1, Slot: id})
		if why != "" || after.Pieces[id].Serial != 0 || len(rec.Pieces) != 2 || b.Prisms[0] != f || b.Load[8159] != 0 {
			t.Fatal(why)
		}
		if _, reason := after.transfer(b, Command{Note: "stack", Trade: 1, Price: 1, Slot: id}); reason == "" {
			t.Fatal("stale wreck")
		}
		done, why := after.transfer(b, Command{Note: "all", Trade: 2})
		if why != "" || !done.Lot.Taken || len(b.Prisms) != 2 || b.Freight < 10 || !b.Prisms.valid(map[int64]bool{}) {
			t.Fatal(why)
		}
		break
	}
}
