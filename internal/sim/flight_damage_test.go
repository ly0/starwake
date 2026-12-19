package sim

import (
	"math"
	"testing"
)

func TestDeckFighterRates(t *testing.T) {
	_, p := deckWorld(t, 7)
	z := p.grid
	counts := map[int]int{}
	long, resistant, total := 0, 0, 0
	for _, key := range byBranch["fighter"] {
		a := product(key)
		r := ratesOf(key)
		if r.sensor < 5 || r.sensor > 12 || r.recharge < 500000 || r.warp != 1.5 {
			t.Fatal(key, r)
		}
		if (a.n("stride") > 0) != (r.drive == 90) || (a.n("ringMs") > 0 || a.n("burstMs") > 0 && a.n("holdMs") == 0) != (r.stock > 0) {
			t.Fatal("invalid ship/structure counters", key, r)
		}
		if r.drive == 90 {
			long++
		}
		if r.resist != ([4]int{}) {
			resistant++
		}
		u := airUnit{Serial: 1, Model: key, Count: a.n("count"), Spent: r.stock}
		u.Shield = u.shieldMax()
		m := z.wingVolley(p, &u, a, 1e4, 1)
		s := sortie{mark: &p.ship}
		s.X, s.Y, s.Z = p.ship.X+1, p.ship.Y, p.ship.Z
		s.powerOn(&u, a, 47, 50000)
		if u.Engine != 50000+int64(r.drive) || s.next != 47+uint64(r.drive*5) {
			t.Fatal(key, s.next, u.Engine)
		}
		u.refuel(50000)
		if d := int(u.Rest - 50000); d != max(r.stock*r.rearm, (a.n("refit")*u.Count+999)/1000) {
			t.Fatal("bad refit", key, d)
		}
		for count := u.Count; count > 0; count-- {
			u.Count = count
			m2 := z.wingVolley(p, &u, a, 1e4, 1)
			if math.Abs(float64(m2)-float64(m*count)/float64(a.n("count"))) > 1 {
				t.Fatal("non-additive formation", key, count, m, m2)
			}
		}
		counts[r.stock]++
		total++
	}
	if total != 94 || long != 16 || resistant != 40 || counts[0] != 42 || counts[2] != 1 || counts[3] != 7 || counts[5] != 8 || counts[9] != 16 || counts[18] != 16 || counts[24] != 4 {
		t.Fatal(total, long, counts, resistant)
	}
	t.Log(total, "rates", long, "micro jumps", resistant, "directional shield profiles", counts)
}

func TestDeckMemberDamage(t *testing.T) {
	_, p := deckWorld(t, 7)
	z := p.grid
	u := addFlight(p, 6713, 6, 1)
	z.launchCraft(p, u)
	d := p.air[1]
	n := product(u.Model).n("shield")
	defense := u.hitpoints()
	var stream sectorStream
	refresh := func() {
		var view []Entity
		z.showGroup(p, func(e Entity) { view = append(view, e) })
		if len(view) != 1 || view[0].ID != d.ID || view[0].MaxHP != u.Count*defense {
			t.Fatal("not a single live target", view)
		}
		stream.update(&Scene{Entities: view})
	}
	refresh()
	rev := stream.version
	strike := func(n int, parts healthBands) {
		z.breakWing(p, u, d, n, &p.ship, "pulse")
		hit := z.effects[len(z.effects)-1]
		if hit.Parts != parts || hit.Amount != parts.sum() {
			t.Fatal("wrong journal", hit.Parts, parts)
		}
	}
	strike(n+defense-1, healthBands{n, 0, defense - 1})
	refresh()
	if u.Count != 6 || u.Lost != defense-1 || u.Shield != n*5 || stream.version != rev {
		t.Fatal("depleted leading craft", *u)
	}
	strike(1, healthBands{0, 0, 1})
	refresh()
	if u.Count != 5 || u.Shield != n*5 || u.Lost != 0 || stream.version == rev {
		t.Fatal("no single casualty", *u)
	}
	strike(3*(n+defense)+13, healthBands{3*n + 13, 0, 3 * defense})
	refresh()
	if u.Count != 2 || u.Shield != n*2-13 || d.HP != defense*2 || d.MaxHP != d.HP {
		t.Fatal("penetration", *u)
	}
	z.breakWing(p, u, d, math.MaxInt32, &p.ship, "pulse")
	if p.air[1] != nil || p.unit(1) != nil || z.objects[d.ID] != nil {
		t.Fatal("destroyed squad persisted")
	}
}
func TestDeckIncidentAccounting(t *testing.T) {
	_, p := deckWorld(t, 7)
	z := p.grid
	u := addFlight(p, 6713, 6, 1)
	z.launchCraft(p, u)
	d := p.air[1]
	maximum := u.shieldMax()
	for range 400 {
		u.hitFlight(d, 1, .5, 2, 1)
	}
	if maximum-d.Shield != 100 || u.Wear != 0 {
		t.Fatal("lost fractional damage", maximum-d.Shield, u.Wear)
	}
	n := product(u.Model).n("shield")
	d.Shield = n*5 + 2
	d.HP = u.hitpoints()*5 + 1
	u.hitFlight(d, 9, 1, 2, 1)
	if d.Shield != n*5-2 || d.HP != u.hitpoints()*5 || u.Wear != 0 {
		t.Fatal("wrong mixed defence", d.HP, d.Shield, u.Wear)
	}
	d.Shield = n * 5
	d.HP = u.hitpoints() * 6
	u.Shield = d.Shield
	ticks := 0
	for ticks < 1200 && u.Shield == n*5 {
		u.Shield += d.rechargeWing(u)
		ticks++
	}
	if ticks <= 1 || ticks >= 1200 {
		t.Fatal("fractional recharge failed", ticks)
	}
	for i := 0; i < 100; i++ {
		u.Shield += d.rechargeWing(u)
	}
	want := float64(n) * math.Pow(1-math.Exp(-5*float64(ticks+100)/1000), 2)
	if math.Abs(float64(u.Shield-5*n)-want) > 1.00001 {
		t.Fatal("shield curve", u.Shield-5*n, want)
	}
	source := &Entity{Kind: "drone", Variant: 6713}
	if q := z.fighterExposure(wingRates{resist: [4]int{30, 15, 0, 0}}, source); math.Abs(q-.70) > 1e-8 {
		t.Fatal("resistance ignored", q)
	}
}

