package sim

import (
	"bytes"
	"encoding/json"
	"fmt"
	"reflect"
	"sync"
	"testing"
)

func viewParcel(t *testing.T, w *World, p *pilot, key int, r *parcelRequest) parcelReport {
	t.Helper()
	b := w.Details(p.ID, Command{Mode: "parcel", Item: key, Parcel: r})
	var d parcelReport
	if err := json.Unmarshal(b, &d); err != nil || d.Type != "parcel" || bytes.Contains(b, []byte(`"owner"`)) {
		t.Fatal("unsafe parcel report", err)
	}
	return d
}
func previewParcel(t *testing.T, w *World, p *pilot, r parcelRequest) (Command, parcelQuote) {
	t.Helper()
	d := viewParcel(t, w, p, r.Key, &r)
	if d.Quote == nil || d.Quote.Blocked != "" || d.Quote.Key == "" {
		t.Fatal("blocked parcel", r, d.Quote)
	}
	return Command{Op: "parcel", Origin: d.Port + 1, Ref: d.Ref + 1, Target: d.Quote.Key, Parcel: &r}, *d.Quote
}
func tradeParcel(t *testing.T, w *World, p *pilot, r parcelRequest) parcelReport {
	t.Helper()
	c, q := previewParcel(t, w, p, r)
	var out parcelReport
	balance := p.Credits
	if err := json.Unmarshal(w.Command(p.ID, c), &out); err != nil || out.Done != r.Action || out.Ref != c.Ref || p.Credits != balance-q.Debit+q.Collect || p.room() < 0 || !p.career.valid() || !p.validEquipment() || !p.Rack.valid(p) {
		t.Fatal("bad transaction", r, err, out.Done, out.Message, p.notices, p.Credits, p.room(), p.career.valid(), p.validEquipment(), p.Rack.valid(p))
	}
	if err := w.hub.ledger.validate(w.hub.names); err != nil {
		t.Fatal("bad ledger", r, err)
	}
	return out
}
func refuseParcel(t *testing.T, w *World, p *pilot, c Command) {
	t.Helper()
	before, bw := w.Checkpoint()
	var d parcelReport
	if e := json.Unmarshal(w.Command(p.ID, c), &d); e != nil || d.Message == "" || d.Done != "" {
		t.Fatal("order not rejected", c, d.Message, e)
	}
	after, aw := w.Checkpoint()
	if !reflect.DeepEqual(before, after) || !bytes.Equal(bw, aw) {
		t.Fatalf("state changed on refusal %+v", c)
	}
}
func closedParcel(t *testing.T, w *World, p *pilot, r parcelRequest) {
	t.Helper()
	d := viewParcel(t, w, p, r.Key, &r)
	if d.Quote == nil || d.Quote.Blocked == "" || d.Quote.Key != "" {
		t.Fatal("should block", r, d.Quote)
	}
	refuseParcel(t, w, p, Command{Op: "parcel", Origin: p.berth() + 1, Parcel: &r, Ref: d.Ref + 1, Target: "made up"})
}
func lot(action string, key, qty, price int) parcelRequest {
	return parcelRequest{Action: action, Key: key, Count: qty, Price: price, Days: 3}
}
func specific(action string, key, qty, price, port int, no int64) parcelRequest {
	return parcelRequest{Action: action, Key: key, Count: qty, Price: price, Port: port, Ticket: no, Days: 3}
}
func TestParcelCatalogAndCustody(t *testing.T) {
	w := New()
	clock := justiceClock(w)
	p := slotPilot(t, w, "origin", 0, 0)
	other := slotPilot(t, w, "viewer", 0, 0)
	d := viewParcel(t, w, p, 1, nil)
	cats := map[string]int{}
	for _, s := range d.Catalog {
		if !marketItem(parcelOffset+s.Key) || s.Volume <= 0 || s.Name == "" || s.Units <= 0 {
			t.Fatal(s)
		}
		cats[s.Kind]++
	}
	if !reflect.DeepEqual(cats, map[string]int{"hull": hullCount - 1, "book": 21, "pack": 3, "plate": 80}) {
		t.Fatal(cats)
	}
	count := 0
	for i := -100; i <= 3000; i++ {
		if marketItem(i) {
			count++
		}
	}
	if count != 457 {
		t.Fatal("expected 457 tradable types", count)
	}
	req := lot("dealer", 1, 3, 23800)
	c, _ := previewParcel(t, w, p, req)
	bad := c
	bad.Origin++
	refuseParcel(t, w, p, bad)
	bad = c
	bad.Target = "stale"
	refuseParcel(t, w, p, bad)
	wrong := req
	wrong.Count = 5
	bad = c
	bad.Parcel = &wrong
	refuseParcel(t, w, p, bad)
	refuseParcel(t, w, other, c)
	tradeParcel(t, w, p, req)
	refuseParcel(t, w, p, c)
	closeOut := tradeParcel(t, w, p, lot("ask", 1, 3, 18000))
	if closeOut.Stock[1] != 0 || len(closeOut.Open) != 1 || closeOut.Open[0].Units != 3 || !closeOut.Open[0].Mine {
		t.Fatal("no escrow")
	}
	ticket := closeOut.Result
	t1 := specific("takeAsk", 1, 2, 18000, 0, ticket)
	closedParcel(t, w, p, t1)
	t2 := t1
	t2.Count = 4
	closedParcel(t, w, other, t2)
	old, _ := previewParcel(t, w, p, specific("cancel", 1, 3, 18000, 0, ticket))
	bought := tradeParcel(t, w, other, t1)
	if bought.Stock[1] != 2 || bought.Book[0].Units != 1 || len(bought.Tape) != 1 || bought.Tape[0].Volume != 2 {
		t.Fatal("partial settlement")
	}
	refuseParcel(t, w, p, old)
	if x := seeParts(t, w, p, 1); len(x.Receipts)+len(x.Open)+len(x.Book) != 0 {
		t.Fatal("parcel leaked into equipment")
	}
	w = checkpointPress(t, w, clock)
	p, other = w.registry[p.ID], w.registry[other.ID]
	deps := tradeParcel(t, w, p, specific("cancel", 1, 1, 18000, 0, ticket))
	if deps.Proceeds != 36000 || deps.Stock[1] != 1 || len(deps.Open) != 0 {
		t.Fatal("wrong cancellation balance")
	}
	tradeParcel(t, w, p, lot("settle", 1, 1, 0))
	if p.Credits != 2_000_000-3*23800+36000 {
		t.Fatal("cash conservation", p.Credits)
	}
	tradeParcel(t, w, other, lot("use", 1, 1, 0))
	closedParcel(t, w, other, lot("use", 1, 1, 0))
	w.Command(other.ID, Command{Op: "board", Item: 1})
	closedParcel(t, w, other, lot("pack", 1, 1, 0))
	if other.Active != 1 || other.Berths[0] != 1 || other.Berths[1] != 0 {
		t.Fatal("bad berth", other.Berths)
	}
	w.Command(other.ID, Command{Op: "board", Item: 0})
	if r := tradeParcel(t, w, other, lot("pack", 1, 1, 0)); r.Stock[1] != 2 || other.owns(1) {
		t.Fatal("repackage conservation")
	}
	tradeParcel(t, w, other, lot("load", 1, 1, 0))
	closedParcel(t, w, other, lot("load", 1, 1, 0))
	w = checkpointPress(t, w, clock)
	other = w.registry[other.ID]
	if other.Freight != 80 || other.Crates[1] != 1 {
		t.Fatal("packed volume")
	}
	dest := roleIndex(0, 2)
	dockAt(t, w, other, dest)
	port := dest * SectorCount
	r := tradeParcel(t, w, other, specific("store", 1, 1, 0, port, 0))
	if r.Stock[1] != 1 || other.Freight != 0 || len(r.Assets) != 1 || r.Assets[0] != (remoteParts{0, 1, 1}) {
		t.Fatal("station delivery", r.Assets)
	}
	tradeParcel(t, w, other, specific("use", 1, 1, 0, port, 0))
	dockAt(t, w, other, 0)
	w.Command(other.ID, Command{Op: "board", Item: 1})
	if other.Active != 0 || other.here(1) {
		t.Fatal("moved commissioned hull")
	}
	closedParcel(t, w, other, lot("pack", 1, 1, 0))
	noFitting(t, w, other, purchaseCommand(other, civilianFitting(1, 0)))
	checkpointPress(t, w, clock)
}

