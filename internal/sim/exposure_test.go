package sim

import (
	"slices"
	"testing"
)

func TestFirstInbound(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := launchSurvey(t, w, "witness", 0)
	h := &w.hub
	original := h.lanes(0, *now)[0]
	here, there := original.Ends[0], original.Ends[1]
	contains := func(h *clearingHouse, ts int64) bool {
		return slices.ContainsFunc(h.lanes(there.Realm, ts), func(x tunnel) bool { return x.ID == original.ID })
	}
	if contains(h, *now) || original.visibleSide(original.Until-1) {
		t.Fatal("created both")
	}
	if !p.grid.departSignal(p, here.Way, 0) {
		t.Fatal("align")
	}
	if h.Tunnels[original.Lane].Awakened != 0 {
		t.Fatal("exposed during alignment")
	}
	finishReach(t, w, p, here.Way)
	x := h.Tunnels[original.Lane]
	if x.Awakened == 0 || x.Revealed || contains(h, *now) {
		t.Fatal("premature access", x)
	}
	if _, side := h.tunnelAt(there.Realm, there.Way, *now); side != -1 {
		t.Fatal("hidden side addressable")
	}
	if x.visibleSide(x.Until - 15*3600) {
		t.Fatal("early")
	}
	saved := deckReload(t, w)
	for n := x.Until - 15*3600; n < x.Until; n += 300 {
		if x.visibleSide(n) != saved.hub.Tunnels[x.Lane].visibleSide(n) {
			t.Fatal("changed after restore")
		}
	}
	standAt(p, 3)
	sounding(t, w, p, Command{Mode: "through", Ref: x.ID}, true)
	if p.grid.realm() != there.Realm || !contains(h, *now) || !h.Tunnels[x.Lane].Revealed {
		t.Fatal("inbound missing")
	}
	if _, side := h.tunnelAt(there.Realm, there.Way, *now); side != 1 {
		t.Fatal(side)
	}
	deckReload(t, w)
}
func TestLateInbound(t *testing.T) {
	h := clearingHouse{}
	late := 0
	for range 1024 {
		x := h.seedTunnel(0, 0, 387000)
		x.Awakened = x.Born + 90
		if x.visibleSide(x.Until-15*3600+299) || x.visibleSide(x.Until) {
			t.Fatal("out of window")
		}
		if x.visibleSide(x.Until - 13*3600) {
			late++
			if !x.visibleSide(x.Until - 1) {
				t.Fatal("hidden again")
			}
		}
	}
	if late < 980 || late == 1024 {
		t.Fatal("missing late schedule", late)
	}
}
func TestCloudArrival(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "orchard", 0, 0)
	p.Ranks[6] = 4
	p.setStats()
	teachDeck(t, w, p, 97, 1)
	equipGas(t, w, p)
	p.grid.command(p, Command{Op: "undock"})
	q := launchSurvey(t, w, "guest", 0)
	realm := SectorCount
	destination := w.hub.createSite(realm, nebula, 1, *now)
	w.hub.setSite(destination)
	first := mouth{realm, farWay(realm, outerPlanet, 1, 0)}
	w.shiftRealm(p, first, 4)
	steps(w, 6)
	standAt(p, 1)
	p.Energy = 100
	if !p.grid.departSignal(p, destination.Way, 0) {
		t.Fatal("unable to warp")
	}
	triggered := w.hub.stage(realm, destination.Way).Watch
	if triggered == 0 {
		t.Fatal("accepted initial warp did not arm the site")
	}
	w.Command(p.ID, Command{Op: "stop"})
	if !p.grid.departSignal(p, destination.Way, 0) || w.hub.stage(realm, destination.Way).Watch != triggered {
		t.Fatal("cancellation rerolled the clock")
	}
	finishReach(t, w, p, destination.Way)
	steps(w, 6)
	s := w.hub.stage(realm, destination.Way)
	if s.Watch-*now < 900 || s.Watch-*now > 1200 || p.grid.space.raid != nil {
		t.Fatal("window", s.Watch-*now)
	}
	standAt(p, 1)
	lockSurvey(t, w, p)
	gas := Command{Mode: "gas", Ref: s.ID}
	report := sounding(t, w, p, gas, true)
	if !report.Room.Open || !report.Room.Caution {
		t.Fatal("no caution", report.Room)
	}
	steps(w, 150)
	k := s.cloudProduct()
	if k != pickArticle("prize", "vapour") || p.Load[k] <= 0 {
		t.Fatal("no collection", p.Load)
	}
	*now += 231
	w.shiftRealm(q, mouth{realm, s.Way}, 2)
	steps(w, 6)
	if w.hub.stage(realm, s.Way).Watch != s.Watch || !sounding(t, w, q, Command{}, true).Room.Caution {
		t.Fatal("second visitor reset the clock")
	}
	w = deckReload(t, w)
	p, q = w.registry[p.ID], w.registry[q.ID]
	*now = s.Watch - 1
	steps(w, 6)
	if p.grid.space.raid != nil || w.hub.stage(realm, s.Way).Watch != s.Watch {
		t.Fatal("snapshot")
	}
	standAt(p, 1)
	p.Energy = 100
	if !p.grid.hasFix(p, p.grid.riftBeacon) {
		lockSurvey(t, w, p)
	}
	if p.intakes == (intakeTimers{}) {
		sounding(t, w, p, gas, true)
	}
	n := p.Load[k]
	*now++
	steps(w, 6)
	if p.Load[k] != n || p.intakes != (intakeTimers{}) || p.grid.space.raid == nil || q.grid != p.grid {
		t.Fatal("arrival", p.Load[k], n)
	}
	r := sounding(t, w, p, gas, false)
	if r.Room.Open || r.Room.Caution {
		t.Fatal("open under watch")
	}
	deckReload(t, w)
}

