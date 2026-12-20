package sim

import (
	"fmt"
	"math"
	"slices"
	"testing"
)

func TestScreenAssortment(t *testing.T) {
	_, p, _ := shipwright(t, 1)
	for j, measure := range [][5]int{{38, 50, 50, 500, 4}, {32, 50, 60, 650, 4}, {38, 35, 60, 650, 4}, {46, 50, 75, 750, 5}} {
		id := 8117 + j
		a := product(id)
		if a.Role != nullifierRole || a.n("mw") != 1 || a.n("cpu") != measure[0] || a.n("drawGJ") != measure[1] || p.systemLength(a) != measure[2] || p.systemCooldown(a) != measure[3] || a.Flight.Family != 4117 || len(a.Flight.Ships) != 27 || canLoop(a) {
			t.Fatal(id, measure, a)
		}
		var units meterRack
		units[0] = id
		for h := range hullCount {
			v := fittedShip{Hull: h}
			_, why := v.inspectSlots(p.Ranks, p.mind, p, units)
			ok := slices.Contains(a.Flight.Ships, h)
			if (why == "") != ok {
				t.Errorf("equipment %d, hull %d: want %v, got %q", id, h, ok, why)
			}
		}
		v := fittedShip{Hull: 23}
		p.Institute.Points[108] = courseThreshold(108, measure[4]-1)
		if _, why := v.inspectSlots(p.Ranks, p.mind, p, units); why == "" {
			t.Fatal("skill bypass", id, p.subject(108))
		}
		p.Institute.Points[108] = courseThreshold(108, measure[4])
		if _, why := v.inspectSlots(p.Ranks, p.mind, p, units); why != "" {
			t.Fatal("proper skill", id, why)
		}
		p.Institute.Points[108] = courseThreshold(108, 5)
		for _, second := range []int{8117, -8117, 8120, -8120} {
			units[1] = second
			if _, why := v.inspectSlots(p.Ranks, p.mind, p, units); why == "" {
				t.Fatal("stacked screens", units)
			}
		}
	}
}

func TestScreenFitting(t *testing.T) {
	for i, h := range product(8117).Flight.Ships {
		t.Run(fmt.Sprint(h), func(t *testing.T) {
			w, p, _ := systemHull(t, h)
			base, band := p.stats.Receiver, p.hangarLimits().Band
			id := 8117 + i%4
			mountSystem(t, w, p, 0, id)
			b := p.fittedBatteries()
			if b == nil || b.Screen == nil || b.Capacity <= 0 || b.Recharge <= 0 {
				t.Fatal("supply", b, p.cell(0), p.cell(1))
			}
			a := product(id)
			s := b.Screen
			mult, steps, cool := .5, a.n("cycleMS")/TickMS, a.n("recastMS")/TickMS
			if h == 23 {
				mult, steps, cool = .9, steps*2, cool/5
			}
			if s.Advance != (h == 23) || s.Device != id || s.Band != band*.5 || s.Range != adjusted(base.Range, mult) || s.Resolution != adjusted(base.Resolution, mult) || s.Steps != steps || s.Cool != cool || s.Draw != a.n("drawGJ") {
				t.Fatal("readout", base, band, *s)
			}
			doDeck(t, w, p, id, workRequest{Action: "rackOff", Slot: 0})
			if p.bypassNet() || p.stats.Receiver != base || p.hangarLimits().Band != band || p.fittedBatteries().Screen != nil {
				t.Fatal("offline", p.stats.Receiver, base)
			}
			doDeck(t, w, p, id, workRequest{Action: "rackOn", Slot: 0})
			systemsAway(t, w, p, 0, 76)
			r := fireDevice(t, w, p, launchDevice(p, 0))
			if r.Cold || r.Left != steps || r.Cool != cool || r.Repeat || !p.bypassNet() || math.Abs(100.-float64(p.Energy)-p.remainderGJ-100.*float64(s.Draw)/float64(b.Capacity)) > 1e-7 {
				t.Fatal(*r, s, p.Energy, p.remainderGJ)
			}
		})
	}
}