func TestDeckMagazine(t *testing.T) {
	w, p, clock := fleetOwner(t)
	equipSquad(t, w, p, 6713, *clock)
	p.grid.command(p, Command{Op: "undock"})
	site := w.hub.createSite(0, skirmish, 4, *clock)
	w.hub.setSite(site)
	w.shiftRealm(p, mouth{0, site.Way}, 8)
	steps(w, 17)
	z := p.grid
	airOrder(t, w, p, Command{Mode: "launch", Slot: 1}, true)
	target := &z.space.raid.units[0].Entity
	fixCraft(t, w, p, target)
	airOrder(t, w, p, Command{Mode: "work", Slot: 1, Target: target.ID}, true)
	d := p.air[1]
	d.X, d.Y, d.Z = target.X+1, target.Y, target.Z
	target.HP, target.MaxHP = 999999, 999999
	fire := Command{Mode: "relay", Slot: 1, Target: target.ID}
	for volley := 1; volley <= 9; volley++ {
		r := airOrder(t, w, p, fire, true).Crew[0]
		if r.Spent != volley || r.Stock != 9 || r.Rearm != 6 || r.Relay != *clock+40 {
			t.Fatal("wrong magazine", r)
		}
		airOrder(t, w, p, fire, false)
		if p.unit(1).Spent != volley {
			t.Fatal("failed order consumed a shot")
		}
		*clock += 40
		p.bayClock(*clock)
	}
	refused := airOrder(t, w, p, fire, false)
	if refused.Crew[0].Spent != 9 || refused.Problem != "副武器弹药用尽，请召回整备" {
		t.Fatal("empty magazine accepted", refused.Problem)
	}
	airOrder(t, w, p, Command{Mode: "recall"}, true)
	waitCraft(t, w, p)
	if p.unit(1).Rest-*clock != 54 {
		t.Fatal("nine spent volleys", p.unit(1).Rest-*clock)
	}
	id := p.ID
	w = deckReload(t, w)
	p = w.registry[id]
	*clock += 53
	p.bayClock(*clock)
	if p.unit(1).Spent != 9 || p.unit(1).Rest != *clock+1 {
		t.Fatal("shortened by reload", p.unit(1))
	}
	airOrder(t, w, p, Command{Mode: "launch", Slot: 1}, false)
	*clock++
	p.bayClock(*clock)
	got := airOrder(t, w, p, Command{Mode: "launch", Slot: 1}, true).Crew[0]
	if got.Spent != 0 || got.Shield != got.Maximum || got.Rest != 0 || got.Count != 2 {
		t.Fatal("refit restored destroyed craft or missed ammo", got)
	}
}
func TestDeckSignalOperations(t *testing.T) {
	w := New()
	justiceClock(w)
	p := signalPilot(t, w, "mounted", 7343, 7346, 7362)
	q := signalPilot(t, w, "covered")
	q.ship.X += 3
	q.Law.Suspect = w.now() + 100
	z := p.grid
	u := addFlight(q, 6713, 3, 1)
	z.launchCraft(q, u)
	d := q.air[1]
	e := &d.Entity
	acquireForTest(t, z, p, e)
	for n := 0; n < 3; n++ {
		w.Command(p.ID, waveBid(p, n, e))
	}
	gain := z.waveStrength(e)
	if gain != 7 {
		t.Fatal("sensor gain", gain)
	}
	var at uint64 = 1
	for waveRoll(p.ID, e.ID, 2, at) >= product(7362).Stats["jammer"]/gain && at < 500 {
		at++
	}
	signalTick(z, at)
	if !z.inhibitedFlight(d) || z.slowNPC(e, envelope{limit: 1, tau: .54}).limit >= 1 {
		t.Fatal("could not apply interdiction", p.notices, z.readSignals(p))
	}
	if !z.npcAccepts(e, p.ID) || z.npcAccepts(e, q.ID) || d.blockedBy(z, &q.ship) == "" {
		t.Fatal("jam did not isolate squadron", p.notices, z.readSignals(p))
	}
	if !z.scramWing(d) {
		t.Fatal("scrambler missing", p.notices)
	}
	if z.orderCraft(q, Command{Mode: "burst", Slot: 1}, w.now()) == "" {
		t.Fatal("surge under scrambler")
	}
}
