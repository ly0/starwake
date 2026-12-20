package sim

import (
	"encoding/json"
	"math"
	"slices"
	"testing"
)

func openPress(t *testing.T, w *World, p *pilot, x float64, k ...int) []millOrder {
	t.Helper()
	core := 7627
	if p.Active == 150 {
		core = 7625
	} else if p.Active == 151 {
		core = 7623
	}
	mountSystem(t, w, p, 0, core)
	for i, id := range k {
		mountSystem(t, w, p, i+1, id)
	}
	fuel, n, _ := p.systemBill(product(core), 0)
	supplyShip(t, p, fuel, n)
	systemsAway(t, w, p, x, 77)
	fireDevice(t, w, p, launchDevice(p, 0))
	var out []millOrder
	for i := range k {
		r := fireDevice(t, w, p, launchDevice(p, i+1))
		out = append(out, millOrder{Target: p.ID, Slot: i + 1, RunID: r.Key})
	}
	return out
}

func boardPress(t *testing.T, w *World, p *pilot) systemsBoard {
	t.Helper()
	var b systemsBoard
	err := json.Unmarshal(w.Command(p.ID, Command{Op: "systemReadings"}), &b)
	if err != nil || b.Pilot != p.ID {
		t.Fatalf("invalid readout %v %v", b.Pilot, err)
	}
	return b
}

func TestCompressionManifest(t *testing.T) {
	w, a, _ := systemHull(t, 152)
	b := slotPilot(t, w, "slant", a.sector, a.grid.info.Orbit)
	b.Credits = maxBalance / 2
	b.Institute = a.Institute.copy()
	b.Ranks = a.Ranks
	b.deliverHull(150)
	w.Command(b.ID, Command{Op: "board", Item: 150})
	b.setEquipment(fittedShip{Hull: b.Active, Core: b.Fit})
	b.setStats()
	b.restore()
	if b.Active != 150 {
		t.Fatal("wrong platform")
	}
	list := append(openPress(t, w, a, -90, 7679, 7686, 7707), openPress(t, w, b, -60, 7681, 7683)...)
	p := systemsMate(t, w, a, "miner", 144, 10)
	c := requestFleet(p, "compress", a.ID, b.ID, p.ID)
	c.Mode = "hold"
	c.Mills = list
	all := []int{ore, titanium, ice, iridium, rainbowStone, upperAir}
	for i := lunarFeed; i < lunarPress; i++ {
		all = append(all, i)
	}
	for i := cloudFirst; i < cloudPress; i++ {
		all = append(all, i)
	}
	totals := map[int]pressMeter{}
	for idx, id := range all {
		role, result := pressRecipe(id)
		count := idx%3 + 1
		if !p.storeMined(id, count) {
			t.Fatal("storing", id, count)
		}
		for i, mod := range []int{7679, 7686, 7707, 7681, 7683} {
			if product(mod).Role != role {
				continue
			}
			list[i].Lots = append(list[i].Lots, [2]int{id, count})
			m := totals[mod]
			m.Saved += int64(count) * (pressLitres(id) - pressLitres(result))
			m.Units += int64(count)
			m.Batches = 1
			totals[mod] = m
		}
	}
	if len(all) != 91 || len(list[3].Lots) != 26 || len(totals) != 5 || len(list[1].Lots) != 60 {
		t.Fatal("catalogue", totals)
	}
	before, rev := p.Decks[p.Active], p.Revision
	reject := func(q Command, label string) {
		t.Helper()
		w.Command(p.ID, q)
		if before != p.Decks[p.Active] || p.Revision != rev {
			t.Fatal("partial commit", label)
		}
		for _, h := range []*pilot{a, b} {
			for _, r := range h.systems.slots {
				if r.meter != nil {
					t.Fatal("phantom activity", label)
				}
			}
		}
	}
	bad := func() Command {
		v := c
		v.Mills = slices.Clone(c.Mills)
		for i := range v.Mills {
			v.Mills[i].Lots = slices.Clone(v.Mills[i].Lots)
		}
		return v
	}
	q := bad()
	q.Party = []string{a.ID, p.ID}
	reject(q, "fleet split")
	q = bad()
	q.Mills[4].RunID++
	reject(q, "new cycle")
	q = bad()
	q.Mills[4].Lots[0][1]++
	reject(q, "insufficient last item")
	q = bad()
	q.Mills[4].Lots[0][1] = math.MaxInt
	reject(q, "invalid amount")
	q = bad()
	q.Mills[0].Lots = append(q.Mills[0].Lots, [2]int{ore, 1})
	reject(q, "duplicate")
	q = bad()
	q.Mills[1].Lots[17][0] = math.MinInt
	reject(q, "bad ore")
	q = bad()
	q.Mills[3].Lots = [][2]int{{pressedGoods, 1}}
	reject(q, "reverse operation")
	q = bad()
	q.Mills[1].Lots = nil
	reject(q, "empty group")
	q = bad()
	q.Charge = upperAir
	reject(q, "mixed schema")
	q = bad()
	q.Mode = "vault"
	reject(q, "vault in space")
	q = bad()
	q.Mills[1].Lots[59][0], q.Mills[3].Lots[0][0] = upperAir, lunarPress-1
	reject(q, "wrong service")
	b.systems.slots[0].Cold = true
	reject(c, "lost core")
	b.systems.slots[0].Cold = false
	b.ship.X += 200
	reject(c, "moved")
	b.ship.X -= 200
	w.Command(p.ID, c)
	if p.Decks[p.Active] == before || !p.validDecks() {
		t.Fatal("manifest not applied", p.notices)
	}
	for i, id := range all {
		_, out := pressRecipe(id)
		if p.minedUnits(id) != 0 || p.minedUnits(out) != i%3+1 {
			t.Fatal("wrong quantity", id, out, p.minedUnits(out))
		}
	}
	committed := p.Revision
	w.Command(p.ID, c)
	if p.Revision != committed {
		t.Fatal("replay")
	}
	for _, h := range []*pilot{a, b} {
		for _, s := range boardPress(t, w, h).Slots {
			if expected, ok := totals[s.Unit]; ok {
				if s.Mill == nil || *s.Mill != expected {
					t.Fatal("cycle meter", s.Unit, s.Mill, expected)
				}
				delete(totals, s.Unit)
			}
		}
	}
	if len(totals) != 0 {
		t.Fatal("unreported", totals)
	}
	if len(boardPress(t, w, p).Crates) != 30 {
		t.Fatal("only unpackable cargo should remain")
	}
}

