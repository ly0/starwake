package sim

import (
	"encoding/json"
	"fmt"
	"slices"
	"strings"
	"testing"
)

func shipwright(t *testing.T, id int) (*World, *pilot, *int64) {
	t.Helper()
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "shipwright", id, 0)
	p.Credits = maxBalance / 2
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
	return w, p, now
}
func pattern(hull int) int {
	for k, r := range harbors.Keels {
		if hull != 0 && r.Hull == hull {
			return k
		}
	}
	return 0
}
func stageOrder(w *World, p *pilot, port int, inputs stockpile) {
	a := w.hub.Markets.account(p.ID)
	for k, n := range inputs {
		a.at(port).addTraded(k, n)
	}
}

func TestKeelFreighters(t *testing.T) {
	built := 0
	for i := range hullCount {
		k := pattern(i)
		if constructionKeel(i) != (k != 0) {
			t.Fatal("missing or phantom hull", i, k)
		}
		if !stationKeel(i) {
			continue
		}
		t.Run(fmt.Sprint(i), func(t *testing.T) {
			w, p, now := shipwright(t, 0)
			r := workRequest{Action: "keelStart", Count: 1}
			denyDeck(t, w, p, k, r)
			parent := harbors.Keels[k].Parent
			if parent != 0 {
				p.deliverHull(parent)
			}
			_, v := deckPreview(t, w, p, k, r)
			m := v.Shipyard
			if m == nil || m.Why != "" || m.Hull != i || m.Ceiling != 1 || m.Inputs[k] != 1 || m.Seconds < 1 || m.Seconds >= m.BaseSeconds || v.Quote.Blocked == "" {
				t.Fatal(m, v.Quote)
			}
			stageOrder(w, p, p.berth(), m.Inputs)
			c, b := deckPreview(t, w, p, k, r)
			if c.Target == "" || b.Quote.Charge != m.Fee || len(p.Jobs) > 0 || parent != 0 && !p.owns(parent) {
				t.Fatal(b.Quote)
			}
			before := p.Credits
			doDeck(t, w, p, k, r)
			badDeck(t, w, p, c)
			if p.owns(i) || p.Credits != before-m.Fee || len(p.Jobs) != 1 || len(w.hub.Markets.Investors[p.ID].kits(p.berth())) > 0 || parent != 0 && p.owns(parent) {
				t.Fatal("consumption", i)
			}
			w = deckReload(t, w)
			p = w.registry[p.ID]
			j := p.Jobs[0]
			*now = j.End - 1
			p.advanceJobs(*now)
			p.collect(j.ID, *now)
			if p.owns(i) || len(p.Jobs) != 1 {
				t.Fatal("early delivery")
			}
			*now++
			p.advanceJobs(*now)
			p.collect(j.ID, *now)
			if !p.owns(i) || !p.here(i) || len(p.Jobs) != 0 {
				t.Fatal("delivery", p.notices)
			}
			built++
		})
	}
	if built != 11 {
		t.Fatal(built)
	}
}
func TestKeelNoSubstitute(t *testing.T) {
	w, p, now := shipwright(t, 1)
	for i := range hullCount {
		if !constructionKeel(i) {
			continue
		}
		ri := slices.IndexFunc(codex.Recipes, func(r recipe) bool { return r.Kind == "ship" && r.Product == i })
		if ri >= 0 {
			for _, pack := range []bool{false, true} {
				p.makeProduct(ri, 1, *now, false, 0, pack)
			}
		}
		if len(p.Jobs) != 0 {
			t.Fatal("old recipe", i)
		}
		if capital(i) {
			_, v := deckPreview(t, w, p, pattern(i), workRequest{Action: "keelStart", Count: 1})
			if v.Quote.Blocked == "" || v.Shipyard.Why == "" {
				t.Fatal("NPC offered a capital", i)
			}
		}
	}
}
func shipyardPlan(t *testing.T, w *World, p *pilot, k int, r workRequest) assemblyPlan {
	t.Helper()
	_, v := deckPreview(t, w, p, k, r)
	plan := v.Pages["stead"].(map[string]any)["plan"]
	raw, _ := json.Marshal(plan)
	var a assemblyPlan
	if err := json.Unmarshal(raw, &a); err != nil || a.BaseSeconds == 0 {
		t.Fatal("missing server plan", err, k, v.Quote)
	}
	return a
}
func equipYard(t *testing.T, w *World, p *pilot, x *stead, module int) {
	t.Helper()
	acquire(t, w, p, module, 1)
	i := len(x.Parts)
	doDeck(t, w, p, module, workRequest{Action: "yardFit", Ticket: x.ID})
	doDeck(t, w, p, module, workRequest{Action: "yardEnable", Ticket: x.ID, Node: i})
}
func TestKeelEngineering(t *testing.T) {
	for _, n := range []int{5342, 5343} {
		t.Run(fmt.Sprint(n), func(t *testing.T) {
			w, p, now := shipwright(t, 1)
			x := openIndustrialDock(t, w, p, n)
			const i = 172
			k := pattern(i)
			r := workRequest{Action: "yardBuild", Ticket: x.ID, Count: 1, Page: "stead", Mode: "barge"}
			m := shipyardPlan(t, w, p, k, r)
			if !strings.Contains(m.Why, "重载船台") {
				t.Fatal("offline", m.Why)
			}
			equipYard(t, w, p, x, 5415)
			w.Command(p.ID, Command{Op: "undock"})
			orderCitadel(w, p, x)
			untilMoored(t, w, p, x)
			m = shipyardPlan(t, w, p, k, r)
			if m.Hull != i || m.Why != "" || m.Service != "yard" || m.LaunchOnly != (n == 5342) {
				t.Fatal("production", m)
			}
			x = w.hub.Yards[x.ID]
			x.Vault = map[string]stockpile{p.ID: {k: 1}}
			x.Locker = stockpile{k: 1}
			delete(m.Inputs, k)
			stageOrder(w, p, x.Realm, m.Inputs)
			alt := r
			alt.Mode = ""
			denyDeck(t, w, p, k, alt)
			c, v := deckPreview(t, w, p, k, r)
			q := v.Quote
			if q.Key == "" || q.Vault[k] != -1 || q.Changes[k] != 0 || q.Charge <= m.Fee || q.Port != x.Realm || x.Vault[p.ID][k] != 1 || len(x.Jobs) != 0 || strings.Contains(q.Warning, "不能返回") != m.LaunchOnly {
				t.Fatal("barge", q)
			}
			doDeck(t, w, p, k, r)
			badDeck(t, w, p, c)
			x = w.hub.Yards[x.ID]
			if len(x.Vault) != 0 || x.Locker[k] != 1 || len(x.Jobs) != 1 || p.owns(i) || len(w.hub.Markets.Investors[p.ID].kits(x.Realm)) != 0 {
				t.Fatal("escrow", x.Jobs)
			}
			w = deckReload(t, w)
			p = w.registry[p.ID]
			x = w.hub.Yards[x.ID]
			j := x.Jobs[0]
			d := workRequest{Action: "yardDeliver", Ticket: x.ID, Node: int(j.ID)}
			*now = j.Until - 1
			denyDeck(t, w, p, k, d)
			*now++
			doDeck(t, w, p, k, d)
			denyDeck(t, w, p, k, d)
			if !p.owns(i) || p.Quays[i] != x.ID || !p.here(i) || len(w.hub.Yards[x.ID].Jobs) != 0 {
				t.Fatal("missing handoff")
			}
			w = deckReload(t, w)
			p = w.registry[p.ID]
			w.Command(p.ID, Command{Op: "board", Item: i})
			if p.Active != i {
				t.Fatal("board", p.notices)
			}
			w.Command(p.ID, Command{Op: "undock"})
			if p.Docked || p.Citadel != 0 {
				t.Fatal("dispatch")
			}
			if (x.hangarRule(i) != "") != m.LaunchOnly {
				t.Fatal("docking changed")
			}
		})
	}
}

