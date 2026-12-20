package sim

import (
	"maps"
	"slices"
	"strings"
	"testing"
)

func materialPilot(t *testing.T, w *World, ids []string, dock bool) (*pilot, *pilot, *stead) {
	t.Helper()
	p, other, x := workcellPair(t, w, ids, "workcell")
	r := workRequest{Ticket: x.ID, Page: "stead", Count: 1}
	m := testProduction(t, w, p, 6606, r)
	if len(m.Inputs) < 3 {
		t.Fatal(m)
	}
	keys := slices.Sorted(maps.Keys(m.Inputs))
	// Issue a full tote of one stock and a partial one of another.
	// All remaining stock is physically present at the primary station.
	stageOrder(w, p, p.sector, m.Inputs)
	for i, k := range keys[:2] {
		n := m.Inputs[k]
		if i == 1 {
			n /= 2
		}
		if n != 0 {
			doDeck(t, w, p, k, workRequest{Action: "yardKeep", Ticket: x.ID, Count: n})
		}
	}
	if dock {
		w.Command(p.ID, Command{Op: "undock"})
		orderCitadel(w, p, x)
		untilMoored(t, w, p, x)
	}
	return p, other, w.hub.Yards[x.ID]
}

func TestMaterialDeskDocked(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p, other, x := materialPilot(t, w, []string{"bargepilot", "foreign"}, true)
	r := workRequest{Page: "stead", Ticket: x.ID, Action: "yardBuild", Count: 1, Feed: "barge", Dispatch: "private"}
	m := testProduction(t, w, p, 6606, r)
	if m.Desk == nil || len(m.Desk.Picks) != 5 || m.Desk.Default != "local" || !m.Desk.CanKeep {
		t.Fatal(m.Desk)
	}
	vault := x.Vault[p.ID].copy()
	x.Locker = m.Inputs.copy()
	x.Vault[other.ID] = m.Inputs.copy()
	before := w.hub.Markets.Investors[p.ID].kits(p.sector).copy()
	for _, key := range []string{"private", "local", "blend", "shared", "PUBLIC", "?", "12345678901234567"} {
		alt := r
		alt.Feed = key
		denyDeck(t, w, p, 6606, alt)
	}
	alt := r
	alt.Dispatch = "shared"
	denyDeck(t, w, p, 6606, alt)
	alt = r
	alt.Feed = "station"
	_, only := deckPreview(t, w, p, 6606, alt)
	if len(only.Quote.Vault) != 0 || only.Quote.Key == "" {
		t.Fatal("exclusive port", only.Quote)
	}
	cmd, view := deckPreview(t, w, p, 6606, r)
	q := view.Quote
	if q.Factory == nil || q.Factory.Feed != r.Feed || q.Factory.Delivery != r.Dispatch || q.Key == "" || len(q.Bulk)+len(q.Cargo) != 0 || q.Port != p.sector {
		t.Fatal("quote", q)
	}
	if !maps.Equal(x.Vault[p.ID], vault) || len(x.Jobs) > 0 {
		t.Fatal("preview took goods")
	}
	freight := 0
	for id, n := range m.Inputs {
		left := n - vault[id]
		if q.Changes[id] != -left || q.Vault[id] != -vault[id] || m.Unadjusted[id] < n {
			t.Fatal("line", id, n, q)
		}
		if left > 0 {
			freight += industrialFreight(id, left)
		}
	}
	if q.Charge != m.Fee+freight || q.Factory.Freight != freight || freight <= 0 {
		t.Fatal("freight", q)
	}
	tamper := cmd
	badReq := r
	badReq.Dispatch = "local"
	tamper.Work = &badReq
	badDeck(t, w, p, tamper)
	badReq = r
	badReq.Feed = "station"
	badDeck(t, w, p, tamper)
	doDeck(t, w, p, 6606, r)
	badDeck(t, w, p, cmd)
	x = w.hub.Yards[x.ID]
	if !maps.Equal(x.Vault[other.ID], m.Inputs) || !maps.Equal(x.Locker, m.Inputs) || len(x.Vault[p.ID]) != 0 || len(x.Jobs) != 1 || !x.Jobs[0].Private {
		t.Fatal("foreign/shared inventory or job")
	}
	for id, n := range q.Changes {
		if after := w.hub.Markets.Investors[p.ID].kits(p.sector)[id]; after != before[id]+n {
			t.Fatal("wrong primary debit", id, n, after)
		}
	}
	j := x.Jobs[0]
	collect := workRequest{Page: "stead", Ticket: x.ID, Node: int(j.ID), Action: "yardDeliver"}
	denyDeck(t, w, p, 6606, collect)
	w = deckReload(t, w)
	p = w.registry[p.ID]
	*now = j.Until
	_, due := deckPreview(t, w, p, 6606, collect)
	if due.Quote.Vault[6606] != m.Units || due.Quote.Charge != 0 || due.Quote.Factory.Delivery != "private" {
		t.Fatal("collection", due.Quote)
	}
	doDeck(t, w, p, 6606, collect)
	denyDeck(t, w, p, 6606, collect)
	x = w.hub.Yards[x.ID]
	if x.Vault[p.ID][6606] != m.Units || len(x.Jobs) != 0 {
		t.Fatal("not collected")
	}
}