func TestParcelPriorityAndRefunds(t *testing.T) {
	w := New()
	now := justiceClock(w)
	a := slotPilot(t, w, "sell-a", 0, 0)
	b := slotPilot(t, w, "sell-b", 0, 0)
	c := slotPilot(t, w, "buyer", 0, 0)
	for _, p := range []*pilot{a, b} {
		tradeParcel(t, w, p, lot("dealer", 2, 3, 38500))
	}
	tradeParcel(t, w, a, lot("ask", 2, 1, 28000))
	tradeParcel(t, w, b, lot("ask", 2, 2, 28000))
	tradeParcel(t, w, a, lot("ask", 2, 2, 26000))
	req := lot("bid", 2, 4, 30000)
	cmd, q := previewParcel(t, w, c, req)
	if q.Left != 0 || len(q.Fills) != 3 || q.Total != 108000 || q.Clear != 12000 || q.Debit != 120000 {
		t.Fatal("sweep", q)
	}
	late := tradeParcel(t, w, b, lot("ask", 2, 1, 23500)).Result
	refuseParcel(t, w, c, cmd)
	tradeParcel(t, w, b, specific("cancel", 2, 1, 23500, 0, late))
	r := tradeParcel(t, w, c, req)
	if r.Stock[2] != 4 || r.Proceeds != 12000 || len(r.Book) != 1 || r.Book[0].Name != b.ship.Name || r.Book[0].Units != 1 {
		t.Fatal("priority", r.Book, r.Proceeds)
	}
	if w.hub.Markets.Investors[a.ID].Proceeds != 80000 || w.hub.Markets.Investors[b.ID].Proceeds != 28000 {
		t.Fatal("seller balances")
	}
	tradeParcel(t, w, c, lot("bid", 2, 4, 10000))
	*now += 3 * 86400
	if r = viewParcel(t, w, c, 2, nil); len(r.Open) != 0 || r.Proceeds != 52000 {
		t.Fatal("expired buy escrow")
	}
	if r = viewParcel(t, w, b, 2, nil); len(r.Book) != 0 || r.Stock[2] != 2 {
		t.Fatal("expired sell escrow")
	}
	checkpointPress(t, w, now)
}

