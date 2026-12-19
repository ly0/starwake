package sim

import (
	"bufio"
	"bytes"
	"encoding/json"
	"reflect"
	"sync"
	"testing"
)

func readPress(t *testing.T, w *World, p *pilot, r *pressRequest) pressReport {
	t.Helper()
	raw := w.Details(p.ID, Command{Mode: "press", Press: r})
	var out pressReport
	if e := json.Unmarshal(raw, &out); e != nil || out.Type != "press" || out.Ledger == nil {
		t.Fatal("bad press report", e, string(raw))
	}
	if bytes.Contains(raw, []byte(`"won"`)) {
		t.Fatal("leaked invention result")
	}
	return out
}
func bidPress(t *testing.T, w *World, p *pilot, r pressRequest) (Command, pressQuote) {
	t.Helper()
	m := readPress(t, w, p, &r)
	if m.Quote == nil || m.Quote.Blocked != "" || m.Quote.Key == "" {
		t.Fatalf("blocked %+v %+v", r, m.Quote)
	}
	return Command{Op: "press", Origin: m.Port + 1, Ref: m.Ledger.Ref + 1, Target: m.Quote.Key, Press: &r}, *m.Quote
}
func signPressTest(t *testing.T, w *World, p *pilot, r pressRequest) pressReport {
	t.Helper()
	c, q := bidPress(t, w, p, r)
	cash := p.Credits
	var out pressReport
	raw := w.Command(p.ID, c)
	if err := json.Unmarshal(raw, &out); err != nil || out.Done != r.Action || out.Ledger.Ref != c.Ref || p.Credits != cash-q.Cost || p.room() < 0 || !p.validEquipment() {
		t.Fatalf("invalid commit %+v %d %v %s", r, q.Cost, err, raw)
	}
	if err := w.hub.ledger.validate(w.hub.names); err != nil {
		t.Fatal("print ledger", err, r, out)
	}
	return out
}
func deniedPress(t *testing.T, w *World, p *pilot, c Command) {
	t.Helper()
	before, ba := w.Checkpoint()
	var m pressReport
	if err := json.Unmarshal(w.Command(p.ID, c), &m); err != nil || m.Done != "" || m.Message == "" {
		t.Fatal("accepted invalid order", c, m, err)
	}
	after, aa := w.Checkpoint()
	if !reflect.DeepEqual(before, after) || !bytes.Equal(ba, aa) {
		t.Fatal("rejected order mutated world", c)
	}
}
func closedPress(t *testing.T, w *World, p *pilot, r pressRequest) {
	t.Helper()
	m := readPress(t, w, p, &r)
	if m.Quote == nil || m.Quote.Blocked == "" || m.Quote.Key != "" {
		t.Fatal("should be blocked", r, m.Quote)
	}
	deniedPress(t, w, p, Command{Op: "press", Press: &r, Origin: m.Port + 1, Ref: m.Ledger.Ref + 1})
}
func printJobEnd(j printJob) pressRequest {
	return pressRequest{Action: "deliver", Plate: j.Plate, Item: j.Item, Job: j.ID}
}
func runPress(t *testing.T, w *World, p *pilot, r pressRequest, clock *int64) pressReport {
	t.Helper()
	start := signPressTest(t, w, p, r)
	j := start.Ledger.Jobs[len(start.Ledger.Jobs)-1]
	*clock = j.End
	return signPressTest(t, w, p, printJobEnd(j))
}
func checkpointPress(t *testing.T, w *World, clock *int64) *World {
	t.Helper()
	saves, ledger := w.Checkpoint()
	var b bytes.Buffer
	dst := bufio.NewWriter(&b)
	if err := w.Capture().WriteWorld(dst); err != nil {
		t.Fatal(err)
	}
	if err := dst.Flush(); err != nil || !bytes.Equal(ledger, b.Bytes()) {
		t.Fatal("streamed ledger mismatch", err)
	}
	n := New()
	n.now = func() int64 { return *clock }
	n.millis = func() int64 { return *clock * 1000 }
	if e := n.Restore(ledger, w.hub.names); e != nil {
		t.Fatal(e)
	}
	for id, row := range saves {
		if e := n.Join(id, w.hub.names[id], -1, row); e != nil {
			t.Fatal("reload", e)
		}
	}
	return n
}

