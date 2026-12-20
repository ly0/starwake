package sim

import (
	"encoding/json"
	"math"
	"strings"
	"testing"
)

func charterPlot(t *testing.T, flight bool) (*relayTrial, *stead) {
	t.Helper()
	r := buildRelays(t, 2)
	p := r.p[0]
	x := r.hub.Yards[r.post[0]]
	stageOrder(r.World, p, p.sector, stockpile{jammerItem: 3, beaconItem: 1})
	if flight {
		p.equip(Command{Op: "purchase", Item: 5}, *r.tm, 0)
		p.equip(Command{Op: "board", Item: 5}, *r.tm, 0)
		doDeck(t, r.World, p, beaconItem, workRequest{Action: "yardLoad", Count: 1})
		p.grid.command(p, Command{Op: "undock"})
		if p.Active != 5 || p.Docked || p.Truss[beaconItem] != 1 {
			t.Fatal("ship and structure")
		}
	}
	return r, x
}
func (r *relayTrial) plotView(t *testing.T, p *pilot, item, planet int, plan *sitePlan) *siteSurvey {
	t.Helper()
	req := workRequest{Page: "stead", Mode: "license", Planet: planet, Moon: 1, Site: plan}
	var report struct {
		Pages struct {
			Stead yardDetails `json:"stead"`
		} `json:"pages"`
	}
	if err := json.Unmarshal(r.Details(p.ID, Command{Mode: "workshop", Item: item, Work: &req}), &report); err != nil {
		t.Fatal(err)
	}
	page := report.Pages.Stead.Check
	if page == nil || page.Chart == nil || len(page.Checks) != 1 {
		t.Fatal("missing chart", page)
	}
	return page
}

func TestPlotContracts(t *testing.T) {
	r, ref := charterPlot(t, false)
	w, p := r.World, r.p[0]
	d := r.plotView(t, p, beaconItem, ref.Planet, nil).Chart
	t.Log(ref.Title, ref.Planet, ref.Way, len(d.Marks))
	if !d.Contract || d.Boat != nil || d.Seed == 0 || d.Limit != 200 || d.Gate != 1000 || d.Rim != 7000 || len(d.Marks) < 2 {
		t.Fatal(d)
	}
	// 214 km centre to centre. Ref and candidate both have a 7 km
	// radius. A single metre is enough to invalidate this location.
	plan := sitePlan{Ref: ref.ID, Way: ref.Way, East: 213999, Bearing: 37}
	req := workRequest{Page: "stead", Action: "yardDeploy", Mode: "public", Planet: ref.Planet, Site: &plan, Aim: "青屏北灯"}
	check := r.plotView(t, p, beaconItem, ref.Planet, &plan)
	if check.Chart.Nearest == nil || check.Chart.Nearest.Gap != 199999 || check.Checks[0].Site == "" || check.Chart.Arrival != nil || check.Checks[0].Why != check.Checks[0].Site {
		t.Fatal(check.Chart, check.Checks)
	}
	denyDeck(t, w, p, beaconItem, req)
	plan.East++
	check = r.plotView(t, p, beaconItem, ref.Planet, &plan)
	if check.Chart.Site != "" || check.Checks[0].Why != "" || check.Chart.Nearest.Gap != 200000 || check.Chart.Arrival == nil {
		t.Fatal(check.Chart, check.Checks)
	}
	for _, bad := range []func(*sitePlan){
		func(q *sitePlan) { q.Ref = -1 }, func(q *sitePlan) { q.Ref = 1 << 56 }, func(q *sitePlan) { q.Ref = 0 }, func(q *sitePlan) { q.Way++ }, func(q *sitePlan) { q.North = 1150001 }, func(q *sitePlan) { q.Up = -1150001 }, func(q *sitePlan) { q.East = -1 << 62 }, func(q *sitePlan) { q.Bearing = 360 }, func(q *sitePlan) { q.Bearing = -1 },
	} {
		candidate := plan
		bad(&candidate)
		order := req
		order.Site = &candidate
		denyDeck(t, w, p, beaconItem, order)
	}
	cmd, preview := deckPreview(t, w, p, beaconItem, req)
	if cmd.Target == "" || preview.Quote.Scale != ref.Way || !strings.Contains(preview.Quote.Warning, "037°") {
		t.Fatal(preview.Quote)
	}
	// A different legal location, even on the approved orbit, needs a new key.
	cmd.Work.Site.North++
	badDeck(t, w, p, cmd)
	cmd.Work.Site.North--
	cmd.Work.Site.Bearing = 85
	badDeck(t, w, p, cmd)
	plan.Bearing = 37
	member := r.hub.Yards[ref.ID]
	delete(r.hub.Yards, ref.ID)
	stale, _ := deckPreview(t, w, p, beaconItem, req)
	if stale.Target != "" {
		t.Fatal("removed reference")
	}
	r.hub.Yards[ref.ID] = member
	placed := authorizeYard(t, w, p, beaconItem, req)
	if placed.Way != ref.Way || placed.Azimuth != 37 || placed.Pad != [3]float64{214, 0, 0} || placed.Corporation != ref.Corporation {
		t.Fatal(placed)
	}
	r.update(t)
	w, p = r.World, r.p[0]
	x := r.hub.Yards[placed.ID]
	if x.Azimuth != 37 || x.Pad != placed.Pad || x.Way != ref.Way {
		t.Fatal("restart")
	}
	p.grid.command(p, Command{Op: "undock"})
	if err := p.grid.callOnYard(p, x.ID, *r.tm, 0); err != "" {
		t.Fatal("remote order", err)
	}
	finishAtExit(t, w, p, x.Way)
	if gap := x.distance(p.grid, p); math.Abs(gap-2) > .01 {
		t.Fatal("remote offset", gap, p.position())
	}
	visitHook(t, w, p, x, 34)
	steps(w, 6)
	ship := p.grid.objects[postID(x.ID)]
	if ship == nil || ship.X != 214 || ship.Face != (heading{3700, 0}) || p.grid.objects[postID(ref.ID)] == nil {
		t.Fatal("grid registration", ship)
	}
	// Check the self-powered and fleet arrival helper on an offset beacon.
	w.atBeacon(r.p[1], x, *r.tm)
	if math.Abs(x.distance(r.p[1].grid, r.p[1])-5) > .0001 {
		t.Fatal("light offset")
	}
}