func TestParcelConcurrentBuyers(t *testing.T) {
	w := New()
	clock := justiceClock(w)
	a := slotPilot(t, w, "seller", 0, 0)
	tradeParcel(t, w, a, lot("dealer", 1, 1, 23800))
	id := tradeParcel(t, w, a, lot("ask", 1, 1, 17700)).Result
	var buyers []*pilot
	var commands []Command
	for i := 0; i < 12; i++ {
		b := slotPilot(t, w, fmt.Sprintf("buyer-%d", i), 0, 0)
		buyers = append(buyers, b)
		cmd, _ := previewParcel(t, w, b, specific("takeAsk", 1, 1, 17700, 0, id))
		commands = append(commands, cmd)
	}
	old := w.Capture()
	var wg sync.WaitGroup
	for i, p := range buyers {
		wg.Add(1)
		go func() { defer wg.Done(); w.Command(p.ID, commands[i]) }()
	}
	wg.Wait()
	n := 0
	for _, b := range buyers {
		r := viewParcel(t, w, b, 1, nil)
		if b.Credits != 2_000_000-r.Stock[1]*17700 || r.OpenCount != 0 {
			t.Fatal("buyer balance")
		}
		n += r.Stock[1]
	}
	if n != 1 || viewParcel(t, w, a, 1, nil).Proceeds != 17700 {
		t.Fatal("double sale", n)
	}
	if len(old.ledger.Markets.Venues[0].Orders) != 1 || old.ledger.Markets.Investors[a.ID].Proceeds != 0 {
		t.Fatal("lost snapshot")
	}
	checkpointPress(t, w, clock)
}

