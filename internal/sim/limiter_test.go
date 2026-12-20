package sim

import (
	"encoding/json"
	"math"
	"slices"
	"sync"
	"testing"
	"time"
)

func coilRig(t *testing.T, system, carrier, victim int, ids ...int) (*World, *pilot, *pilot) {
	t.Helper()
	w := New()
	now := justiceClock(w)
	*now = time.Now().Unix()
	w.millis = func() int64 { return *now * 1000 }
	p, q := dictorPair(t, w, []string{"curtain", "runner"}, system, carrier, 0, true)
	if victim != 0 {
		readyDictor(t, w, q, victim, 0)
	}
	for i, id := range ids {
		mountSystem(t, w, p, i, id)
	}
	for _, script := range []int{focusPoint, focusBrake} {
		supplyShip(t, p, script, 4)
	}
	systemsAway(t, w, p, 78, 72)
	systemsAway(t, w, q, 86, 72)
	p.ship.Z, q.ship.Z = 79, 79
	return w, p, q
}
func coilOrder(p *pilot, slot int, target string) Command {
	c := launchDevice(p, slot)
	q := p.magazine(slot)
	c.Charge, c.Price, c.Target = q.ID, q.Units, target
	if target != "" {
		c.Mode = p.grid.liability(p, p.grid.objects[target], p.grid.world.now())
	}
	return c
}
func TestLimiterRegister(t *testing.T) {
	_, p, _ := shipwright(t, 1)
	lines := byBranch["limiter"]
	if len(lines) != 8 || !slices.Equal(byBranch["focusScript"], []int{focusPoint, focusBrake}) || product(8309).n("course") != fieldRank {
		t.Fatal(lines)
	}
	for i, id := range append(slices.Clone(lines), massLens) {
		a := product(id)
		if !slices.Equal(a.Flight.Ships, []int{80, 81, 82, 83}) || !canLoop(a) || a.n("rack") != 1 || a.n("cycleMS") != 30000 || a.Volume != 50000 || p.unmet(a.Need) != "" {
			t.Fatal(id, a)
		}
		if i < 8 {
			if !generator(a) || a.n("radiusM") != []int{16000, 18000, 18000, 18000, 20000, 21000, 21000, 22000}[i] || a.n("drawGJ") != []int{150, 150, 150, 100, 150, 150, 150, 150}[i] {
				t.Fatal(id)
			}
			for j := range harbors.Articles {
				b := &harbors.Articles[j]
				if chargeMatches(a, b) != focusScript(b.ID) {
					t.Fatal(id, b.ID)
				}
			}
			for _, s := range []int{focusPoint, focusBrake} {
				b := product(s)
				if roundsIn(a, b) != 1 || mounted(s) != nil || !marketItem(s) || b.Volume != 1000 || fieldCycleMS(a, s, false) != 6000 || fieldCycleMS(a, s, true) != 4002 {
					t.Fatal(id, s)
				}
			}
		}
		for h := range hullCount {
			_, why := (fittedShip{Hull: h}).inspectSlots(p.Ranks, p.mind, p, meterRack{0: id})
			if (why == "") != (h >= 80 && h <= 83) {
				t.Fatal(id, h, why)
			}
		}
	}
}
func TestLimiterMobile(t *testing.T) {
	w, p, q := coilRig(t, 1090, 80, 0, 8302)
	z := p.grid
	start := p.position()
	original := z.signature(&p.ship)
	now := w.now()
	_, base := z.activeFields()
	cmd := coilOrder(p, 0, "")
	before := p.Energy
	price := p.systemPrice(0, cmd.Value, product(cmd.Value))
	if price.Block != "" || price.Focus == nil || price.Focus.Bloom != 50 || price.Reach != 25000 || price.Draw != 150 || price.Steps != 150 {
		t.Fatal(price, price.Focus)
	}
	r := fireDevice(t, w, p, cmd)
	if r.Left != 150 || r.node >= 0 || p.Energy >= before || !z.insideNet(q, now) || !z.insideNet(p, now) || z.signature(&p.ship) != adjusted(original, 1.5) || !p.noRemote() || q.noRemote() {
		t.Fatal(r, p.Energy, before, p.notices, q.notices)
	}
	_, active := z.activeFields()
	if len(active) != len(base)+1 || active[len(active)-1].Radius != 25000 || active[len(active)-1].Kind != fieldRole {
		t.Fatal(active)
	}
	read := z.readNet(q, now)
	if read.Depth != 1 || read.Margin != -17000 || read.Source != p.ID {
		t.Fatal(read)
	}
	key := mouth{z.realm(), z.info.Orbit}
	seen := netOrder{book: w.hub.nets.routes(), at: now}
	if len(w.hub.nets.fields(key.Realm, key.Way)) != 0 || len(w.hub.savedProbes()) != 0 {
		t.Fatal("ship field entered deployable index")
	}
	if _, contact := seen.crossing(key, start, axis3{1, 0, 0}, 200); contact == nil || contact.Shift != -25000 {
		t.Fatal(contact)
	}
	q.ship.X += 17.001
	if z.insideNet(q, now) {
		t.Fatal("one metre beyond")
	}
	q.course("align", p.ID)
	p.ship.X += .002
	z.refreshFields(now)
	if !z.insideNet(q, now) || q.Action == "align" {
		t.Fatal(q.Action, q.notices)
	}
	p.ship.X += 58
	z.refreshFields(now)
	if z.insideNet(q, now) || !z.insideNet(p, now) || (*seen.book)[key][0].Center != start {
		t.Fatal("stale or mutated route")
	}
	save := p.controlView(true)
	if save == nil || len(save.Runs) != 1 || !save.Runs[0].Cold || save.Runs[0].Repeat {
		t.Fatal(save)
	}
	steps(w, r.Left)
	if z.insideNet(p, now) || p.noRemote() || z.signature(&p.ship) != original || len(z.nodes) != 0 || len(w.hub.nets.volumes(key)) != 0 {
		t.Fatal("stale expiry", p.controlView(false), z.nodes)
	}
}
func TestFocusLock(t *testing.T) {
	for _, id := range []int{focusPoint, focusBrake} {
		w, p, q := coilRig(t, 1090, 81, 0, 8302)
		z := p.grid
		w.Command(p.ID, gunFeed(p, 0, id))
		if p.magazine(0).ID != id || p.Load[id] != 3 {
			t.Fatal(p.notices)
		}
		price := p.systemPrice(0, 8302, product(8302))
		reach := 37500
		if id == focusBrake {
			reach = 20000
		}
		if price.Focus == nil || price.Reach != reach || price.Draw != 60 || price.Steps != 30 || price.Focus.Bloom != 0 {
			t.Fatal(price, price.Focus)
		}
		early := coilOrder(p, 0, q.ID)
		energy := p.Energy
		w.Command(p.ID, early)
		if p.Energy != energy || p.running(fieldRole) != nil || q.foldHeld() {
			t.Fatal("unlocked")
		}
		fixCraft(t, w, p, &q.ship)
		before := z.signature(&p.ship)
		c := coilOrder(p, 0, q.ID)
		c.Pulse = 2
		r := fireDevice(t, w, p, c)
		hit := q.lockedField()
		v := z.readSignals(q)
		if hit.count != 1 || !q.foldHeld() || q.scrambled() != (id == focusBrake) || !p.noRemote() || z.signature(&p.ship) != before || z.insideNet(q, w.now()) || v == nil || v.Focus != 1 || len(v.In) != 1 || v.In[0].ID != p.ID || v.In[0].Effect != fieldMode(id) {
			t.Fatal("projection", hit, v, p.notices, q.notices)
		}
		if !z.held(q, "slip", w.now()) || z.held(q, "jump", w.now()) {
			t.Fatal("sub-capital gate", q.notices)
		}
		w.Command(p.ID, gunFeed(p, 0, 0))
		if p.magazine(0).ID != id {
			t.Fatal("removed active script")
		}
		first := r.Key
		steps(w, 31)
		if p.running(fieldRole) == nil || r.Key == first || !q.foldHeld() || p.magazine(0) != (chamberLoad{ID: id, Units: 1}) || p.Load[id] != 3 {
			t.Fatal("repeat", p.notices, q.notices, p.controlView(false))
		}
		q.ship.X += 50
		steps(w, 1)
		if q.foldHeld() || q.scrambled() || p.noRemote() || !r.Cold || r.Repeat {
			t.Fatal("range lost", q.lockedField(), r)
		}
		steps(w, 30)
		w.Command(p.ID, gunFeed(p, 0, 0))
		if p.magazine(0).ID != 0 || p.Load[id] != 4 {
			t.Fatal("unload", p.notices)
		}
	}
}
func TestLimiterAtomicBooks(t *testing.T) {
	var n netIndex
	n.reset(nil)
	var wg sync.WaitGroup
	for j := 1; j <= 8; j++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			key := mouth{j, 0}
			for i := range 60 {
				fields := []catchField{{ID: -int64(j), Center: axis3{float64(i), 0, 0}, Radius: 20}}
				n.setMoving(key, fields)
				old := n.routes()
				fields[0].Radius = 0
				if (*old)[key][0].Radius != 20 {
					t.Error("aliased field")
				}
			}
		}()
	}
	wg.Wait()
	prev := n.routes()
	if len(*prev) != 8 {
		t.Fatal("lost field")
	}
	for k := range *prev {
		n.setMoving(k, nil)
	}
	if len(*n.routes()) != 0 || len(*prev) != 8 {
		t.Fatal("route mutated")
	}
}
func TestMassCoilTransit(t *testing.T) {
	w, p, q := coilRig(t, 1090, 83, 0, massLens, massLens)
	original, drive := p.launchMass(), p.drive()
	fireDevice(t, w, p, coilOrder(p, 0, ""))
	slowed := p.drive()
	if p.launchMass() != adjusted(original, .2) || !p.quenching() || !p.scrambled() || !p.foldHeld() || p.noRemote() || q.foldHeld() || math.Abs(slowed.limit-drive.limit*.05) > .00051 {
		t.Fatal(p.launchMass(), original, slowed, drive, p.notices)
	}
	steps(w, 1)
	fireDevice(t, w, p, coilOrder(p, 1, ""))
	if p.launchMass() != adjusted(original, .04) || p.grid.readSignals(p).TransitMass != p.launchMass() {
		t.Fatal("stacking", p.launchMass())
	}
	steps(w, 149)
	if p.launchMass() != adjusted(original, .2) {
		t.Fatal("one expiry", p.launchMass())
	}
	steps(w, 1)
	if p.launchMass() != original || p.scrambled() || p.foldHeld() || p.drive() != drive {
		t.Fatal("mass not restored", p.launchMass(), p.drive())
	}
}