func poweredSystem(t *testing.T) (int, []int) {
	t.Helper()
	for id := range SectorCount {
		if nightClass(id) != 9 || !validPort(id) || schoolSpace(id) || shattered(id) {
			continue
		}
		labor, power := 0, planetFlux(id, 0).Power
		var sites []int
		for i := 1; i <= numWorlds(id); i++ {
			f := planetFlux(id, i)
			if f.Power == 0 && f.People == 0 {
				continue
			}
			sites = append(sites, i)
			labor += f.People
			power += f.Power
			if labor >= 17500 && power >= 1750 {
				return id, sites
			}
		}
	}
	t.Fatal("no usable system")
	return -1, nil
}
func heavyNetwork(t *testing.T, w *World, p *pilot, now *int64, sites []int) *stead {
	t.Helper()
	g := found(t, w, p, "OEON")
	p.Credits = maxBalance / 2
	*now += anchorWeek
	w.hub.Network.Frontier[p.sector] = &territory{Sector: p.sector, Owner: g.ID, Name: g.Name}
	for _, n := range sites {
		anchorHook(t, w, p, n)
	}
	acquire(t, w, p, 5129, 1)
	h := authorizeYard(t, w, p, 5129, workRequest{Action: "yardDeploy", Mode: "corp", Planet: 1})
	*now = h.Finish
	stageOrder(w, p, p.sector, stockpile{7084: 5395})
	doDeck(t, w, p, 7084, workRequest{Action: "yardKeep", Ticket: h.ID, Count: 5395, Mode: "shared"})
	equipYard(t, w, p, h, superYardGrid)
	if why := w.hub.superYard(p.sector, *now); why != "" {
		t.Fatal(why)
	}
	return w.hub.Yards[h.ID]
}

