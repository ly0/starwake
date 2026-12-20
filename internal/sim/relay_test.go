package sim

import (
	"encoding/json"
	"fmt"
	"math"
	"sync"
	"testing"
	"time"
)

type relayTrial struct {
	*transportTrial
	post [2]int64
}

func buildRelays(t *testing.T, lit int) *relayTrial {
	t.Helper()
	return buildRelaysAt(t, lit, 0)
}
func buildRelaysAt(t *testing.T, lit int, lead int64) *relayTrial {
	t.Helper()
	w := New()
	tm := justiceClock(w)
	start := time.Now().Unix() - anchorWeek - 10*sovDay - lead
	*tm = start
	r := &relayTrial{transportTrial: &transportTrial{leagueTrial: &leagueTrial{World: w, tm: tm}}}
	sites := []int{1090, 1346, 1202}
	for i, star := range sites {
		p := slotPilot(t, w, fmt.Sprintf("u%016x", 0x22199299000000+i), star, 0)
		g := found(t, w, p, []string{"NORI", "WIND", "GLOW"}[i])
		g.Name = []string{"北辰航路署", "谷风联合", "灯海守望团"}[i]
		g.Bank = 4_000_000_000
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
	}
	a := r.establish(0)
	r.league = a.ID
	a.Name = "岸灯航运共同体"
	a.Tag = "BEAM"
	for i := 1; i < len(sites); i++ {
		r.admit(t, a, i)
	}
	*tm += anchorWeek
	r.settleAlliances(*tm)
	for i, star := range sites {
		g, p := r.g[i], r.p[i]
		f := &territory{Sector: star, Owner: g.ID, Name: g.Tag}
		w.hub.Network.Frontier[star] = f
		w.sectors[star].border = f
		world := 0
		for j := 1; j <= numWorlds(star); j++ {
			if climate(star, j) == 9 {
				continue
			}
			world = j
			if i < 2 {
				anchorHook(t, w, p, j)
			}
		}
		acquire(t, w, p, 5129, 1)
		hub := authorizeYard(t, w, p, 5129, workRequest{Action: "yardDeploy", Mode: "corp", Planet: world})
		r.hubID = append(r.hubID, hub.ID)
		if i == 2 {
			continue
		}
		acquire(t, w, p, relayItem, 1)
		order := workRequest{Action: "yardDeploy", Mode: "public", Planet: world, Aim: []string{"潮汐引桥", "回声引桥"}[i]}
		denyDeck(t, w, p, relayItem, order)
		order.Node = star + 1
		denyDeck(t, w, p, relayItem, order)
		order.Node = sites[1-i] + 1
		x := authorizeYard(t, w, p, relayItem, order)
		r.post[i] = x.ID
		if x.Finish != *tm+2700 || len(x.Parts) != 1 || !x.Drive.Builtin || x.Drive.Bearing != order.Node {
			t.Fatal(x)
		}
	}
	*tm += 2 * sovDay
	r.settleAlliances(*tm)
	r.seatOrder(0, 2, "capital", 0)
	*tm = time.Now().Unix() - 30 - lead
	r.settleAlliances(*tm)
	if a.Seat.Realm != sites[2]+1 {
		t.Fatal("seat", a.Seat)
	}
	for i, k := range r.post {
		p, hubID := r.p[i], r.hubID[i]
		fuel := pickArticle("stores", "fuel")
		stageOrder(w, p, p.sector, stockpile{logisticsNet: 1, 7084: 6460, fuel: 34000})
		doDeck(t, w, p, fuel, workRequest{Action: "yardFuel", Ticket: k, Count: 34000})
		denyDeck(t, w, p, conduit, workRequest{Action: "yardRemove", Ticket: k})
		denyDeck(t, w, p, conduit, workRequest{Action: "yardEnable", Ticket: k})
		doDeck(t, w, p, 7084, workRequest{Action: "yardKeep", Ticket: hubID, Count: 6460, Mode: "shared"})
		doDeck(t, w, p, logisticsNet, workRequest{Action: "yardFit", Ticket: hubID})
		doDeck(t, w, p, logisticsNet, workRequest{Action: "yardEnable", Ticket: hubID})
		if i < lit {
			doDeck(t, w, p, conduit, workRequest{Action: "yardEnable", Ticket: k})
		}
	}
	return r
}
func (r *relayTrial) at(p *pilot, i int) {
	x := r.hub.Yards[r.post[i]]
	p.Docked = false
	r.shiftRealm(p, mouth{x.Realm, x.Way}, 1.3+x.rim()+p.ship.rim())
}
func (r *relayTrial) order(p *pilot, i int) Command {
	x := r.hub.Yards[r.post[i]]
	f := r.hub.relayView(x, p, *r.tm)
	q, b := f.Outbound, f.Inbound
	return Command{Op: "explore", Mode: "bridge", Origin: p.sector + 1, Item: p.grid.info.Orbit, Value: p.Active, Ref: x.ID, RunID: f.Paired, Slot: q.Home + 1, Price: q.Cost, Lane: b.Home + 1, Trade: int64(b.Cost), Target: b.Denied}
}

