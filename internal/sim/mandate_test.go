package sim

import (
	"fmt"
	"testing"
	"time"
)

type claimTrial struct {
	*leagueTrial
	yard int64
}

func charterField(t *testing.T, w *World, tm *int64, hulls ...int) *claimTrial {
	t.Helper()
	return primeCharter(t, w, tm, connectedOffices(t, 3)[0], nil, hulls...)
}
func primeCharter(t *testing.T, w *World, tm *int64, realm int, prepare func(*claimTrial), hulls ...int) *claimTrial {
	t.Helper()
	r := supplyCharter(t, w, tm, realm, hulls...)
	if prepare != nil {
		prepare(r)
	}
	return charterLaunch(t, w, tm, realm, r)
}

func supplyCharter(t *testing.T, w *World, tm *int64, realm int, hulls ...int) *claimTrial {
	t.Helper()
	r := &claimTrial{leagueTrial: &leagueTrial{World: w, tm: tm}}
	*tm = time.Now().Unix() - anchorWeek - 7*86400
	for i, hull := range hulls {
		p := slotPilot(t, w, fmt.Sprintf("u%016x", 0x12121900000000+i), realm, 0)
		g := found(t, w, p, []string{"DUNE", "POOL", "MIST", "GLEN"}[i])
		g.Name = []string{"鸣沙舰队", "寒潭勘察局", "雾湾工业", "幽谷船运"}[i]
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
		r.p = append(r.p, p)
		r.g = append(r.g, g)
		switch i {
		case 0, 1:
			a := r.establish(i)
			if a == nil {
				t.Fatal("alliance registration", p.notices)
			}
			a.Name = []string{"归帆同盟", "渊川联席"}[i]
		case 2:
			r.admit(t, w.hub.Network.Alliances[r.g[0].Alliance], i)
		}
		p.deliverHull(hull)
		w.Command(p.ID, Command{Op: "board", Item: hull})
		if p.Active != hull {
			t.Fatal("board", hull, p.notices)
		}
		p.setEquipment(fittedShip{Hull: hull, Core: p.Fit})
		p.setStats()
		p.restore()
		mountSystem(t, w, p, 0, 8112)
		if p.systemAt(0) == nil {
			t.Fatal("no system", hull)
		}
		supplyShip(t, p, 7689, 12)
	}
	*tm += anchorWeek
	w.settleAlliances(*tm)
	return r
}

