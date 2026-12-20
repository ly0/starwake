package sim

import (
	"encoding/json"
	"reflect"
	"strings"
	"testing"
)

// Three distinct corporations. The third pilot is not a post manager.
func scoutTest(t *testing.T, hub bool) (*relayTrial, *pilot, *stead, *Entity, Command) {
	t.Helper()
	r := buildRelays(t, 2)
	p, officer := r.p[2], r.p[0]
	x := r.hub.Yards[r.post[0]]
	if hub {
		x = r.hub.Yards[r.hubID[0]]
		stageOrder(r.World, officer, x.Realm, stockpile{5126: 1, 5125: 1, 5128: 1})
		for _, id := range []int{5126, 5125, 5128} {
			doDeck(t, r.World, officer, id, workRequest{Action: "yardFit", Ticket: x.ID})
		}
		x = r.hub.Yards[x.ID]
	}
	p.equip(Command{Op: "purchase", Item: 3}, *r.tm, 0)
	p.equip(Command{Op: "board", Item: 3}, *r.tm, 0)
	if p.Active != 3 {
		t.Fatal("no survey vessel", p.Active, p.notices)
	}
	fitNow(t, r.World, p, fittedShip{Hull: 3})
	mountSystem(t, r.World, p, 8, 7091)
	mountSystem(t, r.World, p, 9, 7085)
	mountSystem(t, r.World, p, 10, 7088)
	p.Docked = false
	pad := axis3{x.Pad[0] + x.rim() + p.ship.rim() + 2, x.Pad[1], x.Pad[2]}
	r.placeInRealm(p, mouth{x.Realm, x.Way}, pad)
	systemsAway(t, r.World, p, pad.x, pad.y)
	p.ship.Z = pad.z
	steps(r.World, 5)
	a := p.grid.posts[x.ID]
	if a == nil {
		t.Fatal("post missing", x)
	}
	c := Command{Mode: "surveyPost", Target: a.ID, Ref: x.ID, Slot: 8, Value: 7091, RunID: p.Equipment.Order}
	return r, p, x, &a.Entity, c
}
func reconFixture(t *testing.T, path, mode string) {
	r, p, x, _, _ := scoutTest(t, mode == "hub")
	if mode == "clock" {
		doDeck(t, r.World, r.p[0], x.Item, workRequest{Action: "yardPermit", Page: "stead", Ticket: x.ID, Slot: 21, Mode: x.Policy, Price: x.Fee})
	}
	saveChartFixture(t, r.World, path, p, r.p[0], r.p[1])
}
func postMove(s *scanDesk, i int) Command {
	return Command{Mode: "readPost", Target: s.Active.Target, Ref: s.Active.Ref, RunID: s.Active.Run, Slot: i, Value: s.Board.Revision}
}
func TestWatchscanOrder(t *testing.T) {
	r, p, x, e, c := scoutTest(t, false)
	w := r.World
	q := sounding(t, w, p, Command{}, true).Recon
	if q == nil || len(q.Sites) == 0 || q.Sites[0].Lock || q.Sites[0].Reason != "" || q.Sites[0].Ref != x.ID || len(q.Choices) != 3 || q.Choices[0].Health != 130 || q.Choices[0].Strength != 45 {
		t.Fatal(q)
	}
	sounding(t, w, p, c, false)
	targetDevice(t, w, p, e)
	before := p.Energy
	for i := range 6 {
		f := c
		switch i {
		case 0:
			f.Ref++
		case 1:
			f.RunID--
		case 2:
			f.Value++
		case 3:
			f.Slot = 9
		case 4:
			f.Slot = 1000
		case 5:
			f.Target += "-new"
		}
		sounding(t, w, p, f, false)
	}
	p.ship.X += 20
	sounding(t, w, p, c, false)
	p.ship.X -= 20
	p.Energy = 0
	sounding(t, w, p, c, false)
	p.Energy = before
	p.Equipment.Instruments[3][8] = -7091
	sounding(t, w, p, c, false)
	p.Equipment.Instruments[3][8] = 7091
	if p.Energy != before || p.lattice != nil {
		t.Fatal("rejected contact changed state")
	}
	q = sounding(t, w, p, c, true).Recon
	if p.Energy != before-q.Choices[0].Draw || q.Active == nil || q.Board == nil || len(q.Records) > 0 {
		t.Fatal(q)
	}
	for i, v := range q.Board.Board {
		if i != 24 && v.Kind != "" && v.Kind != "edge" {
			t.Fatal("hidden node", v)
		}
	}
	sounding(t, w, p, c, false)
	step := postMove(q, 25)
	bad := step
	bad.Slot = 5
	sounding(t, w, p, bad, false)
	bad = step
	bad.RunID++
	sounding(t, w, p, bad, false)
	bad = step
	bad.Mode = "assistPost"
	bad.Lane = 4
	sounding(t, w, p, bad, false)
	q = sounding(t, w, p, step, true).Recon
	sounding(t, w, p, step, false)
	if q.Board.Revision != 2 {
		t.Fatal("unexpected revision", q)
	}
	w.Command(p.ID, Command{Op: "unlock", Origin: p.sector + 1, Item: p.grid.info.Orbit, Target: c.Target})
	steps(w, 1)
	if p.lattice != nil || len(p.Recon) != 0 {
		t.Fatal("lost lock")
	}
	targetDevice(t, w, p, e)
	q = sounding(t, w, p, c, true).Recon
	p.ship.X += 18
	steps(w, 2)
	p.ship.X -= 18
	if p.lattice != nil {
		t.Fatal("lost reach", q)
	}
	sounding(t, w, p, c, true)
	step = postMove(q, 0)
	step.Mode = "releasePost"
	sounding(t, w, p, step, false)
	q = sounding(t, w, p, Command{}, true).Recon
	step = postMove(q, 0)
	step.Mode = "releasePost"
	sounding(t, w, p, step, true)
	if p.lattice != nil || len(p.Recon) > 0 {
		t.Fatal("aborted")
	}
}

