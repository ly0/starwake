package sim

import (
	"encoding/json"
	"math"
	"reflect"
	"slices"
	"testing"
)

func workcellPair(t *testing.T, w *World, ids []string, stage string) (*pilot, *pilot, *stead) {
	t.Helper()
	a, b := dictorPair(t, w, ids, 1, 36, 0, true)
	if geo.Stars[a.sector].Security >= .5 {
		t.Fatal("need industrial pilot in low/null")
	}
	works, service := 5342, 5407
	racks := []int{5548, 5541, 5597}
	supply := []int{5585, 5539, 5548, 5538}
	if stage == "reactionCell" {
		works, service = 5344, 5400
		racks = []int{5426, 5450, 5447}
		supply = []int{5432, 5448, 5452}
	}
	x := openIndustrialDock(t, w, a, works)
	if x.Fuel == 0 {
		acquire(t, w, a, 7017, 6000)
		doDeck(t, w, a, 7017, workRequest{Action: "yardFuel", Ticket: x.ID, Count: 6000})
		x = w.hub.Yards[x.ID]
	}
	equipYard(t, w, a, x, service)
	for _, id := range racks {
		acquire(t, w, a, id, 1)
		doDeck(t, w, a, id, workRequest{Action: "yardFit", Ticket: x.ID})
	}
	x = w.hub.Yards[x.ID]
	for _, id := range supply {
		acquire(t, w, a, id, 1)
	}
	for _, id := range []int{6606, 8324, 7458, 7439, 5390, 6751, impureFirst} {
		r := workRequest{Page: "stead", Ticket: x.ID, Count: 1}
		m := testProduction(t, w, a, id, r)
		stageOrder(w, a, a.berth(), m.Inputs)
	}
	return a, b, x
}

func testProduction(t *testing.T, w *World, p *pilot, id int, r workRequest) assemblyPlan {
	t.Helper()
	_, reply := deckPreview(t, w, p, id, r)
	b, _ := json.Marshal(reply.Pages["stead"].(map[string]any)["plan"])
	var m assemblyPlan
	if err := json.Unmarshal(b, &m); err != nil || m.Performance == nil {
		t.Fatal(id, err, string(b))
	}
	return m
}

func TestWorkcellCoverage(t *testing.T) {
	jobs := []string{"equipment", "ammo", "flight", "small", "medium", "large", "advancedSmall", "advancedMedium", "advancedLarge", "capital", "advancedPart", "capitalPart", "advancedCapitalPart", "structure", "invent", "copy", "researchMaterial", "researchTime", "composite", "hybrid", "biochemical", "refine"}
	count := 0
	for i := range harbors.Articles {
		a := &harbors.Articles[i]
		if len(a.Applies) == 0 {
			if a.Branch == "labor" || a.Role == "react" && a.Group == "rig" {
				t.Fatal(a.Name)
			}
			continue
		}
		count++
		if a.Slot != 5 || a.ID != a.Art || a.n("cal") != 50+50*a.n("tech") || a.Tier != 4 && a.Tier != a.n("tech") {
			t.Fatal(a)
		}
		for _, job := range a.Applies {
			if !slices.Contains(jobs, job) {
				t.Fatal(job)
			}
		}
		for _, z := range []string{"law", "rim", "dark"} {
			for _, j := range jobs {
				effect := lineFactor(a, z, j)
				match := slices.Contains(a.Applies, j) && !(a.Branch == "yield" && z == "law")
				if (effect.processFactors != neutralProcess()) != match || (effect.Exception == "") == !match {
					t.Fatal(a.Name, z, j, effect)
				}
				if effect.Material < .90 || effect.Duration < .49 || effect.Cost < .74 {
					t.Fatal(effect)
				}
			}
		}
	}
	if count != 125 {
		t.Fatal(count)
	}
	for _, id := range []int{5341, 5342, 5343} {
		b := product(id)
		v := lineFactor(b, "rim", "large")
		if v.Material != .99 || v.Cost != []float64{.97, .96, .95}[id-5341] || v.Duration != []float64{.85, .8, .7}[id-5341] ||
			lineFactor(b, "rim", "copy").Material != 1 || lineFactor(b, "rim", "hybrid").Duration != 1 {
			t.Fatal(v)
		}
	}
}