func charterLaunch(t *testing.T, w *World, tm *int64, realm int, r *claimTrial) *claimTrial {
	t.Helper()
	p := r.p[0]
	acquire(t, w, p, jurisdictionHub, 1)
	x := authorizeYard(t, w, p, jurisdictionHub, workRequest{Action: "yardDeploy", Mode: "corp", Planet: 1})
	r.yard = x.ID
	if !x.InTrust || x.management(&w.hub, p.ID) || x.allows(&w.hub, p.ID) {
		t.Fatal("installer retained control")
	}
	*tm = time.Now().Unix() - 90
	if *tm < x.Finish {
		t.Fatal("too early", x.Finish-*tm)
	}
	for i, q := range r.p {
		systemsAway(t, w, q, 0, 0)
		w.shiftRealm(q, mouth{realm, x.Way}, 10)
		z := q.grid
		e := z.syncPost(x, *tm)
		q.ship.X, q.ship.Y, q.ship.Z = e.X+e.rim()+q.ship.rim()+14+float64(i), e.Y+float64(i)*5, e.Z
		q.face = q.face.turned(axis3{-1, 0, 0})
		q.dirty()
	}
	steps(w, 3)
	return r
}
func (r *claimTrial) hubTarget() *Entity { return r.p[0].grid.objects[postID(r.yard)] }
func (r *claimTrial) linkOrder(i int) Command {
	c := launchDevice(r.p[i], 0)
	c.Pulse = 2
	c.Target = postID(r.yard)
	if d := r.hub.Watches[r.p[i].sector]; d != nil {
		c.Note = battleIntent(r.g[i].Alliance, d.League)
	}
	return c
}
func (r *claimTrial) lock(t *testing.T, i int) {
	t.Helper()
	targetDevice(t, r.World, r.p[i], r.hubTarget())
}
func (r *claimTrial) link(t *testing.T, i int) *systemRun {
	t.Helper()
	return fireDevice(t, r.World, r.p[i], r.linkOrder(i))
}
func (r *claimTrial) reload(t *testing.T) {
	t.Helper()
	r.World = deckReload(t, r.World)
	for i, p := range r.p {
		r.p[i] = r.registry[p.ID]
		r.g[i] = r.hub.Network.member(p.ID)
	}
}
func TestMandateAcquisition(t *testing.T) {
	w := New()
	r := charterField(t, w, justiceClock(w), 80, 80, 80)
	e := r.hubTarget()
	if e == nil || e.Chain == nil || e.Chain.Status != "中立待接管" || !e.Immortal {
		t.Fatal("missing neutral beacon", e)
	}
	for i := range r.p {
		r.lock(t, i)
	}
	p := r.p[0]
	cycle := systemSteps(120000)
	u := r.link(t, 0)
	v := r.link(t, 2)
	if u.Left != cycle || !u.Repeat || u.Delay != cycle || p.Load[7689] != 11 || !p.dockLocked() || !p.shiftLocked() || p.noRemote() || u.Tuned || u.site != r.yard {
		t.Fatal("startup", *u, p.Load)
	}
	steps(w, cycle)
	if !u.Tuned || !v.Tuned || u.Delay != 0 || p.Load[7689] != 10 || e.Chain.Done != 0 || e.Chain.Tuning != 2 || len(w.hub.Claims) != 0 {
		t.Fatal("warm", *u, *e.Chain, p.notices)
	}
	steps(w, 24)
	if e.Chain.Done != 24 || e.Chain.Factions != 1 || e.Chain.Active != 2 {
		t.Fatal("stacked", *e.Chain)
	}
	b := r.link(t, 1)
	steps(w, cycle+5)
	if e.Chain.Done != 24+cycle || e.Chain.Status != "多方对峙" || e.Chain.Factions != 2 || e.Chain.Active != 3 || b.Cold {
		t.Fatal("contest", *e.Chain)
	}
	for _, i := range []int{0, 2} {
		q := r.p[i]
		w.Command(q.ID, Command{Op: "unlock", Target: e.ID, Origin: q.sector + 1, Item: q.grid.info.Orbit})
	}
	steps(w, 1)
	if !u.Cold || !v.Cold || !p.dockLocked() || e.Chain.Status != "清除对方进度" || e.Chain.Done != 23+cycle {
		t.Fatal("withdraw", *e.Chain, *u, p.notices)
	}
	steps(w, 23+cycle)
	if e.Chain.Done != 0 || len(w.hub.Claims) != 0 || p.dockLocked() {
		t.Fatal("progress cleared", *e.Chain)
	}
	steps(w, tapBase-1)
	if e.Chain == nil || e.Chain.Done != tapBase-1 || e.Chain.Holding != "A1" || w.hub.Network.Frontier[p.sector] != nil {
		t.Fatal("premature", e.Chain, r.p[1].notices)
	}
	steps(w, 1)
	x := w.hub.Yards[r.yard]
	f := w.hub.Network.Frontier[p.sector]
	if x.InTrust || x.Owner != r.p[1].ID || x.Corporation != r.g[1].ID || f == nil || f.Owner != r.g[1].ID || f.Nexus != x.ID || e.Chain == nil || e.Chain.War == nil || e.Chain.War.Site != x.ID || e.Chain.Holding != "A1" || !b.Cold || b.Repeat || !r.p[1].dockLocked() || len(w.hub.Claims) != 0 {
		t.Fatal("claim", x.InTrust, f, *b)
	}
	r.reload(t)
	if r.hub.Yards[r.yard].InTrust || r.hub.Network.Frontier[p.sector].Nexus != r.yard {
		t.Fatal("lost title")
	}
}

