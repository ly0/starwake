package sim

import (
	"maps"
	"reflect"
	"testing"
)

func primeWell(t *testing.T, w *World, p *pilot, now *int64, gas, fuel int) *stead {
	t.Helper()
	w.shiftRealm(p, mouth{240, 0}, 5)
	p.grid.dock(p)
	*now += anchorWeek
	r := workRequest{Action: "yardDeploy", Page: "stead", Mode: "private", Planet: 1, Moon: 1, Slot: 13}
	acquire(t, w, p, 5348, 1)
	x := authorizeYard(t, w, p, 5348, r)
	if x.Finish-*now != 2700 || x.Pump == nil || x.warm() {
		t.Fatal("well timing", x)
	}
	denyDeck(t, w, p, 0, yardCall(x, "yardStartWell"))
	*now = x.Finish
	denyDeck(t, w, p, 0, yardCall(x, "yardMine"))
	denyDeck(t, w, p, 5404, yardCall(x, "yardFit"))
	acquire(t, w, p, 7017, fuel)
	fill := yardCall(x, "yardFuel")
	fill.Count = fuel
	doDeck(t, w, p, 7017, fill)
	denyDeck(t, w, p, 0, yardCall(x, "yardStartWell"))
	w.hub.Markets.account(p.ID).at(p.berth()).addTraded(wellGas, gas+800)
	fill.Count = gas
	fill.Action = "yardGas"
	doDeck(t, w, p, wellGas, fill)
	doDeck(t, w, p, 0, yardCall(x, "yardStartWell"))
	return w.hub.Yards[x.ID]
}

func TestAutomaticWell(t *testing.T) {
	w, p, now := fleetOwner(t)
	x := primeWell(t, w, p, now, 4000, 1200)
	guest := slotPilot(t, w, "buyer", 240, 0)
	g := x.model()
	require := x.pumpRates()
	if g.n("purity") != 40 || g.n("autoFuel") != 5 || g.n("gasUse") != 200 || g.n("wellCap") != 500000 || x.Fuel != 200 || !x.warm() || len(require) < 2 {
		t.Fatal(g, x, require)
	}
	if o := x.wellInfo(&workTx{p: p, h: &w.hub, now: *now}, true); o.Cycles != 20 {
		t.Fatal("resource forecast", o)
	}
	if x.PaidTo != *now+3600 {
		t.Fatal("clock", x)
	}
	if x.advance(x.PaidTo-1) != x {
		t.Fatal("early")
	}
	y := x.advance(x.PaidTo)
	if y.Pump.Turns != 1 || y.Fuel != 195 || y.Pump.Gas != 3800 || len(x.Pump.Bin) != 0 {
		t.Fatal(y, x)
	}
	key := 0
	for k, rate := range require {
		if !moonOutput(k) || y.Pump.Bin[k] != rate/10000 {
			t.Fatal(k, y.Pump, rate)
		}
		key = k
	}
	period := 25
	full := x.advance(*now + int64(period*3600))
	one := x
	for i := 1; i <= period; i++ {
		one = one.advance(*now + int64(i*3600))
	}
	if !reflect.DeepEqual(full, one) || full.Pump.Turns != 20 || full.warm() || full.Fuel != 105 || full.Pump.Gas != 0 {
		t.Fatalf("elapsed %#v vs %#v", *full.Pump, *one.Pump)
	}
	for k, rate := range require {
		if full.Pump.Bin[k] != rate*20/10000 || full.Pump.Dust[k] != rate*20%10000 {
			t.Fatal("fraction", k, full.Pump)
		}
	}
	if !full.validPump() {
		t.Fatal("invalid output", full)
	}
	deploy := workRequest{Action: "yardDeploy", Page: "stead", Mode: "public", Planet: 1, Moon: 1}
	acquire(t, w, p, 5344, 1)
	denyDeck(t, w, p, 5344, deploy)
	*now += 3600
	x = w.hub.yard(x.ID, *now)
	take := yardCall(x, "yardSalt")
	take.Count = 2
	denyDeck(t, w, guest, key, take)
	permit := yardCall(x, "yardGuest")
	permit.Slot = 1
	permit.Aim = guest.ID
	doDeck(t, w, p, 0, permit)
	gained := doDeck(t, w, guest, key, take)
	if gained.Stock[key] != 2 {
		t.Fatal(gained.Stock)
	}
	skip := yardCall(x, "yardSetSalt")
	skip.Mode = "skip"
	denyDeck(t, w, guest, key, skip)
	doDeck(t, w, p, key, skip)
	*now += 3600
	y = w.hub.yard(x.ID, *now)
	if y.Pump.Bin[key] != x.Pump.Bin[key]-2 || len(y.pumpRates()) != len(require)-1 {
		t.Fatal("filter", key, y)
	}
	stop := yardCall(x, "yardStopWell")
	denyDeck(t, w, guest, 0, stop)
	doDeck(t, w, p, 0, stop)
	y = w.hub.yard(x.ID, *now+20*86400)
	if y.Pump.Turns != 2 || y.warm() {
		t.Fatal("stopped", y)
	}
	denyDeck(t, w, p, 0, yardCall(x, "yardRemoveAll"))
	reloaded := deckReload(t, w)
	if !maps.Equal(reloaded.hub.Yards[x.ID].Pump.Bin, y.Pump.Bin) {
		t.Fatal("reload")
	}
}

