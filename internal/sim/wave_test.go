package sim

import (
	"bytes"
	"encoding/json"
	"math"
	"testing"
)

// Fit through the ordinary inventory, quote, skill and billing paths. Only
// the training time and initial capital are supplied by the test fixture.
func signalPilot(t *testing.T, w *World, name string, kit ...int) *pilot {
	t.Helper()
	p := slotPilot(t, w, name, 0, 0)
	p.Institute = p.academyCopy(w.now())
	for i, c := range harbors.Courses {
		if c.Bridge != 0 {
			p.Ranks[c.Bridge-1] = 5
			continue
		}
		p.Institute.Injected[i] = true
		p.Institute.Points[i] = courseThreshold(i, 5)
	}
	p.setStats()
	v := stockFit()
	v.Slots[8] = 0
	for i, k := range kit {
		if k < articleStart {
			v.Slots[8+i] = uint8(k)
		}
	}
	fitNow(t, w, p, v)
	for i, k := range kit {
		if k >= articleStart {
			doDeck(t, w, p, k, workRequest{Page: "survey", Action: "rackMount", Mode: "buy", Slot: i + 8})
		}
	}
	w.Command(p.ID, Command{Op: "undock"})
	if p.Docked || !p.validEquipment() {
		t.Fatal(name, "invalid test fit", p.notices)
	}
	p.uncover()
	p.ship.X, p.ship.Y, p.ship.Z = 20, 20, 20
	p.Energy = 100
	return p
}

func waveBid(p *pilot, i int, e *Entity) Command {
	c := Command{Op: "array", Pulse: 1, Origin: p.sector + 1, Item: p.grid.info.Orbit, Ref: p.Equipment.Order, Slot: 8 + i, Value: p.Equipment.Instruments[p.Active][8+i]}
	if e != nil {
		c.Target = e.ID
	}
	return c
}

func signalTick(z *sector, n uint64) {
	z.launchFrame = n
	z.advanceSignals(n, z.world.now())
}

func TestSignalStockAndColdSockets(t *testing.T) {
	w := New()
	justiceClock(w)
	p := slotPilot(t, w, "signal-buyer", 0, 0)
	buy := workRequest{Page: "survey", Action: "rackMount", Mode: "buy", Slot: 9}
	denyDeck(t, w, p, 7369, buy)
	p.Institute = p.academyCopy(w.now())
	for i, c := range harbors.Courses {
		if c.Bridge != 0 {
			p.Ranks[c.Bridge-1] = 5
			continue
		}
		p.Institute.Injected[i] = true
		p.Institute.Points[i] = courseThreshold(i, 5)
	}
	p.setStats()
	for id := 7340; id <= 7369; id++ {
		a := product(id)
		if a == nil || mounted(id) != a || a.n("rack") != 2 || a.Group != "electronic" || a.n("cycle") <= 0 || a.n("draw") <= 0 || len(a.Need) == 0 || a.Field {
			t.Fatal("bad equipment data", id)
		}
		_, view := deckPreview(t, w, p, id, buy)
		if view.Quote == nil || view.Quote.Charge != a.Price {
			t.Fatal("cannot fit from a vendor", a.Name, view.Quote)
		}
	}
	other := buy
	other.Slot = 8
	denyDeck(t, w, p, 7341, other)
	other.Slot = 2
	denyDeck(t, w, p, 7341, other)
	doDeck(t, w, p, 7368, buy)
	other.Slot = 10
	denyDeck(t, w, p, 7367, other)
	doDeck(t, w, p, 7368, workRequest{Action: "rackOff", Slot: 9})
	if p.waveAt(9) != nil || !p.validEquipment() {
		t.Fatal("offline device still online")
	}
	w = deckReload(t, w)
	p = w.registry["signal-buyer"]
	if p.Equipment.Instruments[p.Active][9] != -7368 {
		t.Fatal("offline fitting lost")
	}
}

