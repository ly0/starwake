package sim

import (
	"encoding/json"
	"math"
	"testing"
)

func TestShelterRoutes(t *testing.T) {
	const realm = shelterRealm
	w := New()
	now := justiceClock(w)
	h := &w.hub
	id := hostStar(realm)
	if nightClass(realm) != 12 || !shattered(realm) || id == 0 {
		t.Fatal(id)
	}
	for n := range shelterSites {
		k, way := shelterPort(n), shelterWay(n)
		if !validPort(k) || k <= 1<<32 || k >= 1<<52 || shelterIndex(id, way) != n || !validPosition(id, way) || !hasStation(id, way) || wayName(id, way) != whereShip(k) || !samePortSystem(k, shelterPort(0)) || samePortSystem(k, id) || marketReach(k, id) || !marketReach(k, shelterPort((n+1)%4)) {
			t.Fatal(n, k, way)
		}
		if validPosition(id, way+1) || validPosition((id+1)%SectorCount, way) || validPort(k+1) {
			t.Fatal("false shelter", n)
		}
		if d := waySpace(id, way).sub(shelterSites[n].body()).length() - float64(outerRadius(realm, shelterSites[n].World)); math.Abs(d-12300) > .001 {
			t.Fatal("orbit", d)
		}
	}
	for year := 0; year < 250; year++ {
		found := map[int]bool{}
		balance := map[int]int{}
		for _, x := range h.lanes(realm, *now) {
			d := x.Ends[1].Realm
			if !x.valid(x.Lane, h.Serial) || found[d] || nightClass(d) < 7 || nightClass(d) > 9 {
				t.Fatal(x)
			}
			found[d] = true
			balance[nightClass(d)]++
		}
		if len(found) != 12 || balance[7] != 4 || balance[8] != 4 || balance[9] != 4 {
			t.Fatal(found, balance)
		}
		*now += 1234567
	}
	deckReload(t, w)
}

func TestShelterPassage(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := launchSurvey(t, w, "wader", 0)
	sounding(t, w, p, Command{Mode: "shelter", Slot: 2, Value: 1}, false)
	h := &w.hub
	id := hostStar(shelterRealm)
	ln := h.lanes(shelterRealm, *now)[0]
	w.shiftRealm(p, ln.Ends[0], 4)
	sounding(t, w, p, Command{Mode: "shelter", Slot: 4, Value: 1}, false)
	w.Command(p.ID, Command{Op: "dock"})
	if p.Action == "dock" || p.Action == "spool" {
		t.Fatal("host leakage")
	}
	for i, o := range shelterSites {
		p.Energy = 100
		sounding(t, w, p, Command{Mode: "shelter", Slot: i, Value: 1}, true)
		for j := 0; !p.Docked && j < 3200; j++ {
			steps(w, 1)
		}
		z := p.grid
		if !p.Docked || z.realm() != shelterRealm || p.berth() != shelterPort(i) || z.port.Name != o.label() || z.solid().model == nil || p.specialty() != o.Office || len(z.neighbors) > 0 {
			t.Fatalf("arrival %d, %d/%d port=%d dock=%v %s %s %f", i, p.sector, z.info.Orbit, p.berth(), p.Docked, p.Action, z.port.Name, distance(&p.ship, &z.port))
		}
		if z.marketsAt(id) || !z.marketsAt(shelterPort(3)) || p.canCommission(7) == "" {
			t.Fatal("market", i)
		}
		for _, mode := range []string{"", "exchange", "stores", "parts", "press", "survey", "parcel", "workshop", "freight"} {
			if data := w.Details(p.ID, Command{Mode: mode, Value: p.berth(), Item: 1}); !json.Valid(data) {
				t.Fatal("details", mode, string(data))
			}
		}
		again := deckReload(t, w).registry[p.ID]
		if !again.Docked || again.berth() != shelterPort(i) || again.grid.realm() != shelterRealm {
			t.Fatal("reload")
		}
		steps(w, p.PortClock.Hold)
		w.Command(p.ID, Command{Op: "undock"})
		steps(w, 6)
		if p.Docked || p.flightSpace().body.occupied(p.position(), p.flightSpace().radius) {
			t.Fatal("departure", i)
		}
		w.Command(p.ID, Command{Op: "dock", Mode: "port", Origin: id + 1, Item: z.info.Orbit, Value: 0})
		if p.Action == "dock" || p.Action == "spool" {
			t.Fatal("host shortcut")
		}
	}
}
func TestShelterMarket(t *testing.T) {
	w := New()
	_ = justiceClock(w)
	id := hostStar(shelterRealm)
	a := slotPilot(t, w, "owner", id, shelterWay(1))
	b := slotPilot(t, w, "trader", id, shelterWay(3))
	c := slotPilot(t, w, "local", id, 0)
	k := 7017
	if a.berth() == c.berth() || a.grid.connected(c.grid) || !a.grid.connected(b.grid) {
		t.Fatal("alias")
	}
	buyHere := func(p *pilot, n int) workView { return acquire(t, w, p, k, n) }
	if buyHere(a, 8).Stock[k] != 8 {
		t.Fatal("supplier")
	}
	ask := workRequest{Action: "ask", Price: 19, Count: 7, Days: 1}
	sell := doDeck(t, w, a, k, ask)
	if len(sell.Open) != 1 {
		t.Fatal("listing")
	}
	req := workRequest{Action: "takeAsk", Price: 19, Count: 3, Ticket: sell.Open[0].ID, Port: a.berth()}
	denyDeck(t, w, c, k, req)
	if n := len(buyHere(c, 8).Orders); n != 0 {
		t.Fatal("leaked orders", n)
	}
	view := doDeck(t, w, b, k, req)
	if view.Stock[k] != 0 || view.Other[a.berth()][k] != 3 {
		t.Fatal("remote delivery", view.Stock, view.Other)
	}
	home := doDeck(t, w, c, k, ask)
	if len(home.Open) != 1 {
		t.Fatal("home listing")
	}
	req.Ticket = home.Open[0].ID
	req.Port = c.berth()
	denyDeck(t, w, a, k, req)
	for _, p := range []*pilot{a, b, c} {
		for _, r := range w.hub.Markets.marketSurvey(p.berth(), w.now()) {
			if shelterAddress(r.Port) != shelterAddress(p.berth()) {
				t.Fatal("wrong region")
			}
		}
		if book := seeParts(t, w, p, 77); book.Sector != p.berth() {
			t.Fatal("parts")
		}
	}
	other := deckReload(t, w)
	if other.hub.Markets.Investors[b.ID].kits(a.berth())[k] != 3 || other.hub.Markets.Investors[c.ID].kits(a.berth())[k] != 0 {
		t.Fatal("inventory moved")
	}
}
