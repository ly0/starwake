package sim

import (
	"bytes"
	"encoding/json"
	"math"
	"strings"
	"testing"
)

func fleetOwner(t *testing.T) (*World, *pilot, *int64) {
	t.Helper()
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "builder", 0, 0)
	found(t, w, p, "LIGHT")
	p.Credits = maxBalance / 2
	return w, p, now
}
func authorizeYard(t *testing.T, w *World, p *pilot, k int, r workRequest) *stead {
	t.Helper()
	before := w.hub.Serial
	doDeck(t, w, p, k, r)
	if before == w.hub.Serial {
		t.Fatal("deployment did not allocate serial")
	}
	x := w.hub.Yards[w.hub.Serial]
	if x == nil || x.Item != k || x.Owner != p.ID {
		t.Fatal("not deployed", x)
	}
	return x
}
func TestSteadConstruction(t *testing.T) {
	w, p, now := fleetOwner(t)
	guest := slotPilot(t, w, "guest", 0, 0)
	r := workRequest{Action: "yardDeploy", Page: "stead", Planet: 1, Mode: "corp", Price: 3, Slot: 20}
	item := pickArticle("works", "works")
	acquire(t, w, p, item, 1)
	denyDeck(t, w, p, item, r)
	*now += anchorWeek - 1
	denyDeck(t, w, p, item, r)
	*now++
	x := authorizeYard(t, w, p, item, r)
	id := x.ID
	if x.Finish != *now+900+86400 || x.phase(*now) != "部署易损期" || x.shielded(*now) || x.shielded(x.Finish) {
		t.Fatal(x)
	}
	for i := range geo.Stars[0].Ways {
		if math.Round(orbitAU(0, x.Way, i)*kmAU) < 1000 {
			t.Fatal("anchor too close", i)
		}
	}
	*now += 900
	if !x.shielded(*now) || x.phase(*now) != "锚定中" {
		t.Fatal("no anchoring")
	}
	core := matchArticle("heart", func(c article) bool { return c.n("key") == x.coreType() })
	req := func(action string) workRequest { return workRequest{Action: action, Page: "stead", Ticket: id} }
	acquire(t, w, p, core, 1)
	denyDeck(t, w, p, core, req("yardCore"))
	*now += 86400
	denyDeck(t, w, guest, core, req("yardCore"))
	denyDeck(t, w, p, pickArticle("heart", "heart"), req("yardCore"))
	doDeck(t, w, p, core, req("yardCore"))
	service := pickArticle("service", "forge")
	acquire(t, w, p, service, 2)
	denyDeck(t, w, p, service, req("yardFit"))
	*now += 900
	doDeck(t, w, p, service, req("yardFit"))
	denyDeck(t, w, p, service, req("yardFit"))
	denyDeck(t, w, p, service, req("yardEnable"))
	fuel := pickArticle("stores", "fuel")
	need := w.hub.Yards[id].fuelNeed(product(service), true)
	if need != 648 {
		t.Fatal("fuel bonus", need)
	}
	acquire(t, w, p, fuel, 2000)
	fill := req("yardFuel")
	fill.Count = need + 9
	doDeck(t, w, p, fuel, fill)
	doDeck(t, w, p, service, req("yardEnable"))
	x = w.hub.Yards[id]
	if !x.warm() || x.Fuel != 9 || x.rate() != 9 || !x.service("forge", *now) {
		t.Fatal("fuel", x)
	}
	q := req("yardPermit")
	q.Mode = "public"
	q.Price = 5
	doDeck(t, w, p, 0, q)
	*now += 7150
	// The escrow is a server-side resource reservation and consumes the
	// quoted physical materials, even when pilot or industry go offline.
	k := patrolOne()
	build := req("yardBuild")
	build.Count = 1
	_, d := deckPreview(t, w, guest, k, build)
	sheet := d.Pages["stead"].(map[string]any)["plan"]
	var m assemblyPlan
	raw, _ := json.Marshal(sheet)
	json.Unmarshal(raw, &m)
	if m.Service != "forge" || len(m.Inputs) != 3 || m.Seconds <= 100 || m.Seconds >= 300 || !m.Measured {
		t.Fatalf("plan %+v", m)
	}
	for a, n := range m.Inputs {
		acquire(t, w, guest, a, n)
	}
	doDeck(t, w, guest, k, build)
	y := w.hub.Yards[id]
	if len(y.Jobs) != 1 || w.hub.Network.member(p.ID).Bank != m.Fee*5/7 || w.hub.Markets.Investors[p.ID].clearing() != 0 || m.Fee*5/7 == 0 || x.Fuel != 9 {
		t.Fatal("bad production cut")
	}
	receipt := req("yardDeliver")
	receipt.Node = int(y.Jobs[0].ID)
	*now += 500
	_, d = deckPreview(t, w, guest, k, receipt)
	if d.Quote.Blocked == "" || w.hub.Yards[id].Jobs[0].Pause != *now-450 || w.hub.Yards[id].Fuel != 0 {
		t.Fatal("job did not pause", w.hub.Yards[id])
	}
	w = deckReload(t, w)
	p = w.registry["builder"]
	guest = w.registry["guest"]
	*now += coldLimit
	if !w.hub.Yards[id].stripped(*now) {
		t.Fatal("not abandoned")
	}
	doDeck(t, w, p, fuel, fill)
	doDeck(t, w, p, service, req("yardEnable"))
	denyDeck(t, w, guest, k, receipt)
	*now += int64(m.Seconds)
	doDeck(t, w, guest, k, receipt)
	denyDeck(t, w, guest, k, receipt)
	doDeck(t, w, p, service, req("yardDisable"))
	doDeck(t, w, p, service, req("yardRemove"))
	doDeck(t, w, p, 0, req("yardRemoveAll"))
	denyDeck(t, w, p, 0, req("yardScoop"))
	*now += anchorWeek
	doDeck(t, w, p, 0, req("yardScoop"))
	mine := w.hub.Markets.Investors[p.ID].kits(0)
	if mine[item] != 1 || mine[core] != 1 || mine[service] != 2 || w.hub.Yards[id] != nil {
		t.Fatal("recovery")
	}
	deckReload(t, w)
}

