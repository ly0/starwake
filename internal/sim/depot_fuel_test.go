package sim

import (
	"maps"
	"slices"
	"strings"
	"testing"
)

func deckWorksPair(t *testing.T, w *World, ids []string) (*pilot, *pilot, *stead) {
	t.Helper()
	p, b, x := workcellPair(t, w, ids, "workcell")
	x = x.clone()
	x.Fuel = 203
	x.FuelMix = fuelLedger{24, 36, 48, 64}
	w.hub.publishYard(x)
	stageOrder(w, p, p.berth(), stockpile{8414: 40, 8415: 125, 8416: 31, 8417: 92})
	ask := workRequest{Ticket: x.ID, Page: "stead", Count: 1}
	for _, id := range []int{8414, 8388, 5332} {
		m := testProduction(t, w, p, id, ask)
		if m.Why != "" {
			t.Fatal(id, m.Why)
		}
		stageOrder(w, p, p.berth(), m.Inputs)
	}
	return p, b, w.hub.Yards[x.ID]
}

func TestDepotFuelLedger(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p, b, x := deckWorksPair(t, w, []string{"smith", "hand"})
	r := workRequest{Ticket: x.ID, Page: "stead", Action: "yardFuel", Count: 30}
	want := x.blockStacks()
	credits := p.Credits
	for _, id := range []int{7687, 7112, firstSection, lastGrade + 1} {
		denyDeck(t, w, p, id, r)
	}
	denyDeck(t, w, b, lastGrade, r)
	r.Count = maxDeposit + 1
	denyDeck(t, w, p, lastGrade, r)
	r.Count = 30
	if !maps.Equal(want, w.hub.Yards[x.ID].blockStacks()) || p.Credits != credits {
		t.Fatal("rejected deposit mutated inventory")
	}
	for k := firstGrade; k <= lastGrade; k++ {
		qty := w.hub.Markets.account(p.ID).kits(p.berth())[k]
		doDeck(t, w, p, k, r)
		want.add(k, r.Count)
		x = w.hub.Yards[x.ID]
		if !maps.Equal(x.blockStacks(), want) || w.hub.Markets.account(p.ID).kits(p.berth())[k] != qty-r.Count {
			t.Fatal(k, x.blockStacks(), want)
		}
	}
	stale, _ := deckPreview(t, w, p, lastGrade, r)
	r.Action = "yardDrain"
	r.Count = 55
	denyDeck(t, w, p, firstGrade, r)
	r.Count = 13
	doDeck(t, w, p, firstGrade, r)
	want.add(firstGrade, -13)
	staleGrade := w.hub.Yards[x.ID].gradeLeft(lastGrade)
	_ = w.Command(p.ID, stale)
	if t1 := w.hub.Yards[x.ID]; t1.gradeLeft(lastGrade) != staleGrade || !maps.Equal(t1.blockStacks(), want) {
		t.Fatal("stale deposit", t1.blockStacks(), want)
	}
	w = deckReload(t, w)
	x = w.hub.Yards[x.ID]
	if x.Fuel != 310 || !maps.Equal(x.blockStacks(), want) || !x.validGrades() {
		t.Fatal("save", x.Fuel, x.blockStacks(), want)
	}
	// Split three missed ticks across the end of the common stack and a
	// marked stack. A read-only view must not mutate the original.
	rate := x.rate()
	if rate < 1 || x.PaidTo < 1 {
		t.Fatal("unpowered")
	}
	*now = x.PaidTo + 2*3600
	check := x.advance(*now)
	for n := 0; n < 3*rate; n++ {
		for _, id := range []int{standardBlock, 8414, 8415, 8416, 8417} {
			if want[id] > 0 {
				want.add(id, -1)
				break
			}
		}
	}
	if x.Fuel != 310 || !maps.Equal(check.blockStacks(), want) || check.Fuel != 310-3*rate {
		t.Fatal("missed hours", rate, check.blockStacks(), want)
	}
	check.Fuel = 0
	if check.validGrades() {
		t.Fatal("orphan grade accepted")
	}
	check.FuelMix = fuelLedger{-2}
	if check.validGrades() {
		t.Fatal("negative grade accepted")
	}
	legacy := &stead{Item: 5332, Fuel: 32}
	if !legacy.validGrades() || legacy.gradeLeft(standardBlock) != 32 {
		t.Fatal("legacy balance")
	}
}

func TestDepotFuelControlTowers(t *testing.T) {
	tally := 0
	for i := range harbors.Articles {
		v := &harbors.Articles[i]
		if v.Role != "tower" {
			continue
		}
		tally++
		x := &stead{Item: v.ID, Fuel: 10}
		if !x.acceptsGrade(standardBlock) {
			t.Fatal("existing reserve", v.ID)
		}
		for k := firstGrade; k <= lastGrade; k++ {
			x.FuelMix = fuelLedger{}
			x.FuelMix[k-firstGrade] = 2
			if x.acceptsGrade(k) != (k == v.n("block")) || x.validGrades() != x.acceptsGrade(k) {
				t.Fatal(v.ID, k)
			}
		}
	}
	if tally != 42 {
		t.Fatal(tally)
	}
}

