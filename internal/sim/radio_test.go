package sim

import (
	"encoding/json"
	"math"
	"strings"
	"sync"
	"testing"
)

type radioTrial struct {
	*relayTrial
	light  int64
	towers [3]int64
}

func prepareTowers(t *testing.T) *radioTrial {
	t.Helper()
	return prepareTowersAt(t, 0)
}
func prepareTowersAt(t *testing.T, lead int64) *radioTrial {
	t.Helper()
	r := &radioTrial{relayTrial: buildRelaysAt(t, 2, relayAnchor+1+lead)}
	w, p := r.World, r.p[0]
	id := r.hubID[0]
	h := &w.hub
	planet := h.Yards[r.post[0]].Planet // Towers still use a planetary orbit, independent of the hub.
	fuel := pickArticle("stores", "fuel")
	stageOrder(w, p, p.sector, stockpile{jammerItem: 4, beaconItem: 2, fuel: 100000, 7083: 200000, beaconGrid: 1, jammerGrid: 1})
	place := workRequest{Action: "yardDeploy", Mode: "public", Planet: planet, Slot: 19}
	place.Aim = "长风引导塔"
	x := authorizeYard(t, w, p, beaconItem, place)
	r.light = x.ID
	if x.Finish != *r.tm+2700 || len(x.Parts) != 1 || x.Parts[0].Item != beaconSystem || !x.Radio.Builtin || x.rim() != 7 || x.shielded(*r.tm+2600) {
		t.Fatal("beacon setup", x)
	}
	denyDeck(t, w, p, beaconItem, place)
	for i := range r.towers {
		place.Aim = []string{"海雾一号", "海雾二号", "海雾三号"}[i]
		q := authorizeYard(t, w, p, jammerItem, place)
		if q.Finish != x.Finish || q.rim() != 11 || len(q.Parts) != 1 || q.Parts[0].Item != jammerSystem || !q.Radio.Builtin || q.Way == x.Way || q.dot().sub(x.dot()).length() < 150 {
			t.Fatal("jammer setup")
		}
		r.towers[i] = q.ID
	}
	denyDeck(t, w, p, jammerItem, place)
	*r.tm += relayAnchor + 1
	for _, key := range []int64{r.light, r.towers[0], r.towers[1], r.towers[2]} {
		m := h.Yards[key]
		unit, _ := m.transceiver()
		denyDeck(t, w, p, unit, workRequest{Action: "yardRemove", Ticket: key})
		denyDeck(t, w, p, unit, workRequest{Action: "yardFit", Ticket: key})
		doDeck(t, w, p, fuel, workRequest{Action: "yardFuel", Ticket: key, Count: 24000})
		denyDeck(t, w, p, unit, workRequest{Action: "yardEnable", Ticket: key})
	}
	doDeck(t, w, p, 7083, workRequest{Page: "stead", Action: "yardKeep", Mode: "shared", Count: 200000, Ticket: id})
	for i, n := range []int{beaconGrid, jammerGrid} {
		doDeck(t, w, p, n, workRequest{Action: "yardFit", Ticket: id})
		doDeck(t, w, p, n, workRequest{Action: "yardEnable", Node: i + 1, Ticket: id})
	}
	doDeck(t, w, p, beaconSystem, workRequest{Action: "yardEnable", Ticket: r.light})
	return r
}
func TestRadioBasics(t *testing.T) {
	r := prepareTowers(t)
	p := r.p[0]
	doDeck(t, r.World, p, jammerSystem, workRequest{Action: "yardEnable", Ticket: r.towers[0]})
	if x := r.hub.radioStatus(p.sector, *r.tm); x.Pending != *r.tm+300 || x.Beacons != 1 || x.Count != 3 || x.Jammer != r.towers[0] {
		t.Fatal("pending", x)
	}
	r.update(t)
}

