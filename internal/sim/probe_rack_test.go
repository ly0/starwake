package sim

import (
	"math"
	"reflect"
	"testing"
)

func tubeOrder(mode string, id, n int) Command {
	return Command{Mode: mode, Work: &workRequest{Node: id, Count: n, Mode: "focus", Slot: 2, X: 70000, Y: 100, Z: -2000}}
}
func TestProbeChamberAndRecall(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := launchSurvey(t, w, "lens", 0)
	if !p.rewardCargo(7065, 8) {
		t.Fatal("spare stack")
	}
	report := func(c Command, ok bool) surveySheet { return sounding(t, w, p, c, ok) }
	before := report(Command{}, true)
	if before.Feed == nil || before.Feed.Unit != 7067 || before.Feed.Count != 8 || before.Feed.Item != 7065 || before.Feed.Free[7065] != 8 {
		t.Fatal(before.Feed)
	}
	// A malformed order must have no side effects.
	for _, n := range []int{0, -1, 9, 80, math.MaxInt} {
		report(tubeOrder("chargeProbes", 7065, n), false)
	}
	report(tubeOrder("chargeProbes", 7066, 4), false)
	if !reflect.DeepEqual(report(Command{}, true).Feed, before.Feed) {
		t.Fatal("changed on rejected orders")
	}
	q := report(tubeOrder("launchProbes", 7065, 0), true)
	f := q.Feed
	if q.Ready != 0 || f.Deployed != 8 || f.Count != 8 || f.Item != 7065 || f.Ready != (*now+10)*1000 || f.Next != (*now+2)*1000 || q.Expires != *now+4000 || len(f.Free) > 0 {
		t.Fatal(q.Ready, f)
	}
	if p.reserved(7065) != 16 || p.Load[7065] != 16 || p.Freight != 2 {
		t.Fatal(p.Load, p.Freight)
	}
	report(tubeOrder("launchProbes", 7065, 0), false)
	report(Command{Mode: "unloadProbes"}, false)
	// The array moves from the actual ship at the measured rate before analysing.
	v := p.survey
	if len(f.At) != 8 || f.Arrive <= f.Move {
		t.Fatal(f)
	}
	start := p.grid.chartPosition(&p.ship).mul(1000 / kmAU)
	for i, a := range f.At {
		gap := v.element(i).at.sub(start).length()
		if a.Travel != int64(math.Ceil(gap/15)) || v.position(i, f.Move) != start || v.position(i, f.Arrive) != v.element(i).at {
			t.Fatal("travel", i, a, gap)
		}
		if math.Abs(v.position(i, f.Move+a.Travel/2).sub(start).length()-gap/2) > 16 {
			t.Fatal("teleport", i)
		}
	}
	*now += 11
	pulse := tubeOrder("pulse", 7065, 0)
	q = report(pulse, true)
	if q.Feed.Rise != f.Rise || q.Feed.Arrive != *now*1000 || q.Expires != before.Time+4000 || q.Ready <= *now {
		t.Fatal("reset by analysis", q.Feed, q.Expires, q.Ready)
	}
	*now = q.Ready
	report(Command{}, true)
	q = report(Command{Mode: "recall"}, true)
	if q.Feed.Deployed != 0 || q.Feed.Count != 8 || q.Feed.Free[7065] != 8 || q.Expires != 0 {
		t.Fatal(q.Feed)
	}
	report(Command{Mode: "recall"}, true)
	if p.Load[7065] != 16 || p.reserved(7065) != 8 {
		t.Fatal("duplicate return")
	}
	p.grid.dock(p)
	denyDeck(t, w, p, 7065, workRequest{Action: "store", Count: 9})
	receipt := doDeck(t, w, p, 7065, workRequest{Action: "store", Count: 8})
	if receipt.Reserved[7065] != 8 || receipt.Cargo[7065] != 8 {
		t.Fatal("reserved stock missing")
	}
	w = deckReload(t, w)
	p = w.registry["lens"]
	if p.Load[7065] != 8 || p.feed.Count != 8 || p.reserved(7065) != 8 {
		t.Fatal("changed in save")
	}
	report(Command{Mode: "unloadProbes"}, true)
	doDeck(t, w, p, 7065, workRequest{Action: "store", Count: 8})
	if p.Freight != 0 || p.reserved(7065) != 0 || len(p.Load) != 0 {
		t.Fatal("unload", p.Load, p.Freight)
	}
}