func TestPressOriginalCopyAndProduction(t *testing.T) {
	w, p := fittingDock(t)
	clock := justiceClock(w)
	fitNow(t, w, p, stockFit())
	id := signPressTest(t, w, p, pressRequest{Action: "buy", Item: 77}).Result
	if p.Credits != 28500-3500 {
		t.Fatal(p.Credits)
	}
	q := pressRequest{Action: "me", Item: 77, Plate: id, Count: 10}
	c, _ := bidPress(t, w, p, q)
	bad := c
	bad.Origin++
	deniedPress(t, w, p, bad)
	bad = c
	bad.Target = "outdated"
	deniedPress(t, w, p, bad)
	start := signPressTest(t, w, p, q)
	deniedPress(t, w, p, c)
	j := start.Ledger.Jobs[0]
	closedPress(t, w, p, printJobEnd(j))
	closedPress(t, w, p, pressRequest{Action: "pack", Item: 77, Plate: id})
	w = checkpointPress(t, w, clock)
	p = w.registry[p.ID]
	*clock = j.End
	signPressTest(t, w, p, printJobEnd(j))
	closedPress(t, w, p, printJobEnd(j))
	closedPress(t, w, p, pressRequest{Action: "me", Item: 77, Plate: id, Count: 1})
	q.Action = "te"
	runPress(t, w, p, q, clock)
	q.Action, q.Count = "copy", 5
	cp := runPress(t, w, p, q, clock)
	copyID := cp.Result
	b := cp.Ledger.sheet(copyID)
	if copyID == id || b.ME != 10 || b.TE != 20 || b.Runs != 5 {
		t.Fatal("incorrect copy", b)
	}
	q.Plate = copyID
	for _, act := range []string{"me", "te", "copy"} {
		q.Action = act
		closedPress(t, w, p, q)
	}
	q.Action = "make"
	q.Count = 6
	closedPress(t, w, p, q)
	q.Count = 5
	closedPress(t, w, p, q)
	q.Purchase = true
	c, preview := bidPress(t, w, p, q)
	if len(preview.Lines) != 3 || preview.Lines[0].Need != 45 || preview.Lines[1].Need != 9 || preview.Lines[2].Need != 5 || preview.Seconds != 52 {
		t.Fatal("wrong ME, TE or rounding", preview)
	}
	p.Cargo = 1
	q.Cargo = true
	c.Press = &q
	deniedPress(t, w, p, c)
	p.ship.Units = 1
	p.ship.Offer = 155
	if _, q := bidPress(t, w, p, q); q.Lines[0].Held != 0 {
		t.Fatal("used reserved ore")
	}
	a := w.hub.Markets.account(p.ID)
	a.at(0).Items[0] = 27
	a.at(0).Items[2] = 18
	p.adjust(1, 6)
	q.Cargo = true
	_, preview = bidPress(t, w, p, q)
	if preview.Lines[0].Stored != 27 || preview.Lines[0].Local != 18 || preview.Lines[1].Held != 6 || preview.Lines[1].Local != 3 || preview.Lines[2].Stored != 5 {
		t.Fatal("incorrect sources", preview)
	}
	before := p.Credits
	result := runPress(t, w, p, q, clock)
	if p.Credits != before-preview.Cost || p.localParts()[77] != 5 || p.Freight != 0 || p.Cargo != 1 || p.History.Produced != 5 || result.Ledger.sheet(copyID) != nil || result.Ledger.sheet(id) == nil || w.hub.Markets.Investors[p.ID].at(0).Items[2] != 13 {
		t.Fatal("quantity, cost or ownership", result)
	}
	q.Count = 1
	closedPress(t, w, p, q)
	v := stockFit()
	v.Slots[8] = 77
	noFitting(t, w, p, purchaseCommand(p, v))
	p.Ranks[13] = 1
	fitNow(t, w, p, v)
	if p.localParts()[77] != 4 {
		t.Fatal("real fit did not consume part")
	}
	w = checkpointPress(t, w, clock)
	if w.registry[p.ID].localParts()[77] != 4 || w.hub.Markets.prints(p.ID).sheet(id).ME != 10 {
		t.Fatal("physical stock or original lost")
	}
}
func TestPressMarketCustody(t *testing.T) {
	w := New()
	clock := justiceClock(w)
	a := slotPilot(t, w, "artisan", 0, 0)
	b := slotPilot(t, w, "broker", 0, 0)
	c := slotPilot(t, w, "competitor", 0, 0)
	r := pressRequest{Action: "buy", Item: 83}
	id := signPressTest(t, w, a, r).Result
	r.Plate, r.Action, r.Count = id, "me", 6
	runPress(t, w, a, r, clock)
	r.Action, r.Count = "copy", 8
	copyID := runPress(t, w, a, r, clock).Result
	r.Action, r.Plate, r.Price = "list", copyID, 1642
	listed := signPressTest(t, w, a, r)
	offer := listed.Ledger.sheet(copyID).Offer
	if offer == 0 {
		t.Fatal("missing sale")
	}
	closedPress(t, w, a, pressRequest{Action: "make", Plate: copyID, Item: 83, Count: 1, Purchase: true})
	buy := pressRequest{Action: "acquire", Item: 83, Plate: copyID, Offer: offer}
	closedPress(t, w, a, buy)
	ca, _ := bidPress(t, w, b, buy)
	cc, _ := bidPress(t, w, c, buy)
	snap := w.Freeze()
	rows, old := w.Checkpoint()
	var got [2]pressReport
	var wg sync.WaitGroup
	for i, entry := range []struct {
		p *pilot
		c Command
	}{{b, ca}, {c, cc}} {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if json.Unmarshal(w.Command(entry.p.ID, entry.c), &got[i]) != nil {
				t.Error("bad transaction reply")
			}
		}()
	}
	wg.Wait()
	r2, newLedger := snap()
	if !bytes.Equal(old, newLedger) || !reflect.DeepEqual(rows, r2) {
		t.Fatal("sale modified a frozen save")
	}
	if (got[0].Done == "acquire") == (got[1].Done == "acquire") {
		t.Fatal("did not settle exactly once")
	}
	if got[0].Done == "" {
		b, c = c, b
	}
	sale := w.hub.Markets.Investors[a.ID]
	bp := w.hub.Markets.prints(b.ID).sheet(copyID)
	if sale.Proceeds != 1642 || b.Credits != 2000000-1642 || c.Credits != 2000000 || bp.ME != 6 || bp.Runs != 8 || bp.Offer != 0 || sale.Press.sheet(copyID) != nil {
		t.Fatal("bad custody", bp, sale)
	}
	w.Command(a.ID, Command{Op: "settle"})
	if sale = w.hub.Markets.Investors[a.ID]; sale.Proceeds != 0 {
		t.Fatal("proceeds not collected")
	}
	r.Plate = id
	out := signPressTest(t, w, a, r)
	buy.Plate, buy.Offer = id, out.Ledger.sheet(id).Offer
	stale, _ := bidPress(t, w, c, buy)
	*clock += 7 * 86400
	deniedPress(t, w, c, stale)
	if len(readPress(t, w, c, nil).Offers) > 0 {
		t.Fatal("expired listing visible")
	}
	run := signPressTest(t, w, b, pressRequest{Action: "list", Plate: copyID, Item: 83, Price: 1234})
	if w.hub.Markets.prints(a.ID).sheet(id).Offer != 0 {
		t.Fatal("expired original locked")
	}
	signPressTest(t, w, b, pressRequest{Action: "cancel", Plate: copyID, Item: 83, Offer: run.Ledger.sheet(copyID).Offer})
	signPressTest(t, w, b, pressRequest{Action: "pack", Plate: copyID, Item: 83})
	if b.Freight != 1 {
		t.Fatal("capacity not reserved")
	}
	w = checkpointPress(t, w, clock)
	b = w.registry[b.ID]
	if b.Freight != 1 || b.printCargo != 1 {
		t.Fatal("missing cargo on rejoin")
	}
	// Rejoin at another valid station through the same profile loader.
	var s profile
	if e := json.Unmarshal(w.Leave(b.ID), &s); e != nil {
		t.Fatal(e)
	}
	s.Sector, s.Orbit = 1, 0
	if e := w.Join(b.ID, "broker", 1, s.encode()); e != nil {
		t.Fatal(e)
	}
	b = w.registry[b.ID]
	signPressTest(t, w, b, pressRequest{Action: "store", Plate: copyID, Item: 83})
	if b.Freight != 0 || w.hub.Markets.prints(b.ID).sheet(copyID).Port != 1 {
		t.Fatal("wrong handoff")
	}
	signPressTest(t, w, b, pressRequest{Action: "retire", Plate: copyID, Item: 83})
	if w.hub.Markets.prints(b.ID).sheet(copyID) != nil {
		t.Fatal("retired blueprint survived")
	}
}