func (r *radioTrial) toggle(t *testing.T, id int64, enabled bool) {
	t.Helper()
	unit, _ := r.hub.Yards[id].transceiver()
	op := "yardEnable"
	if !enabled {
		op = "yardDisable"
	}
	doDeck(t, r.World, r.p[0], unit, workRequest{Action: op, Ticket: id, Page: "stead"})
}

func TestRadioWarmup(t *testing.T) {
	r := prepareTowers(t)
	w, p := r.World, r.p[0]
	x := r.hub.Yards[r.light]
	normal := &stead{Item: 5013, Realm: x.Realm}
	covert := &stead{Item: 5012, Realm: x.Realm}
	if x.Fuel != 24000-1080 || x.hullLayers() != [3]int{3000000, 3000000, 3000000} || x.rate() != 15 {
		t.Fatal(x.Fuel, x.rate(), x.hullLayers())
	}
	c := workRequest{Action: "yardEnable", Ticket: r.towers[0]}
	_, v := deckPreview(t, w, p, jammerSystem, c)
	if v.Quote == nil || !strings.Contains(v.Quote.Warning, "5 分钟") {
		t.Fatal("no consequences", v.Quote)
	}
	denyDeck(t, w, r.p[2], jammerSystem, c)
	r.toggle(t, r.towers[0], true)
	j := r.hub.Yards[r.towers[0]]
	if j.Radio.LiveAt != *r.tm+300 || j.Fuel != 24000-2880 || j.rate() != 40 || j.hullLayers() != [3]int{4000000, 4000000, 4000000} {
		t.Fatal(j.Radio, j.Fuel, j.rate(), j.hullLayers())
	}
	c.Ticket = r.towers[2]
	denyDeck(t, w, p, jammerSystem, c)
	*r.tm += 299
	if j.has("barrier", *r.tm) || w.hub.darkSignal(normal, *r.tm) || w.hub.darkSignal(covert, *r.tm) || !w.hub.yard(x.ID, *r.tm).service("beacon", *r.tm) {
		t.Fatal("early blackout")
	}
	r.toggle(t, r.towers[0], false)
	*r.tm++
	if w.hub.darkSignal(normal, *r.tm) || !w.hub.Yards[x.ID].warm() {
		t.Fatal("aborted spool did not clear")
	}
	r.toggle(t, r.towers[1], true)
	*r.tm += 260
	r.update(t)
	*r.tm += 40
	w, p = r.World, r.p[0]
	if !w.hub.darkSignal(normal, *r.tm) || w.hub.darkSignal(covert, *r.tm) || !w.hub.Yards[r.towers[1]].has("barrier", *r.tm) {
		t.Fatal("blackout after restart")
	}
	d := viewCabinet(t, w, p, r.towers[1])
	if d.Radio == nil || !d.Radio.Inhibiting || d.Navigation == nil || d.Navigation.Pending > 0 || d.Navigation.Jammer != r.towers[1] {
		t.Fatal(d.Radio, d.Navigation)
	}
	b := w.hub.Yards[x.ID]
	if b.warm() || b.Cold != *r.tm || b.PaidTo != 0 || b.Shell.Expanded || !x.warm() {
		t.Fatal("beacon power cut", b.Cold, b.PaidTo)
	}
	c.Ticket = x.ID
	denyDeck(t, w, p, beaconSystem, c)
	r.toggle(t, r.towers[1], false)
	if w.hub.darkSignal(normal, *r.tm) || w.hub.Yards[x.ID].warm() {
		t.Fatal("spontaneous reactivation")
	}
	r.toggle(t, r.light, true)
	*r.tm += 3600
	if b = w.hub.yard(x.ID, *r.tm); b.Fuel != 24000-2*1080-15 || !b.warm() {
		t.Fatal("hourly fuel", b.Fuel, b.warm())
	}
	r.update(t)
}

