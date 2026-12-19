package sim

import (
	"strconv"
	"strings"
	"testing"
	"time"
)

// Only the test binary can prepare these accounts. Board, fly and
// checkpoint through the same APIs as the acceptance tests.
func operationFixture(t *testing.T, w *World, clock *int64, path, id, stage string) bool {
	key, ok := strings.CutPrefix(stage, "operation-")
	if !ok {
		return false
	}
	plan, err := strconv.Atoi(key)
	a := planFor(plan)
	if err != nil || a == nil {
		t.Fatal("invalid operation chart", key)
	}
	*clock = time.Now().Unix() - 78
	p := slotPilot(t, w, id, opTestStar(a, 240), 0)
	p.ServiceLog.Trust = 800
	p.Institute = newFaculty(*clock)
	for i, c := range harbors.Courses {
		if c.Bridge == 0 {
			p.Institute.Points[i] = courseThreshold(i, 5)
			p.Institute.Injected[i] = true
		}
	}
	for i := range p.Ranks {
		p.Ranks[i] = 5
	}
	if a.siege() && plan > opAdvance {
		w.hub.Fronts = map[int]*operationFront{geo.Stars[p.sector].Group: {ID: w.hub.next(), Began: *clock, Until: *clock + 86400, Cleared: plan - opAdvance}}
	}
	if a.combatLink() || plan == opMother {
		p.deliverHull(156)
		w.Command(p.ID, Command{Op: "board", Item: 156})
		if p.Active != 156 {
			t.Fatal("unable to fly analysis hull")
		}
	}
	if plan == opFoundry {
		opArmPilot(t, w, p, 72, 3, 0)
		w.Command(p.ID, switchBid(p, 0, "group"))
		if p.Rack.Groups[p.Active].mask(0) != 7 {
			t.Fatal("weapons not linked")
		}
	}
	if plan == opDrives {
		opReclaimer(t, w, p)
	}
	g := operationStart(t, w, p, plan)
	p.stop()
	p.rest()
	if a.combatLink() {
		opNear(p, g.ally)
	}
	if a.Rule == "guard" {
		for n := 0; n < 65 && g.ally.HP == opAllyMax; n++ {
			w.Tick(nil)
		}
	}
	if a.Rule == "haul" {
		for _, u := range g.raid.units {
			if g.meta[&u.Entity].Role == "runner" {
				p.grid.hitInvader(p, &u.Entity, 50000)
			}
		}
		w.Tick(nil)
		for _, e := range g.crates {
			if e != nil {
				opNear(p, e)
				break
			}
		}
	}
	if g.record.Finish > 0 {
		t.Fatal("already retired")
	}
	saveChartFixture(t, w, path, p)
	return true
}

// Keep low and zero security test premises intact while dispatching
// public customs and coastal recovery to an actual high-security system.
func opTestStar(a *operationPlan, star int) int {
	if a.coastal() {
		return 17
	}
	return star
}

func opReclaimer(t *testing.T, w *World, p *pilot) {
	t.Helper()
	doDeck(t, w, p, firstTool, workRequest{Action: "rackMount", Page: "survey", Mode: "buy", Slot: 2})
	if p.reclaimer(2) == nil {
		t.Fatal("missing salvager")
	}
}