func TestPressAllModels(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "independent", 0, 0)
	p.Credits = 2_000_000_000
	for i := range p.Ranks {
		p.Ranks[i] = 5
	}
	for k := range p.Equipment.Loyalty {
		p.Equipment.Loyalty[k] = 8000
	}
	p.setStats()
	total, original, adapted, invented, issued := 0, 0, 0, 0, 0
	ids := map[int]int64{}
	for i, r := range codex.PressPlans {
		if r == nil {
			closedPress(t, w, p, pressRequest{Action: "buy", Item: i})
			continue
		}
		total++
		req := pressRequest{Item: i}
		switch r.Source {
		case "original":
			original++
			req.Action = "buy"
			ids[i] = signPressTest(t, w, p, req).Result
		case "loyalty":
			issued++
			req.Action = "redeem"
			issuer := codex.Hardware[i].Corp - 1
			points := p.Equipment.Loyalty
			ids[i] = signPressTest(t, w, p, req).Result
			points[issuer] -= r.LP
			if p.Equipment.Loyalty != points {
				t.Fatal("wrong issuer")
			}
		case "adaptation", "invention":
			in := runPress(t, w, p, pressRequest{Action: "copy", Item: r.Base, Plate: ids[r.Base], Count: 1}, now).Result
			req.Plate, req.Action, req.Purchase, req.Count = in, "adapt", true, 1
			if r.Source == "invention" {
				invented++
				req.Action, req.Stabilize, req.Cargo = "invent", true, true
				p.adjust(starKey, 1)
				_, q := bidPress(t, w, p, req)
				if q.Chance != 100 || q.Lines[len(q.Lines)-1].Held != 1 {
					t.Fatal(q)
				}
			} else {
				adapted++
			}
			result := runPress(t, w, p, req, now)
			ids[i] = result.Result
			if result.Ledger.sheet(in) != nil {
				t.Fatal("single run copy not consumed")
			}
		}
		b := w.hub.Markets.prints(p.ID).sheet(ids[i])
		if b == nil || b.Runs != r.Runs || b.Item != i {
			t.Fatal("missing drawing", i, b)
		}
		craft := pressRequest{Action: "make", Item: i, Plate: b.ID, Count: 1, Purchase: true}
		before := p.localParts()
		if r.Skill > 0 {
			old := p.Ranks[7]
			p.Ranks[7] = r.Skill - 1
			closedPress(t, w, p, craft)
			p.Ranks[7] = old
		}
		_, quote := bidPress(t, w, p, craft)
		if quote.Cost < quote.Fee || quote.Fee != r.Fee {
			t.Fatal(quote)
		}
		runPress(t, w, p, craft, now)
		if r.Base > 0 && before[r.Base] > 0 {
			before[r.Base]--
		}
		before[i]++
		if before != p.localParts() {
			t.Fatal("wrong stock change", i)
		}
		if r.Runs > 0 && w.hub.Markets.prints(p.ID).sheet(ids[i]).Runs != r.Runs-1 {
			t.Fatal("run not consumed")
		}
		*now += 1200
	}
	if total != 120 || original != 80 || issued != 16 || invented != 8 || adapted != 16 || p.History.Produced != 120 {
		t.Fatal("unexpected coverage", total, original, issued, invented, adapted)
	}
	w = checkpointPress(t, w, now)
	if len(w.hub.Markets.prints(p.ID).Blueprints) != total {
		t.Fatal("custody lost")
	}
}
func TestPressInventionFailureAndOfflineContracts(t *testing.T) {
	w := New()
	now := justiceClock(w)
	a := slotPilot(t, w, "publisher", 0, 0)
	b := slotPilot(t, w, "designer", 0, 0)
	id := signPressTest(t, w, a, pressRequest{Action: "buy", Item: 77}).Result
	copy := runPress(t, w, a, pressRequest{Action: "copy", Item: 77, Plate: id, Count: 2}, now).Result
	offer := signPressTest(t, w, a, pressRequest{Action: "list", Item: 77, Plate: copy, Price: 560}).Ledger.sheet(copy).Offer
	saved := w.Leave(a.ID)
	w = checkpointPress(t, w, now)
	b = w.registry[b.ID]
	result := signPressTest(t, w, b, pressRequest{Action: "acquire", Item: 77, Plate: copy, Offer: offer})
	if result.Result != copy || w.hub.Markets.Investors[a.ID].Proceeds != 560 {
		t.Fatal("offline contract did not clear")
	}
	if err := w.Join(a.ID, a.ID, 0, saved); err != nil {
		t.Fatal(err)
	}
	if m := readPress(t, w, w.registry[a.ID], nil); m.Ledger.sheet(copy) != nil || m.Ledger.Log[len(m.Ledger.Log)-1].Mode != "sold" {
		t.Fatal("seller did not see settlement")
	}
	req := pressRequest{Item: 80, Action: "invent", Count: 1, Plate: copy, Purchase: true}
	closedPress(t, w, b, req)
	b.Ranks[7], b.Ranks[8] = 1, 1
	req.Stabilize = true
	closedPress(t, w, b, req)
	req.Stabilize = false
	for k := 0; k < 2; k++ {
		start := signPressTest(t, w, b, req)
		j := start.Ledger.Jobs[0]
		if j.Chance != 59 || j.Won {
			t.Fatal("incorrect public chance or leaked outcome")
		}
		// Force both outcomes at the persistence boundary without altering RNG
		// or making delivery, preview, or repeat submits draw another number.
		w.hub.Markets.account(b.ID).Press.Jobs[0].Won = k == 1
		for times := 0; times < 2; times++ {
			w = checkpointPress(t, w, now)
			b = w.registry[b.ID]
			if readPress(t, w, b, nil).Ledger.Jobs[0].Won || bytes.Contains(w.Details(b.ID, Command{}), []byte(`"won"`)) {
				t.Fatal("outcome visible before completion")
			}
		}
		*now = j.End
		out := signPressTest(t, w, b, printJobEnd(j))
		closedPress(t, w, b, printJobEnd(j))
		if k == 0 {
			if out.Ledger.sheet(copy).Runs != 1 || out.Ledger.Log[len(out.Ledger.Log)-1].Mode != "lost" || len(out.Ledger.Blueprints) != 1 {
				t.Fatal("failed job not debited", out)
			}
		} else {
			s := out.Ledger.sheet(out.Result)
			if s.Item != 80 || s.Runs != 10 || s.ME != 2 || s.TE != 4 || out.Ledger.sheet(copy) != nil {
				t.Fatal("bad invented copy", s)
			}
		}
	}
}
func TestPressSupplyOrdersAndReplay(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "maker", 0, 0)
	a := slotPilot(t, w, "farmer", 0, 0)
	b := slotPilot(t, w, "miner", 0, 0)
	id := signPressTest(t, w, p, pressRequest{Action: "buy", Item: 77}).Result
	req := pressRequest{Item: 77, Action: "make", Count: 2, Plate: id, Purchase: true}
	for _, x := range []*pilot{a, b, p} {
		x.adjust(ore, 15)
		w.Command(x.ID, Command{Op: "order", Mode: "sell", Item: ore, Value: 15, Price: 92})
	}
	draft, q := bidPress(t, w, p, req)
	if q.Lines[0].Peer != 20 || q.Lines[0].Local != 0 || q.Lines[0].Cost != 1840 {
		t.Fatal("did not match", q)
	}
	// Same aggregate price, different escrow. A different order must be
	// re-confirmed even if both orders would cost the buyer exactly the same.
	v := w.hub.Markets.Venues[0]
	var first int64
	for _, o := range v.Orders {
		if o.Owner == a.ID {
			first = o.ID
		}
	}
	w.Command(a.ID, Command{Op: "cancel", Ref: first})
	w.Command(a.ID, Command{Op: "warehouse", Mode: "withdraw", Item: ore, Value: 15})
	w.Command(a.ID, Command{Op: "order", Mode: "sell", Item: ore, Value: 15, Price: 92})
	deniedPress(t, w, p, draft)
	newDraft, q2 := bidPress(t, w, p, req)
	if q.Cost != q2.Cost || newDraft.Target == draft.Target {
		t.Fatal("relisting did not replace the order at the same cost")
	}
	seller := w.hub.Markets.account(b.ID)
	seller.Proceeds = maxExcess - 50
	deniedPress(t, w, p, newDraft)
	w.hub.Markets.account(b.ID).Proceeds = 0
	start := signPressTest(t, w, p, req)
	if w.hub.Markets.Investors[a.ID].Proceeds != 460 || w.hub.Markets.Investors[b.ID].Proceeds != 1380 || w.hub.Markets.Investors[p.ID].Proceeds != 0 {
		t.Fatal("wrong seller or self fill")
	}
	deniedPress(t, w, p, newDraft)
	j := start.Ledger.Jobs[0]
	*now = j.End
	w.hub.Markets.account(p.ID).at(0).Parts[77] = maxDeposit - 1
	closedPress(t, w, p, printJobEnd(j))
	w.hub.Markets.account(p.ID).at(0).Parts[77] = 0
	signPressTest(t, w, p, printJobEnd(j))
}
func TestPressLineLimitsAndInvalidProfiles(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "pilot", 0, 0)
	p.Credits = 1_000_000
	var ids []int64
	for i := 0; i < 6; i++ {
		ids = append(ids, signPressTest(t, w, p, pressRequest{Action: "buy", Item: 77}).Result)
	}
	m := pressRequest{Action: "make", Item: 77, Count: 1, Purchase: true}
	for i := 0; i < 3; i++ {
		m.Plate = ids[i]
		signPressTest(t, w, p, m)
	}
	m.Plate = ids[3]
	closedPress(t, w, p, m)
	p.Cargo = 90
	w.Command(p.ID, Command{Op: "produce", Value: 1})
	if len(p.Jobs) != 0 {
		t.Fatal("legacy production bypassed common limit")
	}
	m.Action = "te"
	for i := 3; i < 5; i++ {
		m.Plate = ids[i]
		signPressTest(t, w, p, m)
	}
	m.Plate = ids[5]
	closedPress(t, w, p, m)
	for _, r := range []pressRequest{
		{Action: "buy", Item: -1}, {Action: "buy", Item: hardwareCount}, {Action: "buy", Item: 80},
		{Action: "redeem", Item: 77}, {Action: "redeem", Item: 81},
		{Action: "list", Plate: ids[5], Item: 77, Price: 1000001},
		{Action: "copy", Plate: ids[5], Item: 77, Count: 26},
		{Action: "acquire", Plate: ids[5], Item: 77, Offer: 1},
		{Action: "store", Plate: ids[5], Item: 77},
		{Action: "unknown", Plate: ids[5], Item: 77},
	} {
		closedPress(t, w, p, r)
	}
	w = checkpointPress(t, w, now)
	_, raw := w.Checkpoint()
	for i, mut := range []func(*printStore){
		func(d *printStore) { d.Blueprints[0].TE = 3 },
		func(d *printStore) { d.Jobs[0].Plate = d.Jobs[1].Plate },
		func(d *printStore) { d.Blueprints[0].Runs = 26 },
		func(d *printStore) { d.Jobs[0].Item = hardwareCount },
		func(d *printStore) { d.Jobs[0].Won = true },
		func(d *printStore) { d.Jobs[0].Inputs[0].Cost++ },
		func(d *printStore) { d.Jobs[0].Inputs[0].Stored-- },
		func(d *printStore) { d.Jobs[0].Inputs[1].Item = d.Jobs[0].Inputs[0].Item },
		func(d *printStore) { d.Jobs[0].Inputs[1].Need++ },
		func(d *printStore) { d.Jobs[0].Inputs = nil },
		func(d *printStore) { d.Jobs[0].Paid++ },
		func(d *printStore) { d.Blueprints[0].Ask = 1300 },
		func(d *printStore) { d.Blueprints[0].ID = d.Jobs[0].ID },
		func(d *printStore) { d.Blueprints[0].Port = printHold },
		func(d *printStore) { d.Blueprints[0].Item = 14 },
		func(d *printStore) { d.Jobs[0].End = d.Jobs[0].Start },
	} {
		var broken ledger
		if e := json.Unmarshal(raw, &broken); e != nil {
			t.Fatal(e)
		}
		mut(broken.Markets.prints(p.ID))
		if e := New().Restore(broken.encode(), w.hub.names); e == nil {
			t.Fatal("accepted invalid archive", i)
		}
	}
}

