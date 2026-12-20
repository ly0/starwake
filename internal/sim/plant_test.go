package sim

import (
	"bytes"
	"testing"
	"time"
)

// Start with a mature corporate charter in a suitable test system. Use the
// actual production quote and deployment, including the lunar pump and
// customs conversion. These synthetic owners do not alter the live ledger.
func plantChart(t *testing.T, w *World, clock *int64, path string, ids []string, item int, converted bool) {
	t.Helper()
	if item == relayItem {
		r := buildRelays(t, 0)
		p := r.p[0]
		r.at(p, 0)
		steps(r.World, 6)
		saveChartFixture(t, r.World, path, r.p...)
		return
	}
	*clock = time.Now().Unix() - anchorWeek - 3600 - 100
	system, worlds := denWorld()
	planet := worlds[0]
	if converted && item != 6834 {
		t.Fatal("only a customs gantry can be converted")
	}
	tower := product(item).Role == "tower"
	if item == 6834 || item == 5348 || tower {
		system, planet = 0, 1
	}
	a := slotPilot(t, w, ids[0], system, 0)
	b := slotPilot(t, w, ids[1], system, 0)
	guild := found(t, w, a, "LEAF")
	a.Credits = maxBalance / 2
	*clock += anchorWeek
	var x *stead
	if item == 5348 {
		*clock -= anchorWeek
		x = primeWell(t, w, a, clock, 4000, 2600)
	} else {
		if item != 6834 && !tower {
			w.hub.Network.Frontier[system] = &territory{Sector: system, Owner: guild.ID, Name: guild.Name}
		} else if !tower {
			teachDeck(t, w, a, 3, 1)
		}
		acquire(t, w, a, item, 1)
		x = authorizeYard(t, w, a, item, workRequest{Action: "yardDeploy", Mode: "public", Planet: planet})
		*clock = x.Finish
		if tower {
			fuel := pickArticle("stores", "fuel")
			acquire(t, w, a, fuel, x.rate()*24)
			doDeck(t, w, a, fuel, workRequest{Action: "yardFuel", Ticket: x.ID, Count: x.rate() * 24})
			doDeck(t, w, a, 0, workRequest{Action: "yardIgnite", Ticket: x.ID})
			x = w.hub.Yards[x.ID]
		}
		if converted {
			for id, n := range officeParts() {
				w.hub.Markets.account(a.ID).at(a.berth()).addTraded(id, n)
			}
			doDeck(t, w, a, item, workRequest{Action: "yardComplete", Ticket: x.ID})
			x = w.hub.Yards[x.ID]
			*clock = x.Ready
		}
	}
	a.grid.command(a, Command{Op: "undock"})
	visitHook(t, w, a, x, 6+x.rim()+a.ship.rim())
	steps(w, 3)
	saveChartFixture(t, w, path, a, b)
}

func TestCustomsMachinery(t *testing.T) {
	w, p, clock := fleetOwner(t)
	*clock += anchorWeek
	teachDeck(t, w, p, 3, 1)
	acquire(t, w, p, 6834, 1)
	x := authorizeYard(t, w, p, 6834, workRequest{Action: "yardDeploy", Mode: "public", Planet: 1})
	p.grid.command(p, Command{Op: "undock"})
	visitHook(t, w, p, x, 6)
	var stream sectorStream
	check := func(want string) {
		t.Helper()
		e := p.grid.syncPost(x, *clock).Entity
		version := stream.version
		stream.update(&Scene{Entities: []Entity{e}})
		if e.Machinery != want || version == stream.version || !bytes.Contains(stream.descriptor, []byte(`"machinery":"`+want+`"`)) {
			t.Fatal(e.Badge, e.Machinery, want, string(stream.descriptor))
		}
	}
	*clock = x.Finish
	check("frame")
	w.shiftRealm(p, mouth{0, 0}, 3)
	p.grid.dock(p)
	for id, n := range officeParts() {
		w.hub.Markets.account(p.ID).at(p.berth()).addTraded(id, n)
	}
	doDeck(t, w, p, 6834, workRequest{Action: "yardComplete", Ticket: x.ID})
	x = w.hub.Yards[x.ID]
	p.grid.command(p, Command{Op: "undock"})
	visitHook(t, w, p, x, 6)
	*clock = x.Ready - 1
	check("standby")
	*clock = x.Ready
	check("active")
	raw := *x
	raw.Reinforced = *clock + 20
	x = &raw
	check("standby")
}

func TestTowerScaleAndMachinery(t *testing.T) {
	var classes [4]int
	for item := 5290; item <= 5331; item++ {
		w, p, now := fleetOwner(t)
		*now += anchorWeek
		v := product(item)
		size := v.n("size")
		classes[size]++
		acquire(t, w, p, item, 1)
		r := workRequest{Action: "yardDeploy", Page: "stead", Mode: "corp", Planet: 1, Moon: 1}
		x := authorizeYard(t, w, p, item, r)
		if !x.starbase() || x.Finish-*now != int64(v.n("anchor")/1000) || x.citadelSize() != 0 || x.rate() != v.n("fuel") || x.rate() < 1 {
			t.Fatal("tower ownership or timing", item)
		}
		*now = x.Finish
		// A second purchase cannot occupy the same moon.
		acquire(t, w, p, item, 1)
		denyDeck(t, w, p, item, r)
		start := workRequest{Action: "yardIgnite", Ticket: x.ID}
		denyDeck(t, w, p, 0, start)
		fuel := pickArticle("stores", "fuel")
		acquire(t, w, p, fuel, x.rate()*2)
		doDeck(t, w, p, fuel, workRequest{Action: "yardFuel", Ticket: x.ID, Count: x.rate() * 2})
		doDeck(t, w, p, 0, start)
		denyDeck(t, w, p, 0, start)
		p.grid.command(p, Command{Op: "undock"})
		visitHook(t, w, p, x, 6)
		read := func(want string, remaining int) {
			t.Helper()
			live := w.hub.yard(x.ID, *now)
			e := p.grid.syncPost(live, *now)
			expected := [...]int{0, 787, 992, 1250}[size]
			if e.Variant != item || e.RimM != expected || live.Fuel != remaining || e.Machinery != want || int(live.rim()*1000) != e.RimM {
				t.Fatalf("tower %d physical or power mismatch %d %d %d %s %s", item, e.Variant, e.RimM, live.Fuel, e.Machinery, want)
			}
		}
		read("active", x.rate())
		*now += 3600
		read("active", 0)
		*now += 3600
		read("standby", 0)
	}
	if classes != [4]int{0, 14, 14, 14} {
		t.Fatal(classes)
	}
}
