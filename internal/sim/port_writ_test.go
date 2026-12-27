package sim

import (
	"encoding/json"
	"fmt"
	"testing"
)

// Exercise both owner roles. The winning fleet is in a member corporation.
// Its alliance's executive corporation has separate officers and accounts.
func orbitalTrial(t *testing.T, w *World, tm *int64, arm ...bool) *claimTrial {
	t.Helper()
	var realm int
	for s := range SectorCount {
		if nightClass(s) != 9 || !validPort(s) || schoolSpace(s) || shattered(s) || numWorlds(s) < 8 || numWorlds(s) > 12 {
			continue
		}
		fuel, workers, solar := 0, 0, 0
		for i := 1; i < numWorlds(s); i++ {
			m := planetFlux(s, i)
			if m.Power != 0 {
				solar++
			}
			if m.Output > 0 {
				fuel++
			}
			if m.People > 0 && climate(s, i) == 1 {
				workers++
			}
		}
		if fuel >= 2 && workers >= 1 && solar >= 1 {
			realm = s
			break
		}
	}
	if realm == 0 {
		t.Fatal("no varied constellation")
	}
	var pier *stead
	r := primeCharter(t, w, tm, realm, func(r *claimTrial) {
		if len(arm) > 0 && arm[0] {
			for _, person := range r.p {
				gear, ok := parseEquipment(person.Equipment.Ships[person.Active])
				if !ok {
					t.Fatal("gear")
				}
				gear.Primary = 2
				gear.Slots[1] = 21
				if _, msg := person.priceFitting(gear); msg != "" {
					t.Fatal("primary gun", msg)
				}
				fitNow(t, w, person, gear)
			}
		}
		p := r.p[1]
		a := newPassDesk(t, w, p)
		n := numWorlds(realm)
		acquire(t, w, p, orbitalLift, n)
		for i := n; i > 0; i-- {
			if i == n {
				anchorHook(t, w, r.p[0], i)
				continue
			}
			if climate(realm, i) == 9 {
				continue
			}
			band := planetFlux(realm, i)
			alias := "白昼电站"
			if band.People > 0 {
				alias = "稻浪货场"
			} else if band.Material != 0 {
				alias = "冷井储运"
			}
			x := authorizeYard(t, w, p, orbitalLift, workRequest{Action: "yardDeploy", Mode: "public", Planet: i, Aim: fmt.Sprintf("%s · %02d", alias, i), Profile: a.f.ID, ProfileRevision: a.f.Revision, Price: 9})
			if i <= 2 {
				if stationWorld(realm, i) {
					*tm = max(*tm, x.Finish, x.Ready)
					openLanding(t, w, p, tm, x, 0)
				}
				c := matchCenter(climate(realm, i))
				acquire(t, w, p, c, 1)
				doDeck(t, w, p, c, workRequest{Action: "piStart", Sector: realm, Planet: i, X: 5400, Y: 4200})
				acct := w.hub.Markets.account(p.ID)
				old := acct.fieldAt(realm, i)
				copy := old.copy()
				copy.Office = stockpile{7010: 6}
				acct.putLand(old, copy)
			}
			if climate(realm, i) == 1 {
				pier = x
			}
		}
		denyDeck(t, w, p, orbitalLift, workRequest{Action: "yardDeploy", Mode: "corp", Planet: 1})
		acquire(t, w, p, 5034, 1)
		doDeck(t, w, p, 5034, workRequest{Action: "load", Count: 1})
	}, 80, 80, 80)
	h := &w.hub
	x := h.Yards[r.yard]
	visitHook(t, w, r.p[1], pier, 8)
	authorizeYard(t, w, r.p[1], 5034, workRequest{Action: "yardDeploy", Mode: "private"})
	visitHook(t, w, r.p[1], x, 12)
	a := h.Network.Alliances[r.g[0].Alliance]
	h.Claims = map[int64]*claimWork{x.ID: {a.ID, tapBase - 1}}
	z := r.p[2].grid
	z.runClaim(x, z.posts[r.yard], mandateVotes{side: a.ID, corp: r.g[2].ID, pilot: r.p[2].ID, live: 1}, *tm)
	d := h.Watches[realm]
	if d == nil || len(d.Ports) < 6 || a.Executor != r.g[0].ID || h.Yards[x.ID].Corporation != r.g[2].ID {
		t.Fatal("mandate", d)
	}
	steps(w, 2)
	return r
}
func orbitalView(t *testing.T, r *claimTrial, who int) *portMandate {
	t.Helper()
	_, page := deckPreview(t, r.World, r.p[who], jurisdictionHub, workRequest{Page: "stead", Ticket: r.yard})
	var detail yardDetails
	raw, e := json.Marshal(page.Pages["stead"])
	if e != nil || json.Unmarshal(raw, &detail) != nil {
		t.Fatal("decode details")
	}
	return detail.Mandate
}

