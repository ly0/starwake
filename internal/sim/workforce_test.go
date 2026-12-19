package sim

import (
	"encoding/json"
	"fmt"
	"maps"
	"slices"
	"testing"
	"time"
)

type transportTrial struct {
	*leagueTrial
	hubID    []int64
	league   int64
	employed int
}

func connectedOffices(t *testing.T, n int) []int {
	t.Helper()
	can := func(id int) bool {
		return nightClass(id) == 9 && validPort(id) && !schoolSpace(id) && !shattered(id) && planetFlux(id, 0).Power >= 200
	}
	for central := range SectorCount {
		if !can(central) {
			continue
		}
		var leaves []int
		for _, id := range geo.Stars[central].Links {
			if can(id) {
				leaves = append(leaves, id)
			}
		}
		if len(leaves) < 2 {
			continue
		}
		for _, from := range leaves {
			available := 0
			for j := 1; j <= numWorlds(from); j++ {
				available += planetFlux(from, j).People
			}
			if available < 4000 {
				continue
			}
			for _, to := range leaves {
				if from == to || slices.Contains(geo.Stars[from].Links, to) {
					continue
				}
				line := []int{from, central, to}
				for _, id := range leaves {
					if !slices.Contains(line, id) {
						line = append(line, id)
					}
				}
				for id := range SectorCount {
					if len(line) >= n {
						break
					}
					if can(id) && !slices.Contains(line, id) {
						line = append(line, id)
					}
				}
				if len(line) >= n {
					return line[:n]
				}
			}
		}
	}
	t.Fatal("no connected three-hub topology")
	return nil
}

