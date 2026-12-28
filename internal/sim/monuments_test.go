package sim

import (
	"encoding/json"
	"math"
	"testing"
)

func TestMonumentContracts(t *testing.T) {
	w, p, now := fleetOwner(t)
	const planet = 3
	raw := landMaterials(0, planet)[0]
	b, _ := bodyAt(0, planet)
	c := flightChart(b)
	x := customsLanding(t, w, p, now, planet)
	site := func() *planetDistrict { return w.hub.district(0, planet) }
	guest := slotPilot(t, w, "surveyor", 0, 0)
	at := siteGrid(c.Sites[0])
	q := workRequest{Action: "monument", Page: "planet", Planet: planet, Node: 0, Mode: "restore", Count: 2}
	denyDeck(t, w, p, raw, q)
	openLanding(t, w, p, now, x, 0)
	q.Ticket = site().Stations[0].ID
	denyDeck(t, w, p, raw, q)
	kit := firstRun(t, w, p, 0, planet)
	denyDeck(t, w, p, raw, q)
	old := *site().Works[0]
	encoded, _ := json.Marshal(old)
	var legacy map[string]any
	if json.Unmarshal(encoded, &legacy) != nil || legacy["projects"] != nil {
		t.Fatal("added empty construction records to older saves")
	}
	*now += 607
	denyDeck(t, w, guest, raw, q)
	for _, patch := range []func(*workRequest){
		func(v *workRequest) { v.Ticket++ }, func(v *workRequest) { v.Node = 3 },
		func(v *workRequest) { v.Node = -1 }, func(v *workRequest) { v.Count = 1 },
		func(v *workRequest) { v.Mode = "build" }, func(v *workRequest) { v.Node = 1 },
		func(v *workRequest) { v.Slot = 1 }, func(v *workRequest) { v.Count = 3 },
	} {
		stale := q
		patch(&stale)
		denyDeck(t, w, p, raw, stale)
	}
	kit.Action, kit.Mode = "plantSwitch", "pause"
	doDeck(t, w, p, raw, kit)
	denyDeck(t, w, p, raw, q)
	kit.Mode = "run"
	doDeck(t, w, p, raw, kit)
	before := p.Credits
	frozen := site()
	first, read := deckPreview(t, w, p, raw, q)
	if read.Quote == nil || read.Quote.Charge != refitPrice || before != p.Credits || frozen.Works[0].Projects[0].Kind != 0 {
		t.Fatal("a preview must not charge or build", read.Quote)
	}
	doDeck(t, w, p, raw, q)
	w.Command(p.ID, first)
	line := site().Works[0]
	if p.Credits != before-refitPrice || line.Projects[0].Ready != *now+monumentRefit || line.Projects[0].Kind != 2 || frozen.Works[0].Projects[0].Kind != 0 {
		t.Fatal("replayed confirmation, mutation or invalid construction", line)
	}
	state := func(index int) *monumentFrame {
		v := w.hub.permits(c, guest.ID, *now)
		for _, f := range c.monuments(v.projects, false) {
			if f.Index == index {
				return f
			}
		}
		return nil
	}
	if f := state(1); f == nil || f.Stage != buildSite || !f.Ancient || state(2) != nil {
		t.Fatal("construction must not occupy unused sites")
	}
	base := line.spec(0, planet, at)
	next := q
	next.Mode, next.Node, next.Count = "build", 1, 1
	*now += monumentRefit - 1
	denyDeck(t, w, p, raw, next)
	*now++
	denyDeck(t, w, p, raw, q)
	if state(1).Stage != liveSite {
		t.Fatal("failed to restart")
	}
	doDeck(t, w, p, raw, next)
	if p.Credits != before-refitPrice-monumentPrice || state(1).Stage != liveSite || state(2).Stage != buildSite || state(3) != nil {
		t.Fatal("plots not commissioned independently")
	}
	unfinished := site().Works[0]
	if !site().validMonuments(c) {
		t.Fatal("valid jobs rejected")
	}
	save := *site()
	fail := func(edit func(*surfaceWorks)) {
		bad := *unfinished
		edit(&bad)
		save.Works[0] = &bad
		if save.validMonuments(c) {
			t.Fatal("invalid schedule accepted", bad.Projects)
		}
	}
	fail(func(s *surfaceWorks) { s.Projects[0].Kind = 1 })
	fail(func(s *surfaceWorks) { s.Projects[1].Ready-- })
	fail(func(s *surfaceWorks) { s.Projects[1].Started--; s.Projects[1].Ready-- })
	fail(func(s *surfaceWorks) { s.Projects[1].Kind = 0 })
	id, other := p.ID, guest.ID
	w = deckReload(t, w)
	p, guest = w.registry[id], w.registry[other]
	if *site().Works[0] != *unfinished {
		t.Fatal("lost a contract on reload")
	}
	*now += monumentBuild + 11
	if state(2).Stage != liveSite || state(2).Ancient {
		t.Fatal("wrong handover")
	}
	kit.Mode = "pause"
	doDeck(t, w, p, raw, kit)
	if state(1).Stage != idleSite || state(2).Stage != idleSite {
		t.Fatal("paused line still running machinery")
	}
	kit.Mode = "run"
	doDeck(t, w, p, raw, kit)
	line = site().Works[0]
	fresh := line.spec(0, planet, at)
	if fresh.Haul != base.Haul+8 || fresh.StoreLimit != base.StoreLimit+60 || !line.valid(0, planet, at, site().Stations[0]) {
		t.Fatal("commissioning benefits or inventory", fresh, base)
	}
	if state(2).Stage != liveSite || state(1).Stage != liveSite {
		t.Fatal("restart")
	}
	power := next
	power.Node, power.Count = 2, 3
	doDeck(t, w, p, raw, power)
	*now += monumentBuild - 1
	preview := site().Works[0].settle(fresh, *now)
	if state(3).Stage != buildSite || preview.spec(0, planet, at).Power != base.Power {
		t.Fatal("early power")
	}
	*now += shiftTick + 1
	powered := preview.settle(fresh, *now)
	if state(3).Stage != liveSite || powered.spec(0, planet, at).Power != base.Power+4 || p.Credits != before-refitPrice-2*monumentPrice {
		t.Fatal("wrong power station benefit")
	}
	w = deckReload(t, w)
	if site().Works[0].Projects[2].Kind != 3 {
		t.Fatal("power station lost on reload")
	}
}