func TestMandateInterrupt(t *testing.T) {
	w := New()
	r := charterField(t, w, justiceClock(w), 80)
	p := r.p[0]
	d := newPassDesk(t, w, p)
	d.send(Command{Mode: "assign", Parts: [][2]int{{int(r.yard), 0}}})
	if w.hub.Yards[r.yard].Profile != 0 {
		t.Fatal("installer assigned private rules")
	}
	x := w.hub.Yards[r.yard]
	e := r.hubTarget()
	order := r.linkOrder(0)
	a := product(order.Value)
	no := func(c Command) {
		t.Helper()
		prior, charge := p.Load[7689], p.Energy
		w.Command(p.ID, c)
		if p.activeChain() != nil || p.Load[7689] != prior || p.Energy != charge {
			t.Fatal("billed a refused order", c)
		}
	}
	no(order)
	r.lock(t, 0)
	start := p.ship.X
	p.ship.X = e.X + e.rim() + 65
	no(order)
	p.ship.X = start
	p.velocityAt(axis3{4.1, 0, 0})
	no(order)
	p.rest()
	stale := order
	stale.Ref++
	no(stale)
	fake := order
	fake.Target = p.ship.ID
	no(fake)
	g := r.g[0]
	alliance := g.Alliance
	g.Alliance = 0
	no(order)
	g.Alliance = alliance
	at := *r.tm
	*r.tm = x.Finish - 1
	no(order)
	*r.tm = at
	p.Energy = 0
	no(order)
	p.restore()
	v := p.grid.checkMandate(p, a, &systemRun{runRecord: runRecord{Target: e.ID}}, true)
	if v.Why != "" || v.Need != tapBase {
		t.Fatal("preview", v, p.notices)
	}
	cycle := systemSteps(120000)
	run := r.link(t, 0)
	if p.PendingTrace < *r.tm+900 || p.Law.Weapons < *r.tm+weaponsSeconds {
		t.Fatal("aggression")
	}
	for _, op := range []string{"dock", "jump", "eject", "slip", "transferOrbit", "cloak", "veil"} {
		if p.systemBlock(op) == "" {
			t.Fatal("bypass", op)
		}
	}
	for _, op := range []string{"orbit", "approach", "trim"} {
		if p.systemBlock(op) != "" {
			t.Fatal("disabled thrust", op)
		}
	}
	steps(w, cycle+123)
	if !run.Tuned || e.Chain.Done != 123 {
		t.Fatal("calibration", p.notices, e.Chain)
	}
	// Disconnecting freezes this ship's contribution. Offline elapsed time
	// still counts against a last cycle and never causes another debit.
	id, name := p.ID, p.ship.Name
	raw := w.Leave(id)
	*r.tm += 20
	if err := w.JoinClient(id, name, 0, raw, "s3", 143); err != nil {
		t.Fatal(err)
	}
	p = w.registry[id]
	r.p[0] = p
	if p.activeChain() != a || p.Load[7689] != 10 || !p.shiftLocked() {
		t.Fatal("new pilot omitted custody", p.Load, p.systems)
	}
	held := p.systems.slots[0]
	if held.Left != cycle-123-systemSteps(20000) || !held.Cold || held.Target != "" || held.Tuned || held.Repeat {
		t.Fatal("resume", held)
	}
	r.reload(t)
	w = r.World
	p = r.p[0]
	steps(w, held.Left-1)
	if !p.dockLocked() || r.hubTarget().Chain.Done != 123 || len(w.hub.Claims) != 1 {
		t.Fatal("saved custody", p.systems, r.hubTarget().Chain)
	}
	steps(w, 1)
	if p.dockLocked() || p.shiftLocked() {
		t.Fatal("overdue penalty")
	}
	r.lock(t, 0)
	v2 := r.link(t, 0)
	steps(w, cycle-1)
	if v2.Tuned || v2.Cold || v2.Delay != 1 || r.hubTarget().Chain.Done != 123 {
		t.Fatal("must recalibrate", *v2)
	}
	stop := r.linkOrder(0)
	stop.Pulse, stop.RunID = 3, v2.Key-1
	w.Command(p.ID, stop)
	if !v2.Repeat {
		t.Fatal("stale shutdown")
	}
	stop.RunID = v2.Key
	w.Command(p.ID, stop)
	if v2.Repeat || v2.Cold || !p.shiftLocked() {
		t.Fatal("premature shutdown")
	}
	steps(w, 5)
	if p.activeChain() != nil || r.hubTarget().Chain.Done != 123 || p.Load[7689] != 9 {
		t.Fatal("unexpected continuation")
	}
}
func TestMandateFuelAndConsent(t *testing.T) {
	w := New()
	r := charterField(t, w, justiceClock(w), 80)
	p := r.p[0]
	r.lock(t, 0)
	p.Load = p.Load.copy()
	p.Freight -= p.holdSpace(p.Load)
	p.Load.add(7689, -11)
	p.Freight += p.holdSpace(p.Load)
	run := r.link(t, 0)
	steps(w, run.Length+1)
	if p.activeChain() != nil || p.Load[7689] != 0 || len(w.hub.Claims) != 0 {
		t.Fatal("unpaid renewal")
	}
	supplyShip(t, p, 7689, 4)
	run = r.link(t, 0)
	steps(w, run.Length+7)
	p.ship.X = r.hubTarget().X + r.hubTarget().rim() + 64
	steps(w, 1)
	p.ship.X = r.hubTarget().X + r.hubTarget().rim() + 18
	steps(w, 1)
	if !run.Cold || run.Repeat || !p.dockLocked() || r.hubTarget().Chain.Done != 7 {
		t.Fatal("lost signal", *run, r.hubTarget().Chain)
	}
	steps(w, run.Left)
	if !p.grid.hasFix(p, r.hubTarget()) {
		r.lock(t, 0)
	}
	run = r.link(t, 0)
	steps(w, run.Length+2)
	r.g[0].Alliance = 0
	steps(w, 1)
	if !run.Cold || r.hubTarget().Chain.Done != 9 {
		t.Fatal("lost membership", run)
	}
}
func TestMandateHeavyHull(t *testing.T) {
	w := New()
	r := charterField(t, w, justiceClock(w), 156)
	p := r.p[0]
	r.lock(t, 0)
	run := r.link(t, 0)
	if run.Length != systemSteps(600000) || !p.noRemote() || p.systemLength(product(8111)) != systemSteps(1500000) {
		t.Fatal("capital", run)
	}
	r.reload(t)
	if !r.p[0].noRemote() {
		t.Fatal("incoming repair block lifted")
	}
}

