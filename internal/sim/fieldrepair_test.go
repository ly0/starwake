package sim

import (
	"encoding/json"
	"testing"
	"time"
)

func medicRelay(t *testing.T, lit int) (*relayTrial, *pilot, *Entity) {
	t.Helper()
	r := buildRelays(t, lit)
	p := r.p[0]
	p.deliverHull(180)
	r.Command(p.ID, Command{Op: "board", Item: 180})
	if p.Active != 180 {
		t.Fatal("medic boarding", p.notices)
	}
	p.setEquipment(fittedShip{Hull: p.Active, Core: p.Fit})
	p.setStats()
	p.restore()
	for k, a := range []int{7639, 7640, 7641, 7642, 7621} {
		mountSystem(t, r.World, p, k, a)
	}
	supplyShip(t, p, 7689, 210)
	r.at(p, 0)
	systemsAway(t, r.World, p, 9, 2)
	steps(r.World, 8)
	e := p.grid.objects[postID(r.post[0])]
	if e == nil || p.grid.fieldActor(e) == nil || p.grid.signature(e) != 20000 {
		t.Fatal("missing relay")
	}
	return r, p, e
}

func TestFieldShellScale(t *testing.T) {
	r, p, e := medicRelay(t, 2)
	z := p.grid
	id := r.post[0]
	x := r.hub.Yards[id]
	if !x.warm() || x.hullLayers() != ([3]int{2000000, 2000000, 12000000}) {
		t.Fatal(x.hullLayers())
	}
	z.damagePost(p, e, 10_000_004, &p.ship, "arc")
	x = r.hub.Yards[id]
	if x.Wounds != ([3]int{2000000, 500001, 0}) || p.Combat.Last != 2500001 || !x.Shell.Expanded {
		t.Fatal(x.Wounds, x.Shell, p.Combat.Last)
	}
	if v := x.advance(*r.tm + 3800); v.Wounds != x.Wounds || v.Recover != 0 {
		t.Fatal("passive recovery")
	}
	for i := range 4 {
		doDeck(t, r.World, p, conduit, workRequest{Action: "yardDisable", Ticket: id})
		y := r.hub.Yards[id]
		if y.warm() || y.Wounds != ([3]int{500000, 125001, 0}) || y.Shell.Excess[1] != 3 {
			t.Fatal(i, y.Wounds, y.Shell)
		}
		if i == 1 {
			deckReload(t, r.World)
		}
		doDeck(t, r.World, p, conduit, workRequest{Action: "yardEnable", Ticket: id})
		y = r.hub.Yards[id]
		if !y.warm() || y.Wounds != x.Wounds || !y.validShell() {
			t.Fatal(i, y.Wounds)
		}
	}
	y := x.clone()
	y.Fuel = 0
	y = y.advance(y.PaidTo)
	if y.warm() || y.Wounds != ([3]int{500000, 125001, 0}) || !y.validShell() {
		t.Fatal("expiry", y.Wounds)
	}
	legacy := x.clone()
	legacy.Shell = shellState{}
	legacy.Wounds = [3]int{500000, 2, 0}
	normalized := legacy.advance(*r.tm)
	if normalized.Wounds != ([3]int{2_000_000, 8, 0}) || !legacy.validShell() || normalized.advance(*r.tm) != normalized {
		t.Fatal("conversion", normalized.Wounds)
	}
}

func TestFieldDeadline(t *testing.T) {
	const start int64 = 86400 * 42
	for hour := 0; hour < 24; hour++ {
		for second := int64(0); second < 86400; second += 17 {
			now := start + second
			at := fieldDeadline(now, hour, 0)
			if at%86400 != int64(hour)*3600 || at < now+3600 || at >= now+25*3600 || fieldDeadline(now, hour, -1800) != at-1800 || fieldDeadline(now, hour, 1800) != at+1800 {
				t.Fatal(hour, second, at-now)
			}
		}
	}
	if fieldDeadline(start, 1, 0) != start+3600 || fieldDeadline(start+1, 1, 0) != start+90000 {
		t.Fatal("exact hour")
	}
}

