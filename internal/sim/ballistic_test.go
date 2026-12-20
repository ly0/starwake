package sim

import (
	"encoding/json"
	"math"
	"slices"
	"sync"
	"testing"
	"time"
)

func dropRig(t *testing.T, launcher, ammo, victim int) (*World, *pilot, *pilot, *int64) {
	t.Helper()
	w := New()
	now := justiceClock(w)
	*now = time.Now().Unix()
	w.millis = func() int64 { return *now * 1000 }
	p, q := dictorPair(t, w, []string{"bomber", "screen"}, 1090, 36, 0, true)
	readyDictor(t, w, q, victim, 0)
	armGun(t, w, p, 0, launcher, ammo, 2)
	if victim >= 40 && victim < 56 {
		armGun(t, w, q, 0, defenseTube, catcher, 12)
	}
	systemsAway(t, w, p, 65, 87)
	systemsAway(t, w, q, 95, 87)
	p.ship.Z, q.ship.Z = 84, 84
	p.velocity = axis3{.01, 0, 0}
	return w, p, q, now
}

func TestFlightRackLimits(t *testing.T) {
	_, p, q, _ := dropRig(t, bomberRackII, arcBomb, 48)
	for _, id := range []int{bomberRack, bomberRackII, defenseTube} {
		a := product(id)
		if canLoop(a) || !dropBay(a) || a.Art != id || a.early("reloadTime") != 50 {
			t.Fatal(id)
		}
		for h := range hullCount {
			v := fittedShip{Hull: h}
			use, why := v.inspectSlots(p.Ranks, p.mind, p, meterRack{0: id})
			ok := h >= 36 && h <= 39
			if id == defenseTube {
				ok = h >= 40 && h <= 55
			}
			if ok != (why == "") || ok && (use.Launchers != 0 || use.Turrets != 0 || use.UsedCPU <= 0 || use.UsedPG <= 0) {
				t.Fatalf("fit %d hull %d: %s, %+v", id, h, why, use)
			}
			if ok {
				if _, bad := v.inspectSlots(p.Ranks, p.mind, p, meterRack{0: id, 1: id}); bad == "" {
					t.Fatal("stacked", id, h)
				}
			}
		}
		for i := arcBomb; i <= catcher; i++ {
			b := product(i)
			capacity := 0
			if id == defenseTube && i == catcher {
				capacity = 10
			}
			if id != defenseTube && i != catcher {
				capacity = 2 * (id - bomberRack + 1)
			}
			if !flightRound(i) || b.Art != i || chargeMatches(a, b) != (capacity > 0) || roundsIn(a, b) != capacity {
				t.Fatal("magazine", id, i)
			}
		}
	}
	if p.stats.Receiver.Signature != 52 || p.magazine(0).Units != 2 || q.magazine(0).Units != 10 || q.Load[catcher] != 2 {
		t.Fatal(p.stats.Receiver, p.magazine(0), q.magazine(0))
	}
	if p.systemCooldown(product(bomberRackII)) != 338 || p.systemCooldown(product(bomberRack)) != 400 || q.systemCooldown(product(defenseTube)) != 300 {
		t.Fatal("rearm")
	}
	if b := q.fittedBatteries(); b == nil || b.Search != 75000 || len(b.Banks) > 0 || len(p.fittedBatteries().Banks) > 0 {
		t.Fatal(b)
	}
	if q.roundSpeed(product(catcher)) != 15000 {
		t.Fatal("velocity")
	}
	for i, id := range []int{8313, 8316, 8314, 8315} {
		p.Active = 36 + i
		for b := arcBomb; b <= needleBomb; b++ {
			x := p.bombBonus(b)
			if (x == 1.25) != (b == id) || (b != id && x != 1) {
				t.Fatal("band", p.Active, b, x)
			}
		}
	}
}
func TestDropValidation(t *testing.T) {
	w, p, _, _ := dropRig(t, bomberRack, arcBomb, 44)
	z := p.grid
	order := coilOrder(p, 0, "")
	for k := 0; k < 10; k++ {
		c := order
		p.velocity = axis3{.001, 0, 0}
		switch k {
		case 0:
			c.Charge++
		case 1:
			c.Price--
		case 2:
			c.Pulse = 2
		case 3:
			c.Target = "screen"
		case 4:
			c.Note = "hot"
		case 5:
			c.Mode = "permit"
		case 6:
			p.velocity = axis3{}
		case 7:
			p.velocity = axis3{.0009999, 0, 0}
		case 8:
			z.info.Security = .1
		case 9:
			c.Ref--
		}
		w.Command(p.ID, c)
		if len(z.ordnance) != 0 || p.magazine(0).Units != 2 || p.systems != nil && p.systems.slots[0].ID != 0 {
			t.Fatal(k, "unauthorized release")
		}
		z.info.Security = 0
	}
	p.face = heading{36000, 9000}
	var board systemsBoard
	if e := json.Unmarshal(z.readSystems(p, "", w.now()), &board); e != nil || len(board.Slots) != 1 {
		t.Fatal(e, board)
	}
	v := board.Slots[0]
	if v.Release == nil || v.Release.Bonus != 25 || v.Release.Projection != [3]int32{65000000, 87000000, 114000000} || v.Reach != 30000 || v.Gun.Capacity != 2 || v.Block != "" {
		t.Fatal(v, v.Release)
	}
	fireDevice(t, w, p, order)
	w.Command(p.ID, order)
	if len(z.ordnance) != 1 || p.magazine(0).Units != 1 || w.loadedGrids.Load() != 1 {
		t.Fatal("double debit", p.magazine(0))
	}
	f := z.liveShots()[0]
	if f.Variant != arcBomb || f.spectrum[0] != 7250 || f.Face[1] != 9000 || !z.canAttack(p, &f.Entity) {
		t.Fatal(f)
	}
	p.face = heading{27000, 0}
	for range 59 {
		z.advanceOrdnance()
	}
	if len(z.ordnance) != 1 || math.Abs(f.point.z-113.5) > 1e-8 {
		t.Fatal(f.point)
	}
	z.advanceOrdnance()
	if len(z.ordnance) != 0 || w.loadedGrids.Load() != 0 || z.objects[f.ID] != nil || f.point.sub(axis3{65, 87, 114}).length() > 1e-7 {
		t.Fatal(f)
	}
}

