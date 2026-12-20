package sim

import (
	"fmt"
	"math"
	"strings"
	"testing"
	"time"
)

func TestNetGeometry(t *testing.T) {
	key := mouth{1090, farWay(1090, moored, 0, 0)}
	end := axis3{33, 41, 15}
	direction := axis3{3, 4, 12}.direction()
	cross := axis3{-.8, .6, 0}
	f := func(along, abroad float64, id int64) catchField {
		return catchField{ID: id, Item: int(id), Center: end.add(direction.mul(along)).add(cross.mul(abroad)), Radius: 10, From: 100, Until: 200}
	}
	for _, tc := range []struct {
		name   string
		want   float64
		item   int
		fields []catchField
	}{
		{"near", -110, 7, []catchField{f(-100, 0, 7)}},
		{"past", 90, 8, []catchField{f(100, 0, 8)}},
		{"over", -10, 1, []catchField{f(0, 0, 1)}},
		{"tangent", 20, 7, []catchField{f(20, 10, 7)}},
		{"one metre beyond tangent", 0, 0, []catchField{f(20, 10.001, 7)}},
		{"edge half Mm", -500, 2, []catchField{f(-490, 0, 2)}},
		{"edge half Mm downrange", 500, 2, []catchField{f(510, 0, 2)}},
		{"too early", 0, 0, []catchField{f(-490.001, 0, 7)}},
		{"too late", 0, 0, []catchField{f(510.001, 0, 8)}},
		{"three", -59, 6, []catchField{f(45, 0, 5), f(-51, 6, 6), f(-50, 6, 2)}},
		{"equal", 110, 3, []catchField{f(120, 0, 15), f(120, 0, 3)}},
		{"exact", 0, 2, []catchField{f(10, 0, 2)}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			fields := netMap{key: tc.fields}
			for _, now := range []int64{99, 100, 199, 200} {
				o := netOrder{book: &fields, at: now}
				actual, q := o.crossing(key, end, direction, 1e10)
				if tc.item == 0 || now < 100 || now >= 200 {
					if actual != end || q != nil {
						t.Fatal("unwanted contact", actual, q)
					}
					continue
				}
				if q == nil || q.Item != tc.item || q.Shift != int(tc.want*1000) || q.Radius != 10000 || actual.sub(end.add(direction.mul(tc.want))).length() > 1e-5 {
					t.Fatal(now, actual, q)
				}
			}
		})
	}
	field := netMap{key: []catchField{f(-199, 0, 4)}}
	if _, m := (netOrder{book: &field, at: 130}).crossing(key, end, direction, 180); m != nil {
		t.Fatal("behind departure")
	}
}

func netInstall(w *World, way, kind int, center axis3, now int64) *stead {
	x := &stead{ID: w.hub.next(), Item: kind, Owner: "moor", Title: "拦截演习", Realm: 1090, Way: way, Policy: "private", Pad: [3]float64{center.x, center.y, center.z}, Born: now - product(kind).Placement.Wait, Finish: now}
	x.MaxAge = x.Born + product(kind).Placement.Life
	w.hub.publishYard(x)
	return x
}

func TestNetIndex(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := onSurvey(t, w, "tide", 1090, 0)
	for _, id := range []int{5044, 5045, 5046, 5047, 5048, 5049, 5050, 5051, 5052} {
		x := netInstall(w, 0, id, axis3{}, *now+5)
		f := fieldOf(x)
		p.ship.X, p.ship.Y, p.ship.Z = f.Radius, 0, 0
		if p.grid.insideNet(p, *now) || !p.grid.insideNet(p, x.Finish) || p.grid.insideNet(p, x.MaxAge) {
			t.Fatal(id, "incorrect start, boundary or expiry")
		}
		p.ship.X += .001
		if p.grid.insideNet(p, x.Finish) {
			t.Fatal("extended by ship dimensions", id)
		}
		p.ship.X -= .01
		for _, hull := range []int{204, 205, 206, 207} {
			p.Active = hull
			if p.grid.insideNet(p, x.Finish) {
				t.Fatal("passive immunity", hull)
			}
		}
		p.Active = 0
		before := w.hub.nets.fields(x.Realm, x.Way)
		w.hub.dismissPost(x)
		if p.grid.insideNet(p, x.Finish) || len(before) != 1 || before[0] != f {
			t.Fatal("nonpersistent version", id)
		}
	}
}