func TestSignalCyclesAuthorityAndSafety(t *testing.T) {
	w := New()
	clock := justiceClock(w)
	p := signalPilot(t, w, "blue", 7340, 7346, 7352)
	q := signalPilot(t, w, "gold", 7364)
	q.ship.X += 4
	z := p.grid
	c := waveBid(p, 0, &q.ship)
	for _, cmd := range []Command{c, func() Command { d := c; d.Mode = criminal; return d }()} {
		w.Command(p.ID, cmd)
		if p.emitters != nil || p.contactFor(q.ID) != nil || p.Law.Weapons > 0 {
			t.Fatal("unsafe order queued", cmd, p.notices)
		}
	}
	q.Law.Suspect = w.now() + 100
	for _, change := range []func(*Command){
		func(c *Command) { c.Ref++ }, func(c *Command) { c.Origin++ }, func(c *Command) { c.Item++ },
		func(c *Command) { c.Slot = 7 }, func(c *Command) { c.Slot = math.MaxInt }, func(c *Command) { c.Slot = math.MinInt },
		func(c *Command) { c.Value++ }, func(c *Command) { c.Pulse = 0 }, func(c *Command) { c.Pulse = 3 }, func(c *Command) { c.Target = p.ID },
	} {
		bad := c
		change(&bad)
		w.Command(p.ID, bad)
		if p.emitters != nil || p.contactFor(q.ID) != nil {
			t.Fatal("accepted invalid order", bad)
		}
	}
	w.Command(p.ID, c)
	signalTick(z, 1)
	if p.emitters == nil || z.readSignals(p).Out[0].State != "acquire" || p.Energy != 100 || p.Law.Weapons > 0 || q.foldHeld() {
		t.Fatal("warm-up skipped", p.notices)
	}
	acquireForTest(t, z, p, &q.ship)
	q.Law = justice{}
	signalTick(z, 2)
	if p.emitters != nil || q.foldHeld() || p.Energy != 100 || p.Law.Weapons != 0 {
		t.Fatal("expired permission charged")
	}
	q.Law.Suspect = w.now() + 100
	w.Command(p.ID, c)
	signalTick(z, 3)
	if !q.foldHeld() || q.scrambled() || p.Energy != 93 || p.Law.Weapons != w.now()+60 || q.Law.Weapons != 0 {
		t.Fatal("missing independent hold", z.readSignals(q), p.Energy, p.Law, p.notices)
	}
	if !z.held(q, "slip", w.now()) || !z.held(q, "arrivalOrbit", w.now()) || z.held(q, "dock", w.now()) || z.held(q, "jump", w.now()) || !z.held(p, "dock", w.now()) {
		t.Fatal("navigation or weapons hold")
	}
	in := z.readSignals(q)
	packet, _ := json.Marshal(in)
	if len(in.In) != 1 || in.In[0].ID != p.ID || !in.Held || bytes.Contains(packet, []byte("7340")) || bytes.Contains(packet, []byte("slot")) {
		t.Fatal("private loadout exposed", string(packet))
	}
	c.Pulse = 3
	c.RunID = p.emitters[0].serial + 1
	w.Command(p.ID, c)
	if !p.emitters[0].repeat {
		t.Fatal("stale stop order")
	}
	c.RunID--
	w.Command(p.ID, c)
	*clock += 4
	signalTick(z, 27)
	if !q.foldHeld() || p.Energy != 93 || z.readSignals(p).Out[0].Left != 1 || p.Law.Weapons != w.now()+60 {
		t.Fatal("stopped early or charged twice")
	}
	signalTick(z, 28)
	if p.emitters != nil || q.foldHeld() || z.readSignals(q) != nil || p.Energy != 93 {
		t.Fatal("extra cycle")
	}
}

