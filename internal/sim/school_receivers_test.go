package sim

import (
	"math"
	"testing"
)

func testPracticeSignals(t *testing.T, w *World, c Rehearsal) {
	t.Helper()
	count := 2
	if c.Course == "ripple" {
		count = 3
	}
	for i := 1; i < count; i++ {
		if err := w.JoinClient(c.IDs[i], c.Names[i], 0, c.Data[i], "s3", 172); err != nil {
			t.Fatal(err)
		}
	}
	steps(w, 10)
	helm, target := w.registry[c.IDs[0]], w.registry[c.IDs[1]]
	if c.Course == "undertow" {
		helm, target = target, helm
	}
	if !helm.Docked || helm.Citadel != c.Stops[0].Fort || helm.grid != target.grid || target.Docked {
		t.Fatal("course positions", helm.Citadel, target.Active, target.Docked)
	}
	station := w.hub.Yards[helm.Citadel]
	w.Command(helm.ID, deckWatch(helm))
	ready := chair(t, w, helm)
	if ready.Session == 0 || len(ready.Racks) == 0 || ready.Racks[0].Block != "" {
		t.Fatal(ready)
	}
	switch c.Course {
	case "signal":
		if len(ready.Racks) != 6 || ready.Racks[0].Mount != 5360 || target.Active != 156 || station.Locker[8338] != 1 {
			t.Fatal("frequency setup")
		}
		code := wallBid(t, w, helm, "load", 0, "")
		code.Origin = 8338
		w.Command(helm.ID, code)
		w.Command(helm.ID, wallBid(t, w, helm, "lock", -1, target.ID))
		for i := 0; i < 300; i++ {
			if d := helm.grid.fireDecks[helm.Citadel].contact(target.ID); d != nil && d.Left == 0 {
				break
			}
			steps(w, 1)
		}
		for i := 0; i < 2; i++ {
			w.Command(helm.ID, wallBid(t, w, helm, "once", i, target.ID))
		}
		steps(w, 1)
		if target.field == nil || len(target.field.jams) != 1 || target.field.blind || target.field.web >= 1 || !target.canSense(ready.Host) {
			t.Fatal("receiver", target.field, helm.notices)
		}
	case "ripple":
		other := w.registry[c.IDs[2]]
		if math.Abs(centerDistance(&target.ship, &other.ship)-14) > .001 || target.grid != other.grid || ready.Racks[0].Mount != 5366 {
			t.Fatal("vertical lane")
		}
		at := target.position().add(axis3{0, 0, 7})
		sendRipple(t, w, helm, 0, at)
		steps(w, 100)
		for _, q := range []*pilot{target, other} {
			if q.field == nil || q.field.web >= 1 {
				t.Fatal("double hit", q.ship.Name, q.position(), at, helm.notices)
			}
		}
	case "undertow":
		if len(ready.Racks) != 1 || ready.Racks[0].Mount != 5364 {
			t.Fatal("bubble fit")
		}
		sendRipple(t, w, helm, 0, target.position())
		steps(w, 100)
		if !helm.grid.insideNet(target, w.now()) {
			t.Fatal("not blocked", target.position(), helm.notices)
		}
		w.Command(target.ID, Command{Op: "move", Mode: "leaveField", Value: target.Active, Origin: target.sector + 1, Item: target.grid.info.Orbit})
		steps(w, 260)
		if helm.grid.insideNet(target, w.now()) || len(helm.grid.wakes) != 1 {
			t.Fatal("still blocked", target.Action, target.notices)
		}
	}
}