func TestWatchscanSnapshot(t *testing.T) {
	for _, hub := range []bool{false, true} {
		r, p, x, e, c := scoutTest(t, hub)
		w, manager := r.World, r.p[0]
		targetDevice(t, w, p, e)
		c.Slot, c.Value = 9, 7085
		q := sounding(t, w, p, c, true).Recon
		if q.Board.Strength != 35 || q.Board.Max != 110 || len(p.Recon) != 0 {
			t.Fatal(q.Board)
		}
		// This test controls the board to keep the last command deterministic.
		// The Chrome fixtures have no such control.
		d := p.lattice
		d.Board[25] = cipherTile{"core", 1}
		d.Revealed[25] = true
		if hub {
			doDeck(t, w, manager, 5126, workRequest{Action: "yardPrioritize", Page: "stead", Ticket: x.ID, Node: 1, Link: 0})
		} else {
			doDeck(t, w, manager, x.Item, workRequest{Action: "yardPermit", Ticket: x.ID, Slot: 20, Mode: "private", Price: 6})
		}
		expected := w.hub.Yards[x.ID].observed(*r.tm, 7085)
		if expected.Pending.Due == 0 && !hub || hub && (len(expected.Parts) != 4 || expected.Parts[0].Item != 5126 || !expected.Parts[1].On) {
			t.Fatal("wrong test state", expected)
		}
		y := viewCabinet(t, w, p, x.ID)
		if y.Settings == nil || y.Settings.Timer != 0 || y.Settings.Shift.Due != 0 || y.Overview != nil || hub && (y.Load != nil || len(y.Settings.Parts) > 0) || y.Settings.Fuel != 0 {
			t.Fatal("leak", y.Settings)
		}
		raw, _ := json.Marshal(q)
		if strings.Contains(string(raw), "hourChange") || strings.Contains(string(raw), "upgrades") || strings.Contains(string(raw), "core") || strings.Contains(string(raw), "actor") {
			t.Fatal("premature publication")
		}
		step := postMove(q, 25)
		report := sounding(t, w, p, step, true).Recon
		if report.Active != nil || report.Board != nil || len(report.Records) != 1 || !reflect.DeepEqual(report.Records[0], expected) || !report.Records.valid() {
			t.Fatal(report, expected)
		}
		sounding(t, w, p, step, false)
		if len(manager.Recon) > 0 || len(p.Recon) != 1 {
			t.Fatal("duplicate/shared report")
		}
		if hub {
			doDeck(t, w, manager, logisticsNet, workRequest{Action: "yardPrioritize", Page: "stead", Ticket: x.ID, Node: 1, Link: 0})
		} else {
			doDeck(t, w, manager, x.Item, workRequest{Action: "yardPermit", Ticket: x.ID, Slot: 21, Mode: "public"})
		}
		if reflect.DeepEqual(w.hub.Yards[x.ID].observed(*r.tm, 7085), expected) {
			t.Fatal("test state hasn't changed")
		}
		c.Slot, c.Value = 10, 7088
		if q = sounding(t, w, p, c, true).Recon; q.Board.Max != 80 || len(q.Board.Belt) != 1 {
			t.Fatal(q)
		}
		r.update(t)
		p = r.p[2]
		if p.lattice != nil || len(p.Recon) != 1 || !reflect.DeepEqual(p.Recon[0], expected) {
			t.Fatal("durable archive", p.Recon, expected)
		}
	}
}