func TestMaterialDeskPrivateRecipe(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p, _, x := workcellPair(t, w, []string{"vapor", "guest"}, "reactionCell")
	r := workRequest{Page: "stead", Ticket: x.ID, Count: 1, Action: "yardBuild", Feed: "private", Dispatch: "private"}
	m := testProduction(t, w, p, 7146, r)
	if m.Unadjusted[7154] != 1 || m.Inputs[7154] != 1 {
		t.Fatal("single copy")
	}
	for id, n := range m.Inputs {
		doDeck(t, w, p, id, workRequest{Ticket: x.ID, Action: "yardKeep", Count: n})
	}
	alt := r
	alt.Feed = "barge"
	denyDeck(t, w, p, 7146, alt)
	_, v := deckPreview(t, w, p, 7146, r)
	if v.Quote.Charge != m.Fee || v.Quote.Factory.Freight != 0 || v.Quote.Vault[7154] != -1 {
		t.Fatal(v.Quote)
	}
	doDeck(t, w, p, 7146, r)
	x = w.hub.Yards[x.ID]
	j := x.Jobs[0]
	*now = j.Until + 1
	c := workRequest{Action: "yardDeliver", Ticket: x.ID, Node: int(j.ID)}
	_, v = deckPreview(t, w, p, 7146, c)
	if v.Quote.Vault[7154] != 1 || v.Quote.Vault[7146] != j.Units || !strings.Contains(v.Quote.Warning, "配方") {
		t.Fatal(v.Quote)
	}
	// Fill the formula stack after the order was accepted. Failure on
	// the second line must not leave a finished product in custody.
	x.Vault = map[string]stockpile{p.ID: {7154: maxDeposit}}
	denyDeck(t, w, p, 7146, c)
	if x.Vault[p.ID][7146] != 0 || len(x.Jobs) != 1 {
		t.Fatal("partial delivery")
	}
	x.Vault = nil
	x.Owner = "guest"
	x.Policy = "private"
	if x.permitted(&w.hub, p.ID, "store") {
		t.Fatal("test still has access")
	}
	denyDeck(t, w, p, 7146, c)
	c.Dispatch = "local"
	prior := w.hub.Markets.Investors[p.ID].kits(p.berth()).copy()
	doDeck(t, w, p, 7146, c)
	port := w.hub.Markets.Investors[p.ID].kits(p.berth())
	if port[7154] != prior[7154]+1 || port[7146] != prior[7146]+j.Units || len(w.hub.Yards[x.ID].Jobs) != 0 {
		t.Fatal("escrow fallback")
	}
}

func TestMaterialDeskCargoSplit(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p, _, x := materialPilot(t, w, []string{"freighter", "spare"}, true)
	id := pickArticle("stores", "ingot")
	if !isBulk(product(id)) {
		t.Fatal("not eligible for the rack")
	}
	p.Active = 5
	p.Truss = stockpile{id: 13}
	p.Load = stockpile{id: 4}
	tx := &workTx{p: p, z: p.grid, h: &w.hub, local: -1, now: *now}
	for _, row := range []struct{ want, rack, hold, short int }{{3, 3, 0, 0}, {13, 13, 0, 0}, {16, 13, 3, 0}, {18, 13, 4, 1}} {
		a := tx.materialDesk(x, &assemblyPlan{Inputs: stockpile{id: row.want}}).Picks[0]
		if a.Truss[id] != row.rack || a.Hold[id] != row.hold || a.Missing[id] != row.short || a.Available[id] != 17 {
			t.Fatal(row, a)
		}
	}
	p.Truss[id] = 1
	a := tx.materialDesk(x, &assemblyPlan{Inputs: stockpile{id: 3}}).Picks[0]
	if a.Hold[id] != 3 || len(a.Truss) != 0 || a.Available[id] != 5 {
		t.Fatal(a)
	}
}