func TestMandateCatalogueAndPilot(t *testing.T) {
	w, p, _ := systemHull(t, 80)
	for i := 0; i < 6; i++ {
		slot := 8111 + i
		a := product(slot)
		if a == nil || a.Flight == nil || a.Role != linkRole || a.Flight.Family != 1313 || a.factor("maxGroupFitted") != 1 || a.factor("speedLimit") != []float64{4000, 4000, 4200, 4000, 4000, 4000}[i] || a.n("rack") != 1 || a.n("reachM") != []int{20000, 50000, 20000, 20000, 20000, 24000}[i] {
			t.Fatal(slot)
		}
		fuel, n, draw := p.systemBill(a, 0)
		if fuel != 7689 || n != 1 || draw != []int{50, 500, 50, 50, 20, 50}[i] || p.systemLength(a) != systemSteps([]int{300000, 120000, 300000, 300000, 300000, 300000}[i]) {
			t.Fatal(slot, fuel, n, draw)
		}
		var devices meterRack
		v := fittedShip{Hull: p.Active}
		devices[0] = slot
		if _, why := v.inspectSlots(p.Ranks, p.mind, p, devices); why != "" {
			t.Fatal("single", slot, why)
		}
		devices[1] = 8111
		if _, why := v.inspectSlots(p.Ranks, p.mind, p, devices); why == "" {
			t.Fatal("double mounted", slot)
		}
	}
	mountSystem(t, w, p, 0, 8111)
	w = New()
	r := charterField(t, w, justiceClock(w), 20)
	r.lock(t, 0)
	q := r.p[0]
	w.Command(q.ID, r.linkOrder(0))
	if q.Load[7689] != 12 || q.activeChain() != nil {
		t.Fatal("interceptor activation")
	}
}