func TestScreenTiming(t *testing.T) {
	for _, h := range []int{1, 3, 5, 20, 23, 79, 208} {
		w, p, _ := systemHull(t, h)
		mountSystem(t, w, p, 0, 8120)
		systemsAway(t, w, p, 0, 66)
		c := launchDevice(p, 0)
		p.Energy = 0
		w.Command(p.ID, c)
		if p.bypassNet() || p.Energy != 0 {
			t.Fatal("free activation")
		}
		p.Energy = 100
		for _, bad := range []func(*Command){
			func(q *Command) { q.Ref-- }, func(q *Command) { q.Origin++ }, func(q *Command) { q.Item++ }, func(q *Command) { q.Slot = 1 },
			func(q *Command) { q.Pulse = 2 }, func(q *Command) { q.Pulse = 3 }, func(q *Command) { q.RunID = 1 }, func(q *Command) { q.Target = "pilot" },
			func(q *Command) { q.Charge = 7700 }, func(q *Command) { q.Note = "start" }, func(q *Command) { q.Mode = "start" }, func(q *Command) { q.Value = 8117 },
		} {
			d := c
			bad(&d)
			w.Command(p.ID, d)
			if p.Energy != 100 || p.bypassNet() {
				t.Fatal("bad command", d)
			}
		}
		run := fireDevice(t, w, p, c)
		n, cool, start := run.Left, run.Cool, p.Energy
		w.Command(p.ID, c)
		cancel := c
		cancel.Pulse, cancel.RunID = 3, run.Key
		w.Command(p.ID, cancel)
		if !p.bypassNet() || p.Energy != start || run.Left != n {
			t.Fatal("replacement")
		}
		steps(w, n-1)
		if run.Left != 1 || !p.bypassNet() {
			t.Fatal("shortened", *run)
		}
		steps(w, 1)
		if p.bypassNet() || !run.Cold || run.Cool != cool {
			t.Fatal("cooldown start", *run)
		}
		steps(w, cool-1)
		w.Command(p.ID, c)
		if run.Cool != 1 || p.bypassNet() {
			t.Fatal("early reactivation", *run)
		}
		steps(w, 1)
		fireDevice(t, w, p, c)
	}
}

func screenReload(t *testing.T, w *World, now *int64, gap int64) *World {
	t.Helper()
	data, shared := w.Checkpoint()
	*now += gap
	back := New()
	back.now, back.millis = w.now, w.millis
	names := map[string]string{}
	for k, p := range w.registry {
		names[k] = p.ship.Name
	}
	if err := back.Restore(shared, names); err != nil {
		t.Fatal(err)
	}
	for k, d := range data {
		if err := back.JoinClient(k, names[k], 0, d, "s3", 143); err != nil {
			t.Fatal(err)
		}
	}
	return back
}

func TestScreenSave(t *testing.T) {
	for _, h := range []int{1, 5, 20, 23, 135} {
		w, p, now := systemHull(t, h)
		mountSystem(t, w, p, 0, 8117)
		systemsAway(t, w, p, 0, 70)
		run := fireDevice(t, w, p, launchDevice(p, 0))
		id := p.ID
		back := screenReload(t, w, now, 5)
		q := back.registry[id]
		if !q.bypassNet() || q.systems.slots[0].Left != run.Left-25 {
			t.Fatal("lost cycle", h, q.controlView(false))
		}
		back = screenReload(t, back, now, int64(run.Left*TickMS/1000))
		back = deckReload(t, back)
		q = back.registry[id]
		if q.bypassNet() || q.systems == nil || q.systems.slots[0].Cool != run.Cool-25 || !q.systems.slots[0].Cold {
			t.Fatal("lost lockout", q.controlView(false))
		}
		q = screenReload(t, back, now, int64(run.Cool*TickMS/1000)).registry[id]
		if q.runningSystems() || q.bypassNet() || q.controlView(false) != nil {
			t.Fatal("stale controller")
		}
	}
}

