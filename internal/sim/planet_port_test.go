package sim

import (
	"encoding/json"
	"reflect"
	"testing"
)

func customsLanding(t *testing.T, w *World, p *pilot, now *int64, planet int) *stead {
	t.Helper()
	*now += anchorWeek
	item := pickArticle("orbit", "customs")
	teachDeck(t, w, p, 3, 1)
	acquire(t, w, p, item, 1)
	x := authorizeYard(t, w, p, item, workRequest{Action: "yardDeploy", Mode: "public", Planet: planet})
	*now = x.Finish
	for k, n := range officeParts() {
		w.hub.Markets.account(p.ID).at(0).addTraded(k, n)
	}
	doDeck(t, w, p, item, workRequest{Action: "yardComplete", Ticket: x.ID})
	*now = w.hub.Yards[x.ID].Ready
	return w.hub.Yards[x.ID]
}
func openLanding(t *testing.T, w *World, p *pilot, now *int64, x *stead, slot int) {
	t.Helper()
	id := matchCenter(climate(x.Realm, x.Planet))
	acquire(t, w, p, id, 1)
	doDeck(t, w, p, id, workRequest{Page: "planet", Action: "buildLanding", Sector: x.Realm, Planet: x.Planet, Ticket: x.ID, Slot: slot})
	*now += landingBuildSeconds
}

func TestDistrictOrbitFirst(t *testing.T) {
	w, p, now := fleetOwner(t)
	h := &w.hub
	other := slotPilot(t, w, "other", 0, 0)
	guest := slotPilot(t, w, "guest", 0, 0)
	found(t, w, other, "MOON")
	g := admitCorporateMember(t, w, p, guest)
	const planet = 3
	id := matchCenter(climate(0, planet))
	if !stationWorld(0, planet) || stationWorld(0, 4) || stationWorld(0, 6) {
		t.Fatal("solid world filter")
	}
	cmd := workRequest{Page: "planet", Action: "buildLanding", Planet: planet}
	pi := workRequest{Page: "planet", Action: "piStart", Planet: planet, X: 4200, Y: 5100}
	for _, q := range []*pilot{p, other, guest} {
		q.Credits = maxBalance / 2
		acquire(t, w, q, id, 2)
	}
	denyDeck(t, w, p, id, cmd)
	denyDeck(t, w, p, id, pi)
	x := customsLanding(t, w, p, now, planet)
	cmd.Ticket = x.ID
	*now--
	denyDeck(t, w, p, id, cmd)
	*now++
	denyDeck(t, w, guest, id, cmd)
	denyDeck(t, w, other, id, cmd)
	bad := cmd
	bad.Slot = 3
	denyDeck(t, w, p, id, bad)
	bad = cmd
	bad.Planet = 2
	denyDeck(t, w, p, id, bad)
	denyDeck(t, w, p, matchCenter(climate(0, 2)), cmd)
	before := p.Credits
	old := h.Markets.Investors[p.ID].kits(0)[id]
	stale, v := deckPreview(t, w, p, id, cmd)
	if stale.Target == "" || v.Quote.Wait != landingBuildSeconds || h.district(0, planet) != nil || p.Credits != before {
		t.Fatal(v.Quote)
	}
	grant := g.Members[p.ID]
	g.Members[p.ID] = 1
	w.Command(p.ID, stale)
	if h.district(0, planet) != nil || p.Credits != before {
		t.Fatal("stale mandate")
	}
	g.Members[p.ID] = grant
	oldLedger := w.Freeze()
	doDeck(t, w, p, id, cmd)
	w.Command(p.ID, stale)
	d := h.district(0, planet)
	if d == nil || d.Revision != 1 || d.Stations[0].Corporation != g.ID || d.firstOpening() != *now+landingBuildSeconds || p.Credits != before-250 || h.Markets.Investors[p.ID].kits(0)[id] != old-1 {
		t.Fatal("incorrect charge", d)
	}
	_, beforeData := oldLedger()
	var beforeSave ledger
	if json.Unmarshal(beforeData, &beforeSave) != nil || beforeSave.Districts != nil {
		t.Fatal("snapshot changed")
	}
	denyDeck(t, w, p, id, cmd)
	denyDeck(t, w, other, id, pi)
	*now += landingBuildSeconds - 1
	denyDeck(t, w, other, id, pi)
	*now++
	doDeck(t, w, other, id, pi)
	// A ledger capture is immutable across registration of another site.
	frozen := w.Freeze()
	cmd.Slot = 2
	doDeck(t, w, p, id, cmd)
	_, frozenData := frozen()
	var frozenSave ledger
	if json.Unmarshal(frozenData, &frozenSave) != nil || frozenSave.district(0, planet).Stations[2] != nil || h.district(0, planet).Stations[2] == nil {
		t.Fatal("aliased stations")
	}
	tests := []func(*planetDistrict){
		func(d *planetDistrict) { d.Revision = 0 },
		func(d *planetDistrict) { d.Planet++ },
		func(d *planetDistrict) { d.Stations[1] = d.Stations[0] },
		func(d *planetDistrict) { s := *d.Stations[0]; s.Corporation = 0; d.Stations[0] = &s },
		func(d *planetDistrict) { s := *d.Stations[0]; s.Ready--; d.Stations[0] = &s },
	}
	for i, corrupt := range tests {
		before := h.district(0, planet)
		bad := *before
		corrupt(&bad)
		h.Districts[districtKey(0, planet)] = &bad
		if h.validateDistricts() == nil {
			t.Fatal("accepted malformed site", i)
		}
		h.Districts[districtKey(0, planet)] = before
	}

	restored := deckReload(t, w)
	if !reflect.DeepEqual(restored.hub.Districts, h.Districts) {
		t.Fatal("station loss")
	}
}