func TestPortWritTransfer(t *testing.T) {
	w := New()
	r := orbitalTrial(t, w, justiceClock(w))
	r.reload(t)
	view := orbitalView(t, r, 0)
	if view == nil || view.Reason != "" || view.Executor != r.g[0].ID || view.Balance != r.g[0].Bank || view.Start != *r.tm || view.Expire != *r.tm+sovDay {
		t.Fatal("wrong executive", view)
	}
	if orbitalView(t, r, 1) != nil {
		t.Fatal("opponent saw a mandate")
	}
	member := orbitalView(t, r, 2)
	if member == nil || member.Reason == "" || member.Balance != 0 {
		t.Fatal("claiming corporation acquired executive status", member)
	}
	realm := r.p[0].sector
	if len(view.Ports) != numWorlds(realm)-1 {
		t.Fatal("allied asset included", view)
	}
	t.Log(realmName(realm), view.Estimate, len(view.Ports))
	for i, k := range view.Ports {
		if k.Planet != i+1 || k.Prior != r.g[1].ID || k.Reason != "" {
			t.Fatal("portal list", k)
		}
	}
	first, second := view.Ports[0], view.Ports[1]
	w = r.World
	h := &w.hub
	p := r.p[0]
	hold := func(i int) int { return h.Markets.Investors[r.p[1].ID].fieldAt(realm, i).Office[7010] }
	if hold(1) != 6 || hold(2) != 6 {
		t.Fatal("setup")
	}
	req := workRequest{Page: "stead", Action: "yardPorts", Ticket: r.yard, Mode: "acquire", Path: []int{int(first.Port), int(view.Ports[2].Port)}}
	for _, who := range []int{1, 2} {
		denyDeck(t, w, r.p[who], jurisdictionHub, req)
	}
	bank, left, credits := r.g[0].Bank, r.g[1].Bank, p.Credits
	sealed := h.frozen()
	old, quote := deckPreview(t, w, p, jurisdictionHub, req)
	offer := quote.Quote.Office
	if offer == nil || offer.Fee != view.Estimate*2 || len(offer.Sites) != 2 || offer.Payer != view.Executor || offer.Funds != bank || quote.Quote.Charge != 0 {
		t.Fatal(quote.Quote)
	}
	doDeck(t, w, p, jurisdictionHub, req)
	b := h.Yards[first.Port]
	if r.g[0].Bank != bank-offer.Fee || p.Credits != credits || r.g[1].Bank != left || b.Corporation != view.Executor || b.Owner != p.ID || b.Guests != nil || b.Profile != 0 || b.Fee != 0 || b.Policy != "corp" || !b.management(h, p.ID) || b.management(h, r.p[1].ID) || hold(1) != 6 {
		t.Fatal("handover inconsistency", b)
	}
	badDeck(t, w, p, old)
	denyDeck(t, w, p, jurisdictionHub, req)
	req.Mode = "scrap"
	req.Path = []int{int(second.Port)}
	site := h.Yards[second.Port]
	visitHook(t, w, r.p[1], site, 10)
	z := r.p[1].grid
	z.checkYards(0)
	if z.posts[site.ID] == nil {
		t.Fatal("actor")
	}
	doDeck(t, w, p, jurisdictionHub, req)
	z.checkYards(0)
	if h.Yards[site.ID] != nil || hold(2) != 0 || hold(1) != 6 || z.posts[site.ID] != nil || r.g[0].Bank != bank-offer.Fee {
		t.Fatal("demolition")
	}
	if sealed.Watches[realm].Ports[0].Closed != 0 || sealed.Yards[first.Port].Corporation != r.g[1].ID || sealed.Markets.Investors[r.p[1].ID].fieldAt(realm, 2).Office[7010] != 6 {
		t.Fatal("write through frozen ledger")
	}
	r.reload(t)
	cur := orbitalView(t, r, 0)
	if cur.Ports[0].Status != "acquire" || cur.Ports[1].Status != "scrap" || cur.Ports[0].Cost != view.Estimate || cur.Ports[1].Cost != 0 {
		t.Fatal("receipt after load")
	}
}