func TestBridgeTerrainAndTransit(t *testing.T) {
	r := buildRelays(t, 2)
	p := r.p[0]
	x, y := r.hub.Yards[r.post[0]], r.hub.Yards[r.post[1]]
	if x.Bridge != y.ID || y.Bridge != x.ID || x.Fuel != 34000-2160 {
		t.Fatal(x, y)
	}
	r.at(p, 0)
	q := r.hub.relayView(x, p, *r.tm)
	if q.Halt != "" || q.Problem != "" || q.Outbound.Denied != "" || q.Outbound.Zone != 2 || q.Inbound.Zone != 1 || q.Inbound.Cost != 0 || q.Outbound.Cost != 8000 {
		t.Fatal(q)
	}
	c := r.order(p, 0)
	if x.rim() != 7 {
		t.Fatal("relay radius", x.rim())
	}
	p.field = &signalField{points: 1}
	r.Command(p.ID, c)
	if p.sector != x.Realm || r.hub.relayView(x, p, *r.tm).Halt == "" {
		t.Fatal("interdiction")
	}
	p.field = nil
	saved := p.ship.X
	p.ship.X = 10 + p.ship.rim()
	r.Command(p.ID, c)
	if p.sector != x.Realm {
		t.Fatal("remote transit")
	}
	p.ship.X = saved
	for i := range 6 {
		d := c
		switch i {
		case 0:
			d.Slot++
		case 1:
			d.Trade++
		case 2:
			d.Value++
		case 3:
			d.Price = 0
		case 4:
			d.RunID++
		case 5:
			d.Target = "旧提示"
		}
		r.Command(p.ID, d)
		if p.sector != x.Realm || r.hub.Yards[x.ID].Drive.Sent != 0 {
			t.Fatal("accepted stale order", i)
		}
	}
	r.Command(p.ID, c)
	debit := r.hub.Yards[x.ID]
	if debit.Drive.Sent != 1 || debit.Fuel != x.Fuel || debit.Drive.Charge != relayCapacity-8000 || p.sector != y.Realm || p.grid.info.Orbit != y.Way || p.entry.Relay != y.ID || !p.receiving() || p.GateWait == 0 {
		t.Fatalf("passage failure %+v %+v %d %d", debit.Drive, p.entry, p.sector, p.grid.info.Orbit)
	}
	r.update(t)
	p = r.p[0]
	if !p.receiving() || p.entry.Relay != y.ID || r.hub.Yards[x.ID].Drive != debit.Drive {
		t.Fatal("restore failure")
	}
	r.Command(p.ID, c)
	if r.hub.Yards[x.ID].Drive.Sent != 1 {
		t.Fatal("charged twice")
	}
	p.unmoor()
	r.at(p, 1)
	r.Command(p.ID, r.order(p, 1))
	if p.sector != y.Realm {
		t.Fatal("handoff bypass")
	}
	*r.tm += 11
	p.grid.expireArrival(p)
	r.Command(p.ID, r.order(p, 1))
	if p.sector != x.Realm || r.hub.Yards[y.ID].Drive.Sent != 1 || r.hub.Yards[y.ID].Drive.Charge != relayCapacity {
		t.Fatal("free return", p.sector)
	}
}
func TestBridgeTariffsAndRecovery(t *testing.T) {
	for i := range hullCount {
		ok := !capital(i) || codex.Hulls[i].Line == "CI"
		if ok != (relayBase(i) > 0) {
			t.Fatal("rate missing or forbidden", i, codex.Hulls[i].Line)
		}
	}
	if relayBase(capsuleClass) != 1000 || relayBase(152) != 19000 || relayBase(136) != 1000 || relayBase(143) != 1000 || relayBase(156) != 0 || relayBase(hullCount+10) != 0 {
		t.Fatal("admission")
	}
	for n := 1; n <= 4; n++ {
		d := float64(5 * n)
		if relayZone(d) != n || relayZone(math.Nextafter(d, math.Inf(1))) != n+1 {
			t.Fatal(n)
		}
	}
	r := relayDrive{Stamp: 100, Sent: 1}
	for cost := 500; cost <= 285000; cost += 500 {
		at := r.next(100, cost)
		if r.level(at-1) >= float64(cost) || r.level(at) < float64(cost) || r.next(at, cost) != 0 {
			t.Fatal(at, cost)
		}
	}
	r.Charge = relayCapacity / 4
	if math.Abs((r.level(101)-r.Charge)*3.6-500) > 0.001 {
		t.Fatal("peak")
	}
	r.Charge = 0
	r2 := relayDrive{Stamp: 1540, Sent: 1, Charge: r.level(1540)}
	if math.Abs(r.level(2400)-r2.level(2400)) > .000001 {
		t.Fatal("split")
	}
}
func TestBridgeConcurrentCharge(t *testing.T) {
	r := buildRelays(t, 2)
	x := r.hub.Yards[r.post[0]]
	x.Drive.Charge, x.Drive.Stamp, x.Drive.Sent = 8000, *r.tm, 1
	for _, p := range r.p {
		r.at(p, 0)
	}
	var wg sync.WaitGroup
	cmd := r.order(r.p[0], 0)
	for _, p := range r.p {
		wg.Add(1)
		go func() { defer wg.Done(); r.Command(p.ID, cmd) }()
	}
	wg.Wait()
	x = r.hub.Yards[x.ID]
	if x.Drive.Sent != 2 || x.Drive.Charge != 0 {
		t.Fatal("ledger", x.Drive)
	}
	won := 0
	for _, p := range r.p {
		if p.sector != x.Realm {
			won++
		} else {
			f := r.hub.relayView(x, p, *r.tm)
			if f.Outbound.Wait <= *r.tm || f.Outbound.Denied == "" {
				t.Fatal("missing ETA", f)
			}
		}
	}
	if won != 1 {
		t.Fatal(won)
	}
	r.update(t)
}
func TestBridgeRejectSave(t *testing.T) {
	r := buildRelays(t, 2)
	id := r.post[0]
	x := r.hub.Yards[id]
	for _, edit := range []func(*stead){
		func(a *stead) { a.Drive.Charge = 42 },
		func(a *stead) { a.Drive.Bearing = a.Realm + 1 },
		func(a *stead) { a.Drive.Sent = 1; a.Drive.Stamp = *r.tm; a.Drive.Charge = relayCapacity + 1 },
		func(a *stead) { a.Drive.Sent = 1; a.Drive.Stamp = *r.tm; a.Drive.Last = 500000 },
		func(a *stead) { a.Parts = nil },
	} {
		y := x.clone()
		edit(y)
		var z stead
		data, err := json.Marshal(y)
		if err != nil || json.Unmarshal(data, &z) != nil || z.validRelay() {
			t.Fatal(z.Drive)
		}
	}
}