func TestSignalPropulsionAndInertia(t *testing.T) {
	for _, id := range []int{19, 32, 7368} {
		w := New()
		justiceClock(w)
		p := signalPilot(t, w, "purple", 7343, 7346, 7347)
		q := signalPilot(t, w, "orange", id)
		q.ship.X += 4
		q.Law.Suspect = w.now() + 100
		z := p.grid
		acquireForTest(t, z, p, &q.ship)
		cold, mass, size := q.drive(), q.launchMass(), z.signature(&q.ship)
		if id == 7368 {
			w.Command(q.ID, waveBid(q, 0, nil))
		} else {
			q.startBooster(id)
		}
		signalTick(z, 1)
		if q.drive().limit <= cold.limit || q.launchMass() <= mass || (id != 32) != (z.signature(&q.ship) > size) {
			t.Fatal("hot", id, cold, q.drive(), size, z.signature(&q.ship), q.notices)
		}
		v := axis3{x: q.drive().limit}
		q.velocity = v
		for i := 0; i < 3; i++ {
			w.Command(p.ID, waveBid(p, i, &q.ship))
		}
		signalTick(z, 2)
		if !q.scrambled() || !q.foldHeld() || q.velocity != v || (q.poweredTicks() > 0) != (id == 32) || z.signature(&q.ship) != size {
			t.Fatal("scram", id, q.velocity, v, z.readSignals(q), q.notices)
		}
		if q.field.web <= .2 || q.field.web >= .4 || math.Abs(q.field.web-stacking([]float64{.5, .6}, -1)) > 1e-9 {
			t.Fatal("stacking", q.field.web)
		}
		d := q.drive()
		_, next := d.advance(v, axis3{x: d.limit}, flightStep)
		if next.x >= v.x || next.x <= d.limit {
			t.Fatal("instant stop", v, d, next)
		}
		if id == 19 {
			q.startBooster(19)
			if q.BoostTicks > 0 {
				t.Fatal("MWD restarted while scrambled")
			}
		}
		q.ship.X = p.ship.X + 8
		signalTick(z, 3)
		if q.foldHeld() || q.scrambled() || q.field == nil || q.field.web == 1 {
			t.Fatal("lost independent ranges")
		}
		q.ship.X = p.ship.X + 11
		signalTick(z, 4)
		if q.field != nil || !p.emitters[0].cold {
			t.Fatal("out of range")
		}
	}
}

func TestSignalFireControlAndCountermeasures(t *testing.T) {
	w := New()
	justiceClock(w)
	p := signalPilot(t, w, "pilot-1", 7352, 7355, 7358)
	q := signalPilot(t, w, "pilot-2", 7364, 7349, 7346)
	q.ship.X += 3
	q.Law.Suspect = w.now() + 300
	z := p.grid
	acquireForTest(t, z, p, &q.ship)
	acquireForTest(t, z, q, &p.ship)
	q.velocity = axis3{y: 1.3}
	base := q.drive()
	size := z.signature(&p.ship)
	range0, scan0, shield0 := q.radioReach(), q.scanResolution(), q.sensorStrength()
	tower := q.slotReach(prismDrive)
	rockets := q.slotReach(tideDrive)
	drones := q.slotReach(kiteDrive)
	flow := z.coupling(q, &p.ship, flowDrive)
	for i := 0; i < 3; i++ {
		w.Command(p.ID, waveBid(p, i, &q.ship))
	}
	signalTick(z, 1)
	if q.scanResolution() >= scan0 || math.Abs(q.radioReach()/range0-.74) > 1e-6 || q.drive() != base || q.slotReach(kiteDrive) != drones || math.Abs(q.slotReach(prismDrive)/tower-.78) > 1e-6 || math.Abs(q.slotReach(tideDrive)/rockets-.82) > 1e-6 || z.coupling(q, &p.ship, flowDrive) >= flow {
		t.Fatal("leaked modifiers", z.readSignals(q))
	}
	p.Law.Suspect = w.now() + 300
	w.Command(q.ID, waveBid(q, 0, nil))
	w.Command(q.ID, waveBid(q, 1, &p.ship))
	signalTick(z, 2)
	if math.Abs(q.radioReach()/range0-.74*1.24) > 1e-6 || q.sensorStrength() < 1.49*shield0 || z.signature(&p.ship) <= size {
		t.Fatal("missing countermeasures", z.readSignals(q), z.signature(&p.ship), q.notices)
	}
	p.ship.X += 80
	signalTick(z, 3)
	if q.radioReach() <= range0 || q.scanResolution() <= scan0 || q.slotReach(prismDrive) != tower || z.signature(&p.ship) != size {
		t.Fatal("lingering damp or lost booster", z.readSignals(q))
	}
	for _, km := range []float64{24, 58, 92, 92.0001} {
		expected := map[float64]float64{24: 1, 58: .5, 92: .0625, 92.0001: 0}
		if math.Abs(waveFalloff(product(7349), km)-expected[km]) > 1e-7 {
			t.Error("falloff", km)
		}
	}
}

