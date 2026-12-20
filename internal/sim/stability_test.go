package sim

import (
	"fmt"
	"math"
	"slices"
	"strings"
	"testing"
)

func TestStabilityRegistry(t *testing.T) {
	_, p, _ := shipwright(t, 1)
	for n, row := range [][4]int{{30, 10, 50, 1}, {29, 12, 48, 1}, {27, 12, 46, 1}, {26, 12, 44, 1}, {24, 12, 42, 1}, {35, 15, 40, 4}, {22, 18, 44, 1}, {20, 18, 40, 1}} {
		id := 8121 + n
		a := product(id)
		if !marketItem(id) || a.Flight.Family != 315 || a.Role != stabilizerRole || a.n("rack") != 3 || a.Art != id || len(a.Flight.Ships) != 210 || a.n("drawGJ") != 80 || a.n("cpu") != row[0] || a.n("mw") != 1 || p.systemCooldown(a) != 750 || p.systemLength(a) != row[1]*5 || a.n("scanPenalty") != -row[2] || a.n("rangePenalty") != -row[2] || a.n("dronePenalty") != -50 || a.n("stability") != 2 || canLoop(a) {
			t.Fatal("bad variant", id, a)
		}
		for hull := range hullCount {
			v := fittedShip{Hull: hull}
			k := meterRack{16: id}
			use, why := v.inspectSlots(p.Ranks, p.mind, p, k)
			hasSocket := codex.Frames[hull].Slots[2] > 0
			freighter := hull >= 136 && hull <= 143
			ok := hasSocket && !freighter
			if freighter && (use.UsedCPU <= use.CPU || !strings.Contains(why, "CPU 不足")) {
				t.Errorf("expected CPU refusal %d %d: %s", hull, id, why)
			}
			if hasSocket != slices.Contains(a.Flight.Ships, hull) || (why == "") != ok {
				t.Errorf("hull %d module %d: fitted %v %s", hull, id, ok, why)
			}
		}
		v := fittedShip{Hull: 23}
		check := func(k meterRack, ok bool) {
			t.Helper()
			if _, why := v.inspectSlots(p.Ranks, p.mind, p, k); (why == "") != ok {
				t.Fatal("wrong eligibility", id, k, why)
			}
		}
		p.Institute.Points[108] = courseThreshold(108, row[3]-1)
		check(meterRack{16: id}, false)
		p.Institute.Points[108] = courseThreshold(108, row[3])
		check(meterRack{16: id}, true)
		p.Institute.Points[108] = courseThreshold(108, 5)
		for _, i := range []int{0, 7, 8, 15, 23} {
			k := meterRack{}
			k[i] = id
			check(k, false)
		}
		for _, other := range []int{8121, -8121, 8126, -8128} {
			check(meterRack{16: id, 17: other}, false)
		}
		check(meterRack{0: 8117, 16: id}, true)
	}
}

func TestStabilityHulls(t *testing.T) {
	_, p, _ := shipwright(t, 1)
	want := map[int]int{132: 2, 133: 2, 134: 2, 135: 2, 186: 25, 187: 25, 188: 25, 189: 25, 190: 30, 191: 30, 192: 50, 193: 50, 194: 50, 195: 50, 196: 60, 197: 60, 198: 60, 199: 60}
	for i := range vehicleCount {
		p.Active = i
		if got := p.coreStrength(); got != want[i] {
			t.Fatal(i, got, want[i])
		}
	}
	for _, x := range [][4]int{{190, 270, 273, 3}, {191, 271, 272, 3}, {196, 188, 194, 6}, {197, 194, 200, 6}, {198, 194, 200, 6}, {199, 200, 206, 6}} {
		p.Active = x[0]
		for a := range 6 {
			for b := range 6 {
				p.Institute.Points[x[1]] = courseThreshold(x[1], a)
				p.Institute.Points[x[2]] = courseThreshold(x[2], b)
				if got := p.coreStrength(); got != (a+b)*x[3] {
					t.Fatal(x, a, b, got)
				}
			}
		}
	}
}