func TestCompressionMessageBudget(t *testing.T) {
	// Worst-case quantities, five different pilots, one transmission. The
	// socket's normal command limit must not require splitting an order.
	c := Command{Op: "compress", Origin: 6999, Item: 99999, Value: 155, Mode: "cargo"}
	for i, role := range []string{"pressIce", "pressGas", "pressLunar", "pressRare", "pressRock"} {
		order := millOrder{Target: "uc00000000000000" + string(rune('0'+i)), Slot: firstRig - 1, RunID: 1<<52 - 1}
		for id := 0; id < cloudEnd; id++ {
			if r, _ := pressRecipe(id); role == r {
				order.Lots = append(order.Lots, [2]int{id, maxDeposit})
			}
		}
		c.Mills = append(c.Mills, order)
	}
	payload, err := json.Marshal(c)
	if err != nil || len(payload) > 1980 {
		t.Fatal(len(payload), err)
	}
	t.Logf("wire budget %d of 2048 bytes", len(payload))
}

func TestCompressionCargo(t *testing.T) {
	w, p, _ := systemHull(t, 152)
	c := requestFleet(p, "compress")
	c.Mode = "cargo"
	c.Mills = openPress(t, w, p, -70, 7679, 7684)
	p.Cargo, p.ship.Units = 7, 2
	p.adjust(ice, 5)
	p.adjust(titanium, 1)
	c.Mills[0].Lots = [][2]int{{ore, 6}, {titanium, 1}}
	c.Mills[1].Lots = [][2]int{{ice, 5}}
	before := p.loaded()
	w.Command(p.ID, c)
	if p.loaded() != before || p.Cargo != 7 || p.Items[ice] != 5 || len(p.Load) != 0 {
		t.Fatal("reservation ignored", p.notices)
	}
	c.Mills[0].Lots[0][1] = 5
	w.Command(p.ID, c)
	if p.Cargo != 2 || p.available(ore) != 0 || p.Items[ice] != 0 || p.Load[pressedGoods] != 5 || p.Load[pressedGoods+titanium] != 1 || p.Load[pressedGoods+ice] != 5 || p.loaded() != before-10 {
		t.Fatal("cargo volume", p.loaded(), before, p.Load, p.notices)
	}
	if p.minedUnits(ore) != 0 {
		t.Fatal("hold changed")
	}
}

