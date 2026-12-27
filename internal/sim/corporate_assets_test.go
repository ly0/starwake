package sim

import (
	"encoding/json"
	"strings"
	"testing"
)

func admitCorporateMember(t *testing.T, w *World, director, p *pilot) *charter {
	t.Helper()
	g := w.hub.Network.member(director.ID)
	w.Command(p.ID, Command{Op: "guild", Mode: "apply", Ref: g.ID})
	w.Command(director.ID, Command{Op: "guild", Mode: "approve", Ref: g.ID, Target: p.ID})
	if g.Members[p.ID] != 1 || p.guild() != g.ID {
		t.Fatal("missing member")
	}
	return g
}

func TestCorporateCitadelSuccession(t *testing.T) {
	w := New()
	now := justiceClock(w)
	owner := slotPilot(t, w, "founder", 1, 0)
	leader := slotPilot(t, w, "officer", 1, 0)
	member := slotPilot(t, w, "crew", 1, 0)
	visitor := slotPilot(t, w, "local", 1, 0)
	g := found(t, w, owner, "CAP")
	admitCorporateMember(t, w, owner, leader)
	admitCorporateMember(t, w, owner, member)
	x := openHaven(t, w, owner).clone()
	x.Corporation, x.Policy = g.ID, "corp"
	w.hub.publishYard(x)
	sites := func(id string) []corporateSite {
		t.Helper()
		var data struct {
			Sites []corporateSite `json:"premises"`
		}
		if err := json.Unmarshal(w.Details(id, Command{Mode: "social"}), &data); err != nil {
			t.Fatal(err)
		}
		return data.Sites
	}
	view := sites(owner.ID)
	if len(view) != 1 || view[0].ID != x.ID || view[0].PowerUntil != *now+365*86400 || !view[0].XL {
		t.Fatal(view)
	}
	memberView := sites(member.ID)
	if len(memberView) != 1 || !memberView[0].Allowed || memberView[0].PowerUntil != 0 || len(sites(visitor.ID)) != 0 {
		t.Fatal("member visibility", memberView)
	}
	if y, why := member.grid.selectCitadel(member, 0, *now); why != "" || y.ID != x.ID {
		t.Fatal("member route", why)
	}
	if _, why := visitor.grid.selectCitadel(visitor, x.ID, *now); why == "" {
		t.Fatal("non-member admitted")
	}
	permit := workRequest{Action: "yardPermit", Ticket: x.ID, Mode: "public", Price: 4}
	denyDeck(t, w, member, 0, permit)
	old, _ := deckPreview(t, w, owner, 0, permit)
	w.Command(owner.ID, Command{Op: "guild", Mode: "rank", Target: leader.ID, Ref: g.ID, Value: 3})
	if g.Members[leader.ID] != 3 || g.Members[owner.ID] != 2 {
		t.Fatal("transfer", g.Members)
	}
	w.Command(owner.ID, Command{Op: "guild", Mode: "leave", Ref: g.ID})
	if x.management(&w.hub, owner.ID) || x.allows(&w.hub, owner.ID) || len(sites(owner.ID)) != 0 {
		t.Fatal("founder retained rights")
	}
	if !x.management(&w.hub, leader.ID) || !x.allows(&w.hub, member.ID) {
		t.Fatal("transfer lost access")
	}
	badDeck(t, w, owner, old)
	denyDeck(t, w, owner, 0, permit)
	doDeck(t, w, leader, 0, workRequest{Action: "yardGuest", Ticket: x.ID, Aim: owner.ID, Slot: -1})
	doDeck(t, w, leader, 0, permit)
	if _, why := owner.grid.selectCitadel(owner, x.ID, *now); why == "" {
		t.Fatal("banned founder admitted")
	}
	if _, why := visitor.grid.selectCitadel(visitor, 0, *now); why == "" {
		t.Fatal("silently routed guest to a public site")
	}
	if _, why := visitor.grid.selectCitadel(visitor, x.ID, *now); why != "" {
		t.Fatal("public site not visitable", why)
	}
	w = deckReload(t, w)
	y := w.hub.Yards[x.ID]
	if y.Corporation != g.ID || !y.management(&w.hub, leader.ID) || y.allows(&w.hub, owner.ID) || len(sites(leader.ID)) != 1 {
		t.Fatal("lost ownership after restart")
	}
}

