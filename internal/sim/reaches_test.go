package sim

import (
	"encoding/json"
	"math"
	"slices"
	"strings"
	"testing"
)

func sounding(t *testing.T, w *World, p *pilot, c Command, want bool) surveySheet {
	t.Helper()
	var b []byte
	if c.Mode == "" {
		b = w.Details(p.ID, Command{Mode: "survey"})
	} else {
		c.Op, c.Origin, c.Item = "explore", p.sector+1, p.grid.info.Orbit
		b = w.Command(p.ID, c)
	}
	var x surveySheet
	if e := json.Unmarshal(b, &x); e != nil || x.Type != "survey" || want && (x.Done != c.Mode || x.Status != "") || !want && (x.Status == "" || x.Done != "") {
		t.Fatalf("%v mode=%s want=%t problem=%s done=%s grid=%d/%d sample=%s", e, c.Mode, want, x.Status, x.Done, p.sector, p.grid.info.Orbit, b[:min(len(b), 123)])
	}
	return x
}
func launchSurvey(t *testing.T, w *World, name string, home int) *pilot {
	t.Helper()
	p := slotPilot(t, w, name, home, 0)
	old := p.Credits
	doDeck(t, w, p, 0, workRequest{Action: "supplyScan"})
	if p.Credits >= old || p.Load[pickArticle("kit", "probe")] != 8 {
		t.Fatal("bundle")
	}
	denyDeck(t, w, p, 0, workRequest{Action: "supplyScan"})
	p.grid.command(p, Command{Op: "undock"})
	if p.Docked {
		t.Fatal("still in port")
	}
	steps(w, p.PortClock.Hold)
	return p
}
func tuneSurvey(t *testing.T, w *World, p *pilot, now *int64, sig string) echoRef {
	t.Helper()
	var pt [3]int
	for slot := 7; slot >= 0; slot-- {
		c := Command{Mode: "pulse", Work: &workRequest{Mode: "focus", Slot: slot, X: pt[0], Y: pt[1], Z: pt[2]}}
		x := sounding(t, w, p, c, true)
		if x.Ready <= *now {
			t.Fatal("instantaneous")
		}
		sounding(t, w, p, c, false)
		*now = x.Ready
		after := sounding(t, w, p, Command{}, true)
		i := slices.IndexFunc(after.Rows, func(r echoRef) bool { return r.Code == sig })
		if i < 0 {
			t.Fatalf("lost echo %s", sig)
		}
		e := after.Rows[i]
		if e.Known {
			return e
		}
		if e.Percent == 0 {
			t.Fatalf("lost signal %s from %+v slot %d", sig, pt, slot)
		}
		pt = e.Point
	}
	t.Fatalf("no 100 percent result on %s", sig)
	return echoRef{}
}
func finishReach(t *testing.T, w *World, p *pilot, way int) {
	t.Helper()
	finishAtExit(t, w, p, way)
	steps(w, 6)
}
func finishAtExit(t *testing.T, w *World, p *pilot, way int) {
	t.Helper()
	prev := p.grid.info.Orbit
	for n := 0; n < 2400 && p.grid.info.Orbit == prev; n++ {
		steps(w, 1)
	}
	if p.grid.info.Orbit != way || p.Docked || p.crossing() {
		t.Fatalf("failed passage %d to %d current %d action %s target %s charge %d", prev, way, p.grid.info.Orbit, p.Action, p.Target, p.Energy)
	}
}
func TestSurveyWormhole(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := launchSurvey(t, w, "sonar", 0)
	q := sounding(t, w, p, Command{}, true)
	if !q.Powered || q.Array != 8 || q.Impulse < 40 || len(q.Rows) < 9 {
		t.Fatalf("bad instruments %+v %d %d %d", q.Can, q.Array, q.Impulse, len(q.Rows))
	}
	x := w.hub.Tunnels[0]
	dest := x.Ends[1]
	code := tagFor(x.ID, 0)
	if x.ID == 0 || nightClass(dest.Realm) != 1 {
		t.Fatalf("baseline lane %+v", x)
	}
	i := slices.IndexFunc(q.Rows, func(r echoRef) bool { return r.Code == code })
	if i < 0 || q.Rows[i].Title != "" || q.Rows[i].Point != [3]int{} || q.Rows[i].Known {
		t.Fatal("hidden point leaked")
	}
	warp := Command{Mode: "warp", Target: code}
	sounding(t, w, p, warp, false)
	for _, r := range w.hub.lanes(dest.Realm, *now) {
		if r.ID == x.ID {
			t.Fatal("silent return discovered")
		}
	}
	e := tuneSurvey(t, w, p, now, code)
	if e.Title != "天然虫洞" || e.Range < 1 {
		t.Fatal(e)
	}
	sounding(t, w, p, warp, true)
	finishReach(t, w, p, x.Ends[0].Way)
	if p.grid.riftBeacon == nil || p.grid.riftBeacon.Kind != "hole" {
		t.Fatal("missing physical entrance")
	}
	d := sounding(t, w, p, Command{}, true)
	if d.Hole == nil || d.Hole.ID != x.ID {
		t.Fatal("missing hole")
	}
	through := Command{Mode: "through", Ref: x.ID}
	p.ship.X, p.ship.Y, p.ship.Z = 5.2, 0, 0
	sounding(t, w, p, through, false)
	p.ship.X = 4.9
	p.stats.Drive.HotMass = d.Hole.Size + 1
	p.BoostTicks = 1
	sounding(t, w, p, through, false)
	p.setStats()
	p.BoostTicks = 0
	m := p.launchMass()
	a := sounding(t, w, p, through, true)
	if a.Realm != dest.Realm || a.Site != dest.Way || a.Hole == nil || !a.Hole.Return || a.Hole.Lock != 0 || a.Class != 1 || p.grid.info.Security != -1 || len(p.grid.neighbors) != 0 || w.hub.Tunnels[0].Left != x.Left-int64(m) {
		t.Fatal("return or mass", a.Realm, a.Site, a.Hole)
	}
	var onArrival brief
	if err := json.Unmarshal(w.Details(p.ID, Command{Op: "brief"}), &onArrival); err != nil || onArrival.Offers == nil || len(onArrival.Offers) != 0 || onArrival.Facilities != (facilities{}) {
		t.Fatal("unexpected host or missing private feed", err, onArrival.Offers)
	}
	sounding(t, w, p, Command{Mode: "save", Note: "回家"}, true)
	if err := json.Unmarshal(w.Details(p.ID, Command{Op: "brief"}), &onArrival); err != nil || len(onArrival.Career.Markers) == 0 {
		t.Fatal("missing return pin", err)
	}
	if p.Markers[len(p.Markers)-1].Orbit != dest.Way {
		t.Fatal("bookmark not saved")
	}
	// No membership, local roster, or direct outbound slips into host space.
	host := slotPilot(t, w, "hidden", hostStar(dest.Realm), 0)
	if slices.Contains(w.Audience(host.ID, false), p.ID) || slices.Contains(w.Audience(p.ID, false), host.ID) {
		t.Fatal("audience mixed")
	}
	w.Command(p.ID, Command{Op: "dock", Origin: p.sector + 1, Item: a.Site})
	if p.Docked || p.Action == "spool" {
		t.Fatal("escaped through host")
	}
	w = deckReload(t, w)
	p = w.registry["sonar"]
	sounding(t, w, p, through, false)
	*now += 10
	steps(w, 1)
	ensureReturnRange(t, w, p)
	b := sounding(t, w, p, through, true)
	if b.Realm != 0 || b.Hole == nil || b.Hole.Lock != *now+290 {
		t.Fatal("bad polarization", b.Hole)
	}
	sounding(t, w, p, through, false)
	*now += 289
	sounding(t, w, p, through, false)
	*now++
	x = w.hub.Tunnels[0]
	x.Left = 1
	x.Last = *now
	w.hub.Tunnels[0] = x
	ensureReturnRange(t, w, p)
	c := sounding(t, w, p, through, true)
	if c.Hole != nil || p.grid.realm() != dest.Realm || w.hub.Tunnels[0].ID == x.ID {
		t.Fatal("collapse")
	}
	sounding(t, w, p, through, false)
	w = deckReload(t, w)
	if w.registry["sonar"].grid.realm() != dest.Realm {
		t.Fatal("lost stranded pilot")
	}
}
func TestSurveyTopology(t *testing.T) {
	w := New()
	now := justiceClock(w)
	seen := map[int]int{}
	for i := 0; i < SectorCount+reachCount; i++ {
		class := nightClass(i)
		seen[class]++
		if i >= SectorCount && nightIndex()[hostStar(i)] != i {
			t.Fatal("address collision")
		}
		for j := 0; j < laneCount(i); j++ {
			x := w.hub.seedTunnel(i, j, *now)
			if !x.valid(i*4+j, w.hub.Serial) || x.remaining(x.Until) != 0 {
				t.Fatalf("lane %d %d %#v", i, j, x)
			}
			if class <= 6 {
				next := w.hub.seedTunnel(i, j, *now)
				if nightClass(x.Ends[1].Realm) != nightClass(next.Ends[1].Realm) {
					t.Fatalf("class changed in static %d", i)
				}
			}
		}
	}
	if seen[1] != 358 || seen[6] != 118 || seen[9] != 281 || seen[12] != 1 || seen[13] != 25 {
		t.Fatal(seen)
	}
}
func TestSurveyOreAndIdentity(t *testing.T) {
	w := New()
	justiceClock(w)
	p := launchSurvey(t, w, "miner", 0)
	q := sounding(t, w, p, Command{}, true)
	i := slices.IndexFunc(q.Rows, func(r echoRef) bool { return r.Group == "矿群" })
	if i < 0 || !q.Rows[i].Public {
		t.Fatal("no public anomaly")
	}
	cmd := Command{Mode: "warp", Target: q.Rows[i].Code}
	sounding(t, w, p, cmd, true)
	finishReach(t, w, p, p.voyage.To)
	z := p.grid
	if len(z.rocks) != 6 {
		t.Fatal("missing physical ore")
	}
	before := z.rocks[0].HP
	if n := z.extract(&z.rocks[0].Entity, math.MaxInt); n != before {
		t.Fatal(n)
	}
	w = deckReload(t, w)
	p = w.registry["miner"]
	steps(w, 111)
	if len(p.grid.rocks) != 6 || p.grid.rocks[0].HP != 0 {
		t.Fatal("lost depletion across save")
	}
	for j := range p.grid.rocks {
		p.grid.extract(&p.grid.rocks[j].Entity, math.MaxInt)
	}
	q = sounding(t, w, p, Command{}, true)
	if !q.Room.Empty || q.Room.Ore != 0 || slices.ContainsFunc(q.Rows, func(e echoRef) bool { return e.Code == cmd.Target }) {
		t.Fatal("depleted site still active")
	}
	if !strings.Contains(q.Room.Title, "潮汐") {
		t.Fatal("survey changed")
	}
	deckReload(t, w)
}