func crewTrial(t *testing.T, w *World, now *int64, n int) *transportTrial {
	t.Helper()
	*now = time.Now().Unix() - anchorWeek - 6*86400
	trial := &transportTrial{leagueTrial: &leagueTrial{World: w, tm: now}}
	tags := []string{"SAND", "TIDE", "BLUE", "DUSK", "GLEN", "BAY"}
	labels := []string{"白沙劳务局", "潮汐航道署", "蓝湾重工", "幕港矿业", "青岚勘探", "长堤船厂"}
	for i, id := range connectedOffices(t, n) {
		p := slotPilot(t, w, fmt.Sprintf("u%016x", 0x12121000000000+i), id, 0)
		g := found(t, w, p, tags[i])
		g.Name = labels[i]
		g.Bank = 2_500_000_000
		for k, c := range harbors.Courses {
			if c.Bridge == 0 {
				p.Institute.Injected[k] = true
				p.Institute.Points[k] = courseThreshold(k, 5)
			}
		}
		for k := range p.Ranks {
			p.Ranks[k] = 5
		}
		p.Credits = 15_000_000_000
		trial.p = append(trial.p, p)
		trial.g = append(trial.g, g)
	}
	a := trial.establish(0)
	if a == nil {
		t.Fatal("alliance registration")
	}
	a.Name = "驿海航运共同体"
	trial.league = a.ID
	for i := 1; i < n; i++ {
		trial.admit(t, a, i)
	}
	*now += anchorWeek
	w.settleAlliances(*now)
	for i, p := range trial.p {
		g := trial.g[i]
		if g.Alliance != a.ID {
			t.Fatal("missing member")
		}
		w.hub.Network.Frontier[p.sector] = &territory{Sector: p.sector, Owner: g.ID, Name: g.Tag}
		w.sectors[p.sector].border = w.hub.Network.Frontier[p.sector]
		if i == 0 {
			for j := 1; j <= numWorlds(p.sector); j++ {
				if people := planetFlux(p.sector, j).People; people > 0 {
					anchorHook(t, w, p, j)
					trial.employed += people
					if trial.employed >= 4000 {
						break
					}
				}
			}
		}
		acquire(t, w, p, 5129, 1)
		x := authorizeYard(t, w, p, 5129, workRequest{Action: "yardDeploy", Mode: "corp", Planet: 1})
		trial.hubID = append(trial.hubID, x.ID)
	}
	*now = time.Now().Unix() - 60
	if n >= 3 {
		p := trial.p[2]
		acquire(t, w, p, 5083, 1)
		doDeck(t, w, p, 5083, workRequest{Action: "yardFit", Ticket: trial.hubID[2]})
	}
	return trial
}
func (r *transportTrial) req(site int, mode string, n int, other ...int) workRequest {
	arg := workRequest{Action: "yardWorkforce", Mode: mode, Ticket: r.hubID[site], Page: "stead", Count: n}
	for _, k := range other {
		arg.Path = append(arg.Path, int(r.hubID[k]))
	}
	return arg
}
func (r *transportTrial) plan(t *testing.T, site int, mode string, n int, other ...int) {
	t.Helper()
	doDeck(t, r.World, r.p[site], 5129, r.req(site, mode, n, other...))
}
func (r *transportTrial) budget(i int) *hubBudget {
	return r.hub.energyAccount(r.hub.yard(r.hubID[i], *r.tm), *r.tm)
}
func (r *transportTrial) update(t *testing.T) {
	t.Helper()
	r.World = deckReload(t, r.World)
	for i, p := range r.p {
		r.p[i] = r.registry[p.ID]
		r.g[i] = r.hub.Network.member(p.ID)
	}
}
func TestWorkforceRouteAndRevocation(t *testing.T) {
	w := New()
	r := crewTrial(t, w, justiceClock(w), 3)
	t.Log("sources", r.p[0].sector, r.p[1].sector, r.p[2].sector, r.employed)
	draw := workRequest{Action: "yardEnable", Ticket: r.hubID[2]}
	denyDeck(t, w, r.p[2], 5083, draw)
	guest := slotPilot(t, w, "unaffiliated", r.p[1].sector, 0)
	denyDeck(t, w, guest, 5129, r.req(1, "transit", 0))
	r.plan(t, 0, "export", 2500, 2)
	if r.budget(0).Labor != r.employed {
		t.Fatal("unaccepted offer changed labor")
	}
	r.plan(t, 2, "import", 0, 0)
	if r.budget(2).Incoming != 0 {
		t.Fatal("traversed unauthorized transit")
	}
	stale, preview := deckPreview(t, w, r.p[1], 5129, r.req(1, "transit", 0))
	if len(preview.Quote.Connections) != 1 || preview.Quote.Connections[0].Sent != 2500 {
		t.Fatal(preview.Quote)
	}
	if r.budget(2).Incoming != 0 {
		t.Fatal("preview leak")
	}
	r.plan(t, 0, "export", 2300, 2)
	badDeck(t, w, r.p[1], stale)
	r.plan(t, 1, "transit", 0)
	if r.budget(0).Labor != r.employed-2300 || r.budget(2).Incoming != 2300 || r.budget(1).Labor != 0 {
		t.Fatal("supply accounting")
	}
	doDeck(t, w, r.p[2], 5083, draw)
	for _, p := range []*pilot{guest, r.p[1]} {
		var out struct{ Workforce *crewWindow }
		if err := json.Unmarshal(w.Details(p.ID, Command{Mode: "atlas"}), &out); err != nil {
			t.Fatal(err)
		}
		if p == guest && out.Workforce != nil || p != guest && (out.Workforce == nil || len(out.Workforce.Lines[0].Path) != 3) {
			t.Fatal("atlas scope")
		}
	}
	_, page := deckPreview(t, w, guest, 5129, workRequest{Page: "stead", Ticket: r.hubID[1], Mode: "workforce"})
	var view yardDetails
	data, _ := json.Marshal(page.Pages["stead"])
	if json.Unmarshal(data, &view) != nil || view.Settings == nil || view.Workforce != nil || view.Settings.Transport != nil {
		t.Fatal("guest has transport agreement")
	}
	r.update(t)
	if r.budget(2).Active != 1 {
		t.Fatal("lost active agreement")
	}
	r.plan(t, 1, "local", 0)
	if x := r.hub.Yards[r.hubID[2]]; x.Parts[0].On || x.Parts[0].Cut != "people" {
		t.Fatal("cut did not suspend", x.Parts)
	}
	if r.budget(0).Outgoing != 0 {
		t.Fatal("detached route is charging labor")
	}
	*r.tm += 7600
	r.plan(t, 1, "transit", 0)
	if !r.hub.Yards[r.hubID[2]].Parts[0].On {
		t.Fatal("route not resumed")
	}
	// Losing the importing corporation invalidates permissions at both ends.
	a := r.hub.Network.Alliances[r.league]
	r.removeSignatory(a, r.g[2], *r.tm, "退出试验")
	if r.budget(2).Active != 0 || r.budget(0).Outgoing != 0 || r.hub.Yards[r.hubID[0]].Transport != nil || r.hub.Yards[r.hubID[2]].Transport != nil {
		t.Fatal("stale exit")
	}
	r.update(t)
}
func TestWorkforceLimitsAndCapture(t *testing.T) {
	w := New()
	r := crewTrial(t, w, justiceClock(w), 6)
	for _, arg := range []workRequest{
		r.req(0, "import", 0, 1, 2, 3, 4), r.req(0, "import", 0, 1, 1), r.req(0, "import", 0, 0), r.req(0, "export", r.employed+1, 2),
		r.req(0, "export", 1, 1, 2), r.req(0, "export", 0, 2), r.req(0, "transit", 1), r.req(0, "transit", 0, 1), r.req(0, "relay", 0),
		{Action: "yardWorkforce", Ticket: r.hubID[0], Mode: "import", Path: []int{-100}},
		{Action: "yardWorkforce", Ticket: r.hubID[0], Mode: "import", Path: []int{1 << 52}},
	} {
		denyDeck(t, w, r.p[0], 5129, arg)
	}
	equipYardStock := stockpile{5066: 1, 7084: 2000}
	stageOrder(w, r.p[0], r.p[0].sector, equipYardStock)
	doDeck(t, w, r.p[0], 7084, workRequest{Action: "yardKeep", Ticket: r.hubID[0], Mode: "shared", Count: 2000})
	doDeck(t, w, r.p[0], 5066, workRequest{Action: "yardFit", Ticket: r.hubID[0]})
	doDeck(t, w, r.p[0], 5066, workRequest{Action: "yardEnable", Ticket: r.hubID[0]})
	if r.budget(0).Labor != r.employed+5000 {
		t.Fatal("local tooling")
	}
	denyDeck(t, w, r.p[0], 5129, r.req(0, "export", r.employed+1, 2))
	r.plan(t, 2, "import", 0, 0, 3, 4)
	r.plan(t, 0, "export", r.employed, 2)
	r.plan(t, 1, "transit", 0)
	if x, y := r.budget(0), r.budget(2); x.Labor != 5000 || y.Incoming != r.employed || y.Power != y.Solar {
		t.Fatal("created people or transferred power", x, y)
	}
	r.update(t)
	r.hub.removeSectorRoutes(r.p[0].sector, *r.tm)
	delete(r.hub.Network.Frontier, r.p[0].sector)
	if len(r.hub.Yards[r.hubID[2]].Transport.Peers) != 2 || r.budget(2).Incoming > 0 {
		t.Fatal("stale peers after conquest")
	}
	denyDeck(t, r.World, r.p[0], 5129, r.req(0, "export", 3, 2))
	r.update(t)
}
func workforceChart(t *testing.T, w *World, clock *int64, path string) {
	r := crewTrial(t, w, clock, 3)
	r.plan(t, 1, "transit", 0)
	saveChartFixture(t, w, path, r.p...)
}