func makeNetGate(t *testing.T, w *World, p *pilot, mode string) (int, int, axis3, axis3) {
	t.Helper()
	id := p.sector
	dest := geo.Stars[id].Links[0]
	way := gateGrid(id, dest)
	h := radialAnchor(id, way)
	test := &pilot{}
	test.ID = p.ID
	test.ship.RimM = p.ship.RimM
	test.voyage.To = way
	_, test.OrbitKM = gateFlight(mode)
	end := test.destination(id, p.grid.info.Orbit, &h)
	target := waySpace(id, way).add(axis3{end.x - h.X, h.Y - end.y, end.z - h.Z})
	return dest, way, end, chartDirection(p.grid.chartPosition(&p.ship), target)
}

func TestDragReceivingGrid(t *testing.T) {
	for _, pass := range []string{"stop", "drag", "late", "immune", "gone", "manual"} {
		t.Run(pass, func(t *testing.T) {
			w := New()
			now := justiceClock(w)
			p := onSurvey(t, w, "tide", 1090, 0)
			if pass == "immune" {
				p.Active = 204
			}
			mode := "auto"
			if pass == "manual" {
				mode = "manual"
			}
			dest, way, end, d := makeNetGate(t, w, p, mode)
			along := 90.
			if pass == "stop" {
				along = -90
			}
			center := end.add(d.mul(along))
			var x *stead
			if pass != "late" {
				x = netInstall(w, way, 5049, center, *now)
			}
			if w.sectors[1090].outer[way-1] != nil {
				t.Fatal("woke remote grid")
			}
			start := p.Energy
			w.Command(p.ID, gateOrderForTest(1090, dest, mode == "auto"))
			if p.Action != "spool" || p.Energy != start || p.voyage.After != "jump" {
				t.Fatal("rejected", p.Action, p.notices)
			}
			if pass == "late" {
				netInstall(w, way, 5049, center, *now)
			}
			if pass == "gone" {
				w.hub.dismissPost(x)
			}
			for count := 0; count < 1000 && p.Action == "spool"; count++ {
				steps(w, 1)
			}
			if p.Action != "cross" || p.Inbound == nil || p.Energy >= start {
				t.Fatal("launch", p.Action, p.notices, p.Energy)
			}
			if pass == "late" || pass == "immune" {
				if p.Inbound.Intercept != nil || p.voyage.After != "jump" {
					t.Fatal("moved existing flight", p.Inbound)
				}
				return
			}
			n := p.Inbound.Intercept
			if n == nil || n.Shift != int((along-7.5)*1000) || p.voyage.After != "" || p.GateMode != "" {
				t.Fatal("contact", n, p.Inbound, p.voyage)
			}
			p.grid.queueGate(p, gateOrderForTest(1090, dest, false))
			if p.GateMode != "" {
				t.Fatal("queued automatic gate after interception")
			}
			finishAtExit(t, w, p, way)
			wanted := end.add(d.mul(along - 7.5))
			if p.Action == "jump" || p.Docked || p.position().sub(wanted).length() > .001 || math.Abs(p.position().sub(center).length()-7.5) > .001 {
				t.Fatal("landing", p.Action, p.position(), wanted)
			}
			if !strings.Contains(n.message(), "牵滞场") {
				t.Fatal(n)
			}
			t.Log(pass, n.Shift, p.position())
		})
	}
}

