package sim

import (
	"encoding/json"
	"slices"
	"testing"
)

func TestPrismDiscovery(t *testing.T) {
	w := New()
	now := justiceClock(w)
	var ore surveySite
	cnt := 0
	for i := 0; i < SectorCount+reachCount; i++ {
		if slices.Contains(ambientFields(i, *now), prismField) {
			if i >= SectorCount || geo.Stars[i].Security >= .5 || schoolSpace(i) {
				t.Fatal("climate")
			}
			cnt++
			if ore.ID == 0 {
				for _, s := range w.hub.sitesIn(i, "", *now) {
					if farKind(s.Way) == prismField && reachPoint(i, s.Way).length() < 9*kmAU {
						ore = s
						break
					}
				}
			}
		}
	}
	if cnt < 30 || cnt > 300 || ore.ID == 0 {
		t.Fatal("prism diversity", cnt)
	}
	code := tagFor(ore.ID, ore.Realm)
	p := launchSurvey(t, w, "seeker", ore.Realm)
	b := launchSurvey(t, w, "colleague", ore.Realm)
	warp := Command{Mode: "warp", Target: code}
	sounding(t, w, p, warp, false)
	row := tuneSurvey(t, w, p, now, code)
	if row.Public || !row.Known || row.Title != ore.title() {
		t.Fatal("signature", row)
	}
	first := *now
	s := w.hub.stage(ore.Realm, ore.Way)
	if s.Frontier.First != first || s.Until != first+40*3600 {
		t.Fatal("lifetime", s)
	}
	sounding(t, w, p, warp, true)
	finishReach(t, w, p, ore.Way)
	if !p.grid.crystal(&p.grid.rocks[6].Entity) {
		t.Fatal("leading edge")
	}
	if x := sounding(t, w, p, Command{}, true); x.Room.Prism.Stage != 1 || x.Room.Prism.Visible {
		t.Fatal("position", x.Room)
	}
	checkMap := func(public bool) {
		t.Helper()
		var m struct{ Phasings map[int]beaconNotice }
		if err := json.Unmarshal(w.atlas(*now), &m); err != nil {
			t.Fatal(err)
		}
		q, ok := m.Phasings[s.Realm]
		if ok != public || ok && (q.Code != code || q.Stage != s.edgeIndex(*now)+1 || q.Closes != s.Until) {
			t.Fatal("invalid global intelligence", q)
		}
	}
	checkMap(false)
	*now += 2*sweepSpan - 1
	checkMap(false)
	sounding(t, w, b, warp, false)
	*now++
	checkMap(true)
	steps(w, 5)
	if b.grid.prismBeacon.Code != code {
		t.Fatal("missing HUD beacon")
	}
	other := sounding(t, w, b, Command{}, true)
	i := slices.IndexFunc(other.Rows, func(r echoRef) bool { return r.Code == code })
	if i < 0 || !other.Rows[i].Public || !other.Rows[i].Known {
		t.Fatal("beacon")
	}
	sounding(t, w, b, warp, true)
	finishReach(t, w, b, s.Way)
	z := b.grid
	if p.grid != z || z.lode.Stage != 3 || z.lode.Stock < s.Frontier.Veins[0] || z.objects[z.coreID(0)] != nil {
		t.Fatal("shared stage", z.lode)
	}
	deckReload(t, w)
	*now = s.Until
	checkMap(false)
	steps(w, 6)
	if z.lode.Stage != 0 || len(z.rocks) != 0 {
		t.Fatal("fracture did not expire")
	}
	t.Log(cnt, "phased systems")
}