func TestRadioColdGrid(t *testing.T) {
	r := prepareTowers(t)
	p := r.p[0]
	r.toggle(t, r.towers[0], true)
	*r.tm += 250
	doDeck(t, r.World, p, jammerGrid, workRequest{Action: "yardDisable", Ticket: r.hubID[0], Node: 2})
	if r.hub.Yards[r.towers[0]].warm() || r.hub.Yards[r.towers[0]].Radio.LiveAt != 0 || !r.hub.Yards[r.light].warm() {
		t.Fatal("wrong circuit tripped")
	}
	denyDeck(t, r.World, p, jammerSystem, workRequest{Action: "yardEnable", Ticket: r.towers[2]})
	doDeck(t, r.World, p, beaconGrid, workRequest{Action: "yardDisable", Ticket: r.hubID[0], Node: 1})
	if r.hub.Yards[r.light].warm() || !r.hub.Yards[r.post[0]].warm() {
		t.Fatal("grid independence", r.hub.Yards[r.light].warm(), r.hub.Yards[r.post[0]].warm(), r.hub.Yards[r.post[0]].Cold, *r.tm, r.hub.Yards[r.hubID[0]].Parts)
	}
	r.update(t)
}
func TestRadioDormant(t *testing.T) {
	r := prepareTowers(t)
	r.toggle(t, r.towers[0], true)
	fuel := pickArticle("stores", "fuel")
	doDeck(t, r.World, r.p[0], fuel, workRequest{Action: "yardDrain", Ticket: r.towers[0], Count: 24000 - 2880})
	stamp := *r.tm
	*r.tm += 12 * 3600
	r.update(t)
	h := &r.hub
	q := h.radioStatus(r.p[0].sector, *r.tm)
	b, j := h.Yards[r.light], h.Yards[r.towers[0]]
	if q.Jammer != 0 || b.warm() || j.warm() || j.Cold != stamp+3600 || b.Cold != stamp+300 || b.Fuel != 24000-1080 {
		t.Fatal("replay clock", q, b.Cold-stamp, j.Cold-stamp, b.Fuel)
	}
	r.update(t)
}

func TestRadioParallel(t *testing.T) {
	r := prepareTowers(t)
	p := r.p[0]
	var commands []Command
	for _, key := range r.towers {
		c, v := deckPreview(t, r.World, p, jammerSystem, workRequest{Action: "yardEnable", Ticket: key})
		if c.Target == "" {
			t.Fatal(v.Quote)
		}
		commands = append(commands, c)
	}
	var group sync.WaitGroup
	for _, c := range commands {
		group.Add(1)
		go func() { defer group.Done(); r.Command(p.ID, c) }()
	}
	group.Wait()
	live, fuel := 0, 0
	for _, key := range r.towers {
		if x := r.hub.Yards[key]; x.warm() {
			live++
			fuel += x.Fuel
		} else if x.Fuel != 24000 {
			t.Fatal("loser charged")
		}
	}
	if live != 1 || fuel != 24000-2880 {
		t.Fatal("duplicate role", live, fuel)
	}
	r.update(t)
}

func (r *radioTrial) jumper(t *testing.T) *pilot {
	p := r.p[1]
	p.deliverHull(5)
	p.equip(Command{Op: "board", Item: 5}, *r.tm, 0)
	stageOrder(r.World, p, p.sector, stockpile{saltStart: 70000})
	doDeck(t, r.World, p, saltStart, workRequest{Action: "yardFill", Count: 70000})
	systemsAway(t, r.World, p, 0, 88)
	return p
}
func TestRadioTurnaround(t *testing.T) {
	r := prepareTowers(t)
	p := r.jumper(t)
	j := workRequest{Action: "yardSignal", Page: "stead", Ticket: r.light}
	c, q := deckPreview(t, r.World, p, saltStart, j)
	if c.Target == "" {
		t.Fatal("jump rejected", q.Quote)
	}
	r.toggle(t, r.towers[0], true)
	*r.tm += 300
	before := p.Engine
	var fail workView
	if err := json.Unmarshal(r.Command(p.ID, c), &fail); err != nil || fail.Done != "" || p.Engine != before {
		t.Fatal("outdated jump accepted", fail.Message)
	}
	r.toggle(t, r.towers[0], false)
	r.toggle(t, r.light, true)
	doDeck(t, r.World, p, saltStart, j)
	x := r.hub.Yards[r.light]
	gap := x.distance(p.grid, p)
	if math.Abs(distance(&p.ship, p.grid.objects[postID(x.ID)])-5) > .001 || !p.sheltered() || p.Engine.Tanks[5][0] >= 70000 {
		t.Fatal("arrival", gap)
	}
	other := r.p[2]
	other.Docked = false
	r.deployVia(other, x, *r.tm, 7, 11)
	if math.Abs(distance(&other.ship, other.grid.objects[postID(x.ID)])-5) > .001 {
		t.Fatal("portal penetration")
	}
	r.update(t)
}

