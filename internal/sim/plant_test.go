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
	*clock = time.Now().Unix() - anchorWeek - 3600 - 100
	system, worlds := denWorld()
	planet := worlds[0]
	if converted && item != 6834 {
		t.Fatal("only a customs gantry can be converted")
	}
	if item == 6834 || item == 5348 {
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
		if item != 6834 {
			w.hub.Network.Frontier[system] = &territory{Sector: system, Owner: guild.ID, Name: guild.Name}
		} else {
			teachDeck(t, w, a, 3, 1)
		}
		acquire(t, w, a, item, 1)
		x = authorizeYard(t, w, a, item, workRequest{Action: "yardDeploy", Mode: "public", Planet: planet})
		*clock = x.Finish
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
	visitHook(t, w, a, x, 6)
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
