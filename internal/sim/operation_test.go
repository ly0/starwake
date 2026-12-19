package sim

import (
	"encoding/json"
	"fmt"
	"testing"
)

func orderOperation(t *testing.T, w *World, p *pilot, c Command) operationBoard {
	t.Helper()
	c.Op = "operations"
	c.Origin = p.sector + 1
	c.Item = p.grid.info.Orbit
	c.Slot = p.Active
	var q operationBoard
	raw := w.Command(p.ID, c)
	if e := json.Unmarshal(raw, &q); e != nil || q.Type != "operations" || q.Way != c.Item || len(q.Rows) != len(operationPlans)-1 {
		t.Fatalf("board: %v %d %s", e, len(q.Rows), q.Type)
	}
	return q
}
func runOrder(t *testing.T, w *World, p *pilot, c Command) operationBoard {
	t.Helper()
	q := orderOperation(t, w, p, c)
	if q.Message != "" || q.Done != c.Mode {
		t.Fatalf("failed %s #%d in %d: %q %v", c.Mode, c.Value, p.sector, q.Message, p.notices)
	}
	return q
}
func rejectOrder(t *testing.T, w *World, p *pilot, c Command) {
	t.Helper()
	q := orderOperation(t, w, p, c)
	if q.Message == "" || q.Done != "" {
		t.Fatalf("unexpectedly accepted %+v", c)
	}
}
func operationStart(t *testing.T, w *World, p *pilot, plan int) *operationGrid {
	t.Helper()
	q := runOrder(t, w, p, Command{Mode: "list"})
	a := planFor(plan)
	r := q.Rows[plan-1]
	if a.solo() && r.Ref == 0 {
		q = runOrder(t, w, p, Command{Mode: "accept", Value: plan})
		r = q.Rows[plan-1]
		if r.Ref <= 0 || q.Journal.Ticket.ID != r.Ref {
			t.Fatal("no contract")
		}
	}
	if p.Docked {
		w.Command(p.ID, Command{Op: "undock"})
	}
	mode := "launch"
	if a.combatLink() && r.Ref == 0 {
		mode = "deploy"
	}
	q = runOrder(t, w, p, Command{Mode: mode, Value: plan, Ref: r.Ref, RunID: q.Front.ID, Price: q.Price})
	if p.Action != "spool" {
		t.Fatal("warp order bypass", p.Action)
	}
	way := q.Rows[plan-1].Way
	for n := 0; n < 2500 && p.grid.info.Orbit != way; n++ {
		w.Tick(nil)
	}
	if way == 0 || p.grid.info.Orbit != way {
		t.Fatalf("no destination %d, at %d, %s, %v", way, p.grid.info.Orbit, p.Action, p.notices)
	}
	for n := 0; n < 26 && (p.grid.battle == nil || p.grid.battle.record.Wave == 0); n++ {
		w.Tick(nil)
	}
	g := p.grid.battle
	if g == nil || g.record.Plan != plan || g.record.Start == 0 || !a.combatLink() && g.record.Wave == 0 {
		t.Fatalf("did not start %d at %d %s %v", plan, way, p.Action, p.notices)
	}
	q = runOrder(t, w, p, Command{Mode: "list"})
	if q.Local == nil || q.Local.Plan != plan || q.Local.ID != r.Ref && r.Ref != 0 {
		t.Fatal("mismatched local operation")
	}
	return g
}
func TestOperationBriefingAndWarp(t *testing.T) {
	for i := 1; i < len(operationPlans); i++ {
		t.Run(fmt.Sprint(i), func(t *testing.T) {
			a := planFor(i)
			w, p, now := shipwright(t, opTestStar(a, 240))
			p.ServiceLog.Trust = 800
			if a.siege() && i > opAdvance {
				w.hub.Fronts = map[int]*operationFront{geo.Stars[p.sector].Group: {ID: w.hub.next(), Began: *now, Until: *now + 86400, Cleared: i - opAdvance}}
			}
			if a.combatLink() {
				p.deliverHull(156)
				w.Command(p.ID, Command{Op: "board", Item: 156})
				if p.Active != 156 {
					t.Fatal("board", p.notices)
				}
			}
			before := w.hub.Serial
			q := runOrder(t, w, p, Command{Mode: "list"})
			if before != w.hub.Serial || len(w.hub.Battles) != 0 || q.Rows[i-1].Contact == "" || q.Rows[i-1].Name == "" {
				t.Fatal("board has side effects")
			}
			g := operationStart(t, w, p, i)
			if g.raid.Remaining != len(g.raid.units)-g.counts("cargo")-g.counts("clear") || g.raid.Objective.Plan != i || len(g.raid.Objective.Marks) == 0 {
				t.Fatal("unreachable objective")
			}
			if w.hub.Battles[g.record.key()] == g.record {
				t.Fatal("aliased grid")
			}
			w = deckReload(t, w)
			p = w.registry[p.ID]
			w.Tick(nil)
			if p.grid.battle == nil || p.grid.battle == g || p.grid.battle.record.ID != g.record.ID || len(p.grid.battle.raid.units) != len(g.raid.units) {
				t.Fatal("encounter lost on restore")
			}
		})
	}
}