func TestSignalJammerAndSafety(t *testing.T) {
	for _, hit := range []bool{false, true} {
		w := New()
		justiceClock(w)
		p := signalPilot(t, w, "castor", 7362)
		q := signalPilot(t, w, "pollux", 7364)
		r := signalPilot(t, w, "capella", 7341)
		q.ship.X += 5
		r.ship.Y += 4
		z := p.grid
		setSafetyForTest(t, p, safetyOff)
		acquireForTest(t, z, q, &r.ship)
		acquireForTest(t, z, q, &p.ship)
		acquireForTest(t, z, p, &q.ship)
		c := waveBid(p, 0, &q.ship)
		c.Mode = criminal
		w.Command(p.ID, c)
		start := uint64(0)
		chance := product(7362).Stats["jammer"] / q.sensorStrength()
		for n := uint64(1); n < 300; n++ {
			if (waveRoll(p.ID, q.ID, 0, n) < chance) == hit {
				start = n
				break
			}
		}
		if start == 0 {
			t.Fatal("bad RNG")
		}
		signalTick(z, start)
		z.checkContacts(q, true)
		if p.emitters == nil || p.emitters[0].hit != hit || p.Energy != 85 || p.Law.Criminal != w.now()+900 || p.Law.Intercept == 0 || p.Law.Weapons != w.now()+60 || q.Law.Weapons != 0 || !z.hasFix(q, &p.ship) || z.hasFix(q, &r.ship) == hit {
			t.Fatal("ECM resolution", hit, p.notices, p.Law, z.readSignals(q))
		}
		if hit && z.acquire(q, &r.ship, false) {
			t.Fatal("third party available while jammed")
		}
		if !hit && (q.field != nil || z.readSignals(p).Out[0].State != "miss") {
			t.Fatal("miss reported as hit")
		}
		signalTick(z, start+1)
		if p.emitters[0].hit != hit || p.Energy != 85 {
			t.Fatal("re-rolled")
		}
		p.release(p.contactFor(q.ID))
		w.Command(p.ID, c)
		signalTick(z, start+2)
		if p.emitters == nil || !p.emitters[0].cold || p.Energy != 85 || q.field != nil || !z.acquire(q, &r.ship, false) {
			t.Fatal("unlock bypassed paid cycle")
		}
		signalTick(z, start+100)
		if p.emitters != nil || p.Law.Standing != -25 {
			t.Fatal("late discharge")
		}
	}
}

func TestSignalNetworkMovementAndCleanup(t *testing.T) {
	w := New()
	justiceClock(w)
	p := signalPilot(t, w, "garnet", 7342, 7346, 7364)
	q := signalPilot(t, w, "violet", 7342)
	z := p.grid
	q.ship.X += 5
	q.Law.Suspect = w.now() + 300
	c := waveBid(p, 0, &q.ship)
	w.Command(p.ID, c)
	if p.emitters == nil {
		t.Fatal(p.notices)
	}
	cycle := p.contactFor(q.ID).Total
	for i := 0; i <= cycle; i++ {
		w.Tick(nil)
		if q.foldHeld() || p.Law.Weapons != 0 {
			t.Fatal("hold before a completed lock", i)
		}
	}
	w.Tick(nil)
	if !q.foldHeld() || p.Law.Weapons == 0 {
		t.Fatal("hold not applied", p.notices, q.notices)
	}
	hub := gateGrid(q.sector, 1)
	for _, cmd := range []Command{{Op: "jump", Value: 1}, {Op: "transferOrbit", Value: hub, Origin: 1}, {Op: "pilotage", Mode: "launch", Value: hub, Origin: 1}} {
		w.Command(q.ID, cmd)
		if q.Action != "idle" {
			t.Fatal("escaped through navigation", cmd, q.Action)
		}
	}
	if err := (ConvoyLeg{System: 0, From: 0, To: hub}).check(q); err == nil {
		t.Fatal("convoy bypassed hold")
	}
	// Check that the target, not just an isolated drive formula, coasts.
	q.velocity = axis3{x: .85}
	q.Speed = 850
	w.Command(p.ID, waveBid(p, 1, &q.ship))
	w.Tick(nil)
	if q.velocity.x <= 0 || q.velocity.x >= .85 || q.field == nil || q.field.web >= 1 {
		t.Fatal("velocity discontinuity", q.velocity, z.readSignals(q))
	}
	p.Energy = 0
	signalTick(z, p.emitters[0].until)
	if q.foldHeld() {
		t.Fatal("held after capacitor failed")
	}
	w.Leave(p.ID)
	w.Tick(nil)
	if q.field != nil || z.spectra != nil || z.radiating {
		t.Fatal("disconnected actor still live")
	}
}

