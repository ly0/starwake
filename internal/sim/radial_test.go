package sim

import (
	"math"
	"testing"
)

func pulseFit(t *testing.T, p *pilot, ids ...int) {
	t.Helper()
	var k meterRack
	copy(k[:], ids)
	v, ok := parseEquipment(p.Equipment.Ships[p.Active])
	if !ok {
		t.Fatal("frame")
	}
	if _, why := v.inspectSlots(p.Ranks, p.mind, p, k); why != "" {
		t.Fatal(why)
	}
	p.Equipment.Instruments[p.Active] = k
	p.Equipment.Order++
	p.setStats()
	p.restore()
	p.dirty()
}
func ringExercise(t *testing.T, ids ...int) (*World, *pilot, *pilot, *int64) {
	t.Helper()
	w, p, q, clock := probeExercise(t, 100, 0)
	pulseFit(t, p, ids...)
	p.ship.X, p.ship.Y, p.ship.Z = 78, 72, 79
	q.ship.X, q.ship.Y, q.ship.Z = 80, 72, 79
	return w, p, q, clock
}
func dischargeRing(p *pilot, slot int) Command {
	c := launchDevice(p, slot)
	c.Mode = "radial"
	return c
}
func TestRingBlueprints(t *testing.T) {
	_, p, _, _ := ringExercise(t, 8159)
	rows := byBranch["radialPulse"]
	if len(rows) != 125 {
		t.Fatal(len(rows))
	}
	var sizes [5]int
	var sources [6]int
	for _, id := range rows {
		a := product(id)
		sizes[a.n("pulseSize")]++
		sources[a.n("pulseOrigin")]++
		if !ringDevice(a) || !canLoop(a) || a.Flight.Family != 72 || a.n("rack") != 1 || a.n("radiusM") < 2000 || a.n("radiusM") > 12600 || a.Field != (a.n("pulseOrigin") > 0) || p.unmet(a.Need) != "" || p.ringCycleMS(a, true) >= p.ringCycleMS(a, false) || p.ringCycleMS(a, false)*4 != a.n("cycleMS")*3 {
			t.Fatal(id)
		}
		spectrum := ringSpectrum(a)
		if spectrum[0]+spectrum[1]+spectrum[2]+spectrum[3] <= 0 {
			t.Fatal(id)
		}
	}
	if sizes != [5]int{0, 23, 27, 28, 47} || sources != [6]int{24, 12, 12, 33, 21, 23} || ringSpectrum(product(8210)) != [4]float64{45, 45, 45, 45} {
		t.Fatal(sizes, sources)
	}
	if p.ringCycleMS(product(8159), true) != 6375 || p.systemLength(product(8159)) != 38 {
		t.Fatal("cycle")
	}
	for _, id := range []int{8117, 8121, sphereBay, 8159} {
		if (Command{Op: "systemCycle", Value: id}).UsesRoster() {
			t.Fatal("single hull", id)
		}
	}
	for _, id := range byBranch["commandHead"] {
		if !(Command{Op: "systemCycle", Value: id}).UsesRoster() {
			t.Fatal("missing fleet", id)
		}
	}
}
func TestRingRadiusAndSafety(t *testing.T) {
	for _, id := range []int{8159, 8210, 8257} {
		w, p, q, clock := ringExercise(t, id)
		z := p.grid
		a := product(id)
		c := dischargeRing(p, 0)
		for _, kind := range []string{"gate", "rail", "station"} {
			wall := &Entity{Kind: kind, ID: "wall", Name: "stop", RimM: 24500, X: p.ship.X, Y: p.ship.Y}
			z.objects[wall.ID] = wall
			for _, gap := range []float64{-1, 0, 1} {
				wall.Z = p.ship.Z + wall.rim() + p.ship.rim() + (float64(ringMinimum(a))+gap)/1000
				v, why := z.ringRead(p, a, 0)
				if (why != "") != (gap < 0) || v.Gap != int(gap) || v.Nearest != "stop" {
					t.Fatal(kind, gap, v, why)
				}
				if gap < 0 {
					w.Command(p.ID, c)
					if p.Energy != 100 || p.systems != nil || p.Law.Weapons != 0 {
						t.Fatal(kind, p.notices)
					}
				}
			}
			delete(z.objects, wall.ID)
		}
		if z.info.Security > 0 {
			t.Fatal("security")
		}
		for _, test := range []struct {
			level float64
			risk  string
		}{{.8, criminal}, {.3, suspect}, {0, ""}} {
			z.info.Security = test.level
			risk, ok := z.ringLiability(p, &q.ship, *clock)
			if risk != test.risk || !ok {
				t.Fatal(test, risk, ok)
			}
			for _, v := range []safetyLevel{safetyFull, safetyPartial, safetyOff} {
				p.Safety = v
				if why := z.checkRing(p, a, c); (why != "") != (test.level > 0 && v != safetyOff) {
					t.Fatal(test, why)
				}
			}
		}
		q.ship.X = p.ship.X
		q.ship.Z = p.ship.Z + q.ship.rim() + p.ship.rim() + float64(a.n("radiusM"))/1000
		v, why := z.ringRead(p, a, 0)
		if why != "" || v.Count != 1 || v.Shell != p.ship.RimM+a.n("radiusM") {
			t.Fatal(why, v)
		}
		q.ship.Z += .001
		if v, _ = z.ringRead(p, a, 0); v.Count != 0 {
			t.Fatal("outside", v)
		}
	}
}
func TestRingConsentAndCharge(t *testing.T) {
	w, p, q, clock := ringExercise(t, 8188)
	z := p.grid
	z.info.Security = .8
	p.Safety = safetyOff
	c := dischargeRing(p, 0)
	prior := q.Hull + q.Shield
	for _, edit := range []func(*Command){
		func(k *Command) { k.Target = q.ID }, func(k *Command) { k.Party = []string{p.ID} }, func(k *Command) { k.Mode = "" }, func(k *Command) { k.Note = "yes" },
		func(k *Command) { k.Ref++ }, func(k *Command) { k.Price = 1 }, func(k *Command) { k.Charge = 1 }, func(k *Command) { k.Pulse = 3 }, func(k *Command) { k.RunID = 1 },
		func(k *Command) { k.Origin++ }, func(k *Command) { k.Item++ }, func(k *Command) { k.Value++ },
	} {
		bad := c
		edit(&bad)
		w.Command(p.ID, bad)
		if p.Energy != 100 || p.Law.Weapons != 0 || q.Hull+q.Shield != prior || p.systems != nil {
			t.Fatal(bad)
		}
	}
	p.Energy = 0
	p.remainderGJ = p.systemGJ(1) * 67.25
	w.Command(p.ID, c)
	if p.systems != nil || p.Law.Weapons != 0 {
		t.Fatal("rounded down")
	}
	p.Energy = 100
	p.remainderGJ = 0
	p.Institute.Points[154] = 0
	w.Command(p.ID, c)
	if p.systems != nil || p.Law.Weapons != 0 {
		t.Fatal("missing skill")
	}
	p.Institute.Points[154] = courseThreshold(154, 5)
	p.Ranks[20] = 0
	c.Note = "hot"
	w.Command(p.ID, c)
	if p.systems != nil || p.Law.Weapons != 0 {
		t.Fatal("missing skill overheating")
	}
	c.Note = ""
	v, why := z.ringRead(p, product(8188), 0)
	if v.Hot || v.Cost != 67.5 || why != "" || v.Count != 1 || v.Risk != 1 {
		t.Fatal(v, why)
	}
	c.Pulse = 2
	run := fireDevice(t, w, p, c)
	if math.Abs(float64(p.Energy)+p.remainderGJ-100+p.systemGJ(1)*67.5) > 1e-7 || !run.Repeat || p.Law.Criminal != *clock+900 || p.Law.Weapons < *clock+60 || p.Law.Response <= *clock || q.Shield+q.Hull >= prior {
		t.Fatal(p.Energy, p.remainderGJ, p.Law, q.Shield, q.Hull, p.notices)
	}
	p.Safety = safetyFull
	for range run.Length {
		z.advanceSystems(1, *clock)
	}
	if p.systems != nil {
		t.Fatal("repeat ignored new safety")
	}
}
func TestRingRepeatClock(t *testing.T) {
	for _, hot := range []bool{false, true} {
		w, p, q, now := ringExercise(t, 8159)
		q.ship.X = 90
		z := p.grid
		c := dischargeRing(p, 0)
		c.Pulse = 2
		if hot {
			c.Note = "hot"
		}
		r := fireDevice(t, w, p, c)
		delay := p.ringCycleMS(product(c.Value), hot)
		if r.Heated != hot {
			t.Fatal(r)
		}
		initial := r.Key
		start := *now
		for tick := 1; tick <= systemSteps(delay*8); tick++ {
			*now = start + int64(tick*TickMS/1000)
			z.advanceSystems(uint64(tick), *now)
			if r.Key != initial+int64(tick*TickMS/delay) {
				t.Fatal(tick, r.Key, delay, p.notices)
			}
		}
		c.Pulse = 3
		c.RunID = r.Key
		w.Command(p.ID, c)
		if r.Repeat {
			t.Fatal("stop")
		}
		n := r.Left
		for range n {
			z.advanceSystems(1, *now)
		}
		if p.systems != nil || p.Law.Weapons < *now+60 {
			t.Fatal("timer", p.Law)
		}
	}
}
func TestRingCloakAndEvents(t *testing.T) {
	w, p, q, clock := ringExercise(t, 8159)
	z := p.grid
	q.Optics.Device = 123
	prior := q.Shield + q.Hull
	a := product(8159)
	v, why := z.ringRead(p, a, 0)
	if v.Count != 0 || v.Risk != 0 || why != "" || !q.veiled() {
		t.Fatal(v, why)
	}
	fireDevice(t, w, p, dischargeRing(p, 0))
	if q.Hull+q.Shield >= prior || !q.veiled() {
		t.Fatal("hidden damage", p.notices, q.notices)
	}
	found := false
	for _, fx := range z.effects {
		if fx.Victim == q.ID {
			t.Fatal("cloak leak", fx)
		}
		if b := fx.Burst; b != nil && b.Shape == ringRole && b.Sender == p.ID && b.Weapon == a.ID && b.Radius == v.Shell && b.From == millimetres(p.position()) {
			found = true
		}
	}
	if !found {
		t.Fatal("missing shell")
	}
	q.Optics.Device = 0
	q.Action = "slip"
	if _, ok := z.ringLiability(p, &q.ship, *clock); ok {
		t.Fatal("warp")
	}
}
func TestRingIntercept(t *testing.T) {
	w, p, q, _ := ringExercise(t, 8159)
	z := p.grid
	k := pendingEffect{sender: q, target: &p.ship, phase: tideDrive, resonance: resonance{Start: 1, End: 21, From: [3]float64{p.ship.X + 4, p.ship.Y, p.ship.Z}}}
	h := k
	h.rocket = &heavyRocket{point: p.position().add(axis3{3.001, 0, 0})}
	z.transitEffects = []pendingEffect{k, h}
	q.Combat.Queued = 2
	w.frame = 6
	if z.interceptProjectiles(p.position(), 3, 50) != 0 || z.transitEffects[0].intercepted != 50 || z.transitEffects[1].intercepted != 0 {
		t.Fatal(z.transitEffects)
	}
	if z.interceptProjectiles(p.position(), 3, 20) != 1 || len(z.transitEffects) != 1 || q.Combat.Queued != 1 {
		t.Fatal("remaining")
	}
	z.transitEffects[0].rocket.point = p.position()
	if z.interceptProjectiles(p.position(), 3, 70) != 1 || len(z.transitEffects) != 0 || q.Combat.Queued != 0 {
		t.Fatal("residual")
	}
}