func TestProbeSwitchAndTiming(t *testing.T) {
	w := New()
	clock := justiceClock(w)
	p := slotPilot(t, w, "outer", 0, 0)
	provideTrace(t, w, p)
	if !p.rewardCargo(7105, 80) {
		t.Fatal("need 8 m3 cargo")
	}
	// A deep launcher can hold 80 small charges or 8 large ones.
	do := func(c Command, yes bool) surveySheet { return sounding(t, w, p, c, yes) }
	for _, n := range []int{0, 81, math.MaxInt, -1} {
		do(tubeOrder("chargeProbes", 7105, n), false)
	}
	f := do(tubeOrder("chargeProbes", 7105, 80), true).Feed
	if f.Unit != 7096 || f.Count != 80 || f.Free[7107] != 8 || f.Ready != (*clock+10)*1000 {
		t.Fatal(f)
	}
	q := do(tubeOrder("launchProbes", 7105, 0), true)
	if q.Feed.Queued != 8 || q.Feed.Deployed != 0 || q.Feed.Count != 80 || len(p.survey.radiators(p, *clock, nil)) != 0 {
		t.Fatal("launched while loading", q.Feed)
	}
	do(tubeOrder("chargeProbes", 7107, 8), false)
	*clock += 9
	steps(w, 1)
	if !p.survey.Queued {
		t.Fatal("early release")
	}
	*clock++
	steps(w, 1)
	q = do(Command{}, true)
	if q.Feed.Deployed != 8 || q.Feed.Count != 72 || q.Feed.Next != *clock*1000+1500 || q.Expires != *clock+1000 || q.Array != 8 {
		t.Fatal(q.Feed, q.Expires)
	}
	*clock += 4
	bad := tubeOrder("pulse", 7107, 0)
	bad.Work.Path = []int{1}
	old := p.survey
	do(bad, false)
	if p.survey != old || p.feed.Count != 72 {
		t.Fatal("failed swap changed launch")
	}
	q = do(tubeOrder("pulse", 7107, 0), true)
	if q.Feed.Free[7105] != 80 || q.Feed.Queued != 8 || q.Feed.Deployed != 0 || q.Expires != *clock+610 || q.Ready <= *clock+10 {
		t.Fatal(q.Feed, q.Expires)
	}
	*clock += 10
	steps(w, 1)
	if p.survey.Queued || p.feed.Count != 0 || p.reserved(7107) != 8 {
		t.Fatal("wrong reservations")
	}
	r := p.survey
	for i, n := range r.Leg {
		if n != int64(math.Ceil(r.element(i).at.sub(r.Stops[i]).length()/22.5)) {
			t.Fatal("wrong rate", i, n)
		}
	}
	*clock = q.Expires
	steps(w, 5)
	q = do(Command{}, true)
	if p.survey != nil || q.Feed.Free[7107] != 8 || p.Load[7105] != 80 || q.Feed.Count != 0 || q.Expires != 0 {
		t.Fatal("automatic recall", q.Feed)
	}
}
func TestProbePersistAndTransfer(t *testing.T) {
	w := New()
	justiceClock(w)
	p := launchSurvey(t, w, "save", 0)
	sounding(t, w, p, Command{Mode: "autoProbes", Value: 0}, true)
	sounding(t, w, p, tubeOrder("launchProbes", 7065, 0), true)
	if p.survey == nil || p.feed.Count != 0 || !p.feed.Manual || p.reserved(7065) != 8 {
		t.Fatal("manual tube")
	}
	for _, m := range []probeFeed{{Hull: p.Active, Unit: 7067, Item: 7065, Count: 9}, {Unit: 7067, Item: 7066, Count: 1}, {Unit: 7067, Item: 7065, Count: 1, Next: 1 << 53}, {Hull: hullCount, Unit: 7067}, {Unit: 7067, Ready: 1}, {Hull: 0, Unit: 7067, Count: -1}, {Item: 7065, Unit: 7067}, {Manual: true}} {
		r := p.profile()
		r.ProbeFeed = m
		if w.Join("tamper", "guest", 0, r.encode()) == nil {
			t.Fatal("reloaded malformed tube", m)
		}
	}
	w = deckReload(t, w)
	p = w.registry["save"]
	if !p.feed.Manual || p.reserved(7065) != 0 || p.Load[7065] != 8 || p.survey != nil || p.feed.Count != 0 {
		t.Fatal("reconnect minted or lost stock", p.feed, p.Load)
	}
	w2 := New()
	justiceClock(w2)
	p = launchSurvey(t, w2, "cross", 0)
	sounding(t, w2, p, tubeOrder("launchProbes", 7065, 0), true)
	w2.shiftRealm(p, mouth{1, 0}, 1)
	if p.reserved(7065) != 0 || p.Load[7065] != 8 || p.survey != nil {
		t.Fatal("in transit", p.Load, p.feed)
	}
	w2 = deckReload(t, w2)
	if w2.registry["cross"].Load[7065] != 8 {
		t.Fatal("changed after jump")
	}
}
