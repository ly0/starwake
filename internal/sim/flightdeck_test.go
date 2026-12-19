package sim

import (
	"encoding/json"
	"math"
	"slices"
	"strings"
	"testing"
)

func airOrder(t *testing.T, w *World, p *pilot, c Command, ok bool) wingStatus {
	t.Helper()
	c.Op = "air"
	c.Origin = p.sector + 1
	c.Item = p.grid.info.Orbit
	c.Value = p.Active
	var r wingStatus
	data := w.Command(p.ID, c)
	if err := json.Unmarshal(data, &r); err != nil || r.Type != "wingStatus" || ok != (r.Problem == "") || ok && r.Done != c.Mode {
		t.Fatalf("air reply %s want %v got %s err %v %q", c.Mode, ok, r.Problem, err, data[:min(125, len(data))])
	}
	return r
}
func airframe(t *testing.T, w *World, p *pilot, k, n int) {
	t.Helper()
	acquire(t, w, p, k, n)
	doDeck(t, w, p, k, workRequest{Action: "bayIn", Count: n})
}
func patrolOne() int {
	return matchArticle("patrol", func(x article) bool { return x.Role == "patrol" && x.Volume == 5000 && x.Tier == 1 && !x.Field })
}
func waitCraft(t *testing.T, w *World, p *pilot) {
	t.Helper()
	for i := 0; i < 2400 && len(p.air) > 0; i++ {
		steps(w, 1)
	}
	if len(p.air) != 0 {
		t.Fatal("failed recall", p.notices)
	}
}
func fixCraft(t *testing.T, w *World, p *pilot, e *Entity) {
	t.Helper()
	z := p.grid
	w.Command(p.ID, Command{Op: "lock", Target: e.ID, Origin: p.sector + 1, Item: z.info.Orbit})
	for n := 0; n < 100 && !z.hasFix(p, e); n++ {
		steps(w, 1)
	}
	if !z.hasFix(p, e) {
		t.Fatal("no fix", e, p.notices)
	}
}
func TestFlightDeckCustody(t *testing.T) {
	w := New()
	clock := justiceClock(w)
	p := slotPilot(t, w, "birds", 0, 0)
	k := patrolOne()
	airframe(t, w, p, k, 3)
	if p.bayUsage(0).Room != 15 {
		t.Fatal("physical volume")
	}
	acquire(t, w, p, k, 1)
	denyDeck(t, w, p, k, workRequest{Action: "bayIn", Count: 1})
	v := stockFit()
	v.Slots[droneSlot] = 27
	if _, err := p.priceFitting(v); err == "" {
		t.Fatal("overbooked bay")
	}
	airOrder(t, w, p, Command{Mode: "launch", Slot: 1}, false)
	p.grid.command(p, Command{Op: "undock"})
	a := airOrder(t, w, p, Command{Mode: "launch", Slot: 1}, false)
	if !strings.Contains(a.Problem, "需要") {
		t.Fatal("missing skill", a.Problem)
	}
	p.grid.dock(p)
	teachDeck(t, w, p, 25, 1)
	doDeck(t, w, p, k, workRequest{Action: "bayGroup", Node: 1, Slot: 4})
	p.grid.command(p, Command{Op: "undock"})
	airOrder(t, w, p, Command{Mode: "launch"}, false)
	if len(p.air) > 0 {
		t.Fatal("partial launch")
	}
	f := airOrder(t, w, p, Command{Mode: "launch", Ref: 4}, true)
	if len(f.Crew) != 3 || f.Load.Band != 5 || f.Load.Air != 1 || f.Crew[0].Vessel == "" || f.Allow.Reach != 25 {
		t.Fatal(f)
	}
	z := p.grid
	d := p.air[1]
	d.X = p.ship.X + 11
	airOrder(t, w, p, Command{Mode: "hold"}, true)
	steps(w, 2)
	w = deckReload(t, w)
	p = w.registry["birds"]
	if p.unit(1).Moor == nil || p.unit(1).Moor.Until != *clock+7200 || p.air[1] != nil {
		t.Fatal("duplicate stored craft")
	}
	airOrder(t, w, p, Command{Mode: "launch", Slot: 1}, false)
	airOrder(t, w, p, Command{Mode: "link", Slot: 1}, true)
	z = p.grid
	d = p.air[1]
	e := &d.Entity
	z.strikeKite(p, &p.ship, e, e.Shield+4, "pulse")
	if p.unit(1).Lost != 4 {
		t.Fatal("lost hull damage")
	}
	airOrder(t, w, p, Command{Mode: "recall"}, true)
	steps(w, 2)
	if p.air[1] == nil {
		t.Fatal("instant recall")
	}
	waitCraft(t, w, p)
	p.grid.dock(p)
	denyDeck(t, w, p, k, workRequest{Action: "bayOut", Node: 1})
	doDeck(t, w, p, k, workRequest{Action: "bayRepair", Node: 1})
	doDeck(t, w, p, k, workRequest{Action: "bayOut", Node: 1})
	p.grid.command(p, Command{Op: "undock"})
	airOrder(t, w, p, Command{Mode: "launch", Slot: 2}, true)
	z.strikeKite(p, &p.ship, &p.air[2].Entity, math.MaxInt, "pulse")
	if p.unit(2) != nil || len(p.air) != 0 {
		t.Fatal("destroyed craft was returned")
	}
	w = deckReload(t, w)
	if len(w.registry[p.ID].Bay.Units) != 1 {
		t.Fatal("damaged bay save")
	}
}
func TestFlightDeckMine(t *testing.T) {
	w := New()
	justiceClock(w)
	p := slotPilot(t, w, "bees", 0, 0)
	p.Ranks[6] = 3
	p.setStats()
	teachDeck(t, w, p, 30, 1)
	k := matchArticle("harvest", func(x article) bool { return x.Role == "mine" && x.Volume == 5000 && x.Tier == 1 && !x.Field })
	airframe(t, w, p, k, 1)
	p.grid.command(p, Command{Op: "undock"})
	x := sounding(t, w, p, Command{}, true)
	i := slices.IndexFunc(x.Rows, func(e echoRef) bool { return e.Group == "矿群" })
	sounding(t, w, p, Command{Mode: "warp", Target: x.Rows[i].Code}, true)
	finishReach(t, w, p, p.voyage.To)
	standAt(p, 0)
	e := &p.grid.rocks[0].Entity
	start := e.HP
	airOrder(t, w, p, Command{Mode: "launch"}, true)
	c := Command{Mode: "work", Target: e.ID}
	airOrder(t, w, p, c, false)
	fixCraft(t, w, p, e)
	airOrder(t, w, p, c, true)
	steps(w, 300)
	if e.HP != start || p.Cargo != 0 {
		t.Fatal("extracted or delivered too early")
	}
	for i := 0; i < 440 && p.Cargo == 0; i++ {
		steps(w, 1)
	}
	if p.Cargo < 1 || start-e.HP != p.Cargo {
		t.Fatal(e.HP, start, p.Cargo, p.notices)
	}
	airOrder(t, w, p, Command{Mode: "recall"}, true)
	waitCraft(t, w, p)
	deckReload(t, w)
}
func TestFlightDeckEscort(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "hawker", 0, 0)
	k := patrolOne()
	airframe(t, w, p, k, 1)
	teachDeck(t, w, p, 25, 1)
	p.grid.command(p, Command{Op: "undock"})
	s := w.hub.createSite(0, skirmish, 1, *now)
	w.hub.setSite(s)
	w.shiftRealm(p, mouth{0, s.Way}, 11)
	standAt(p, 7)
	q := onSurvey(t, w, "witness", 0, s.Way)
	steps(w, 17)
	z := p.grid
	airOrder(t, w, p, Command{Mode: "launch"}, true)
	fixCraft(t, w, p, &q.ship)
	c := Command{Mode: "work", Target: q.ID}
	airOrder(t, w, p, c, false)
	if p.Law.Criminal != 0 {
		t.Fatal("illegal action on refused order")
	}
	e := &z.space.raid.units[0].Entity
	hp := e.HP + e.Shield
	fixCraft(t, w, p, e)
	c.Target = e.ID
	airOrder(t, w, p, c, true)
	for i := 0; i < 80 && e.HP+e.Shield == hp; i++ {
		steps(w, 1)
	}
	if e.HP+e.Shield >= hp {
		t.Fatal("no effect", p.notices)
	}
	w.Command(p.ID, Command{Op: "unlock", Target: e.ID, Origin: 1, Item: s.Way})
	steps(w, 2)
	if d := p.air[1]; d == nil || d.mark != nil {
		t.Fatal("no automatic disengage")
	}
	airOrder(t, w, p, Command{Mode: "recall"}, true)
	waitCraft(t, w, p)
	deckReload(t, w)
}
func TestFlightDeckVolume(t *testing.T) {
	seen := 0
	for _, v := range harbors.Articles {
		if v.Group != "drone" {
			continue
		}
		seen++
		ship := 7
		if v.Branch == "harvest" {
			ship = 2
		}
		b := hangarAt(ship, "")
		var room yardTally
		room.include(&v, max(1, v.n("count")), ship, true)
		if !room.fits(b) || room.Band > b.Band {
			t.Fatalf("unusable model %d %+v %+v", v.ID, room, b)
		}
	}
	if seen != 239 {
		t.Fatal(seen)
	}
}

