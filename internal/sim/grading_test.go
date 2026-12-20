package sim

import (
	"maps"
	"math/big"
	"strings"
	"testing"
)

func TestGradeCalibration(t *testing.T) {
	w, p, now := shipwright(t, 0)
	p.mind = neuralEffects{"refine": 4}
	tx := workTx{p: p, z: p.grid, now: *now, h: &w.hub}
	types := []string{"rock", "ice", "moon", "any", "any"}
	regions := map[string]int{"dark": SectorCount}
	for id := range SectorCount {
		z := (&stead{Realm: id}).zoneKey()
		if _, ok := regions[z]; !ok {
			regions[z] = id
		}
	}
	if len(regions) != 3 {
		t.Fatal(regions)
	}
	material := map[int]string{7135: "rock", 7136: "rock", 7146: "rock", 7195: "moon", 7255: "moon", 7314: "moon", 7710: "ice", 8553: "scrap"}
	for i := 5436; i <= 5445; i++ {
		a := product(i)
		class := types[(i-5436)%5]
		tier, base, cal, suffix := 1, 51, 100, " I"
		if i < 5441 {
			tier, base, cal, suffix = 2, 53, 150, " II"
		}
		if a.Tier != tier || !strings.HasSuffix(a.Name, suffix) || a.n("cal") != cal || a.n("domain") != 11+(i-5436)%5 {
			t.Fatal(a)
		}
		for zone, realm := range regions {
			for host, frame := range map[int]int{5344: 1020, 5345: 1055, 5340: 1000, 5341: 1000, 5342: 1000} {
				x := &stead{Realm: realm, Item: host, Parts: []hardpoint{{Item: i, On: true}}}
				if x.model().n("size") != a.n("size") {
					continue
				}
				for k, family := range material {
					tx.item = product(k)
					m := tx.millTerms(x)
					if m.Factors.Scope != family {
						t.Fatal(i, k, m.Factors)
					}
					if family == "scrap" {
						if m.Factors.Rig != 0 || m.Base != 5000 || m.Yield != 5500 || m.Bonus != 0 || m.Factors.Frame != 0 {
							t.Fatal("scrap", m)
						}
						continue
					}
					proc, sec, chosen := 50, 100, 0
					if class == family || class == "any" {
						proc, chosen = base, i
						sec = map[string]int{"dark": 112, "rim": 106, "law": 100}[zone]
					}
					if m.Factors.Rig != chosen || m.Factors.Region != 100*sec || m.Factors.Frame != 10*(frame-1000) || m.Factors.Processor != proc*100 {
						t.Fatal(i, k, m.Factors)
					}
					num, den := int64(proc*sec*frame*115*110*110*104), int64(100*100*1000*100*100*100*100)
					exact := new(big.Rat).SetFrac64(num, den)
					actual := new(big.Rat).SetFrac64(int64(m.Factors.Rate.Top), int64(m.Factors.Rate.Bottom))
					if exact.Cmp(actual) != 0 {
						t.Fatal(i, k, zone, exact, actual)
					}
					for _, units := range []int{1, 39, 63, 8000, 160000000} {
						out := new(big.Int).Mul(big.NewInt(int64(units)), exact.Num())
						if int(out.Div(out, exact.Denom()).Int64()) != m.Factors.Rate.units(units) {
							t.Fatal("fraction lost", i, k, units)
						}
					}
				}
			}
		}
	}
	x := &stead{Realm: SectorCount, Item: 5345}
	tx.item = product(7710)
	if m := tx.millTerms(x); m.Base != 5275 || m.Factors.Rig != 0 || m.Factors.Region != 10000 {
		t.Fatal(m)
	}
	x.Parts = []hardpoint{{Item: 5439, On: true, Done: *now + 1}, {Item: 5444}}
	if m := tx.millTerms(x); m.Base != 5275 || len(m.Factors.Fitted) != 2 || m.Factors.Fitted[0].Why != "cold" {
		t.Fatal(m)
	}
	x.Parts[1].On = true
	tx.now++
	if m := tx.millTerms(x); m.Factors.Rig != 5439 || m.Factors.Fitted[1].Why != "weaker" {
		t.Fatal(m)
	}
	if _, why := x.calculate(); why == "" {
		t.Fatal("duplicate grade")
	}
}