func TestWatchscanHistory(t *testing.T) {
	r, p, _, e, c := scoutTest(t, false)
	targetDevice(t, r.World, p, e)
	for i := range reconLimit + 3 {
		*r.tm++
		p.Energy = 100
		q := sounding(t, r.World, p, c, true).Recon
		d := p.lattice
		d.Board[25] = cipherTile{"core", 24}
		d.Revealed[25] = true
		d.Belt[0] = cipherTile{"wave", 20}
		use := postMove(q, 25)
		use.Mode, use.Lane = "assistPost", 1
		q = sounding(t, r.World, p, use, true).Recon
		if q.Active != nil {
			q = sounding(t, r.World, p, postMove(q, 25), true).Recon
		}
		if len(q.Records) != min(reconLimit, i+1) || q.Records[0].At != *r.tm {
			t.Fatal("history", i, q)
		}
	}
	r.update(t)
	a := r.p[2].Recon
	if !a.valid() || a[reconLimit-1].At != *r.tm-reconLimit+1 {
		t.Fatal(a)
	}
	a[0].Pending = defenseShift{Hour: 25, Due: *r.tm}
	if a.valid() {
		t.Fatal("accepted invalid reported hour")
	}
	a[0].Pending = defenseShift{}
	a[0].Parts = []observedUpgrade{{5127, true}}
	if a.valid() {
		t.Fatal("accepted mismatched observation")
	}
}
func TestDefenseClockSchedule(t *testing.T) {
	r := buildRelays(t, 2)
	id := r.post[0]
	owner := r.p[0]
	req := workRequest{Action: "yardPermit", Page: "stead", Ticket: id, Mode: "corp", Slot: 12, Price: 3}
	denyDeck(t, r.World, r.p[2], relayItem, req)
	cmd, d := deckPreview(t, r.World, owner, relayItem, req)
	if d.Quote == nil || !strings.Contains(d.Quote.Warning, "30") || r.hub.Yards[id].Shift.Due != 0 {
		t.Fatal(d.Quote)
	}
	*r.tm += 10
	var reply workView
	if err := json.Unmarshal(r.Command(owner.ID, cmd), &reply); err != nil || reply.Done != req.Action {
		t.Fatal(err, reply.Message)
	}
	x := r.hub.Yards[id]
	pending := defenseShift{Hour: 12, Due: *r.tm + 30*86400}
	if x.Timer != 0 || x.Shift != pending || x.Fee != 3 || x.Policy != "corp" || !x.validClock() {
		t.Fatal(x.Timer, x.Shift, pending)
	}
	*r.tm += 360
	req.Price++
	doDeck(t, r.World, owner, relayItem, req)
	r.update(t)
	owner = r.p[0]
	d1 := viewCabinet(t, r.World, owner, id)
	d2 := viewCabinet(t, r.World, r.p[2], id)
	if d1.Settings.Shift != pending || d2.Settings.Shift.Due != 0 {
		t.Fatal("shared or reset pending hour")
	}
	req.Slot = 0
	doDeck(t, r.World, owner, relayItem, req)
	if r.hub.Yards[id].Shift.Due != 0 {
		t.Fatal("failed to cancel")
	}
	req.Slot = 13
	doDeck(t, r.World, owner, relayItem, req)
	*r.tm++
	req.Slot = 14
	doDeck(t, r.World, owner, relayItem, req)
	stamp := *r.tm + defenseDelay
	x = r.hub.Yards[id]
	if x.Shift.Due != stamp || x.Shift.Hour != 14 || x.advance(stamp-1).Timer != 0 {
		t.Fatal("failed replacement")
	}
	y := x.advance(stamp)
	if y.Timer != 14 || y.Shift.Due != 0 || x.Timer != 0 {
		t.Fatal("boundary or copy-on-write")
	}
	y.planHour(0, stamp)
	if y.Shift.Due != stamp+defenseDelay || !y.validClock() {
		t.Fatal(y)
	}
	y.Wounds[0] = 24
	y.Reinforced = stamp + defenseDelay + 60
	y.Recover = stamp + defenseDelay + 100
	if y.advance(y.Recover-1).Timer != 14 || y.advance(y.Recover).Timer != 0 || y.advance(y.Recover).Shift.Due != 0 {
		t.Fatal("must wait for damage to clear")
	}
}
func TestDefenseClockSilo(t *testing.T) {
	w := New()
	clock := justiceClock(w)
	trial := siloField(t, w, clock, false)
	x := w.hub.Yards[trial.key].clone()
	next := (x.Timer + 7) % 24
	x.planHour(next, *clock)
	previous := x.raidWindow(x.Shift.Due)
	y := x.advance(x.Shift.Due)
	if y.Timer != next || y.Silo != previous || x.Silo.Open == y.Silo.Open {
		t.Fatal("redrew an announced raid", y.Silo, previous)
	}
	if y.raidWindow(y.Silo.closes()) != y.drawWindow(y.Silo.closes()) {
		t.Fatal("new hour ignored")
	}
}