func TestScreenDeparture(t *testing.T) {
	for _, slot := range []int{0, 16} {
		t.Run(map[int]string{0: "nullifier", 16: "stabilizer"}[slot], func(t *testing.T) {
			for _, under := range []string{"beacon", "gate", "cloak", "after"} {
				t.Run(under, func(t *testing.T) {
					w, p, now := systemHull(t, 3)
					if slot == 0 {
						mountSystem(t, w, p, slot, 8119)
					} else {
						mountSystem(t, w, p, slot, 8128)
					}
					if under == "cloak" || under == "after" {
						mountSystem(t, w, p, 2, 7117)
					}
					w.Command(p.ID, Command{Op: "undock"})
					switch under {
					case "beacon":
						p.guardJump(*now)
						if p.Engine.Grace <= *now {
							t.Fatal("missing grace", p.Engine.Grace)
						}
					case "gate":
						id := p.sector
						w.shiftRealm(p, mouth{id, gateGrid(id, geo.Stars[id].Links[0])}, 10)
						p.grid.receive(p)
					case "cloak", "after":
						standAt(p, 65)
						if under == "cloak" {
							sounding(t, w, p, shadowOn, true)
						}
					}
					arrival, grace := p.entry, p.Engine.Grace
					fireDevice(t, w, p, launchDevice(p, slot))
					if under == "after" {
						sounding(t, w, p, shadowOn, true)
					}
					if p.entry != arrival || p.Engine.Grace != grace || under == "gate" && !p.receiving() || under == "cloak" && !p.veiled() {
						t.Fatal("unmasked by cycle", p.entry, arrival, p.Engine.Grace, grace, p.Optics, p.notices)
					}
					steps(w, 3)
					if p.bypassNet() != (slot == 0) || (p.coreStrength() == p.naturalCore()+2) != (slot == 16) || under == "beacon" && !p.sheltered() || under != "beacon" && !p.masked() {
						t.Fatal("lost screen", p.Optics, p.entry)
					}
				})
			}
		})
	}
}

func screenTrial(t *testing.T, w *World, clock *int64, h int) (*pilot, *pilot, *stead) {
	t.Helper()
	a, b, _, x := fieldExercise(t, w, clock)
	b.grid.dock(b)
	b.Institute = a.Institute.copy()
	b.Ranks = a.Ranks
	b.Credits = 100_000_000
	b.deliverHull(h)
	w.Command(b.ID, Command{Op: "board", Item: h})
	if b.Active != h {
		t.Fatal("board", h, b.notices)
	}
	b.setEquipment(fittedShip{Hull: h, Core: b.Fit})
	b.setStats()
	b.restore()
	return a, b, x
}

