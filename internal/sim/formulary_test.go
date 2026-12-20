package sim

import (
	"bytes"
	"maps"
	"testing"
)

func stageDossier(w *World, p *pilot, item, n, port int) int64 {
	a := w.hub.Markets.account(p.ID)
	if a.Press == nil {
		a.Press = &printStore{}
	}
	id := w.hub.next()
	a.Press.add(id, port, item, n, 0, 0)
	a.Press.Ref++
	a.Press.sync(p, w.now())
	return id
}

func formularyPair(t *testing.T, w *World, ids []string) (*pilot, *pilot) {
	t.Helper()
	a, b, x := retortPair(t, w, ids)
	w.shiftRealm(b, mouth{a.sector, 0}, 0)
	b.grid.dock(b)
	for _, p := range []*pilot{a, b} {
		for i := range p.Equipment.Loyalty {
			p.Equipment.Loyalty[i] = 1000
		}
		p.Equipment.Order++
		kit := stockpile{}
		for _, id := range doseProducts() {
			for k, n := range product(id).Fabrication.Inputs {
				kit.add(k, n*10)
			}
		}
		stageOrder(w, p, p.berth(), kit)
		x.Vault[p.ID] = kit.copy()
	}
	stageDossier(w, a, 6540, 20, a.berth())
	stageDossier(w, a, 6540, 6, printHold)
	stageDossier(w, a, 6541, 10, a.berth())
	return a, b
}

func TestFormularyIssuance(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "flask", 1, 0)
	p.Credits = maxBalance / 2
	paid := map[int]bool{}
	for _, c := range readPress(t, w, p, nil).Formulary {
		a := product(c.Item)
		if a == nil || a.Name != c.Name || c.Mist == "" || c.Stock == "" || c.Runs != a.Dossier.Runs || paid[c.Item] {
			t.Fatal(c)
		}
		paid[c.Item] = true
		denyDeck(t, w, p, c.Item, workRequest{Action: "dealer", Price: a.Price, Count: 1})
		order := pressRequest{Item: c.Item, Action: "redeem"}
		closedPress(t, w, p, order)
		for _, op := range []string{"make", "buy", "copy", "me", "te", "adapt", "invent", "deliver"} {
			closedPress(t, w, p, pressRequest{Action: op, Item: c.Item, Count: 1})
		}
		if c.Issuer == 0 {
			continue
		}
		if c.LP != 250 || c.Runs != 1000 || c.Cost != 750000 || c.Grade != 0 {
			t.Fatal(c)
		}
		p.Equipment.Loyalty[c.Issuer-1] = c.LP
		p.Equipment.Order++
		cmd, _ := bidPress(t, w, p, order)
		initial := p.Credits
		m := signPressTest(t, w, p, order)
		if m.Loyalty[c.Issuer-1] != 0 || m.Ledger.sheet(m.Result).Runs != 1000 || initial-p.Credits != c.Cost {
			t.Fatal(m.Result)
		}
		deniedPress(t, w, p, cmd)
	}
	if len(paid) != 32 || len(w.hub.Markets.prints(p.ID).Blueprints) != 8 {
		t.Fatal("catalog", len(paid))
	}
	checkpointPress(t, w, now)
}