func TestSteadMobile(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "field", 0, 0)
	k := pickArticle("mobile", "depot")
	hold := pickArticle("kit", "probe")
	acquire(t, w, p, k, 1)
	acquire(t, w, p, hold, 4)
	doDeck(t, w, p, k, workRequest{Action: "load", Count: 1})
	doDeck(t, w, p, hold, workRequest{Action: "load", Count: 4})
	p.grid.command(p, Command{Op: "undock"})
	r := workRequest{Action: "yardDeploy", Mode: "private"}
	denyDeck(t, w, p, k, r)
	toPlanet(t, w, p)
	x := authorizeYard(t, w, p, k, r)
	if x.Finish != *now+60 || len(p.grid.posts) != 1 || x.MaxAge != *now+30*86400 {
		t.Fatal(x)
	}
	store := workRequest{Action: "yardKeep", Count: 4, Ticket: x.ID}
	denyDeck(t, w, p, hold, store)
	*now += 60
	doDeck(t, w, p, hold, store)
	denied := workRequest{Action: "yardScoop", Ticket: x.ID}
	denyDeck(t, w, p, 0, denied)
	w = deckReload(t, w)
	p = w.registry[p.ID]
	steps(w, 6)
	a := p.grid.posts[x.ID]
	if a == nil || a.Name == "" {
		t.Fatal("missing depot after restart")
	}
	guest := onSurvey(t, w, "jewel", 0, 4)
	if p.grid.liability(guest, &a.Entity, *now) != suspect {
		t.Fatal("depot rules")
	}
	store.Action = "yardTake"
	denyDeck(t, w, guest, hold, store)
	doDeck(t, w, p, hold, store)
	z := p.grid
	z.damagePost(guest, &a.Entity, 600000, &guest.ship, "pulse")
	if !a.Immortal || w.hub.Yards[x.ID].Reinforced != *now+48*3600 {
		t.Fatal("reinforcement")
	}
	doDeck(t, w, p, 0, denied)
	if p.Load[k] != 1 || p.Load[hold] != 4 || len(z.posts) != 0 || w.hub.Yards[x.ID] != nil {
		t.Fatal("missing scoop")
	}
	deckReload(t, w)
}
func TestSteadAccess(t *testing.T) {
	w, p, now := fleetOwner(t)
	*now += anchorWeek
	k := pickArticle("orbit", "customs")
	teachDeck(t, w, p, 3, 1)
	acquire(t, w, p, k, 2)
	r := workRequest{Action: "yardDeploy", Mode: "private", Planet: 1, Price: 12}
	x := authorizeYard(t, w, p, k, r)
	denyDeck(t, w, p, k, r)
	guest := slotPilot(t, w, "visitor", 0, 0)
	*now = x.Finish
	denyDeck(t, w, p, k, workRequest{Action: "yardComplete", Ticket: x.ID})
	a := w.hub.Markets.account(p.ID)
	for id, n := range officeParts() {
		a.at(0).addTraded(id, n)
	}
	doDeck(t, w, p, k, workRequest{Action: "yardComplete", Ticket: x.ID})
	x = w.hub.Yards[x.ID]
	*now = x.Ready
	t1 := workTx{p: guest, h: &w.hub, now: *now}
	pol := t1.taxPolicy(0, 1)
	if pol.Open || pol.Owner != x.Title || pol.source == nil || pol.source.Corporation != w.hub.Network.member(p.ID).ID || pol.Fee != 12 {
		t.Fatal(pol)
	}
	allow := workRequest{Action: "yardGuest", Ticket: x.ID, Aim: guest.ID, Slot: 1}
	doDeck(t, w, p, 0, allow)
	if !t1.taxPolicy(0, 1).Open {
		t.Fatal("no access")
	}
	allow.Slot = -1
	doDeck(t, w, p, 0, allow)
	if t1.taxPolicy(0, 1).Open {
		t.Fatal("access not revoked")
	}
	w.Command(p.ID, Command{Op: "guild", Mode: "leave"})
	if w.hub.Network.member(p.ID) == nil {
		t.Fatal("ownerless building")
	}
	p.grid.command(p, Command{Op: "undock"})
	sounding(t, w, p, Command{Mode: "yard", Ref: x.ID}, true)
	finishReach(t, w, p, x.Way)
	if a := p.grid.posts[x.ID]; a == nil || a.Kind != "habitat" || a.Principal != p.ID || !x.inRange(p.grid, p, 5) {
		t.Fatal("physical access")
	}
	w = deckReload(t, w)
	next := w.registry[p.ID]
	steps(w, 6)
	if !x.inRange(next.grid, next, 5) {
		t.Fatal("failed position restoration")
	}
}
func TestSteadCoverage(t *testing.T) {
	w := New()
	now := justiceClock(w)
	var vessels []*stead
	for _, v := range harbors.Articles {
		if v.deployable() {
			vessels = append(vessels, &stead{Item: v.ID, Realm: 0})
		}
	}
	if len(vessels) < 120 {
		t.Fatal(len(vessels))
	}
	var missing []string
	assembled := 0
	for _, v := range harbors.Articles {
		if v.Group != "base" && v.Group != "module" && v.Group != "rig" || v.deployable() {
			continue
		}
		found := false
		for _, x := range vessels {
			for _, realm := range []int{0, moveBand(9)[0]} {
				y := x.clone()
				y.Realm = realm
				if y.coreType() != 0 && v.Role == "heart" && v.n("key") == y.coreType() {
					found = true
					break
				}
				y.Parts = []hardpoint{{Item: v.ID, On: true, Done: *now}}
				if _, reason := y.calculate(); reason == "" {
					found = true
					break
				}
			}
			if found {
				assembled++
				break
			}
		}
		if !found {
			missing = append(missing, v.Name)
		}
	}
	if len(missing) > 0 {
		t.Fatalf("%d unavailable %s", len(missing), strings.Join(missing[:min(10, len(missing))], " / "))
	}
	if len(vessels)+assembled != 350+74+175+2 {
		t.Fatal("total", len(vessels), assembled)
	}
}
func TestSteadSnapshots(t *testing.T) {
	w, p, now := fleetOwner(t)
	*now += anchorWeek
	k := pickArticle("haven", "haven")
	acquire(t, w, p, k, 1)
	x := authorizeYard(t, w, p, k, workRequest{Action: "yardDeploy", Mode: "public", Planet: 1})
	frozen := w.hub.frozen()
	old, _ := json.Marshal(frozen.Yards)
	doDeck(t, w, p, 0, workRequest{Action: "yardPermit", Ticket: x.ID, Mode: "corp", Price: 15})
	after, _ := json.Marshal(frozen.Yards)
	if !bytes.Equal(old, after) {
		t.Fatal("mutable snapshot")
	}

}

