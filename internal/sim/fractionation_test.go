package sim

import (
	"reflect"
	"testing"
)

func buildRefinery(t *testing.T, w *World, p *pilot, now *int64) *stead {
	t.Helper()
	for _, id := range []int{5344, 5400, 5413} {
		acquire(t, w, p, id, 1)
	}
	x := authorizeYard(t, w, p, 5344, workRequest{Action: "yardDeploy", Mode: "public", Planet: 1, Price: 3})
	id := x.ID
	*now = x.Finish
	k := matchArticle("heart", func(v article) bool { return v.n("key") == x.coreType() })
	acquire(t, w, p, k, 1)
	doDeck(t, w, p, k, workRequest{Action: "yardCore", Ticket: id})
	*now += 900
	acquire(t, w, p, 7017, 8000)
	doDeck(t, w, p, 7017, workRequest{Action: "yardFuel", Ticket: id, Count: 8000})
	for n, sku := range []int{5400, 5413} {
		doDeck(t, w, p, sku, workRequest{Action: "yardFit", Ticket: id})
		doDeck(t, w, p, sku, workRequest{Action: "yardEnable", Ticket: id, Node: n})
	}
	return w.hub.Yards[id]
}
func TestFractionation(t *testing.T) {
	w := New()
	justiceClock(w)
	p := slotPilot(t, w, "lab", 0, 0)
	p.Credits = maxBalance / 2
	stock := w.hub.Markets.account(p.ID).at(p.berth())
	stock.addTraded(rainbowStone, 2200)
	r := workRequest{Action: "refineBatch", Mode: "npc", Count: 1}
	cmd, v := deckPreview(t, w, p, rainbowStone, r)
	if v.Mill == nil || v.Mill.Base != 5000 || v.Mill.Duty != 500 || len(v.Mill.Assay) != 8 || v.Mill.Batch != 100 || v.Quote.Charge != 23500 || len(v.Quote.Changes) != 1 {
		t.Fatal("quote", v.Mill, v.Quote)
	}
	_, again := deckPreview(t, w, p, rainbowStone, r)
	if !reflect.DeepEqual(v.Quote, again.Quote) {
		t.Fatal("a preview rolled chance")
	}
	result := doDeck(t, w, p, rainbowStone, r)
	badDeck(t, w, p, cmd)
	n := 0
	for _, spec := range v.Mill.Assay {
		if q := result.Stock[spec.Item]; q != 0 {
			n++
			if q < spec.Low || q > spec.High {
				t.Fatal("outside range", q, spec)
			}
		}
	}
	if n != 1 || result.Stock[rainbowStone] != 2100 {
		t.Fatal("not independent", result.Stock)
	}
	r.Count = 21
	denyDeck(t, w, p, rainbowStone, r)
	r.Count = 20
	doDeck(t, w, p, rainbowStone, r)
	denyDeck(t, w, p, rainbowStone, r)
	r.Count = 1
	denyDeck(t, w, p, 6606, r)
	denyDeck(t, w, p, rainbowStone, workRequest{Action: "compactOre", Count: 1})
	for i := range 8 {
		k := impureFirst + i
		w.hub.Markets.account(p.ID).at(p.berth()).addTraded(k, 100)
		_, v := deckPreview(t, w, p, k, r)
		if v.Mill.Track != 115 || len(v.Mill.Assay) != 1 || v.Mill.Assay[0].Item != mineralFirst+i {
			t.Fatal("direction", v.Mill)
		}
		want := v.Mill.Assay[0]
		m := doDeck(t, w, p, k, r)
		gain := m.Stock[want.Item] - v.Stock[want.Item]
		if gain < want.Low || gain > want.High || m.Stock[k] != 0 {
			t.Fatal(gain, m.Stock)
		}
		doDeck(t, w, p, want.Item, workRequest{Action: "sinter", Count: 1})
	}
	info := w.hub.Markets.account(p.ID).kits(0).copy()
	w = deckReload(t, w)
	if !reflect.DeepEqual(w.hub.Markets.account(p.ID).kits(0), info) {
		t.Fatal("round trip")
	}
}