func TestPressFinishedCounter(t *testing.T) {
	w := New()
	now := justiceClock(w)
	a := slotPilot(t, w, "shopper", 0, 0)
	b := slotPilot(t, w, "inventor", 0, 0)
	c := slotPilot(t, w, "competitor", 0, 0)
	sheet := signPressTest(t, w, a, pressRequest{Action: "buy", Item: 77}).Result
	order := pressRequest{Action: "make", Item: 77, Count: 2, Plate: sheet, Cargo: true, Purchase: true}
	first := readPress(t, w, a, &order)
	if first.Compare == nil || first.Compare.Inputs != 4460 || first.Compare.Fee != 260 || first.Compare.Finished.Total != 5300 || first.Quote.Cost != 4720 {
		t.Fatalf("empty stock %+v", first.Compare)
	}
	a.Cargo = 20
	a.adjust(1, 4)
	a.adjust(2, 2)
	commit, q := bidPress(t, w, a, order)
	if q.Cost != 260 {
		t.Fatal(q)
	}
	// Cheap and expensive player offers, a low self order and the supplier.
	postEquipment(t, w, a, 77, 1, 25)
	postEquipment(t, w, b, 77, 1, 1800)
	postEquipment(t, w, c, 77, 1, 2800)
	prev, raw := w.Checkpoint()
	next := readPress(t, w, a, &order)
	after, state := w.Checkpoint()
	if !bytes.Equal(raw, state) || !bytes.Equal(prev[a.ID], after[a.ID]) {
		t.Fatal("comparing prices changed custody")
	}
	if next.Quote.Cost != 260 || next.Quote.Key != commit.Target || next.Compare.Inputs != 4460 || next.Compare.Finished.Total != 4450 {
		t.Fatalf("cash or replacement %+v", next.Compare)
	}
	counter := func(item, n int) *supplyQuote {
		var d partLedger
		bits := w.Details(a.ID, Command{Mode: "parts", Item: item, Slot: n})
		if err := json.Unmarshal(bits, &d); err != nil {
			t.Fatal(err)
		}
		return d.Counter
	}
	if counter(77, 0) != nil || counter(77, 10001) != nil || counter(0, 1) != nil || counter(81, 1).Blocked == "" {
		t.Fatal("invalid batch or direct loyalty supply")
	}
	spot := counter(77, 2)
	if !reflect.DeepEqual(spot, next.Compare.Finished) || spot.Peer != 1 || spot.Rows[0].Local != 1 {
		t.Fatal("different market and workshop quotes", spot)
	}
	take := partBid(a, "counter", 77, 2)
	take.Note, take.Slot, take.Price = spot.Key, take.Origin, spot.Total
	for _, bad := range []func(*Command){
		func(c *Command) { c.Item = 81 }, func(c *Command) { c.Value = 1 }, func(c *Command) { c.Price-- }, func(c *Command) { c.Note = "old" },
		func(c *Command) { c.Target = "plan" }, func(c *Command) { c.Slot = 2 }, func(c *Command) { c.Origin = 0 },
	} {
		cp := take
		bad(&cp)
		rejectParts(t, w, a, cp)
	}
	cancel := partBid(b, "cancel", 77, 1)
	cancel.Price, cancel.Trade = 1800, seeParts(t, w, b, 77).Open[0].ID
	sendParts(t, w, b, cancel)
	postEquipment(t, w, b, 77, 1, 1800)
	rejectParts(t, w, a, take)
	take.Note = counter(77, 2).Key
	if take.Note == spot.Key {
		t.Fatal("same price, different order should still refresh")
	}
	money, stock, points := a.Credits, a.localParts()[77], a.Equipment.Loyalty
	sendParts(t, w, a, take)
	rejectParts(t, w, a, take)
	if a.Credits != money-4450 || a.localParts()[77] != stock+2 || a.Equipment.Loyalty != points || w.hub.Markets.Investors[b.ID].Proceeds != 1800 || w.hub.Markets.Investors[c.ID].Proceeds != 0 {
		t.Fatal("counter debit, transfer or LP")
	}
	// No new material price was accepted and no blueprint run is used
	// in the finished purchase. An unrelated quote remains valid.
	if readPress(t, w, a, &order).Quote.Key != commit.Target {
		t.Fatal("unrelated counter changed fee")
	}
	signPressTest(t, w, a, order)
	w = checkpointPress(t, w, now)
	if w.registry[a.ID].localParts()[77] != stock+2 {
		t.Fatal("finished batch lost after restart")
	}
}