// A belt upgrade draws 25 MW before the new generator comes on line.
// Watching the district must neither wait for another order nor write stock.
func TestMonumentGridHandover(t *testing.T) {
	w, p, now := fleetOwner(t)
	const planet = 3
	b, _ := bodyAt(0, planet)
	c := airChart(b)
	x := customsLanding(t, w, p, now, planet)
	openLanding(t, w, p, now, x, 0)
	raw := landMaterials(0, planet)[0]
	kit := firstRun(t, w, p, 0, planet)
	*now += 607
	q := workRequest{Page: "planet", Planet: planet, Ticket: kit.Ticket, Action: "monument", Mode: "build", Node: 2, Count: 3}
	doDeck(t, w, p, raw, q)
	*now += 3 // shift boundary falls three seconds after delivery
	kit.Mode, kit.Node = "bay", beltBay
	doDeck(t, w, p, raw, kit)
	line := w.hub.district(0, planet).Works[0]
	saved := *line
	ready := line.Projects[2].Ready
	at := siteGrid(c.Sites[0])
	if flow := line.spec(0, planet, at); flow.Power != 24 || flow.Watt != 25 {
		t.Fatal("expected temporary outage", flow)
	}
	for _, test := range []struct {
		at    int64
		stage int
	}{
		{ready - 1, buildSite}, {ready, idleSite}, {ready + 2, idleSite}, {ready + 3, liveSite},
	} {
		permit := w.hub.permits(c, p.ID, test.at)
		if int(permit.projects[2])/4 != test.stage || (permit.Mills[0]&(1<<13) != 0) != (test.stage == liveSite) {
			t.Fatal(test, permit.projects[2], permit.Mills[0])
		}
		if saved != *line {
			t.Fatal("clearance changed stock")
		}
	}
}

