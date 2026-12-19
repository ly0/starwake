package sim

import (
	"encoding/json"
	"testing"
)

func TestOperationEscortAuthorisation(t *testing.T) {
	w, owner, _ := shipwright(t, 240)
	const plan = opScoutContract
	q := runOrder(t, w, owner, Command{Mode: "accept", Value: plan})
	ticket := q.Journal.Ticket
	grant := q.Rows[plan-1]
	mate := onSurvey(t, w, "fellow", 240, 0)
	visitor := onSurvey(t, w, "visitor", 240, 0)
	spectator := onSurvey(t, w, "spectator", 240, 0)
	ids := []string{mate.ID, spectator.ID, owner.ID}
	var forged Command
	if err := json.Unmarshal([]byte(`{"party":["`+owner.ID+`"],"Party":["`+owner.ID+`"],"mode":"list"}`), &forged); err != nil || len(forged.Party) > 0 {
		t.Fatal("roster from the wire")
	}
	view := runOrder(t, w, visitor, forged)
	if view.Rows[plan-1].Ref != 0 || view.Rows[plan-1].Way != 0 {
		t.Fatal("private signal exposed")
	}
	launch := Command{Mode: "launch", Ref: ticket.ID, Value: plan}
	rejectOrder(t, w, visitor, launch)
	launch.Party = ids
	for _, p := range []*pilot{mate, spectator} {
		b := runOrder(t, w, p, Command{Mode: "list", Party: ids}).Rows[plan-1]
		if !b.Ally || b.Ref != ticket.ID || b.Way != grant.Way {
			t.Fatal("missing private signal")
		}
		runOrder(t, w, p, launch)
	}
	// A visitor can arrive with independently obtained coordinates.
	if !visitor.grid.departSignal(visitor, grant.Way, 0) {
		t.Fatal("bookmark rejected")
	}
	for n := 0; n < 2500 && mate.grid.info.Orbit != grant.Way; n++ {
		w.Tick(nil)
	}
	if mate.grid.info.Orbit != grant.Way || mate.grid.battle != nil || visitor.ServiceLog.Escort != 0 {
		t.Fatal("started an absent contractor's mission")
	}
	g := operationStart(t, w, owner, plan)
	for _, p := range []*pilot{mate, visitor, spectator} {
		if p.grid != owner.grid {
			t.Fatal("missed rendezvous", p.ID)
		}
	}
	w = deckReload(t, w)
	owner, mate, visitor, spectator = w.registry[owner.ID], w.registry[mate.ID], w.registry[visitor.ID], w.registry[spectator.ID]
	w.Tick(nil)
	z := owner.grid
	g = z.battle
	if g == nil || g.record.ID != ticket.ID || mate.ServiceLog.Escort != ticket.ID || visitor.ServiceLog.Escort != 0 {
		t.Fatal("assignment was not preserved")
	}
	for _, p := range []*pilot{mate, visitor, owner, spectator} {
		opNear(p, &g.raid.source.Entity)
	}
	// Equal effective damage from a registered escort and a third party.
	for _, p := range []*pilot{mate, visitor} {
		z.hitInvader(p, &g.raid.units[0].Entity, 9)
	}
	if g.record.Crew[mate.ID].Points != 9 || g.record.Crew[visitor.ID].Points != 9 {
		t.Fatal("no damage credit")
	}
	own, base, other, standby := owner.Credits, mate.Credits, visitor.Credits, spectator.Credits
	for n := 0; n < 65 && g.record.Finish == 0; n++ {
		opFire(z, owner, g)
		w.Tick(nil)
	}
	if mate.Credits != base+planFor(plan).Pay/3 || visitor.Credits != other || spectator.Credits != standby || owner.Credits != own || owner.ServiceLog.Ticket.Complete == 0 {
		t.Fatal("incorrect escort distribution", mate.Credits-base, visitor.Credits-other, spectator.Credits-standby, owner.Credits-own, g.record.Outcome)
	}
	t.Log("private operation", g.record.ID, "contractor awaits return, escort", mate.Credits-base, "spectator", spectator.Credits-standby, "visitor", visitor.Credits-other)
}