func TestRecoveredCores(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := launchSurvey(t, w, "aby-blue", 0)
	field := w.hub.createSite(SectorCount, skirmish, 3, *now)
	w.hub.setSite(field)
	w.shiftRealm(p, mouth{field.Realm, field.Way}, 1)
	steps(w, 6)
	credits := p.Credits
	beatSurvey(t, w, p)
	if p.Credits != credits {
		t.Fatal("unearned payment", credits, p.Credits)
	}
	standAt(p, 1)
	loot := Command{Mode: "loot", Ref: field.ID}
	sounding(t, w, p, loot, true)
	id := pickArticle("prize", "blue")
	n := p.Load[id]
	if n != 2 {
		t.Fatal("cores not in hold", p.Load)
	}
	sounding(t, w, p, loot, false)
	_, v := deckPreview(t, w, p, id, workRequest{})
	if v.Assay != nil || v.Reclaim != 0 {
		t.Fatal("leaked host system", v.Assay)
	}
	deckReload(t, w)
	desks := assayOffices()
	seen := 0
	for sys, d := range desks {
		if !validPort(d.Port) || geo.Stars[d.Port%SectorCount].Ways[d.Port/SectorCount][5] != 6 {
			t.Fatal(sys, d)
		}
		if d.Port%SectorCount != sys && d.Hops < 1 {
			t.Fatal(sys, d)
		}
		if d.Hops != 0 {
			seen++
		}
	}
	if seen == 0 {
		t.Fatal("every system has a buyer")
	}
	home := slotPilot(t, w, "seller-blue", 0, 0)
	w.hub.Markets.account(home.ID).at(0).Kits = stockpile{id: 2}
	_, v = deckPreview(t, w, home, id, workRequest{})
	if v.Assay == nil || v.Assay.Port == 0 || v.Assay.Price != product(id).Price || v.Reclaim != 0 {
		t.Fatal("buyer recommendation", v.Assay, v.Reclaim)
	}
	order := workRequest{Action: "redeem", Count: n, Price: product(id).Price}
	denyDeck(t, w, home, id, order)
	port := v.Assay.Port
	buyer := slotPilot(t, w, "seller-acad", port%SectorCount, port/SectorCount)
	w.hub.Markets.account(buyer.ID).at(port).Kits = stockpile{id: n}
	before := buyer.Credits
	result := doDeck(t, w, buyer, id, order)
	if buyer.Credits != before+n*product(id).Price || result.Stock[id] != 0 {
		t.Fatal("assay payout")
	}
	denyDeck(t, w, buyer, id, order)
	deckReload(t, w)
}