func TestFieldBroken(t *testing.T) {
	r, p, e := medicRelay(t, 2)
	z := p.grid
	id := r.post[0]
	fire := func(n int) { z.damagePost(p, e, n, &p.ship, "arc") }
	fire(15_999_996)
	if p.Combat.Last != 3_999_999 || e.Immortal {
		t.Fatal("early freeze", e.HP, p.Combat.Last)
	}
	fire(80_000_000)
	x := r.hub.Yards[id]
	if x == nil || x.warm() || !e.Immortal || x.Wounds != ([3]int{500000, 500000, 0}) || p.Combat.Last != 1 || x.Reinforced < *r.tm+1800 || x.Reinforced > *r.tm+91800 || x.relayOffline(*r.tm) == "" {
		t.Fatal("overrun", x, p.Combat.Last)
	}
	fire(99_000_000)
	if p.Combat.Last != 0 || x != r.hub.Yards[id] {
		t.Fatal("reinforced hit")
	}
	targetDevice(t, r.World, p, e)
	b := p.Energy
	cmd := launchDevice(p, 0)
	cmd.Target = e.ID
	r.Command(p.ID, cmd)
	if b != p.Energy || p.systems != nil && p.systems.slots[0].ID != 0 {
		t.Fatal("rep during reinforcement")
	}
	if u := deckReload(t, r.World).hub.Yards[id]; u.Reinforced != x.Reinforced || u.warm() {
		t.Fatal("persistence")
	}
	*r.tm = x.Reinforced + 2
	denyDeck(t, r.World, p, conduit, workRequest{Action: "yardEnable", Ticket: id})
	denyDeck(t, r.World, p, 0, workRequest{Action: "yardRepair", Ticket: id})
	fire(11_999_999)
	x = r.hub.Yards[id]
	if x == nil || x.Wounds[2] != 11999999 || x.Reinforced == 0 || e.HP != 1 {
		t.Fatal("hull", e.HP)
	}
	y := x.clone()
	if n, ok := y.restoreField(*r.tm, frameBand, 12000000); n != 11999999 || ok || y.Reinforced == 0 {
		t.Fatal("hull cannot reset")
	}
	if n, ok := y.restoreField(*r.tm, armorBand, 499999); n != 499999 || ok || y.Wounds[1] != 1 {
		t.Fatal("partial")
	}
	r.hub.publishYard(y)
	z.syncPost(y, *r.tm)
	cmd = launchDevice(p, 1)
	cmd.Target = e.ID
	cmd.Pulse = 2
	run := fireDevice(t, r.World, p, cmd)
	steps(r.World, run.Length-1)
	if r.hub.Yards[id] != y {
		t.Fatal("premature armor")
	}
	steps(r.World, 1)
	x = r.hub.Yards[id]
	if x.Wounds != ([3]int{}) || x.Reinforced != 0 || x.warm() || e.Shield != 500000 || e.HP != 12500000 || p.systems != nil && p.systems.slots[1].ID != 0 {
		t.Fatal("not rearmed", x.Wounds, e, p.notices)
	}
	fuel := x.Fuel
	doDeck(t, r.World, p, conduit, workRequest{Action: "yardEnable", Ticket: id})
	if a := r.hub.Yards[id]; !a.warm() || a.Fuel != fuel-2160 {
		t.Fatal("restart")
	}
	fire(16_000_001)
	*r.tm = r.hub.Yards[id].Reinforced + 1
	fire(12_000_000)
	if r.hub.Yards[id] != nil || z.objects[e.ID] != nil || r.hub.Yards[r.post[1]].Bridge != 0 {
		t.Fatal("destroyed peer")
	}
	deckReload(t, r.World)
}