func TestPlotBeaconsAndMargins(t *testing.T) {
	r, ref := charterPlot(t, false)
	w, p := r.World, r.p[0]
	plan := sitePlan{Ref: ref.ID, Way: ref.Way, East: 518000, Bearing: 0}
	req := workRequest{Page: "stead", Action: "yardDeploy", Mode: "public", Planet: ref.Planet, Site: &plan, Aim: "望北阵列"}
	plan.East--
	denyDeck(t, w, p, jammerItem, req)
	plan.East++
	x := authorizeYard(t, w, p, jammerItem, req)
	if x.Azimuth != 360 || x.Way != ref.Way {
		t.Fatal(x)
	}
	plan.East = 1039999
	// The bridge is clear. A second array needs 522 km from the first.
	check := r.plotView(t, p, jammerItem, ref.Planet, &plan)
	if check.Chart.Nearest == nil || check.Chart.Nearest.Name != x.Title || check.Chart.Nearest.Gap != 499999 {
		t.Fatal("checks all nearby sites", check.Chart.Nearest)
	}
	denyDeck(t, w, p, jammerItem, req)
	plan.East++
	y := authorizeYard(t, w, p, jammerItem, req)
	plan.East, plan.North, plan.Up = 0, 0, -955432
	q := authorizeYard(t, w, p, jammerItem, req)
	if y.Way != x.Way || q.Way != x.Way || q.Pad[2] != -955.432 {
		t.Fatal("offsets")
	}
	r.update(t)
	if chart := r.plotView(t, r.p[0], relayItem, ref.Planet, nil).Chart; chart.Limit != 500 || chart.Gate != 100000 {
		t.Fatal(chart)
	}
	x = &stead{Item: relayItem}
	if x.needsGap(&stead{Item: 5304}) != 1000 {
		t.Fatal("control tower")
	}
	plan.Bearing = 1
	if why := r.hub.plot(&stead{Realm: ref.Realm, Item: relayItem, Planet: ref.Planet}, &plan, *r.tm, nil); why == "" {
		t.Fatal("manual bridge rotation")
	}
}