func beatSurvey(t *testing.T, w *World, p *pilot) {
	t.Helper()
	z := p.grid
	for i := 0; i < 260; i++ {
		r := z.space.raid
		if r == nil {
			if i > 1 {
				return
			}
		} else {
			for _, b := range r.units {
				if b.HP > 0 {
					z.hitInvader(p, &b.Entity, 100000)
				}
			}
			if z.space.raid == nil {
				return
			}
		}
		steps(w, 1)
	}
	t.Fatal("watch did not finish")
}
func standAt(p *pilot, x float64) {
	p.course("move", "")
	p.stop()
	p.rest()
	p.ship.X, p.ship.Y, p.ship.Z = x, 0, 0
}
func TestSurveyDeadspace(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := launchSurvey(t, w, "lantern", 0)
	sounding(t, w, p, Command{}, true)
	var s surveySite
	for _, r := range w.hub.Sites {
		if farKind(r.Way) == compound {
			s = r
		}
	}
	if s.ID == 0 || s.Rooms < 2 {
		t.Fatal(s)
	}
	tag := tagFor(s.ID, 0)
	tuneSurvey(t, w, p, now, tag)
	sounding(t, w, p, Command{Mode: "warp", Target: tag}, true)
	finishReach(t, w, p, s.Way)
	gate := Command{Mode: "step", Ref: s.ID}
	standAt(p, 103)
	sounding(t, w, p, gate, false)
	standAt(p, 3)
	p.Active = 7
	sounding(t, w, p, gate, false)
	p.Active = 0
	for i := 1; i <= s.Rooms; i++ {
		p.Energy = 100
		sounding(t, w, p, gate, true)
		finishReach(t, w, p, s.Way+i)
		r := sounding(t, w, p, Command{}, true)
		if r.Room == nil || r.Room.Open || r.Room.Stage != i || p.grid.space.raid == nil {
			t.Fatal("watch", i, r.Room)
		}
		standAt(p, 2)
		sounding(t, w, p, gate, false)
		loot := Command{Mode: "loot", Ref: s.ID}
		sounding(t, w, p, loot, false)
		beatSurvey(t, w, p)
		sounding(t, w, p, loot, true)
		sounding(t, w, p, loot, false)
		if i == 1 {
			w = deckReload(t, w)
			p = w.registry["lantern"]
			steps(w, 5)
			if p.grid.space.raid != nil {
				t.Fatal("cleared room respawned")
			}
			sounding(t, w, p, loot, false)
		}
	}
	sounding(t, w, p, gate, false)
	q := sounding(t, w, p, Command{}, true)
	if !q.Room.Open || q.Room.Stage != s.Rooms || !q.Room.Empty || q.Room.Spoils {
		t.Fatal(q.Room)
	}
	deckReload(t, w)
}
func TestSurveyVault(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := launchSurvey(t, w, "thrush", 0)
	sounding(t, w, p, Command{}, true)
	var s surveySite
	for _, r := range w.hub.Sites {
		if farKind(r.Way) == dataVault {
			s = r
		}
	}
	code := tagFor(s.ID, 0)
	tuneSurvey(t, w, p, now, code)
	sounding(t, w, p, Command{Mode: "warp", Target: code}, true)
	finishReach(t, w, p, s.Way)
	open := Command{Mode: "decode", Ref: s.ID}
	standAt(p, 5.5)
	sounding(t, w, p, open, false)
	standAt(p, 4.5)
	sounding(t, w, p, open, false)
	lockSurvey(t, w, p)
	for n := 0; n < 2; n++ {
		a := sounding(t, w, p, open, true)
		if a.Room.Decode == nil || a.Room.Decode.Board[24].Kind != "clear" {
			t.Fatalf("no lattice %+v", a.Room)
		}
		if slices.ContainsFunc(a.Room.Decode.Board[:], func(c cipherTile) bool { return c.Kind == "core" }) {
			t.Fatal("core exposed")
		}
		sounding(t, w, p, Command{Mode: "open", Ref: s.ID, Slot: 5}, false)
		sounding(t, w, p, Command{Mode: "abort", Ref: s.ID}, true)
	}
	sounding(t, w, p, open, false)
	open.Slot = 1
	sounding(t, w, p, open, false)
	e := p.grid.crate(1)
	if e == nil || distance(&p.ship, e) < 5 {
		t.Fatal("dispersal", e)
	}
	p.ship.X, p.ship.Y, p.ship.Z = e.X+4.5, e.Y, e.Z
	sounding(t, w, p, open, false)
	lockSurvey(t, w, p)
	sounding(t, w, p, open, true)
	d := p.lattice
	d.Board[25] = cipherTile{"core", 5}
	move := Command{Mode: "open", Ref: s.ID, Slot: 25, Value: d.Revision}
	sounding(t, w, p, move, true)
	sounding(t, w, p, move, false)
	move.Value++
	sounding(t, w, p, move, true)
	sounding(t, w, p, move, false)
	if p.Load[pickArticle("prize", "index")] != 0 {
		t.Fatal("remote pickup")
	}
	claim := Command{Mode: "collect", Slot: 1, Ref: s.ID}
	sounding(t, w, p, claim, false)
	p.ship.X = e.X + 2.4
	sounding(t, w, p, claim, true)
	sounding(t, w, p, claim, false)
	if p.Load[pickArticle("prize", "index")] == 0 {
		t.Fatal("index not awarded")
	}
	w = deckReload(t, w)
	p = w.registry["thrush"]
	sounding(t, w, p, open, false)
}
func openLine(t *testing.T, w *World, p *pilot, weather, grade int) Command {
	t.Helper()
	id := byBranch["filament"][7*weather+grade]
	if !p.rewardCargo(id, p.apertureSeats()) {
		t.Fatal("grant")
	}
	return Command{Mode: "abyss", Party: []string{p.ID}, Work: &workRequest{Mode: "accept", Node: id}}
}
func toPlanet(t *testing.T, w *World, p *pilot) {
	t.Helper()
	w.Command(p.ID, Command{Op: "transferOrbit", Origin: p.sector + 1, Item: p.grid.info.Orbit, Value: 4})
	finishReach(t, w, p, 4)
	standAt(p, 3)
	p.Energy = 100
}
func TestSurveyAbyss(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := launchSurvey(t, w, "snow", 0)
	b := launchSurvey(t, w, "rush", 0)
	start := openLine(t, w, p, 0, 0)
	sounding(t, w, p, start, false)
	toPlanet(t, w, p)
	toPlanet(t, w, b)
	off := start
	off.Party = nil
	sounding(t, w, p, off, false)
	rate := p.stats.Energy
	a := sounding(t, w, p, start, true)
	if a.Room == nil || a.Room.Until != *now+1200 || a.Room.Stage != 1 || a.Room.Kind != "abyss" || p.stats.Energy != 2*rate || p.Load[start.Work.Node] != 0 {
		t.Fatal("entry", a.Room, p.stats.Energy, rate)
	}
	id := a.Room.ID
	q := sounding(t, w, b, Command{}, true)
	if len(q.Traces) != 1 || q.Traces[0].Seats != 2 {
		t.Fatal("trace", q.Traces)
	}
	another := openLine(t, w, b, 1, 0)
	sounding(t, w, b, another, false)
	j := Command{Mode: "joinAbyss", Ref: id, Work: &workRequest{Mode: "accept"}, Party: []string{b.ID}}
	sounding(t, w, b, j, false)
	j.Party = append(j.Party, p.ID)
	joined := sounding(t, w, b, j, true)
	if joined.Room.ID != id || p.grid != b.grid {
		t.Fatal("fleet membership")
	}
	w = deckReload(t, w)
	p = w.registry["snow"]
	b = w.registry["rush"]
	steps(w, 5)
	for i := 1; i <= 3; i++ {
		entry := p.grid.info.Orbit
		if r := p.grid.space.raid; r == nil || r.ends != a.Room.Until || r.ID != p.grid.riftBeacon.ID || r.Time != int(a.Room.Until-*now)*5 || p.grid.claimBand(p).Site != "" {
			t.Fatal("unified clock and anchor", i, r)
		}
		standAt(p, 3)
		sounding(t, w, p, Command{Mode: "exit", Ref: id}, false)
		before := p.Credits
		beatSurvey(t, w, p)
		if len(p.grid.space.finds) != 0 || p.Credits != before {
			t.Fatal("ordinary NPC salvage or bounty in pocket")
		}
		e := p.grid.shelf.boxes[0]
		p.grid.breachCase(p, &p.ship, e, 300, "pulse")
		e = p.grid.shelf.boxes[0]
		p.ship.X, p.ship.Y, p.ship.Z = e.X, e.Y, e.Z
		grab := Command{Mode: "loot", Ref: id, Target: e.ID}
		sounding(t, w, p, grab, true)
		sounding(t, w, p, grab, false)
		if i != 3 {
			p.Energy = 100
			sounding(t, w, p, Command{Mode: "step", Ref: id}, true)
			finishReach(t, w, p, entry+1)
		}
	}
	sounding(t, w, p, Command{Mode: "exit", Ref: id}, true)
	if p.grid.info.Orbit != 4 || p.ship.X != 3 || p.stats.Energy != rate || p.Load[pickArticle("prize", "glass")] != 9 {
		t.Fatal("return")
	}
	*now += 1200
	steps(w, 6)
	if !b.Docked || b.grid.port.Kind != "station" || len(b.Load) != 0 || p.Docked {
		t.Fatalf("loss %t/%s/%d", b.Docked, b.grid.port.Kind, len(b.Load))
	}
	deckReload(t, w)
}
func TestSurveyBoundary(t *testing.T) {
	for theme := 0; theme < 5; theme++ {
		w := New()
		justiceClock(w)
		p := launchSurvey(t, w, "tide", 0)
		toPlanet(t, w, p)
		x := sounding(t, w, p, openLine(t, w, p, theme, 0), true)
		if x.Room.Penalty != 30 && x.Room.Penalty != 50 {
			t.Fatal("penalty")
		}
		standAt(p, 100)
		steps(w, 31)
		if !p.Docked || p.Freight != 0 || p.grid.info.Orbit != 0 {
			t.Fatal("loss", theme, p.Docked, p.Freight, p.grid.info)
		}
		deckReload(t, w)
	}
}