func fieldExercise(t *testing.T, w *World, now *int64) (*pilot, *pilot, *pilot, *stead) {
	t.Helper()
	p := supplyCharter(t, w, now, 1090, 80).p[0]
	*now = time.Now().Unix() - 1200
	trialID := func(seat int) string { return fmt.Sprintf("u%016x", 23100+seat) }
	b := onSurvey(t, w, trialID(1), 1090, 0)
	c := slotPilot(t, w, trialID(2), 1090, 0)
	c.deliverHull(204)
	w.Command(c.ID, Command{Op: "board", Item: 204})
	if c.Active != 204 {
		t.Fatal("board shuttle", c.notices)
	}
	c.grid.command(c, Command{Op: "undock"})
	_, way, end, d := makeNetGate(t, w, b, "manual")
	center := end.add(d.mul(-78))
	acquire(t, w, p, 5049, 1)
	doDeck(t, w, p, 5049, workRequest{Action: "load", Count: 1})
	p.grid.command(p, Command{Op: "undock"})
	w.placeInRealm(p, mouth{1090, way}, center.add(axis3{-1, 0, 0}))
	x := authorizeYard(t, w, p, 5049, workRequest{Action: "yardDeploy", Mode: "public", Aim: "寒潮 · 七号浮标"})
	if !mobileNet(x) || x.plotCenter().sub(center).length() > 1e-7 {
		t.Fatal("wrong post", x.Pad, center)
	}
	steps(w, 6)
	if p.grid.insideNet(p, *now) {
		t.Fatal("started early")
	}
	if _, sf := p.grid.activeFields(); len(sf) > 0 {
		t.Fatal("announced early", sf)
	}
	*now = time.Now().Unix() - 15
	steps(w, 6)
	if !p.grid.insideNet(p, *now) {
		t.Fatal("inoperative")
	}
	if _, sf := p.grid.activeFields(); len(sf) != 1 || sf[0].Radius != 7500 || sf[0].Ship != postID(x.ID) {
		t.Fatal("silent post", sf)
	}
	p.ship.X, p.ship.Y, p.ship.Z = center.x-32, center.y+12, center.z-5
	w.placeInRealm(c, mouth{1090, way}, center.add(axis3{5, -1, 1}))
	return p, b, c, w.hub.Yards[x.ID]
}
func TestNetPersistence(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p, _, c, x := fieldExercise(t, w, now)
	back := deckReload(t, w)
	u, h := back.registry[p.ID], back.registry[c.ID]
	steps(back, 6)
	if u.grid.insideNet(u, *now) || h.grid.insideNet(h, *now) || u.grid != h.grid {
		t.Fatal("restored position", u.position(), h.position())
	}
	if _, sf := u.grid.activeFields(); len(sf) != 1 || sf[0].Radius != 7500 || sf[0].Ship != postID(x.ID) {
		t.Fatal("on restore", sf)
	}
	u.ship.X, u.ship.Y, u.ship.Z = x.Pad[0]-1, x.Pad[1], x.Pad[2]
	if !u.grid.insideNet(u, *now) {
		t.Fatal("restored field")
	}
	doDeck(t, back, u, 0, workRequest{Action: "yardScoop", Ticket: x.ID})
	if u.grid.insideNet(u, *now) || len(back.hub.nets.fields(1090, x.Way)) != 0 {
		t.Fatal("scooped field still active")
	}
	if _, sf := u.grid.activeFields(); len(sf) > 0 {
		t.Fatal("announced after scoop", sf)
	}
	*now = x.MaxAge
	if len(w.hub.nets.fields(1090, x.Way)) != 1 {
		t.Fatal("unrelated world")
	}
	if _, sf := p.grid.activeFields(); len(sf) > 0 {
		t.Fatal("announced on expiry", sf)
	}
	steps(w, 6)
	if len(w.hub.nets.fields(1090, x.Way)) != 0 {
		t.Fatal("stale after expiry")
	}
}
func TestNetLocal(t *testing.T) {
	w := New()
	now := justiceClock(w)
	way := gateGrid(1090, geo.Stars[1090].Links[0])
	p := onSurvey(t, w, "tide", 1090, way)
	z := p.grid
	goal := flightCenter(&z.gate)
	p.ship.X, p.ship.Y, p.ship.Z = goal.x-218, goal.y, goal.z
	center := goal.add(axis3{-67, 0, 0})
	netInstall(w, way, 5049, center, *now)
	w.Command(p.ID, Command{Op: "slip", Origin: 1091, Item: way, Target: z.gate.ID})
	if p.Action != "align" {
		t.Fatal("alignment", p.Action, p.notices)
	}
	for i := 0; i < 500 && p.Action == "align"; i++ {
		steps(w, 1)
	}
	if p.Action != "slip" || p.Inbound == nil || p.Inbound.Intercept == nil {
		t.Fatal("local", p.Action, p.notices)
	}
	steps(w, p.Inbound.Ticks)
	if !z.insideNet(p, *now) || math.Abs(p.position().sub(center).length()-7.5) > .001 {
		t.Fatal("local landing", p.position(), center)
	}
	charge := p.Energy
	p.slipToMark(Entity{ID: localFix, X: 200, Y: 200, Z: 50})
	if p.Action == "align" || p.Energy != charge {
		t.Fatal("held", p.Action)
	}
	p.rest()
	p.ship.X = center.x - 3
	w.Command(p.ID, Command{Op: "move", Mode: "leaveField", Origin: 1091, Item: way, Value: p.Active, X: 201})
	if p.Action != "move" || math.Abs(p.point.X-(center.x-7.75)) > 1e-6 {
		t.Fatal("helm", p.Action, p.point, p.position(), p.notices)
	}
	for i := 0; i < 1500 && p.Action == "move"; i++ {
		steps(w, 1)
	}
	if z.insideNet(p, *now) || p.Action != "idle" {
		t.Fatal("still held", p.Action, p.position())
	}
	p.slipToMark(Entity{ID: localFix, X: 200, Y: 200, Z: 50})
	if p.Action != "align" {
		t.Fatal("still denied", p.Action, p.notices)
	}
}
func TestNetAlternateExit(t *testing.T) {
	for _, edge := range []bool{true, false} {
		w := New()
		now := justiceClock(w)
		p := onSurvey(t, w, "helm", 1090, 0)
		origin := axis3{133, 67, 118}
		if edge {
			origin.x = p.grid.limitKM() - .1
		}
		p.ship.X, p.ship.Y, p.ship.Z = origin.x, origin.y, origin.z
		a := origin.add(axis3{-4, 0, 0})
		b := origin.add(axis3{4, 0, 0})
		netInstall(w, 0, 5049, a, *now)
		if !edge {
			netInstall(w, 0, 5049, b, *now)
		}
		to, ok := p.grid.leaveField(p, *now)
		if !ok || to.sub(a).length() < 7.749 || !p.grid.inside(to.x, to.y, to.z) {
			t.Fatal("no exit", to, ok)
		}
		if !edge && (math.Abs(to.sub(b).length()-7.75) > .001 || math.Abs(to.sub(a).length()-7.75) > .001) {
			t.Fatal("not the intersection", to)
		}
	}
}

