package sim

import (
	"bytes"
	"encoding/json"
	"math"
	"testing"
)

func TestPlatingCompatibility(t *testing.T) {
	for i, h := range codex.Hulls {
		for _, maxHP := range []int{h.Armor, h.Armor + 160, max(2, h.Armor/2)} {
			frame := frameCapacity(i, maxHP)
			for _, value := range []int{1, frame, maxHP - 1, maxHP} {
				for _, wound := range []int{-7, 0, 1, frame / 2, frame, 10000000} {
					c := defence(0, 100, value, maxHP, frame, wound)
					if c.Left.sum() != value || c.Max.sum() != maxHP+100 || c.Left[2] < 1 || c.Left[2] > c.Max[2] || c.Left[1] < 0 || c.Left[1] > c.Max[1] {
						t.Fatal("clamp", i, value, wound, c)
					}
					if wound == 0 && (c.Left[2] != min(frame, value) || c.Left[1] != max(0, value-frame)) {
						t.Fatal("legacy", i, value, c)
					}
					if got := defence(0, 100, value, maxHP, frame, c.missing(frameBand)); got != c {
						t.Fatal("non-idempotent", c, got)
					}
				}
			}
		}
	}
}

func TestPlatingSpill(t *testing.T) {
	for _, x := range []struct {
		hp       healthBands
		volley   int
		expected healthBands
	}{
		{healthBands{10, 20, 30}, 20, healthBands{10, 0, 0}},
		{healthBands{10, 20, 30}, 30, healthBands{10, 8, 0}},
		{healthBands{10, 15, 30}, 50, healthBands{10, 15, 4}},
		{healthBands{0, 15, 30}, 30, healthBands{0, 15, 4}},
		{healthBands{0, 0, 30}, 10, healthBands{0, 0, 4}},
		{healthBands{10, 15, 30}, 999, healthBands{10, 15, 30}},
		{healthBands{0, 15, 0}, 0, healthBands{}},
	} {
		paid := absorbBands(x.hp, x.volley, [3]float64{.5, .75, .4})
		if paid != x.expected {
			t.Fatal(x, paid)
		}
	}
	// Compare against a raw-damage integral, including exact transitions.
	for _, s := range [][3]float64{{1, 1, 1}, {.88, .82, .64}, {1.12, .7, 1}, {.79, 1.07, 1}} {
		for _, b := range []healthBands{{100, 61, 39}, {0, 70, 30}, {14, 0, 5}, {40, 21, 3}} {
			for n := 1; n < 1000; n++ {
				var exact float64
				var used float64
				for i, left := range b {
					exact += min(float64(left), max(0, float64(n)-used)*s[i])
					used += float64(left) / s[i]
				}
				got := absorbBands(b, n, s)
				if got.sum() != max(1, int(math.Floor(exact+.500000001))) || got != b.take(got.sum()) {
					t.Fatal(b, n, exact, got)
				}
			}
		}
	}
}
func TestPlatingArmourAfterBreach(t *testing.T) {
	w, p := fittingDock(t)
	fitNow(t, w, p, stockFit())
	w.Command(p.ID, Command{Op: "undock"})
	p.Shield = 0
	start := p.condition()
	if start.Max[1] != 60 || start.Max[2] != 40 {
		t.Fatal(start)
	}
	if p.suffer(79) || p.Hull != 21 || p.Breach != 19 {
		t.Fatal(p.condition())
	}
	w.Command(p.ID, Command{Op: "repair"})
	if p.Hull != 21 || p.Energy != 60 || p.Rack.Switches.Patch != 35 || p.Rack.Switches.Repair != 5 || p.battle != nil {
		t.Fatal("premature repair", p.condition(), p.Rack.Switches)
	}
	w.Command(p.ID, Command{Op: "repair"})
	for i := 0; i < 4; i++ {
		p.grid.rackTick(p)
		if p.Hull != 21 || p.Energy != 60 || p.battle != nil {
			t.Fatal("cycle paid twice or repaired early", i)
		}
	}
	p.grid.rackTick(p)
	if p.battle == nil || len(p.battle.Rows) != 1 || p.battle.Rows[0].Applied != (healthBands{0, 35, 0}) || p.Rack.Switches.Patch != 0 {
		t.Fatal("repair not accounted", p.battle)
	}
	c := p.condition()
	if c.Left != (healthBands{0, 35, 21}) || p.Energy != 60 || p.Breach != 19 {
		t.Fatal("repair leakage", c, p.Breach, p.notices)
	}
	if IsPackedSelf(p.Self.packet(true)) {
		t.Fatal("fixed-layout record lost breach")
	}
	id, name := p.ID, p.ship.Name
	data := w.Leave(id)
	if !bytes.Contains(data, []byte("\"breach\":19")) {
		t.Fatal("missing breach")
	}
	if err := w.Join(id, name, -1, data); err != nil {
		t.Fatal(err)
	}
	p = w.registry[id]
	if p.condition() != c {
		t.Fatal("reconnection repaired hull", p.condition(), c)
	}
	if p.suffer(40) || p.condition().Left != (healthBands{0, 0, 16}) {
		t.Fatal("second hit", p.condition())
	}
	if p.mend(frameBand, 5) != 5 || p.mend(armorBand, 99) != 60 || p.condition().Left != (healthBands{0, 60, 21}) {
		t.Fatal("separate repairs", p.condition())
	}
	p.Rack.Switches.Repair = 0
	before := p.Energy
	w.Command(id, Command{Op: "repair"})
	if p.Energy != before || p.Breach != 19 || p.Shield != 0 {
		t.Fatal("armour cycle consumed charge on structure")
	}
	p.overhaul(85)
	if p.Hull != p.MaxHull || p.Breach != 0 {
		t.Fatal("sealant", p.condition())
	}
	p.suffer(90)
	p.grid.dock(p)
	if p.Hull != p.MaxHull || p.Breach != 0 || p.Shield != p.MaxShield {
		t.Fatal("dock", p.condition())
	}
}
func TestPlatingModules(t *testing.T) {
	_, p := fittingDock(t)
	v := stockFit()
	v.Slots[17] = 35
	d := p.fittedNumbers(v)
	a := d.stats.Equipment
	if a.FrameResistance != 36 || a.ShieldResistance != 12 || a.HullResistance != 12 {
		t.Fatal("damage control", a)
	}
	v.Slots[17] |= offline
	if p.fittedNumbers(v).stats.Equipment.FrameResistance != 0 {
		t.Fatal("offline damage control")
	}
	p.stats.Equipment = a
	p.Hull, p.Shield, p.Breach = 30, 0, 10
	if p.reducedHit(10) != 6 {
		t.Fatal("core resistance", p.reducedHit(10))
	}
}
func TestOrdnanceChannels(t *testing.T) {
	w, p := fittingDock(t)
	v := stockFit()
	v.Slots[1] = 23
	p.Credits = 100000
	fitNow(t, w, p, v)
	q, r := channelTargets(t, w, p)
	z := p.grid
	w.Command(p.ID, connectBid(p, 0, &q.ship))
	w.Command(p.ID, connectBid(p, 1, &r.ship))
	z.readDefence(p)
	if p.contactFor(r.ID).Layers != (condition{}) {
		t.Fatal("unearned telemetry")
	}
	for range p.contactFor(r.ID).Total + 1 {
		z.checkContacts(p, true)
	}
	z.readDefence(p)
	if p.contactFor(r.ID).Layers != r.condition() {
		t.Fatal("no target condition")
	}
	z.tracking(p)
	if p.battle == nil || len(p.battle.Rows) != 1 || q.battle == nil || r.battle != nil || len(z.transitEffects) != 1 {
		t.Fatal("early hit", p.battle, q.battle, r.battle)
	}
	fired := p.battle.Rows[0]
	if fired.Fire == nil || fired.Fire.Group != 1 || fired.Fire.Emitter != flowDrive || fired.Peer != q.ID || fired.Applied != (healthBands{18, 0, 0}) || q.battle.Rows[0].Fire != nil {
		t.Fatal("wrong owner", fired)
	}
	shot := z.transitEffects[0]
	p.Rack.Lens[p.Active] = 1
	w.frame = shot.End
	z.advanceEffects(w.frame)
	if len(p.battle.Rows) != 2 || r.battle == nil {
		t.Fatal("delayed volley")
	}
	next := p.battle.Rows[1]
	if next.Peer != r.ID || next.Fire == nil || next.Fire.Emitter != tideDrive || next.Fire.Group != 2 || next.Fire.Lens != 0 || next.Fire.Delay != int(shot.End-shot.Start)*TickMS || next.Applied.sum() != 100-r.Shield {
		t.Fatal("launch metadata", next)
	}
	z.readDefence(p)
	if p.contactFor(r.ID).Layers.Left[0] != r.Shield {
		t.Fatal("stale telemetry")
	}
}
func TestCombatReportPrivacy(t *testing.T) {
	w, p, q := exercise(t, flowDrive)
	z := p.grid
	other := onSurvey(t, w, "unrelated", 0, 0)
	q.Shield, q.Hull, q.regenDelay = 4, 44, 30
	p.compact = true
	p.smallOwner = true
	incoming := map[string][]battleEvent{}
	controls := 0
	inspect := func(id string, raw []byte) {
		if IsStreamFrame(raw) {
			if bytes.Contains(raw, []byte("\"efficiency\"")) || bytes.Contains(raw, []byte("\"breach\"")) {
				t.Fatal("private values leaked")
			}
			return
		}
		if !bytes.HasPrefix(raw, []byte("{")) {
			return
		}
		var kind struct{ Type string }
		if err := json.Unmarshal(raw, &kind); err != nil {
			t.Fatal(err)
		}
		if kind.Type == "battle" {
			var batch battleBatch
			if err := json.Unmarshal(raw, &batch); err != nil {
				t.Fatal(err)
			}
			incoming[id] = append(incoming[id], batch.Rows...)
		} else if kind.Type == "self" {
			controls++
		}
	}
	w.Tick(inspect)
	if len(incoming[p.ID]) != 1 || len(incoming[q.ID]) != 1 || len(incoming[other.ID]) > 0 || controls < 1 {
		t.Fatal("delivery", incoming)
	}
	out, in := incoming[p.ID][0], incoming[q.ID][0]
	if out.Direction != 1 || in.Direction != -1 || out.Applied != in.Applied || in.Fire != nil || out.Fire == nil || out.Applied != (healthBands{4, 4, 10}) || q.Breach != 10 || out.Number != in.Number {
		t.Fatal("incorrect result", in, out, q.condition())
	}
	if z.effects[len(z.effects)-1].Parts != out.Applied {
		t.Fatal("public hit differs")
	}
	z.publish(inspect, true)
	if len(incoming[q.ID]) != 1 || len(incoming[p.ID]) != 1 || p.battle != nil || q.battle != nil {
		t.Fatal("duplicated on broadcast")
	}
	for i := 0; i < 2*maxBattleEvents; i++ {
		z.impact(&p.ship, &q.ship, "immune", 0)
	}
	if p.battle.Skipped != maxBattleEvents || len(p.battle.Rows) != maxBattleEvents || len(z.effects) != 96 {
		t.Fatal("queue cap")
	}
}
func TestCombatReportCitadel(t *testing.T) {
	w, clock, _, x := shoreFixture(t)
	r := onSurvey(t, w, "attacker", 1, x.Way)
	z := r.grid
	a := z.posts[x.ID]
	if a == nil {
		t.Fatal("absent post")
	}
	active := w.hub.Yards[x.ID].clone()
	capacity := active.hullLayers()
	active.Wounds[0] = capacity[0] - 3
	w.hub.publishYard(active)
	a = z.syncPost(active, *clock)
	z.damagePost(r, &a.Entity, 1000000, &r.ship, "pulse")
	changed := w.hub.Yards[x.ID]
	if changed == nil || changed.Wounds[0] != capacity[0] || changed.Wounds[1] != 0 || changed.Reinforced == 0 {
		t.Fatal("phase transition", a.Action, changed.Wounds)
	}
	if r.battle == nil || r.battle.Rows[0].Applied != (healthBands{3, 0, 0}) || r.Combat.Last != 3 {
		t.Fatal("overreported station damage", r.battle, r.Combat.Last)
	}
	z.damagePost(r, &a.Entity, 5000, &r.ship, "pulse")
	if len(r.battle.Rows) != 2 || r.battle.Rows[1].Effect != "limit" || r.battle.Rows[1].Applied.sum() != 0 {
		t.Fatal("reinforcement accepted more damage", r.battle.Rows)
	}
}

