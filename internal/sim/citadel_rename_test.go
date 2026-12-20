package sim

import (
	"strings"
	"testing"
)

func TestCitadelRename(t *testing.T) {
	w := New()
	clock := justiceClock(w)
	ceo := slotPilot(t, w, "chief", 1, 0)
	officer := slotPilot(t, w, "director", 1, 0)
	member := slotPilot(t, w, "member", 1, 0)
	other := slotPilot(t, w, "visitor", 1, 0)
	g := found(t, w, ceo, "ARC")
	admitCorporateMember(t, w, ceo, officer)
	admitCorporateMember(t, w, ceo, member)
	x := openHaven(t, w, ceo).clone()
	x.Policy, x.Corporation = "public", g.ID
	w.hub.publishYard(x)
	req := func(title string) workRequest {
		return workRequest{Page: "stead", Action: "yardRename", Ticket: x.ID, Aim: title}
	}
	r := req("  弦月 · 公共泊位  ")
	denyDeck(t, w, other, 0, r)
	denyDeck(t, w, member, 0, r)
	denyDeck(t, w, officer, 0, r)
	for _, title := range []string{"", "     ", x.Title, " " + x.Title + " ", "天\n空", "天\u2028空", "天\u200b空", "天\u202e空", strings.Repeat("港", 25), strings.Repeat("🌙", 25)} {
		denyDeck(t, w, ceo, 0, req(title))
	}
	w.Command(ceo.ID, Command{Op: "guild", Mode: "rank", Ref: g.ID, Target: officer.ID, Value: 2})
	stale, preview := deckPreview(t, w, officer, 0, r)
	if stale.Target == "" || !strings.Contains(preview.Quote.Warning, x.Title) || !strings.Contains(preview.Quote.Warning, strings.TrimSpace(r.Aim)) || w.hub.Yards[x.ID].Title != x.Title {
		t.Fatal("unexpected preview", preview.Quote)
	}
	// Losing office between preview and acceptance invalidates the quote.
	w.Command(ceo.ID, Command{Op: "guild", Mode: "rank", Ref: g.ID, Target: officer.ID, Value: 1})
	badDeck(t, w, officer, stale)
	w.Command(ceo.ID, Command{Op: "guild", Mode: "rank", Ref: g.ID, Target: officer.ID, Value: 2})
	w.Command(member.ID, Command{Op: "undock"})
	orderCitadel(w, member, x)
	bank, balance, updates := g.Bank, officer.Credits, member.updates.Load()
	stale, _ = deckPreview(t, w, ceo, 0, req("另一个名字"))
	doDeck(t, w, officer, 0, r)
	y := w.hub.Yards[x.ID]
	if y.Title != strings.TrimSpace(r.Aim) || y.ID != x.ID || y.Corporation != g.ID || y.Way != x.Way || y.Fuel != x.Fuel || y.Policy != x.Policy || g.Bank != bank || balance != officer.Credits {
		t.Fatal("changed berth, funds or permissions", y)
	}
	badDeck(t, w, ceo, stale)
	log := g.Records[len(g.Records)-1]
	if member.updates.Load() == updates {
		t.Fatal("corporate directory not notified")
	}
	if !strings.Contains(log.Label, x.Title) || !strings.Contains(log.Label, y.Title) || log.Delta != 0 || log.Balance != bank {
		t.Fatal(log)
	}
	untilMoored(t, w, member, y)
	member.deliverHull(199)
	loc, quay := member.Berths[199], member.Quays[199]
	if quay != x.ID {
		t.Fatal("wrong test berth")
	}
	final := strings.Repeat("🌙", 24)
	doDeck(t, w, ceo, 0, req(final))
	for range 6 {
		w.Tick(nil)
	}
	actor := member.grid.posts[x.ID]
	if actor == nil || actor.Name != final || member.Citadel != x.ID || member.DockName != final || member.Quays[199] != quay || member.Berths[199] != loc {
		t.Fatal("live berth stale", member.DockName)
	}
	if cards := member.grid.citadelCards(member, *clock); len(cards) != 1 || cards[0].Name != final || cards[0].Owner {
		t.Fatal(cards)
	}
	if assets := w.hub.corporateAssets(g, member.ID, *clock); len(assets) != 1 || assets[0].Name != final {
		t.Fatal(assets)
	}
	w = deckReload(t, w)
	p := w.registry[member.ID]
	if p.DockName != final || p.Citadel != x.ID || !p.here(199) || w.hub.Yards[x.ID].Title != final {
		t.Fatal("reload lost mooring or title")
	}
}