func gradingFixture(t *testing.T, w *World, tm *int64, ids []string, docked bool) (*pilot, *pilot, *stead) {
	t.Helper()
	a := slotPilot(t, w, ids[0], 240, 0)
	p := slotPilot(t, w, ids[1], 240, 0)
	found(t, w, a, "SNOW")
	for k := range a.Ranks {
		a.Ranks[k] = 5
	}
	*tm += anchorWeek
	p.Credits, a.Credits = maxBalance/2, maxBalance/2
	x := buildRefinery(t, w, a, tm)
	for _, k := range []int{5441, 5437, 5438} {
		acquire(t, w, a, k, 1)
		doDeck(t, w, a, k, workRequest{Action: "yardFit", Ticket: x.ID})
	}
	*tm += 3600
	x = w.hub.Yards[x.ID]
	if u, why := x.calculate(); why != "" || u.Calibration != 400 {
		t.Fatal(why, u)
	}
	parcels := stockpile{7710: 13000, 7195: 1200, 7255: 300, 7314: 1500, 8553: 12, 7135: 1610, 7146: 530, 7074: 26, 7138: 12000}
	for _, p := range []*pilot{a, p} {
		bin := w.hub.Markets.account(p.ID).at(p.berth())
		for k, n := range parcels {
			bin.addTraded(k, n)
		}
	}
	if docked {
		w.Command(p.ID, Command{Op: "undock"})
		orderCitadel(w, p, x)
		untilMoored(t, w, p, x)
		x = w.hub.Yards[x.ID].clone()
		x.Vault = map[string]stockpile{p.ID: parcels, a.ID: {7710: 17000}}
		w.hub.publishYard(x)
	}
	return a, p, x
}

func TestGradePrivate(t *testing.T) {
	w := New()
	now := justiceClock(w)
	owner, p, x := gradingFixture(t, w, now, []string{"ice-owner", "frost"}, true)
	account := w.hub.Markets.account(p.ID)
	prior := account.kits(240).copy()
	r := workRequest{Page: "stead", Action: "refineBatch", Mode: "facility", Ticket: x.ID, Count: 5}
	cmd, v := deckPreview(t, w, p, 7710, r)
	if v.Quote.Blocked != "" || v.Factory == nil || v.Mill != nil || v.Quote.Changes != nil || v.Quote.Vault[7710] != -5000 || v.MillStock[7710] != 13000 || v.MillBerth != x.ID || v.Factory.Factors.Rig != 5437 || !v.Factory.Factors.Private || v.Factory.Track != 298 || v.Factory.Batch != 1000 {
		t.Fatal(v.Factory, v.Quote, v.MillBerth)
	}
	alt := r
	alt.Mode = "npc"
	denyDeck(t, w, p, 7710, alt)
	alt = r
	alt.Ticket++
	denyDeck(t, w, p, 7710, alt)
	old := x
	patch := func(edit func(*stead)) {
		x = w.hub.Yards[x.ID].clone()
		edit(x)
		w.hub.publishYard(x)
	}
	patch(func(y *stead) { y.Guests = map[string]int{p.ID: -1} })
	badDeck(t, w, p, cmd)
	denyDeck(t, w, p, 7710, r)
	patch(func(y *stead) { y.Guests = nil })
	badDeck(t, w, p, cmd)
	patch(func(y *stead) { y.Vault[p.ID][7114] = maxDeposit })
	denyDeck(t, w, p, 7710, r)
	patch(func(y *stead) { delete(y.Vault[p.ID], 7114) })
	bank := w.hub.Network.member(owner.ID)
	before := bank.Bank
	balance := p.Credits
	after := doDeck(t, w, p, 7710, r)
	if bank.Bank-before != v.Quote.Charge || balance-p.Credits != v.Quote.Charge || len(v.Quote.Vault) != 5 {
		t.Fatal(v.Quote, bank.Bank-before)
	}
	if got := after.MillStock; got[7710] != 8000 || got[7689] != 2 || got[7687] != v.Quote.Vault[7687] || got[7114] != v.Quote.Vault[7114] || got[7688] != v.Quote.Vault[7688] || old.Vault[p.ID][7710] != 13000 || old.Vault[p.ID][7687] != 0 {
		t.Fatal("yield", got, v.Quote.Vault)
	}
	r.Count = 9
	denyDeck(t, w, p, 7710, r)
	r.Count = 1
	doDeck(t, w, p, 7195, r)
	x = w.hub.Yards[x.ID]
	if x.Vault[p.ID][7195] != 1100 || x.Vault[owner.ID][7710] != 17000 {
		t.Fatal(x.Vault)
	}
	for _, op := range []struct {
		id     int
		action string
		n      int
	}{
		{7135, "compactOre", 400}, {7074, "splitAir", 12}, {7138, "sinter", 2},
	} {
		res := doDeck(t, w, p, op.id, workRequest{Page: "stead", Action: op.action, Count: op.n, Ticket: x.ID})
		if res.MillStock[op.id] >= x.Vault[p.ID][op.id] {
			t.Fatal(op, res.MillStock)
		}
	}
	r.Count = 4
	patch(func(y *stead) { y.Vault[p.ID][7145] = maxDeposit })
	denyDeck(t, w, p, 7136, r)
	patch(func(y *stead) { delete(y.Vault[p.ID], 7145) })
	snap := x.Vault[p.ID].copy()
	final := doDeck(t, w, p, 7136, r)
	count := 0
	for id := 7138; id <= 7145; id++ {
		count += final.MillStock[id] - snap[id]
	}
	if count < 4 || final.MillStock[7136] != 0 || !maps.Equal(prior, account.kits(240)) {
		t.Fatal("private", count, final.MillStock)
	}
	loaded := deckReload(t, w)
	if !maps.Equal(loaded.hub.Yards[x.ID].Vault[p.ID], final.MillStock) || !maps.Equal(prior, loaded.hub.Markets.account(p.ID).kits(240)) {
		t.Fatal("save")
	}
}

