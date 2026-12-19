package sim

import (
	"testing"
)

func yardCall(x *stead, action string) workRequest {
	return workRequest{Action: action, Page: "stead", Ticket: x.ID}
}
func manualSite(t *testing.T, w *World, p *pilot, now *int64, n int) *stead {
	t.Helper()
	w.shiftRealm(p, mouth{240, 0}, 6)
	p.grid.dock(p)
	*now += anchorWeek
	xID := 5344
	deploy := workRequest{Action: "yardDeploy", Page: "stead", Planet: 1, Moon: 1, Mode: "corp", Slot: 10}
	acquire(t, w, p, xID, 2)
	x := authorizeYard(t, w, p, xID, deploy)
	denyDeck(t, w, p, xID, deploy)
	if x.Way != arcWay(240, 1, 1, false) {
		t.Fatal("wrong moon", x)
	}
	*now = x.Finish + 1
	core := matchArticle("heart", func(a article) bool { return a.n("key") == x.coreType() })
	acquire(t, w, p, core, 1)
	doDeck(t, w, p, core, yardCall(x, "yardCore"))
	*now += 900
	acquire(t, w, p, 5404, 1)
	doDeck(t, w, p, 5404, yardCall(x, "yardFit"))
	fuel := pickArticle("stores", "fuel")
	acquire(t, w, p, fuel, n)
	r := yardCall(x, "yardFuel")
	r.Count = n
	doDeck(t, w, p, fuel, r)
	doDeck(t, w, p, 5404, yardCall(x, "yardEnable"))
	return w.hub.Yards[x.ID]
}
func TestLunarPull(t *testing.T) {
	w, p, now := fleetOwner(t)
	x := manualSite(t, w, p, now, 4800)
	start, cut, abort := yardCall(x, "yardMine"), yardCall(x, "yardCut"), yardCall(x, "yardAbandon")
	for _, c := range [][3]int{{5, 23, 59}, {56, 0, 1}, {7, 24, 0}, {6, -1, 60}, {7, 0, -1}} {
		start.Days, start.Slot, start.Node = c[0], c[1], c[2]
		denyDeck(t, w, p, 0, start)
	}
	start.Days, start.Slot, start.Node = 6, 1, 1
	doDeck(t, w, p, 0, start)
	current := func() *stead { return w.hub.yard(x.ID, *now) }
	if c := current(); c.Lunar.Pull.Units != 435050 || c.Cultivation != *now+6*86400+3660 {
		t.Fatal("hours", c.Lunar)
	}
	denyDeck(t, w, p, 0, start)
	doDeck(t, w, p, 0, abort)
	if current().Lunar.Pull != nil || current().Picked > 0 {
		t.Fatal("abort")
	}
	start.Slot, start.Node = 0, 0
	doDeck(t, w, p, 0, start)
	*now = current().Cultivation - 1
	denyDeck(t, w, p, 0, cut)
	*now++
	_, draft := deckPreview(t, w, p, 0, cut)
	if draft.Quote.Blocked != "" || len(draft.Quote.Changes) > 0 || len(draft.Quote.Cargo) > 0 || current().Lunar.Belt != nil {
		t.Fatal("virtual handout", draft.Quote)
	}
	doDeck(t, w, p, 0, cut)
	denyDeck(t, w, p, 0, cut)
	old := current().Lunar.Belt
	checkMoonBeds(t, current(), 432000)
	doDeck(t, w, p, 0, start)
	if current().Lunar.Belt == nil {
		t.Fatal("next pull erased last belt")
	}
	deckReload(t, w)
	*now = old.Close
	if current().Lunar.Belt != nil {
		t.Fatal("expired belt")
	}
	*now = current().Cultivation + lunarRelease - 1
	if current().Lunar.Pull == nil {
		t.Fatal("early release")
	}
	*now++
	checkMoonBeds(t, current(), 432000)
	*now += 7 * 86400
	if current().Lunar.Belt != nil || current().Cultivation != 0 {
		t.Fatal("late auto")
	}
}
func checkMoonBeds(t *testing.T, x *stead, total int) {
	t.Helper()
	f := x.Lunar
	if f.Pull != nil || f.Belt == nil || x.Cultivation != 0 {
		t.Fatal("not shattered", f)
	}
	count := 0
	shares := map[int]int{}
	for _, q := range f.Belt.Beds {
		count += q.Total
		if q.Total != q.Left || q.Total <= 0 || ((q.Ore-lunarFeed)%3 == 2) != f.Belt.Blue {
			t.Fatal("bed", q)
		}
		shares[q.Ore-(q.Ore-lunarFeed)%3] += q.Total
	}
	if count != total {
		t.Fatal("volume", count, total)
	}
	for _, row := range lunarComposition(x.Realm, x.Planet, x.satellite()) {
		d := shares[row.Ore] - row.Parts*total/10000
		if d != 0 && d != 1 {
			t.Fatal("share", row, shares)
		}
	}
}
func TestLunarPullBlackout(t *testing.T) {
	w, p, now := fleetOwner(t)
	x := manualSite(t, w, p, now, 288+4*3)
	start := yardCall(x, "yardMine")
	start.Days = 6
	doDeck(t, w, p, 0, start)
	then := *now
	*now += 9 * refineryDay
	old := w.hub.Yards[x.ID]
	y := w.hub.yard(x.ID, *now)
	if y.warm() || y.Lunar.Pull.Paused != then+4*3600 || old.Lunar.Pull.Paused != 0 {
		t.Fatal("blackout", y.Lunar, old.Lunar)
	}
	deckReload(t, w)
	denyDeck(t, w, p, 0, yardCall(x, "yardCut"))
	fuel := pickArticle("stores", "fuel")
	acquire(t, w, p, fuel, 2000)
	r := yardCall(x, "yardFuel")
	r.Count = 2000
	doDeck(t, w, p, fuel, r)
	doDeck(t, w, p, 5404, yardCall(x, "yardEnable"))
	if v := w.hub.Yards[x.ID]; v.Cultivation != *now+6*86400-4*3600 || v.Lunar.Pull.Paused != 0 {
		t.Fatal("restart", v)
	}
	*now = w.hub.Yards[x.ID].Cultivation
	doDeck(t, w, p, 0, yardCall(x, "yardCut"))
	checkMoonBeds(t, w.hub.Yards[x.ID], 432000)
}
func TestLunarGear(t *testing.T) {
	for _, row := range []struct {
		size int
		gear []int
		want lunarRig
	}{
		{5344, []int{5424, 5425}, lunarRig{240, 13392, 345600, 76}},
		{5344, []int{5430, 5431}, lunarRig{200, 12960, 259200, 80}},
		{5345, []int{5429}, lunarRig{240, 13392, 345600, 76}},
		{5345, []int{5435}, lunarRig{200, 12960, 259200, 80}},
	} {
		x := &stead{Item: row.size, Realm: 240, Planet: 1, Kernel: 1, Parts: []hardpoint{{Item: 5404, On: true, Done: 0}}, ID: 1}
		for _, id := range row.gear {
			x.Parts = append(x.Parts, hardpoint{Item: id, On: true, Done: 0})
		}
		if _, why := x.calculate(); why != "" || x.rigSet() != row.want {
			t.Fatal(why, x.rigSet())
		}
		x.Picked = 1700000000
		x.Cultivation = x.Picked + 56*refineryDay
		x.planMoon(x.Cultivation - x.Picked)
		if x.Lunar.Pull.Units != 56*24*lunarHour*(10000+row.want.Boost)/10000 {
			t.Fatal(x.Lunar.Pull)
		}
		y := x.advance(x.Cultivation + int64(row.want.Delay) + 100)
		checkMoonBeds(t, y, x.Lunar.Pull.Units)
		if y.Lunar.Belt.Close-y.Lunar.Belt.Open != int64(row.want.Life) || !y.soundMoon(nil) {
			t.Fatal("bad field")
		}
	}
}