func TestFocusGateScope(t *testing.T) {
	for _, h := range []int{156, 136, 140, 150, 152} {
		w, p, q := coilRig(t, 1090, 82, h, 8298)
		w.Command(p.ID, gunFeed(p, 0, focusPoint))
		fixCraft(t, w, p, &q.ship)
		z := q.grid
		was := z.held(q, "jump", w.now())
		fireDevice(t, w, p, coilOrder(p, 0, q.ID))
		if was || !q.foldHeld() || !z.held(q, "slip", w.now()) || z.held(q, "jump", w.now()) != (h == 156 || h == 152) {
			t.Fatal(h, was, q.lockedField(), q.notices)
		}
		z.clearSystems(p)
		if q.foldHeld() || z.held(q, "jump", w.now()) {
			t.Fatal("stale pin", h)
		}
	}
}
func TestLimiterHighSecurity(t *testing.T) {
	hub := -1
	for i := range SectorCount {
		if geo.Stars[i].Security >= .5 && !schoolSpace(i) {
			hub = i
			break
		}
	}
	if hub < 0 {
		t.Fatal("no test district")
	}
	w, p, q := coilRig(t, hub, 80, 0, 8298)
	z := p.grid
	before := p.Energy
	c := coilOrder(p, 0, "")
	w.Command(p.ID, c)
	if p.running(fieldRole) != nil || len(z.nodes) != 0 || p.Energy != before || p.systemPrice(0, 8298, product(8298)).Block == "" {
		t.Fatal("unauthorized projection")
	}
	w.Command(p.ID, gunFeed(p, 0, focusBrake))
	fixCraft(t, w, p, &q.ship)
	p.Safety = safetyFull
	c = coilOrder(p, 0, q.ID)
	before = p.Energy
	w.Command(p.ID, c)
	if c.Mode != criminal || p.Energy != before || q.scrambled() || p.Law.Criminal != 0 {
		t.Fatal("safety", c.Mode, p.notices)
	}
	p.Safety = safetyOff
	forged := c
	forged.Mode = ""
	w.Command(p.ID, forged)
	if p.Energy != before || q.foldHeld() {
		t.Fatal("no consent")
	}
	fireDevice(t, w, p, c)
	if p.Law.Criminal <= w.now() || !q.scrambled() || !p.noRemote() || z.insideNet(q, w.now()) {
		t.Fatal("police", p.Law, q.lockedField())
	}
}
func TestLimiterSwapAndReload(t *testing.T) {
	w, p, q := coilRig(t, 1090, 83, 0, 8302)
	now := w.now()
	c := coilOrder(p, 0, "")
	w.Command(p.ID, gunFeed(p, 0, focusPoint))
	fixCraft(t, w, p, &q.ship)
	c.Ref = p.Equipment.Order
	w.Command(p.ID, c)
	if p.running(fieldRole) != nil || len(p.grid.nodes) > 0 {
		t.Fatal("spoofed empty chamber")
	}
	c = coilOrder(p, 0, q.ID)
	c.Note = "hot"
	c.Pulse = 2
	r := fireDevice(t, w, p, c)
	if !r.Heated || r.Length != 21 || r.carryMS != 198 {
		t.Fatal(r)
	}
	steps(w, 21)
	if r.Length != 20 || !q.foldHeld() {
		t.Fatal("timer carry", r, p.notices)
	}
	back := screenReload(t, w, &now, 0)
	restored, victim := back.registry[p.ID], back.registry[q.ID]
	if restored.magazine(0).ID != focusPoint || restored.systems == nil || !restored.systems.slots[0].Cold || restored.running(fieldRole) != nil || victim.foldHeld() {
		t.Fatal("active target persisted", restored.controlView(false))
	}
}
func TestMovingFieldRoute(t *testing.T) {
	for _, late := range []bool{false, true} {
		w, p, q := coilRig(t, 1090, 80, 0, 8302)
		dest, way, end, dir := makeNetGate(t, w, q, "auto")
		w.placeInRealm(p, mouth{1090, way}, end.add(dir.mul(91)))
		if !late {
			fireDevice(t, w, p, coilOrder(p, 0, ""))
		}
		w.Command(q.ID, gateOrderForTest(1090, dest, true))
		if q.Action != "spool" {
			t.Fatal(q.Action, q.notices)
		}
		if late {
			fireDevice(t, w, p, coilOrder(p, 0, ""))
		} else {
			prev := p.grid
			w.shiftRealm(p, mouth{1090, 0}, 43)
			if len(prev.nodes) != 0 || p.running(fieldRole) != nil || len(w.hub.nets.volumes(mouth{1090, way})) != 0 {
				t.Fatal("ghost")
			}
		}
		for i := 0; i < 1000 && q.Action == "spool"; i++ {
			steps(w, 1)
		}
		if q.Action != "cross" || q.Inbound == nil {
			t.Fatal(q.Action, q.notices)
		}
		hit := q.Inbound.Intercept
		if late && hit != nil || !late && (hit == nil || hit.Shift != 66000 || q.voyage.After != "") {
			t.Fatal(late, hit)
		}
	}
}
func TestMassCoilAperture(t *testing.T) {
	w, p, _ := coilRig(t, 1090, 82, 80, massLens, massLens)
	now := w.now()
	x := w.hub.lanes(0, now)[0]
	w.shiftRealm(p, x.Ends[0], 4)
	base := p.launchMass()
	fireDevice(t, w, p, coilOrder(p, 0, ""))
	fireDevice(t, w, p, coilOrder(p, 1, ""))
	p.Law.Weapons = now + 60
	p.haze.Held = 20
	volume := x.remaining(now)
	mass := p.launchMass()
	if mass != adjusted(base, .04) || !p.foldHeld() {
		t.Fatal(base, mass)
	}
	p.ship.X, p.ship.Y, p.ship.Z = 5.002, 0, 0
	sounding(t, w, p, Command{Mode: "through", Ref: x.ID}, false)
	if w.hub.Tunnels[x.Lane].remaining(now) != volume {
		t.Fatal("rejected jump debited mass")
	}
	p.ship.X = 4.998
	sounding(t, w, p, Command{Mode: "through", Ref: x.ID}, true)
	if p.entry.MassKG != mass || volume-w.hub.Tunnels[x.Lane].remaining(now) != int64(mass) || p.quenching() || len(p.Polar) == 0 || !p.receiving() {
		t.Fatal("crossing", p.entry, p.notices)
	}
}

