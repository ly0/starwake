package sim

import (
	"maps"
	"strings"
	"testing"
)

func machineShop(t *testing.T, w *World, ids []string) (*pilot, *pilot, *stead) {
	t.Helper()
	p, b, x := reclaimerPair(t, w, ids)
	for id, runs := range map[int]int{5399: 2, 8431: 20000, 8429: 1, 5410: 1} {
		r := workRequest{Ticket: x.ID, Page: "stead", Count: runs}
		sheet := testProduction(t, w, p, id, r)
		if sheet.Why != "" || sheet.Batches != runs {
			t.Fatal(id, runs, sheet.Why, sheet.Batches)
		}
		stageOrder(w, p, p.berth(), sheet.Inputs)
	}
	return p, b, x
}

func TestMachineShopGrades(t *testing.T) {
	designs := 0
	for k := 5350; k < 5416; k++ {
		v := product(k)
		code, f := factoryDomain(v)
		if fixedRelay(k) {
			if code != "" || v.Fabrication != nil {
				t.Fatal("integrated relay", k)
			}
			continue
		}
		designs++
		if code != "forge" || f != 15 || v.Fabrication == nil || v.Fabrication.Service != "forge" {
			t.Fatal("no assembly", k)
		}
		if strings.HasSuffix(v.Name, " II") && v.Tier != 2 || strings.HasSuffix(v.Name, " I") && v.Tier != 1 {
			t.Fatal("market grade", k, v.Name, v.Tier)
		}
		for id, n := range v.Fabrication.Inputs {
			other := product(id)
			if other.Group == "module" && (n != 1 || other.Role != v.Role || other.Tier >= v.Tier) {
				t.Fatal("invalid conversion", other.Name, v.Name)
			}
		}
	}
	if designs != 63 || !strings.Contains(product(5400).Name, "复合反应") || !strings.Contains(product(5412).Name, "混合反应") {
		t.Fatal("module catalogue", designs)
	}
	for i := firstMachinePart; i <= lastMachinePart; i++ {
		v := product(i)
		if !v.Field || v.Art != i || v.Fabrication == nil || len(v.Fabrication.Skills) != 2 {
			t.Fatal("missing machine part", i)
		}
		for id := range v.Fabrication.Inputs {
			if product(id).Branch != "keelMaterials" {
				t.Fatal("material", id, i)
			}
		}
	}
	if product(studyContract).Field || product(5410).Fabrication.Inputs[studyContract] != 10 {
		t.Fatal("lab contracts")
	}
}

func TestMineralStorageAndArc(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p, _, x := machineShop(t, w, []string{"technician", "second"})
	pri := p.berth()
	who := p.ID
	req := workRequest{Ticket: x.ID, Page: "stead", Action: "yardBuild", Count: 2, Feed: "local"}
	plan := testProduction(t, w, p, 5399, req)
	if plan.Unadjusted[7138] != 160000000 || plan.Unadjusted[7139] != 32000000 ||
		plan.Inputs[7138] != batchInput(80000000, 2, plan.Performance.Material) {
		t.Fatal("insufficient raw capacity", plan)
	}
	w = deckReload(t, w)
	p = w.registry[who]
	box := w.hub.Markets.account(who).at(pri)
	initial := box.Kits.copy()
	if box.Kits[7138] < 150000000 {
		t.Fatal("stock lost on save")
	}
	old := p.Credits
	bad := req
	bad.Count = 3
	denyDeck(t, w, p, 5399, bad)
	p.Institute.Points[293] = 0
	denyDeck(t, w, p, 5399, req)
	p.Institute.Points[293] = courseThreshold(293, 5)
	for _, i := range []int{5401, 5402, 5411} {
		denyDeck(t, w, p, i, req)
	}
	if old != p.Credits || !maps.Equal(initial, box.Kits) {
		t.Fatal("inventory consumed without order")
	}
	stale, bill := deckPreview(t, w, p, 5399, req)
	if stale.Target == "" || bill.Quote.Changes[7138] != -plan.Inputs[7138] {
		t.Fatal("no two-run quote", bill.Quote)
	}
	doDeck(t, w, p, 5399, req)
	saved := w.hub.Markets.account(who).kits(pri).copy()
	for k, n := range plan.Inputs {
		if saved[k] != initial[k]-n {
			t.Fatal("deduction", k, saved[k])
		}
	}
	funds := p.Credits
	w.Command(who, stale)
	if len(w.hub.Yards[x.ID].Jobs) != 1 || p.Credits != funds || !maps.Equal(saved, w.hub.Markets.account(who).kits(pri)) {
		t.Fatal("duplicate debit")
	}
	w = deckReload(t, w)
	j := w.hub.Yards[x.ID].Jobs[0]
	if j.Until-j.Since != int64(plan.Seconds) || j.Units != 2 {
		t.Fatal(j)
	}
	p = w.registry[who]
	claim := workRequest{Action: "yardDeliver", Ticket: x.ID, Node: int(j.ID), Page: "stead"}
	*now = j.Until - 1
	denyDeck(t, w, p, 5399, claim)
	*now = j.Until
	delivered := doDeck(t, w, p, 5399, claim)
	if delivered.Stock[5399] != initial[5399]+2 {
		t.Fatal("missing projectors")
	}
	denyDeck(t, w, p, 5399, claim)
}