func lockSurvey(t *testing.T, w *World, p *pilot) {
	t.Helper()
	z := p.grid
	e := z.riftBeacon
	if e == nil {
		t.Fatal("no archive")
	}
	w.Command(p.ID, Command{Op: "lock", Target: e.ID, Origin: p.sector + 1, Item: z.info.Orbit})
	if z.hasFix(p, e) {
		t.Fatal("instant lock")
	}
	for i := 0; i < 250 && !z.hasFix(p, e); i++ {
		steps(w, 1)
	}
	if !z.hasFix(p, e) {
		t.Fatal("no lock", p.notices)
	}
}
func TestSurveyGas(t *testing.T) {
	w := New()
	justiceClock(w)
	p := slotPilot(t, w, "smoke", 0, 0)
	p.Ranks[6] = 4
	p.setStats()
	teachDeck(t, w, p, 97, 1)
	equipGas(t, w, p)
	p.grid.command(p, Command{Op: "undock"})
	sounding(t, w, p, Command{}, true)
	var s surveySite
	for _, r := range w.hub.Sites {
		if farKind(r.Way) == nebula {
			s = r
		}
	}
	w.shiftRealm(p, mouth{0, s.Way}, 4)
	steps(w, 6)
	gas := Command{Mode: "gas", Ref: s.ID}
	sounding(t, w, p, gas, false)
	lockSurvey(t, w, p)
	sounding(t, w, p, gas, false)
	standAt(p, 1.51)
	sounding(t, w, p, gas, false)
	standAt(p, 1.5)
	p.Energy = 9
	sounding(t, w, p, gas, false)
	p.Energy = 10
	x := sounding(t, w, p, gas, true)
	if x.Room.Drift != 30 || p.Energy != 0 {
		t.Fatal("start", x.Room.Drift, p.Energy)
	}
	steps(w, 149)
	if w.hub.stage(0, s.Way).Ore != s.Ore {
		t.Fatal("premature extraction")
	}
	steps(w, 1)
	if n := w.hub.stage(0, s.Way).Ore; n != s.Ore-10 || n+p.Load[pickArticle("prize", "dust")] != s.Ore {
		t.Fatalf("loss %d/%d", n, s.Ore)
	}
	standAt(p, 7)
	steps(w, 6)
	if p.intakes != (intakeTimers{}) {
		t.Fatal("gas cycle remained active")
	}
	deckReload(t, w)
}