func TestPortWritBoundary(t *testing.T) {
	w := New()
	r := orbitalTrial(t, w, justiceClock(w))
	h := &r.hub
	v := orbitalView(t, r, 0)
	x := h.Yards[r.yard]
	p := r.p[0]
	g := r.g[0]
	a := h.Network.Alliances[g.Alliance]
	b, c := v.Ports[0], v.Ports[1]
	req := workRequest{Action: "yardPorts", Page: "stead", Ticket: r.yard, Mode: "acquire", Path: []int{int(b.Port)}}
	for _, list := range [][]int{nil, {0}, {int(r.yard)}, {int(b.Port), int(b.Port)}, {int(c.Port), -1}, {int(b.Port), int(c.Port), int(h.Serial + 1)}} {
		bad := req
		bad.Path = list
		denyDeck(t, w, p, jurisdictionHub, bad)
	}
	bank := g.Bank
	g.Bank = v.Estimate - 1
	denyDeck(t, w, p, jurisdictionHub, req)
	g.Bank = bank
	old, q := deckPreview(t, w, p, jurisdictionHub, req)
	if q.Quote.Office == nil {
		t.Fatal("missing statement")
	}
	g.Bank--
	badDeck(t, w, p, old)
	g.Bank = bank
	g.Members[p.ID] = 1
	if m := h.portMandate(p, x, *r.tm); m.Reason == "" || m.Balance != 0 {
		t.Fatal("demotion", m)
	}
	g.Members[p.ID] = 3
	a.Executor = r.g[2].ID
	if m := h.portMandate(p, x, *r.tm); m.Reason == "" || m.Balance != 0 {
		t.Fatal("former executor", m)
	}
	a.Executor = g.ID
	former := r.g[1].Alliance
	r.g[1].Alliance = g.Alliance
	if m := h.portMandate(p, x, *r.tm); m.Ports[0].Reason == "" {
		t.Fatal("new ally is at risk")
	}
	r.g[1].Alliance = former
	f := h.Yards[b.Port].clone()
	f.Title = "账单复核"
	h.publishYard(f)
	badDeck(t, w, p, old)
	*r.tm = v.Expire - 1
	h.recheckDefense(*r.tm)
	late, offer := deckPreview(t, w, p, jurisdictionHub, req)
	if late.Target == "" || offer.Quote.Office == nil {
		t.Fatal("window closed early", offer.Quote)
	}
	*r.tm++
	h.recheckDefense(*r.tm)
	if cur := orbitalView(t, r, 0); cur.Reason == "" || cur.Expire != v.Expire {
		t.Fatal("expiry", cur)
	}
	badDeck(t, w, p, late)
	if h.Yards[b.Port].Corporation != b.Prior || g.Bank != bank {
		t.Fatal("post deadline execution")
	}
}
func TestPortWritRetirement(t *testing.T) {
	w := New()
	r := orbitalTrial(t, w, justiceClock(w))
	h := &w.hub
	v := orbitalView(t, r, 0)
	x := h.Yards[r.yard]
	var dock, energy int64
	for _, b := range v.Ports {
		if b.Attached {
			dock = b.Port
		}
		if b.Power > 0 {
			energy = b.Port
		}
	}
	if dock == 0 || energy == 0 {
		t.Fatal("fixtures incomplete")
	}
	var den *stead
	for _, b := range h.Yards {
		if b.Den.Host == dock {
			den = b
		}
	}
	if den == nil {
		t.Fatal("missing satellite")
	}
	*r.tm = max(den.Finish+1, *r.tm)
	h.recheckDefense(*r.tm)
	base := h.localSources(x, *r.tm)
	if base.Planetary == 0 || base.Local == 0 {
		t.Fatal("local resources missing", base)
	}
	req := workRequest{Action: "yardPorts", Page: "stead", Ticket: r.yard, Mode: "scrap", Path: []int{int(dock), int(energy)}}
	p := r.p[0]
	_, q := deckPreview(t, w, p, jurisdictionHub, req)
	if len(q.Quote.Office.Sites) != 2 {
		t.Fatal("missing review")
	}
	pier := h.Yards[dock]
	expected, _ := h.headcount(pier, *r.tm)
	outage := planetFlux(x.Realm, h.Yards[energy].Planet).Power
	doDeck(t, w, p, jurisdictionHub, req)
	next := h.localSources(x, *r.tm)
	if next.Local != base.Local-expected || next.Planetary != base.Planetary-outage || !h.Yards[den.ID].Den.Detached {
		t.Fatal("outage and attachment", base, next)
	}
	r.reload(t)
}
func TestPortWritIdentity(t *testing.T) {
	w := New()
	r := orbitalTrial(t, w, justiceClock(w))
	h := &w.hub
	v := orbitalView(t, r, 0)
	x := h.Yards[r.yard]
	p := r.p[0]
	first := v.Ports[0]
	req := workRequest{Action: "yardPorts", Page: "stead", Ticket: r.yard, Mode: "scrap", Path: []int{int(first.Port), int(v.Ports[1].Port)}}
	old, _ := deckPreview(t, w, p, jurisdictionHub, req)
	repl := h.Yards[first.Port].clone()
	h.dismissPost(repl, *r.tm)
	repl.ID = h.next()
	h.publishYard(repl)
	h.recheckDefense(*r.tm)
	v = orbitalView(t, r, 0)
	if v.Ports[0].Reason == "" || v.Ports[0].Port != first.Port {
		t.Fatal("writ reissued to a replacement")
	}
	badDeck(t, w, p, old)
	denyDeck(t, w, p, jurisdictionHub, req)
	req.Path[0] = int(repl.ID)
	denyDeck(t, w, p, jurisdictionHub, req)
	for _, id := range req.Path {
		if h.Yards[int64(id)] == nil {
			t.Fatal("partially committed demolition")
		}
	}
	for i := range 8 {
		bad := h.frozen()
		d := bad.Watches[x.Realm]
		b := &d.Ports[0]
		switch i {
		case 0:
			b.Port = repl.ID
			b.Planet++
		case 1:
			b.Port = d.Ports[1].Port
		case 2:
			b.Tag = "<b>"
		case 3:
			b.Beneficiary = 1
		case 4:
			b.Status = "scrap"
			b.Beneficiary = 1
			b.Closed = v.Expire
		case 5:
			b.Status = "acquire"
			b.Beneficiary = 1
			b.Closed = v.Start
		case 6:
			b.Status = "invalid"
		case 7:
			b.Prior = bad.Serial + 1
		}
		if bad.validateDefense() == nil {
			t.Fatal("accepted broken notice", i)
		}
	}
	if h.validateDefense() != nil {
		t.Fatal("invalidated original ledger")
	}
	h.dismissPost(x, *r.tm)
	if h.Watches[x.Realm] != nil || h.portMandate(p, x, *r.tm) != nil {
		t.Fatal("survived loss of title")
	}
	r.reload(t)
}