func TestMineralRoomBoundaries(t *testing.T) {
	for k := 7137; k <= 7146; k++ {
		n := maxDeposit
		if k >= 7138 && k <= 7145 {
			n = 200000000
		}
		edge := n + maxOrderSize*maxListings
		stock := stockpile{k: edge}
		if warehouseCeiling(k) != n || !stock.stationInventory() {
			t.Fatal("warehouse", k)
		}
		stock[k]++
		if stock.stationInventory() {
			t.Fatal("overflow", k)
		}
	}
	if (stockpile{7138: 0}).stationInventory() || (stockpile{0: 1}).stationInventory() || (stockpile{7145: -2}).stationInventory() {
		t.Fatal("bad inventory")
	}
	w := New()
	justiceClock(w)
	p, _, x := machineShop(t, w, []string{"storer", "weigher"})
	bay := w.hub.Markets.account(p.ID).at(p.berth())
	p.Load.add(7138, 1)
	bay.Kits[7138] = bulkMineralCeiling
	req := workRequest{Action: "store", Page: "market", Count: 1}
	denyDeck(t, w, p, 7138, req)
	// denyDeck checkpoints the market. Write the current epoch, preserving
	// the previous checkpoint when the station locker is copied on write.
	fresh := w.hub.Markets.account(p.ID).at(p.berth())
	if fresh.Kits[7138] != bulkMineralCeiling || p.Load[7138] != 1 {
		t.Fatal("overflow changed inventory")
	}
	fresh.Kits[7138]--
	doDeck(t, w, p, 7138, req)
	if w.hub.Markets.account(p.ID).kits(p.berth())[7138] != bulkMineralCeiling || p.Load[7138] != 0 {
		t.Fatal("final unit not transferred")
	}
	bin := w.hub.Yards[x.ID].clone()
	if bin.reserve(p.ID, 7138, maxDeposit+1) {
		t.Fatal("private vault inherited station capacity")
	}
	for _, item := range []int{5342, 7137, 7146, 8414} {
		if warehouseCeiling(item) != maxDeposit {
			t.Fatal("nonmineral", item)
		}
	}
}

func TestMachineShopSalvage(t *testing.T) {
	w := New()
	justiceClock(w)
	p, _, _ := machineShop(t, w, []string{"sorter", "master"})
	req := workRequest{Page: "market", Action: "salvageCut", Mode: "berth", Count: 2}
	for target := firstContact; target <= lastContact; target++ {
		_, q := deckPreview(t, w, p, target, req)
		if q.Cutting == nil || q.Cutting.Fee != 36 || q.Quote.Key == "" || q.Quote.Charge != 72 || len(q.Quote.Changes) != 3 || q.Quote.Changes[target] != 16 {
			t.Fatal("recovery", target, q.Cutting, q.Quote)
		}
		for k, n := range q.Quote.Changes {
			if product(k).n("sort") != product(target).n("sort") || target != k && n != 4 {
				t.Fatal("invalid by-product", k, n)
			}
		}
		doDeck(t, w, p, target, req)
	}
	bay := w.hub.Markets.account(p.ID).at(p.berth())
	if bay.Items[salvage] != 6 {
		t.Fatal("extra scrap", bay.Items[salvage])
	}
	bay.Kits[8456] = maxDeposit
	before := p.Credits
	denyDeck(t, w, p, 8455, req)
	if p.Credits != before || bay.Items[salvage] != 6 || bay.Kits[8455] != 24 {
		t.Fatal("non-atomic cut")
	}
}

func TestMachineShopRunLimits(t *testing.T) {
	w := New()
	justiceClock(w)
	p, _, x := machineShop(t, w, []string{"seam", "gauge"})
	r := workRequest{Page: "stead", Action: "yardBuild", Ticket: x.ID, Count: 20001}
	denyDeck(t, w, p, 8431, r)
	r.Count = 20000
	before := p.Institute.Points[145]
	p.Institute.Points[145] = courseThreshold(145, 2)
	denyDeck(t, w, p, 8431, r)
	p.Institute.Points[145] = before
	doDeck(t, w, p, 8431, r)
	jobs := w.hub.Yards[x.ID].Jobs
	if len(jobs) != 1 || jobs[0].Units != 20000 {
		t.Fatal("batch truncated", jobs)
	}
	r.Count = 1
	_, q := deckPreview(t, w, p, 5390, r)
	if w.hub.Markets.account(p.ID).kits(p.berth())[5392] != 1 || q.Quote.Changes[5392] != -1 || q.Quote.Changes[8429] >= -500 {
		t.Fatal("upgrade stock", q.Quote)
	}
	doDeck(t, w, p, 5390, r)
	if w.hub.Markets.account(p.ID).kits(p.berth())[5392] != 0 {
		t.Fatal("precursor not consumed")
	}
}
