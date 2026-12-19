package sim

import "testing"

func TestSpecialHoldMining(t *testing.T) {
	w, p, _ := transport(t, 144)
	fitNow(t, w, p, fittedShip{Hull: p.Active, Slots: [equipmentSlots]uint8{0: 31}})
	w.Command(p.ID, Command{Op: "undock"})
	way := geo.Stars[p.sector].Belts[0][0]
	w.Command(p.ID, Command{Op: "transferOrbit", Origin: p.sector + 1, Item: p.grid.info.Orbit, Value: way})
	for i := 0; i < 1500 && p.grid.info.Orbit != way; i++ {
		steps(w, 1)
	}
	if p.grid.info.Orbit != way {
		t.Fatal("failed to reach mining belt", p.Action, p.notices)
	}
	var e *Entity
	for j := range 3 {
		if p.grid.rocks[j].Variant == ore {
			e = &p.grid.rocks[j].Entity
			break
		}
	}
	if e == nil {
		t.Fatal("no ore at", way)
	}
	nearDeposit(p, e)
	acquireForTest(t, p.grid, p, e)
	p.adjust(salvage, p.room())
	limit := deckLimit(p.Active, miningStore)
	if !p.storeMined(ice, limit-3) || p.miningRoom(ore) != 3 {
		t.Fatal("wrong available volume")
	}
	before := e.HP
	w.Command(p.ID, miningBid(p, e, 0))
	steps(w, 1)
	if p.Mining.Result != "full" || p.Mining.Taken != 3 || p.available(ore) != 0 || p.minedUnits(ore) != 3 || before-e.HP != 3 || p.miningRoom(ice) != 0 || p.room() != 0 {
		t.Fatal("mining order", p.Mining, p.notices, p.mineralGauge())
	}
	steps(w, 25)
	if e.HP != before-3 || p.storeMined(ore, 1) {
		t.Fatal("over-extracted")
	}
	v := p.mineralGauge()
	if v.Litres != 1000*limit || v.Ore[ice] != limit-3 || v.Ore[ore] != 3 {
		t.Fatal(v)
	}
	p.adjust(salvage, -20)
	if !p.storeMined(salvage, 2) || p.available(salvage) != p.Capacity-18 || p.storeMined(ice, 1) {
		t.Fatal("cargo class leak")
	}
}

func TestSpecialHoldTerminal(t *testing.T) {
	w, p, _ := transport(t, 152)
	limit := deckLimit(p.Active, miningStore)
	for k := range 4 {
		if !p.storeMined(k, limit/4) {
			t.Fatal(k)
		}
	}
	if p.miningRoom(ice) != 0 || p.mineralRoom(rainbowStone) != 0 {
		t.Fatal("full")
	}
	for k := range 4 {
		c := loadSpecial(p, "yardOreOut", k, limit/4)
		doDeck(t, w, p, 0, c)
		denyDeck(t, w, p, 0, c)
		if n := w.hub.Markets.Investors[p.ID].Vaults[p.berth()].Items[k]; n != limit/4 {
			t.Fatal(k, n)
		}
		c.Action = "yardOreIn"
		c.Count = 2
		doDeck(t, w, p, 0, c)
		c.Action = "yardOreOut"
		c.Mode = "hold"
		doDeck(t, w, p, 0, c)
		if p.available(k) != 2 {
			t.Fatal(k, p.available(k))
		}
		denyDeck(t, w, p, 0, c)
	}
	if p.Decks[p.Active] != nil {
		t.Fatal("uncleared hold")
	}
	for _, k := range []int{rainbowStone, lunarFeed, pickArticle("prize", "vapour"), pickArticle("prize", "dust")} {
		if !p.storeMined(k, 2) || p.Load[k] != 0 || p.minedUnits(k) != 2 {
			t.Fatal(k, "misdirected mineral", product(k).Role)
		}
	}
	w = deckReload(t, w)
	p = w.registry[p.ID]
	if p.minedUnits(rainbowStone) != 2 || p.mineralGauge().Litres <= 0 {
		t.Fatal("reload")
	}
	p.storeMined(ore, 8)
	p.takeInputs(ore, 7)
	if p.available(ore) != 0 || p.minedUnits(ore) != 3 {
		t.Fatal("split production input debit")
	}
	for _, k := range []int{-1, salvage, articleStart} {
		denyDeck(t, w, p, 0, loadSpecial(p, "yardOreIn", k, 1))
	}
}