func TestRadioAperture(t *testing.T) {
	r := prepareTowers(t)
	p := r.p[2]
	p.Docked = false
	id := r.towers[0]
	visitHook(t, r.World, p, r.hub.Yards[id], 13)
	steps(r.World, 6)
	check := func(state string) signature {
		t.Helper()
		r.hub.radioStatus(p.sector, *r.tm)
		e := p.grid.syncPost(r.hub.Yards[id], *r.tm)
		if e.Machinery != state {
			t.Fatalf("array is %s, expected %s", e.Machinery, state)
		}
		return signatureOf(&e.Entity)
	}
	check("standby")
	r.toggle(t, id, true)
	check("preheat")
	y := r.hub.Yards[id].clone()
	y.Wounds[0], y.Recover = 1000, *r.tm+900
	r.hub.publishYard(y)
	*r.tm += 299
	a := check("preheat")
	*r.tm++
	b := check("active")
	if a.Badge != b.Badge || a == b || r.hub.Yards[r.light].warm() {
		t.Fatal("damage status masked a preheat transition", a, b)
	}
	*r.tm = y.Recover + 1
	check("active")
	r.toggle(t, id, false)
	check("standby")
}

func TestRadioDamage(t *testing.T) {
	r := prepareTowers(t)
	p := r.p[2]
	p.Docked = false
	r.toggle(t, r.towers[0], true)
	*r.tm += 310
	x := r.hub.yard(r.towers[0], *r.tm)
	visitHook(t, r.World, p, x, x.rim()+4)
	steps(r.World, 6)
	e := p.grid.objects[postID(x.ID)]
	if e == nil || e.RimM != 11000 || p.grid.fieldActor(e) != nil {
		t.Fatal("bad geometry", e)
	}
	hit := func(n int) *stead {
		p.grid.damagePost(p, e, n, &p.ship, "arc")
		return r.hub.Yards[x.ID]
	}
	if y := hit(500); y.Wounds[0] != 400 || y.Recover != *r.tm+900 {
		t.Fatal(y.Wounds, y.Recover)
	}
	if y := hit(125); y.Wounds[0] != 500 || y.Recover != *r.tm+901 {
		t.Fatal("aggregate threshold", y.Wounds, y.Recover)
	}
	if y := hit(40000); y.Wounds[0] != 5000 || y.Recover != *r.tm+901 {
		t.Fatal("damage cap", y.Wounds, y.Recover)
	}
	*r.tm += 450
	if y := hit(700); y.Wounds[0] != 5560 || y.Recover != *r.tm+452 {
		t.Fatal("paused timer reset", y.Wounds, y.Recover, *r.tm)
	}
	*r.tm += 452
	if y := r.hub.yard(x.ID, *r.tm); y.Wounds != [3]int{} || !y.warm() {
		t.Fatal("auto repair")
	}
	edge := r.hub.Yards[x.ID].clone()
	edge.Wounds = [3]int{4000000, 3999997, 0}
	r.hub.publishYard(edge)
	y := hit(6000)
	if y.warm() || y.Wounds != [3]int{1000000, 1000000, 0} || y.Reinforced <= *r.tm || y.Recover != y.Reinforced+900 || y.Radio.LiveAt != 0 || p.Combat.Last != 3 {
		t.Fatal("reinforce", y.Radio, y.Wounds, y.Reinforced, y.Recover, p.Combat.Last)
	}
	denyDeck(t, r.World, r.p[0], jammerSystem, workRequest{Action: "yardEnable", Ticket: x.ID})
	r.toggle(t, r.towers[1], true)
	*r.tm = y.Reinforced
	if m := hit(625); m.Wounds[2] != 500 || m.Recover != y.Recover+1 {
		t.Fatal("hull", m.Wounds, m.Recover)
	}
	r.update(t)
	*r.tm = y.Recover + 1
	if m := r.hub.yard(x.ID, *r.tm); m.Recover != 0 || m.Wounds != [3]int{} || m.warm() {
		t.Fatal("final repair", m.Wounds)
	}
	r.update(t)
}

