package sim

import (
	"fmt"
	"testing"
)

// Use the public blueprint, its matching core and a genuinely occupied
// moon orbit. Do not infer availability just from the size of the mesh.
func openIndustrialDock(t *testing.T, w *World, p *pilot, id int) *stead {
	t.Helper()
	h, now := &w.hub, w.now()
	x := &stead{Item: id, Title: fmt.Sprintf("流明 %d 号", id), Owner: p.ID, Realm: p.sector, Planet: 1, Policy: "private", Born: now - 88200, Finish: now - 900, Ready: now, Timer: 12}
	x.Kernel = 5415 + x.coreType()
	if x.refinery() {
		for x.Planet <= numWorlds(p.sector) && !h.placeMoon(x, 1, now) {
			x.Planet++
		}
		if x.Planet > numWorlds(p.sector) {
			t.Fatal("no moon", p.sector)
		}
	} else if !h.placeStead(x, now) {
		t.Fatal("no grid")
	}
	if x.model().n("size") >= 3 {
		x.Parts = []hardpoint{{Item: 5406, On: true}}
		x.PaidTo = now + 3600
	}
	if why := h.newSiteCheck(x, now); why != "" {
		t.Fatal("anchor", id, why)
	}
	if _, why := x.calculate(); why != "" {
		t.Fatal("power", id, why)
	}
	x.Fuel = x.rate() * (365*24 - 1)
	x.ID = h.next()
	h.publishYard(x)
	return x
}

func TestIndustrialBerthMatrix(t *testing.T) {
	for _, site := range []struct{ id, size, ship int }{
		{5341, 2, 136}, {5342, 3, 141}, {5343, 4, 172}, {5344, 2, 150}, {5345, 3, 152},
	} {
		t.Run(fmt.Sprint(site.id), func(t *testing.T) {
			w := New()
			now := justiceClock(w)
			p := slotPilot(t, w, "skipper", 1, 0)
			g := slotPilot(t, w, "guest", 1, 0)
			x := openIndustrialDock(t, w, p, site.id)
			if x.xlCitadel() || x.citadelSize() != site.size || x.rim() != []float64{45, 85, 150, 45, 45}[site.id-5341] || x.hangarRule(capsuleClass) != "" {
				t.Fatal("invalid physical site", x.Way, x.citadelSize(), x.rim())
			}
			total, launch := 0, 0
			for i := range hullCount {
				ordinary := codex.Hulls[i].Capital == 0
				industrial := i >= 152 && i <= 155
				ok := ordinary || site.id == 5343 && codex.Hulls[i].Capital == 1 || site.id == 5345 && industrial
				oneWay := site.id == 5342 && codex.Hulls[i].Capital == 1 || site.id == 5343 && codex.Hulls[i].Capital == 2
				why := x.admitHull(&w.hub, p, i, *now)
				if (why == "") != ok || x.factoryLaunch(i) != oneWay || x.admitHull(&w.hub, g, i, *now) == "" {
					t.Fatal("admission", i, why, ok, oneWay)
				}
				if ok {
					total++
				}
				if oneWay {
					launch++
				}
			}
			p.Credits = 1999999999
			p.deliverHull(site.ship)
			w.Command(p.ID, Command{Op: "board", Item: site.ship})
			if p.Active != site.ship {
				t.Fatal(p.notices)
			}
			w.Command(p.ID, Command{Op: "undock"})
			orderCitadel(w, p, x)
			untilMoored(t, w, p, x)
			if p.berth() != x.Realm+x.Way*SectorCount || !p.grid.localCitadel() {
				t.Fatal("wrong berth")
			}
			for _, i := range []int{1, 136, 152, 172, 189, 192} {
				allowed := x.has("exchange", *now) && x.hangarRule(i) == ""
				if (p.purchaseBerth(i, *now) == "") != allowed {
					t.Fatal("purchase", i, p.purchaseBerth(i, *now))
				}
			}
			doDeck(t, w, p, 0, workRequest{Action: "yardRename", Ticket: x.ID, Aim: "流明工业港"})
			w = deckReload(t, w)
			p = w.registry[p.ID]
			x = w.hub.Yards[x.ID]
			if !p.Docked || p.Citadel != x.ID || p.DockName != "流明工业港" || p.Active != site.ship {
				t.Fatal("restored")
			}
			w.Command(p.ID, Command{Op: "undock"})
			if p.Docked || p.grid.info.Orbit != x.Way {
				t.Fatal("undock")
			}
			for range 12 {
				w.Tick(nil)
			}
			if p.Docked {
				t.Fatal("unsolicited dock")
			}
			steps(w, p.PortClock.Hold)
			orderCitadel(w, p, x)
			untilMoored(t, w, p, x)
			t.Log("hangar", total, "launch-only", launch, "denied", hullCount-total, "trial", p.Active, "surface km", x.rim())
		})
	}
}
func TestIndustrialPortCoordinates(t *testing.T) {
	w := New()
	justiceClock(w)
	p := slotPilot(t, w, "moons", 1, 0)
	x := openIndustrialDock(t, w, p, 5345)
	planet, moon, tower := arcBody(x.Way)
	if tower || !citadelPort(x.Realm+x.Way*SectorCount) || citadelPort(x.Realm+arcWay(x.Realm, planet, moon, true)*SectorCount) {
		t.Fatal("wrong arc")
	}
	for _, id := range []int{5334, 5343, 5348, 5129, 5331} {
		other := *x
		other.Item = id
		if other.citadelSize() != 0 {
			t.Fatal("invalid moon port", id)
		}
	}
	// Early refineries stay at their original grid after the lunar upgrade.
	y := *x
	if !w.hub.placeStead(&y, w.now()) || y.citadelSize() != 3 || y.hangarRule(152) != "" {
		t.Fatal("legacy orbit")
	}
}