func opNear(p *pilot, e *Entity) {
	p.stop()
	p.rest()
	p.ship.X, p.ship.Y, p.ship.Z = e.X+e.rim()+p.ship.rim()+.3, e.Y, e.Z
}
func opResolve(t *testing.T, w *World, p *pilot, e *Entity) {
	t.Helper()
	if p.grid.hasFix(p, e) {
		return
	}
	w.Command(p.ID, Command{Op: "lock", Target: e.ID, Origin: p.sector + 1, Item: p.grid.info.Orbit})
	if p.grid.hasFix(p, e) {
		t.Fatal("instant lock")
	}
	for n := 0; n < 300 && !p.grid.hasFix(p, e); n++ {
		w.Tick(nil)
	}
	if !p.grid.hasFix(p, e) {
		t.Fatal("no lock", e.Name, p.notices)
	}
}
func opFire(z *sector, p *pilot, g *operationGrid) {
	for _, u := range g.raid.units {
		if u.HP > 0 && !u.Immortal && u.Kind != "trader" {
			z.hitInvader(p, &u.Entity, 100000)
		}
	}
}
func opTask(g *operationGrid, mode string, e *Entity) Command {
	return Command{Mode: mode, Target: e.ID, Value: g.record.Plan, Ref: g.record.ID}
}
func opTurn(t *testing.T, w *World, p *pilot, tm *int64, plan int) *operationRecord {
	t.Helper()
	g := operationStart(t, w, p, plan)
	v := g.record
	z := p.grid
	safe := v.Allied
	for n := 0; n < 4400 && v.Finish == 0; n++ {
		if n%5 == 0 {
			*tm++
		}
		if v.Plan == opAnalysis && v.Linked == 0 {
			opNear(p, g.ally)
			*tm = v.Start + 60
			runOrder(t, w, p, opTask(g, "link", g.ally))
			*tm += opContactSeconds
		}
		if v.plan().Rule == "hack" && v.Window == 0 {
			for j, e := range g.relays {
				opNear(p, e)
				opResolve(t, w, p, e)
				for v.Codes[j] < 3 {
					*tm++
					c := opTask(g, "decode", e)
					c.Pulse = v.Errors*4 + v.Codes[j] + 1
					c.Lane = v.commandPulse(j)
					runOrder(t, w, p, c)
				}
			}
		}
		opFire(z, p, g)
		if v.plan().coastal() && n%5 == 0 {
			workOpPilot(t, w, p, g, *tm)
		}
		if v.mine() {
			for j := range z.rocks {
				rock := &z.rocks[j].Entity
				if rock.HP > 0 {
					opNear(p, rock)
					w.Command(p.ID, Command{Op: "mine", Target: rock.ID})
					for k := 0; k < 140 && rock.HP > 0; k++ {
						w.Tick(nil)
					}
					if rock.HP > 0 {
						t.Fatalf("mining order rejected: %d hp %d capacity %d %v", j, rock.HP, p.Capacity, p.notices)
					}
				}
			}
		}
		for _, e := range g.crates {
			if e != nil {
				opNear(p, e)
				runOrder(t, w, p, opTask(g, "load", e))
			}
		}
		if v.Picked > v.Delivered {
			opNear(p, g.ally)
			runOrder(t, w, p, opTask(g, "deliver", g.ally))
		}
		if v.plan().Rule == "charge" && v.Energy < 100 && v.Crew[p.ID].Cool <= *tm {
			opNear(p, g.ally)
			opResolve(t, w, p, g.ally)
			runOrder(t, w, p, opTask(g, "charge", g.ally))
		}
		w.Tick(nil)
	}
	if v.Finish == 0 || !successReceipt(p, v) {
		t.Fatalf("failed plan %d: %d, %q, wave=%d, escorts %d -> %d, points=%v, pilot=%s, HP %d, ticket=%+v, receipt=%+v", plan, v.Finish, v.Outcome, v.Wave, safe, v.Allied, v.Crew[p.ID], p.Action, p.Hull, p.ServiceLog.Ticket, p.ServiceLog.History[0])
	}
	return v
}
func successReceipt(p *pilot, v *operationRecord) bool {
	if v.plan().solo() {
		return p.ServiceLog.Ticket.Complete > 0
	}
	r := p.ServiceLog.History[0]
	return r.ID == v.ID && r.Income > 0
}

