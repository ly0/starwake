package sim

import (
	"encoding/json"
	"math"
	"reflect"
	"strings"
	"testing"
	"time"
)

func defenseTrial(t *testing.T) *transportTrial {
	t.Helper()
	w := New()
	r := crewTrial(t, w, justiceClock(w), 3)
	w.settleAlliances(*r.tm)
	if len(w.hub.Watches) != 3 {
		t.Fatalf("active hubs %v", w.hub.Watches)
	}
	return r
}
func (r *transportTrial) seatOrder(actor, dest int, mode string, hour int) Command {
	return r.sendTreaty(actor, r.hub.Network.Alliances[r.league], mode, int64(r.p[dest].sector), func(c *Command) { c.Slot = hour; c.Item = int(r.hubID[dest]) })
}
func TestSovereigntyOfficeAndDeadline(t *testing.T) {
	r := defenseTrial(t)
	day := *r.tm
	home := r.p[1].sector
	a := r.hub.Network.Alliances[r.league]
	if a.Seat.Realm != 0 || a.Seat.To != 0 {
		t.Fatal("arbitrary capital")
	}
	r.seatOrder(1, 1, "capital", 0)
	if a.Seat.To != 0 {
		t.Fatal("foreign officer authorized")
	}
	r.sendTreaty(0, a, "capital", int64(home))
	if a.Seat.To != 0 {
		t.Fatal("missing hub serial accepted")
	}
	stale := r.seatOrder(0, 1, "capital", 0)
	if a.Seat.To != home+1 || a.Seat.Effective != day+capitalLead {
		t.Fatal(a.Seat)
	}
	r.seatOrder(0, 1, "rescind", 0)
	r.Command(r.p[0].ID, stale)
	if a.Seat.To != 0 {
		t.Fatal("stale order replayed")
	}
	r.seatOrder(0, 1, "capital", 0)
	*r.tm = day + capitalLead - 1
	r.update(t)
	a = r.hub.Network.Alliances[r.league]
	if a.Seat.Realm != 0 || a.Seat.To != home+1 {
		t.Fatal("early capital", a.Seat)
	}
	*r.tm++
	r.settleAlliances(*r.tm)
	if a.Seat.Realm != home+1 || a.Seat.Effective != 0 || a.Seat.Cooldown != *r.tm+capitalHold {
		t.Fatal(a.Seat)
	}
	if got := r.readTreaty(t, 1, 9).Defense; got == nil || len(got.Rows) != 3 || !got.Rows[0].Capital || got.Rows[0].Realm != home || got.Rows[0].Factor != 34 {
		t.Fatal("missing alliance seat", got)
	}
	r.seatOrder(0, 0, "capital", 0)
	if a.Seat.To != 0 {
		t.Fatal("cooldown bypassed")
	}
	r.removeSignatory(a, r.g[1], *r.tm, "撤回")
	if a.Seat.Realm != 0 || a.Seat.Cooldown != 0 || len(r.hub.Watches) != 2 {
		t.Fatal("lost capital", a.Seat)
	}
	r.seatOrder(0, 2, "capital", 0)
	if a.Seat.To == 0 || a.Seat.Effective != *r.tm+30*sovDay {
		t.Fatal("lost capital prevents re-designation")
	}
	r.removeSignatory(a, r.g[2], *r.tm, "撤回")
	if a.Seat.Realm != 0 || a.Seat.To != 0 || a.Seat.Effective != 0 || len(r.hub.Watches) != 1 {
		t.Fatal("last holding shortcut", a.Seat)
	}
	a.Auto = a.Executor
	*r.tm += 30*sovDay - 1
	r.update(t)
	a = r.hub.Network.Alliances[r.league]
	if a.Seat.Realm != 0 || a.Seat.Vacant != *r.tm+1 {
		t.Fatal(a.Seat)
	}
	*r.tm++
	r.settleAlliances(*r.tm)
	if a.Seat.Realm != r.p[0].sector+1 || a.Seat.Vacant != 0 {
		t.Fatal("sole remaining territory", a.Seat)
	}
	r.update(t)
}