func TestScreenPassage(t *testing.T) {
	for _, use := range []string{"in-time", "late", "escape", "local", "short"} {
		t.Run(use, func(t *testing.T) {
			w := New()
			clock := justiceClock(w)
			_, p, x := screenTrial(t, w, clock, 20)
			mountSystem(t, w, p, 0, 8117)
			back := deckReload(t, w)
			p = back.registry[p.ID]
			w = back
			w.Command(p.ID, Command{Op: "undock"})
			way := x.Way
			goTo := gateOrderForTest(1090, geo.Stars[1090].Links[0], false)
			local := use == "local" || use == "short"
			if use == "escape" {
				w.placeInRealm(p, mouth{1090, way}, x.plotCenter().add(axis3{1, 1, 1}))
				steps(w, 6)
				goTo = Command{Op: "transferOrbit", Origin: 1091, Item: way, Value: 0}
				w.Command(p.ID, goTo)
				if p.Action == "spool" || !p.grid.insideNet(p, *clock) {
					t.Fatal("field bypassed", p.Action, p.notices)
				}
			} else if local {
				// Fly on a chord through the physical source. Start 202 km
				// upstream, so a queued sublight command cannot pass this test.
				g := radialAnchor(1090, way)
				goal := flightCenter(&g)
				w.placeInRealm(p, mouth{1090, way}, goal.add(x.plotCenter().sub(goal).direction().mul(202)))
				goTo = Command{Op: "slip", Origin: 1091, Item: way, Target: p.grid.gate.ID}
			}
			early := use != "late" && use != "short"
			cmd := launchDevice(p, 0)
			if early {
				run := fireDevice(t, w, p, cmd)
				if use == "escape" {
					v := p.grid.readNet(p, *clock)
					if p.grid.insideNet(p, *clock) || !v.Immune || v.Source == "" {
						t.Fatal("pass", v, p.notices)
					}
					p.field = &signalField{points: p.coreStrength() + 1}
					w.Command(p.ID, goTo)
					if p.Action == "spool" || !p.foldHeld() {
						t.Fatal("targeted disruption was bypassed")
					}
					p.field = nil
				}
				steps(w, run.Left-1)
			}
			w.Command(p.ID, goTo)
			if p.Action != "spool" && !local || p.Action != "align" && local || p.approachNet.screened != early || p.grid.readNet(p, *clock).Screened != early {
				t.Fatal(p.Action, p.notices, p.approachNet)
			}
			if !early {
				start := p.Energy
				w.Command(p.ID, cmd)
				if p.bypassNet() || p.Energy != start {
					t.Fatal("altered accepted route")
				}
			}
			for i := 0; i < 700 && (p.Action == "spool" || p.Action == "align"); i++ {
				steps(w, 1)
			}
			f := p.Inbound
			if f == nil || p.Action != "cross" && !local || p.Action != "slip" && local || f.Screened != early || p.bypassNet() || (f.Intercept == nil) != early {
				t.Fatal(p.Action, p.notices, f)
			}
			if local {
				steps(w, f.Ticks)
			} else {
				expect := way
				if use == "escape" {
					expect = 0
				}
				finishAtExit(t, w, p, expect)
			}
			if p.grid.insideNet(p, *clock) == early {
				t.Fatal("wrong exit", p.position(), p.Action, p.notices)
			}
		})
	}
}

func TestScreenLockout(t *testing.T) {
	w, p, clock := systemHull(t, 1)
	mountSystem(t, w, p, 0, 8117)
	systemsAway(t, w, p, 0, 56)
	fireDevice(t, w, p, launchDevice(p, 0))
	for _, change := range []func(*runRecord){
		func(q *runRecord) { q.Key = 0 }, func(q *runRecord) { q.Length-- }, func(q *runRecord) { q.Left = 0 }, func(q *runRecord) { q.Cool-- },
		func(q *runRecord) { q.Delay++ }, func(q *runRecord) { q.Charge = 2 }, func(q *runRecord) { q.System = 1 }, func(q *runRecord) { q.Target = "pilot" },
	} {
		v := p.controlView(true)
		change(&v.Runs[0])
		blank := pilot{}
		blank.Active, blank.stats, blank.Equipment = p.Active, p.stats, p.Equipment
		if blank.resumeSystems(v, w.gateTime()) {
			t.Fatal("invalid saved controller", v)
		}
	}
	p.grid.dock(p)
	if p.bypassNet() {
		t.Fatal("kept effect in dock")
	}
	doDeck(t, w, p, 8117, workRequest{Action: "rackLeave", Slot: 0})
	mountSystem(t, w, p, 1, 8119)
	p.deliverHull(20)
	w.Command(p.ID, Command{Op: "board", Item: 20})
	if p.Active != 20 || len(p.standby) != 1 || p.systems != nil {
		t.Fatal("bad ship change", p.Active, p.notices)
	}
	w = screenReload(t, w, clock, 12)
	p = w.registry[p.ID]
	w.Command(p.ID, Command{Op: "board", Item: 1})
	systemsAway(t, w, p, 0, 80)
	if p.Active != 1 || p.counterPending(1, nullifierRole) == "" {
		t.Fatal("fleet switch cleared cooldown", p.Active, p.notices)
	}
	w.Command(p.ID, launchDevice(p, 1))
	if p.bypassNet() {
		t.Fatal("slot swap bypass")
	}
	steps(w, 490)
	fireDevice(t, w, p, launchDevice(p, 1))
}