func TestFieldProjection(t *testing.T) {
	r, p, e := medicRelay(t, 2)
	z := p.grid
	id := r.post[0]
	z.damagePost(p, e, 13_000_000, &p.ship, "test")
	cmd := launchDevice(p, 0)
	cmd.Target = e.ID
	b := p.Energy
	r.Command(p.ID, cmd)
	if b != p.Energy || p.systems != nil && p.systems.slots[0].ID != 0 {
		t.Fatal("lock bypass")
	}
	targetDevice(t, r.World, p, e)
	view := func() systemsBoard {
		var d systemsBoard
		if err := json.Unmarshal(z.readSystems(p, e.ID, *r.tm), &d); err != nil || len(d.Slots) != 5 || !d.Locked || d.Aid != "" {
			t.Fatal(err, d)
		}
		return d
	}
	d := view()
	est := d.Slots[0].Service
	if est == nil || est.Range != 1 || est.Applied < 1 || est.Applied != d.Slots[0].Gain || d.Slots[2].Block == "" || d.Slots[3].Block == "" {
		t.Fatal("estimate", d.Slots)
	}
	before := r.hub.Yards[id].Wounds
	x := fireDevice(t, r.World, p, cmd)
	if x.Length <= 1 || e.Shield != est.Applied || before[0]-r.hub.Yards[id].Wounds[0] != est.Applied || p.Energy >= b {
		t.Fatal("shield", est, e.Shield, p.Energy, b)
	}
	cmd = launchDevice(p, 1)
	cmd.Target = e.ID
	y := fireDevice(t, r.World, p, cmd)
	steps(r.World, y.Length-1)
	p.clearSensors()
	steps(r.World, 1)
	if r.hub.Yards[id].Wounds[1] != before[1] {
		t.Fatal("lost lock applied")
	}
	targetDevice(t, r.World, p, e)
	a := product(7640)
	reach, loss := p.relayBands(a)
	p.ship.Y = 0
	p.ship.X = e.X + e.rim() + p.ship.rim() + (reach+loss)*.001
	if d := view(); d.Slots[1].Service == nil || d.Slots[1].Service.Range < .49 || d.Slots[1].Service.Range > .51 {
		t.Fatal("falloff", d.Slots[1])
	}
	p.ship.X += (loss*2 + 100) * .001
	if why := z.checkSystem(p, a, &systemRun{runRecord: runRecord{Target: e.ID}}, cmd); why == "" {
		t.Fatal("out of range")
	}
}

func TestFieldCold(t *testing.T) {
	r, p, e := medicRelay(t, 0)
	z := p.grid
	z.damagePost(p, e, 4_000_001, &p.ship, "test")
	x := r.hub.Yards[r.post[0]]
	if x == nil || x.Reinforced != 0 || x.Wounds != ([3]int{500000, 500000, 1}) || p.Combat.Last != 1_000_001 {
		t.Fatal("low power", e.HP, p.Combat.Last)
	}
	z.damagePost(p, e, 12_000_000, &p.ship, "test")
	if r.hub.Yards[x.ID] != nil {
		t.Fatal("low power should not reinforce")
	}
}