func TestFlightDeckPermanentPort(t *testing.T) {
	w, p, now := fleetOwner(t)
	*now += anchorWeek
	id := pickArticle("haven", "haven")
	acquire(t, w, p, id, 1)
	x := authorizeYard(t, w, p, id, workRequest{Action: "yardDeploy", Mode: "corp", Planet: 1, Slot: 18})
	*now = x.Finish
	req := func(op string) workRequest { return workRequest{Action: op, Ticket: x.ID, Page: "stead"} }
	core := matchArticle("heart", func(v article) bool { return v.n("key") == x.coreType() })
	acquire(t, w, p, core, 1)
	doDeck(t, w, p, core, req("yardCore"))
	*now += 900
	service := pickArticle("service", "clones")
	acquire(t, w, p, service, 1)
	doDeck(t, w, p, service, req("yardFit"))
	fuel := pickArticle("stores", "fuel")
	acquire(t, w, p, fuel, 1800)
	r := req("yardFuel")
	r.Count = 1800
	doDeck(t, w, p, fuel, r)
	doDeck(t, w, p, service, req("yardEnable"))
	var light, heavy, support int
	for _, k := range byBranch["fighter"] {
		v := product(k)
		if v.n("bay") != 1 || v.Field || v.n("count") < 2 {
			continue
		}
		switch v.Role {
		case "light":
			light = k
		case "support":
			support = k
		case "heavy":
			heavy = k
		}
	}
	if light*heavy*support == 0 {
		t.Fatal("missing types", light, heavy, support)
	}
	airframe(t, w, p, light, 1)
	acquire(t, w, p, light, 1)
	doDeck(t, w, p, light, workRequest{Action: "bayFill", Node: 1, Count: 1})
	for _, k := range []int{support, support, heavy, light, light} {
		airframe(t, w, p, k, 1)
	}
	p.grid.command(p, Command{Op: "undock"})
	sounding(t, w, p, Command{Mode: "yard", Ref: x.ID}, true)
	finishReach(t, w, p, x.Way)
	if p.grid.posts[x.ID] == nil {
		t.Fatal("missing post")
	}
	standAt(p, x.rim()+2)
	airOrder(t, w, p, Command{Mode: "launch", Slot: 1}, false)
	doDeck(t, w, p, 0, req("yardChair"))
	launch := func(i int, ok bool) wingStatus { return airOrder(t, w, p, Command{Mode: "launch", Slot: i}, ok) }
	launch(1, true)
	launch(2, true)
	launch(3, false)
	launch(4, false)
	q := launch(5, true)
	if q.Allow.Posts != [4]int{3, 3, 1, 0} || q.Load.Posts != [4]int{3, 2, 1, 0} || q.Load.Tubes != 0 {
		t.Fatal(q)
	}
	launch(6, false)
	base := &p.grid.posts[x.ID].Entity
	for tube, serial := range []int{1, 2, 5} {
		d := p.air[serial]
		if d.tube != tube+1 || d.post != x.ID || math.Abs(distance(&d.Entity, base)-.65) > 1e-6 ||
			q.Crew[serial-1].Tube != d.tube || q.Crew[serial-1].Platform != base.ID || math.Abs(q.Crew[serial-1].Range-.65) > 1e-6 {
			t.Fatalf("expected real structure exit, flight %d tube %d post %d gap %v", serial, d.tube, d.post, distance(&d.Entity, base))
		}
	}
	doDeck(t, w, p, 0, req("yardChair"))
	waitCraft(t, w, p)
	rest := p.unit(1).Rest - *now
	if rest != int64((product(light).n("refit")*2+999)/1000) {
		t.Fatal("rest", rest)
	}
	p.unit(1).Shield = 0
	p.unit(3).Moor = &stray{System: 0, Orbit: x.Way, Until: *now + 7200}
	*now += rest
	p.bayClock(*now)
	if p.unit(1).Rest != 0 || p.unit(1).Shield != p.unit(1).shieldMax() || p.unit(3) == nil {
		t.Fatal("repair or early expiry")
	}
	*now += 7200 - rest
	p.bayClock(*now)
	if p.unit(3) != nil {
		t.Fatal("late expiry")
	}
}
func TestHarborWarpClock(t *testing.T) {
	w := New()
	justiceClock(w)
	p := slotPilot(t, w, "faster", 0, 0)
	p.mind = neuralEffects{"warp": 18}
	longest := 0
	for i := 1; i < len(geo.Stars[p.sector].Ways); i++ {
		if n := transitTime(p.sector, 0, i, p.Class); n > longest {
			longest = n
			p.voyage = transit{To: i, Frames: n}
		}
	}
	p.grid.planCrossing(p, nil)
	v, f := p.voyage, p.Inbound
	if f == nil || v.Frames >= longest || v.Frames != f.Ticks || f.Rate <= geo.WarpSpeed[p.Class] {
		t.Fatal(v, f)
	}
	mid, marks := 0, 0
	for j := 1; j < v.Frames; j++ {
		p.slipTicks = j
		u := p.crossingFraction(j)
		if u <= p.crossingFraction(j-1) || u >= 1 {
			t.Fatal("stalled sample", j, u)
		}
		if p.passingHalfway() {
			mid++
		}
		at := p.grid.pilotTrack(p).at(u)
		way, m, ok := markByDistance(0, 0, v.To, u, at)
		if !ok || !m.clear(0) {
			continue
		}
		if got, ok := readMidpoint(0, way); !ok || got != m {
			t.Fatal("cannot mark", j)
		}
		marks++
	}
	if mid != 1 || marks == 0 {
		t.Fatal(mid, marks)
	}
	p.grid.planCrossing(p, &Wing{Pace: p.Class})
	if p.voyage.Frames != longest || p.Inbound.Rate != geo.WarpSpeed[p.Class] {
		t.Fatal("formation speed must be shared")
	}
}