func TestSovereigntyOldCalendarAndCapitalLoss(t *testing.T) {
	r := defenseTrial(t)
	a := r.hub.Network.Alliances[r.league]
	day := *r.tm
	a.Seat = senateSeat{Realm: r.p[1].sector + 1, Cooldown: day + 90*sovDay}
	for range 2 {
		r.update(t)
		a = r.hub.Network.Alliances[r.league]
		if !a.Seat.Monthly || a.Seat.Cooldown != day+30*sovDay {
			t.Fatal("old expiry not converted exactly once", a.Seat)
		}
	}
	a.Auto = a.Executor
	*r.tm += 30*sovDay - 1
	r.seatOrder(0, 0, "capital", 0)
	if a.Seat.To != 0 {
		t.Fatal("early move")
	}
	*r.tm++
	r.seatOrder(0, 0, "capital", 0)
	old := a.Seat.Effective
	if old != *r.tm+7*sovDay {
		t.Fatal(a.Seat)
	}
	r.removeSignatory(a, r.g[1], *r.tm, "撤回")
	limit := *r.tm + 30*sovDay
	*r.tm = old
	r.update(t)
	a = r.hub.Network.Alliances[r.league]
	if a.Seat.Realm != 0 || a.Seat.Effective != limit || a.Seat.Vacant != limit {
		t.Fatal("queued move evaded wait", a.Seat)
	}
	*r.tm = limit
	r.settleAlliances(limit)
	if a.Seat.Realm != r.p[0].sector+1 || a.Seat.Cooldown != limit+30*sovDay || a.Seat.Vacant != 0 {
		t.Fatal("scheduled move lost", a.Seat)
	}
}
func TestSovereigntyActivityThroughLiveCombatAndMining(t *testing.T) {
	r := defenseTrial(t)
	realm := r.p[0].sector
	d := r.hub.Watches[realm]
	miner := onSurvey(t, r.World, "cutwatch", realm, geo.Stars[realm].Belts[0][0])
	z := miner.grid
	e := &z.rocks[0].Entity
	if e == nil {
		t.Fatal("missing deposit")
	}
	nearDeposit(miner, e)
	r.Command(miner.ID, miningBid(miner, e, 17))
	if miner.contactFor(e.ID) == nil {
		t.Fatal("no lock")
	}
	rounds := miner.contactFor(e.ID).Total
	steps(r.World, rounds)
	if d.Litres != 0 {
		t.Fatal("counted a target before harvest")
	}
	steps(r.World, 16)
	if d.Litres != 17000 || d.Ore != 17 || miner.minedUnits(e.Variant) != 17 {
		t.Fatal("harvest", d, miner.minedUnits(e.Variant))
	}
	rat := &Entity{ID: "sentry-x", Kind: "pirate", Name: "劫掠舰", HP: 28, Shield: 2}
	z.finishPirate(rat, 29, miner)
	if d.Kills != 0 {
		t.Fatal("damage without kill")
	}
	z.finishPirate(rat, 1, miner)
	z.finishPirate(rat, 5, miner)
	if d.Kills != 1 || d.Fleet != 1 {
		t.Fatal("bounty duplicate", d)
	}
	z.systemActivity(0, rainbowStone, 7)
	if d.Litres != 17000+int64(product(rainbowStone).Volume*7) {
		t.Fatal("special ore volume", d)
	}
	z.systemActivity(19, 0, 0)
	*r.tm += 3600
	fleet, _ := d.balances(*r.tm)
	if math.Abs(fleet-19.8) > .0001 {
		t.Fatal("decay", fleet)
	}
	_, m, _ := d.levels(*r.tm)
	if m != 0 {
		t.Fatal("activity did not decline")
	}
	z.systemActivity(1000, ore, 200000)
	if d.factor(*r.tm, true) != 60 || d.factor(*r.tm, false) != 60 {
		t.Fatal("ceiling")
	}
	manifest := r.atlas(*r.tm)
	var out struct{ Watches []publicDefense }
	if err := json.Unmarshal(manifest, &out); err != nil || len(out.Watches) != 3 || strings.Contains(string(manifest), "litres") || strings.Contains(string(manifest), "kills") || strings.Contains(string(manifest), "cooldown") {
		t.Fatal("public intelligence leaked private activity", err)
	}
	frozen := r.hub.frozen()
	kills := d.Kills
	z.systemActivity(1, 0, 0)
	if frozen.Watches[realm].Kills != kills {
		t.Fatal("mutable checkpoint")
	}
	frozen.Watches[realm].Clock.Factor = 0
	if frozen.validateDefense() == nil {
		t.Fatal("invalid locked duration accepted")
	}
	r.update(t)
}
func TestSovereigntyClocks(t *testing.T) {
	origin := time.Date(2027, 2, 8, 0, 0, 0, 0, time.UTC).Unix()
	a := &alliance{Seat: senateSeat{Prime: 23}}
	d := sectorWatch{At: origin, Since: origin}
	d.advance(a, 1, origin)
	if !d.Clock.open(origin) || d.Clock.closes() != origin+7*3600 || d.Next.Mid != origin+22*3600 {
		t.Fatal("midnight", d)
	}
	for i, n := range strategicMarks {
		day := int64(n) * sovDay
		if d.factor(origin+day, false) != 10+strategicBonus[i] || i > 0 && d.factor(origin+day-1, false) != 10+strategicBonus[i-1] {
			t.Fatal("strategic anniversary", i)
		}
	}
	d.advance(a, 1, origin+8*3600)
	lock := d.Clock
	d.Fleet, d.Ore, d.At, d.Kills, d.Litres = 1000, 250000, origin+8*3600, 1000, 250000000
	if d.factor(d.At, false) != 60 || lock.Factor != 10 {
		t.Fatal("real-time and locked values confused")
	}
	d.advance(a, 1, lock.Mid)
	if d.Clock != lock || d.Next.Factor != 60 || d.Next.half() != 5400 || !d.Clock.open(lock.opens()) || d.Clock.open(lock.closes()) {
		t.Fatal("daily lock", d)
	}
	before := d
	d.advance(a, 1, origin+3650*sovDay)
	for n := 1; n <= 3650; n++ {
		before.advance(a, 1, origin+int64(n)*sovDay)
	}
	if !reflect.DeepEqual(before, d) {
		t.Fatal("missed intervals", before, d)
	}
}
func TestSovereigntyWindowRetiming(t *testing.T) {
	r := defenseTrial(t)
	a := r.hub.Network.Alliances[r.league]
	home, other := r.p[1].sector, r.p[2].sector
	d := r.hub.Watches[home]
	r.seatOrder(0, 1, "localPrime", 0)
	r.seatOrder(0, 0, "prime", 24)
	if a.Seat.hour() != 12 || d.Override != 0 {
		t.Fatal("invalid input")
	}
	clock := d.Clock
	r.seatOrder(0, 1, "localPrime", 1)
	r.seatOrder(0, 0, "prime", 23)
	if a.Seat.hour() != 23 || d.hour(a) != 0 || clock != d.Clock {
		t.Fatal("override reset or changed live duration")
	}
	*r.tm += 4 * sovDay
	r.update(t)
	a = r.hub.Network.Alliances[r.league]
	d = r.hub.Watches[home]
	if d.Clock.Mid%86400 != 0 || r.hub.Watches[other].Clock.Mid%86400 != 23*3600 {
		t.Fatal("post recovery", d, r.hub.Watches[other])
	}
	r.seatOrder(0, 1, "localPrime", 0)
	if d.hour(a) != 23 || d.Override != 0 {
		t.Fatal("inheritance")
	}
	r.update(t)
}
func TestSovereigntyForeignPermit(t *testing.T) {
	r := defenseTrial(t)
	t0 := *r.tm
	p := r.p[0]
	h := &r.hub
	realm := p.sector
	a := h.Network.Alliances[r.league]
	a.Auto = a.Executor
	h0 := r.p[2]
	r.removeSignatory(a, r.g[2], *r.tm, "撤出")
	r.shiftRealm(h0, mouth{realm, 0}, 10)
	h0.grid.dock(h0)
	medium, large := 5332, 5333
	for _, id := range []int{medium, large} {
		h.Markets.account(h0.ID).at(h0.berth()).addTraded(id, 1)
	}
	arg := workRequest{Action: "yardDeploy", Mode: "corp", Page: "stead", Planet: 1}
	q, v := deckPreview(t, r.World, h0, medium, arg)
	if q.Target == "" {
		t.Fatal("missing initial quote", v.Quote)
	}
	*r.tm += 21 * sovDay
	r.settleAlliances(*r.tm)
	p.grid.systemActivity(60, ore, 15000)
	sheet := readSiteSurvey(t, r.World, h0, medium, "license", 1, 1)
	mid := sheet.Checks[0]
	if mid.Delay != 2 || mid.Factor != 40 || mid.Seconds != 900+3*sovDay || mid.Site != "" {
		t.Fatal("4.0 must allow", mid, h.Watches[realm], t0)
	}
	p.grid.systemActivity(100, 0, 0)
	badDeck(t, r.World, h0, q)
	denyDeck(t, r.World, h0, medium, arg)
	mid = readSiteSurvey(t, r.World, h0, medium, "license", 1, 1).Checks[0]
	if !strings.Contains(mid.Site, "4.0") {
		t.Fatal("missing restriction", mid)
	}
	friend := &stead{Item: medium, Corporation: r.g[1].ID, Realm: realm}
	if h.anchorSeconds(friend, *r.tm) != 900+sovDay {
		t.Fatal("alliance charged delay")
	}
	big := readSiteSurvey(t, r.World, h0, large, "license", 1, 1).Checks[0]
	if big.Site != "" || big.Seconds != 900+3*sovDay {
		t.Fatal("large fit", big)
	}
	x := authorizeYard(t, r.World, h0, large, arg)
	if x.Finish-x.Born != big.Seconds || x.shielded(*r.tm+899) || !x.shielded(*r.tm+900) || !x.shielded(*r.tm+2*sovDay) || x.shielded(x.Finish) {
		t.Fatal("physical construction", x.Finish, x.Born)
	}
}
func defenseChart(t *testing.T, w *World, clock *int64, path string) {
	r := crewTrial(t, w, clock, 3)
	w.settleAlliances(*clock)
	// Age the isolated offices by three days. Use the actual clock scheduler
	// so that the viewer can compare yesterday's lock with today's activity.
	for i, p := range r.p {
		d := w.hub.Watches[p.sector]
		d.Since = *clock - 3*sovDay
		d.At = d.Since
		d.Clock, d.Next = watchPeriod{}, watchPeriod{}
		if i == 2 {
			d.Override = int(*clock/3600%24) + 1
		}
		d.Fleet, d.Ore = []float64{80, 188, 0}[i], []float64{18000, 80000, 0}[i]
		d.Kills, d.Litres = int64(d.Fleet), int64(d.Ore)*1000
	}
	w.hub.recheckDefense(*clock)
	for i, p := range r.p {
		p.grid.systemActivity([]int{25, 260, 4}[i], ore, []int{17070, 147830, 920}[i])
	}
	saveChartFixture(t, w, path, r.p...)
}