func TestDistrictAirspace(t *testing.T) {
	w, p, clock := fleetOwner(t)
	const planet = 3
	u := aboveOrbit(t, w, "explorer", planet)
	read := func() *descentChart {
		t.Helper()
		raw := w.Command(u.ID, flightCmd(u, "read", 0))
		var r struct {
			Chart *descentChart `json:"chart"`
		}
		if json.Unmarshal(raw, &r) != nil || r.Chart == nil {
			t.Fatal("chart unavailable")
		}
		return r.Chart
	}
	chart := read()
	if chart.Ports == nil || chart.Ports.Built != 0 {
		t.Fatal("unbuilt stations")
	}
	e := rollOut(t, w, u)
	site := e.world.Sites[0]
	ground, level, idx := e.world.floor(site.At)
	if idx != -1 || level != ground || len(e.world.apron(site.At, level, 200)) != 0 {
		t.Fatal("phantom apron", idx, level, ground)
	}
	e.At = site.At
	e.stage("air")
	e.Height = level + footHeight + 20
	e.Auto = false
	e.clearOrders()
	u.grid.landingRadio(e)
	if e.Surface.Site != -1 || e.Risk != "" {
		t.Fatal("cannot touch down off grid", e.Surface, e.Risk)
	}
	radio(w, u, "gear")
	steps(w, 32)
	if e.Phase != "ground" || !e.Seen.FieldSet || e.Seen.Ports != 0 {
		t.Fatal("wild landing record", e.Phase, e.Seen)
	}
	x := customsLanding(t, w, p, clock, planet)
	openLanding(t, w, p, clock, x, 0)
	steps(w, 5)
	if !e.construction || e.Surface.Site != -1 || e.Phase != "ground" || e.world.station(0) {
		t.Fatal("building intersected a parked ship")
	}
	radio(w, u, "gear")
	steps(w, 35)
	e.Height = site.H + 128
	steps(w, 5)
	if e.construction || e.Surface.Site != 0 || !e.world.station(0) || e.world.station(1) || len(e.world.apron(site.At, site.H+128, 1)) != 2 {
		t.Fatal("missing commissioned station", e.Surface, e.Phase)
	}
	if reflect.DeepEqual(chart.Ports, read().Ports) {
		t.Fatal("stale permit")
	}
	if u.grid.flightMap.Ports != nil {
		t.Fatal("modified shared geometry")
	}
	if u.grid.publicAir(u).Ports.Open != 1 || len(u.grid.publicAir(u).Crew) == 0 {
		t.Fatal("missing ground service")
	}
	radio(w, u, "gear")
	steps(w, 45)
	if e.Phase != "ground" || e.Seen.Ports != 1 {
		t.Fatal("official landing", e.Phase, e.Risk, e.Seen)
	}
}