func TestParcelFittedShipTransfers(t *testing.T) {
	w := New()
	clock := justiceClock(w)
	a := slotPilot(t, w, "shipyard", 0, 0)
	b := slotPilot(t, w, "pupil", 0, 0)
	a.Ranks[13] = 1
	w.Command(a.ID, Command{Op: "purchase", Item: 1})
	v := civilianFitting(1, 0)
	v.Slots[0], v.Slots[8], v.Slots[16], v.Slots[24] = 23, 77, 1|offline, 47
	fitNow(t, w, a, v)
	if a.Equipment.Paid[1] != v.tangible() {
		t.Fatal("expected tangible ship")
	}
	w.Command(a.ID, Command{Op: "board", Item: 0})
	a.Equipment.Wear[1][8] = 22
	closedParcel(t, w, a, lot("pack", 1, 1, 0))
	closedParcel(t, w, a, lot("offer", 1, 1, 52000))
	a.Equipment.Wear[1][8] = 0
	stock := a.Rack.Stock[2] + a.Rack.Loaded[1]
	a.Paints[1] = 1
	a.Insured = true
	sale := tradeParcel(t, w, a, lot("offer", 1, 1, 52000))
	id := sale.Result
	if len(sale.Offers) != 1 || sale.Offers[0].Code != v.encode() || a.owns(1) || a.Equipment.Ships[1] != "" || a.Rack.Stock[2] != stock || !a.Insured || a.Paints[1] != 0 {
		t.Fatal("fitted escrow", sale.Offers)
	}
	if w.hub.Markets.atPort(a.ID, 0) != (moduleStack{}) {
		t.Fatal("fitted items leaked from escrow")
	}
	accept := specific("accept", 1, 1, 52000, 0, id)
	closedParcel(t, w, a, accept)
	c, _ := previewParcel(t, w, b, accept)
	r := tradeParcel(t, w, a, specific("recall", 1, 1, 52000, 0, id))
	if len(r.Offers) != 0 || len(r.Deeds) != 1 || r.Deeds[0].Price != 0 {
		t.Fatal("cancelled contract")
	}
	refuseParcel(t, w, b, c)
	id = tradeParcel(t, w, a, specific("relist", 1, 1, 50900, 0, id)).Result
	refuseParcel(t, w, b, c)
	w = checkpointPress(t, w, clock)
	a, b = w.registry[a.ID], w.registry[b.ID]
	captured := w.Capture()
	oldState := w.Leave(a.ID)
	buyer := tradeParcel(t, w, b, specific("accept", 1, 1, 50900, 0, id))
	if len(buyer.Deeds) != 1 || buyer.Deeds[0].Price != 0 || buyer.Deeds[0].Code != v.encode() || b.Credits != 2_000_000-50900 || len(buyer.Offers) != 0 {
		t.Fatal("bad title transfer")
	}
	if len(captured.ledger.Markets.Venues[0].Hulls) != 1 || captured.ledger.Markets.Investors[a.ID].deed(id).Price != 50900 {
		t.Fatal("contract snapshot aliased")
	}
	if e := w.Join(a.ID, a.ID, -1, oldState); e != nil {
		t.Fatal(e)
	}
	a = w.registry[a.ID]
	if d := viewParcel(t, w, a, 1, nil); d.Proceeds != 50900 || len(d.Deeds) != 0 {
		t.Fatal("offline contract")
	}
	tradeParcel(t, w, a, lot("settle", 1, 1, 0))
	closedParcel(t, w, b, specific("accept", 1, 1, 50900, 0, id))
	closedParcel(t, w, b, specific("launch", 1, 1, 0, 0, id))
	b.Ranks[13] = 1
	tradeParcel(t, w, b, specific("launch", 1, 1, 0, 0, id))
	if b.Equipment.Paid[1] != v.tangible() || b.Equipment.Ships[1] != v.encode() || b.Rack.Stock[2] != 0 || b.Rack.Loaded[1] != 0 || b.Insured {
		t.Fatal("ship rights leaked")
	}
	w = checkpointPress(t, w, clock)
	b = w.registry[b.ID]
	cmd, q := previewParcel(t, w, b, lot("pack", 1, 1, 0))
	if !reflect.DeepEqual(q.Lost, []int{47}) || !reflect.DeepEqual(q.Returned, []int{23, 77, 1}) {
		t.Fatal("strip invoice", q)
	}
	tradeParcel(t, w, b, lot("pack", 1, 1, 0))
	refuseParcel(t, w, b, cmd)
	parts := w.hub.Markets.atPort(b.ID, 0)
	if parts != (moduleStack{23: 1, 77: 1, 1: 1}) || b.owns(1) {
		t.Fatal("lost rig or duplicate item", parts)
	}
	checkpointPress(t, w, clock)
}
func TestParcelFittedExpiryAndStorage(t *testing.T) {
	w := New()
	now := justiceClock(w)
	a := slotPilot(t, w, "hangar", 0, 0)
	w.Command(a.ID, Command{Op: "purchase", Item: 2})
	id := tradeParcel(t, w, a, lot("offer", 2, 1, 31900)).Result
	*now += 3 * 86400
	r := viewParcel(t, w, a, 2, nil)
	if len(r.Offers) != 0 || r.Deeds[0].Expires != 0 || r.Deeds[0].ID != id {
		t.Fatal("expired contract")
	}
	tradeParcel(t, w, a, specific("strip", 2, 1, 0, 0, id))
	closedParcel(t, w, a, specific("strip", 2, 1, 0, 0, id))
	if viewParcel(t, w, a, 2, nil).Stock[2] != 1 {
		t.Fatal("expired ship lost")
	}
	checkpointPress(t, w, now)
}
func TestParcelBooksAndPacks(t *testing.T) {
	w := New()
	clock := justiceClock(w)
	a := slotPilot(t, w, "library", 0, 0)
	b := slotPilot(t, w, "reader", 0, 0)
	i, k := 4, bookKey+4
	w.Command(a.ID, Command{Op: "book", Mode: "buy", Item: i, Price: a.bookPrice(i, false), Ref: a.Books.Order + 1, Origin: 1})
	if a.Books.Depots[0][i] != 1 {
		t.Fatal("missing book", a.notices)
	}
	d := tradeParcel(t, w, b, lot("bid", k, 2, 380))
	ticket := d.Result
	resp := tradeParcel(t, w, a, specific("takeBid", k, 1, 380, 0, ticket))
	if resp.Proceeds != 380 || len(a.Books.Depots) != 0 || resp.Stock[k] != 0 {
		t.Fatal("sold book twice")
	}
	r := tradeParcel(t, w, b, lot("use", k, 1, 0))
	if r.Stock[k] != 0 || b.Books.Depots[0][i] != 1 {
		t.Fatal("book transfer")
	}
	tradeParcel(t, w, b, lot("pack", k, 1, 0))
	tradeParcel(t, w, b, lot("use", k, 1, 0))
	w.Command(b.ID, Command{Op: "book", Mode: "depot", Item: i, Ref: b.Books.Order + 1, Origin: 1})
	if !b.injected(i) || len(b.Books.Depots) != 0 {
		t.Fatal("injection failed", b.notices)
	}
	closedParcel(t, w, b, lot("ask", k, 1, 300))
	closedParcel(t, w, b, lot("pack", k, 1, 0))
	k = packKey + 2
	tradeParcel(t, w, a, lot("dealer", k, 2, 420))
	closedParcel(t, w, a, lot("use", k, 1, 0))
	v := stockFit()
	v.Slots[0] = 23
	fitNow(t, w, a, v)
	old := a.Rack.Stock[2]
	tradeParcel(t, w, a, lot("use", k, 2, 0))
	if a.Rack.Stock[2] != old+16 {
		t.Fatal("lost supply units")
	}
	tradeParcel(t, w, a, lot("pack", k, 2, 0))
	if a.Rack.Stock[2] != old {
		t.Fatal("extra supply units")
	}
	closedParcel(t, w, a, lot("pack", k, old/8+1, 0))
	checkpointPress(t, w, clock)
}
func TestParcelUnusedOriginal(t *testing.T) {
	w := New()
	clock := justiceClock(w)
	a := slotPilot(t, w, "maker", 0, 0)
	b := slotPilot(t, w, "maker2", 0, 0)
	k, i := plateKey+77, 77
	first := signPressTest(t, w, a, pressRequest{Action: "buy", Item: i}).Result
	if !w.hub.Markets.prints(a.ID).sheet(first).Sealed {
		t.Fatal("unsigned original")
	}
	tradeParcel(t, w, a, lot("pack", k, 1, 0))
	if w.hub.Markets.prints(a.ID).sheet(first) != nil {
		t.Fatal("duplicate original")
	}
	id := tradeParcel(t, w, a, lot("ask", k, 1, 2600)).Result
	tradeParcel(t, w, b, specific("takeAsk", k, 1, 2600, 0, id))
	tradeParcel(t, w, b, lot("use", k, 1, 0))
	w = checkpointPress(t, w, clock)
	b = w.registry[b.ID]
	sheet := w.hub.Markets.prints(b.ID).Blueprints[0]
	if !sheet.Sealed || sheet.ID == first || sheet.ME != 0 || sheet.TE != 0 || sheet.Runs != 0 {
		t.Fatal("invalid original")
	}
	job := signPressTest(t, w, b, pressRequest{Action: "copy", Item: i, Plate: sheet.ID, Count: 2})
	if job.Ledger.sheet(sheet.ID).Sealed {
		t.Fatal("used original remains marketable")
	}
	closedParcel(t, w, b, lot("pack", k, 1, 0))
	*clock = job.Ledger.Jobs[0].End
	copied := signPressTest(t, w, b, printJobEnd(job.Ledger.Jobs[0]))
	if len(copied.Ledger.Blueprints) != 2 || copied.Ledger.sheet(copied.Result).Sealed || copied.Ledger.sheet(sheet.ID).ME != 0 {
		t.Fatal("bad copy")
	}
	closedParcel(t, w, b, lot("pack", k, 1, 0))
	closedParcel(t, w, b, lot("ask", k, 1, 500))
	checkpointPress(t, w, clock)
}