func TestStabilityFitting(t *testing.T) {
	for _, h := range []int{0, 1, 2, 3, 4, 5, 6, 7, 20, 23, 32, 55, 122, 132, 133, 148, 186, 191, 192, 212} {
		t.Run(fmt.Sprint(h), func(t *testing.T) {
			w, p, _ := systemHull(t, h)
			base, band := p.stats.Receiver, p.hangarLimits().Band
			strength := p.coreStrength()
			id := 8121 + h%8
			mountSystem(t, w, p, 16, id)
			b := p.fittedBatteries()
			if b == nil || b.Stabilizer == nil || b.Screen != nil || b.Capacity <= 0 || b.Recharge <= 0 || b.Stability != strength {
				t.Fatal("fitting plan", b)
			}
			s := b.Stabilizer
			mult := 1 + product(id).Stats["rangePenalty"]/100
			if s.Device != id || s.Slot != 16 || s.Range != adjusted(base.Range, mult) || s.Resolution != adjusted(base.Resolution, mult) || s.Band != band*.5 || s.Draw != 80 || s.Cool != 750 || p.coreStrength() != strength {
				t.Fatal("mounted", base, band, *s)
			}
			doDeck(t, w, p, id, workRequest{Action: "rackOff", Slot: 16})
			if p.stats.Receiver != base || p.hangarLimits().Band != band || p.fittedBatteries().Stabilizer != nil {
				t.Fatal("offline")
			}
			doDeck(t, w, p, id, workRequest{Action: "rackOn", Slot: 16})
			if slices.Contains(product(8117).Flight.Ships, h) {
				mountSystem(t, w, p, 0, 8117)
				f := .5
				if h == 23 {
					f = .9
				}
				b = p.fittedBatteries()
				if b.Stabilizer == nil || b.Screen == nil || b.Screen.Band != band*.25 || b.Stabilizer.Band != band*.25 || p.stats.Receiver.Range != adjusted(base.Range, mult*f) || p.stats.Receiver.Resolution != adjusted(base.Resolution, mult*f) {
					t.Fatal("passive factors", b.Screen, b.Stabilizer, p.stats.Receiver)
				}
			}
		})
	}
}

func TestStabilityWingPoints(t *testing.T) {
	w, p, _ := systemHull(t, 132)
	systemsAway(t, w, p, 0, 66)
	z := p.grid
	hit := func(owner string, item, serial, n int, kind string) {
		z.projectEffect(owner, product(item), &p.ship, kind, n, w.frame, serial, 1)
	}
	check := func(n int) {
		t.Helper()
		if p.pointPressure() != n || p.foldHeld() != (n > 2) {
			t.Fatal("pressure", n, p.haze, p.field)
		}
	}
	hit("first", 6751, 1, 10, "tether")
	hit("first", 6751, 1, 15, "tether")
	check(1)
	hit("second", 6788, 1, 12, "displace")
	check(2)
	hit("first", 6788, 2, 2, "displace")
	check(3)
	p.haze.elapse()
	if r := z.readSignals(p); r == nil || r.WingPoints != 3 || r.Points != 3 || r.Core != 2 || !r.Held || r.Scram || r.WingLeft != 14 {
		t.Fatal("reading", r)
	}
	p.haze.elapse()
	check(2)
	p.field = &signalField{points: 1}
	check(3)
	for range 10 {
		p.haze.elapse()
	}
	check(2)
	for range 3 {
		p.haze.elapse()
	}
	check(1)
	if p.haze.pins != nil || p.haze.Held != 0 {
		t.Fatal("expired wing", p.haze)
	}
}

func TestStabilityWindow(t *testing.T) {
	for j := range 8 {
		w, p, _ := systemHull(t, 0)
		id := 8121 + j
		mountSystem(t, w, p, 16, id)
		systemsAway(t, w, p, 0, 66)
		c := launchDevice(p, 16)
		for _, bad := range []func(*Command){
			func(b *Command) { b.Slot-- }, func(b *Command) { b.Value-- }, func(b *Command) { b.Ref-- }, func(b *Command) { b.Pulse = 2 },
			func(b *Command) { b.Origin++ }, func(b *Command) { b.Pulse = 3 }, func(b *Command) { b.RunID = 1 }, func(b *Command) { b.Target = p.ID }, func(b *Command) { b.Mode = "repeat" }, func(b *Command) { b.Note = "cold" }, func(b *Command) { b.Charge = 7800 },
		} {
			b := c
			bad(&b)
			w.Command(p.ID, b)
			if p.coreStrength() != 0 || p.Energy != 100 {
				t.Fatal("bad request", b)
			}
		}
		p.Energy = 0
		w.Command(p.ID, c)
		if p.coreStrength() != 0 {
			t.Fatal("empty capacitor")
		}
		p.Energy = 100
		p.field = &signalField{points: 2, scram: true}
		if !p.foldHeld() {
			t.Fatal("passive rescue")
		}
		r := fireDevice(t, w, p, c)
		if p.coreStrength() != 2 || p.foldHeld() || !p.scrambled() || p.bypassNet() || math.Abs(float64(p.Energy)+p.remainderGJ-100+p.systemGJ(80)) > 1e-6 {
			t.Fatal("active", r, p.Energy, p.remainderGJ, p.notices)
		}
		p.field.points++
		if !p.foldHeld() || !strings.Contains(p.heldReason(), "3 点") {
			t.Fatal("too strong")
		}
		p.field = nil
		cancel := c
		cancel.Pulse, cancel.RunID = 3, r.Key
		w.Command(p.ID, cancel)
		w.Command(p.ID, c)
		if r.Cold || r.Left != p.systemLength(product(id)) || p.coreStrength() != 2 {
			t.Fatal("repeated/cancelled")
		}
		steps(w, r.Left-1)
		if r.Left != 1 || p.coreStrength() != 2 {
			t.Fatal("short")
		}
		steps(w, 1)
		if r.Cool != 750 || p.coreStrength() != 0 || !r.Cold {
			t.Fatal("expired", r)
		}
		steps(w, 749)
		w.Command(p.ID, c)
		if r.Cool != 1 || p.coreStrength() != 0 {
			t.Fatal("early")
		}
		steps(w, 1)
		fireDevice(t, w, p, c)
	}
}

