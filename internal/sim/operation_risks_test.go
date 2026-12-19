package sim

import (
	"encoding/json"
	"strings"
	"sync"
	"testing"
)

func TestOperationLossInFlight(t *testing.T) {
	for _, caseOf := range []struct {
		plan   int
		expect string
	}{{opAid, "被击毁"}, {opFreight, "逃离"}, {opRescueContract, "被击毁"}} {
		t.Run(planFor(caseOf.plan).Name, func(t *testing.T) {
			w, p, now := shipwright(t, 240)
			p.ServiceLog.Trust = 800
			g := operationStart(t, w, p, caseOf.plan)
			v := g.record
			before := p.Credits
			// Leave the escort unprotected without taking control of any NPC.
			p.stop()
			p.rest()
			p.ship.X, p.ship.Y, p.ship.Z = 55, -51, 29
			for frame := 0; frame < 4100 && v.Finish == 0; frame++ {
				if frame%5 == 0 {
					*now++
				}
				w.Tick(nil)
			}
			if v.Finish == 0 || !strings.Contains(v.Outcome, caseOf.expect) || p.Credits != before || !strings.HasPrefix(v.Outcome, "行动失败") {
				t.Fatalf("outcome=%q trigger=%d tick=%d wave=%d ally=%d balance=%d pilot grid=%d", v.Outcome, v.Trigger, v.Elapsed, v.Wave, v.Allied, p.Credits-before, p.grid.info.Orbit)
			}
			if v.plan().solo() && (p.ServiceLog.Ticket.Failed == 0 || p.ServiceLog.Lost != 1) {
				t.Fatal("no failed contract")
			}
			beforeLog := p.ServiceLog
			for n := 0; n < 12; n++ {
				w.Tick(nil)
			}
			if beforeLog != p.ServiceLog || p.Credits != before {
				t.Fatal("failure replayed")
			}
		})
	}
}
func TestOperationExpiryAndForgedOrders(t *testing.T) {
	w, p, now := shipwright(t, 240)
	before := p.Credits
	a := opScoutContract
	good := Command{Op: "operations", Origin: p.sector + 1, Item: p.grid.info.Orbit, Slot: p.Active, Mode: "accept", Value: a}
	for _, mutate := range []func(*Command){
		func(c *Command) { c.Slot++ }, func(c *Command) { c.Origin-- }, func(c *Command) { c.Item++ },
		func(c *Command) { c.Value = -1 }, func(c *Command) { c.Value = len(operationPlans) }, func(c *Command) { c.Mode = "award" },
		func(c *Command) { c.Value = opSiegeContract },
	} {
		bad := good
		mutate(&bad)
		var board operationBoard
		if err := json.Unmarshal(w.Command(p.ID, bad), &board); err != nil || board.Done != "" || board.Message == "" || p.ServiceLog.Ticket.ID != 0 {
			t.Fatal("invalid mutation", bad.Mode, bad.Value, bad.Origin, bad.Item, bad.Slot, err)
		}
	}
	v := operationStart(t, w, p, a).record
	saved := p.ServiceLog.Ticket
	*now = v.Limit
	w.Tick(nil)
	if v.Finish == 0 || p.Credits != before || !strings.Contains(v.Outcome, "超过行动期限") || p.ServiceLog.Lost != 1 {
		t.Fatalf("expired field state %q %+v", v.Outcome, p.ServiceLog)
	}
	failTrust := p.ServiceLog.Trust
	*now = saved.Due + 1
	for i := 0; i < 2; i++ {
		rejectOrder(t, w, p, Command{Mode: "return", Value: a, Ref: saved.ID})
	}
	if p.ServiceLog.Ticket.ID != 0 || p.ServiceLog.Lost != 1 || failTrust != p.ServiceLog.Trust || p.Credits != before {
		t.Fatal("repeated expiration")
	}
}
func TestOperationAtomicSalvage(t *testing.T) {
	w := New()
	justiceClock(w)
	a, b := onSurvey(t, w, "weight", 240, 0), onSurvey(t, w, "balance", 240, 0)
	g := operationStart(t, w, a, opFreight)
	if operationStart(t, w, b, opFreight) != g {
		t.Fatal("split intercept")
	}
	opFire(a.grid, a, g)
	w.Tick(nil)
	var box *Entity
	for _, e := range g.crates {
		if e != nil {
			box = e
			break
		}
	}
	if box == nil {
		t.Fatal("no freight after carrier destruction")
	}
	units := box.Units
	item, _ := g.record.freight()
	pilots := []*pilot{a, b}
	before := a.available(item) + b.available(item)
	for _, p := range pilots {
		opNear(p, box)
		if p.room() < units {
			t.Fatal("fixture full")
		}
	}
	command := opTask(g, "load", box)
	command.Op = "operations"
	command.Origin = a.sector + 1
	command.Item = a.grid.info.Orbit
	data := make([][]byte, 16)
	gate := make(chan struct{})
	var group sync.WaitGroup
	for i := range data {
		p := pilots[i%2]
		c := command
		c.Slot = p.Active
		group.Add(1)
		go func() { defer group.Done(); <-gate; data[i] = w.Command(p.ID, c) }()
	}
	close(gate)
	group.Wait()
	accepted := 0
	for _, raw := range data {
		var m operationBoard
		if err := json.Unmarshal(raw, &m); err != nil {
			t.Fatal(err)
		}
		if m.Done == "load" {
			accepted++
		} else if m.Message == "" {
			t.Fatal("no contention receipt")
		}
	}
	if accepted != 1 || a.available(item)+b.available(item) != before+units || g.record.Picked != units || a.grid.objects[box.ID] != nil {
		t.Fatal("non-atomic pickup", accepted, units, g.record.Picked)
	}
	for _, p := range pilots {
		rejectOrder(t, w, p, command)
		if p.available(item) < units {
			opNear(p, g.ally)
			rejectOrder(t, w, p, opTask(g, "deliver", g.ally))
		}
	}
}