func TestFractionationResponse(t *testing.T) {
	w := New()
	tm := justiceClock(w)
	p := slotPilot(t, w, "milliner", 240, 0)
	founder := slotPilot(t, w, "maker", 240, 0)
	found(t, w, founder, "MELT")
	*tm += anchorWeek
	p.Credits = maxBalance / 3
	founder.Credits = maxBalance / 3
	x := buildRefinery(t, w, founder, tm)
	*tm += 3600
	store := w.hub.Markets.account(p.ID).at(p.berth())
	store.addTraded(rainbowStone, 901)
	store.addTraded(7074, 600)
	r := workRequest{Action: "compactOre", Count: 901, Ticket: x.ID}
	q := doDeck(t, w, p, rainbowStone, r)
	if q.Stock[rainbowStone] != 0 || q.Stock[rainbowCake] != 901 {
		t.Fatal(q.Stock)
	}
	r = workRequest{Action: "splitAir", Count: 600}
	q = doDeck(t, w, p, 7074, r)
	if q.Stock[upperAir] != 15000 || q.Stock[7074] != 0 {
		t.Fatal("air recovery")
	}
	g := w.hub.Network.member(founder.ID)
	bankBefore, feeBefore := g.Bank, w.hub.Markets.account(founder.ID).clearing()
	r = workRequest{Action: "refineBatch", Mode: "facility", Ticket: x.ID, Count: 1}
	_, cost := deckPreview(t, w, p, rainbowCake, r)
	if cost.Factory == nil || cost.Factory.Base != 5100 || cost.Factory.Duty != 300 || cost.Factory.Facility != x.ID {
		t.Fatalf("fee %+v", cost.Factory)
	}
	doDeck(t, w, p, rainbowCake, r)
	if g.Bank-bankBefore != 14100 || w.hub.Markets.account(founder.ID).clearing() != feeBefore {
		t.Fatal("service fee")
	}
	r = workRequest{Action: "yardBuild", Ticket: x.ID, Count: 1}
	denyDeck(t, w, p, impureFirst, r)
	teachDeck(t, w, p, 116, 2)
	for i := range 8 {
		k := impureFirst + i
		denyDeck(t, w, p, k, r)
		acquire(t, w, p, chartFirst+i, 1)
		started := doDeck(t, w, p, k, r)
		if started.Stock[chartFirst+i] != 0 || started.Stock[rainbowCake] != 701-i*100 {
			t.Fatal("formula backup", i, started.Stock)
		}
		job := w.hub.Yards[x.ID].Jobs[0]
		if job.escrow() != chartFirst+i || job.Units != 100 || job.Until-job.Since != 332 {
			t.Fatalf("batch %+v", job)
		}
		if i == 0 {
			w = deckReload(t, w)
			p = w.registry["milliner"]
		}
		out := workRequest{Action: "yardDeliver", Ticket: x.ID, Node: int(job.ID)}
		*tm = job.Until - 1
		denyDeck(t, w, p, k, out)
		*tm++
		result := doDeck(t, w, p, k, out)
		if result.Stock[k] != 100 || result.Stock[chartFirst+i] != 1 {
			t.Fatal("missing formula or matrix")
		}
		denyDeck(t, w, p, k, out)
	}
	deckReload(t, w)
}