func TestWorkforceAlternativeRoute(t *testing.T) {
	// Use an actual diamond in the fixed gate network, then withdraw its first
	// transit permission. An importing system cannot be used as another relay.
	ready := func(id int) bool { return nightClass(id) == 9 && validPort(id) && !schoolSpace(id) }
	graph := dispatchGrid{hubs: map[int]*stead{}, byID: map[int64]*stead{}}
	for id := range SectorCount {
		if ready(id) {
			x := &stead{ID: int64(id + 1), Item: 5129, Realm: id, Transport: &workforcePlan{Alliance: 7, Mode: "transit"}}
			graph.hubs[id] = x
			graph.byID[x.ID] = x
		}
	}
	for a := range SectorCount {
		if graph.hubs[a] == nil {
			continue
		}
		for _, b := range geo.Stars[a].Links {
			if graph.hubs[b] == nil {
				continue
			}
			for _, c := range geo.Stars[b].Links {
				if a == c || graph.hubs[c] == nil || slices.Contains(geo.Stars[a].Links, c) {
					continue
				}
				for _, alt := range geo.Stars[c].Links {
					if alt == b || graph.hubs[alt] == nil || !slices.Contains(geo.Stars[a].Links, alt) {
						continue
					}
					from, to := graph.hubs[a], graph.hubs[c]
					from.Transport = &workforcePlan{Alliance: 7, Mode: "export", Peers: []int64{to.ID}, Amount: 3000}
					to.Transport = &workforcePlan{Alliance: 7, Mode: "import", Peers: []int64{from.ID}}
					flow := graph.lane(from, 50, 1100)
					if len(flow.Path) != 3 || flow.Sent != 1100 || flow.Why == "" {
						t.Fatal("partial transfer", flow)
					}
					graph.hubs[flow.Path[1]].Transport.Mode = "import"
					alternate := graph.lane(from, 50, 3000)
					if alternate.Sent != 3000 || len(alternate.Path) != 3 || flow.Path[1] == alternate.Path[1] {
						t.Fatal("failed reroute", flow, alternate)
					}
					for _, m := range graph.hubs {
						if m != from && m != to {
							m.Transport = nil
						}
					}
					if edges := graph.lane(from, 50, 3000); edges.Sent != 0 || len(edges.Path) != 0 {
						t.Fatal("route through non-transit", edges)
					}
					return
				}
			}
		}
	}
	t.Fatal("missing diamond")
}
func TestWorkforceEmergencyCorrections(t *testing.T) {
	w := New()
	r := crewTrial(t, w, justiceClock(w), 3)
	r.plan(t, 1, "transit", 0)
	r.plan(t, 0, "export", 3000, 2)
	r.plan(t, 2, "import", 0, 0)
	doDeck(t, w, r.p[2], 5083, workRequest{Action: "yardEnable", Ticket: r.hubID[2]})
	before := r.hub.Yards[r.hubID[0]]
	for _, q := range []*workforcePlan{
		{Alliance: r.league, Mode: "export", Amount: 1, Peers: []int64{before.ID}},
		{Alliance: r.league, Mode: "import", Peers: []int64{r.hubID[2], r.hubID[2]}},
		{Alliance: r.league, Mode: "other"},
		{Alliance: r.league, Mode: "export", Peers: []int64{r.hubID[2]}, Amount: maxDeposit + 1},
		{Alliance: r.league + 2, Mode: "transit"},
	} {
		x := before.clone()
		x.Transport = q
		if w.hub.validWorkforce(x) {
			t.Fatal("accepted damaged permission", q)
		}
	}
	stale, _ := deckPreview(t, w, r.p[1], 5129, r.req(1, "local", 0))
	for _, m := range w.hub.Yards {
		if m.Item == 6833 {
			w.hub.meterGrid(m.Realm, *r.tm)
			w.hub.dismissPost(m)
			w.hub.meterGrid(m.Realm, *r.tm)
		}
	}
	if r.budget(0).Outgoing != 0 || r.budget(2).Incoming != 0 || r.hub.Yards[r.hubID[2]].Parts[0].Cut != "people" {
		t.Fatal("stale emergency supply")
	}
	badDeck(t, w, r.p[1], stale)
	r.update(t)
	r.dissolve(r.hub.Network.Alliances[r.league], *r.tm)
	for _, id := range r.hubID {
		if r.hub.Yards[id].Transport != nil {
			t.Fatal("dissolution left a labor route")
		}
	}
	r.update(t)
}