func TestBallisticFuses(t *testing.T) {
	for _, id := range []int{arcBomb, 8314, 8315, 8316, hushBomb, voidBomb, needleBomb} {
		w, p, q, _ := dropRig(t, bomberRack, id, 156)
		z := p.grid
		v := product(id)
		r := fireDevice(t, w, p, coilOrder(p, 0, ""))
		if r.Length != 50 || r.Cool != 400 {
			t.Fatal(r)
		}
		f := z.liveShots()[0]
		before, energy := q.Shield+q.Hull, float64(q.Energy)+q.remainderGJ
		q.velocity = axis3{3, -2, 0}
		for range systemSteps(v.n("durationMS")) - 1 {
			z.advanceOrdnance()
		}
		if f.HP <= 0 || f.age >= f.end || len(z.ordnance) != 1 || q.Hull+q.Shield != before {
			t.Fatal("early", id)
		}
		if id == hushBomb && f.end-f.age != 100 {
			t.Fatal("fractional fuse")
		}
		z.advanceOrdnance()
		if len(z.ordnance) != 0 || f.point.sub(q.position()).length() > .000001 || z.objects[f.ID] != nil || w.loadedGrids.Load() != 0 {
			t.Fatal("late", id, f.point, q.position())
		}
		damage := before - q.Hull - q.Shield
		if id <= scatterBomb && damage <= 0 {
			t.Fatal("no damage", id, before, q.Hull, q.Shield)
		}
		if id == needleBomb || id == voidBomb {
			cost := math.Min(energy, q.systemGJ(1)*v.Stats["neutralGJ"]*z.signatureScale(&q.ship, v.Stats["explosionRadius"]))
			if math.Abs(energy-float64(q.Energy)-q.remainderGJ-cost) > .00001 {
				t.Fatal(id, energy, cost, q.Energy, q.remainderGJ)
			}
		}
		if !slices.ContainsFunc(z.effects, func(e Impact) bool { return e.Burst != nil && e.Burst.Shape == bombKind && e.Burst.Weapon == id }) {
			t.Fatal("missing burst")
		}
	}
}
func TestBombWaves(t *testing.T) {
	for _, c := range [][3]int{{8, arcBomb, 7}, {2, arcBomb + 1, 1}, {3, voidBomb, 1}} {
		w, p, q, _ := dropRig(t, bomberRack, arcBomb, 156)
		z := p.grid
		q.ship.X += 75
		for i := 0; i < c[0]; i++ {
			id := c[1]
			if i == 0 {
				id = arcBomb
			}
			z.spawnRound(p, &systemRun{runRecord: runRecord{ID: bomberRack}}, product(id), bombKind, "", p.position(), axis3{2.5, 0, 0}, 12000)
		}
		for range 60 {
			z.advanceOrdnance()
		}
		n := 0
		for _, x := range z.effects {
			if x.Effect == "detonate" {
				n++
			}
		}
		if n != c[2] || w.loadedGrids.Load() != 0 || len(z.ordnance) != 0 {
			t.Fatal(c, n, z.effects)
		}
	}
}