func TestWorkcellReceipts(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p, _, x := workcellPair(t, w, []string{"worksmith", "apprentice"}, "workcell")
	r := workRequest{Page: "stead", Action: "yardBuild", Ticket: x.ID, Count: 1}
	m := testProduction(t, w, p, 6606, r)
	boost := x.regionBonus(product(5548))
	if m.Why != "" || m.Performance.Job != "flight" || len(m.Performance.Sources) != 4 ||
		math.Abs(m.Performance.Duration-.8*(1-.24*boost)) > 1e-8 ||
		math.Abs(m.Performance.Material-.99*(1-.024*boost)) > 1e-8 ||
		m.Performance.Cost != .96 || m.Seconds != int(math.Ceil(300*.8*(1-.24*boost)*.8-1e-8)) {
		t.Fatal(m, *m.Performance)
	}
	if len(x.productionRecord("flight", *now, false).Sources) != 0 {
		t.Fatal("private parts in visitor's sheet")
	}
	for id, job := range map[int]string{8324: "ammo", 5390: "structure", 6751: "flight", 7439: "capitalPart", 7458: "advancedCapitalPart", pattern(136): "large", pattern(140): "advancedLarge", pattern(172): "capital"} {
		n := testProduction(t, w, p, id, r)
		if n.Performance.Job != job {
			t.Fatal(id, job, *n.Performance)
		}
		if job != "large" && job != "flight" && job != "capitalPart" && n.Performance.Duration != .8 {
			t.Fatal("unsupported job bonus", id, n.Performance)
		}
		if job == "flight" && n.Service != "forge" {
			t.Fatal(n.Service)
		}
	}
	cmd, preview := deckPreview(t, w, p, 6606, r)
	if preview.Quote == nil || preview.Quote.Key == "" || !reflect.DeepEqual(preview.Quote.Production, m.Performance) || preview.Quote.Wait != m.Seconds {
		t.Fatal(preview.Quote, m.Performance)
	}
	start := *now
	doDeck(t, w, p, 6606, r)
	badDeck(t, w, p, cmd)
	next := w.hub.Yards[x.ID]
	if len(next.Jobs) != 1 || next.Jobs[0].Until != start+int64(m.Seconds) {
		t.Fatal(next.Jobs)
	}
	k := slices.IndexFunc(next.Parts, func(h hardpoint) bool { return h.Item == 5548 })
	doDeck(t, w, p, 5548, workRequest{Action: "yardRemove", Ticket: x.ID, Node: k})
	after := testProduction(t, w, p, 6606, r)
	if after.Performance.Duration != .8 || after.Seconds <= m.Seconds || w.hub.Yards[x.ID].Jobs[0] != next.Jobs[0] {
		t.Fatal("active order repriced", after)
	}
	w = deckReload(t, w)
	p = w.registry[p.ID]
	*now = start + int64(m.Seconds)
	before := w.hub.Markets.Investors[p.ID].kits(p.berth())[6606]
	doDeck(t, w, p, 6606, workRequest{Action: "yardDeliver", Ticket: x.ID, Node: int(next.Jobs[0].ID)})
	if w.hub.Markets.Investors[p.ID].kits(p.berth())[6606] != before+m.Units {
		t.Fatal("wrong delivery")
	}
}

func TestWorkcellModifiers(t *testing.T) {
	zones := map[string]float64{"law": .1, "rim": 1.9, "dark": .1}
	for z, f := range zones {
		for _, id := range []int{5520, 5521, 5596, 5597, 5598} {
			a := product(id)
			for _, j := range a.Applies {
				expected := 1 - .02*f
				if j == "capitalPart" || j == "advancedCapitalPart" {
					expected = 1 - .037*f
				}
				if diff := math.Abs(lineFactor(a, z, j).Material - expected); diff > 1e-9 {
					t.Fatal(id, j, diff)
				}
			}
		}
	}
	x := stead{Item: 5343, Realm: SectorCount, Parts: []hardpoint{{Item: 5557, On: true}, {Item: 5555, On: true}, {Item: 5558, On: true}}}
	for _, job := range []string{"small", "medium", "large", "capital", "advancedSmall", "advancedMedium", "advancedLarge", "structure"} {
		v := x.productionRecord(job, 100, true)
		if math.Abs(v.Duration-.3472) > 1e-8 || math.Abs(v.Material-.940104) > 1e-8 || v.Cost != .95 {
			t.Fatal(v)
		}
	}
	labs := x.productionRecord("researchTime", 100, true)
	if labs.Material != 1 || math.Abs(labs.Cost-.7106) > 1e-8 || math.Abs(labs.Duration-.3472) > 1e-8 {
		t.Fatal(labs)
	}
	x.Parts[0].Done = 101
	if x.productionRecord("capital", 100, true).Duration != .7 {
		t.Fatal("benefit before anchoring")
	}
	if batchInput(1, 400, .9) != 400 || batchInput(11, 10, .955) != 106 || batchInput(8, 1, .87500001) != 7 {
		t.Fatal("lot rounding")
	}
}

func TestWorkcellReactors(t *testing.T) {
	w := New()
	justiceClock(w)
	p, _, x := workcellPair(t, w, []string{"miner", "minerTwo"}, "reactionCell")
	r := workRequest{Action: "yardBuild", Page: "stead", Ticket: x.ID, Count: 1}
	m := testProduction(t, w, p, impureFirst, r)
	factor := x.regionBonus(product(5426))
	if m.Performance.Job != "composite" || m.Why != "" ||
		math.Abs(m.Performance.Material-(1-.024*factor)) > 1e-8 ||
		math.Abs(m.Performance.Duration-(1-.2*factor)) > 1e-8 || m.Inputs[chartFirst] != 1 {
		t.Fatal(m, m.Performance)
	}
	if x.productionRecord("biochemical", 1<<36, true).processFactors != neutralProcess() {
		t.Fatal("cross-reactor leak")
	}
	doDeck(t, w, p, impureFirst, r)
	if len(w.hub.Yards[x.ID].Jobs) != 1 {
		t.Fatal("missing reaction")
	}
	y := stead{Item: 5345, Realm: SectorCount, Parts: []hardpoint{{Item: 5449, On: true}}}
	if v := y.productionRecord("biochemical", 10, true); math.Abs(v.Duration-.552) > 1e-8 || math.Abs(v.Material-.9736) > 1e-8 || v.Cost != 1 {
		t.Fatal(v)
	}
}