// A serialised paid cycle must survive the connection handoff. Legacy
// cooldowns and a reset while docked must not grant a second repair.
func TestPlatingDeferredCycle(t *testing.T) {
	w, p := fittingDock(t)
	fitNow(t, w, p, stockFit())
	w.Command(p.ID, Command{Op: "undock"})
	p.Shield = 0
	p.suffer(39)
	w.Command(p.ID, Command{Op: "repair"})
	z := p.grid
	z.rackTick(p)
	z.rackTick(p)
	id, name := p.ID, p.ship.Name
	data := w.Leave(id)
	if err := w.Join(id, name, -1, data); err != nil {
		t.Fatal(err)
	}
	p = w.registry[id]
	z = p.grid
	if p.Hull != 61 || p.Rack.Switches.Repair != 3 || p.Rack.Switches.Patch != 35 {
		t.Fatal(p.condition(), p.Rack.Switches, p.notices)
	}
	for i := 0; i < 2; i++ {
		z.rackTick(p)
	}
	if p.Hull != 61 {
		t.Fatal("early repair after reconnect")
	}
	z.rackTick(p)
	if p.Hull != 96 || p.Energy != 60 {
		t.Fatal(p.condition(), p.Energy)
	}
	p.Rack.Switches.Repair = 1
	z.rackTick(p)
	if p.Hull != 96 {
		t.Fatal("legacy double payment")
	}
	w.Command(id, Command{Op: "repair"})
	if p.Rack.Switches.Patch != 35 {
		t.Fatal(p.notices)
	}
	z.dock(p)
	w.Command(id, Command{Op: "undock"})
	p.Shield = 0
	p.suffer(12)
	for i := 0; i < 8; i++ {
		z.rackTick(p)
	}
	if p.Hull != 88 || p.Rack.Switches.Patch != 0 {
		t.Fatal("cycle leaked to next departure", p.condition())
	}
}