func TestCorporateMarketCut(t *testing.T) {
	w, p, _, x := tradingBase(t)
	g := w.hub.Network.member(p.ID)
	b := slotPilot(t, w, "buyer", 0, 0)
	const sku = 6606
	acquire(t, w, p, sku, 14)
	doDeck(t, w, p, sku, workRequest{Action: "yardKeep", Count: 14, Ticket: x.ID})
	doDeck(t, w, p, sku, workRequest{Action: "yardList", Count: 14, Ticket: x.ID, Price: 1234, Days: 1})
	ask := w.hub.Yards[x.ID].Stalls[0]
	r := workRequest{Action: "yardDeal", Count: 4, Ticket: x.ID, Node: int(ask.Ref), Price: 1234}
	cmd, _ := deckPreview(t, w, b, sku, r)
	balance := b.Credits
	const cut = 394
	g.Bank = maxBalance - cut + 1
	denyDeck(t, w, b, sku, r)
	badDeck(t, w, b, cmd)
	if g.Bank != maxBalance-cut+1 || w.hub.Yards[x.ID].Stalls[0].Count != 14 || b.Credits != balance {
		t.Fatal("overflow changed inventory or money")
	}
	g.Bank = maxBalance - cut
	doDeck(t, w, b, sku, r)
	badDeck(t, w, b, cmd)
	if g.Bank != maxBalance || w.hub.Markets.Investors[p.ID].clearing() != 4542 || balance-b.Credits != 4936 {
		t.Fatal("revenue split")
	}
	e := g.Records[len(g.Records)-1]
	if e.Balance != g.Bank || e.Delta != cut || !strings.Contains(e.Label, x.Title) {
		t.Fatal(e)
	}
	w = deckReload(t, w)
	if w.hub.Network.member(p.ID).Bank != maxBalance || w.hub.Markets.Investors[p.ID].clearing() != 4542 {
		t.Fatal("settlement changed after restart")
	}
}

func TestCorporateSafetyCustody(t *testing.T) {
	w, a, now, x := tradingBase(t)
	b := slotPilot(t, w, "director", 0, 0)
	g := admitCorporateMember(t, w, a, b)
	const sku = 6606
	acquire(t, w, a, sku, 4)
	doDeck(t, w, a, sku, workRequest{Action: "yardKeep", Count: 2, Ticket: x.ID, Mode: "shared"})
	doDeck(t, w, a, sku, workRequest{Action: "yardKeep", Count: 2, Ticket: x.ID})
	w.Command(a.ID, Command{Op: "guild", Mode: "rank", Target: b.ID, Ref: g.ID, Value: 3})
	w.Command(a.ID, Command{Op: "guild", Mode: "leave", Ref: g.ID})
	w.Command(b.ID, Command{Op: "guild", Mode: "leave", Ref: g.ID})
	if b.guild() != g.ID {
		t.Fatal("dissolved while owning facility")
	}
	x = w.hub.Yards[x.ID]
	w.hub.evacuate(x, *now)
	w.hub.dismissPost(x)
	var private, shared int64
	for key, lot := range w.hub.Safety {
		if lot.Free {
			continue
		}
		if lot.Corporation == g.ID {
			shared = key
		} else if lot.Owner == a.ID {
			private = key
		}
	}
	if private == 0 || shared == 0 {
		t.Fatal(w.hub.Safety)
	}
	w.Command(b.ID, Command{Op: "guild", Mode: "leave", Ref: g.ID})
	if b.guild() != g.ID {
		t.Fatal("orphaned corporate escrow")
	}
	w = deckReload(t, w)
	a, b = w.registry[a.ID], w.registry[b.ID]
	r := workRequest{Action: "yardRelease", Ticket: shared, Count: 2}
	denyDeck(t, w, b, sku, r)
	*now += 5 * 86400
	denyDeck(t, w, a, sku, r)
	doDeck(t, w, b, sku, r)
	r.Ticket = private
	denyDeck(t, w, b, sku, r)
	doDeck(t, w, a, sku, r)
	w.Command(b.ID, Command{Op: "guild", Mode: "leave", Ref: g.ID})
	if b.guild() != 0 || w.hub.Network.Charters[g.ID] != nil {
		t.Fatal("cannot dissolve after release")
	}
	deckReload(t, w)
}