func TestNetFormation(t *testing.T) {
	for _, escort := range []bool{false, true} {
		w := New()
		now := justiceClock(w)
		p := onSurvey(t, w, "leader", 1090, 0)
		to := gateGrid(1090, geo.Stars[1090].Links[0])
		leg := ConvoyLeg{1, 1090, 0, to}
		h := radialAnchor(1090, to)
		d := chartDirection(waySpace(1090, 0), waySpace(1090, to))
		center := flightCenter(&h).add(d.mul(-90))
		netInstall(w, to, 5048, center, *now)
		if escort {
			p.grid.dock(p)
			askLaunch(w, p, "undock", to)
			for i := 0; i < 480 && p.Action == "standby"; i++ {
				steps(w, 1)
			}
			if !p.crossing() || p.launch == nil || p.Inbound.Intercept == nil || !p.launch.diverted {
				t.Fatal("escort", p.Action, p.notices)
			}
			pos := p.launch.group.Seats[1].point()
			if math.Abs(pos.sub(center).length()-40) > .001 || p.Drop.point().sub(pos).length() < .01 {
				t.Fatal("escort position", pos, p.Drop)
			}
			finishAtExit(t, w, p, to)
			if p.launch != nil || p.Pilotage != nil || math.Abs(p.position().sub(center).length()-40) > .001 {
				t.Fatal("guide", p.Pilotage, p.position())
			}
		} else {
			q := onSurvey(t, w, "escort", 1090, 0)
			q.Active = 204
			for _, a := range []*pilot{p, q} {
				if err := w.EnrolWing(a.ID, leg); err != nil {
					t.Fatal("wing", err)
				}
			}
			steps(w, readyTicks)
			if _, _, err := w.CheckWing(leg, []string{p.ID, q.ID}, true); err != nil {
				t.Fatal("commit", err)
			}
			if p.Inbound.Intercept == nil || q.Inbound.Intercept != nil || p.Wing == nil || p.Wing != q.Wing {
				t.Fatal("mixed group")
			}
			finishAtExit(t, w, p, to)
			if math.Abs(p.position().sub(center).length()-40) > .001 || q.position().sub(center).length() < 65 || q.grid != p.grid {
				t.Fatal("positions", p.position(), q.position())
			}
		}
	}
}
func TestNetMargin(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p, _, _, x := fieldExercise(t, w, now)
	p.ship.Y, p.ship.Z = x.Pad[1], x.Pad[2]
	for _, d := range []float64{-.0001, 0, .0001} {
		p.ship.X = x.Pad[0] + 7.5 + d
		v := p.grid.readNet(p, *now)
		if v.Source != postID(x.ID) || v.Margin != 0 || v.Depth > 0 != (d <= 0) || p.grid.insideNet(p, *now) != (d <= 0) {
			t.Fatal("sub-metre decision", d, v)
		}
	}
}
