package sim

import (
	"encoding/json"
	"reflect"
	"strings"
	"testing"
)

func firstRun(t *testing.T, w *World, p *pilot, slot, planet int) workRequest {
	t.Helper()
	_, s, _ := w.hub.district(0, planet).lot(slot)
	raw := landMaterials(0, planet)[0]
	q := workRequest{Page: "planet", Planet: planet, Slot: slot, Ticket: s.ID, Action: "plantBuild", Mode: "kit"}
	doDeck(t, w, p, raw, q)
	return q
}
func signPlanet(t *testing.T, w *World, p *pilot, now *int64, x *stead) workRequest {
	t.Helper()
	q := workRequest{Page: "planet", Planet: x.Planet, Ticket: x.ID, Action: "planetClaim"}
	denyDeck(t, w, p, 0, q)
	openLanding(t, w, p, now, x, 0)
	denyDeck(t, w, p, 0, q)
	firstRun(t, w, p, 0, x.Planet)
	*now += 50
	denyDeck(t, w, p, 0, q)
	*now += 600
	doDeck(t, w, p, 0, q)
	denyDeck(t, w, p, 0, q)
	return q
}

func TestDistrictWholePlanet(t *testing.T) {
	w, p, now := fleetOwner(t)
	const no = 2
	v := slotPilot(t, w, "tenant1", 0, 0)
	u := slotPilot(t, w, "tenant2", 0, 0)
	other := found(t, w, u, "DAWN")
	x := customsLanding(t, w, p, now, no)
	openLanding(t, w, p, now, x, 0)
	order := workRequest{Page: "planet", Action: "planetClaim", Ticket: x.ID, Planet: no}
	denyDeck(t, w, p, 0, order)
	firstRun(t, w, p, 0, no)
	*now += 40
	denyDeck(t, w, p, 0, order)
	center, raw := matchCenter(climate(0, no)), landMaterials(0, no)[0]
	start := workRequest{Page: "planet", Action: "piStart", Planet: no, X: 5000, Y: 5000}
	for _, guest := range []*pilot{v, p, u} {
		guest.Credits = maxBalance / 2
		acquire(t, w, guest, center, 2)
		doDeck(t, w, guest, center, start)
	}
	doDeck(t, w, v, raw, workRequest{Action: "piPreset", Planet: no, Count: 24})
	*now += 4 * 3600
	h := &w.hub
	own := h.Network.member(p.ID)
	old := h.Markets.Investors[v.ID].Lands[0]
	out := old.Pins[2].Item
	teachDeck(t, w, v, 54, 1)
	doDeck(t, w, v, center, workRequest{Action: "piUpgrade", Planet: no})
	doDeck(t, w, v, 0, workRequest{Action: "piBuild", Planet: no, Node: 1, Mode: "pad", X: 4510, Y: 4900})
	doDeck(t, w, v, out, workRequest{Action: "piMove", Planet: no, Node: 1, Link: 4, Count: 20})
	doDeck(t, w, v, out, workRequest{Action: "piExport", Planet: no, Node: 4, Count: 8})
	doDeck(t, w, v, out, workRequest{Action: "piLaunch", Planet: no, Node: 1, Count: 1})
	a := h.Markets.Investors[v.ID]
	old = a.Lands[0]
	if len(old.Launches) != 1 || old.Office[out] != 8 || old.Pins[3].Store[out] != 12 {
		t.Fatal("incomplete test manifest", old)
	}
	oldPlot := old.copy()
	oldPlot.Office, oldPlot.Launches = nil, nil
	name, id := v.ship.Name, v.ID
	hull, wallet := v.Active, v.Credits
	saved := w.Leave(id)
	if len(saved) == 0 || w.registry[id] != nil {
		t.Fatal("pilot did not leave")
	}
	denyDeck(t, w, u, 0, order)
	wrong := order
	wrong.Ticket++
	denyDeck(t, w, p, 0, wrong)
	snapshot, quote := deckPreview(t, w, p, 0, order)
	if snapshot.Target == "" || !strings.Contains(quote.Quote.Warning, "3 处个人") || h.district(0, no).Owner != 0 {
		t.Fatal("invalid manifest", quote.Quote)
	}
	change := workRequest{Action: "piBuild", Mode: "storage", Planet: no, Node: 1, X: 4940, Y: 5030}
	doDeck(t, w, u, 0, change)
	w.Command(p.ID, snapshot)
	if h.district(0, no).Owner != 0 {
		t.Fatal("stale transfer")
	}
	denyDeck(t, w, u, 0, order)
	previous := w.Freeze()
	oldTitle := h.district(0, no)
	bank0 := p.Credits
	doDeck(t, w, p, 0, order)
	d := h.district(0, no)
	if d.Owner != own.ID || d.Claimed != *now || d.Build != ownUse || d.Port != publicUse || len(d.Estates) != 3 || d.Works[0].Made <= 0 || d.Works[0].Stock <= 0 || p.Credits != bank0 {
		t.Fatal("claim incomplete", d)
	}
	for _, who := range []string{id, p.ID, u.ID} {
		investor := h.Markets.Investors[who]
		if investor.fieldAt(0, no) != nil || len(investor.Cessions) != 1 || investor.Cessions[0].Acquirer != own.ID {
			t.Fatal("old property retained", who)
		}
	}
	if oldTitle.Owner != 0 || a.Lands[0] != old || old.Office[out] != 8 {
		t.Fatal("stolen checkpoint")
	}
	_, frozen := previous()
	var back ledger
	if json.Unmarshal(frozen, &back) != nil || back.district(0, no).Owner != 0 || back.Markets.Investors[id].fieldAt(0, no).Office[out] != 8 {
		t.Fatal("mutated checkpoint")
	}
	var selected int64
	for _, e := range d.Estates {
		if len(e.Land.Pins) == 4 {
			selected = e.ID
			if !reflect.DeepEqual(oldPlot, e.Land) {
				t.Fatal("programs changed", oldPlot, e.Land)
			}
		}
	}
	if selected == 0 || other.ID == d.Owner {
		t.Fatal("missing tenant")
	}
	receipt := h.Markets.Investors[id].bondAt(0, no)
	if receipt == nil || receipt.Office[out] != 8 || !reflect.DeepEqual(receipt.Launches, old.Launches) || h.Markets.Investors[p.ID].bondAt(0, no) != nil {
		t.Fatal("orbital property changed")
	}
	if err := w.JoinClient(id, name, 0, saved, "s3", 143); err != nil {
		t.Fatal(err)
	}
	v = w.registry[id]
	if v.Active != hull || v.Credits != wallet {
		t.Fatal("hull or wallet changed")
	}
	w = deckReload(t, w)
	h = &w.hub
	p, v, u = w.registry[p.ID], w.registry[id], w.registry[u.ID]
	if h.district(0, no).Owner != own.ID || len(h.district(0, no).Estates) != 3 {
		t.Fatal("title not saved")
	}
	denyDeck(t, w, v, center, start)
	denyDeck(t, w, v, out, workRequest{Action: "piExport", Planet: no, Node: 4, Count: 1})
	export := workRequest{Page: "planet", Action: "piExport", Profile: selected, Planet: no, Node: 4, Count: 7}
	denyDeck(t, w, u, out, export)
	denyDeck(t, w, v, out, export)
	doDeck(t, w, p, out, export)
	if h.Markets.Investors[id].bondAt(0, no).Office[out] != 8 || h.Markets.Investors[p.ID].bondAt(0, no).Office[out] != 7 {
		t.Fatal("mixed manifests")
	}
	doDeck(t, w, v, out, workRequest{Action: "piCollect", Count: 8, Planet: no})
	denyDeck(t, w, v, out, workRequest{Action: "piCollect", Count: 1, Planet: no})
	if len(h.Markets.Investors[id].bondAt(0, no).Launches) != 1 {
		t.Fatal("box lost")
	}
	for _, e := range h.district(0, no).Estates {
		if len(e.Land.Office) != 0 || len(e.Land.Launches) != 0 || e.ID == selected && e.Land.Pins[3].Store[out] != 5 {
			t.Fatal("estate custody")
		}
	}
	*now += 7200
	preview := workRequest{Page: "planet", Planet: no, Profile: selected}
	_, view := deckPreview(t, w, p, out, preview)
	page := view.Pages["planet"].(map[string]any)
	if page["estate"] != float64(selected) || page["colony"] == nil {
		t.Fatal("estate address")
	}
	visible := page["colony"].(map[string]any)
	if visible["pins"].([]any)[1].(map[string]any)["moved"] == float64(oldPlot.Pins[1].Moved) {
		t.Fatal("production did not resume")
	}
	_, view = deckPreview(t, w, u, out, preview)
	if view.Pages["planet"].(map[string]any)["colony"] != nil {
		t.Fatal("other corporation read estate")
	}
	denyDeck(t, w, p, out, workRequest{Action: "piRemove", Profile: selected, Planet: no})
	_ = deckReload(t, w)
}