func fieldPair(t *testing.T, w *World, path string, ids []string, stage string) {
	sys := 1090
	if stage == "limiterGuard" {
		for i := range SectorCount {
			if geo.Stars[i].Security >= .5 && !schoolSpace(i) {
				sys = i
				break
			}
		}
	}
	a, b := dictorPair(t, w, ids, sys, 80, 0, true)
	if stage != "limiterDock" {
		mountSystem(t, w, a, 0, 8302)
		armGun(t, w, a, 1, 8298, focusPoint, 2)
		armGun(t, w, a, 2, 8298, focusBrake, 2)
		mountSystem(t, w, a, 3, massLens)
		systemsAway(t, w, a, 78, 72)
		systemsAway(t, w, b, 86, 72)
		a.ship.Z, b.ship.Z = 79, 79
	}
	saveChartFixture(t, w, path, a, b)
}

func TestFocusPhysicalGate(t *testing.T) {
	for _, h := range []int{156, 136, 140, 150, 152} {
		w, p, q := coilRig(t, 1090, 80, h, 8298)
		dest := -1
		for _, i := range geo.Stars[1090].Links {
			if capitalEntry(h, i) == "" {
				dest = i
				break
			}
		}
		if dest < 0 {
			t.Fatal("no route", h)
		}
		m := mouth{1090, gateGrid(1090, dest)}
		w.shiftRealm(p, m, 40)
		w.shiftRealm(q, m, 20)
		z := p.grid
		pos := flightCenter(&z.gate)
		q.ship.X, q.ship.Y, q.ship.Z = pos.x+z.gate.rim()+q.ship.rim()+1, pos.y, pos.z
		p.ship.X, p.ship.Y, p.ship.Z = q.ship.X+9, q.ship.Y, q.ship.Z
		w.Command(p.ID, gunFeed(p, 0, focusBrake))
		fixCraft(t, w, p, &q.ship)
		fireDevice(t, w, p, coilOrder(p, 0, q.ID))
		if distance(&q.ship, &z.gate) > gateUseKM || !q.scrambled() {
			t.Fatal(h, "setup")
		}
		jump := gateOrderForTest(1090, dest, false)
		w.Command(q.ID, jump)
		steps(w, 3)
		if h == 156 || h == 152 {
			if q.sector != 1090 || q.receiving() {
				t.Fatal("capital escaped", h)
			}
			z.clearSystems(p)
			w.Command(q.ID, jump)
			steps(w, 3)
		}
		if q.sector != dest || !q.receiving() || q.scrambled() || len(z.focused) != 0 || p.running(fieldRole) != nil {
			t.Fatal("wrong side", h, dest, q.sector, q.Action, q.notices, p.notices)
		}
	}
}