func TestCorporateCustomsIncome(t *testing.T) {
	w, officer, now := fleetOwner(t)
	p := slotPilot(t, w, "farmer", 0, 0)
	g := w.hub.Network.member(officer.ID)
	*now += anchorWeek
	k := pickArticle("orbit", "customs")
	teachDeck(t, w, officer, 3, 1)
	acquire(t, w, officer, k, 1)
	const planet = 2
	x := authorizeYard(t, w, officer, k, workRequest{Action: "yardDeploy", Mode: "public", Planet: planet, Price: 12})
	*now = x.Finish
	for sku, n := range officeParts() {
		w.hub.Markets.account(officer.ID).at(0).addTraded(sku, n)
	}
	doDeck(t, w, officer, k, workRequest{Action: "yardComplete", Ticket: x.ID})
	*now = w.hub.Yards[x.ID].Ready
	openLanding(t, w, officer, now, x, 0)
	center := matchCenter(climate(0, planet))
	acquire(t, w, p, center, 1)
	r := workRequest{Page: "planet", Action: "piStart", Planet: planet, X: 5000, Y: 5000}
	doDeck(t, w, p, center, r)
	r.Action, r.Count = "piPreset", 24
	raw := landMaterials(0, planet)[0]
	doDeck(t, w, p, raw, r)
	output := w.hub.Markets.Investors[p.ID].Lands[0].Pins[2].Item
	*now += 4*3600 + 899
	teachDeck(t, w, p, 54, 1)
	doDeck(t, w, p, center, workRequest{Action: "piUpgrade", Planet: planet})
	doDeck(t, w, p, 0, workRequest{Action: "piBuild", Planet: planet, Node: 1, Mode: "pad", X: 4510, Y: 4900})
	doDeck(t, w, p, output, workRequest{Action: "piMove", Planet: planet, Node: 1, Link: 4, Count: 20})
	ex := workRequest{Action: "piExport", Planet: planet, Node: 4, Count: 12}
	replay, v := deckPreview(t, w, p, output, ex)
	if v.Quote.Charge != 11 || g.Bank != 0 {
		t.Fatal(v.Quote, g.Bank)
	}
	doDeck(t, w, p, output, ex)
	badDeck(t, w, p, replay)
	if g.Bank != 5 || w.hub.Markets.Investors[officer.ID].clearing() != 0 {
		t.Fatal("customs taxable share", g.Bank)
	}
	ex.Action = "piImport"
	doDeck(t, w, p, output, ex)
	if g.Bank != 7 {
		t.Fatal("import at half rate", g.Bank)
	}
	doDeck(t, w, p, output, workRequest{Action: "piLaunch", Planet: planet, Node: 1, Count: 1})
	if g.Bank != 7 {
		t.Fatal("direct launch bypassed the office", g.Bank)
	}
	w = deckReload(t, w)
	if w.hub.Network.member(officer.ID).Bank != 7 {
		t.Fatal("customs income after restore")
	}
}

func TestCorporateLegacyOwner(t *testing.T) {
	w, p, _, x := tradingBase(t)
	g := w.hub.Network.member(p.ID)
	y := x.clone()
	y.Corporation = 0
	w.hub.publishYard(y)
	b := slotPilot(t, w, "buyer", 0, 0)
	const sku = 6606
	acquire(t, w, p, sku, 14)
	doDeck(t, w, p, sku, workRequest{Action: "yardKeep", Count: 14, Ticket: x.ID})
	doDeck(t, w, p, sku, workRequest{Action: "yardList", Count: 14, Ticket: x.ID, Price: 1234, Days: 1})
	ask := w.hub.Yards[x.ID].Stalls[0]
	r := workRequest{Action: "yardDeal", Count: 4, Ticket: x.ID, Node: int(ask.Ref), Price: 1234}
	v := w.hub.Markets.account(p.ID)
	v.Proceeds = maxExcess - 4935
	denyDeck(t, w, b, sku, r)
	w.hub.Markets.account(p.ID).Proceeds = 0
	doDeck(t, w, b, sku, r)
	v = w.hub.Markets.Investors[p.ID]
	if g.Bank != 0 || v.Proceeds != 4936 || v.Tape[len(v.Tape)-1].Side != "yard-fee" {
		t.Fatal("legacy private owner did not receive both amounts", g.Bank, v.Proceeds)
	}
	deckReload(t, w)
}