func TestDistrictCorridors(t *testing.T) {
	w, p, now := fleetOwner(t)
	const no = 3
	guest := aboveOrbit(t, w, "walker", no)
	other := slotPilot(t, w, "visitor", 0, 0)
	g := found(t, w, other, "VENT")
	member := slotPilot(t, w, "officer", 0, 0)
	host := admitCorporateMember(t, w, p, member)
	x := customsLanding(t, w, p, now, no)
	signPlanet(t, w, p, now, x)
	h := &w.hub
	d := h.district(0, no)
	rule := workRequest{Page: "planet", Planet: no, Action: "planetPolicy", Ticket: d.Claimed, Slot: publicUse, Node: ownUse}
	denyDeck(t, w, other, 0, rule)
	denyDeck(t, w, member, 0, rule)
	bad := rule
	bad.Node = 3
	denyDeck(t, w, p, 0, bad)
	e := rollOut(t, w, guest)
	site := e.world.Sites[0]
	e.At = site.At
	e.stage("air")
	e.Height = site.H + footHeight + deckRise + 16
	e.Auto = false
	e.clearOrders()
	guest.grid.landingRadio(e)
	if e.Surface.Site != 0 || e.Risk != "" {
		t.Fatal("not public", e.Surface, e.Risk)
	}
	radio(w, guest, "gear")
	if e.Phase != "settle" {
		t.Fatal("descent", e.Phase)
	}
	doDeck(t, w, p, 0, rule)
	steps(w, 6)
	if e.world.authorized(0) || e.Phase == "settle" || e.Phase == "ground" || e.world.surveyLanding(site.At, 0).Block == "" {
		t.Fatal("revoked midway", e.world.Ports, e.Phase)
	}
	if read := h.permits(e.world, member.ID, *now); read.Open != 1 || read.Built != 1 {
		t.Fatal("member denied", read)
	}
	e.At = e.world.Sites[1].At
	e.stage("air")
	e.Height = e.world.Sites[1].H + footHeight + 18
	e.Auto = false
	e.clearOrders()
	guest.grid.landingRadio(e)
	radio(w, guest, "gear")
	steps(w, 33)
	if e.Phase != "ground" || e.Surface.Site != -1 || !e.Seen.FieldSet {
		t.Fatal("field access", e.Phase, e.Surface, e.Risk)
	}
	other.Credits = maxBalance / 2
	center := matchCenter(climate(0, no))
	acquire(t, w, other, center, 3)
	doDeck(t, w, other, center, workRequest{Page: "planet", Planet: no, Action: "piStart", X: 4000, Y: 4700})
	openLanding(t, w, other, now, x, 1)
	firstRun(t, w, other, 1, no)
	if h.district(0, no).Stations[1].Corporation != g.ID || h.permits(e.world, other.ID, *now).Open != 0 {
		t.Fatal("independent build and visitor scopes")
	}
	if h.permits(e.world, p.ID, *now).Open != 3 {
		t.Fatal("owner denied")
	}
	rule.Slot, rule.Node = leagueUse, leagueUse
	doDeck(t, w, p, 0, rule)
	denyDeck(t, w, other, center, workRequest{Page: "planet", Planet: no, Action: "buildLanding", Slot: 2, Ticket: x.ID})
	if h.permits(e.world, other.ID, *now).Open != 0 || h.canSettle(h.district(0, no), g) {
		t.Fatal("non-allied")
	}
	host.Alliance, g.Alliance = 7311, 7311
	if h.permits(e.world, other.ID, *now).Open != 3 || !h.canSettle(h.district(0, no), g) {
		t.Fatal("ally")
	}
	host.Alliance, g.Alliance = 0, 0
	h.releaseLandings(host.ID)
	final := h.district(0, no)
	if !final.Stations[0].InTrust || final.Owner != 0 || final.Stations[1].InTrust || final.Works[0] == nil || h.permits(e.world, guest.ID, *now).Open != 3 {
		t.Fatal("trusteeship")
	}
}