func TestAutomaticWellElapsed(t *testing.T) {
	found := map[int]bool{}
	tests := 0
	for realm := 0; realm < SectorCount+reachCount; realm++ {
		if territorySecurity(realm) >= .5 || shattered(realm) {
			continue
		}
		for no := 1; no <= numWorlds(realm); no++ {
			n := moonCensus(realm, no)
			if n == 0 || climate(realm, no) == 9 {
				continue
			}
			x := &stead{Item: 5348, Realm: realm, Planet: no, Way: arcWay(realm, no, n, false), PaidTo: 3600}
			x.pump()
			rates := x.pumpProducts()
			// No ore family should depend on the galaxy's ordinary asteroid yields.
			for k := range rates {
				found[k] = true
			}
			if tests >= 600 && realm < SectorCount {
				break
			}
			tests++
			seed := int(riftMix(realm, no))
			x.Fuel = seed % 420
			x.Pump.Gas = 200 + seed%14431
			if tests%3 == 0 {
				for k := range rates {
					x.Pump.Bin.add(k, 9_998_800)
					break
				}
			}
			if !x.validPump() || len(rates) == 0 {
				t.Fatal("base", x)
			}
			hours := seed%92 + 1
			once := x.advance(int64(hours*3600 + 53))
			hourly := x
			for i := 1; i <= hours; i++ {
				hourly = hourly.advance(int64(i*3600 + 53))
			}
			if !reflect.DeepEqual(hourly, once) || !once.validPump() || once.Pump.Bin.litres() > 500000000 || once.Pump.Turns > int64(hours) {
				t.Fatalf("batches %d %d %d %#v %#v", realm, no, hours, hourly.Pump, once.Pump)
			}
			break
		}
	}
	if tests < 1200 || len(found) != 20 {
		t.Fatal(tests, found)
	}
	t.Log("batch equivalence", tests, len(found))
}
func TestAutomaticWellRepair(t *testing.T) {
	w, p, now := fleetOwner(t)
	x := primeWell(t, w, p, now, 4000, 4100)
	*now += 3600
	x = w.hub.yard(x.ID, *now)
	other := slotPilot(t, w, "visitor", 240, 0)
	other.grid.command(other, Command{Op: "undock"})
	w.shiftRealm(other, mouth{x.Realm, x.Way}, 4)
	z := other.grid
	steps(w, 6)
	hit := func(n int) { z.damagePost(other, &z.posts[x.ID].Entity, n, &other.ship, "arc") }
	if x.rim() != 25 || x.hullLayers() != ([3]int{4000000, 4000000, 24000000}) {
		t.Fatal("lunar pump shell", x.hullLayers())
	}
	hit(31999996)
	if a := w.hub.Yards[x.ID]; a.Reinforced != 0 || a.Wounds != ([3]int{4000000, 3999999, 0}) {
		t.Fatal("early reinforcement", a.Wounds)
	}
	hit(50000000)
	old := w.hub.Yards[x.ID]
	if old.PaidTo != 0 || old.Reinforced <= *now || !old.shielded(*now) || old.Wounds[2] != 0 {
		t.Fatal("reinforcement", old)
	}
	if len(old.wellInfo(&workTx{p: p, h: &w.hub, now: *now}, true).Bin) > 0 {
		t.Fatal("cargo exposed")
	}
	for id := range old.Pump.Bin {
		req := yardCall(old, "yardSalt")
		req.Count = 1
		denyDeck(t, w, p, id, req)
	}
	block := yardCall(old, "yardDrain")
	block.Count = 1
	denyDeck(t, w, p, 7017, block)
	denyDeck(t, w, p, 0, yardCall(old, "yardRepair"))
	*now = old.Reinforced + 86400
	off := w.hub.yard(x.ID, *now)
	if off.Pump.Turns != 1 || off.Wounds[0] == 0 || off.Wounds[1] == 0 {
		t.Fatal("auto repair or production", off)
	}
	denyDeck(t, w, p, 0, yardCall(off, "yardStartWell"))
	denyDeck(t, w, p, 0, yardCall(off, "yardRepair"))
	y0 := off.clone()
	if n, rearmed := y0.restoreField(*now, shieldBand, 1000000); n != 1000000 || !rearmed || y0.warm() {
		t.Fatal("shield service")
	}
	w.hub.publishYard(y0)
	doDeck(t, w, p, 0, yardCall(off, "yardStartWell"))
	deckReload(t, w)
	hit(32000000)
	y := w.hub.Yards[x.ID]
	if y.Reinforced <= *now {
		t.Fatal("did not reset")
	}
	*now = y.Reinforced + 1
	hit(24000000)
	if w.hub.Yards[x.ID] != nil {
		t.Fatal("second shield")
	}
	n := 0
	for _, pack := range w.hub.Safety {
		if pack.Free {
			n += pack.Sealed[lunarBrace]
		}
	}
	if n != 1 {
		t.Fatal("armature", n)
	}
	deckReload(t, w)
}

