package sim

import (
	"bytes"
	"encoding/json"
	"fmt"
	"math"
	"reflect"
	"slices"
	"testing"
)

func deckPreview(t *testing.T, w *World, p *pilot, k int, r workRequest) (Command, workView) {
	t.Helper()
	var view workView
	cmd := Command{Mode: "workshop", Item: k, Work: &r}
	raw := w.Details(p.ID, cmd)
	if err := json.Unmarshal(raw, &view); err != nil || view.Type != "workshop" {
		t.Fatalf("workbench view error %v %s", err, raw[:min(70, len(raw))])
	}
	cmd.Mode, cmd.Op, cmd.Ref, cmd.Origin = "", "workshop", view.Ref+1, view.Port+1
	if view.Quote != nil {
		cmd.Target = view.Quote.Key
	}
	return cmd, view
}
func doDeck(t *testing.T, w *World, p *pilot, k int, r workRequest) workView {
	t.Helper()
	cmd, view := deckPreview(t, w, p, k, r)
	if cmd.Target == "" {
		t.Fatalf("no quote %d %+v %+v", k, r, view.Quote)
	}
	out := workView{}
	if err := json.Unmarshal(w.Command(p.ID, cmd), &out); err != nil || out.Done != r.Action || out.Ref != view.Ref+1 {
		t.Fatalf("cannot execute %d %+v %v %s", k, r, err, out.Message)
	}
	return out
}
func denyDeck(t *testing.T, w *World, p *pilot, k int, r workRequest) {
	t.Helper()
	c, d := deckPreview(t, w, p, k, r)
	if d.Quote == nil || d.Quote.Blocked == "" || c.Target != "" {
		t.Fatalf("expected refusal %+v %+v", r, d.Quote)
	}
	badDeck(t, w, p, c)
}
func badDeck(t *testing.T, w *World, p *pilot, c Command) {
	t.Helper()
	s, l := w.Checkpoint()
	var v workView
	if e := json.Unmarshal(w.Command(p.ID, c), &v); e != nil || v.Done != "" || v.Message == "" {
		t.Fatalf("accepted stale terms %+v %v", c, e)
	}
	a, b := w.Checkpoint()
	if !bytes.Equal(l, b) || !reflect.DeepEqual(s, a) {
		t.Fatalf("rejection mutated a ledger %+v", *c.Work)
	}
}
func acquire(t *testing.T, w *World, p *pilot, k, n int) workView {
	t.Helper()
	return doDeck(t, w, p, k, workRequest{Action: "dealer", Price: product(k).Price, Count: n})
}
func deckReload(t *testing.T, w *World) *World {
	t.Helper()
	states, shared := w.Checkpoint()
	names := map[string]string{}
	for id, v := range w.hub.names {
		names[id] = v
	}
	for id, p := range w.registry {
		names[id] = p.ship.Name
	}
	w2 := New()
	w2.now, w2.millis = w.now, w.millis
	if e := w2.Restore(shared, names); e != nil {
		t.Fatalf("shared %v", e)
	}
	for id, save := range states {
		if e := w2.JoinClient(id, names[id], 0, save, "s3", 143); e != nil {
			t.Fatal(id, e)
		}
	}
	return w2
}
func matchArticle(branch string, f func(article) bool) int {
	for _, id := range byBranch[branch] {
		if f(*product(id)) {
			return id
		}
	}
	panic("missing " + branch)
}
func TestHarborAssays(t *testing.T) {
	groups := map[string]int{}
	missing, risk := 0, 0
	for i, v := range harbors.Articles {
		if !marketItem(v.ID) || i+articleStart != v.ID {
			t.Fatal(i)
		}
		groups[v.Group]++
		if v.n("aux") != 0 {
			missing++
		}
		if len(v.Risk) > 0 {
			if len(v.Risk) != 4 || v.Stats["risk"] < .2 {
				t.Fatal(v.Name)
			}
			risk++
		}
		if v.Group == "drone" && v.Branch != "fighter" && v.n("bw") < 1 {
			t.Fatal(v.Name, v.Stats)
		}
	}
	if !reflect.DeepEqual(groups, map[string]int{"base": 350, "module": 74, "rig": 175, "neural": 987, "drone": 239, "planet": 10, "supply": 876, "study": 290, "capital": 536, "rift": 151, "electronic": 30}) || missing != 17 || risk != 24 {
		t.Fatal(groups, missing, risk)
	}
	if marketItem(articleStart-1) || marketItem(articleStart+len(harbors.Articles)) || marketItem(math.MaxInt) || marketItem(math.MinInt) {
		t.Fatal("range check")
	}
	for i, c := range harbors.Courses {
		if c.Primary == c.Secondary || !checkSubjects(c.Need) || courseThreshold(i, 5) != 256000*c.Factor*120 {
			t.Fatal(i, c)
		}
	}
}
func TestHarborTradeReplayEscrow(t *testing.T) {
	w := New()
	clock := justiceClock(w)
	p, q := slotPilot(t, w, "captain", 0, 0), slotPilot(t, w, "second", 0, 0)
	k := pickArticle("mobile", "depot")
	p.Credits, q.Credits = 10_000_000_000, 10_000_000_000
	v := acquire(t, w, p, k, 5)
	if v.Stock[k] != 5 {
		t.Fatal(v.Stock)
	}
	frozen := w.Freeze()
	sell := workRequest{Action: "ask", Price: 12345678, Count: 4, Days: 90}
	ticket, preview := deckPreview(t, w, p, k, sell)
	if preview.Quote.Left != 4 {
		t.Fatal(preview.Quote)
	}
	v = doDeck(t, w, p, k, sell)
	badDeck(t, w, p, ticket)
	if len(v.Open) != 1 || v.Stock[k] != 1 {
		t.Fatal(v.Open, v.Stock)
	}
	_, old := frozen()
	var l ledger
	if json.Unmarshal(old, &l) != nil || l.Markets.Investors[p.ID].kits(0)[k] != 5 {
		t.Fatal("old cut changed")
	}
	viewParcel(t, w, p, 1, nil)
	id := v.Open[0].ID
	buy := workRequest{Action: "takeAsk", Price: sell.Price, Count: 3, Ticket: id}
	c, view := deckPreview(t, w, q, k, buy)
	if view.Quote.Left != 0 || len(view.Quote.Fills) != 1 {
		t.Fatal(view.Quote)
	}
	before := q.Credits
	out := doDeck(t, w, q, k, buy)
	if out.Stock[k] != 3 || before-q.Credits != 3*sell.Price {
		t.Fatal(out.Stock, before-q.Credits)
	}
	badDeck(t, w, q, c)
	denyDeck(t, w, p, k, buy)
	state := w.Leave(p.ID)
	_, view = deckPreview(t, w, q, k, workRequest{})
	if len(view.Orders) != 1 || view.Orders[0].Units != 1 {
		t.Fatal(view.Orders)
	}
	doDeck(t, w, q, k, workRequest{Action: "bid", Price: sell.Price + 100, Count: 2, Days: 7})
	if err := w.JoinClient(p.ID, "captain", 0, state, "s3", 143); err != nil {
		t.Fatal(err)
	}
	w = deckReload(t, w)
	p, q = w.registry[p.ID], w.registry[q.ID]
	_, view = deckPreview(t, w, p, k, workRequest{})
	if len(view.Open) != 0 || view.Proceeds != 4*sell.Price {
		t.Fatal(view.Open, view.Proceeds)
	}
	amount := p.Credits
	doDeck(t, w, p, k, workRequest{Action: "settle"})
	if p.Credits != amount+4*sell.Price {
		t.Fatal("clearing")
	}
	*clock += 8 * 86400
	_, view = deckPreview(t, w, q, k, workRequest{})
	if view.Proceeds != sell.Price+200 || len(view.Open) != 0 || view.Stock[k] != 4 {
		t.Fatal(view.Proceeds, view.Open, view.Stock)
	}
	doDeck(t, w, q, k, workRequest{Action: "settle"})
	if q.Credits != before-4*sell.Price {
		t.Fatal(q.Credits)
	}
}
func TestHarborAllProducts(t *testing.T) {
	w := New()
	justiceClock(w)
	p, q := slotPilot(t, w, "one", 0, 0), slotPilot(t, w, "two", 0, 0)
	p.Credits, q.Credits = maxBalance, maxBalance
	b := w.hub.Markets.account(p.ID).at(0)
	for _, v := range harbors.Articles {
		k := v.ID
		b.addTraded(k, 1)
		for _, pair := range []struct {
			who    *pilot
			action string
		}{{p, "ask"}, {q, "bid"}} {
			tx := &workTx{z: pair.who.grid, h: &w.hub, a: w.hub.Markets.Investors[pair.who.ID], p: pair.who, now: w.now(), local: 0, item: product(k), req: workRequest{Action: pair.action, Count: 1, Price: v.Price, Days: 3}, view: &workView{Item: k}}
			tx.prepare()
			if tx.q.Key == "" {
				t.Fatal(v.Name, tx.q)
			}
			tx.sign()
		}
		if b.traded(k) != 0 || w.hub.Markets.Investors[q.ID].kits(0)[k] != 1 {
			t.Fatal(k)
		}
	}
	w = deckReload(t, w)
	x := w.hub.Markets.Investors[q.ID]
	if len(x.kits(0)) != len(harbors.Articles) || len(x.Open) > 0 {
		t.Fatal("lost stocks")
	}
}
func teachDeck(t *testing.T, w *World, p *pilot, i, n int) {
	t.Helper()
	k := harbors.Courses[i].Item
	if k == 0 {
		t.Fatalf("course %d uses an existing academy, not a specialty book", i)
	}
	if p.Institute == nil || !p.Institute.Injected[i] {
		acquire(t, w, p, k, 1)
		doDeck(t, w, p, k, workRequest{Action: "inject", Course: i})
	}
	for lvl := p.subject(i) + 1; lvl <= n; lvl++ {
		doDeck(t, w, p, k, workRequest{Action: "award", Course: i, Slot: lvl})
	}
}
func TestHarborScienceAndBiology(t *testing.T) {
	w := New()
	clock := justiceClock(w)
	p := slotPilot(t, w, "science", 0, 0)
	p.Credits = maxBalance / 2
	for _, i := range []int{12, 9, 51, 94} {
		if p.subject(i) < 1 {
			t.Fatal(i)
		}
	}
	i := 5
	k := harbors.Courses[i].Item
	denyDeck(t, w, p, k, workRequest{Action: "train", Course: i, Slot: 1})
	teachDeck(t, w, p, 5, 1)
	teachDeck(t, w, p, 65, 1)
	doDeck(t, w, p, 0, workRequest{Action: "clone"})
	chip := matchArticle("implant", func(x article) bool { return x.n("recall") == 1 && x.n("link") == 0 && p.unmet(x.Need) == "" })
	port := p.berth()
	acquire(t, w, p, chip, 1)
	doDeck(t, w, p, chip, workRequest{Action: "implant"})
	if p.Institute.attributes(*clock)[2] != 21 || w.hub.Markets.Investors[p.ID].kits(port)[chip] != 0 {
		t.Fatal("chip")
	}
	doDeck(t, w, p, 0, workRequest{Action: "swap", Node: 1})
	if p.Institute.attributes(*clock)[2] != 20 || p.Institute.Cooldown != 0 {
		t.Fatal("swap")
	}
	if p.Change != (handover{"swap", handoffTicks}) {
		t.Fatal("local clone transfer", p.Change)
	}
	denyDeck(t, w, p, 0, workRequest{Action: "swap", Node: 1})
	if p.Institute.attributes(*clock)[2] != 20 {
		t.Fatal("second body change during handover")
	}
	steps(w, handoffTicks)
	doDeck(t, w, p, 0, workRequest{Action: "swap", Node: 1})
	for _, id := range byBranch["dose"] {
		d := product(id)
		if d.Stats["risk"] == 0 || p.unmet(d.Need) != "" {
			continue
		}
		if d.Dossier != nil {
			stageOrder(w, p, p.berth(), stockpile{id: 2})
		} else {
			acquire(t, w, p, id, 2)
		}
		r := workRequest{Action: "dose"}
		doDeck(t, w, p, id, r)
		if p.Institute.Doses[0].Until != *clock+2160 {
			t.Fatal("biological time")
		}
		denyDeck(t, w, p, id, r)
		break
	}
	if len(p.Institute.Doses) == 0 {
		t.Fatal("no dose")
	}
	doDeck(t, w, p, k, workRequest{Action: "train", Course: i, Slot: 2})
	*clock += 57
	w.Details(p.ID, Command{})
	before := p.Institute.Points[i]
	doDeck(t, w, p, k, workRequest{Action: "pause"})
	*clock += 3600
	w = deckReload(t, w)
	p = w.registry[p.ID]
	if len(p.Institute.Doses) != 0 || p.Institute.Points[i] != before {
		t.Fatal("offline expiry")
	}
	doDeck(t, w, p, k, workRequest{Action: "study"})
	*clock += 90000
	w = deckReload(t, w)
	p = w.registry[p.ID]
	if p.subject(i) != 2 || len(p.Institute.Queue) != 0 {
		t.Fatal("offline study")
	}
	doDeck(t, w, p, chip, workRequest{Action: "extract"})
	if p.Institute.attributes(*clock)[2] != 20 || slices.Contains(p.Institute.Implants[:], chip) {
		t.Fatal("extraction")
	}
	_, view := deckPreview(t, w, p, 0, workRequest{})
	if view.Stock[chip] != 0 {
		t.Fatal(fmt.Sprint("duplicate implant ", chip))
	}
}