func TestFormularyEscrow(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p, q := formularyPair(t, w, []string{"lab", "lab2"})
	var yard int64
	for k := range w.hub.Yards {
		yard = k
	}
	r := workRequest{Page: "stead", Action: "yardBuild", Ticket: yard, Count: 2, Feed: "private", Dispatch: "private"}
	old, read := deckPreview(t, w, p, 6540, r)
	if b := read.Quote.Debit; b == nil || b.Before != 6 || b.After != 4 || b.Port != printHold || p.printCargo != 1 || old.Target == "" {
		t.Fatal("draft", read.Quote, b)
	}
	paper := read.Quote.Debit.ID
	r.Blueprint = paper
	denyDeck(t, w, q, 6540, r)
	denyDeck(t, w, p, 6541, r)
	altered := r
	altered.Count = 7
	denyDeck(t, w, p, 6540, altered)
	signPressTest(t, w, p, pressRequest{Action: "store", Item: 6540, Plate: paper})
	badDeck(t, w, p, old)
	signPressTest(t, w, p, pressRequest{Action: "pack", Item: 6540, Plate: paper})
	badDeck(t, w, p, old)
	cap := p.room()
	_, before := w.Checkpoint()
	capture := w.Freeze()
	cmd, _ := deckPreview(t, w, p, 6540, r)
	doDeck(t, w, p, 6540, r)
	badDeck(t, w, p, cmd)
	denyDeck(t, w, p, 6540, r)
	if cap+1 != p.room() || p.printCargo != 0 {
		t.Fatal("in-factory cargo")
	}
	if _, frozen := capture(); !bytes.Equal(frozen, before) {
		t.Fatal("changed previous snapshot")
	}
	for _, op := range []string{"store", "pack", "retire", "list", "make"} {
		closedPress(t, w, p, pressRequest{Action: op, Item: 6540, Plate: paper, Count: 1, Price: 700})
	}
	x := w.hub.Yards[yard]
	job := x.Jobs[0]
	check := w.hub.Markets.prints(p.ID).sheet(paper)
	if check.Forge != job.ID || check.Port != inFabrication || check.Runs != 6 || job.Blueprint != paper {
		t.Fatal("escrow", job, check)
	}
	for _, bad := range []factoryJob{
		{User: q.ID, ID: job.ID, Blueprint: paper, Product: 6540, Service: "forge", Units: 1},
		{User: p.ID, ID: job.ID, Blueprint: paper, Product: 6540, Service: "forge", Units: 7},
		{User: p.ID, ID: job.ID, Product: 6540, Service: "forge", Units: 1},
	} {
		x.Jobs[0] = bad
		if w.hub.ledger.validatePress(map[int64]string{}) == nil {
			t.Fatal("accepted forged record", bad)
		}
		x.Jobs[0] = job
	}
	w = checkpointPress(t, w, now)
	p, q = w.registry[p.ID], w.registry[q.ID]
	deliver := workRequest{Action: "yardDeliver", Page: "stead", Ticket: yard, Node: int(job.ID), Dispatch: "private"}
	denyDeck(t, w, p, 6540, deliver)
	*now = job.Until + 1
	denyDeck(t, w, q, 6540, deliver)
	old, read = deckPreview(t, w, p, 6540, deliver)
	if b := read.Quote.Debit; b == nil || !b.Return || b.ID != paper || b.After != 4 || b.Port != p.berth() {
		t.Fatal("partial", b)
	}
	doDeck(t, w, p, 6540, deliver)
	badDeck(t, w, p, old)
	if w.hub.Yards[yard].Vault[p.ID][6540] != 2 {
		t.Fatal("wrong yield")
	}
	list := signPressTest(t, w, p, pressRequest{Item: 6540, Action: "list", Plate: paper, Price: 98000})
	denyDeck(t, w, p, 6540, r)
	offer := list.Ledger.sheet(paper).Offer
	take := pressRequest{Action: "acquire", Item: 6540, Plate: paper, Offer: offer}
	oldSale, _ := bidPress(t, w, q, take)
	signPressTest(t, w, p, pressRequest{Action: "cancel", Item: 6540, Plate: paper, Offer: offer})
	deniedPress(t, w, q, oldSale)
	list = signPressTest(t, w, p, pressRequest{Item: 6540, Action: "list", Plate: paper, Price: 98000})
	take.Offer = list.Ledger.sheet(paper).Offer
	m := signPressTest(t, w, q, take)
	if b := m.Ledger.sheet(paper); b == nil || b.Runs != 4 || b.Forge != 0 || w.hub.Markets.prints(p.ID).sheet(paper) != nil || w.hub.Markets.account(p.ID).Proceeds != 98000 {
		t.Fatal("title transfer", b)
	}
	r.Count = 4
	doDeck(t, w, q, 6540, r)
	job = w.hub.Yards[yard].Jobs[0]
	*now = job.Until + 1
	deliver.Node = int(job.ID)
	doDeck(t, w, q, 6540, deliver)
	if w.hub.Markets.prints(q.ID).sheet(paper) != nil {
		t.Fatal("spent sheet")
	}
	denyDeck(t, w, q, 6540, r)
	checkpointPress(t, w, now)
}

func TestFormularyCoverage(t *testing.T) {
	w := New()
	justiceClock(w)
	p, _, x := retortPair(t, w, []string{"alembic", "ring"})
	tx := &workTx{p: p, z: p.grid, h: &w.hub, local: p.berth(), now: w.now()}
	for _, item := range doseProducts() {
		v := product(item)
		n := min(v.Batch[3], v.Dossier.Runs)
		if m := tx.productionSheet(x, v, 1); m.Why == "" {
			t.Fatal("free print", item)
		}
		tx.req.Blueprint = stageDossier(w, p, item, v.Dossier.Runs, p.berth())
		m := tx.productionSheet(x, v, n)
		if m.Why != "" || m.Dossier.Ticket.After != v.Dossier.Runs-n || m.Units != n || len(m.Inputs) != 2 || m.Dossier.Ticket.ID != tx.req.Blueprint {
			t.Fatal(item, m)
		}
		if m := tx.productionSheet(x, v, n+1); m != nil && m.Why == "" {
			t.Fatal("limit", item, n)
		}
	}
	r := workRequest{Page: "stead", Action: "yardBuild", Count: 1, Ticket: x.ID, Feed: "private", Dispatch: "private"}
	doDeck(t, w, p, 6540, r)
	x = w.hub.Yards[x.ID]
	id := x.Jobs[0].Blueprint
	w.hub.dismissPost(x, w.now())
	if w.hub.Markets.prints(p.ID).sheet(id) != nil || len(w.hub.Markets.prints(p.ID).Blueprints) != 31 {
		t.Fatal("surviving copy")
	}
}