func TestSignalNPCFlightAndLock(t *testing.T) {
	w := New()
	justiceClock(w)
	p := signalPilot(t, w, "ember", 7346, 7352, 7355)
	z := p.grid
	drillAtBerth(t, z)
	a := &z.crew[0]
	e := &a.Entity
	e.X, e.Y, e.Z = p.ship.X+5, p.ship.Y, p.ship.Z
	acquireForTest(t, z, p, e)
	for i := 0; i < 3; i++ {
		w.Command(p.ID, waveBid(p, i, e))
	}
	signalTick(z, 1)
	m := npcDrive(0, 1450)
	if z.slowNPC(e, m).limit != m.limit*.5 || z.npcReach(e, 6) >= 5 || z.npcHit(e, 10) >= 10 {
		t.Fatal("missing NPC effects", p.notices, z.readSignals(p))
	}
	before := p.Shield
	z.hunt(a, 0, 0)
	if a.Target != p.ID || a.cooldown != 0 || p.Shield != before {
		t.Fatal("shot outside effective range", a.Target, a.cooldown, p.Shield)
	}
	e.X = p.ship.X + 3
	z.hunt(a, 0, 0)
	if a.cooldown == 0 || p.Shield >= before {
		t.Fatal("did not return fire in range")
	}
	x := *e
	z.objects[e.ID] = &x
	signalTick(z, 2)
	if z.spectra != nil {
		t.Fatal("new pointer inherited field")
	}
}

func TestSignalResetRestoresWeaponEnvelope(t *testing.T) {
	w := New()
	justiceClock(w)
	p := signalPilot(t, w, "band-limits", 7347)
	old := p.AttackRange
	if old <= 0 {
		t.Fatal("test needs a weapon")
	}
	p.applyField(&signalField{turrets: .52, launchers: .57, web: 1, lock: 1, defence: 1})
	if p.AttackRange >= old {
		t.Fatalf("missing application %v >= %v", p.AttackRange, old)
	}
	p.endCombat()
	if p.AttackRange != old || p.field != nil || p.Waves != nil {
		t.Fatal("previous grid retained weapon disruption", p.AttackRange, old)
	}
}

func TestSignalIndependentCoreAndScrambler(t *testing.T) {
	w := New()
	justiceClock(w)
	p := slotPilot(t, w, "freight-core", 1, 0)
	found := false
	for n, h := range codex.Hulls {
		if h.Line == "DT" {
			p.Active = n
			p.setStats()
			found = true
			break
		}
	}
	if !found || p.coreStrength() != 2 {
		t.Fatal("deep transport core")
	}
	p.field = &signalField{points: 2, scram: true}
	if p.foldHeld() || !p.scrambled() {
		t.Fatal("an equal strength scrambler disabled a reinforced core")
	}
	p.field.points++
	if !p.foldHeld() || !p.scrambled() {
		t.Fatal("stacked point did not exceed the core")
	}
	p.field = &signalField{points: 3}
	if !p.foldHeld() || p.scrambled() {
		t.Fatal("disruption must not disable propulsion")
	}
}

func TestSignalCrowdedReport(t *testing.T) {
	w := New()
	justiceClock(w)
	p := slotPilot(t, w, "broadcast", 1, 0)
	var group signalField
	ids := []int{7340, 7343, 7346, 7349, 7352, 7355, 7358, 7361}
	for n := 0; n < 96; n++ {
		k := ids[0]
		if n >= 96-len(ids) {
			k = ids[n-(96-len(ids))]
		}
		a := product(k)
		wave := &waveRun{device: a, ref: &p.ship, until: 27, power: 25}
		group.receive(p, wave, 4, false)
	}
	group.combine()
	seen := map[string]bool{}
	for _, src := range group.in {
		seen[src.Effect] = true
	}
	if len(group.in) != 24 || group.count != 96 || len(seen) != len(ids) || group.points != 91 || len(group.jams) != 1 {
		t.Fatal("incomplete dropped sources", len(group.in), group.count, len(seen), group.points, group.jams)
	}
}
