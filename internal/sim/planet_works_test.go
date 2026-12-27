package sim

import (
	"encoding/json"
	"reflect"
	"testing"
)

func TestPlanetMillConservation(t *testing.T) {
	// Every industrial commodity uses its actual catalogue recipe. Inspect
	// each intermediate tick, then replay from a single cold snapshot.
	for _, raw := range byBranch["raw"] {
		item, need, duration := millRecipe(raw)
		if item == 0 || need*20 != 3000 || int64(duration)*shiftTick*20 != 1800 {
			t.Fatal("recipe drift", raw, item, need, duration)
		}
	}
	for _, planet := range []int{1, 2, 3, 5, 7} {
		body, _ := bodyAt(0, planet)
		for slot, a := range airChart(body).Sites {
			start := int64(1950000000)
			pad := siteGrid(a)
			raw := landMaterials(0, planet)[slot]
			old := surfaceWorks{Raw: raw, Site: pad, Last: start, Levels: [bayCount]int{1, 1, 1, 1, 1}}
			v := old.spec(0, planet, pad)
			s := &landingStation{Ready: start}
			if v.Dose <= 0 || v.Haul != 28 || v.Power < v.Watt {
				t.Fatal(v)
			}
			live := old
			for k := 1; k <= 220; k++ {
				now := start + int64(k)*shiftTick
				live = live.settle(v, now)
				if live != old.settle(v, now+shiftTick-1) || !live.valid(0, planet, pad, s) {
					t.Fatal("schedule or material drift", k, live)
				}
				if live.Made == 1 && live.First == now {
					if old.settle(v, now-1).First != 0 || live.First < start+int64(v.Ticks+2)*shiftTick {
						t.Fatal("too early")
					}
				}
			}
			if live.Made <= 0 || live.Made != int64(live.Stock) {
				t.Fatal("no product", live)
			}
			end := start + int64(3650*86400)
			full := live.settle(v, end)
			if full != old.settle(v, end) || full.Stock != v.StoreLimit || full.Pit != v.PitLimit || full.Feed != v.FeedLimit || full.Batch != 0 || full.Cycles != 0 || !full.valid(0, planet, pad, s) {
				t.Fatal("did not back up", full)
			}
			later := full.settle(v, end+86400)
			later.Last = end
			if later != full {
				t.Fatal("full store kept producing")
			}
			old.Levels[kilnBay] = 2
			dark := old.spec(0, planet, pad)
			backup := old.settle(dark, end)
			if backup.Mined != 0 || backup.condition(dark) != "供电不足" {
				t.Fatal("brownout", backup)
			}
			backup.Levels[powerBay] = 2
			if again := backup.settle(backup.spec(0, planet, pad), end+shiftTick); again.Made != 0 || again.Mined != int64(v.Intake) {
				t.Fatal("retroactive production", again)
			}
			old.Paused = true
			if old.settle(v, end).Mined > 0 {
				t.Fatal("paused")
			}
			far := surfacePoint{0, 0}
			old.Site = far
			if old.spec(0, planet, pad).Haul >= v.Haul {
				t.Fatal("distance has no effect")
			}
		}
	}
}