func TestDistrictLegacyCycle(t *testing.T) {
	w, officer, now := fleetOwner(t)
	const planet = 3
	uid := officer.ID
	x := customsLanding(t, w, officer, now, planet)
	p := slotPilot(t, w, "foundry", 0, 0)
	id := p.ID
	center, raw := matchCenter(climate(0, planet)), landMaterials(0, planet)[0]
	acquire(t, w, p, center, 1)
	// Construct a pre-station save with an active extractor and a shipment.
	w.hub.SurveySchool = true
	doDeck(t, w, p, center, workRequest{Page: "planet", Action: "piStart", Planet: planet, X: 5000, Y: 5000})
	preset := workRequest{Page: "planet", Action: "piPreset", Planet: planet, Count: 24}
	doDeck(t, w, p, raw, preset)
	w.hub.SurveySchool = false
	farm := func() *colony { return w.hub.Markets.Investors[id].fieldAt(0, planet) }
	original := farm()
	item := original.Pins[2].Item
	original.Office = stockpile{item: 12}
	original.Serial++
	original.Launches = []containerOrbit{{ID: original.Serial, Item: item, Count: 5, Until: *now + 1000}}
	*now += 333
	hold := *now
	w = deckReload(t, w)
	if farm().Suspended != hold || farm().Office[item] != 12 {
		t.Fatal("old ground clock or deposit")
	}
	*now += 86400
	w.hub.advanceLands(id, *now)
	if len(farm().Launches) != 0 || !reflect.DeepEqual(farm().Pins, original.Pins) {
		t.Fatal("a paused field produced, or old can did not expire")
	}
	w = deckReload(t, w)
	if farm().Suspended != hold {
		t.Fatal("pause changed on restart")
	}
	p = w.registry[id]
	denyDeck(t, w, p, raw, workRequest{Page: "planet", Action: "piBuild", Mode: "pad", Planet: planet, X: 4510, Y: 4900})
	doDeck(t, w, p, item, workRequest{Page: "planet", Action: "piCollect", Planet: planet, Count: 12})
	if len(farm().Office) != 0 || farm().Suspended != hold {
		t.Fatal("deposit must remain accessible")
	}
	openLanding(t, w, w.registry[uid], now, w.hub.Yards[x.ID], 0)
	w = deckReload(t, w)
	w.hub.advanceLands(id, *now)
	due := *now + (900 - 333)
	if farm().Pins[1].Next != due || farm().Suspended != 0 || farm().Pins[1].Moved != 0 {
		t.Fatal("lost remaining extraction time", farm().Pins[1])
	}
	*now = due
	w.hub.advanceLands(id, *now)
	if farm().Pins[1].Moved == 0 || farm().Pins[1].Next != due+900 {
		t.Fatal("wrong number of resumed cycles")
	}
	w = deckReload(t, w)
	if farm().Pins[1].Next != due+900 {
		t.Fatal("second restore counted twice")
	}
}

func TestDistrictPublicTrust(t *testing.T) {
	w, p, clock := fleetOwner(t)
	x := customsLanding(t, w, p, clock, 3)
	openLanding(t, w, p, clock, x, 0)
	old := w.hub.district(0, 3)
	w.hub.releaseLandings(x.Corporation)
	fresh := w.hub.district(0, 3)
	if old == fresh || old.Stations[0].Corporation != x.Corporation || fresh.Stations[0].Corporation != 0 || fresh.Revision != old.Revision+1 || !w.hub.landOpen(0, 3, *clock) {
		t.Fatal("lost station on corporate dissolution")
	}
	w = deckReload(t, w)
	b, _ := bodyAt(0, 3)
	v := w.hub.permits(airChart(b), p.ID, *clock)
	if v.Built != 1 || v.Open != 1 || v.Operators[0] != "中立托管" {
		t.Fatal(v)
	}
}

func TestDistrictApproachOrder(t *testing.T) {
	r := &harborClass{World: New(), now: 1910000000, syllabus: Rehearsal{Course: "frontier"}}
	r.World.now = func() int64 { return r.now }
	r.World.millis = func() int64 { return r.now * 1000 }
	if err := r.pioneer(); err != nil {
		t.Fatal(err)
	}
	s := r.syllabus.Stops[0]
	p := r.passengers[0]
	k := matchCenter(climate(s.Sector, s.Planet))
	build := workRequest{Page: "planet", Action: "buildLanding", Sector: s.Sector, Planet: s.Planet, Slot: 0, Ticket: s.Hub}
	r.now += 10
	if p.Truss[k] != 3 || p.grid.info.Orbit == mainLane(0, s.Planet) || p.grid.info.Orbit != s.Approach {
		t.Fatal("wrong rehearsal orbit")
	}
	doDeck(t, r.World, p, k, build)
	settle := workRequest{Page: "planet", Action: "piStart", Sector: s.Sector, Planet: s.Planet, X: 3410, Y: 4400}
	denyDeck(t, r.World, p, k, settle)
	r.now += landingBuildSeconds
	doDeck(t, r.World, p, k, settle)
	if p.Truss[k] != 1 || r.hub.Markets.Investors[p.ID].fieldAt(0, s.Planet) == nil {
		t.Fatal("a second center must be spent from this ship's rack")
	}
}