func TestCompressionRefinery(t *testing.T) {
	w, p, now := shipwright(t, 240)
	found(t, w, p, "FOAM")
	p.Credits = maxBalance / 2
	*now += anchorWeek
	plant := buildRefinery(t, w, p, now)
	*now += 3600
	w.Command(p.ID, Command{Op: "undock"})
	orderCitadel(w, p, plant)
	untilMoored(t, w, p, plant)
	if plant.ID != p.Citadel {
		t.Fatal("not moored")
	}
	x := w.hub.Yards[p.Citadel].clone()
	x.Vault = map[string]stockpile{p.ID: {rainbowStone: 13, pressedGoods + 4: 100, upperAir: 2, lunarFeed: 12}, "other": {rainbowStone: 77}}
	w.hub.publishYard(x)
	supplyShip(t, p, rainbowStone, 7)
	p.adjust(ore, 6)
	if v := boardPress(t, w, p); v.Refinery != x.ID || v.Gas != 89 || len(v.Crates) != 3 {
		t.Fatal(v.Crates, v.Refinery, v.Gas)
	} else {
		for _, row := range v.Crates {
			if row.Item == rainbowStone && (row.Vault != 13 || row.Cargo != 7 || row.Hold != 0) {
				t.Fatal("mixed locations", row)
			}
		}
	}
	c := requestFleet(p, "compress")
	c.Mode, c.Ref = "vault", x.ID
	c.Charge, c.Pulse = rainbowStone, 10
	bad := c
	bad.Target = "shipwright"
	bad.RunID = 1
	w.Command(p.ID, bad)
	bad = c
	bad.Ref++
	w.Command(p.ID, bad)
	bad = c
	bad.Charge = upperAir
	bad.Pulse = 1
	w.Command(p.ID, bad)
	bad.Charge = lunarFeed
	w.Command(p.ID, bad)
	bad.Charge = ore
	w.Command(p.ID, bad)
	old := w.hub.Yards[x.ID]
	if old.Vault[p.ID][rainbowStone] != 13 || old.Vault[p.ID][lunarFeed] != 12 || old.Vault[p.ID][upperAir] != 2 || p.Cargo != 6 {
		t.Fatal("site check")
	}
	w.Command(p.ID, c)
	next := w.hub.Yards[x.ID]
	if next == old || next.Vault[p.ID][rainbowStone] != 3 || old.Vault[p.ID][rainbowStone] != 13 || next.Vault[p.ID][rainbowCake] != 10 || next.Vault["other"][rainbowStone] != 77 || p.Load[rainbowStone] != 7 {
		t.Fatal("private quantities", p.notices)
	}
	q := c
	q.Charge, q.Pulse = pressedGoods+4, 100
	q.Price, q.Slot = 89, 89
	w.Command(p.ID, q)
	if w.hub.Yards[x.ID].Vault[p.ID][upperAir] != 91 || next.Vault[p.ID][pressedGoods+4] != 100 {
		t.Fatal("gas", p.notices)
	}
	dock := w.hub.Yards[x.ID].clone()
	for k := cloudPress; k < cloudEnd; k++ {
		dock.Vault[p.ID][k] = 100
	}
	w.hub.publishYard(dock)
	panel := boardPress(t, w, p)
	listed := map[int]int{}
	for _, stack := range panel.Crates {
		if compressedCloud(stack.Item) && stack.Role == "unpack" && stack.Result == rawGasFor(stack.Item) {
			listed[stack.Item] = stack.Vault
		}
	}
	if len(panel.Crates) != 27 || len(listed) != gasGrades {
		t.Fatal("missing compressed gas stacks", len(panel.Crates))
	}
	for k := cloudPress; k < cloudEnd; k++ {
		if listed[k] != 100 {
			t.Fatal("missing vault stack", k)
		}
		order := q
		order.Charge = k
		for _, pair := range [][3]int{{1, 89, 0}, {100, 90, 90}, {100, 89, 88}, {101, 89, 89}} {
			stale := order
			stale.Pulse, stale.Price, stale.Slot = pair[0], pair[1], pair[2]
			w.Command(p.ID, stale)
			if w.hub.Yards[x.ID].Vault[p.ID][k] != 100 {
				t.Fatal("accepted stale gas terms", k)
			}
		}
		w.Command(p.ID, order)
		now := w.hub.Yards[x.ID].Vault[p.ID]
		if now[k] != 0 || now[k-gasGrades] != 89 || dock.Vault[p.ID][k] != 100 {
			t.Fatal("decompression", k, now)
		}
	}
	c.Mode = "cargo"
	c.Mills = []millOrder{{Lots: [][2]int{{ore, 6}, {rainbowStone, 7}}}}
	c.Charge, c.Pulse = 0, 0
	w.Command(p.ID, c)
	if p.Cargo != 0 || p.Load[pressedGoods] != 6 || p.Load[rainbowCake] != 7 {
		t.Fatal("ship", p.Load, p.notices)
	}
	supplyShip(t, p, rainbowStone, 3)
	out := w.hub.Yards[x.ID].clone()
	out.Reinforced = *now + 30
	w.hub.publishYard(out)
	c.Charge, c.Pulse = rainbowStone, 3
	c.Mills = nil
	w.Command(p.ID, c)
	if p.Load[rainbowStone] != 3 {
		t.Fatal("service interruption")
	}
}
