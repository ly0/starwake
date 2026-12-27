package sim

import (
	"math"
	"slices"
	"testing"
)

func TestOuterFamilies(t *testing.T) {
	w := New()
	raw, moons, fractured, unavailable := 0, 0, 0, 0
	by := map[int]int{}
	for id := SectorCount; id < SectorCount+reachCount; id++ {
		if shattered(id) {
			fractured++
			by[nightClass(id)]++
		}
		if numWorlds(id) < 1 || numWorlds(id) > 15 {
			t.Fatal(id)
		}
		for no := 1; no <= numWorlds(id); no++ {
			raw++
			m := moonCensus(id, no)
			if shattered(id) && m != 0 {
				t.Fatal(id, no, m)
			}
			moons += m
			if climate(id, no) == 9 {
				unavailable++
			}
			if outerRadius(id, no) < 1000 {
				t.Fatal(id, no)
			}
			for k := 0; k <= m; k++ {
				w := farWay(id, outerPlanet, no+16*k, 0)
				if !farValid(hostStar(id), w) || farKind(w) != outerPlanet {
					t.Fatal("invalid", id, w)
				}
				point := reachPoint(hostStar(id), w)
				if point.length() < .25*kmAU || math.IsNaN(point.length()) {
					t.Fatal("position", id, point)
				}
			}
			if farValid(hostStar(id), farWay(id, outerPlanet, no+16*(m+1), 0)) {
				t.Fatal("nonexistent satellite", id)
			}
		}
		last := laneCount(id) - 1
		if nightClass(id) == 13 {
			for i := 0; i <= last; i++ {
				x := w.hub.seedTunnel(id, i, w.now())
				if harbors.Passages[x.Profile][4] != 5000000 {
					t.Fatal("heavy access", id)
				}
			}
		}
		if shattered(id) && nightClass(id) != 12 && laneDestination(id, last, 911) < 7 {
			t.Fatal("no normal link", id)
		}
	}
	if raw != 21754 || moons != 107519 || fractured != 101 || unavailable != 670 || by[13] != 25 || by[12] != 1 {
		t.Fatal(raw, moons, fractured, unavailable, by)
	}
}
func TestOuterColony(t *testing.T) {
	w, p, clock := fleetOwner(t)
	id, no := SectorCount, 5
	center := matchCenter(climate(id, no))
	p.equip(Command{Op: "purchase", Item: 5}, *clock, 0)
	p.equip(Command{Op: "board", Item: 5}, *clock, 0)
	if p.Active != 5 {
		t.Fatal("ship")
	}
	acquire(t, w, p, center, 1)
	doDeck(t, w, p, center, workRequest{Action: "yardLoad", Count: 1})
	p.grid.command(p, Command{Op: "undock"})
	w.shiftRealm(p, mouth{id, farWay(id, aperture, 88, 0)}, 4)
	r := workRequest{Page: "planet", Action: "piStart", Sector: id, Planet: no, X: 4500, Y: 4800}
	denyDeck(t, w, p, center, r)
	sounding(t, w, p, Command{Mode: "planet", Value: no}, true)
	finishReach(t, w, p, mainLane(id, no))
	if stationWorld(id, no) {
		// This outer-world fixture has a settled port but no surviving
		// orbital office. Its address must never alias the host star's.
		denyDeck(t, w, p, center, r)
		former := w.hub.next()
		s := &landingStation{ID: w.hub.next(), Corporation: w.hub.Network.member(p.ID).ID, Anchor: former, Started: *clock - landingBuildSeconds, Ready: *clock}
		w.hub.publishDistrict(&planetDistrict{Realm: id, Planet: no, Stations: [3]*landingStation{s}})
	}
	doDeck(t, w, p, center, r)
	if len(p.Truss) != 0 || w.hub.Markets.Investors[p.ID].fieldAt(hostStar(id), no) != nil {
		t.Fatal("host leak")
	}
	q := workTx{z: p.grid, h: &w.hub, p: p, now: *clock}
	if q.surveyRange(hostStar(id)) || !q.surveyRange(id) || q.taxPolicy(id, no).Open {
		t.Fatal("host data leak")
	}
	r.Action = "piPreset"
	r.Count = 24
	doDeck(t, w, p, landMaterials(id, no)[0], r)
	*clock += 7200
	w = deckReload(t, w)
	p = w.registry[p.ID]
	if p.grid.realm() != id || p.grid.info.Orbit != mainLane(id, no) {
		t.Fatal("lost outer planet")
	}
	_, _ = deckPreview(t, w, p, 0, workRequest{Page: "planet", Sector: id, Planet: no})
	c := w.hub.Markets.Investors[p.ID].fieldAt(id, no)
	if c == nil || len(c.Pins) != 3 || c.Pins[1].Moved == 0 {
		t.Fatal("no extraction", c)
	}
	m := moonCensus(id, no)
	sounding(t, w, p, Command{Mode: "planet", Value: no, Slot: m + 1}, false)
	if m > 0 {
		sounding(t, w, p, Command{Mode: "planet", Value: no, Slot: m}, true)
		finishReach(t, w, p, farWay(id, outerPlanet, no+16*m, 0))
	}
}
func TestOuterFractured(t *testing.T) {
	w, p, now := fleetOwner(t)
	id := SectorCount + reachCount - 2
	p.grid.command(p, Command{Op: "undock"})
	w.shiftRealm(p, mouth{id, farWay(id, aperture, 9, 0)}, 4)
	denyDeck(t, w, p, 6828, workRequest{Page: "planet", Action: "piStart", Planet: 1, Sector: id})
	var target surveySite
	for _, x := range w.hub.sitesIn(id, p.ID, *now) {
		if x.Tier > 3 {
			t.Fatal(x.Tier)
		}
		if farKind(x.Way) == frostField {
			target = x
		}
	}
	if target.ID == 0 {
		t.Fatal("missing ice field")
	}
	w.shiftRealm(p, mouth{id, target.Way}, 4)
	z := p.grid
	steps(w, 8)
	if len(z.rocks) != 6 || z.space.raid != nil || slices.ContainsFunc(z.rocks, func(d deposit) bool { return d.Variant != ice }) {
		t.Fatal("arrived", len(z.rocks))
	}
	deadline := w.hub.stage(id, target.Way).Watch
	if deadline-*now < 15*60 || deadline-*now > 20*60 {
		t.Fatal("first arrival", deadline-*now)
	}
	*now = deadline - 1
	steps(w, 6)
	if z.space.raid != nil {
		t.Fatal("early sentry")
	}
	*now++
	steps(w, 6)
	if z.space.raid == nil {
		t.Fatal("late sentry")
	}
	deckReload(t, w)
}
func TestSteadResourceClock(t *testing.T) {
	w := New()
	clock := justiceClock(w)
	for _, kind := range []int{4, 6} {
		id, planet := 0, 0
	outer:
		for _, i := range moveBand(9) {
			for no := 1; no <= numWorlds(i); no++ {
				if climate(i, no) == kind {
					id = i
					planet = no
					break outer
				}
			}
		}
		if planet == 0 {
			t.Fatal(kind)
		}
		v := planetFlux(id, planet)
		if v.Interval != 3600 || v.Output == 0 {
			t.Fatal(v)
		}
		x := &stead{Item: 6833, Realm: id, Planet: planet, Finish: *clock, Ready: *clock}
		y := x
		for j := int64(0); j < 41; j++ {
			y = w.hub.updateResources(y, *clock+3600*j)
		}
		z := w.hub.updateResources(x, *clock+40*3600+2800)
		if y.Secured != z.Secured || y.Surplus != z.Surplus || z.Secured != 20*v.Output || x.Turn != 0 {
			t.Fatal(kind, v, z, y)
		}
		last := w.hub.updateResources(y, *clock+40*3600+3599)
		if last != y {
			t.Fatal("duplicate")
		}
		z = w.hub.updateResources(z, *clock+86400*3650)
		if z.Secured != v.Safe || z.Surplus != v.Free {
			t.Fatal("cap", z)
		}
	}
}
func TestSteadHubPower(t *testing.T) {
	w := New()
	clock := justiceClock(w)
	id := moveBand(9)[0]
	k := pickArticle("frontier", "hub")
	v := product(5066)
	if v.n("workerYield") <= 0 {
		t.Fatal("workforce")
	}
	x := &stead{Item: k, Realm: id, Turn: *clock + 3600, Locker: stockpile{7084: 2 * v.n("upkeep")}, Parts: []hardpoint{{Item: v.ID, On: true, Done: *clock}}}
	u := w.hub.energyAccount(x, *clock)
	if u.Labor != v.n("workerYield") || len(u.Excluded) != 0 {
		t.Fatal(u)
	}
	y := w.hub.updateResources(x, *clock+7200)
	if !y.Parts[0].On || y.Locker[7084] != 0 {
		t.Fatal("charge")
	}
	z := w.hub.updateResources(y, *clock+10800)
	if z.Parts[0].On || !y.Parts[0].On || x.Locker[7084] == 0 {
		t.Fatal("fuel")
	}
}