func TestKeelSuperNetwork(t *testing.T) {
	id, sites := poweredSystem(t)
	w, p, now := shipwright(t, id)
	x := openIndustrialDock(t, w, p, 5343)
	acquire(t, w, p, 5405, 1)
	doDeck(t, w, p, 5405, workRequest{Action: "yardFit", Ticket: x.ID})
	enable := workRequest{Action: "yardEnable", Ticket: x.ID, Node: 1}
	denyDeck(t, w, p, 5405, enable)
	grid := heavyNetwork(t, w, p, now, sites)
	doDeck(t, w, p, 5405, enable)
	const i = 192
	k := pattern(i)
	r := workRequest{Action: "yardBuild", Page: "stead", Ticket: x.ID, Count: 1}
	m := shipyardPlan(t, w, p, k, r)
	if m.Why != "" || m.Hull != i || !m.LaunchOnly || m.Service != "drydock" {
		t.Fatal("schedule", m)
	}
	stageOrder(w, p, id, m.Inputs)
	doDeck(t, w, p, k, r)
	*now += 3600
	x = w.hub.yard(x.ID, *now)
	if x.Jobs[0].Pause != 0 || w.hub.Yards[grid.ID].Locker[7084] != 0 {
		t.Fatal("last paid hour")
	}
	*now += 3600
	outage := *now
	*now += 8 * 86400
	x = w.hub.yard(x.ID, *now)
	if x.Jobs[0].Pause != outage || x.Parts[1].On || !x.Parts[0].On {
		t.Fatal("drydock not isolated", x.Jobs)
	}
	denyDeck(t, w, p, 5405, enable)
	w = deckReload(t, w)
	p = w.registry[p.ID]
	*now += 217
	stageOrder(w, p, id, stockpile{7084: 5305})
	keep := workRequest{Action: "yardKeep", Ticket: grid.ID, Count: 5305, Mode: "shared"}
	doDeck(t, w, p, 7084, keep)
	doDeck(t, w, p, 5128, workRequest{Action: "yardEnable", Ticket: grid.ID})
	doDeck(t, w, p, 5405, enable)
	j := w.hub.Yards[x.ID].Jobs[0]
	if j.Pause != 0 || j.Until != j.Since+int64(m.Seconds)+217+8*86400 {
		t.Fatal("lost paused time", j)
	}
	// Keep the actual reagent tank supplied in increments it can hold.
	for *now < j.Until {
		hours := min(72, int((j.Until-*now+3599)/3600))
		keep.Count = hours * 90
		stageOrder(w, p, id, stockpile{7084: keep.Count})
		doDeck(t, w, p, 7084, keep)
		*now = min(j.Until, *now+int64(hours)*3600)
		x = w.hub.yard(x.ID, *now)
		if !x.Parts[1].On {
			t.Fatalf("early shutdown at %d/%d, %v", *now, j.Until, x.Jobs)
		}
	}
	d := workRequest{Action: "yardDeliver", Ticket: x.ID, Node: int(j.ID)}
	denyDeck(t, w, p, k, d)
	w.Command(p.ID, Command{Op: "undock"})
	orderCitadel(w, p, x)
	untilMoored(t, w, p, x)
	doDeck(t, w, p, k, d)
	w = deckReload(t, w)
	p = w.registry[p.ID]
	w.Command(p.ID, Command{Op: "board", Item: i})
	if p.Active != i {
		t.Fatal("board", p.notices)
	}
	w.Command(p.ID, Command{Op: "undock"})
	if p.Docked || p.Citadel != 0 {
		t.Fatal("dispatch", p.notices)
	}
	if x.hangarRule(i) == "" {
		t.Fatal("titan returned")
	}
	delete(w.hub.Network.Frontier, id)
	if w.hub.yard(x.ID, *now).Parts[1].On {
		t.Fatal("lost sovereignty")
	}
	t.Logf("system %d, %d orbital hooks, titan %d, %d seconds", id, len(sites), i, m.Seconds)
}

