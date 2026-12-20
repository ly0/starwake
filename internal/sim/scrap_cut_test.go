package sim

import (
	"maps"
	"slices"
	"strings"
	"testing"
)

func reclaimerPair(t *testing.T, w *World, ids []string) (*pilot, *pilot, *stead) {
	t.Helper()
	p, b, x := workcellPair(t, w, ids, "workcell")
	w.hub.Markets.account(p.ID).at(p.berth()).Items[salvage] = 24
	p.adjust(salvage, 3)
	stageOrder(w, p, p.berth(), stockpile{7139: 6, 7022: 2, 7080: 1, 7076: 2})
	return p, b, x
}

func TestScrapCut(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p, b, x := reclaimerPair(t, w, []string{"reclaim", "reserve"})
	pri := p.berth()
	bin := w.hub.Markets.account(p.ID).at(pri)
	for n := wornPartStart; n < restoredPartStart; n++ {
		r := workRequest{Action: "salvageCut", Page: "market", Mode: "berth", Count: 1}
		_, u := deckPreview(t, w, p, n, r)
		if u.Cutting == nil || u.Cutting.Port != pri || u.Cutting.InPort != 24 || u.Cutting.InHold != 3 || u.Quote.Cut.Before != 24 || u.Quote.Cut.After != 23 || u.Quote.Key == "" || u.Quote.Charge != 12 || u.Cutting.Yields[n] != 60 || !maps.Equal(u.Quote.Changes, u.Cutting.Yields) {
			t.Fatal(n, u.Cutting, u.Quote)
		}
		if u.Quote.Changes.litres() != 1000 || len(u.Quote.Changes) < 2 {
			t.Fatal(n, u.Quote)
		}
		for id := range u.Quote.Changes {
			if product(id).n("shop") != product(n).n("shop") {
				t.Fatal(n, id)
			}
		}
	}
	for _, r := range []workRequest{{Count: 1}, {Mode: "other", Count: 1}, {Mode: "hold"}, {Mode: "hold", Count: 4}, {Mode: "berth", Count: 25}, {Mode: "berth", Count: scrapCutLimit + 1}} {
		r.Action = "salvageCut"
		denyDeck(t, w, p, 8341, r)
	}
	r := workRequest{Action: "salvageCut", Mode: "hold", Count: 2}
	denyDeck(t, w, b, 8341, r)
	for _, id := range []int{0, 7438, 8360, 8379, 8385} {
		denyDeck(t, w, p, id, r)
	}
	bin.Kits[8349] = maxDeposit
	denyDeck(t, w, p, 8341, r)
	delete(bin.Kits, 8349)
	before, money := p.loaded(), p.Credits
	stale, _ := deckPreview(t, w, p, 8341, r)
	doDeck(t, w, p, 8341, r)
	badDeck(t, w, p, stale)
	// Capturing a replay checkpoint advances the copy-on-write epoch.
	bin = w.hub.Markets.Investors[p.ID].Vaults[pri]
	if p.loaded() != before-2 || p.Credits != money-24 || bin.Items[salvage] != 24 || p.Items[salvage] != 1 || bin.Kits[8341] != 120 {
		t.Fatal(p.loaded(), before, p.Credits, money, bin.Items[salvage], p.Items[salvage], bin.Kits[8341])
	}
	cut := workRequest{Action: "salvageCut", Mode: "berth", Count: 12}
	doDeck(t, w, p, 8343, cut)
	bin = w.hub.Markets.Investors[p.ID].Vaults[pri]
	if bin.Items[salvage] != 12 || p.Items[salvage] != 1 || bin.Kits[8343] != 720 {
		t.Fatal("warehouse debit")
	}
	// Test compatibility between the battle inventory, the commodities
	// market and a full manufacturing and delivery cycle across a save.
	r = workRequest{Action: "yardBuild", Page: "stead", Count: 1, Ticket: x.ID, Dispatch: "private"}
	m := testProduction(t, w, p, 8360, r)
	if m.Unadjusted[8341] != 80 || m.Inputs[8341] != 80 || m.Units != 10 || m.Why != "" || m.Performance.Job != "advancedPart" {
		t.Fatal(m)
	}
	doDeck(t, w, p, 8360, r)
	if bin.Kits[8341] != 40 {
		t.Fatal("wrong draw", bin.Kits)
	}
	j := w.hub.Yards[x.ID].Jobs[0]
	w = deckReload(t, w)
	*now = j.Until
	p = w.registry[p.ID]
	doDeck(t, w, p, 8360, workRequest{Action: "yardDeliver", Ticket: x.ID, Node: int(j.ID)})
	if w.hub.Yards[x.ID].Vault[p.ID][8360] != 10 {
		t.Fatal("missing restored parts")
	}
}