// Walk every script through its success path. Incoming damage is synthetic
// to isolate wave scripts. Extraction, locks, flight and receipts use the
// same commands as the browser. The next test also flies the starter guns.
func TestOperationEveryOutcome(t *testing.T) {
	for i := 1; i < len(operationPlans); i++ {
		t.Run(fmt.Sprint(i), func(t *testing.T) {
			a := planFor(i)
			w, p, now := shipwright(t, opTestStar(a, 240))
			p.ServiceLog.Trust = 800
			if a.siege() && i > opAdvance {
				w.hub.Fronts = map[int]*operationFront{geo.Stars[p.sector].Group: {ID: w.hub.next(), Began: *now, Until: *now + 86400, Cleared: i - opAdvance}}
			}
			if a.combatLink() {
				p.deliverHull(156)
				w.Command(p.ID, Command{Op: "board", Item: 156})
			}
			if i == opDrives {
				opReclaimer(t, w, p)
			}
			before := p.Credits
			v := opTurn(t, w, p, now, i)
			expected := before + a.Pay + a.premium(v.Star, *now, v)
			if a.solo() {
				expected = before
			}
			if a.combatLink() {
				expected -= opContactPrice
			}
			if p.Credits != expected {
				t.Fatal("settlement", p.Credits, expected, p.notices)
			}
			if v.Finish == 0 || v.Finish > w.now() || len(w.hub.Battles[v.key()].Forces) != 0 {
				t.Fatal("unclosed action")
			}
			z := p.grid
			for j := range 22 {
				z.tickOperation(uint64(j))
			}
			w = deckReload(t, w)
			p = w.registry[p.ID]
			steps(w, 3)
			if p.Credits != expected || p.grid.battle == nil || p.grid.battle.record.Finish != v.Finish {
				t.Fatal("replay")
			}
			*now += 61
			steps(w, 1)
			if p.grid.battle != nil || p.grid.space.raid != nil || p.grid.riftBeacon != nil {
				t.Fatal("cleanup")
			}
		})
	}
}
func TestOperationStarterBallistics(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := onSurvey(t, w, "starter", 1, 0)
	before := p.Credits
	g := operationStart(t, w, p, opPatrol)
	v := g.record
	first := &g.raid.units[0].Entity
	w.Command(p.ID, Command{Op: "attack", Target: first.ID})
	if p.grid.hasFix(p, first) {
		t.Fatal("instant lock")
	}
	initial := first.HP + first.Shield
	for j := 0; j < 1450 && v.Finish == 0 && p.grid.battle == g; j++ {
		if j%5 == 0 {
			*now++
		}
		if p.Fire == "" && len(g.raid.units) > 0 {
			w.Command(p.ID, Command{Op: "attack", Target: g.raid.units[0].ID})
		}
		w.Tick(nil)
	}
	if first.HP+first.Shield >= initial || !successReceipt(p, v) || p.Credits != before+planFor(opPatrol).Pay {
		t.Fatalf("starter combat: %d -> %d, wave %d first %+v, hp=%d, action=%s, flags %v, points %+v notices %v", before, p.Credits, v.Wave, first, p.Hull, p.Action, p.Law, v.Crew, p.notices)
	}
}