func TestPortWritRouteAndBalance(t *testing.T) {
	w := New()
	r := orbitalTrial(t, w, justiceClock(w))
	h := &w.hub
	p := r.p[0]
	a := h.Network.Alliances[r.g[0].Alliance]
	x := h.Yards[r.yard]
	v := orbitalView(t, r, 0)
	check := func(n int) {
		t.Helper()
		rows := h.defenseReport(a, *r.tm).Rows
		if len(rows) != 1 || rows[0].Until != v.Expire || rows[0].Orbitals != len(v.Ports) || rows[0].Pending != n {
			t.Fatal("wrong defense report", rows)
		}
	}
	check(len(v.Ports))
	req := workRequest{Action: "yardPorts", Page: "stead", Ticket: r.yard, Mode: "acquire"}
	var tank int64
	for _, b := range v.Ports {
		req.Path = append(req.Path, int(b.Port))
		if b.Material > 0 {
			tank = b.Port
		}
	}
	w.shiftRealm(p, mouth{0, 0}, 8)
	if m := orbitalView(t, r, 0); m == nil || m.Reason == "" || len(m.Ports) != len(v.Ports) {
		t.Fatal("remote report", m)
	}
	denyDeck(t, w, p, jurisdictionHub, req)
	w.shiftRealm(p, mouth{x.Realm, x.Way}, 9)
	before := h.yard(tank, *r.tm)
	if before.Secured == 0 || before.Surplus == 0 {
		t.Fatal("empty stock")
	}
	price := len(req.Path) * v.Estimate
	r.g[0].Bank = price - 1
	denyDeck(t, w, p, jurisdictionHub, req)
	r.g[0].Bank = price
	doDeck(t, w, p, jurisdictionHub, req)
	if r.g[0].Bank != 0 || h.Yards[tank].Secured != before.Secured || h.Yards[tank].Surplus != before.Surplus || h.Yards[tank].Turn != before.Turn {
		t.Fatal("reagent or payment loss")
	}
	check(0)
	for _, y := range h.Yards {
		if y.Den.Host != 0 && (y.Den.Detached || y.Owner != r.p[1].ID) {
			t.Fatal("satellite was confiscated")
		}
	}
	r.reload(t)
}