func TestPlotStandaloneAndGate(t *testing.T) {
	r, ref := charterPlot(t, false)
	p := r.p[0]
	d := r.plotView(t, p, beaconItem, ref.Planet, nil)
	plan := sitePlan{Way: d.Chart.Seed, East: -1108251, North: 752734, Up: -61245, Bearing: 243}
	req := workRequest{Page: "stead", Action: "yardDeploy", Mode: "public", Planet: ref.Planet, Site: &plan}
	x := authorizeYard(t, r.World, p, beaconItem, req)
	if x.Way != plan.Way || siteMetres(x.plotCenter()) != [3]int{plan.East, plan.North, plan.Up} {
		t.Fatal(x)
	}
	r.update(t)
	// The existing relay remains valid if the market refit, a restart
	// or a later loss of the receiving facility happens during cloak.
	x = r.hub.Yards[r.post[1]]
	x.Pad = [3]float64{-1098.456, 507.803, -713.97}
	p = r.p[0]
	r.at(p, 0)
	r.Command(p.ID, r.order(p, 0))
	point := p.position()
	if !p.receiving() || p.entry.RelaySite != siteMetres(x.plotCenter()) || math.Abs(x.distance(p.grid, p)-12) > .00001 {
		t.Fatal(p.entry, point)
	}
	r.update(t)
	if !r.p[0].receiving() || r.p[0].position().sub(point).length() > .00001 {
		t.Fatal("exit moved")
	}
}

func TestPlotVessel(t *testing.T) {
	r, ref := charterPlot(t, true)
	p, w := r.p[0], r.World
	plan := sitePlan{Way: ref.Way, Ref: ref.ID, East: 574061, North: 83615, Up: -67420, Bearing: 107}
	req := workRequest{Page: "stead", Action: "yardDeploy", Mode: "corp", Planet: ref.Planet, Site: &plan}
	denyDeck(t, w, p, beaconItem, req)
	cast := Command{Op: "explore", Mode: "castPoint", Origin: p.sector + 1, Item: p.grid.info.Orbit, Work: &req, Value: beaconItem}
	first := p.grid.info.Orbit
	raw := w.Command(p.ID, cast)
	if p.Action != "spool" || p.Fix == nil {
		t.Fatalf("departure %s %s", p.Action, string(raw[:min(len(raw), 140)]))
	}
	ticks := 0
	for ; ticks < 1500 && p.Action != "idle"; ticks++ {
		steps(w, 1)
	}
	t.Log("service ship transit", ticks*TickMS, "ms")
	if p.grid.info.Orbit != ref.Way || p.grid.info.Orbit == first || p.Action != "idle" {
		t.Fatal("arrival", p.Action, p.position())
	}
	card := r.plotView(t, p, beaconItem, ref.Planet, &plan)
	if card.Chart.Contract || card.Chart.Range == nil || *card.Chart.Range != 62500 || card.Checks[0].Why != "" {
		t.Fatal(card.Chart, card.Checks)
	}
	last := p.position()
	p.ship.X, p.ship.Y, p.ship.Z = 21, 0, 0
	cast.Item = ref.Way
	denyDeck(t, w, p, beaconItem, req)
	w.Command(p.ID, cast)
	if p.Action != "align" {
		t.Fatal(p.Action)
	}
	for i := 0; i < 600 && p.Action != "idle"; i++ {
		steps(w, 1)
	}
	if p.grid.info.Orbit != ref.Way || p.position().sub(last).length() > 4 {
		t.Fatal(p.position(), last)
	}
	cmd, _ := deckPreview(t, w, p, beaconItem, req)
	if cmd.Target == "" {
		t.Fatal("quote")
	}
	p.ship.X += 300
	badDeck(t, w, p, cmd)
	p.ship.X -= 300
	posted := authorizeYard(t, w, p, beaconItem, req)
	if posted.Way != ref.Way || p.Truss[beaconItem] != 0 || p.grid.objects[postID(posted.ID)] == nil {
		t.Fatal("launch")
	}
	r.update(t)
}

func TestPlotOuterPlanets(t *testing.T) {
	c := 0
	for i, star := range geo.Stars {
		for planet := 9; planet <= star.Planets; planet++ {
			c++
			h := &clearingHouse{}
			x := &stead{Realm: i, Planet: planet, Item: beaconItem, Owner: "captain"}
			if !h.placeStead(x, 1) || !farValid(i, x.Way) || moorBody(x.Way) != planet || farKind(x.Way) != moored || chartLimit(i, x.Way) != harborLimitKM {
				t.Fatal("wrong host", i, x.Way, planet)
			}
			if gap := x.dot().sub(waySpace(i, 4+planet)).length(); gap > 160000 {
				t.Fatal("wrong position", i, planet, gap)
			}
			old := farWay(i, moored, planet-1, 0)
			if moorBody(old) != planet-8 || !farValid(i, old) {
				t.Fatal("legacy changed")
			}
		}
	}
	t.Log("verified outer berth hosts", c)
}
