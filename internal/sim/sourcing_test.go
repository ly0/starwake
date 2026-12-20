package sim

import (
	"slices"
	"testing"
)

// Track drop paths, rather than seeding players with items bought from other
// players. In particular a high-tier line must be reachable from a lower one.
func TestSupplyOrigins(t *testing.T) {
	w := New()
	now := justiceClock(w)
	h := &w.hub
	have := map[int]string{}
	add := func(from string, items stockpile) {
		for id, n := range items {
			if n < 1 || product(id) == nil || !marketItem(id) {
				t.Fatal(from, id, n)
			}
			if have[id] == "" {
				have[id] = from
			}
		}
	}
	for _, a := range harbors.Articles {
		if !a.Field {
			add("vendor", stockpile{a.ID: 1})
		}
	}
	for n := range 4 {
		add("fieldOptic", stockpile{mandateSalvage("rare", uint32(n)<<12): 1})
	}
	var soils, flux int
	for id := 0; id < SectorCount; id++ {
		for no := 1; no <= numWorlds(id); no++ {
			for _, k := range landMaterials(id, no) {
				add("extractor", stockpile{k: 1})
			}
			soils++
			yield := planetFlux(id, no)
			if yield.Material == 0 || yield.Output <= 0 {
				continue
			}
			if territorySecurity(id) != 0 {
				t.Fatal(id, no, yield)
			}
			x := &stead{Item: pickArticle("orbit", "anchor"), Realm: id, Planet: no, Finish: *now, Ready: *now}
			x = h.updateResources(x, *now+3600*8)
			if x.Secured <= 0 {
				t.Fatal("no collection", id, no)
			}
			tx := workTx{p: &pilot{sector: id}, local: 0, item: product(yield.Material), q: &workQuote{}, now: *now + 3600*8, req: workRequest{Action: "yardGather", Count: 1}}
			if err := tx.orbitalPlan(x); err != "" {
				t.Fatal(id, no, err)
			}
			add("skyhook", tx.q.Changes)
			flux++
		}
	}
	if flux == 0 {
		t.Fatal("no flux producers")
	}
	for _, r := range harbors.Recipes {
		for _, q := range r.Need {
			if have[q[0]] == "" || q[1] < 1 {
				t.Fatal("missing input", q, r)
			}
		}
		add("factory", stockpile{r.Item: r.Units})
	}
	// Use live ore fields, then the real compaction and joint assays.
	// A rare strike provides the third quality for each geological family.
	p := &pilot{sector: 240}
	p.Docked = true
	tx := workTx{p: p, h: h, z: &w.sectors[240], local: 0, now: *now, q: &workQuote{}}
	x := &stead{ID: h.next(), Item: 5344, Realm: 240, Planet: 1, Kernel: 1, Policy: "public", Parts: []hardpoint{{Item: pickArticle("service", "refine"), On: true, Done: *now}}}
	h.publishYard(x)
	families := 0
	compressLunar := moonPressForAssay(t)
	for realm := 0; realm < SectorCount && families < 60; realm++ {
		if territorySecurity(realm) >= .5 || schoolSpace(realm) {
			continue
		}
		for no := 1; no <= numWorlds(realm) && families < 60; no++ {
			for moon := 1; moon <= moonCensus(realm, no) && families < 60; moon++ {
				f := &stead{ID: int64(1 + realm*5000 + no*250 + moon), Item: 5344, Realm: realm, Planet: no, Way: arcWay(realm, no, moon, false), Kernel: 1, Parts: []hardpoint{{Item: 5404, On: true, Done: *now}}}
				op := workTx{now: *now, q: &workQuote{}, req: workRequest{Action: "yardMine", Days: 6}}
				if why := op.facilityOperation(f); why != "" {
					t.Fatal(why)
				}
				op.req.Action = "yardCut"
				op.now = f.Cultivation
				if why := op.facilityOperation(f); why != "" {
					t.Fatal(why)
				}
				for _, d := range f.Lunar.Belt.Beds {
					if have[d.Ore] != "" {
						continue
					}
					add("moon", stockpile{d.Ore: d.Left})
					families++
					tx.item = product(d.Ore)
					n := min(d.Total, 100)
					add("compressed", stockpile{compressLunar(d.Ore, n): n})
					add("salts", tx.millTerms(x).draw(1))
				}
			}
		}
	}
	if families != 60 {
		t.Fatal("missing variants", families)
	}
	for id := 7176; id < lunarFeed; id++ {
		if have[id] == "" {
			t.Fatal("unavailable salt", id)
		}
		tx.item = product(id)
		tx.q = &workQuote{}
		tx.req = workRequest{Action: "sinter", Count: 1}
		if why := tx.fractionate(); why != "" {
			t.Fatal(why)
		}
		delete(tx.q.Changes, id)
		add("sinter", tx.q.Changes)
	}
	x = x.clone()
	realms := []int{0}
	for i := SectorCount; i < SectorCount+reachCount; i++ {
		if !slices.Contains(ambientFields(i, *now), nebula) {
			continue
		}
		realms = append(realms, i)
		break
	}
	for _, realm := range realms {
		for _, s := range h.sitesIn(realm, "", *now) {
			switch farKind(s.Way) {
			case nebula:
				if s.Ore > 0 {
					add("cloud", stockpile{s.cloudProduct(): 1})
				}
			case derelict, dataVault, artifact:
				if s.Caches&1 != 0 {
					add("cipher", s.contents(0))
				}
			case skirmish:
				if s.guards(s.Way) {
					add("patrol", s.patrolCache(1))
				}
			}
		}
	}
	// Supply every field projector via an actual final room or a marked cache.
	for j := 0; j < 5000; j++ {
		for _, kind := range []int{skirmish, recess, compound, expeditionTrail, artifact, derelict} {
			site := h.createSite(SectorCount+1524, kind, 6, *now)
			switch kind {
			case artifact, derelict:
				for i := 0; i < 5; i++ {
					if site.Caches&(1<<i) != 0 {
						add("history", site.contents(i))
					}
				}
			default:
				if kind == expeditionTrail {
					site.Log = &itinerary{Stage: 4, Parts: 4}
				}
				add("projector", site.patrolCache(site.Rooms))
			}
		}
		if j%100 == 0 {
			complete := true
			for _, id := range slices.Concat(byBranch["radialPulse"], byBranch["limiter"]) {
				if have[id] == "" {
					complete = false
					break
				}
			}
			if complete {
				break
			}
		}
	}
	for weather := range 5 {
		for grade := 0; grade <= 6; grade++ {
			src := byBranch["filament"][weather*7+grade]
			if have[src] == "" {
				t.Fatal("missing entry line", src)
			}
			tries := 13
			if grade == 6 {
				tries = 720
			}
			for range tries {
				s := h.createSite(0, abyss, grade, *now)
				s.Weather, s.Capacity = weather, 3
				for at := range s.Rooms {
					add("primary", s.primaryHold(at))
					add("recovery", s.reclaimYield())
				}
			}
		}
	}
	// Sweep actual spawning systems in a fixed sky, including the remote
	// high-class reservoirs. All gas grades must be reachable from a probe.
	for realm := 0; realm < SectorCount+reachCount; realm++ {
		if !slices.Contains(ambientFields(realm, *now), nebula) {
			continue
		}
		for j := 0; j < 5; j++ {
			tier := fieldTier(realm, nebula, int(riftMix(realm, j)))
			cloud := h.createSite(realm, nebula, tier, *now)
			for node := 0; node < 2; node++ {
				if cloud.gasLeft(node) > 0 {
					add("cloud", stockpile{cloud.gasKind(node): 1})
				}
			}
		}
	}
	for k := cloudFirst; k < cloudPress; k++ {
		kind, packed := pressRecipe(k)
		if have[k] != "cloud" || kind != "pressGas" || rawGasFor(packed) != k {
			t.Fatal("missing gas route", k)
		}
		add("packedCloud", stockpile{packed: 1})
	}
	// Real fissure discovery and all eight directed outputs are exercised
	// in TestPrismDiscovery, TestFractionation and TestFractionationResponse.
	if have[7074] == "" {
		t.Fatal("no gas source")
	}
	add("fractionation", stockpile{upperAir: 25})
	var deposit surveySite
	for i := range SectorCount {
		if slices.Contains(ambientFields(i, *now), prismField) {
			deposit = h.createSite(i, prismField, 4, *now)
			break
		}
	}
	if deposit.ID == 0 || deposit.Frontier.Veins[0] <= 0 {
		t.Fatal("no crystals")
	}
	add("phase", stockpile{rainbowStone: 1})
	add("compression", stockpile{rainbowCake: 1})
	tx.p.Institute = newFaculty(*now)
	tx.p.Institute.Injected[116] = true
	tx.p.Institute.Points[116] = courseThreshold(116, 2)
	x.Realm = 240
	x.Parts = []hardpoint{{Item: pickArticle("service", "alloy"), On: true, Done: *now}}
	tx.z = &w.sectors[240]
	tx.p.sector = 240
	for k := impureFirst; k < chartFirst; k++ {
		v := product(k)
		plan := tx.productionSheet(x, v, 1)
		if plan == nil || plan.Why != "" || plan.Units != 100 || plan.Inputs[k+8] != 1 {
			t.Fatalf("reaction %v", plan)
		}
		for id := range plan.Inputs {
			if have[id] == "" {
				t.Fatal("source missing for", id)
			}
		}
		add("reaction", stockpile{k: plan.Units})
		tx.item = v
		add("refining", tx.millTerms(x).draw(1))
	}
	den := (&stead{Item: 5034, Finish: *now, Den: outpost{Host: 1, Tick: *now + growthPeriod}}).evolve(*now + hourDen)
	add("outpost", den.Locker)
	for j := 0; j < 1000 && have[annals] == ""; j++ {
		relic := h.createSite(consulateRealm, artifact, 4, *now)
		for i := range 3 {
			add("antiquity", relic.contents(i))
		}
	}
	for i, tender := range exchanges {
		if have[tender.Item] == "" {
			t.Fatal("no currency", i)
		}
		z := w.sectors[consulateRealm].deepArrival(kioskWay(i))
		worker := &pilot{sector: consulateRealm, grid: z}
		for k := sealFirst; k < copyFirst+4; k++ {
			a := product(k)
			if a.n(tender.Rate) == 0 {
				continue
			}
			worker.Load = stockpile{tender.Item: a.n(tender.Rate)}
			barter := workTx{z: z, p: worker, item: a, q: &workQuote{}, req: workRequest{Slot: i, Count: 1}}
			if why := barter.barter(); why != "" || barter.q.Cargo[k] != 1 {
				t.Fatal("barter", k, why)
			}
			add("barter", stockpile{k: barter.q.Cargo[k]})
		}
	}
	x.Parts = []hardpoint{{Item: pickArticle("service", "forge"), On: true, Done: *now}}
	for k := lensFirst; k < copyFirst; k++ {
		plan := tx.productionSheet(x, product(k), 1)
		if plan == nil || plan.Why != "" || plan.Inputs[k-6] != 1 {
			t.Fatal("die", k, plan)
		}
		for id := range plan.Inputs {
			if have[id] == "" {
				t.Fatal("die input", k, id)
			}
		}
		add("die", stockpile{k: plan.Units})
	}
	for j := 0; j < 640; j++ {
		s := h.createSite(SectorCount+1524, skirmish, 4, *now)
		for k := 1; k <= 4; k++ {
			items, _ := s.recoveryDrop(k, k)
			add("remains", items)
		}
	}
	for _, input := range []int{ore, titanium, ice, iridium, upperAir} {
		kind, k := pressRecipe(input)
		if input == upperAir && have[input] == "" {
			t.Fatal("no harvested gas")
		}
		if kind == "" || product(k) == nil || !product(k).Field {
			t.Fatal("missing in-space compression source", k)
		}
		add("compacted", stockpile{k: 1})
	}
	// Claim a real historic port for each of the five limited models, let
	// its construction and retirement complete, then recover a tradable kit.
	for _, realm := range historicPorts {
		k := portRegister[realm]
		if have[k] != "" {
			continue
		}
		world := New()
		clock := justiceClock(world)
		officer, _ := archivedPort(t, world, "test-officer", realm)
		*clock += anchorWeek
		r := workRequest{Action: "yardRebuild", Page: "stead", Planet: 1, Mode: "corp", Slot: 12}
		site := authorizeYard(t, world, officer, k, r)
		*clock = site.Finish
		doDeck(t, world, officer, 0, workRequest{Action: "yardRemoveAll", Ticket: site.ID})
		*clock += anchorWeek
		v := doDeck(t, world, officer, 0, workRequest{Action: "yardScoop", Ticket: site.ID})
		if v.Stock[k] != 1 || world.hub.Conversions[realm].Yard != site.ID {
			t.Fatal("missing limited kit", realm, k)
		}
		denyDeck(t, world, officer, k, r)
		add("archive", stockpile{k: v.Stock[k]})
	}
	// The recovery desk consumes ordinary salvage. Reuse its server quote
	// and require every subsequent operation to use previously sourced parts.
	yard := New()
	justiceClock(yard)
	operator, _, line := reclaimerPair(t, yard, []string{"reclaimer", "observer"})
	for id := wornPartStart; id < restoredPartStart; id++ {
		_, check := deckPreview(t, yard, operator, id, workRequest{Action: "salvageCut", Page: "market", Mode: "berth", Count: 1})
		if check.Quote.Key == "" || check.Quote.Changes[id] < 1 {
			t.Fatal("unrecoverable salvage", id, check.Quote)
		}
		add("scrapyard", check.Quote.Changes)
	}
	desk := workTx{z: operator.grid, p: operator, h: &yard.hub, now: yard.now(), local: operator.berth()}
	for id := restoredPartStart; id <= decoderStrip; id++ {
		run := desk.productionSheet(line, product(id), 1)
		if run == nil || run.Why != "" || run.Service != "forge" || len(run.Inputs) == 0 {
			t.Fatal("unavailable repair", id, run)
		}
		for input := range run.Inputs {
			if have[input] == "" {
				t.Fatal("unobtainable repair input", input, id)
			}
		}
		add("workshop", stockpile{id: run.Units})
	}
	// Start with genuine cache yields. Assemble fuel and the old credential
	// before the marked decks and the unique capital drydock bill.
	for i := 0; i < 2500 && have[oldHarborLog] == ""; i++ {
		relic := h.createSite(SectorCount+1524, derelict, 5, *now)
		for j := 0; j < 5; j++ {
			if relic.Caches&(1<<j) != 0 {
				add("derelict", relic.contents(j))
			}
		}
	}
	parts := []int{firstGrade, firstGrade + 1, firstGrade + 2, lastGrade, harborPass}
	for k := firstSection; k < harborPass; k++ {
		parts = append(parts, k)
	}
	for _, n := range parts {
		plan := desk.productionSheet(line, product(n), 1)
		if plan == nil || plan.Service != "forge" || plan.Why != "" || len(plan.Inputs) == 0 {
			t.Fatal("port production", n, plan)
		}
		for k := range plan.Inputs {
			if have[k] == "" {
				t.Fatal("unobtainable deck input", n, k)
			}
		}
		add("civic", stockpile{n: plan.Units})
	}
	xl := *line
	xl.Item = 5343
	xl.Parts = []hardpoint{{Item: 5405, On: true, Done: desk.now}}
	plan := desk.productionSheet(&xl, product(sovereignCitadel), 1)
	if plan == nil || plan.Service != "drydock" || plan.Why != "" || plan.Units != 1 || len(plan.Inputs) != 23 {
		t.Fatal("singular production", plan)
	}
	for k := range plan.Inputs {
		if have[k] == "" {
			t.Fatal("unobtainable citadel material", k)
		}
	}
	add("drydock", stockpile{sovereignCitadel: plan.Units})
	// Verify all machine inputs against the same playable supply chain.
	for id := firstContact; id <= lastContact; id++ {
		_, q := deckPreview(t, yard, operator, id, workRequest{Action: "salvageCut", Page: "market", Mode: "berth", Count: 1})
		if q.Quote.Key == "" || q.Quote.Changes[id] < 1 {
			t.Fatal(id, q.Quote)
		}
		add("contacts", q.Quote.Changes)
	}
	makeOne := func(id int) {
		run := desk.productionSheet(line, product(id), 1)
		if run == nil || run.Service != "forge" || run.Why != "" || len(run.Inputs) == 0 {
			t.Fatal(id, run)
		}
		for k := range run.Inputs {
			if have[k] == "" {
				t.Fatal("missing machine input", id, k)
			}
		}
		add("machine", stockpile{id: run.Units})
	}
	for n := firstMachinePart; n <= lastMachinePart; n++ {
		makeOne(n)
	}
	for n := 5350; n <= 5415; n++ {
		if !fixedRelay(n) {
			makeOne(n)
		}
	}
	papers := map[int]int{}
	// Resolve exploration supplies before spending a single formula.
	for season := range 8 {
		for sector := range SectorCount {
			for _, tag := range ambientFields(sector, *now+int64(season)*72*3600) {
				if tag != dataVault && !laboratory(tag) {
					continue
				}
				field := h.createSite(sector, tag, fieldTier(sector, tag, sector), *now)
				for j := range field.maxCrates() {
					if laboratory(tag) {
						add("distillery", field.contents(j))
						if b := field.labPrint(j); b != nil {
							papers[b.Item] = b.Runs
						}
					} else {
						add("data", field.contents(j))
					}
				}
			}
		}
	}
	for _, tag := range []int{artifact, dataVault} {
		district := moveBand(9)[0]
		for range 2200 {
			original := h.createSite(district, tag, 8, *now)
			original.Detector = 5082
			h.newClue(operator, original, *now)
			if h.Serial == original.ID {
				continue
			}
			for k, v := range h.Sites {
				if v.ID == h.Serial && v.Log != nil {
					add("expedition", v.contents(0))
					delete(h.Sites, k)
					break
				}
			}
			if have[8522] != "" && have[8527] != "" {
				break
			}
		}
	}
	// Charge all three refinery services from already reachable materials,
	// including the eight previous rough minerals and the graded fuels.
	plant := *line
	plant.Item = 5345
	plant.Parts = []hardpoint{{Item: 5400, On: true}, {Item: 5412, On: true}, {Item: 5414, On: true}}
	var visit func(int)
	checked := map[int]bool{}
	visit = func(id int) {
		v := product(id)
		if checked[id] || !v.isReaction() {
			return
		}
		b := desk.productionSheet(&plant, v, 1)
		if b == nil || b.Why != "" || len(b.Inputs) < 2 || b.Inputs[v.Fabrication.Formula] != 1 {
			t.Fatal("reactor offline", id, b)
		}
		for k := range b.Inputs {
			visit(k)
			if have[k] == "" {
				t.Fatal("unobtainable reagent", id, k)
			}
		}
		add("reactor", stockpile{id: b.Units})
		checked[id] = true
	}
	for _, v := range harbors.Articles {
		visit(v.ID)
	}
	if len(checked) != 119 {
		t.Fatal(checked)
	}
	for _, id := range doseProducts() {
		d := dosePlan(id)
		if d.Issuer == 0 && papers[id] != d.Runs {
			t.Fatal("missing field print", id)
		}
		for k := range product(id).Fabrication.Inputs {
			if have[k] == "" {
				t.Fatal("missing finishing material", id, k)
			}
		}
		add("formulary", stockpile{id: 1})
	}
	counts := map[string]int{}
	for _, a := range harbors.Articles {
		if have[a.ID] == "" {
			t.Errorf("no source for %d %s", a.ID, a.Name)
			continue
		}
		counts[have[a.ID]]++
	}
	t.Logf("%d sources, %d planets, %d flux sites, %v", len(have), soils, flux, counts)
	if len(have) != len(harbors.Articles) || len(have)-counts["vendor"] != 769 || counts["formulary"] != 32 || counts["distillery"] != 32 || counts["reactor"] != 76 || counts["packedCloud"] != 25 || counts["machine"] != 36 || counts["contacts"] != 9 || counts["civic"] != 21 || counts["scrapyard"] != 19 || counts["workshop"] != 26 || counts["fieldOptic"] != 4 || counts["archive"] != 5 || counts["drydock"] != 1 || counts["compacted"] != 5 {
		t.Fatal(counts)
	}
}