func TestLimiterSimultaneous(t *testing.T) {
	w, p, q := coilRig(t, 1090, 83, 0, 8298, 8302, 8302, 8302)
	z := p.grid
	fireDevice(t, w, p, coilOrder(p, 0, ""))
	fireDevice(t, w, p, coilOrder(p, 1, ""))
	if _, ok := z.leaveField(p, w.now()); ok {
		t.Fatal("cannot outrun own field")
	}
	if arrival := z.readNet(q, w.now()); arrival.Depth != 2 || arrival.Margin != -17000 || len(z.nodes) != 2 {
		t.Fatal(arrival)
	}
	w.Command(p.ID, gunFeed(p, 2, focusPoint))
	w.Command(p.ID, gunFeed(p, 3, focusBrake))
	fixCraft(t, w, p, &q.ship)
	fireDevice(t, w, p, coilOrder(p, 2, q.ID))
	steps(w, 2)
	fireDevice(t, w, p, coilOrder(p, 3, q.ID))
	if q.lockedField().count != 2 || !q.scrambled() {
		t.Fatal("lost simultaneous beams")
	}
	steps(w, 28)
	if q.lockedField().count != 1 || !q.scrambled() {
		t.Fatal("ended too early", q.lockedField())
	}
	steps(w, 2)
	if q.foldHeld() || !z.insideNet(q, w.now()) {
		t.Fatal("lost independent field")
	}
	z.clearSystems(p)
	if z.readNet(q, w.now()).Depth != 0 || p.noRemote() {
		t.Fatal("uncleared")
	}
}
func TestLimiterReport(t *testing.T) {
	w, p, q := coilRig(t, 1090, 80, 0, 8302)
	z := p.grid
	var view systemsBoard
	if err := json.Unmarshal(z.readSystems(p, q.ID, w.now()), &view); err != nil || view.Stock[focusPoint] != 4 || view.Stock[focusBrake] != 4 || len(view.Slots) != 1 || view.Slots[0].Focus == nil || view.Slots[0].Gun == nil || view.Slots[0].Gun.Capacity != 1 {
		t.Fatal(err, view.Stock, view.Slots)
	}
	w.Command(p.ID, gunFeed(p, 0, focusBrake))
	view = systemsBoard{}
	if err := json.Unmarshal(z.readSystems(p, q.ID, w.now()), &view); err != nil || view.Stock[focusBrake] != 3 || view.Slots[0].Focus.Charge != focusBrake || view.Slots[0].Gun.Units != 1 {
		t.Fatal(err, view.Stock)
	}
}