func radioChart(t *testing.T, path, mode string) {
	r := prepareTowersAt(t, map[string]int64{"spool": 250, "siege": 310}[mode])
	r.jumper(t)
	p := r.p[2]
	x := r.hub.Yards[r.towers[0]]
	p.Docked = false
	visitHook(t, r.World, p, x, x.rim()+14)
	steps(r.World, 6)
	if mode == "spool" || mode == "siege" {
		r.toggle(t, x.ID, true)
		if mode == "siege" {
			y := r.hub.Yards[x.ID].clone()
			y.Wounds = [3]int{2000000, 0, 0}
			y.Recover = *r.tm + 900
			r.hub.publishYard(y)
		}
	}
	saveChartFixture(t, r.World, path, r.p...)
}

func TestRadioSupportAndRecovery(t *testing.T) {
	r := prepareTowers(t)
	p := r.p[0]
	r.toggle(t, r.towers[2], true)
	id := r.hubID[0]
	x := r.hub.Yards[id]
	begins := *r.tm + 300
	left := x.Locker[7083]
	if left < 1 {
		t.Fatal("no reserve")
	}
	doDeck(t, r.World, p, 7083, workRequest{Action: "yardTake", Ticket: id, Count: left, Mode: "shared"})
	*r.tm = x.Turn + 12*3600
	v := r.hub.radioStatus(x.Realm, *r.tm)
	if v.Jammer != 0 || r.hub.Yards[r.towers[2]].Cold != x.Turn || r.hub.Yards[r.light].warm() || r.hub.Yards[r.light].Cold != begins {
		t.Fatal("dated trip", v, x.Turn, r.hub.Yards[r.light].Cold, r.hub.Yards[r.towers[2]].Cold)
	}
	doDeck(t, r.World, p, 7083, workRequest{Action: "yardKeep", Ticket: id, Count: left, Mode: "shared"})
	if y := r.hub.yard(r.light, *r.tm); y.warm() || r.hub.Yards[r.towers[2]].warm() {
		t.Fatal("service automatically restarted")
	}
	r.update(t)
}
func TestRadioGovernor(t *testing.T) {
	r := prepareTowers(t)
	w, p := r.World, r.p[0]
	light := r.hub.Yards[r.light]
	r.toggle(t, r.light, false)
	remove := workRequest{Action: "yardRemoveAll", Ticket: r.light}
	doDeck(t, w, p, 0, remove)
	if y := w.hub.Yards[r.light]; y.Retirement != *r.tm+2700 {
		t.Fatal(y.Retirement)
	}
	denyDeck(t, w, p, beaconItem, workRequest{Action: "yardDeploy", Planet: light.Planet, Mode: "corp"})
	*r.tm += 2700
	doDeck(t, w, p, 0, workRequest{Action: "yardScoop", Ticket: r.light})
	if w.hub.Yards[r.light] != nil || w.hub.radioStatus(p.sector, *r.tm).Beacons != 0 {
		t.Fatal("ghost beacon")
	}
	r.update(t)
}