func TestGradePolar(t *testing.T) {
	w := New()
	now := justiceClock(w)
	_, p, x := gradingFixture(t, w, now, []string{"reef", "aurora"}, false)
	r := workRequest{Action: "refineBatch", Mode: "npc", Count: 1}
	_, v := deckPreview(t, w, p, 7710, r)
	if v.Mill.Base != 5000 || v.Mill.Assay[2].Low == 0 || len(v.Quote.Changes) != 4 || v.Quote.Changes[7689] != 0 {
		t.Fatal(v.Mill, v.Quote)
	}
	r.Count = 2
	out := doDeck(t, w, p, 7710, r)
	if out.Stock[7687] != 69 || out.Stock[7688] != 35 || out.Stock[7689] != 1 || out.Stock[7114] != 414 || out.Stock[7710] != 11000 {
		t.Fatal(out.Stock)
	}
	r.Count = 3
	r.Mode, r.Ticket = "facility", x.ID
	_, m := deckPreview(t, w, p, 7710, r)
	if m.Factory.Factors.Rig != 5437 || m.Factory.Factors.Scope != "ice" || m.Mill.Track != iceStudy || m.Quote.Changes[7689] < 1 {
		t.Fatal(m.Factory, m.Quote)
	}
	for k, key := range map[int]int{7195: 5438, 7255: 5438, 7135: 5441, 8553: 0, 7146: 5441, 7710: 5437} {
		_, row := deckPreview(t, w, p, k, r)
		if row.Factory.Factors.Rig != key || row.Quote.Grading.Rig != key {
			t.Fatal(key, row.Factory)
		}
	}
	r.Count = 21
	denyDeck(t, w, p, 7135, r)
	r.Count = 10001
	denyDeck(t, w, p, 7710, r)
	if c := harbors.Courses[iceStudy]; c.Factor != 5 || c.Item != 8715 || c.Need[0] != [2]int{112, 5} || c.Need[1] != [2]int{134, 4} {
		t.Fatal(c)
	}
}