func TestMandateTrustAndSnapshot(t *testing.T) {
	w := New()
	r := charterField(t, w, justiceClock(w), 80)
	p := r.p[0]
	x := w.hub.Yards[r.yard]
	if w.hub.Network.Frontier[x.Realm] != nil || w.hub.workforceOwner(x) != 0 || x.built(*r.tm) || w.hub.holdsSystem(x.Corporation, x.Realm) {
		t.Fatal("registration is not ownership")
	}
	denyDeck(t, w, p, x.Item, workRequest{Action: "yardPermit", Mode: "public", Ticket: x.ID, Page: "stead"})
	denyDeck(t, w, p, x.Item, workRequest{Action: "yardRemoveAll", Ticket: x.ID, Page: "stead"})
	z := w.hub.Network.Charters[x.Corporation]
	outsider := slotPilot(t, w, "lone", x.Realm, 0)
	found(t, w, outsider, "LONE")
	sc := w.hub.Network.member(outsider.ID)
	if why := w.hub.registerCharter(&stead{Item: x.Item, Realm: x.Realm, Corporation: sc.ID}); why == "" {
		t.Fatal("missing assembly")
	}
	if why := w.hub.registerCharter(&stead{Item: x.Item, Realm: x.Realm, Corporation: z.ID, Profile: 27}); why == "" {
		t.Fatal("private installation")
	}
	if why := w.hub.newSiteCheck(x, *r.tm); why == "" {
		t.Fatal("double registration")
	}
	r.lock(t, 0)
	u := r.link(t, 0)
	steps(w, u.Length+10)
	_, fields := p.grid.activeFields()
	if len(fields) != 1 || fields[0].Target != postID(x.ID) || fields[0].Kind != linkRole || !fields[0].Tuned {
		t.Fatal("flight telemetry", fields)
	}
	snapshot := w.hub.frozen()
	steps(w, 1)
	if snapshot.Claims[x.ID].Steps != 10 || snapshot.checkMandates() != nil {
		t.Fatal("mutable snapshot", snapshot.Claims)
	}
	snapshot.Claims[x.ID].Steps = tapBase
	if snapshot.checkMandates() == nil {
		t.Fatal("save accepted full claim")
	}
	snapshot.Claims[x.ID].Steps = 10
	snapshot.Claims[x.ID].Side = -1
	if snapshot.checkMandates() == nil {
		t.Fatal("invalid alliance")
	}
	delete(snapshot.Claims, x.ID)
	bad := x.clone()
	bad.Profile = 42
	snapshot.Yards[x.ID] = bad
	if snapshot.checkMandates() == nil {
		t.Fatal("unearned permissions in archive")
	}
}

func TestMandateFittingProjection(t *testing.T) {
	for _, h := range []int{20, 80, 156} {
		w, p, _ := systemHull(t, h)
		mountSystem(t, w, p, 0, 8112)
		before := p.fittedBatteries()
		if before == nil || len(before.Banks) != 0 || before.Capacity != p.cell(0) || before.Recharge != p.cell(1) {
			t.Fatal("hull projection", h, before)
		}
		if h == 20 {
			if before.Link != nil {
				t.Fatal("interceptor simulated capture")
			}
		} else if before.Link == nil || before.Link.Draw != 500 || before.Link.Steps != p.systemLength(product(8112)) {
			t.Fatal("channel projection", h, before.Link)
		}
		doDeck(t, w, p, 8112, workRequest{Page: "survey", Action: "rackOff", Slot: 0})
		after := p.fittedBatteries()
		if after == nil || after.Capacity != before.Capacity || after.Recharge != before.Recharge || after.Link != nil || p.systemAt(0) != nil {
			t.Fatal("offline changed capacitor or retained drain", h, after)
		}
		if h != 20 && before.Link == nil {
			t.Fatal("prior projection mutated")
		}
		w = deckReload(t, w)
		if d := w.registry[p.ID].fittedBatteries(); d == nil || d.Capacity != before.Capacity || d.Link != nil {
			t.Fatal("reload", h, d)
		}
	}
}