func TestDistrictWorks(t *testing.T) {
	w, p, now := fleetOwner(t)
	id := p.ID
	const planet = 3
	x := customsLanding(t, w, p, now, planet)
	openLanding(t, w, p, now, x, 0)
	g := w.hub.Network.member(id)
	other := slotPilot(t, w, "tenant", 0, 0)
	raw := landMaterials(0, planet)[0]
	site := func() *planetDistrict { return w.hub.district(0, planet) }
	s := site().Stations[0]
	q := workRequest{Page: "planet", Action: "plantBuild", Ticket: s.ID, Planet: planet, Mode: "kit"}
	denyDeck(t, w, other, raw, q)
	bad := q
	bad.Slot = 1
	denyDeck(t, w, p, raw, bad)
	bad = q
	bad.Ticket = x.ID
	denyDeck(t, w, p, raw, bad)
	bad = q
	bad.Aim = "mine"
	bad.X = -1
	denyDeck(t, w, p, raw, bad)
	before := p.Credits
	stale, view := deckPreview(t, w, p, raw, q)
	if view.Quote.Charge != 20700 || site().Works[0] != nil || p.Credits != before {
		t.Fatal(view.Quote)
	}
	doDeck(t, w, p, raw, q)
	w.Command(id, stale)
	m := site().Works[0]
	if m == nil || m.First != 0 || p.Credits != before-20700 {
		t.Fatal(m)
	}
	b, _ := bodyAt(0, planet)
	at := siteGrid(airChart(b).Sites[0])
	flow := m.spec(0, planet, at)
	freeze := w.Freeze()
	denyDeck(t, w, p, raw, q)
	q.Action, q.Mode = "plantSwitch", "pause"
	*now += 30
	doDeck(t, w, p, raw, q)
	timeStopped := *now
	fullStop := *site().Works[0]
	*now += 86400
	q.Mode = "run"
	doDeck(t, w, p, raw, q)
	started := site().Works[0]
	if fullStop.Mined < 1 || started.Last != *now || started.Mined != fullStop.Mined || started.Made != 0 || fullStop.Last != timeStopped {
		t.Fatal("credited pause", started)
	}
	q.Action, q.Count = "plantSend", 2
	denyDeck(t, w, p, flow.Item, q)
	*now += 600
	frozen := started.settle(flow, *now)
	if frozen.Made < 3 || frozen.First == 0 {
		t.Fatal(frozen)
	}
	denyDeck(t, w, other, flow.Item, q)
	denyDeck(t, w, p, raw, q)
	doDeck(t, w, p, flow.Item, q)
	if m.First != 0 || site().Works[0].Sent != 2 || site().Works[0].Stock != frozen.Stock-2 || site().Works[0].First != frozen.First {
		t.Fatal("wrong manifest")
	}
	box := func() *orbitalBond { return w.hub.Markets.Investors[id].bondAt(0, planet) }
	if box() == nil || box().Office[flow.Item] != 2 || len(w.hub.Markets.Investors[id].Lands) != 0 {
		t.Fatal("bonded cargo or colony slot", box())
	}
	_, snapshot := freeze()
	var old ledger
	if json.Unmarshal(snapshot, &old) != nil || !reflect.DeepEqual(*old.district(0, planet).Works[0], *m) {
		t.Fatal("mutated snapshot")
	}
	w = deckReload(t, w)
	p = w.registry[id]
	if box() == nil || box().Office[flow.Item] != 2 || site().Stations[0].Corporation != g.ID {
		t.Fatal("reload")
	}
	collect := workRequest{Page: "planet", Action: "piCollect", Planet: planet, Count: 1}
	doDeck(t, w, p, flow.Item, collect)
	if box().Office[flow.Item] != 1 {
		t.Fatal("customs draw")
	}
	center := matchCenter(climate(0, planet))
	acquire(t, w, p, center, 1)
	doDeck(t, w, p, center, workRequest{Page: "planet", Action: "piStart", Planet: planet, X: 4050, Y: 5110})
	if box() != nil || w.hub.Markets.Investors[id].Lands[0].Office[flow.Item] != 1 {
		t.Fatal("lost bonded manifest")
	}
	doDeck(t, w, p, flow.Item, q)
	if w.hub.Markets.Investors[id].Lands[0].Office[flow.Item] != 3 {
		t.Fatal("two customs limits")
	}
	w = deckReload(t, w)
	p = w.registry[id]
	doDeck(t, w, p, 0, workRequest{Page: "planet", Action: "piRemove", Planet: planet})
	w = deckReload(t, w)
	p = w.registry[id]
	bonds := w.hub.Markets.Investors[id].bondIndex()
	if box() == nil || box().Office[flow.Item] != 3 || len(bonds) != 1 || bonds[0] != [2]int{0, planet} {
		t.Fatal("removing a surface plot removed private orbital goods", bonds)
	}
	collect.Count = 3
	doDeck(t, w, p, flow.Item, collect)
	denyDeck(t, w, p, flow.Item, collect)
	q.Action, q.Mode, q.Node, q.Count = "plantBuild", "bay", kilnBay, 0
	doDeck(t, w, p, raw, q)
	*now += 200
	q.Node = powerBay
	prior := site().Works[0].Made
	doDeck(t, w, p, raw, q)
	if site().Works[0].Made != prior {
		t.Fatal("unpowered kiln")
	}
	for _, f := range []func(*surfaceWorks){
		func(m *surfaceWorks) { m.Stock++ },
		func(m *surfaceWorks) { m.Mined++ },
		func(m *surfaceWorks) { m.Levels[3] = 4 },
		func(m *surfaceWorks) { m.Last = 1 },
		func(m *surfaceWorks) { m.Batch = 4 },
	} {
		corrupt := *site().Works[0]
		f(&corrupt)
		if corrupt.valid(0, planet, at, s) {
			t.Fatal("malformed mill accepted")
		}
	}
}

func TestDistrictYardClearance(t *testing.T) {
	w, p, now := fleetOwner(t)
	x := customsLanding(t, w, p, now, 3)
	openLanding(t, w, p, now, x, 0)
	base := w.hub.district(0, 3)
	b, _ := bodyAt(0, 3)
	c := airChart(b)
	at := c.Sites[0]
	sky := p.grid.approachChart(c, p.ID, *now)
	roof := worksRoofs[1]
	site := at.At.offsetMeters(roof[0], roof[1], c.Radius)
	e := &nearFlight{world: sky}
	e.At = site
	e.Height = at.H + 4
	raw := landMaterials(0, 3)[0]
	q := workRequest{Page: "planet", Action: "plantBuild", Ticket: base.Stations[0].ID, Planet: 3, Mode: "kit"}
	doDeck(t, w, p, raw, q)
	p.grid.syncStations(p, e, *now)
	if !e.construction || e.world.industrial(0) {
		t.Fatal("plant intersected active lander")
	}
	e.Height = at.H + 64
	p.grid.syncStations(p, e, *now)
	if e.construction || !e.world.industrial(0) || e.world.industrial(1) {
		t.Fatal("wrong industrial site")
	}
	n := 0
	e.world.obstacles(at.At, 160, func(f solidFeature) {
		if f.Kind == 5 && f.Salt >= 10 && f.Salt < 13 {
			n++
		}
	})
	if n != 3 {
		t.Fatal("missing industrial collision", n)
	}
	if e.world.Ports.Mills[0]&(1<<10) == 0 {
		t.Fatal("no active drill")
	}
	q.Action, q.Mode = "plantSwitch", "pause"
	doDeck(t, w, p, raw, q)
	p.grid.syncStations(p, e, *now)
	if e.world.Ports.Mills[0]>>10 != 0 || !e.world.industrial(0) {
		t.Fatal("paused machinery still moving")
	}
}