func TestMonumentOfflineDelivery(t *testing.T) {
	b, _ := bodyAt(0, 3)
	c := airChart(b)
	at := siteGrid(c.Sites[0])
	start := int64(12000)
	s := &landingStation{Ready: start}
	m := surfaceWorks{Raw: landMaterials(0, 3)[0], Site: at, Levels: [bayCount]int{1, 1, 1, 1, 1}, Last: start}
	spec := func(line surfaceWorks) flowSpec { return line.spec(0, 3, at) }
	m = m.settle(spec(m), start+86400)
	old := spec(m)
	if m.Stock != old.StoreLimit {
		t.Fatal("expected full store")
	}
	m.Projects[0] = monumentJob{Kind: 2, Started: m.Last + 7, Ready: m.Last + 7 + monumentRefit}
	m.Projects[1] = monumentJob{Kind: 1, Started: m.Projects[0].Ready, Ready: m.Projects[0].Ready + monumentBuild}
	offline := m
	end := m.Last + 86400
	for now := m.Last + 1; now <= end; now += 3 {
		m = m.settle(spec(m), now)
		if now < m.Projects[0].Ready && (spec(m).StoreLimit > old.StoreLimit || m.Stock != old.StoreLimit) {
			t.Fatal("retroactive bonus")
		}
	}
	m = m.settle(spec(m), end)
	if got := offline.settle(spec(offline), end); got != m || got.Stock != old.StoreLimit+60 || !got.valid(0, 3, at, s) {
		t.Fatal("offline handover changed the ledger", got, m)
	}
}

func TestMonumentTitle(t *testing.T) {
	w, p, now := fleetOwner(t)
	const no = 3
	v := slotPilot(t, w, "newowner", 0, 0)
	g := found(t, w, v, "MINE")
	v.Credits = maxBalance / 2
	x := customsLanding(t, w, p, now, no)
	title := signPlanet(t, w, p, now, x)
	openLanding(t, w, p, now, x, 1)
	openLanding(t, w, p, now, x, 2)
	h := &w.hub
	old := h.district(0, no).Stations[0]
	q := workRequest{Action: "monument", Page: "planet", Planet: no, Node: 0, Ticket: old.ID, Mode: "restore", Count: 2}
	raw := landMaterials(0, no)[0]
	doDeck(t, w, p, raw, q)
	prior := h.district(0, no).Works[0]
	h.dismissPost(x, *now)
	next := customsLanding(t, w, v, now, no)
	cc := matchCenter(climate(0, no))
	acquire(t, w, v, cc, 2)
	doDeck(t, w, v, cc, workRequest{Action: "buildLanding", Planet: no, Ticket: next.ID, Slot: 0, Mode: "annex"})
	*now += landingBuildSeconds
	annex := firstRun(t, w, v, 3, no)
	*now += 600
	duplicate := q
	duplicate.Slot, duplicate.Ticket = 3, annex.Ticket
	denyDeck(t, w, v, raw, duplicate)
	title.Ticket = next.ID
	doDeck(t, w, v, 0, title)
	d := h.district(0, no)
	if d.Owner != g.ID || d.Stations[0].Corporation != g.ID || d.Works[0].Projects != prior.Projects || d.Works[0].Stock < prior.Stock {
		t.Fatal("deed did not follow the surface works")
	}
	q.Node, q.Mode, q.Count = 2, "build", 1
	denyDeck(t, w, p, raw, q)
	doDeck(t, w, v, raw, q)
	w = deckReload(t, w)
	if w.hub.district(0, no).Works[0].Projects[2].Kind != 1 {
		t.Fatal("lost post-claim works")
	}
}