func TestKeelConversion(t *testing.T) {
	w, p, now := shipwright(t, 1)
	x := openIndustrialDock(t, w, p, 5343)
	equipYard(t, w, p, x, 5415)
	const i = 168
	k := pattern(i)
	parent := harbors.Keels[k].Parent
	p.deliverHull(parent)
	r := workRequest{Action: "yardBuild", Page: "stead", Ticket: x.ID, Count: 1, Mode: "barge"}
	m := shipyardPlan(t, w, p, k, r)
	if m.Why == "" {
		t.Fatal("remotely consumed a parent")
	}
	w.Command(p.ID, Command{Op: "board", Item: parent})
	w.Command(p.ID, Command{Op: "undock"})
	orderCitadel(w, p, x)
	untilMoored(t, w, p, x)
	m = shipyardPlan(t, w, p, k, r)
	if m.Why == "" {
		t.Fatal("active hull allowed")
	}
	w.Command(p.ID, leaveAt(p))
	if p.Active == parent {
		t.Fatal("still aboard", p.notices)
	}
	m = shipyardPlan(t, w, p, k, r)
	if m.Why != "" {
		t.Fatal(m.Why)
	}
	stageOrder(w, p, x.Realm, m.Inputs)
	c, v := deckPreview(t, w, p, k, r)
	if c.Target == "" || !strings.Contains(v.Quote.Warning, codex.Hulls[parent].Name) {
		t.Fatal("undisclosed parent", v.Quote)
	}
	p.Equipment.Paid[parent] = 1
	badDeck(t, w, p, c)
	p.Equipment.Paid[parent] = 0
	doDeck(t, w, p, k, r)
	if p.owns(parent) || p.LastShip != 0 || p.owns(i) {
		t.Fatal("parent consumption")
	}
	w = deckReload(t, w)
	p = w.registry[p.ID]
	j := w.hub.Yards[x.ID].Jobs[0]
	*now = j.Until
	doDeck(t, w, p, k, workRequest{Action: "yardDeliver", Ticket: x.ID, Node: int(j.ID)})
	if !p.owns(i) || p.owns(parent) {
		t.Fatal("conversion")
	}
}