func TestRefiningStanding(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "apprentice", schools.Cultures[1].Ports[2], 0)
	p.registerAt(EnrollmentChoice{Culture: 2, Academy: 3}, p.sector, *now, true)
	_, v := deckPreview(t, w, p, rainbowStone, workRequest{})
	p.Registry.Graduate[5] = 667
	p.Institute = newFaculty(*now)
	for _, i := range []int{102, 112, 113, 114} {
		p.Institute.Injected[i] = true
		p.Institute.Points[i] = courseThreshold(i, 5)
	}
	_, a := deckPreview(t, w, p, rainbowStone, workRequest{})
	if v.Mill.Duty != 500 || a.Mill.Duty != 0 || a.Mill.Yield <= v.Mill.Yield || a.Mill.Track != 114 {
		t.Error(v.Mill, a.Mill)
	}
	p.mind = neuralEffects{"refine": 4}
	_, b := deckPreview(t, w, p, rainbowStone, workRequest{})
	if b.Mill.Yield <= a.Mill.Yield || b.Mill.Bonus != 400 {
		t.Error(a.Mill, b.Mill)
	}
}

func TestLunarAssay(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "governor", 240, 0)
	found(t, w, p, "ROCK")
	*now += anchorWeek
	p.Credits = maxBalance / 2
	plant := buildRefinery(t, w, p, now)
	*now += 3600
	r := workRequest{Action: "refineBatch", Count: 2, Mode: "npc"}
	compressLunar := moonPressForAssay(t)
	for i, row := range harbors.Lunar {
		stock := w.hub.Markets.account(p.ID).at(p.berth())
		raw, packed := lunarFeed+i, lunarPress+i
		stock.addTraded(raw, 200)
		transit := workRequest{Action: "compactOre", Ticket: plant.ID, Count: 200}
		denyDeck(t, w, p, raw, transit)
		if k := compressLunar(raw, 200); k != packed || product(raw).Volume != 100*product(k).Volume {
			t.Fatal(raw)
		}
		stock.addTraded(packed, 200)
		if i == 0 {
			denyDeck(t, w, p, packed, transit)
		}
		for _, k := range []int{raw, packed} {
			cmd, v := deckPreview(t, w, p, k, r)
			info := v.Mill
			if info == nil || !info.Joint || info.Track != lunarTrack+i/12 || len(info.Assay) != len(row) || v.Quote.Changes[k] != -200 {
				t.Fatal("assay", k, v.Quote, info)
			}
			after := doDeck(t, w, p, k, r)
			if after.Stock[k] != 0 {
				t.Fatal("not consumed")
			}
			for _, f := range row {
				gain := f[1] * 2 * info.Yield / 10000
				if v.Quote.Changes[f[0]] != gain || after.Stock[f[0]]-v.Stock[f[0]] != gain {
					t.Fatal("quantity", k, f, gain, v.Quote.Changes)
				}
			}
			if i%5 == 0 {
				badDeck(t, w, p, cmd)
			}
		}
	}
	for i := 7176; i < lunarFeed; i++ {
		spec := binderFor(i)
		if spec == nil || spec.Result != 7018 || spec.Units < 1 {
			t.Fatal("no industrial use", i, spec)
		}
		w.hub.Markets.account(p.ID).at(p.berth()).addTraded(i, spec.Need)
		doDeck(t, w, p, i, workRequest{Action: "sinter", Count: 1})
	}
	deckReload(t, w)
}

func moonPressForAssay(t *testing.T) func(int, int) int {
	t.Helper()
	w, p, _ := systemHull(t, 152)
	mountSystem(t, w, p, 0, 7627)
	mountSystem(t, w, p, 1, 7686)
	supplyShip(t, p, 7687, 1000)
	systemsAway(t, w, p, -90, 77)
	fireDevice(t, w, p, launchDevice(p, 0))
	r := fireDevice(t, w, p, launchDevice(p, 1))
	return func(item, count int) int {
		t.Helper()
		if !p.storeMined(item, count) {
			t.Fatal("raw input", item)
		}
		c := requestFleet(p, "compress")
		c.Pulse = count
		c.Mode = "hold"
		c.Target = p.ID
		c.RunID = r.Key
		c.Slot = 1
		c.Charge = item
		w.Command(p.ID, c)
		packed := item + 60
		if p.minedUnits(packed) != count || p.minedUnits(item) != 0 {
			t.Fatal("ship compression", item, p.notices)
		}
		return packed
	}
}