// Grade I remains a path back from negative standings.
func TestOperationStandingRecovery(t *testing.T) {
	w, p, _ := shipwright(t, 1)
	b := runOrder(t, w, p, Command{Mode: "accept", Value: opScoutContract})
	b = runOrder(t, w, p, Command{Mode: "cancel", Value: opScoutContract, Price: 1, Ref: b.Journal.Ticket.ID})
	if b.Journal.Trust >= 0 || b.Rows[opScoutContract-1].Need != "" || b.Rows[opRescueContract-1].Need == "" {
		t.Fatal("wrong grade admission", b.Journal.Trust, b.Rows[opScoutContract-1].Need)
	}
	rejectOrder(t, w, p, Command{Mode: "accept", Value: opRescueContract})
	runOrder(t, w, p, Command{Mode: "accept", Value: opScoutContract})
}

func TestOperationInterruptedConnection(t *testing.T) {
	w, p, tm := shipwright(t, 240)
	p.deliverHull(156)
	w.Command(p.ID, Command{Op: "board", Item: 156})
	wing := slotPilot(t, w, "courser", 240, 0)
	g := operationStart(t, w, p, opAnalysis)
	if operationStart(t, w, wing, opAnalysis) != g {
		t.Fatal("public beacon")
	}
	*tm += 60
	opNear(p, g.ally)
	runOrder(t, w, p, opTask(g, "link", g.ally))
	*tm += 62
	steps(w, 2)
	id, name := p.ID, p.ship.Name
	serial := g.record.ID
	save := w.Leave(id)
	*tm += 450
	steps(w, 31)
	if g.record.Synced != 62 || g.record.Scan != 0 || g.goal(wing, *tm).Phase != "连接暂停" {
		t.Fatal("progressed while offline", g.record.Synced, g.record.Scan)
	}
	if err := w.JoinClient(id, name, 0, save, "s3", 171); err != nil {
		t.Fatal(err)
	}
	p = w.registry[id]
	if p.RelayKey.Fixed != *tm+238 || p.RelayKey.Site != serial || p.operationCharges(*tm) != 2 {
		t.Fatal("wrong connection time", p.RelayKey, *tm)
	}
	w.Command(id, Command{Op: "move", X: 20})
	if p.Action != "idle" {
		t.Fatal("lock lost after reconnect")
	}
	*tm += 177
	steps(w, 2)
	if g.record.Synced != 239 || g.record.Scan != 0 || g.record.Release != 0 {
		t.Fatal("wrong resumed progress", g.record.Synced, g.record.Outcome)
	}
	w = deckReload(t, w)
	steps(w, 4)
	p = w.registry[id]
	g = p.grid.battle
	if g == nil || g.record.Synced != 239 || !p.fastening(*tm) {
		t.Fatal("state lost on restart")
	}
	*tm++
	steps(w, 2)
	if g.record.Scan != 2 || g.record.Release != *tm+60 {
		t.Fatal("wrong scan count", g.record.Scan, g.record.Release, g.record.Outcome)
	}
	w.Leave(id)
	steps(w, 7)
	if g.record.Scan != 9 {
		t.Fatal("wing cannot continue after synchronisation")
	}
}