func TestRingDamageLayers(t *testing.T) {
	w, p, q, _ := ringExercise(t, 8159)
	q.Optics.Device = 0
	em := q.spectrumHit(operationSpectrum{1}, 50)
	exp := q.spectrumHit(operationSpectrum{0, 0, 0, 1}, 50)
	prior := q.Shield + q.Hull
	if exp >= em {
		t.Fatal(em, exp, q.operationProtection())
	}
	q.winglets = &flightGroup{}
	e := &q.winglets.members[0].Entity
	*e = Entity{Kind: "drone", ID: "wing", Name: "wing", Principal: q.ID, X: q.ship.X, Y: q.ship.Y, Z: q.ship.Z, HP: 75}
	z := p.grid
	z.objects[e.ID] = e
	p.winglets = &flightGroup{}
	own := &p.winglets.members[0].Entity
	*own = *e
	own.ID = "self-unit"
	own.Principal = p.ID
	z.objects[own.ID] = own
	v, _ := z.ringRead(p, product(8159), 0)
	if v.Count != 3 || v.Drones != 1 {
		t.Fatal(v)
	}
	fireDevice(t, w, p, dischargeRing(p, 0))
	if prior-q.Shield-q.Hull != em || e.HP != 25 || own.HP != 25 || p.Shield != p.MaxShield {
		t.Fatal("hits", prior-q.Shield-q.Hull, em, e.HP, own.HP, p.Shield)
	}
}