func TestDefenderLifecycle(t *testing.T) {
	w, p, q, _ := dropRig(t, bomberRack, arcBomb, 48)
	z := p.grid
	fireDevice(t, w, p, coilOrder(p, 0, ""))
	incoming := z.liveShots()[0]
	r := fireDevice(t, w, q, coilOrder(q, 0, ""))
	if q.magazine(0).Units != 9 || r.Left != 25 || r.Cool != 300 || len(z.ordnance) != 2 {
		t.Fatal(q.magazine(0), r)
	}
	for range 8 {
		z.advanceOrdnance()
	}
	if len(z.ordnance) != 2 {
		t.Fatal("too early")
	}
	z.advanceOrdnance()
	if len(z.ordnance) != 0 || z.objects[incoming.ID] != nil {
		t.Fatal("miss")
	}
	steps(w, 25)
	w.Command(q.ID, gunFeed(q, 0, catcher))
	r = &q.systems.slots[0]
	if !r.Reloading || r.Left != 50 || r.Cool != 250 || q.magazine(0).Units != 10 || q.Load[catcher] != 1 {
		t.Fatal(r, q.magazine(0), q.notices)
	}
	steps(w, 299)
	if r.Cool != 1 {
		t.Fatal("concurrent reload", r)
	}
	w.Command(q.ID, coilOrder(q, 0, ""))
	if r.Cool != 1 {
		t.Fatal("short cooldown", r)
	}
	steps(w, 1)
	r = fireDevice(t, w, q, coilOrder(q, 0, ""))
	if r.Cool != 300 || r.Left != 25 || q.magazine(0).Units != 10 || len(z.ordnance) > 0 {
		t.Fatal("empty scan", r)
	}
}

func TestDropConcurrent(t *testing.T) {
	w, p, _, _ := dropRig(t, bomberRack, voidBomb, 40)
	c := coilOrder(p, 0, "")
	var wg sync.WaitGroup
	for range 14 {
		wg.Add(1)
		go func() { defer wg.Done(); w.Command("bomber", c) }()
	}
	wg.Wait()
	if len(p.grid.ordnance) != 1 || p.magazine(0).Units != 1 {
		t.Fatal("duplicate shot")
	}
	wg.Add(2)
	go func() { defer wg.Done(); steps(w, 73) }()
	go func() {
		defer wg.Done()
		for range 45 {
			w.Command("bomber", c)
		}
	}()
	wg.Wait()
	if len(p.grid.ordnance) > 0 || p.magazine(0).Units != 1 || w.loadedGrids.Load() != 0 {
		t.Fatal("detonation lifecycle")
	}
}

func TestBombFlightAfterDeparture(t *testing.T) {
	for _, empty := range []bool{false, true} {
		w, p, q, _ := dropRig(t, bomberRack, arcBomb, 156)
		z := p.grid
		fireDevice(t, w, p, coilOrder(p, 0, ""))
		old := q.Shield + q.Hull
		src := w.Leave(p.ID)
		if empty {
			w.Leave(q.ID)
		}
		steps(w, 59)
		if len(z.ordnance) != 1 {
			t.Fatal("release disappeared with owner")
		}
		steps(w, 1)
		if len(z.ordnance) != 0 || w.loadedGrids.Load() != 0 {
			t.Fatal("frozen flight")
		}
		if !empty && q.Shield+q.Hull >= old {
			t.Fatal("lost fleeing pilot's damage")
		}
		if e := w.JoinClient(p.ID, p.ship.Name, 0, src, "s3", 143); e != nil {
			t.Fatal(e)
		}
		pilot := w.registry[p.ID]
		if pilot.magazine(0).Units != 1 || pilot.systems == nil || pilot.systems.slots[0].Cool != 400 {
			t.Fatal("reload on leave", pilot.magazine(0), pilot.controlView(false))
		}
	}
}

func TestDropReloadSave(t *testing.T) {
	w, p, _, now := dropRig(t, bomberRack, arcBomb, 156)
	fireDevice(t, w, p, coilOrder(p, 0, ""))
	steps(w, 52)
	supplyShip(t, p, voidBomb, 1)
	w.Command(p.ID, gunFeed(p, 0, voidBomb))
	steps(w, 3)
	old := p.controlView(false)
	if len(old.Runs) != 1 || !old.Runs[0].Reloading || old.Runs[0].Left != 47 || old.Runs[0].Cool != 348 {
		t.Fatal(old, p.notices)
	}
	back := screenReload(t, w, now, 6)
	a := back.registry[p.ID]
	r := a.systems.slots[0]
	if a.magazine(0).Units != 1 || a.magazine(0).ID != voidBomb || a.Load[arcBomb] != 1 || a.Load[voidBomb] != 0 || r.Left != 17 || r.Cool != 348 || !r.Cold || !r.Reloading {
		t.Fatal(a.magazine(0), a.Load, r)
	}
	past := screenReload(t, back, now, 7)
	q := past.registry[p.ID]
	if q.systems == nil || q.systems.slots[0].Left != 0 || q.systems.slots[0].Cool != 330 {
		t.Fatal(q.controlView(false))
	}
	v := q.controlView(true)
	v.Runs[0].Charge = catcher
	if q.resumeSystems(v, v.At) {
		t.Fatal("mismatched ammo in save")
	}
}