func TestCitadelRenamePrivateBerth(t *testing.T) {
	w := New()
	justiceClock(w)
	p := slotPilot(t, w, "solo", 1, 0)
	x := openHaven(t, w, p)
	w.Command(p.ID, Command{Op: "undock"})
	orderCitadel(w, p, x)
	untilMoored(t, w, p, x)
	doDeck(t, w, p, 0, workRequest{Action: "yardRename", Page: "stead", Ticket: x.ID, Aim: "望潮港"})
	for range 6 {
		w.Tick(nil)
	}
	if p.DockName != "望潮港" || !p.Docked || p.Citadel != x.ID {
		t.Fatal("rename interrupted dock")
	}
}

func TestCitadelHangarSizes(t *testing.T) {
	// All variants use the same category rules. A capital's ability to jump
	// into this system does not imply that it fits this specific berth.
	for _, model := range []struct{ item, core, size int }{
		{5332, 5416, 2}, {5333, 5419, 3}, {5334, 5422, 4}, {5335, 5419, 3}, {5336, 5419, 3},
		{5337, 5419, 3}, {5338, 5419, 3}, {5339, 5419, 3}, {5340, 5422, 4},
	} {
		w := New()
		now := justiceClock(w)
		p := slotPilot(t, w, "pilot", 1, 0)
		x := openHaven(t, w, p).clone()
		x.Item, x.Kernel = model.item, model.core
		if model.size == 2 {
			x.Parts, x.Fuel, x.PaidTo = nil, 0, 0 // M structures cannot fit a market.
		}
		w.hub.publishYard(x)
		if x.citadelSize() != model.size || x.rim() != []float64{45, 85, 150}[model.size-2] {
			t.Fatal(model, x.citadelSize(), x.rim())
		}
		for i := range hullCount {
			want := !capital(i) || !supercapital(i) && model.size >= 3 || model.size == 4
			if why := x.admitHull(&w.hub, p, i, *now); (why == "") != want {
				t.Fatal(model, i, why)
			}
		}
		w.Command(p.ID, Command{Op: "undock"})
		orderCitadel(w, p, x)
		untilMoored(t, w, p, x)
		if why := p.purchaseBerth(199, *now); (why == "") != (model.size == 4) {
			t.Fatal("purchase", model, why)
		}
		if why := p.purchaseBerth(159, *now); (why == "") != (model.size >= 3) {
			t.Fatal("purchase", model, why)
		}
		doDeck(t, w, p, 0, workRequest{Action: "yardRename", Ticket: x.ID, Aim: "新港"})
		w = deckReload(t, w)
		p = w.registry[p.ID]
		if !p.Docked || p.Citadel != x.ID || p.DockName != "新港" {
			t.Fatal("restored", model)
		}
		w.Command(p.ID, Command{Op: "undock"})
		steps(w, p.PortClock.Hold)
		orderCitadel(w, p, x)
		untilMoored(t, w, p, w.hub.Yards[x.ID])
	}
}

func TestCitadelShuttleLeavesLargerHullBehind(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "passenger", 1, 0)
	x := openHaven(t, w, p).clone()
	x.Item, x.Kernel = 5332, 5416
	x.Parts, x.Fuel, x.PaidTo = nil, 0, 0
	w.hub.publishYard(x)
	p.deliverHull(199)
	w.Command(p.ID, Command{Op: "undock"})
	orderCitadel(w, p, x)
	untilMoored(t, w, p, x)
	small := p.Active
	shuttle := func(to int) {
		t.Helper()
		w.Command(p.ID, Command{Op: "shuttle", Item: to, Ref: p.Quays[to], Origin: p.berth() + 1, Value: p.Berths[to] - 1})
		if p.Shuttle.Total < 1 {
			t.Fatal("no crossing", p.notices)
		}
		for range p.Shuttle.Ticks {
			w.Tick(nil)
		}
		if p.Active != to || !p.Docked {
			t.Fatal("wrong hull", p.Active, p.notices)
		}
	}
	shuttle(199)
	if x.berthAccess(&w.hub, p, *now) == "" {
		t.Fatal("titan itself admitted")
	}
	card := p.grid.citadelCards(p, *now)[0]
	if card.Reason != "" || card.DockIssue == "" || card.Size != 2 {
		t.Fatal(card)
	}
	shuttle(small)
	if p.Citadel != x.ID || p.Quays[199] != 0 || p.Berths[199] != 2 {
		t.Fatal("moved the titan")
	}
}