func stablePair(t *testing.T, w *World, ids []string, docked bool) (*pilot, *pilot) {
	t.Helper()
	a := signalPilot(t, w, ids[0])
	b := signalPilot(t, w, ids[1], 7340, 7343, 7345)
	a.grid.dock(a)
	a.setEquipment(fittedShip{Hull: 0, Core: a.Fit})
	a.setStats()
	a.restore()
	a.Credits = 250000000
	if docked {
		b.grid.dock(b)
		b.Credits = 150000000
		return a, b
	}
	mountSystem(t, w, a, 16, 8128)
	systemsAway(t, w, a, 20, 20)
	a.ship.Z = 20
	b.ship.X += 5
	b.rest()
	a.Law.Rights[0] = engagement{b.ID, w.now() + 300}
	b.Law.Rights[0] = engagement{a.ID, w.now() + 300}
	return a, b
}

func TestStabilityEngagement(t *testing.T) {
	w := New()
	justiceClock(w)
	a, b := stablePair(t, w, []string{"observer", "disruptor"}, false)
	z := a.grid
	acquireForTest(t, z, b, &a.ship)
	point := waveBid(b, 1, &a.ship)
	w.Command(b.ID, point)
	signalTick(z, 1)
	if !a.scrambled() || a.pointPressure() != 2 || !a.foldHeld() {
		t.Fatal("missing scram", b.notices, a.field)
	}
	order := gateOrderForTest(0, 16, false)
	w.Command(a.ID, order)
	if a.Action == "spool" || a.Action == "cross" {
		t.Fatal("blocked warp started")
	}
	fireDevice(t, w, a, launchDevice(a, 16))
	if a.foldHeld() || a.coreStrength() != 2 || a.pointPressure() != 2 || !a.scrambled() {
		t.Fatal("unexpected lock")
	}
	if a.Action == "spool" {
		t.Fatal("unauthorized warp")
	}
	w.Command(a.ID, order)
	if a.Action != "spool" {
		t.Fatal("equal", a.Action, a.notices)
	}
	w.Command(b.ID, waveBid(b, 0, &a.ship))
	signalTick(z, 2)
	if !a.foldHeld() || a.pointPressure() != 3 || !a.scrambled() {
		t.Fatal("pressure did not add")
	}
	w.Tick(nil)
	if a.Action == "spool" || a.crossing() {
		t.Fatal("stale command", a.Action)
	}
}

func TestStabilityCombined(t *testing.T) {
	for _, h := range []int{1, 3, 23, 132} {
		w, p, clock := systemHull(t, h)
		mountSystem(t, w, p, 0, 8117)
		mountSystem(t, w, p, 16, 8121)
		w.Command(p.ID, Command{Op: "undock"})
		both := p.PortClock
		fireDevice(t, w, p, launchDevice(p, 16))
		if p.PortClock != both || !p.sheltered() || p.bypassNet() {
			t.Fatal("inadvertent field resistance or loss of protection")
		}
		fireDevice(t, w, p, launchDevice(p, 0))
		if !p.bypassNet() || p.coreStrength() != p.naturalCore()+2 || p.PortClock != both || p.counterPending(17, stabilizerRole) == "" || p.counterPending(16, stabilizerRole) != "" {
			t.Fatal("shared timer", p.systems)
		}
		id := p.ID
		back := screenReload(t, w, clock, 3)
		q := back.registry[id]
		if !q.bypassNet() || q.coreStrength() != p.naturalCore()+2 || q.systems.slots[16].Left != 35 {
			t.Fatal("lost active state")
		}
		back = screenReload(t, back, clock, 7)
		q = back.registry[id]
		if q.coreStrength() != q.naturalCore() || q.systems.slots[16].Cool != 750 || !q.systems.slots[16].Cold || q.bypassNet() != (h == 23) {
			t.Fatal("independent end", h)
		}
		back = screenReload(t, back, clock, 149)
		q = back.registry[id]
		if q.systems.slots[16].Cool != 5 {
			t.Fatal("early recovery")
		}
		steps(back, 5)
		if q.counterPending(17, stabilizerRole) != "" {
			t.Fatal("delayed recovery")
		}
	}
}