func TestOperationEquipmentLogistics(t *testing.T) {
	for _, id := range []int{7639, 7640, 7641, 7642} {
		t.Run(fmt.Sprint(id), func(t *testing.T) {
			w, p, _ := systemHull(t, 152)
			mountSystem(t, w, p, 0, id)
			g := operationStart(t, w, p, opTransfer)
			z := p.grid
			opFire(z, p, g)
			opNear(p, g.ally)
			c := Command{Op: "systemCycle", Origin: p.sector + 1, Item: z.info.Orbit, Ref: p.Equipment.Order, Slot: 0, Value: id, Pulse: 1, Target: g.ally.ID}
			e := p.Energy
			w.Command(p.ID, c)
			if p.Energy != e || p.runningSystems() {
				t.Fatal("unlocked debit")
			}
			opResolve(t, w, p, g.ally)
			if id == 7642 {
				g.record.Energy = 100
			}
			e = p.Energy
			w.Command(p.ID, c)
			if p.Energy != e || p.runningSystems() {
				t.Fatal("full target debit")
			}
			g.record.Energy = 0
			g.ally.HP = 317
			p.ship.X += 150
			w.Command(p.ID, c)
			if p.Energy != e || p.runningSystems() {
				t.Fatal("out of range debit")
			}
			opNear(p, g.ally)
			var out systemsBoard
			if err := json.Unmarshal(w.Command(p.ID, Command{Op: "systemReadings", Target: g.ally.ID}), &out); err != nil || len(out.Slots) != 1 || out.Slots[0].Service == nil || out.Slots[0].Service.Applied <= 0 || out.Aid != "" {
				t.Fatalf("missing projection %v %+v", err, out)
			}
			spent := p.Energy
			w.Command(p.ID, c)
			if p.Energy >= spent || !p.runningSystems() {
				t.Fatal("wrong capacitor or no cycle", p.notices)
			}
			later := id == 7640 || id == 7641
			if later && g.ally.HP != 317 {
				t.Fatal("effect bypassed cycle")
			}
			steps(w, p.systemLength(product(id)))
			if id == 7642 {
				if g.record.Energy <= 0 || g.record.Crew[p.ID].Duties <= 0 {
					t.Fatal("no transfer")
				}
			} else if g.ally.HP <= 317 || g.record.Crew[p.ID].Logistics != g.ally.HP-317 {
				t.Fatal("repair counted incorrectly", g.ally.HP, g.record.Crew[p.ID])
			}
		})
	}
}
func TestOperationNoDuplicatePayout(t *testing.T) {
	w := New()
	now := justiceClock(w)
	a := onSurvey(t, w, "alfa", 240, 0)
	b := onSurvey(t, w, "bravo", 240, 0)
	obs := onSurvey(t, w, "observ", 240, 0)
	stale := runOrder(t, w, b, Command{Mode: "list"})
	g := operationStart(t, w, a, opPatrol)
	rejectOrder(t, w, b, Command{Mode: "launch", Value: opPatrol, Ref: stale.Rows[0].Ref})
	if operationStart(t, w, b, opPatrol) != g || operationStart(t, w, obs, opPatrol) != g {
		t.Fatal("forked site")
	}
	z := a.grid
	frozen := w.Capture()
	v := g.record
	archive := w.hub.Battles[v.key()]
	if len(archive.Forces) != 1 {
		t.Fatal("unexpected wave")
	}
	oldHP := archive.Forces[0].HP
	for _, p := range []*pilot{a, b, obs} {
		opNear(p, &g.raid.source.Entity)
	}
	x := &g.raid.units[0].Entity
	z.hitInvader(a, x, 14)
	z.support(b, a, 14)
	w.Tick(nil)
	if archive.Forces[0].HP != oldHP || archive.Crew[a.ID].Points != 0 || archive.Crew[b.ID].Points != 0 || frozen == nil {
		t.Fatal("capture changed")
	}
	if g.record.Crew[b.ID].Logistics != 14 {
		t.Fatal("repair credit")
	}
	original := a.Credits
	for k := 0; k < 80 && g.record.Finish == 0; k++ {
		opFire(z, a, g)
		w.Tick(nil)
	}
	if a.Credits != original+2400 || b.Credits != a.Credits || obs.Credits != original {
		t.Fatal("incorrect budget", a.Credits, b.Credits, obs.Credits, v.Outcome)
	}
	g.settle(z, &w.hub, *now, true, "")
	if a.Credits != original+2400 {
		t.Fatal("duplicate payment")
	}
	if b.ServiceLog.Won[0] != 1 || a.Equipment.Loyalty[3] != 4 || obs.Equipment.Loyalty[3] != 0 {
		t.Fatal("wrong LP")
	}
	q := runOrder(t, w, obs, Command{Mode: "list"})
	if !q.Settled || q.Pending == "" || q.Receipt.ID != 0 || q.Personal.Points != 0 || q.Local.Points != 0 {
		t.Fatal("credit leak")
	}
	winner := runOrder(t, w, a, Command{Mode: "list"})
	if !winner.Settled || winner.Receipt.Income != 2400 || winner.Receipt.LP != 4 || winner.Receipt.Points != winner.Personal.Points || winner.Pending != "" {
		t.Fatal("payout missing", winner.operationAccount)
	}
}
func TestOperationHackWindowAndBacklash(t *testing.T) {
	w, p, tm := shipwright(t, 240)
	g := operationStart(t, w, p, opCode)
	z, v := p.grid, g.record
	opFire(z, p, g)
	var core *Entity
	for _, u := range g.raid.units {
		if g.meta[&u.Entity].Role == "core" {
			core = &u.Entity
		}
	}
	if core == nil || !core.Immortal || z.canAttack(p, core) {
		t.Fatal("protected core")
	}
	z.hitInvader(p, core, 1000000)
	if core.HP != core.MaxHP {
		t.Fatal("shield bypass")
	}
	for j, e := range g.relays {
		opNear(p, e)
		c := opTask(g, "decode", e)
		c.Pulse = v.Errors*4 + v.Codes[j] + 1
		c.Lane = v.commandPulse(j)
		rejectOrder(t, w, p, c)
		opResolve(t, w, p, e)
		if j == 0 {
			c.Lane = c.Lane%3 + 1
			runOrder(t, w, p, c)
			if v.Errors != 1 || g.counts("light") == 0 {
				t.Fatal("no backlash")
			}
			rejectOrder(t, w, p, c)
			opFire(z, p, g)
		}
		for v.Codes[j] < 3 {
			*tm++
			c.Lane, c.Pulse = v.commandPulse(j), v.Errors*4+v.Codes[j]+1
			runOrder(t, w, p, c)
			rejectOrder(t, w, p, c)
		}
	}
	if v.Window != 300 || core.Immortal || !z.canAttack(p, core) {
		t.Fatal("window inactive")
	}
	steps(w, 299)
	if v.Window != 1 || core.Immortal {
		t.Fatal("early expiry", v.Window)
	}
	steps(w, 1)
	if v.Window != 0 || v.Codes != [2]int{} || !core.Immortal {
		t.Fatal("no rearm")
	}
}
func TestOperationAnalysisRestrictions(t *testing.T) {
	w, p, tm := shipwright(t, 240)
	q := runOrder(t, w, p, Command{Mode: "list"})
	if q.Charges != 3 || q.Price != opContactPrice || q.Rows[opAnalysis-1].Need == "" {
		t.Fatal("starter restrictions")
	}
	p.deliverHull(156)
	w.Command(p.ID, Command{Op: "board", Item: 156})
	w.Command(p.ID, Command{Op: "undock"})
	before := p.Credits
	rejectOrder(t, w, p, Command{Mode: "deploy", Value: opAnalysis, Price: 0})
	if p.Credits != before {
		t.Fatal("unexpected debit")
	}
	g := operationStart(t, w, p, opAnalysis)
	v, z := g.record, p.grid
	if p.Credits != before-opContactPrice {
		t.Fatal("price")
	}
	opNear(p, g.ally)
	c := opTask(g, "link", g.ally)
	rejectOrder(t, w, p, c)
	*tm += 60
	p.velocityAt(axis3{x: .002})
	rejectOrder(t, w, p, c)
	p.rest()
	f := runOrder(t, w, p, c)
	if f.Local == nil || !f.Local.Keyed || f.Local.Contact != 300 || f.Local.Count != 0 {
		t.Fatal("connection not acknowledged")
	}
	if f.Charges != 2 || v.Linked != *tm || p.RelayKey.Fixed != *tm+300 || w.hub.Airwaves[240].Drift != *tm+quietSpan/12 {
		t.Fatal("key or noise")
	}
	rejectOrder(t, w, p, c)
	w.Command(p.ID, Command{Op: "move", X: 34})
	if p.Action != "idle" || z.departSignal(p, 0, 0) {
		t.Fatal("escaped analysis lock")
	}
	*tm += 239
	steps(w, 2)
	if q := g.goal(p, *tm); !q.Keyed || q.Contact != 61 || q.Count != 239 {
		t.Fatal("lock time must include release window")
	}
	if v.Scan != 0 || v.Finish != 0 {
		t.Fatal("premature scan")
	}
	*tm++
	steps(w, 62)
	if v.Scan != 60 || v.Wave != 1 || !g.jamming() {
		t.Fatal("incorrect pause", v.Scan, v.Wave)
	}
	w2 := deckReload(t, w)
	p2 := w2.registry[p.ID]
	steps(w2, 16)
	if !p2.fastening(*tm) || p2.grid.battle.record.Scan != v.Scan {
		t.Fatal("lost lock or scan pause")
	}
	*tm += 60
	if p.fastening(*tm) {
		t.Fatal("immobilization overran")
	}
	*tm += fullRecovery / 3
	if p.operationCharges(*tm) != 3 {
		t.Fatal("no recovery")
	}
}
func TestOperationDeliveryAndStanding(t *testing.T) {
	w, p, tm := shipwright(t, 240)
	rejectOrder(t, w, p, Command{Mode: "accept", Value: opRescueContract})
	before := p.Credits
	v := opTurn(t, w, p, tm, opScoutContract)
	if p.Credits != before || p.ServiceLog.Trust != 0 {
		t.Fatal("premature agent reward")
	}
	c := Command{Mode: "return", Value: v.Plan, Ref: v.ID}
	rejectOrder(t, w, p, c)
	if !p.grid.departSignal(p, 0, 0) {
		t.Fatal("unable to return", p.notices)
	}
	for n := 0; n < 2500 && p.grid.info.Orbit != 0; n++ {
		w.Tick(nil)
	}
	if p.grid.info.Orbit != 0 {
		t.Fatal("return overdue")
	}
	p.grid.dock(p)
	*tm += 20
	runOrder(t, w, p, c)
	rejectOrder(t, w, p, c)
	if p.Credits != before+7875 || p.ServiceLog.Trust != 64 || p.ServiceLog.Won[1] != 1 || p.Equipment.Loyalty[3] != 14 {
		t.Fatal("agent bonus", p.Credits-before, p.ServiceLog.Trust, p.Equipment.Loyalty)
	}
	q := runOrder(t, w, p, Command{Mode: "accept", Value: opScoutContract})
	tkt := q.Journal.Ticket
	c = Command{Mode: "cancel", Ref: tkt.ID, Value: tkt.Plan}
	rejectOrder(t, w, p, c)
	c.Price = 1
	runOrder(t, w, p, c)
	rejectOrder(t, w, p, c)
	if p.ServiceLog.Lost != 1 || p.ServiceLog.Trust >= 64 {
		t.Fatal("abandonment")
	}
}
func TestOperationFrontTravelAndEscrow(t *testing.T) {
	var stash int
	w, p, tm := shipwright(t, 240)
	group := geo.Stars[p.sector].Group
	var star int
	for _, x := range geo.Groups[group].Members {
		if x != p.sector && !schoolSpace(x) {
			star = x
			break
		}
	}
	helper := onSurvey(t, w, "remote", star, 0)
	crew := []*pilot{p, helper}
	for n := range 5 {
		pilot := crew[n%2]
		q := runOrder(t, w, pilot, Command{Mode: "list"})
		if q.Front.Cleared != n {
			t.Fatal("cross-system", star, n, q.Front)
		}
		v := opTurn(t, w, pilot, tm, opAdvance+n)
		if v.Front == 0 || w.hub.Fronts[group].Cleared != n+1 {
			t.Fatal("missing front")
		}
		if pilot == p {
			stash += v.plan().LP
		}
		if n < 4 && len(w.hub.Awards) > 0 {
			t.Fatal("premature award")
		}
	}
	if w.hub.Awards[p.ID] != stash || p.Equipment.Loyalty[0] != 0 || len(w.hub.Fronts[group].Escrow) > 0 {
		t.Fatal("incorrect reserve", w.hub.Awards)
	}
	w = deckReload(t, w)
	p = w.registry[p.ID]
	c := Command{Mode: "cash", Ref: int64(stash)}
	runOrder(t, w, p, c)
	rejectOrder(t, w, p, c)
	if p.Equipment.Loyalty[0] != stash || len(w.hub.Awards) != 1 {
		t.Fatal("redemption applied twice")
	}
}
