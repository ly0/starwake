package sim

import (
	"encoding/json"
	"math"
	"slices"
	"strings"
	"testing"
)

func provideTrace(t *testing.T, w *World, p *pilot) {
	t.Helper()
	p.deliverHull(6)
	fitNow(t, w, p, fittedShip{Hull: 6})
	doDeck(t, w, p, 7096, workRequest{Action: "rackMount", Slot: 0, Mode: "buy"})
	acquire(t, w, p, 7107, 8)
	doDeck(t, w, p, 7107, workRequest{Action: "load", Count: 8})
	p.grid.command(p, Command{Op: "undock"})
}
func surveyPad(q *pilot, slot int) Command {
	x := q.grid.chartPosition(&q.ship).mul(1000 / kmAU)
	return Command{Mode: "pulse", Work: &workRequest{X: int(math.Round(x.x)), Y: int(math.Round(x.y)), Z: int(math.Round(x.z)), Slot: slot, Mode: "focus", Node: 7107}}
}
func overShips(t *testing.T, w *World, p *pilot, cmd Command, clock *int64) []echoRef {
	t.Helper()
	v := sounding(t, w, p, cmd, true)
	if v.Ready <= *clock {
		t.Fatal("scan did not wait")
	}
	*clock = v.Ready - 1
	steps(w, 1)
	before := sounding(t, w, p, Command{}, true)
	for _, r := range before.Rows {
		if r.Snapshot {
			t.Fatal("premature disclosure")
		}
	}
	*clock = v.Ready
	steps(w, 1)
	after := sounding(t, w, p, Command{}, true)
	if after.Ready > 0 || p.survey == nil || p.survey.SampleAt != 0 {
		t.Fatalf("scan never completed %+v", p.survey)
	}
	return slices.DeleteFunc(after.Rows, func(r echoRef) bool { return !r.Snapshot })
}
func TestTraceSnapshots(t *testing.T) {
	w := New()
	clock := justiceClock(w)
	p := slotPilot(t, w, "glass", 0, 0)
	provideTrace(t, w, p)
	q := onSurvey(t, w, "identity-not-for-broadcast", 0, 5)
	standAt(q, 19)
	wide := overShips(t, w, p, surveyPad(q, 7), clock)
	if len(wide) != 1 || wide[0].Known || wide[0].Title != "" || wide[0].Group != "" || wide[0].Range != 0 || wide[0].Percent <= 0 || wide[0].Percent >= 2500 {
		t.Fatalf("poor return %+v", wide)
	}
	warp := Command{Mode: "warp", Target: wide[0].Code}
	sounding(t, w, p, warp, false)
	rows := overShips(t, w, p, surveyPad(q, 0), clock)
	if len(rows) != 1 || rows[0].Code != warp.Target || !rows[0].Known || rows[0].Group != "舰船" || rows[0].Title == "" || rows[0].Range <= 0 || rows[0].Local {
		t.Fatalf("missed %+v", rows)
	}
	raw, _ := json.Marshal(rows)
	if strings.Contains(string(raw), q.ID) || strings.Contains(string(raw), "stop") || strings.Contains(string(raw), "way") {
		t.Fatal(string(raw))
	}
	// Neither pilot motion nor leaving the grid may turn this into a live target.
	source := q.ship.X
	standAt(q, -27)
	warp.RangeKM = 101
	sounding(t, w, p, warp, false)
	warp.RangeKM = 0
	sounding(t, w, p, warp, true)
	if p.Fix == nil || p.Fix.X != source || p.Fix.X == q.ship.X {
		t.Fatal("target followed", p.Fix)
	}
	finishAtExit(t, w, p, 5)
	if math.Abs(p.ship.X-source) > .001 || distance(&q.ship, &p.ship) < 20 {
		t.Fatal("bad arrival", p.ship.X, q.ship.X)
	}
	sounding(t, w, p, warp, false)
	sounding(t, w, p, Command{Mode: "recall"}, true)
	if p.survey != nil || slices.ContainsFunc(sounding(t, w, p, Command{}, true).Rows, func(x echoRef) bool { return x.Snapshot }) {
		t.Fatal("old fix exposed")
	}
	sounding(t, w, p, warp, false)
}
func TestTraceConcealment(t *testing.T) {
	w := New()
	clock := justiceClock(w)
	p := slotPilot(t, w, "glass", 0, 0)
	provideTrace(t, w, p)
	q := slotPilot(t, w, "other", 0, 0)
	cmd := surveyPad(q, 0)
	if ships := overShips(t, w, p, cmd, clock); len(ships) != 0 {
		t.Fatalf("inside station %+v", ships)
	}
	teachDeck(t, w, q, 25, 1)
	airframe(t, w, q, patrolOne(), 1)
	q.grid.command(q, Command{Op: "undock"})
	q.entry = reception{Steps: arrivalTicks, Until: *clock + arrivalSeconds}
	if ships := overShips(t, w, p, cmd, clock); len(ships) != 0 {
		t.Fatalf("arrival %+v", ships)
	}
	q.entry = reception{}
	airOrder(t, w, q, Command{Mode: "launch", Slot: 1}, true)
	rows := overShips(t, w, p, cmd, clock)
	if len(rows) != 2 || !slices.ContainsFunc(rows, func(r echoRef) bool { return r.Group == "无人机" }) {
		t.Fatalf("flight %+v", rows)
	}
	old := p.survey
	*clock = old.Until
	steps(w, 6)
	if p.survey != nil {
		t.Fatal("missing timeout")
	}
	cmd.Work.Node = 7065
	p.rewardCargo(7065, 8)
	if rows := overShips(t, w, p, cmd, clock); len(rows) != 0 {
		t.Fatal("core array revealed contact")
	}
}
func TestTraceEntrance(t *testing.T) {
	w := New()
	clock := justiceClock(w)
	p := slotPilot(t, w, "glass", 0, 0)
	provideTrace(t, w, p)
	q := join(t, w, "visitor", 0)
	f := w.hub.createSite(0, compound, 1, *clock)
	w.hub.setSite(f)
	w.shiftRealm(q, mouth{0, f.Way + 1}, 25)
	rows := overShips(t, w, p, surveyPad(q, 0), clock)
	if len(rows) != 1 || !rows[0].Entrance || !rows[0].Known {
		t.Fatalf("inner position exposed %+v", rows)
	}
	sounding(t, w, p, Command{Mode: "warp", Target: rows[0].Code}, true)
	if p.Fix != nil || p.voyage.To != f.Way {
		t.Fatal("bypassed outer gate", p.voyage)
	}
	finishReach(t, w, p, f.Way)
}