// An optimistic arbitrage bound: assume every commodity independently
// available at its cheapest station with unlimited stock, zero logistics,
// best broker and maximum supply. Ignore invention, print and research fees.
// Even then, manufacturing solely for the station recycler cannot mint CR.
func TestPressManufacturingSpread(t *testing.T) {
	w := New()
	const runs = 25
	var cheapest [goodsCount]int
	v := &venue{}
	for i := range v.Flow {
		v.Flow[i] = -120
	}
	stations := 0
	for sector := 0; sector < SectorCount; sector++ {
		for orbit := range geo.Stars[sector].Ways {
			port := sector + orbit*SectorCount
			if !validPort(port) {
				continue
			}
			stations++
			prices := v.portQuotes(port, 5)
			prices[ore].Ask = w.sectors[sector].basePrice - 4 + 12
			for k, row := range prices {
				if row.Ask > 0 && (cheapest[k] == 0 || cheapest[k] > row.Ask) {
					cheapest[k] = row.Ask
				}
			}
		}
	}
	var least moduleStack
	count, minMargin := 0, 1<<30
	for id, r := range codex.PressPlans {
		if r == nil || codex.Hardware[id].Corp != 0 {
			continue
		}
		count++
		me := 10
		if r.Source != "original" {
			me = 0
			if r.Source == "invention" {
				me = 2
			}
		}
		for n := 1; n <= runs; n++ {
			if r.Runs > 0 && n > r.Runs {
				break
			}
			q := pressQuote{}
			q.requirements("make", r, n, me, false)
			total := r.Fee * n
			for _, row := range q.Lines {
				if row.Item >= partOffset {
					if least[row.Item-partOffset] <= 0 {
						t.Fatal("unordered base plan", id)
					}
					total += least[row.Item-partOffset] * row.Need
				} else {
					if cheapest[row.Item] <= 0 {
						t.Fatal("no station price", id, row)
					}
					total += cheapest[row.Item] * row.Need
				}
			}
			each := min(total/n, codex.Hardware[id].Cost)
			if least[id] == 0 || least[id] > each {
				least[id] = each
			}
			proceeds := codex.Hardware[id].Cost * 45 / 100
			if each <= proceeds {
				t.Errorf("loop at %d on %d runs: %d <= %d", id, n, each, proceeds)
				break
			}
			minMargin = min(minMargin, each-proceeds)
		}
	}
	if count != 104 || stations < SectorCount {
		t.Fatal(count, stations)
	}
	t.Logf("%d stations, %d cash models. Smallest cost above recycler %d CR per unit.", stations, count, minMargin)
}

