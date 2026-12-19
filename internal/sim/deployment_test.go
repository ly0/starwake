package sim

import "testing"

func TestMoorManifest(t *testing.T) {
	n := 0
	for _, a := range harbors.Articles {
		if a.Branch != "mobile" {
			continue
		}
		n++
		q := a.Placement
		if q == nil || q.Life == 0 && a.Role != "observer" && a.Role != "proxy" || a.Role == "proxy" && q.Life != 0 || a.n("anchor") > 0 && int(q.Wait)*1000 != a.n("anchor") {
			t.Fatal("incomplete", a.ID)
		}
	}
	if n != 63 {
		t.Fatal(n)
	}
	if !((&stead{Item: 5007}).traceRadius() < (&stead{Item: 5005}).traceRadius() && (&stead{Item: 5005}).traceRadius() < (&stead{Item: 5006}).traceRadius()) {
		t.Fatal("sensor calibration ignored")
	}
}

func TestMoorCurtain(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "sails", 0, 0)
	b := slotPilot(t, w, "near", 0, 0)
	provideTrace(t, w, b)
	toPlanet(t, w, b)
	standAt(b, 89)
	teachDeck(t, w, p, 3, 1)
	p.Institute.Bank += 19000
	teachDeck(t, w, p, 3, 3)
	x := openMoor(t, w, p, 5062)
	if x.Finish-*now != 60 || x.MaxAge-*now != 3600 || p.grid.behindCurtain(&p.ship, *now) {
		t.Fatal("veil too soon", x)
	}
	denyDeck(t, w, p, 0, workRequest{Action: "yardScoop", Ticket: x.ID})
	*now = x.Finish
	if got := readBeam(t, w, b, coneAt(b, 3600)); signals(got, "ship") != 0 || signals(got, "structure") != 1 {
		t.Fatal(got)
	}
	if got := readBeam(t, w, p, coneAt(p, 3600)); got.Problem == "" || len(got.Groups) != 0 {
		t.Fatal("asymmetric", got)
	}
	rows := overShips(t, w, b, surveyPad(p, 0), now)
	if len(rows) != 1 || rows[0].Group != "设施" || !rows[0].Known {
		t.Fatal("hidden beacon", rows)
	}
	standAt(b, 25)
	sounding(t, w, b, surveyPad(p, 0), false)
	standAt(b, 34)
	if !b.grid.behindCurtain(&b.ship, *now) {
		t.Fatal("30km")
	}
	standAt(b, 34.01)
	if b.grid.behindCurtain(&b.ship, *now) {
		t.Fatal("30.01km")
	}
	*now = x.MaxAge
	if got := overShips(t, w, b, surveyPad(p, 0), now); len(got) != 1 || got[0].Group != "舰船" {
		t.Fatal("expiry", got)
	}
	deckReload(t, w)
}

func TestMoorLeap(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "helper", 0, 0)
	b := slotPilot(t, w, "dawn", 0, 0)
	b.grid.command(b, Command{Op: "undock"})
	toPlanet(t, w, b)
	teachDeck(t, w, p, 3, 1)
	x := openMoor(t, w, p, 5020)
	r := workRequest{Action: "yardLeap", Ticket: x.ID}
	denyDeck(t, w, b, 0, r)
	*now = x.Finish
	standAt(b, 10)
	denyDeck(t, w, b, 0, r)
	standAt(b, 4.5)
	b.face = heading{9000, 0}
	norm := b.grid.observedSize(&b.ship)
	doDeck(t, w, b, 0, r)
	if b.SlingMS != 12000 || b.grid.observedSize(&b.ship) != norm*250/100 {
		t.Fatal("spool")
	}
	m := b.drive()
	pre, _ := m.advance(b.velocity, axis3{x: m.limit}, 11.8)
	steps(w, jumpPadSteps-1)
	if b.position().sub(axis3{x: 4.5}.add(pre)).length() > 1e-6 || b.SlingMS != 200 {
		t.Fatal("teleported early", b.ship.X, b.SlingMS)
	}
	w.Command(b.ID, Command{Op: "stop"})
	if b.Action != "cruise" {
		t.Fatal(b.Action)
	}
	old := b.position()
	last, vel := m.advance(b.velocity, axis3{x: m.limit}, .2)
	velocity := b.Speed
	steps(w, 1)
	if add := b.ship.X - old.x; b.position().sub(old.add(last).add(axis3{x: 100})).length() > 1e-6 || b.velocity.sub(vel).length() > 1e-6 || b.SlingMS != 0 || b.Speed < velocity || b.grid.observedSize(&b.ship) != norm {
		t.Fatal(add, b.Speed, b.SlingMS)
	}
	doDeck(t, w, p, 0, r)
	steps(w, 15)
	p.haze.Held = 20
	steps(w, 1)
	if p.SlingMS != 0 || p.position().length() > 18 {
		t.Fatal("held")
	}
	p.haze.Held = 0
	standAt(p, 4)
	doDeck(t, w, p, 0, r)
	p.grid.removePost(x.ID)
	w.hub.dismissPost(x)
	steps(w, 1)
	if p.SlingMS != 0 {
		t.Fatal("lost transmitter")
	}
	deckReload(t, w)
}

func TestMoorPosition(t *testing.T) {
	w := New()
	count := 0
	for id := 0; id < SectorCount; id += 149 {
		w.sectors[id].init()
		for way := 0; way < orbitCount; way++ {
			if !validOrbit(id, way) {
				continue
			}
			z := w.sectors[id].arrival(way)
			x := &stead{Realm: id, Way: way, Item: 5006, Pad: [3]float64{10.12, 7.26, -4.39}}
			e := Entity{X: x.Pad[0], Y: x.Pad[1], Z: x.Pad[2]}
			p := &pilot{grid: z, ship: e}
			if d := x.dot().sub(z.chartPosition(&e)).length(); d > 1e-6 {
				t.Fatal(id, way, d)
			}
			p.ship.X++
			if d := x.distance(z, p); d < .94999 || d > .95001 || !x.inRange(z, p, 1) || x.inRange(z, p, .9) {
				t.Fatal("clearance", id, way, d)
			}
			count++
		}
	}
	if count < 450 {
		t.Fatal(count)
	}
	t.Log("independent navigation frames", count)
}