func TestDistrictContested(t *testing.T) {
	w, p, now := fleetOwner(t)
	const no = 3
	v := slotPilot(t, w, "invader", 0, 0)
	g := found(t, w, v, "HELI")
	v.Credits = maxBalance / 2
	x := customsLanding(t, w, p, now, no)
	q := signPlanet(t, w, p, now, x)
	h := &w.hub
	host := h.Network.member(p.ID)
	openLanding(t, w, p, now, x, 1)
	openLanding(t, w, p, now, x, 2)
	acquire(t, w, p, ringRack, 1)
	acquire(t, w, p, ringRound, 4)
	deploy := workRequest{Page: "planet", Planet: no, Action: "ringDeploy", Ticket: x.ID, Slot: 2}
	doDeck(t, w, p, ringRack, deploy)
	*now += ringWarmup
	tower := h.district(0, no).Batteries[2].ID
	deploy.Action, deploy.Ticket, deploy.Count = "ringLoad", tower, 4
	doDeck(t, w, p, ringRound, deploy)
	deploy.Action, deploy.Node, deploy.Count = "ringOrder", lawOnly, 0
	doDeck(t, w, p, 0, deploy)
	raw := landMaterials(0, no)[0]
	old := h.district(0, no)
	doDeck(t, w, p, 0, workRequest{Action: "planetPolicy", Planet: no, Ticket: old.Claimed, Slot: ownUse, Node: ownUse})
	previous := h.district(0, no)
	denyDeck(t, w, v, 0, q)
	h.dismissPost(x, *now)
	if h.district(0, no).Owner != host.ID {
		t.Fatal("title lost on orbital destruction")
	}
	y := customsLanding(t, w, v, now, no)
	if y.ID == x.ID {
		t.Fatal("orbital replacement")
	}
	q.Ticket = y.ID
	denyDeck(t, w, v, 0, q)
	cc := matchCenter(climate(0, no))
	acquire(t, w, v, cc, 2)
	site := workRequest{Action: "buildLanding", Planet: no, Ticket: y.ID, Slot: 1}
	denyDeck(t, w, v, cc, site)
	site.Mode = "annex"
	doDeck(t, w, v, cc, site)
	denyDeck(t, w, v, cc, site)
	denyDeck(t, w, v, 0, q)
	*now += landingBuildSeconds
	firstRun(t, w, v, 3, no)
	denyDeck(t, w, v, 0, q)
	*now += 600
	if h.district(0, no).Owner != host.ID || h.district(0, no).Stations[1].Corporation != host.ID || h.district(0, no).Works[0] != previous.Works[0] {
		t.Fatal("premature transfer")
	}
	cmd := workRequest{Page: "planet", Planet: no, Action: "plantSwitch", Ticket: old.Stations[0].ID, Mode: "pause"}
	denyDeck(t, w, v, raw, cmd)
	stale, _ := deckPreview(t, w, p, raw, cmd)
	if stale.Target == "" {
		t.Fatal("owner locked out early")
	}
	h.Network.Frontier[0] = &territory{Sector: 0, Owner: host.ID}
	denyDeck(t, w, v, 0, q)
	delete(h.Network.Frontier, 0)
	doDeck(t, w, v, 0, q)
	d := h.district(0, no)
	if d.Owner != g.ID || d.Works[0].Stock < previous.Works[0].Stock || d.Port != publicUse || d.Build != ownUse || len(d.Annexes) != 1 || d.Annexes[0].Works.Made == 0 {
		t.Fatal("new title", d)
	}
	if a := d.Batteries[2]; a == nil || a.ID != tower || a.Ammo != 4 || a.Mode != stayCold || previous.Batteries[2].Mode != lawOnly {
		t.Fatal("armed annex")
	}
	denyDeck(t, w, p, 0, deploy)
	doDeck(t, w, v, 0, deploy)
	for k := range d.count() {
		_, s, _ := d.lot(k)
		if s.Corporation != g.ID || s.InTrust {
			t.Fatal("old station survived")
		}
	}
	w.Command(p.ID, stale)
	denyDeck(t, w, p, raw, cmd)
	if h.district(0, no).Works[0].Paused {
		t.Fatal("former owner stopped mill")
	}
	doDeck(t, w, v, raw, cmd)
	w = deckReload(t, w)
	d = w.hub.district(0, no)
	if d.Owner != g.ID || d.Annexes[0].Works.Stock <= 0 || !d.Works[0].Paused {
		t.Fatal("conquest reload")
	}
	// A subsequent change of controller cannot reuse an earlier occupation.
	a := w.hub.Yards[y.ID].clone()
	a.Corporation = host.ID
	w.hub.publishYard(a)
	b := a.clone()
	b.Corporation = g.ID
	w.hub.publishYard(b)
	if w.hub.district(0, no).tiedTo(b) {
		t.Fatal("reused old registration")
	}
}
