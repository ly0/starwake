package sim

import "testing"

func testShipyardShift(t *testing.T, w *World, p *pilot, course string, id int64) {
	t.Helper()
	current := func() *stead { return w.hub.Yards[id] }
	x := current()
	now := w.now()
	if !p.Docked || p.Citadel != 0 || x == nil || x.Item != 5342 || x.Corporation != w.hub.Network.member(p.ID).ID || !x.service("forge", now) {
		t.Fatal("shipyard not commissioned", now, id)
	}
	bay := func() stockpile { return w.hub.Markets.account(p.ID).kits(p.berth()) }
	build := workRequest{Page: "stead", Action: "yardBuild", Ticket: id, Feed: "local", Count: 1}
	pickup := func(j factoryJob) workRequest {
		return workRequest{Page: "stead", Action: "yardDeliver", Ticket: id, Node: int(j.ID)}
	}
	var item, quantity int
	switch course {
	case "salvage":
		item, quantity = 8360, 10
		denyDeck(t, w, p, item, build)
		doDeck(t, w, p, 8341, workRequest{Action: "salvageCut", Page: "market", Count: 2, Mode: "hold"})
		if bay()[8341] != 120 {
			t.Fatal("target yield", bay()[8341])
		}
		build.Dispatch = "private"
	case "furnace":
		item, quantity = 8414, 40
		if bay()[item] != 0 {
			t.Fatal("supplied product before manufacturing")
		}
		denyDeck(t, w, p, item, workRequest{Page: "stead", Action: "yardFuel", Ticket: id, Count: 1})
	case "slipway":
		item, quantity = 5332, 1
		if bay()[8396] != 3 || bay()[8388] != 0 || len(x.Jobs) != 2 {
			t.Fatal("unfinished hull kit", bay(), x.Jobs)
		}
		for _, j := range []factoryJob{x.Jobs[1], x.Jobs[0]} {
			denyDeck(t, w, p, item, build)
			if j.Until > now || j.Since >= now || j.Units != 1 || j.Private != (j.Product == 8396) {
				t.Fatal(j)
			}
			doDeck(t, w, p, j.Product, pickup(j))
			denyDeck(t, w, p, j.Product, pickup(j))
		}
		if bay()[8396] != 3 || bay()[8388] != 1 || current().Vault[p.ID][8396] != 1 {
			t.Fatal("storage split")
		}
		denyDeck(t, w, p, item, build)
		build.Feed = "blend"
		_, view := deckPreview(t, w, p, item, build)
		if view.Quote == nil || view.Quote.Changes[8396] != -3 || view.Quote.Vault[8396] != -1 || view.Quote.Changes[8388] != -1 {
			t.Fatal("split receipt", view.Quote)
		}
	}
	doDeck(t, w, p, item, build)
	if len(current().Jobs) != 1 {
		t.Fatal("no work")
	}
	j := current().Jobs[0]
	if j.Product != item || j.Units != quantity || j.Until <= now || j.Since < now || j.Pause != 0 {
		t.Fatal(j)
	}
	denyDeck(t, w, p, item, pickup(j))
	// Advance a test-local World, after the serialized exercise has been
	// admitted. The rehearsal launcher exposes no such operation.
	w.now = func() int64 { return j.Until }
	w.millis = func() int64 { return j.Until * 1000 }
	doDeck(t, w, p, item, pickup(j))
	if len(current().Jobs) != 0 {
		t.Fatal("unclaimed product")
	}
	if course == "salvage" {
		if current().Vault[p.ID][8360] != 10 || bay()[8341] != 40 {
			t.Fatal("split goods")
		}
	} else if bay()[item] != quantity {
		t.Fatal("short delivery", bay()[item])
	}
	if course == "furnace" {
		doDeck(t, w, p, item, workRequest{Page: "stead", Action: "yardFuel", Ticket: id, Count: 40})
		if current().FuelMix[0] != 40 || bay()[item] != 0 {
			t.Fatal("wrong grade")
		}
	}
}
