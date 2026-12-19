package sim

import (
	"encoding/json"
	"reflect"
	"strings"
	"testing"
	"time"
)

// Build the same settlement a corporation can place in play. Keep the live
// balance small enough that the heavy network competes with the top survey.
func dispatchPort(t *testing.T, w *World, now *int64, name string) (*pilot, *stead) {
	t.Helper()
	system, list := poweredSystem(t)
	*now = time.Now().Unix() - anchorWeek - 10*86400
	p := slotPilot(t, w, name, system, 0)
	p.Institute = newFaculty(*now)
	for i, c := range harbors.Courses {
		if c.Bridge == 0 {
			p.Institute.Points[i] = courseThreshold(i, 5)
			p.Institute.Injected[i] = true
		}
	}
	for i := range p.Ranks {
		p.Ranks[i] = 5
	}
	g := found(t, w, p, "SUNT")
	*now += anchorWeek
	p.Credits = maxBalance / 2
	w.hub.Network.Frontier[system] = &territory{Sector: system, Owner: g.ID, Name: g.Name}
	for _, n := range list {
		anchorHook(t, w, p, n)
	}
	acquire(t, w, p, 5129, 1)
	x := authorizeYard(t, w, p, 5129, workRequest{Action: "yardDeploy", Mode: "corp", Planet: 1})
	*now = time.Now().Unix() - 30
	equipment := []int{superYardGrid, 5082, 5085, 5088, 5091, 5094, 5097, 5100, 5103, 5106, 5109}
	stock := stockpile{7084: 10000, 5063: 1, 5066: 1, 5081: 1, 5125: 1}
	for _, k := range equipment {
		stock[k] = 1
	}
	stageOrder(w, p, system, stock)
	doDeck(t, w, p, 7084, workRequest{Action: "yardKeep", Ticket: x.ID, Count: 6460, Mode: "shared"})
	for _, k := range equipment {
		doDeck(t, w, p, k, workRequest{Action: "yardFit", Ticket: x.ID})
	}
	doDeck(t, w, p, superYardGrid, workRequest{Action: "yardEnable", Ticket: x.ID})
	x = w.hub.Yards[x.ID]
	u := w.hub.energyAccount(x, *now)
	if u.Installed <= u.Potential || u.Labor >= 29500 && u.Power >= 3050 || u.Active != 1 || x.Locker[7084] != 1155 {
		t.Fatalf("unexpected grid %+v", u)
	}
	return p, x
}
func TestHubPriorityPermitsAndIrrecoverableRemoval(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p, x := dispatchPort(t, w, now, "gridadmin")
	id := x.ID
	guest := slotPilot(t, w, "guest", p.sector, 0)
	_, page := deckPreview(t, w, guest, 5129, workRequest{Page: "stead", Ticket: id})
	var detail yardDetails
	raw, e := json.Marshal(page.Pages["stead"])
	if e != nil || json.Unmarshal(raw, &detail) != nil || detail.Settings == nil || len(detail.Settings.Parts) != 0 || detail.Overview != nil || detail.Load != nil || detail.Settings.Turn != 0 {
		t.Fatal("foreigner can inspect upgrade dispatch")
	}
	priority := workRequest{Action: "yardPrioritize", Node: 1, Link: 0, Ticket: id}
	denyDeck(t, w, guest, 5082, priority)
	denyDeck(t, w, p, 5081, priority)
	for _, n := range []int{-1, 1, 11, 200} {
		r := priority
		r.Link = n
		denyDeck(t, w, p, 5082, r)
	}
	denyDeck(t, w, p, 5081, workRequest{Action: "yardFit", Ticket: id})
	denyDeck(t, w, p, 5082, workRequest{Action: "yardEnable", Ticket: id, Node: 1})
	stale, _ := deckPreview(t, w, p, 5082, priority)
	doDeck(t, w, p, 5082, priority)
	badDeck(t, w, p, stale)
	enable := workRequest{Action: "yardEnable", Ticket: id}
	_, bill := deckPreview(t, w, p, 5082, enable)
	if bill.Quote == nil || !strings.Contains(bill.Quote.Warning, product(superYardGrid).Name) {
		t.Fatal("no specific displacement warning", bill.Quote)
	}
	doDeck(t, w, p, 5082, enable)
	if !x.Parts[0].On || x.Parts[0].Item != superYardGrid {
		t.Fatal("mutated published state")
	}
	w = deckReload(t, w)
	p = w.registry[p.ID]
	x = w.hub.Yards[id]
	if !x.Parts[0].On || x.Parts[1].Cut != "priority" || x.Parts[1].enabled() || x.Turn != 0 {
		t.Fatal(x.Parts)
	}
	remove := workRequest{Action: "yardRemove", Ticket: id}
	denyDeck(t, w, p, 5082, remove)
	remove.Mode = "destroy"
	doDeck(t, w, p, 5082, remove)
	if w.hub.Markets.account(p.ID).at(p.sector).traded(5082) != 0 || w.hub.Yards[id].heavyGrid() {
		t.Fatal("refund or free restart")
	}
	denyDeck(t, w, p, superYardGrid, enable)
	doDeck(t, w, p, 5081, workRequest{Action: "yardFit", Ticket: id})
	doDeck(t, w, p, 5063, workRequest{Action: "yardFit", Ticket: id})
	denyDeck(t, w, p, 5066, workRequest{Action: "yardFit", Ticket: id})
	stageOrder(w, p, p.sector, stockpile{7084: 5000})
	doDeck(t, w, p, 7084, workRequest{Action: "yardKeep", Ticket: id, Count: 5000, Mode: "shared"})
	doDeck(t, w, p, superYardGrid, enable)
	if y := w.hub.Yards[id]; !y.heavyGrid() || y.Locker[7084] != 850 {
		t.Fatal("restart not paid")
	}
}
func TestHubSupplyEdgesAndDebt(t *testing.T) {
	id, sites := poweredSystem(t)
	w, p, clock := shipwright(t, id)
	x := heavyNetwork(t, w, p, clock, sites)
	at := *clock
	// Model a destroyed farm and its replacement under construction.
	for _, m := range w.hub.Yards {
		if m.model().Role == "anchor" {
			y := m.clone()
			y.Finish = at + 4*3600 + 123
			w.hub.publishYard(y)
		}
	}
	*clock = at + 3600*4
	z := w.hub.yard(x.ID, *clock)
	if z.Parts[0].On || !z.Parts[0].Arrears || !z.Parts[0].suspended() || z.Locker[7084] != 90 || z.Turn != at+5*3600 {
		t.Fatal("standby", z.Parts, z.Turn, z.Locker)
	}
	w = deckReload(t, w)
	*clock += 123
	y := w.hub.yard(x.ID, *clock)
	if !y.heavyGrid() || y.Parts[0].Arrears || y.Locker[7084] != 0 || z.Locker[7084] != 90 {
		t.Fatal("restore", y.Parts, y.Locker)
	}
	for i := 0; i < 5; i++ {
		if w.hub.yard(x.ID, *clock) != y {
			t.Fatal("idle read rewrote meter")
		}
	}
	*clock = at + 3600*5
	b := w.hub.yard(x.ID, *clock)
	if b.Parts[0].Cut != "dry" || b.Parts[0].enabled() || b.Turn != 0 {
		t.Fatal("depleted", b.Parts)
	}
	b = b.clone()
	b.Locker = stockpile{7084: 6000}
	if w.hub.settleHub(b, *clock+86400*3650, nil).heavyGrid() {
		t.Fatal("depleted cannot self-start")
	}
	// Stable clocks and a sustained outage must agree with single-hour
	// readings. No old missed months can be charged retroactively.
	for _, m := range w.hub.Yards {
		if m.model().Role == "anchor" {
			a := m.clone()
			a.Finish = at + 86400*200 + 17
			w.hub.publishYard(a)
		}
	}
	seed := x.clone()
	seed.Locker = stockpile{7084: 5000}
	seed.Turn = at + 3600
	step := seed
	for n := int64(1); n <= 24*205; n++ {
		step = w.hub.settleHub(step, at+n*3600, nil)
		if n == 24*200+1 && step.Locker[7084] != 4820 {
			t.Fatal("resumption across a boundary", step.Locker)
		}
	}
	late := w.hub.settleHub(seed, at+86400*3650, nil)
	if !reflect.DeepEqual(late, step) || late.Locker[7084] != 50 || late.Parts[0].Cut != "dry" || x.Locker[7084] != 90 {
		t.Fatal("time partition", late.Locker, step.Locker)
	}
}