func TestDefenderInterceptBoundary(t *testing.T) {
	for _, diff := range []float64{-.001, 0, .001} {
		w, p, q, _ := dropRig(t, bomberRack, hushBomb, 40)
		z := p.grid
		fireDevice(t, w, p, coilOrder(p, 0, ""))
		for range 36 {
			z.advanceOrdnance()
		}
		// After 7.2 seconds the missile needs to cover exactly 4.5km
		// by impact. In the two neighbouring trials vary arrival by 1 ms.
		q.ship.X = p.ship.X + 30 + 4.5 + diff*19
		fireDevice(t, w, q, coilOrder(q, 0, ""))
		for range 2 {
			z.advanceOrdnance()
		}
		detonated := slices.ContainsFunc(z.effects, func(e Impact) bool { return e.Effect == "detonate" })
		if detonated != (diff > 0) || len(z.ordnance) != 0 {
			t.Fatal("intercept boundary", diff, z.effects)
		}
	}
}

func TestDropLockAndPulse(t *testing.T) {
	w, p, q, _ := dropRig(t, bomberRack, hushBomb, 40)
	z := p.grid
	fireDevice(t, w, p, coilOrder(p, 0, ""))
	f := z.liveShots()[0]
	if z.signature(&f.Entity) != 400 {
		t.Fatal("signature")
	}
	targetDevice(t, w, q, &f.Entity)
	if !z.hasFix(q, &f.Entity) || !z.canAttack(q, &f.Entity) {
		t.Fatal("lock")
	}
	old := f.HP
	z.weaponHit(q, &q.ship, &f.Entity, 90, "pulse", 1)
	if f.HP != old-90 || z.targetBands(&f.Entity).Left.sum() != old-90 {
		t.Fatal(f.HP, z.targetBands(&f.Entity))
	}
	if z.cutOrdnance(f.point.add(axis3{.003, 0, 0}), .002, [4]float64{500}) != 0 {
		t.Fatal("beyond shell")
	}
	if z.cutOrdnance(f.point, .002, [4]float64{500}) != 1 || len(z.ordnance) != 0 || q.contactFor(f.ID) != nil {
		t.Fatal("pulse defeat")
	}
	steps(w, 50)
	if slices.ContainsFunc(z.effects, func(e Impact) bool { return e.Effect == "detonate" }) {
		t.Fatal("exploded twice")
	}
}

func TestHushAndOwnShip(t *testing.T) {
	w, p, q, _ := dropRig(t, bomberRack, hushBomb, 44)
	z := p.grid
	q.stats.Receiver.Signature = 20
	fixCraft(t, w, q, &p.ship)
	fireDevice(t, w, p, coilOrder(p, 0, ""))
	for range 38 {
		z.advanceOrdnance()
	}
	if q.contactFor(p.ID) != nil || !q.canSense(p.ID) {
		t.Fatal("pulse should only break the current lock")
	}
	w, p, q, _ = dropRig(t, bomberRack, voidBomb, 48)
	z = p.grid
	fireDevice(t, w, p, coilOrder(p, 0, ""))
	p.ship.X = q.ship.X
	energy := p.Energy
	q.ship.X += 15 + q.ship.rim() + .0001
	ally := q.Energy
	for range 60 {
		z.advanceOrdnance()
	}
	if p.Energy >= energy || q.Energy != ally {
		t.Fatal("own ship and outer rim", p.Energy, energy, q.Energy, ally)
	}
}

func dropPair(t *testing.T, w *World, ids []string, stage string) (*pilot, *pilot) {
	t.Helper()
	sys := 1090
	if stage == "bombGuard" {
		sys = 0
	}
	p, q := dictorPair(t, w, ids, sys, 36, 0, true)
	readyDictor(t, w, q, 48, 0)
	if stage == "bombDock" {
		return p, q
	}
	ammo := arcBomb
	if stage == "bombDrain" {
		ammo = voidBomb
	}
	armGun(t, w, p, 0, bomberRackII, ammo, 2)
	armGun(t, w, q, 0, defenseTube, catcher, 12)
	systemsAway(t, w, p, 65, 87)
	systemsAway(t, w, q, 95, 87)
	p.ship.Z, q.ship.Z = 84, 84
	p.face = heading{9000, 0}
	return p, q
}