func repairChart(t *testing.T, path, mode, pilotID string) {
	t.Helper()
	if mode == "well" {
		w := New()
		now := justiceClock(w)
		*now = time.Now().Unix() - anchorWeek - 2700 - 35
		p := slotPilot(t, w, pilotID, 0, 0)
		found(t, w, p, "KIND")
		p.Credits = maxBalance / 2
		x := primeWell(t, w, p, now, 4000, 4100)
		p.Docked = false
		w.shiftRealm(p, mouth{x.Realm, x.Way}, 30)
		systemsAway(t, w, p, 31, 2)
		steps(w, 8)
		z := p.grid
		z.damagePost(nil, z.objects[postID(x.ID)], 18_600_004, &p.ship, "test")
		saveChartFixture(t, w, path, p)
		return
	}
	r, p, e := medicRelay(t, 2)
	z := p.grid
	z.damagePost(nil, e, 16_000_001, &p.ship, "test")
	id := r.post[0]
	y := r.hub.Yards[id].clone()
	if mode != "freeze" {
		y.Reinforced = *r.tm - 10
		y.Wounds[2] = 2_163_307
		switch mode {
		case "shield":
			y.Wounds[0] = 232
		case "armor":
			y.Wounds[1] = 473
		case "hull":
			y.Wounds[1] = 14704
			y.Wounds[0] = 246810
		default:
			t.Fatal(mode)
		}
	}
	r.hub.publishYard(y)
	z.syncPost(y, *r.tm)
	q := r.p[1]
	r.at(q, 0)
	systemsAway(t, r.World, q, 12, 9)
	steps(r.World, 5)
	saveChartFixture(t, r.World, path, r.p...)
}

func TestFieldProjector(t *testing.T) {
	r := buildRelays(t, 2)
	p := r.p[0]
	r.at(p, 0)
	systemsAway(t, r.World, p, 11, 0)
	steps(r.World, 5)
	z := p.grid
	e := z.objects[postID(r.post[0])]
	z.damagePost(nil, e, 800, &p.ship, "test")
	p.stats.Abilities |= 1 << 3
	p.stats.Link = 38
	p.Energy = 90
	c := Command{Op: "activate", Item: 3, Target: e.ID, Origin: p.sector + 1, Slot: z.info.Orbit + 1}
	c.Slot++
	r.Command(p.ID, c)
	if p.Energy != 90 || p.contactFor(e.ID) != nil {
		t.Fatal("other grid")
	}
	c.Slot--
	r.Command(p.ID, c)
	tr := p.contactFor(e.ID)
	if tr == nil || tr.Left == 0 || p.Energy != 90 {
		t.Fatal("queued link")
	}
	steps(r.World, tr.Left+1)
	if e.Shield != 1999838 || p.Reuse[2] == 0 || p.Energy >= 90 {
		t.Fatal("link failed", e.Shield, p.Energy, p.notices)
	}
}
func TestFieldDrone(t *testing.T) {
	r := buildRelays(t, 2)
	p := r.p[0]
	n := matchArticle("tender", func(a article) bool { return a.Role == "aegis" && a.Volume == 5000 && a.Tier == 1 })
	airframe(t, r.World, p, n, 1)
	r.at(p, 0)
	systemsAway(t, r.World, p, 11, 0)
	steps(r.World, 5)
	z := p.grid
	e := z.objects[postID(r.post[0])]
	z.damagePost(nil, e, 2000, &p.ship, "test")
	airOrder(t, r.World, p, Command{Mode: "launch", Slot: 1}, true)
	cmd := Command{Mode: "work", Slot: 1, Target: e.ID}
	airOrder(t, r.World, p, cmd, false)
	targetDevice(t, r.World, p, e)
	airOrder(t, r.World, p, cmd, true)
	for k := 0; k < 260 && e.Shield == 1999500; k++ {
		steps(r.World, 1)
	}
	if e.Shield <= 1999500 || e.Shield > 2000000 {
		t.Fatal("drone failed", e.Shield, p.air[1], p.notices)
	}
	before := e.Shield
	p.clearSensors()
	steps(r.World, 80)
	if e.Shield != before {
		t.Fatal("no lock")
	}
}

func TestFieldFriendlyAnchor(t *testing.T) {
	r := buildRelays(t, 2)
	h := &r.hub
	p := r.p[0]
	x := &stead{Realm: r.p[1].sector, Corporation: r.g[0].ID, Item: 5348}
	if h.anchorSeconds(x, *r.tm) != 2700 {
		t.Fatal("alliance anchoring", p.sector)
	}
	x.Corporation = 0
	if h.anchorSeconds(x, *r.tm) != 16200 {
		t.Fatal("foreign anchoring")
	}
}