func TestCorporateDockedServices(t *testing.T) {
	w := New()
	justiceClock(w)
	p := slotPilot(t, w, "operator", 1, 0)
	q := slotPilot(t, w, "visitor", 1, 0)
	g := found(t, w, p, "MOOR")
	p.Credits = 2_000_000
	admitCorporateMember(t, w, p, q)
	x := openHaven(t, w, p).clone()
	x.Corporation, x.Policy, x.Fee = g.ID, "corp", 10
	w.hub.publishYard(x)
	const sku = 6606
	acquire(t, w, q, sku, 5)
	doDeck(t, w, q, sku, workRequest{Action: "yardKeep", Count: 5, Ticket: x.ID})
	doDeck(t, w, q, sku, workRequest{Action: "yardList", Count: 5, Ticket: x.ID, Price: 1250, Days: 1})
	ask := w.hub.Yards[x.ID].Stalls[0]
	acquire(t, w, p, sku, 9)
	w.Command(p.ID, Command{Op: "undock"})
	orderCitadel(w, p, x)
	untilMoored(t, w, p, x)
	w.Command(p.ID, Command{Op: "guild", Mode: "donate", Value: 1200, Ref: g.ID})
	if g.Bank != 1200 {
		t.Fatal("docked guild", p.notices)
	}
	w.Command(p.ID, Command{Op: "guild", Mode: "withdraw", Value: 1200, Ref: g.ID})
	if g.Bank != 0 {
		t.Fatal("treasury")
	}
	denyDeck(t, w, p, sku, workRequest{Action: "dealer", Price: product(sku).Price, Count: 1})
	denyDeck(t, w, p, sku, workRequest{Action: "yardKeep", Ticket: x.ID, Count: 1})
	denyDeck(t, w, p, sku, workRequest{Action: "yardTake", Ticket: x.ID + 1, Count: 1})
	denyDeck(t, w, p, 5333, workRequest{Action: "yardDeploy", Ticket: x.ID, Mode: "public", Planet: 2})
	d := doDeck(t, w, p, sku, workRequest{Action: "yardDeal", Count: 3, Price: 1250, Node: int(ask.Ref), Ticket: x.ID})
	if d.Port != -1 || d.Stock[sku] != 0 || g.Bank != 375 || w.hub.Yards[x.ID].Vault[p.ID][sku] != 3 || w.hub.Markets.Investors[q.ID].clearing() != 3375 {
		t.Fatal("exchange", g.Bank, d.Port)
	}
	d = doDeck(t, w, p, sku, workRequest{Action: "yardTake", Count: 2, Ticket: x.ID})
	if d.Cargo[sku] != 2 {
		t.Fatal("cargo", d.Cargo)
	}
	d = doDeck(t, w, p, sku, workRequest{Action: "yardKeep", Count: 2, Mode: "shared", Ticket: x.ID})
	if d.Cargo[sku] != 0 || w.hub.Yards[x.ID].Locker[sku] != 2 || w.hub.Markets.Investors[p.ID].kits(1)[sku] != 9 {
		t.Fatal("station, ship and shared cargo overlap")
	}
	fuel := pickArticle("stores", "fuel")
	doDeck(t, w, p, fuel, workRequest{Action: "yardDrain", Count: 1, Ticket: x.ID})
	doDeck(t, w, p, fuel, workRequest{Action: "yardFuel", Count: 1, Ticket: x.ID})
	w = deckReload(t, w)
	if w.registry[p.ID].Citadel != x.ID || w.hub.Yards[x.ID].Vault[p.ID][sku] != 1 || w.hub.Network.member(p.ID).Bank != 375 || w.hub.Markets.Investors[p.ID].kits(1)[sku] != 9 {
		t.Fatal("reloaded inventories")
	}
}