func TestCombatReportDroneAndPilot(t *testing.T) {
	w := New()
	justiceClock(w)
	owner := slotPilot(t, w, "falcon", 0, 0)
	id := patrolOne()
	airframe(t, w, owner, id, 1)
	teachDeck(t, w, owner, 25, 1)
	z := owner.grid
	z.command(owner, Command{Op: "undock"})
	airOrder(t, w, owner, Command{Mode: "launch", Slot: 1}, true)
	other := onSurvey(t, w, "target", 0, 0)
	other.Shield = 3
	other.Hull = other.condition().Max[frameBand] + 2
	a := owner.air[1]
	v := product(id)
	z.wingImpulse(owner, owner.unit(1), a, v, &other.ship, 89, 1)
	if owner.battle == nil || other.battle == nil || len(owner.battle.Rows) != 1 || len(other.battle.Rows) != 1 {
		t.Fatal(owner.battle, other.battle)
	}
	sent, got := owner.battle.Rows[0], other.battle.Rows[0]
	if sent.Device != a.Name || sent.Applied != got.Applied || sent.Applied[0] != 3 || sent.Applied[1] != 2 || sent.Applied[2] == 0 ||
		sent.Direction != 1 || got.Direction != -1 || got.Peer != a.ID || got.Fire != nil || sent.Fire != nil || got.Applied[2] != other.Breach {
		t.Fatal("wrong drone recipient", sent, got, other.condition())
	}
	z.strikeKite(other, &other.ship, &a.Entity, a.Shield+4, "pulse")
	if len(owner.battle.Rows) != 2 || len(other.battle.Rows) != 2 {
		t.Fatal(owner.battle, other.battle)
	}
	hit := owner.battle.Rows[1]
	if hit.Device != a.Name || hit.Direction != -1 || hit.Applied[1] != 4 || hit.Applied[2] != 0 || z.targetBands(&a.Entity).Left[1]+4 != v.n("armor") {
		t.Fatal("drone armour", hit, z.targetBands(&a.Entity), v.n("armor"))
	}
}
func TestCombatReportEscortAndNPC(t *testing.T) {
	r := berth(t)
	c := startConvoy(t, r, 1)
	r.do(Command{Op: "undock"})
	r.do(watchCmd(c, "join"))
	c.vessel.Shield = c.Capacity - 3
	r.z.boostConvoy(r.p, 400)
	if r.p.battle == nil || len(r.p.battle.Rows) != 1 || r.p.battle.Rows[0].Applied != (healthBands{3, 0, 0}) {
		t.Fatal("overhealed convoy", r.p.battle)
	}
	r.z.boostConvoy(r.p, 400)
	if len(r.p.battle.Rows) != 1 {
		t.Fatal("empty repair")
	}
	unit := Entity{Kind: "raider", ID: "test", Name: "target", HP: 100, MaxHP: 100, Shield: 5}
	r.z.impact(&r.p.ship, &unit, "pulse", 79)
	absorb(&unit.Shield, &unit.HP, 79)
	first := r.z.targetBands(&unit)
	if first.Left != (healthBands{0, 0, 26}) || first.Max != (healthBands{5, 60, 40}) {
		t.Fatal(first)
	}
	r.z.mendVessel(&r.p.ship, &unit, 100)
	if after := r.z.targetBands(&unit); after.Left != (healthBands{0, 60, 26}) {
		t.Fatal("core repair through armour kit", after)
	}
	last := r.p.battle.Rows[2]
	if last.Applied != (healthBands{0, 60, 0}) || last.Effect != "link" {
		t.Fatal(last)
	}
}