func TestMonumentGeography(t *testing.T) {
	var land, empty, ruins int
	seen := [4]bool{}
	for system := range 48 {
		for planet := 1; planet <= 8; planet++ {
			if !stationWorld(system, planet) {
				continue
			}
			b, ok := bodyAt(system, planet)
			if !ok {
				continue
			}
			c := airChart(b)
			sites := c.monuments(monumentStates{}, false)
			if !c.solid() {
				if len(sites) > 0 {
					t.Fatal("buildings on gas")
				}
				continue
			}
			land++
			if len(sites) == 0 {
				empty++
			}
			visited := [3]bool{}
			for _, p := range sites {
				i := p.Index - 1
				if p.Stage != ruinSite || !p.Ancient || p.Kind != c.ruin(i) || visited[i/3] || p.At != c.monumentPlot(i).At {
					t.Fatal("unstable ruins", system, planet, i)
				}
				seen[p.Kind] = true
				visited[i/3] = true
				ruins++
			}
			for i := range 9 {
				a := c.monumentPlot(i)
				if gap, _ := a.At.fix(c.Sites[i/3].At, c.Radius); math.Abs(gap-a.Distance) > .01 {
					t.Fatal("drifting chart scale")
				}
				for j := 0; j < i; j++ {
					if gap, _ := a.At.fix(c.monumentPlot(j).At, c.Radius); gap < 6000 {
						t.Fatal("overlap", system, planet, i, j, gap)
					}
				}
			}
		}
	}
	if land < 50 || empty == 0 || ruins == 0 || !seen[1] || !seen[2] || !seen[3] {
		t.Fatal("missing wilderness or industrial variety", land, empty, ruins)
	}
}

// A new foundation may intersect one pilot while a second pilot passes
// through the same site's channel. Only the first pilot's swap must wait.
func TestMonumentOccupiedPlot(t *testing.T) {
	w, owner, clock := fleetOwner(t)
	const planet = 3
	x := customsLanding(t, w, owner, clock, planet)
	openLanding(t, w, owner, clock, x, 0)
	kit := firstRun(t, w, owner, 0, planet)
	*clock += 602

	inside := rollOut(t, w, aboveOrbit(t, w, "hover", planet))
	outside := rollOut(t, w, aboveOrbit(t, w, "pass", planet))
	before := inside.world
	if before.monument(2) != nil || before.monument(1) == nil {
		t.Fatal("expected vacant second plot next to the ruin")
	}
	future := *before
	future.Monuments = before.monuments(monumentStates{1: buildSite*4 + 1}, false)
	dam := future.monument(2)
	inside.stage("air")
	outside.stage("air")
	inside.At, inside.Height = dam.world(before, axis3{862, 643, 0})
	outside.At, outside.Height = dam.world(before, axis3{0, 230, 0})
	if !future.terminalHit(inside.At, inside.Height, inside.At, inside.Height) || future.terminalHit(outside.At, outside.Height, outside.At, outside.Height) {
		t.Fatal("expected the starboard caisson and open channel")
	}
	rev := before.Ports.SurfaceVersion
	raw := landMaterials(0, planet)[0]
	doDeck(t, w, owner, raw, workRequest{Action: "monument", Page: "planet", Planet: planet, Node: 1, Ticket: kit.Ticket, Mode: "build", Count: 1})
	steps(w, 6)
	if !inside.construction || inside.world.monument(2) != nil || inside.world.Ports.SurfaceVersion != rev {
		t.Fatal("commissioned around a hovering guest")
	}
	if m := outside.world.monument(2); outside.construction || m == nil || m.Stage != buildSite || outside.world.Ports.SurfaceVersion == rev {
		t.Fatal("withheld project from clear guest")
	}
	inside.At, inside.Height = dam.world(before, axis3{0, 249, 445})
	wall, h := dam.world(before, axis3{862, 230, 0})
	verify := func(stage int) {
		t.Helper()
		steps(w, 5)
		for _, flight := range []*nearFlight{inside, outside} {
			c := flight.world
			if m := c.monument(2); flight.construction || m == nil || m.Stage != stage || c.monument(1) == nil || c.monument(1).Stage != ruinSite || c.monument(3) != nil {
				t.Fatal("unexpected state after clearing the site", stage)
			}
			if !c.terminalHit(dam.At, dam.Datum+230, wall, h) {
				t.Fatal("missing caisson", stage)
			}
		}
		if inside.world.Ports.SurfaceVersion != outside.world.Ports.SurfaceVersion {
			t.Fatal("private views did not converge")
		}
	}
	verify(buildSite)
	*clock += monumentBuild
	verify(liveSite)
	kit.Action, kit.Mode = "plantSwitch", "pause"
	doDeck(t, w, owner, raw, kit)
	verify(idleSite)
	kit.Mode = "run"
	doDeck(t, w, owner, raw, kit)
	verify(liveSite)
}