func TestParcelRegionalAndManufacturing(t *testing.T) {
	w := New()
	clock := justiceClock(w)
	port := roleIndex(0, 2) * SectorCount
	a := slotPilot(t, w, "foundry", 0, port/SectorCount)
	b := slotPilot(t, w, "remote", 0, 0)
	a.Level = 10
	a.setStats()
	a.restore()
	w.Command(a.ID, Command{Op: "purchase", Item: 1})
	for id, n := range codex.Recipes[12].Inputs {
		a.adjust(id, n*2)
	}
	w.Command(a.ID, Command{Op: "produce", Item: 12, Mode: "packed", Value: 2})
	if len(a.Jobs) != 1 || !a.Jobs[0].Physical || a.Jobs[0].Count != 2 {
		t.Fatal("no packaged job", a.notices)
	}
	j := a.Jobs[0]
	w = checkpointPress(t, w, clock)
	a, b = w.registry[a.ID], w.registry[b.ID]
	*clock = j.End
	w.Command(a.ID, Command{Op: "collect", Ref: j.ID})
	w.Command(a.ID, Command{Op: "collect", Ref: j.ID})
	if len(a.Jobs) != 0 || viewParcel(t, w, a, 1, nil).Stock[1] != 2 || !a.owns(1) {
		t.Fatal("batch delivery", a.notices)
	}
	id := tradeParcel(t, w, a, specific("ask", 1, 2, 21000, port, 0)).Result
	r := viewParcel(t, w, b, 1, nil)
	if r.Asks[1] != 21000 || r.Book[0].Sector != port {
		t.Fatal("regional book")
	}
	closedParcel(t, w, b, specific("takeAsk", 1, 1, 21000, 0, id))
	closedParcel(t, w, b, specific("takeBid", 1, 1, 21000, port, id))
	r = tradeParcel(t, w, b, specific("takeAsk", 1, 1, 21000, port, id))
	if r.Stock[1] != 0 || len(r.Assets) != 1 || r.Assets[0] != (remoteParts{port, 1, 1}) {
		t.Fatal("teleport")
	}
	closedParcel(t, w, b, lot("use", 1, 1, 0))
	dockAt(t, w, b, port/SectorCount)
	tradeParcel(t, w, b, specific("use", 1, 1, 0, port, 0))
	for i, v := range geo.Stars {
		if v.Region != geo.Stars[0].Region {
			far := slotPilot(t, w, "distant", i, 0)
			if len(viewParcel(t, w, far, 1, nil).Book) != 0 {
				t.Fatal("wrong region")
			}
			closedParcel(t, w, far, specific("takeAsk", 1, 1, 21000, port, id))
			break
		}
	}
	checkpointPress(t, w, clock)
}
func TestParcelBadSavesAndRequests(t *testing.T) {
	w := New()
	justiceClock(w)
	a := slotPilot(t, w, "customs", 0, 0)
	for _, key := range []int{-1 << 63, -1, 0, 8, 9, 39, 40, 41, 46, 99, 100, 121, 225, 1 << 62} {
		closedParcel(t, w, a, lot("dealer", key, 1, 100))
	}
	for _, r := range []parcelRequest{lot("dealer", 7, 1, 325000), lot("ask", 1, -1, 10), lot("ask", 1, 1, 1<<62), lot("deal", 1, 1, 1), lot("dealer", 1, 1, 1), lot("dealer", 1, 10001, 23800), lot("load", 1, 0, 1), lot("takeAsk", 1, 1, 1), specific("bid", 1, 1, 1, 1<<62, 0), specific("bid", 1, 1, 1, -1, 0), lot("settle", 1, 1, 0), lot("strip", 1, 1, 0)} {
		closedParcel(t, w, a, r)
	}
	tradeParcel(t, w, a, lot("dealer", 1, 1, 23800))
	h := &w.hub
	acc := h.Markets.account(a.ID)
	bad := func() {
		t.Helper()
		if h.ledger.validate(h.names) == nil {
			t.Fatal("accepted invalid custody")
		}
	}
	acc.at(0).Parcels[9] = 1
	bad()
	acc.at(0).Parcels[9] = 0
	acc.at(0).Parcels[1] = -1
	bad()
	acc.at(0).Parcels[1] = 1
	acc.Deeds = []shipDeed{{h.next(), 0, "invalid", 0, 0}}
	bad()
	acc.Deeds = nil
	a.Crates[0] = 1
	if a.career.valid() {
		t.Fatal("invalid crate")
	}
	a.Crates[0] = 0
	a.Berths[0] = 1
	if a.career.valid() {
		t.Fatal("active hull at two ports")
	}
	a.Berths[0] = 0
	a.Berths[1] = 1
	if a.career.valid() {
		t.Fatal("missing hull")
	}
	a.Berths[1] = 0
	v := h.Markets.mutableVenue(0, w.now())
	v.Hulls = []offerIndex{{a.ID, h.next()}}
	bad()
	v.Hulls = nil
	tradeParcel(t, w, a, lot("use", 1, 1, 0))
	id := tradeParcel(t, w, a, lot("offer", 1, 1, 20000)).Result
	acc = h.Markets.account(a.ID)
	acc.deed(id).Price = 0
	bad()
	acc.deed(id).Price = 20000
	v = h.Markets.mutableVenue(0, w.now())
	v.Hulls = append(v.Hulls, v.Hulls[0])
	bad()
	v.Hulls = v.Hulls[:1]
	acc.deed(id).Port = -1
	bad()
}