func TestRingAgainstDeployedProbe(t *testing.T) {
	w := New()
	justiceClock(w)
	p, q := dictorPair(t, w, []string{"battery", "layer"}, 1090, 100, 0, true)
	pulseFit(t, p, 8214, 8214, 8214, 8214)
	q.Credits = 480000000
	readyDictor(t, w, q, 53, broadSphere)
	systemsAway(t, w, p, 78, 72)
	systemsAway(t, w, q, 80, 72)
	z := p.grid
	fireDevice(t, w, q, sphereLaunch(q))
	f := z.localProbeFields()[0]
	q.ship.X = 88
	for i := range 4 {
		r, _ := z.ringRead(p, product(8214), i)
		if r.Charges != 1 {
			t.Fatal("not in preview", r)
		}
		fireDevice(t, w, p, dischargeRing(p, i))
		if got := w.hub.Probes[f.ID].HP; got != 750-i*250 {
			t.Fatal(i, got)
		}
	}
	if len(z.probeActors) != 0 || len(w.hub.Probes) != 0 || z.insideNet(q, w.now()) {
		t.Fatal("field remained")
	}
}
func TestRingThermal(t *testing.T) {
	w, p, q, _ := ringExercise(t, 8159, 8159, 8159, 8159)
	q.ship.X = 89
	c := dischargeRing(p, 0)
	c.Note = "hot"
	r := fireDevice(t, w, p, c)
	steps(w, 10)
	expect := 1 - math.Exp(-2*.5*.01)
	if math.Abs(p.highTemperature()-expect) > .00001 {
		t.Fatal("thermal integration", p.highTemperature(), expect, r)
	}
	if math.Abs(p.heatRisk(0)-expect*4/22) > .00001 || math.Abs(p.heatRisk(2)/p.heatRisk(0)-.82*.82) > .00001 || p.heatRisk(-3) != p.heatRisk(3) {
		t.Fatal("spread", p.heatRisk(0), p.heatRisk(2))
	}
	steps(w, r.Left)
	at := p.highTemperature()
	steps(w, 50)
	if math.Abs(p.highTemperature()-at*math.Exp(-.1)) > .00005 {
		t.Fatal("cooling", p.highTemperature(), at)
	}
	p.stepThermal(0, 1000)
	if p.highTemperature() != 0 {
		t.Fatal("floor")
	}
	p.Rack.Switches.Thermal = thermalUnit
	p.Rack.Switches.Heat[0] = 100
	for i := 1; i <= 2; i++ {
		p.Equipment.Wear[p.Active][i] = 99
	}
	for key := uint64(1); key < 100; key++ {
		p.thermalStrike(product(8159), 0, key)
	}
	if p.Equipment.Wear[p.Active][1] != 100 || p.Equipment.Instruments[p.Active][1] != -8159 || p.systemAt(1) != nil || !p.equipmentCondition() {
		t.Fatal("failed burn", p.Equipment.Wear[p.Active], p.Equipment.Instruments[p.Active])
	}
	p.grid.dock(p)
	cost := p.serviceFee(p.Active)
	cash := p.Credits
	p.grid.switchEquipment(p, Command{Mode: "service", Ref: p.Equipment.Order, Target: p.Equipment.Ships[p.Active], Price: cost, Item: p.grid.info.Orbit, Origin: p.sector + 1}, w.now())
	if p.serviceFee(p.Active) != 0 || cost <= 0 || p.Credits != cash-cost || p.Equipment.Instruments[p.Active][1] != -8159 {
		t.Fatal("repair", p.notices)
	}
}
func TestRingOfflineCycle(t *testing.T) {
	w, p, q, clock := ringExercise(t, 8159, 8159, 8159, 8159)
	q.ship.X = 90
	c := dischargeRing(p, 0)
	c.Note = "hot"
	c.Pulse = 2
	r := fireDevice(t, w, p, c)
	steps(w, 5)
	id, name := p.ID, p.ship.Name
	serial, ban := r.Key, p.Law.Weapons
	row := p.controlView(true)
	saved := w.Leave(id)
	if !row.Runs[0].Cold || !row.Runs[0].Heated || row.Runs[0].Repeat {
		t.Fatal("unsafe save", row)
	}
	*clock += 2
	if err := w.Join(id, name, 1090, saved); err != nil {
		t.Fatal("reconnect", err)
	}
	p = w.registry[id]
	if p.systems == nil || p.systems.slots[0].Left != row.Runs[0].Left-10 || !p.systems.slots[0].Cold || p.highTemperature() < .014 || p.Law.Weapons != ban {
		t.Fatal("elapsed", p.systems, p.Law, p.highTemperature())
	}
	a := w.Leave(id)
	*clock += 5
	if err := w.Join(id, name, 1090, a); err != nil {
		t.Fatal("reconnect", err)
	}
	p = w.registry[id]
	if p.systems != nil || p.systemSerial != serial || p.highTemperature() < .029 || p.Law.Weapons != ban {
		t.Fatal("settled", p.systems, p.systemSerial, p.Law, p.highTemperature())
	}
}