func TestWorkshopBillInventory(t *testing.T) {
	w, p, _ := shipwright(t, 1)
	x := openIndustrialDock(t, w, p, 5342)
	equipYard(t, w, p, x, 5407)
	x = w.hub.Yards[x.ID]
	tx := &workTx{z: p.grid, p: p, h: &w.hub, now: w.now(), local: p.berth()}
	count := 0
	for i := range harbors.Articles {
		a := harbors.Articles[i]
		if a.Fabrication == nil || a.Fabrication.Service != "" {
			continue
		}
		count++
		for _, n := range []int{1, a.Batch[3]} {
			m := tx.productionSheet(x, &a, n)
			if m == nil || m.Why != "" || m.Service != "forge" || m.Units != n*a.Batch[1] || m.Ceiling != a.Batch[3] || len(m.Inputs) != a.Batch[2] || !m.Inputs.valid(maxDeposit) {
				t.Fatal("lot", a.ID, n, m)
			}
			for id, k := range a.Fabrication.Inputs {
				if m.Inputs[id] != batchInput(k, n, .99) || m.Unadjusted[id] != k*n {
					t.Fatal("quantity", a.ID, id, m)
				}
			}
			clone := a
			clone.Price = 1
			other := tx.productionSheet(x, &clone, n)
			if !maps.Equal(m.Inputs, other.Inputs) || m.Seconds != other.Seconds {
				t.Fatal("price affected recipe")
			}
		}
		if m := tx.productionSheet(x, &a, a.Batch[3]+1); m.Why == "" {
			t.Fatal("over ceiling", a.ID)
		}
	}
	if count != 201 {
		t.Fatal(count)
	}
	for _, v := range []struct{ id, seconds, limit int }{{5424, 30000, 1}, {5431, 3000, 60}, {5598, 6000, 30}, {7438, 2500, 200}, {8381, 2500, 200}} {
		m := tx.productionSheet(x, product(v.id), v.limit)
		if m.Ceiling != v.limit || m.Why != "" || m.Seconds <= 0 {
			t.Fatal(v, m)
		}
		if v.id != 7438 && product(v.id).Batch[0] != v.seconds {
			t.Fatal(v)
		}
	}
	a := product(5455)
	if !slices.Equal(a.Fabrication.Skills, preflight{{77, 5}, {140, 1}, {292, 1}}) {
		t.Fatal(a.Fabrication)
	}
	prev := p.Institute.Points[292]
	p.Institute.Points[292] = 0
	r := workRequest{Action: "yardBuild", Ticket: x.ID, Page: "stead", Count: 1}
	m := testProduction(t, w, p, a.ID, r)
	if !strings.Contains(m.Why, "推进科学") {
		t.Fatal(m.Why)
	}
	stageOrder(w, p, p.berth(), m.Inputs)
	denyDeck(t, w, p, a.ID, r)
	p.Institute.Points[292] = prev
	doDeck(t, w, p, a.ID, r)
	if j := w.hub.Yards[x.ID].Jobs[0]; j.Product != 5455 || j.Units != 1 {
		t.Fatal(j)
	}
	w = deckReload(t, w)
	if len(w.hub.Yards[x.ID].Jobs) != 1 {
		t.Fatal("lost job")
	}
}