func TestBridgeDirectionalPolicyAndCostAfterLoss(t *testing.T) {
	r := buildRelays(t, 2)
	p := r.p[0]
	r.at(p, 0)
	a := r.hub.Network.Alliances[r.league]
	x, y := r.hub.Yards[r.post[0]], r.hub.Yards[r.post[1]]
	e := onSurvey(t, r.World, "foreignvisitor", x.Realm, x.Way)
	r.at(e, 0)
	c := r.order(p, 0)
	r.Command(e.ID, c)
	if e.sector != x.Realm {
		t.Fatal("public ACL gave access outside the alliance")
	}
	v := r.hub.relayView(x, e, *r.tm)
	if v.Outbound.User || v.Outbound.Energy != 0 || v.Outbound.Home != -1 || v.Outbound.Denied == "" {
		t.Fatal("asset disclosure", v)
	}
	y.Policy = "corp"
	r.Command(p.ID, c)
	if p.sector != x.Realm {
		t.Fatal("ignored change of return rights")
	}
	c = r.order(p, 0)
	if c.Target == "" {
		t.Fatal("missing one way warning")
	}
	r.removeSignatory(a, r.g[2], *r.tm, "脱离")
	r.Command(p.ID, c)
	if p.sector != x.Realm {
		t.Fatal("stale price")
	}
	legs := r.hub.relayNetwork(p, *r.tm)
	if len(legs) != 2 || legs[0].Outbound.Cost != 60000 || legs[0].Outbound.Lost != *r.tm+30*sovDay || legs[0].Inbound.Denied == "" {
		t.Fatal(legs)
	}
	var atlas struct {
		Bridges []relayPoint `json:"bridges"`
	}
	if err := json.Unmarshal(r.atlas(*r.tm, p.ID), &atlas); err != nil || len(atlas.Bridges) != 2 || !atlas.Bridges[0].Access || atlas.Bridges[1].Access || atlas.Bridges[0].Zone != 5 {
		t.Fatal("public passage", err, atlas)
	}
	if err := json.Unmarshal(r.atlas(*r.tm, e.ID), &atlas); err != nil || atlas.Bridges[0].Access || atlas.Bridges[0].Zone != 0 {
		t.Fatal("outsider", err, atlas)
	}
	r.Command(p.ID, r.order(p, 0))
	if p.sector != y.Realm || r.hub.Yards[x.ID].Drive.Charge != relayCapacity-60000 {
		t.Fatal("restricted return blocked authorized departure", p.sector)
	}
}
func TestBridgeGridFailureAndTeardown(t *testing.T) {
	r := buildRelays(t, 2)
	p := r.p[1]
	x := r.hub.Yards[r.post[1]]
	x.Drive.Sent, x.Drive.Stamp, x.Drive.Charge = 4, *r.tm, 123000
	disable := workRequest{Action: "yardDisable", Ticket: r.hubID[1]}
	doDeck(t, r.World, p, logisticsNet, disable)
	y := r.hub.Yards[x.ID]
	if y.warm() || y.PaidTo != 0 || y.Drive != x.Drive {
		t.Fatal("outage", y)
	}
	if f := r.hub.relayView(r.hub.Yards[r.post[0]], r.p[0], *r.tm); f.Problem == "" {
		t.Fatal("dark destination")
	}
	denyDeck(t, r.World, p, conduit, workRequest{Action: "yardEnable", Ticket: x.ID})
	denyDeck(t, r.World, p, relayItem, workRequest{Action: "yardAim", Ticket: x.ID, Node: 1203})
	denyDeck(t, r.World, p, relayItem, workRequest{Action: "yardUnpair", Ticket: x.ID})
	doDeck(t, r.World, p, relayItem, workRequest{Action: "yardRemoveAll", Ticket: x.ID})
	if r.hub.Yards[x.ID].Retirement != *r.tm+relayAnchor {
		t.Fatal("retirement")
	}
	*r.tm += relayAnchor
	doDeck(t, r.World, p, relayItem, workRequest{Action: "yardScoop", Ticket: x.ID})
	if r.hub.Yards[x.ID] != nil || r.hub.Yards[r.post[0]].Bridge != 0 {
		t.Fatal("stale endpoint")
	}
	r.update(t)
}

func TestBridgeOvernightMetering(t *testing.T) {
	r := buildRelays(t, 2)
	site := r.hub.Yards[r.hubID[0]]
	site.Locker[7084] = 25
	end := site.Turn + 3600
	before := r.hub.Yards[r.post[0]]
	*r.tm += 11 * 3600
	y := r.hub.yard(before.ID, *r.tm)
	if y.warm() || y.Cold != end || y.Fuel != before.Fuel-30 {
		t.Fatal("offline cutover", y.warm(), y.Cold, end, before.Fuel, y.Fuel)
	}
	r.update(t)
}