func installPrism(t *testing.T, w *World, p *pilot, now *int64) (surveySite, *stead) {
	t.Helper()
	p.Credits = maxBalance / 2
	p.Ranks[0] = 5
	p.Ranks[14] = 5
	p.Institute = p.academyCopy(*now)
	p.Institute.Bank = 1000000
	teachDeck(t, w, p, 3, 3)
	acquire(t, w, p, 5033, 1)
	doDeck(t, w, p, 5033, workRequest{Action: "load", Count: 1})
	p.grid.command(p, Command{Op: "undock"})
	q := workRequest{Action: "yardDeploy", Mode: "public"}
	denyDeck(t, w, p, 5033, q)
	s := w.hub.createSite(p.sector, prismField, 5, *now)
	s.discover(*now)
	w.hub.setSite(s)
	w.shiftRealm(p, mouth{p.sector, s.Way}, 5)
	steps(w, 6)
	p.ship.X, p.ship.Y, p.ship.Z = 100, 0, 0
	denyDeck(t, w, p, 5033, q)
	nearDeposit(p, p.grid.objects[p.grid.coreID(0)])
	p.rest()
	x := authorizeYard(t, w, p, 5033, q)
	return s, x
}
func rigSurvey(t *testing.T, w *World, p *pilot, hull int) {
	t.Helper()
	p.Ranks[0] = 5
	p.deliverHull(hull)
	p.equip(Command{Op: "board", Item: hull}, w.now(), 0)
	if p.Active != hull {
		t.Fatal("hull", p.notices)
	}
}
func shareTest(t *testing.T, hulls []int) {
	t.Helper()
	w := New()
	now := justiceClock(w)
	a := slotPilot(t, w, "north", 240, 0)
	rigSurvey(t, w, a, hulls[0])
	s, x := installPrism(t, w, a, now)
	z := a.grid
	old := z.objects[z.coreID(0)]
	// Whole-unit inputs make both sides of this ratio exact.
	if n := z.prismCut(old, 400, 10, false); n != 1 {
		t.Fatal("unassisted", n)
	}
	denyDeck(t, w, a, 5033, workRequest{Action: "yardScoop", Ticket: x.ID})
	link := Command{Mode: "phaseLink", Ref: x.ID, Value: 1}
	sounding(t, w, a, link, false)
	*now = x.Finish
	for i, hull := range hulls {
		p := a
		if i > 0 {
			p = slotPilot(t, w, []string{"", "south", "east"}[i], 240, 0)
			rigSurvey(t, w, p, hull)
			p.grid.command(p, Command{Op: "undock"})
			w.shiftRealm(p, mouth{240, s.Way}, 0)
			p.ship.X, p.ship.Y, p.ship.Z = x.Pad[0], x.Pad[1], x.Pad[2]
		}
		sounding(t, w, p, link, true)
		sounding(t, w, p, link, false)
		if i < len(hulls)-1 && z.lode.Charging != 0 {
			t.Fatal("insufficient power")
		}
	}
	if z.lode.Charging != *now+60 || z.lode.Power < 100 {
		t.Fatal(z.lode)
	}
	*now += 59
	steps(w, 5)
	if z.lode.Stable != 0 || w.hub.Yards[x.ID].Uses != 0 {
		t.Fatal("early")
	}
	// No intervening simulation tick between disconnection and re-entry.
	if len(z.pilots) == 1 {
		viewer := launchSurvey(t, w, "spotter", 240)
		w.shiftRealm(viewer, mouth{240, s.Way}, 40)
	}
	z.remove(a)
	z.add(a)
	sounding(t, w, a, link, true)
	if z.lode.Charging != *now+60 {
		t.Fatal("retained disconnected feed")
	}
	*now += 59
	steps(w, 5)
	a.ship.X += 20
	steps(w, 5)
	if z.lode.Charging != 0 || a.linkedPrism != 0 {
		t.Fatal("unmoored", z.lode)
	}
	a.ship.X -= 20
	sounding(t, w, a, link, true)
	*now += 59
	steps(w, 5)
	if z.lode.Stable != 0 {
		t.Fatal("kept broken timer")
	}
	*now++
	steps(w, 5)
	if z.lode.Stable != *now+300 || w.hub.Yards[x.ID].Uses != 1 {
		t.Fatal("coherence", z.lode)
	}
	if n := z.prismCut(old, 400, 10, false); n != 10 {
		t.Fatal("charged", n)
	}
	if s.Frontier.Veins[0] != old.HP+11 {
		t.Fatal("shared supply")
	}
	// A real timed lock. At 40 m3/cycle the first guaranteed cut ends
	// the measured order. No legacy mineral is awarded for this rock.
	nearDeposit(a, old)
	a.stats.Mine = 50
	base := a.Freight
	generic := a.available(old.Variant)
	w.Command(a.ID, miningBid(a, old, 1))
	if a.Load[rainbowStone] != 0 || a.contactFor(old.ID) == nil {
		t.Fatal("instant")
	}
	steps(w, 35)
	if a.Load[rainbowStone] != 1 || a.Freight != base+40 || a.available(old.Variant) != generic || s.Frontier.Veins[0] != old.HP+12 {
		t.Fatalf("mining %+v %v %d", a.Mining, a.Load, old.HP)
	}
	for k := 2; k <= 10; k++ {
		*now = z.lode.Stable
		steps(w, 5)
		if z.lode.Charging != *now+60 {
			t.Fatal("new cycle", z.lode)
		}
		*now += 60
		steps(w, 5)
		if w.hub.Yards[x.ID].Uses != k {
			t.Fatal("spent", k)
		}
	}
	*now += 400
	steps(w, 5)
	if z.lode.Charging != 0 || z.lode.Stable != 0 || a.linkedPrism != 0 {
		t.Fatal("empty anchor")
	}
	sounding(t, w, a, link, false)
	*now = s.Frontier.First + sweepSpan
	if z.prismCut(old, 400, 10, false) != 0 {
		t.Fatal("stale object before next frame")
	}
	steps(w, 5)
	if z.objects[old.ID] != nil || z.lode.Stage != 2 {
		t.Fatal("moved")
	}
	w = deckReload(t, w)
	if w.hub.Yards[x.ID].Uses != 10 || w.hub.stage(s.Realm, s.Way).Frontier.Veins[0] != s.Frontier.Veins[0]-12 || w.registry[a.ID].Load[rainbowStone] != 1 {
		t.Fatal("checkpoint")
	}
}
func TestPrismLines(t *testing.T) {
	for _, v := range [][]int{{2, 2, 2}, {5, 5}, {7}} {
		shareTest(t, v)
	}
}