func TestSurveyWeatherContinuity(t *testing.T) {
	for _, theme := range []int{2, 4} {
		w := New()
		justiceClock(w)
		p := launchSurvey(t, w, "pressure", 0)
		toPlanet(t, w, p)
		x := sounding(t, w, p, openLine(t, w, p, theme, 0), true)
		if p.MaxHull != p.Hull || p.MaxShield != p.Shield {
			t.Fatal("lost integrity at entry", theme, p.Hull, p.MaxHull, p.Shield, p.MaxShield)
		}
		p.Hull -= 7
		p.Shield -= 2
		p.regenDelay = 30
		check := [4]int{p.Hull, p.MaxHull, p.Shield, p.MaxShield}
		w = deckReload(t, w)
		p = w.registry["pressure"]
		if actual := [4]int{p.Hull, p.MaxHull, p.Shield, p.MaxShield}; actual != check {
			t.Fatal("reload changed pressure", theme, check, actual)
		}
		standAt(p, 3)
		steps(w, 5)
		beatSurvey(t, w, p)
		entry := p.grid.info.Orbit
		p.Energy = 100
		p.Hull, p.Shield = check[0], check[2]
		p.regenDelay = 30
		sounding(t, w, p, Command{Mode: "step", Ref: x.Room.ID}, true)
		finishReach(t, w, p, entry+1)
		if p.Hull != check[0] || p.MaxHull != check[1] || p.Shield < check[2] || p.MaxShield != check[3] {
			t.Fatal("crossing lost effective strength", theme, check, p.Hull, p.MaxHull, p.Shield, p.MaxShield)
		}
	}
}

func equipGas(t *testing.T, w *World, p *pilot) {
	t.Helper()
	v := stockFit()
	v.Slots[1] = 0
	fitNow(t, w, p, v)
	id := pickArticle("kit", "gas")
	acquire(t, w, p, id, 1)
	doDeck(t, w, p, id, workRequest{Action: "load", Count: 1})
	if p.instrument("gas") {
		t.Fatal("loose harvester used")
	}
	doDeck(t, w, p, id, workRequest{Action: "rackMount", Slot: 1, Mode: "cargo"})
}