func TestWorkforceThreeConcurrentSources(t *testing.T) {
	w := New()
	now := w.now()
	h := &w.hub
	h.Network.prepare()
	h.Network.Alliances[7] = &alliance{ID: 7}
	h.Network.Charters[8] = &charter{ID: 8, Alliance: 7}
	for target := range SectorCount {
		if nightClass(target) != 9 {
			continue
		}
		sources := map[int]int{}
		for _, id := range geo.Stars[target].Links {
			if nightClass(id) != 9 {
				continue
			}
			for p := 1; p <= numWorlds(id); p++ {
				if planetFlux(id, p).People >= 400 {
					sources[id] = p
					break
				}
			}
			if len(sources) == 3 {
				break
			}
		}
		if len(sources) < 3 {
			continue
		}
		into := &stead{ID: 100, Realm: target, Corporation: 8, Item: 5129, Transport: &workforcePlan{Alliance: 7, Mode: "import"}}
		h.Network.Frontier[target] = &territory{Sector: target, Owner: 8}
		total := 0
		for _, id := range slices.Sorted(maps.Keys(sources)) {
			peer := int64(200 + id)
			n := 100 + len(into.Transport.Peers)*50
			total += n
			h.Network.Frontier[id] = &territory{Sector: id, Owner: 8}
			h.publishYard(&stead{ID: peer, Realm: id, Corporation: 8, Item: 5129, Transport: &workforcePlan{Alliance: 7, Mode: "export", Amount: n, Peers: []int64{into.ID}}})
			h.publishYard(&stead{ID: peer + SectorCount, Realm: id, Corporation: 8, Item: 6833, Planet: sources[id]})
			into.Transport.Peers = append(into.Transport.Peers, peer)
		}
		h.publishYard(into)
		v := h.energyAccount(into, now)
		if v.Incoming != total || v.Labor != total || v.Outgoing != 0 || v.Local != 0 {
			t.Fatal("net transfer", v)
		}
		sent := 0
		for _, id := range into.Transport.Peers {
			sent += h.energyAccount(h.Yards[id], now).Outgoing
		}
		if sent != v.Incoming {
			t.Fatal("workforce not conserved", sent, v.Incoming)
		}
		return
	}
	t.Fatal("no direct triplet")
}
