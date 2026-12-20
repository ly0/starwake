package sim

import "testing"

func testLabShift(t *testing.T, w *World, p *pilot, course string, h trainingStop) {
	t.Helper()
	a := h.Lab
	if a == nil || a.System != realmName(a.Sector) || nightClass(a.Sector) != 8 || product(a.Result).Fabrication.Inputs[a.Gas] != 40 || product(a.Result).Fabrication.Formula != a.Sheet {
		t.Fatal("wrong sector or material", a)
	}
	if course == "retort" {
		checkRetortShift(t, w, p, h)
		return
	}
	z := p.grid
	s := w.hub.stage(a.Sector, z.info.Orbit)
	room := func() *roomDetails { return sounding(t, w, p, Command{}, true).Room }
	r := room()
	if p.Docked || r == nil || r.ID != a.Site || s.ID != a.Site || p.Load[a.Sheet] != 0 || p.Load[a.Gas] != 0 {
		t.Fatal("field handover", p.position(), r, p.Load)
	}
	switch course {
	case "dew":
		if p.Active != 3 || len(r.Clouds) != 2 || r.Clouds[0].Product != a.Gas || r.Clouds[0].Gap > 1.4 || len(r.Collectors) != 1 || r.Clouds[0].Locked || r.Clouds[0].Flash != 0 {
			t.Fatal("gas equipment", p.position(), r)
		}
		start := Command{Mode: "gas", Ref: s.ID, Target: r.Clouds[0].Object, Slot: 1, Pulse: 1}
		sounding(t, w, p, start, false)
		lockSurvey(t, w, p)
		q := sounding(t, w, p, start, true).Room
		if q.Drift != 30 || !q.Clouds[0].Locked {
			t.Fatal(q)
		}
		steps(w, 149)
		if p.minedUnits(a.Gas) != 0 {
			t.Fatal("premature yield")
		}
		steps(w, 1)
		start.Pulse = 2
		sounding(t, w, p, start, true)
		steps(w, 151)
		after := room()
		amount := p.Load[a.Gas]
		if amount != q.Collectors[0].Yield*1000/r.Clouds[0].Volume || amount <= 0 || after.Drift != 0 || after.Clouds[0].Units+amount != r.Clouds[0].Units || after.Clouds[1].Units != r.Clouds[1].Units {
			t.Fatal("draw", amount, after)
		}
	case "cordon":
		if r.Open || r.Ward == nil || r.Waves != 2 || p.Active != 109 {
			t.Fatal("premature access", p.Active, r)
		}
		sounding(t, w, p, Command{Mode: "decode", Ref: s.ID, Target: z.crate(0).ID}, false)
		// Leave time to read the instructions, then use normal target and
		// attack commands against both waves with no damage overrides.
		steps(w, 85)
		last := ""
		counts := [3]int{}
		n := 0
		for ; n < 2000 && z.space.raid != nil && !p.Docked && p.Active == 109; n++ {
			raid := z.space.raid
			for _, u := range raid.units {
				if u.HP <= 0 {
					continue
				}
				if last != u.ID {
					w.Command(p.ID, Command{Op: "attack", Target: u.ID, Origin: p.sector + 1, Item: z.info.Orbit})
					counts[raid.Wave]++
					last = u.ID
				}
				break
			}
			steps(w, 1)
		}
		if p.Active != 109 || p.Docked || z.space.raid != nil || counts[1] == 0 || counts[2] == 0 || !room().Open {
			t.Fatal("escort failure", counts, n, p.ship.HP, p.Shield, p.Action, p.notices)
		}
		t.Log("watch cleared", counts, n, p.ship.HP, p.Shield)
	case "cask":
		if !r.Open || r.Ward != nil || r.Lab == nil || len(r.Vaults) != 4 || r.Vaults[0].Open || r.Vaults[0].Locked || r.Vaults[0].Tries != 2 || r.Vaults[0].Gap > 2.5 || !p.instrument("data") {
			t.Fatal("station", r)
		}
		id := r.Vaults[0].ID
		act := Command{Mode: "decode", Ref: a.Site, Target: id}
		take := Command{Mode: "collect", Ref: a.Site, Target: id}
		sounding(t, w, p, act, false)
		lockSurvey(t, w, p)
		sounding(t, w, p, take, false)
		sounding(t, w, p, act, true)
		finishSeal(t, w, p, s)
		if room().Vaults[0].Contents[a.Sheet] != 1 || p.Load[a.Sheet] != 0 {
			t.Fatal("recipe escaped sealed cargo")
		}
		sounding(t, w, p, take, true)
		sounding(t, w, p, take, false)
		if room().Lab.Taken != 1 || p.Load[a.Sheet] != 1 {
			t.Fatal("duplicate collection")
		}
	}
	deckReload(t, w)
}

func checkRetortShift(t *testing.T, w *World, p *pilot, h trainingStop) {
	t.Helper()
	a := h.Lab
	x := func() *stead { return w.hub.Yards[h.Fort] }
	bay := func() stockpile { return w.hub.Markets.account(p.ID).kits(p.berth()) }
	bin := func() stockpile { return x().Vault[p.ID] }
	if !p.Docked || !x().service("serum", w.now()) || len(x().Jobs) != 1 || x().Jobs[0].ID != a.Order || !x().Jobs[0].Private || x().Jobs[0].Until > w.now() || bin()[a.Sheet]+bay()[a.Sheet] != 0 || bay()[a.Gas] != 40 {
		t.Fatal("night shift mismatch", x().Jobs, a)
	}
	q := workRequest{Page: "stead", Action: "yardBuild", Ticket: h.Fort, Count: 1, Feed: "blend"}
	denyDeck(t, w, p, a.Result, q)
	take := workRequest{Page: "stead", Action: "yardDeliver", Ticket: h.Fort, Node: int(a.Order)}
	doDeck(t, w, p, a.Result, take)
	denyDeck(t, w, p, a.Result, take)
	if bin()[a.Sheet] != 1 || bin()[a.Result] != 30 || bay()[a.Sheet] != 0 {
		t.Fatal("return to sender", bin())
	}
	for _, route := range []string{"private", "local"} {
		broken := q
		broken.Feed = route
		denyDeck(t, w, p, a.Result, broken)
	}
	_, v := deckPreview(t, w, p, a.Result, q)
	if v.Quote == nil || v.Quote.Key == "" || v.Quote.Vault[a.Sheet] != -1 || v.Quote.Changes[a.Gas] != -40 || bin()[a.Sheet] != 1 {
		t.Fatal("stock quote", v.Quote)
	}
	doDeck(t, w, p, a.Result, q)
	denyDeck(t, w, p, a.Result, q)
	if len(x().Jobs) != 1 || x().Jobs[0].Until <= w.now() || x().Jobs[0].Product != a.Result || x().Jobs[0].ID == a.Order || bin()[a.Sheet] != 0 || bay()[a.Gas] != 0 {
		t.Fatal("new shift")
	}
	deckReload(t, w)
}