func TestPressProductionRepricesParts(t *testing.T) {
	w := New()
	justiceClock(w)
	p := slotPilot(t, w, "turner", 0, 0)
	p.Equipment.Loyalty[0] = 640
	p.Credits = 165000
	p.Ranks[7] = 3
	sendParts(t, w, p, partBid(p, "buy", 77, 2))
	unredeemed := partBid(p, "redeem", 81, 1)
	id := signPressTest(t, w, p, pressRequest{Action: "redeem", Item: 81}).Result
	if p.Equipment.Order != unredeemed.Ref {
		t.Fatal("blueprint LP debit not reflected in equipment revision")
	}
	rejectParts(t, w, p, unredeemed)
	order := pressRequest{Action: "make", Plate: id, Count: 1, Item: 81, Purchase: true}
	bid, _ := bidPress(t, w, p, order)
	sendParts(t, w, p, partBid(p, "buy", 77, 1))
	deniedPress(t, w, p, bid)
	oldListing := partBid(p, "ask", 77, 1)
	oldListing.Price = 1900
	signPressTest(t, w, p, order)
	if p.Equipment.Order != oldListing.Ref || p.localParts()[77] != 2 {
		t.Fatal("part consumption left stale quote active")
	}
	rejectParts(t, w, p, oldListing)
}