func tradingBase(t *testing.T) (*World, *pilot, *int64, *stead) {
	t.Helper()
	w, p, clock := fleetOwner(t)
	*clock += anchorWeek
	for _, id := range []int{5333, 5406} {
		acquire(t, w, p, id, 1)
	}
	x := authorizeYard(t, w, p, 5333, workRequest{Action: "yardDeploy", Planet: 1, Mode: "public", Price: 8})
	key := matchArticle("heart", func(a article) bool { return a.n("key") == x.coreType() })
	acquire(t, w, p, key, 1)
	*clock = x.Finish
	doDeck(t, w, p, key, workRequest{Action: "yardCore", Ticket: x.ID})
	*clock += 900
	acquire(t, w, p, 7017, 8000)
	doDeck(t, w, p, 7017, workRequest{Action: "yardFuel", Count: 8000, Ticket: x.ID})
	doDeck(t, w, p, 5406, workRequest{Action: "yardFit", Ticket: x.ID})
	doDeck(t, w, p, 5406, workRequest{Action: "yardEnable", Ticket: x.ID})
	return w, p, clock, w.hub.Yards[x.ID]
}
func TestSteadLocalMarket(t *testing.T) {
	w, p, now, x := tradingBase(t)
	s := slotPilot(t, w, "retailer", 0, 0)
	b := slotPilot(t, w, "shopper", 0, 0)
	sku := 6606
	acquire(t, w, s, sku, 14)
	r := workRequest{Action: "yardKeep", Count: 14, Ticket: x.ID}
	doDeck(t, w, s, sku, r)
	r.Action = "yardList"
	r.Price = 1234
	r.Days = 1
	doDeck(t, w, s, sku, r)
	posted := w.hub.Yards[x.ID]
	if len(posted.Stalls) != 1 || posted.floorSpace(s.ID) != 70 || !posted.hasCustody(s.ID) {
		t.Fatal(posted.Stalls)
	}
	r.Node = int(posted.Stalls[0].Ref)
	r.Action = "yardDeal"
	r.Count = 4
	denyDeck(t, w, s, sku, r)
	replay, _ := deckPreview(t, w, b, sku, r)
	doDeck(t, w, b, sku, r)
	badDeck(t, w, b, replay)
	cash := w.hub.Markets.Investors
	if w.hub.Network.member(p.ID).Bank != 394 || cash[p.ID].clearing() != 0 || cash[s.ID].clearing() != 4542 || w.hub.Yards[x.ID].Vault[b.ID][sku] != 4 {
		t.Fatal("split", w.hub.Network.member(p.ID).Bank, cash[p.ID].clearing(), cash[s.ID].clearing())
	}
	r.Action = "yardCancel"
	r.Count = 10
	denyDeck(t, w, b, sku, r)
	doDeck(t, w, s, sku, r)
	r.Count = 10
	r.Action = "yardList"
	r.Price = 1542
	doDeck(t, w, s, sku, r)
	*now += 86400
	y := w.hub.yard(x.ID, *now)
	if len(y.Stalls) != 0 || y.Vault[s.ID][sku] != 10 || posted.Stalls[0].Count != 14 {
		t.Fatal("expiry, partial or alias")
	}
	w = deckReload(t, w)
	b = w.registry[b.ID]
	r = workRequest{Action: "yardTake", Count: 4, Ticket: x.ID}
	out := doDeck(t, w, b, sku, r)
	if out.Stock[sku] != 4 {
		t.Fatal("missing purchase")
	}
}