func TestFormularyRecovery(t *testing.T) {
	w := New()
	now := justiceClock(w)
	h := &w.hub
	p := launchSurvey(t, w, "elixir", 0)
	s := h.createSite(moveBand(9)[0], digitalLab, 6, *now)
	found := 0
	for i := range 4 {
		parcel := s.labPrint(i)
		if parcel == nil {
			continue
		}
		found++
		before := p.Load.copy()
		freight := p.Freight
		p.Freight += p.room() - s.contents(i).space()
		if why := h.recoverDossier(p, s, i, *now); why == "" || !maps.Equal(before, p.Load) || p.printCargo != 0 {
			t.Fatal("no room", why)
		}
		p.Freight = freight
		for range blueprintLimit {
			stageDossier(w, p, 6540, 20, 1)
		}
		if why := h.recoverDossier(p, s, i, *now); why == "" || !maps.Equal(before, p.Load) || p.printCargo != 0 {
			t.Fatal("no archive", why)
		}
		d := h.Markets.account(p.ID).Press
		d.remove(d.Blueprints[0].ID)
		if why := h.recoverDossier(p, s, i, *now); why != "" || p.printCargo != 1 || p.Freight != freight+1+p.holdSpace(p.Load)-p.holdSpace(before) {
			t.Fatal("charge", why)
		}
		b := d.Blueprints[len(d.Blueprints)-1]
		if b.Port != printHold || b.Item != parcel.Item || b.Runs != parcel.Runs || b.Sealed || !b.valid() {
			t.Fatal("bad loot")
		}
	}
	if found != 1 {
		t.Fatal(found)
	}
}

func TestFormularyOnGrid(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p, _, x := retortPair(t, w, []string{"city", "rail"})
	stageDossier(w, p, 6540, 18, p.berth())
	id := stageDossier(w, p, 6540, 4, printHold)
	p.grid.command(p, Command{Op: "undock"})
	w.shiftRealm(p, mouth{x.Realm, x.Way}, 15)
	steps(w, 5)
	standAt(p, 0)
	p.ship.X, p.ship.Y, p.ship.Z = x.Pad[0]+x.rim()+1, x.Pad[1], x.Pad[2]
	if why := p.stowReward(stockpile{8571: 52, 7144: 32}); why != "" {
		t.Fatal(why)
	}
	r := workRequest{Page: "stead", Action: "yardBuild", Count: 2, Ticket: x.ID, Feed: "local", Dispatch: "private"}
	m := testProduction(t, w, p, 6540, r)
	if m.Dossier.Ticket.ID != id || m.Dossier.Copies[0].Why == "" {
		t.Fatal("station stock leaked", m.Dossier)
	}
	doDeck(t, w, p, 6540, r)
	x = w.hub.Yards[x.ID]
	j := x.Jobs[0]
	*now += 3
	x.powerOff(*now)
	*now = j.Until + 100
	end := workRequest{Action: "yardDeliver", Page: "stead", Ticket: x.ID, Node: int(j.ID), Dispatch: "private"}
	denyDeck(t, w, p, 6540, end)
	x = w.hub.Yards[x.ID]
	x.PaidTo = *now + 3600
	x.Cold = 0
	for i := range x.Parts {
		x.Parts[i].On = true
	}
	x.pauseJobs(*now)
	if x.Jobs[0].Until != *now+j.Until-j.Since-3 {
		t.Fatal("lost time")
	}
	*now = x.Jobs[0].Until
	// Reserve enough space for a partial print even when the entire product
	// batch is sent to private storage instead of the hull.
	saved := p.Freight
	p.Freight += p.room()
	denyDeck(t, w, p, 6540, end)
	p.Freight = saved
	doDeck(t, w, p, 6540, end)
	if b := w.hub.Markets.prints(p.ID).sheet(id); b.Runs != 2 || b.Port != printHold || p.printCargo != 1 {
		t.Fatal("missing remainder")
	}
	doDeck(t, w, p, 6540, r)
	j = w.hub.Yards[x.ID].Jobs[0]
	*now = j.Until
	end.Node = int(j.ID)
	saved = p.Freight
	p.Freight += p.room()
	doDeck(t, w, p, 6540, end)
	p.Freight = saved
	if p.printCargo != 0 || w.hub.Markets.prints(p.ID).sheet(id) != nil {
		t.Fatal("empty print")
	}
	deckReload(t, w)
}