func TestDeckWorksNumbers(t *testing.T) {
	w, p, _ := shipwright(t, 1)
	x := openIndustrialDock(t, w, p, 5342)
	equipYard(t, w, p, x, 5407)
	x = w.hub.Yards[x.ID]
	desk := &workTx{p: p, h: &w.hub, z: p.grid, now: w.now(), local: p.berth()}
	found := map[string]int{}
	for i := range harbors.Articles {
		v := harbors.Articles[i]
		if v.Fabrication == nil || v.Fabrication.Service == "" {
			continue
		}
		found[v.Fabrication.Service]++
		if spec := v.Dossier; spec != nil {
			stageDossier(w, p, v.ID, spec.Runs, p.berth())
		}
		for _, runs := range []int{1, v.Batch[3]} {
			b := desk.productionSheet(x, &v, runs)
			if b == nil || b.Service != v.Fabrication.Service || b.Ceiling != v.Batch[3] || b.Units != runs*v.Batch[1] || !b.Inputs.valid(maxMaterialLine) || b.Service == "forge" && (b.Why != "") != (v.Dossier != nil && runs > v.Dossier.Runs) {
				t.Fatal(v.ID, runs, b)
			}
			for id, n := range v.Fabrication.Inputs {
				if b.Unadjusted[id] != runs*n || b.Inputs[id] != batchInput(n, runs, b.Performance.Material) {
					t.Fatal(v.ID, id, n, b)
				}
			}
			other := v
			other.Price = 99
			check := desk.productionSheet(x, &other, runs)
			if b.Seconds != check.Seconds || !maps.Equal(b.Inputs, check.Inputs) {
				t.Fatal("market affected assembly", v.ID)
			}
		}
	}
	if found["drydock"] != 3 || found["forge"] != 162 || found["alloy"] != 66 || found["serum"] != 44 || found["polymer"] != 9 {
		t.Fatal(found)
	}
	for id := firstGrade; id <= lastGrade; id++ {
		a := product(id)
		if a.Batch[3] != 200 || a.Batch[0] != 900 || a.Batch[1] != 40 || a.Fabrication.Inputs[7112+id-firstGrade] != 450 || a.Fabrication.Inputs[7688] != 350 || len(a.Fabrication.Inputs) != 9 {
			t.Fatal("block ingredients", a)
		}
	}
	if !slices.Equal(product(5348).Fabrication.Skills, preflight{{portBuilding, 1}}) || product(5348).Fabrication.Inputs[lunarBrace] != 1 {
		t.Fatal("drill support")
	}
	if product(5340).Fabrication.Inputs[oldHarborLog] != 1 || product(5340).Fabrication.Inputs[harborPass] != 1 {
		t.Fatal("old harbor")
	}
	p.Institute.Points[portBuilding] = 0
	if b := desk.productionSheet(x, product(5332), 1); !strings.Contains(b.Why, "空港建造") {
		t.Fatal("missing construction license", b)
	}
}

func TestDeckWorksCombinedStock(t *testing.T) {
	w, p, now := shipwright(t, 1)
	x := openIndustrialDock(t, w, p, 5342)
	equipYard(t, w, p, x, 5407)
	x = w.hub.Yards[x.ID]
	const section = 8396
	r := workRequest{Page: "stead", Ticket: x.ID, Count: 7, Action: "yardBuild", Dispatch: "private"}
	m := testProduction(t, w, p, section, r)
	if m.Unadjusted[7138] != 10500000 || m.Inputs[7138] <= maxDeposit || m.Why != "" {
		t.Fatal("oversize line", m)
	}
	need := m.Inputs.copy()
	const first = 600000
	stageOrder(w, p, p.berth(), stockpile{7138: first})
	doDeck(t, w, p, 7138, workRequest{Action: "yardKeep", Ticket: x.ID, Count: first})
	need.add(7138, -first)
	stageOrder(w, p, p.berth(), need)
	before := p.Credits
	denyDeck(t, w, p, section, r)
	if p.Credits != before || w.hub.Yards[x.ID].Vault[p.ID][7138] != first {
		t.Fatal("failed order altered stock")
	}
	r.Feed = "blend"
	_, check := deckPreview(t, w, p, section, r)
	if check.Quote.Key == "" || check.Quote.Vault[7138] != -first || check.Quote.Changes[7138] != -need[7138] {
		t.Fatal(check.Quote)
	}
	doDeck(t, w, p, section, r)
	x = w.hub.Yards[x.ID]
	if x.Vault[p.ID][7138] != 0 || w.hub.Markets.account(p.ID).kits(p.berth())[7138] != 0 || len(x.Jobs) != 1 {
		t.Fatal("incomplete draw")
	}
	j := x.Jobs[0]
	w = deckReload(t, w)
	*now = j.Until
	p = w.registry[p.ID]
	doDeck(t, w, p, section, workRequest{Action: "yardDeliver", Ticket: x.ID, Node: int(j.ID)})
	if w.hub.Yards[x.ID].Vault[p.ID][section] != 7 {
		t.Fatal("missing decks")
	}
}