func TestAutomaticWellTerritories(t *testing.T) {
	for _, place := range []string{"high", "own", "unclaimed", "hostile", "outer"} {
		t.Run(place, func(t *testing.T) {
			w, p, now := fleetOwner(t)
			*now += anchorWeek
			id, _ := denWorld()
			switch place {
			case "high":
				id = 0
			case "outer":
				id = SectorCount
			case "own", "hostile":
				g := w.hub.Network.member(p.ID)
				if place == "hostile" {
					g = found(t, w, slotPilot(t, w, "remote", id, 0), "ALT")
				}
				w.hub.Network.Frontier[id] = &territory{Sector: id, Owner: g.ID, Name: g.Name}
			}
			planet := 0
			for j := 1; j <= numWorlds(id); j++ {
				if climate(id, j) != 9 && hasSublunar(id, j) {
					planet = j
					break
				}
			}
			if planet == 0 {
				t.Fatal("no moon at", id)
			}
			r := workRequest{Page: "stead", Action: "yardDeploy", Mode: "private", Planet: planet, Moon: 1}
			if place == "outer" {
				p.equip(Command{Op: "purchase", Item: 5}, *now, 0)
				p.equip(Command{Op: "board", Item: 5}, *now, 0)
				for _, v := range [][2]int{{5348, 1}, {7017, 1015}} {
					acquire(t, w, p, v[0], v[1])
					doDeck(t, w, p, v[0], workRequest{Action: "yardLoad", Count: v[1]})
				}
				w.hub.Markets.account(p.ID).at(p.berth()).addTraded(wellGas, 800)
				doDeck(t, w, p, wellGas, workRequest{Action: "yardLoad", Count: 800})
				p.grid.command(p, Command{Op: "undock"})
				w.shiftRealm(p, mouth{id, farWay(id, aperture, 88, 0)}, 4)
			} else {
				if id != 0 {
					w.shiftRealm(p, mouth{id, 0}, 5)
					p.grid.dock(p)
				}
				acquire(t, w, p, 5348, 1)
			}
			if place == "high" {
				if territorySecurity(id) < .5 {
					t.Fatal(id)
				}
				denyDeck(t, w, p, 5348, r)
				if len(w.hub.Yards) > 0 {
					t.Fatal("wrong security")
				}
				return
			}
			x := authorizeYard(t, w, p, 5348, r)
			delay := int64(2700)
			if place == "unclaimed" || place == "hostile" {
				delay *= 6
			}
			if x.Realm != id || x.Finish-*now != delay || x.Pump == nil || x.warm() {
				t.Fatal(place, id, x.Finish-*now, x.Realm)
			}
			if place == "outer" {
				if p.Truss[5348] != 0 {
					t.Fatal("unpaid")
				}
				*now = x.Finish
				put := yardCall(x, "yardFuel")
				put.Count = 1015
				denyDeck(t, w, p, 7017, put)
				w.shiftRealm(p, mouth{id, x.Way}, 4)
				p.ship.X, p.ship.Y, p.ship.Z = x.Pad[0]+4, x.Pad[1], x.Pad[2]
				p.rest()
				doDeck(t, w, p, 7017, put)
				put.Action = "yardGas"
				put.Count = 800
				doDeck(t, w, p, wellGas, put)
				doDeck(t, w, p, 0, yardCall(x, "yardStartWell"))
				*now += 14400
				f := w.hub.yard(x.ID, *now)
				if f.warm() || len(p.Truss) > 0 || f.Pump.Turns != 4 || f.Fuel != 0 || f.Pump.Gas != 0 || len(f.Pump.Bin) < 1 {
					t.Fatal(f.Pump, f.Fuel, p.Truss)
				}
			}
			deckReload(t, w)
		})
	}
}
func TestAutomaticWellFabrication(t *testing.T) {
	w, p, now := fleetOwner(t)
	v := product(5348)
	h := &workTx{p: p, z: p.grid, h: &w.hub, now: *now}
	for _, n := range []int{1, 2, 3} {
		plan := h.productionSheet(&stead{Item: 5333}, v, n)
		if plan.Units != n || plan.Inputs[lunarBrace] != n || plan.Ceiling != 2 || v.Price <= product(lunarBrace).Price || len(plan.Inputs) < 4 {
			t.Fatal(plan)
		}
	}
}
