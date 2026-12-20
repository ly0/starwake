package sim

import (
	"maps"
	"slices"
	"testing"
)

func TestLabGeography(t *testing.T) {
	w := New()
	now := *justiceClock(w)
	h := &w.hub
	found := map[int]int{}
	var low, zero, mirror [8]int
	for realm := range SectorCount + reachCount {
		for _, tag := range []int{chemicalLab, digitalLab} {
			permit := realm < SectorCount && !schoolSpace(realm) && (nightClass(realm) == 9 || nightClass(realm) == 8 && tag == chemicalLab)
			way := farWay(realm, tag, 7007, 0)
			if farValid(hostStar(realm), way) != permit || farValid(hostStar(realm), way+1) {
				t.Fatal("address", realm, tag)
			}
		}
		for pass := range 8 {
			when := now + int64(pass)*259200
			for _, tag := range ambientFields(realm, when) {
				if !laboratory(tag) {
					continue
				}
				s := h.createSite(realm, tag, fieldTier(realm, tag, pass), when)
				if !s.valid(reachKey(realm, s.Way), &h.ledger, h.names) || s.public(when) || s.watchWaves() != 2 || !s.defended(s.Way, when) || s.Caches != 15 || s.Rooms != 1 {
					t.Fatal("bad lab", realm, s)
				}
				idx := s.labBand()
				if tag == digitalLab {
					mirror[idx]++
				} else if nightClass(realm) == 9 {
					zero[idx]++
				} else {
					low[idx]++
				}
				line := s.labReport()
				if line.Relay != (tag == digitalLab) || line.Mist != 8465+idx {
					t.Fatal(line)
				}
				if product(line.Line[0] - 111).Fabrication.Inputs[line.Mist] != 40 {
					t.Fatal("foreign mist", line)
				}
				seen := map[int]bool{}
				for i := range 4 {
					prize := s.contents(i)
					other := s
					other.Spoiled = 1
					other.Clear = 1
					if !maps.Equal(other.contents(i), prize) {
						t.Fatal("reroll")
					}
					for k, v := range prize {
						if product(k).Branch != "recipe" {
							continue
						}
						if v != 1 || seen[k] || !slices.Contains(line.Line[:], k) || !product(k).Field {
							t.Fatal(prize, k)
						}
						seen[k] = true
						found[k]++
					}
					for j := 0; j < i; j++ {
						if s.crateAt(i).sub(s.crateAt(j)).length() <= 5 {
							t.Fatal("overlap", i, j)
						}
					}
				}
				if len(seen) < 1 || len(seen) > 2 {
					t.Fatal("missing or duplicated notebook", s.ID)
				}
				for _, poison := range []func(*surveySite){
					func(v *surveySite) { v.Caches-- }, func(v *surveySite) { v.Unlatched = 1 },
					func(v *surveySite) { v.Wave = 2 }, func(v *surveySite) { v.Spoiled = 1 },
					func(v *surveySite) { v.Supplied = 2 }, func(v *surveySite) { v.Ore = 1 },
				} {
					bad := s
					poison(&bad)
					if bad.valid(reachKey(realm, s.Way), &h.ledger, h.names) {
						t.Fatal("bad save", bad)
					}
				}
			}
		}
	}
	t.Log("distilleries low", low, "null", zero, "mirrors", mirror, "notebooks", found)
	if len(found) != 32 {
		t.Fatal("grade coverage")
	}
	for i := range 8 {
		if low[i]+zero[i]+mirror[i] == 0 {
			t.Fatal("region empty", i)
		}
	}
}
func TestLabSharedCustody(t *testing.T) {
	for _, tag := range []int{chemicalLab, digitalLab} {
		w := New()
		now := justiceClock(w)
		h := &w.hub
		home := moveBand(9)[0]
		if tag == chemicalLab {
			home = moveBand(8)[0]
		}
		p := launchSurvey(t, w, "bloom", 0)
		q := launchSurvey(t, w, "pen", 0)
		s := h.createSite(home, tag, 6, *now)
		h.setSite(s)
		for _, pc := range []int{0, 2499, 2500, 7499, 7500, 9999, 10000} {
			p.Readings = []fixRecord{{Way: s.Way, Realm: home, ID: s.ID, Percent: pc}}
			row := p.scanRow(s, false)
			if (row.Group != "") != (pc >= 2500) || (row.Danger == "lab") != (pc >= 7500) || (row.Title == s.title()) != (pc >= 7500) || row.Known != (pc == 10000) || row.Public {
				t.Fatal("probe reveal", pc, row)
			}
		}
		p.Readings = nil
		w.shiftRealm(p, mouth{home, s.Way}, 3)
		w.shiftRealm(q, mouth{home, s.Way}, 3)
		steps(w, 6)
		room := sounding(t, w, p, Command{}, true).Room
		if room.Open || room.Spoils || room.Kind != "laboratory" || room.Waves != 2 || room.Lab == nil || len(room.Vaults) != 4 || room.Ward == nil {
			t.Fatal(room)
		}
		for _, v := range room.Vaults {
			if v.Open || v.Print != nil || len(v.Contents) > 0 || v.Tries != 2 {
				t.Fatal("unsealed", v)
			}
		}
		decode := Command{Mode: "decode", Ref: s.ID, Target: p.grid.crate(0).ID}
		sounding(t, w, p, decode, false)
		beatSurvey(t, w, p)
		station := p.grid.shelf.plant
		r := sounding(t, w, p, Command{}, true).Room
		if !r.Open || r.Spoils || r.Ward != nil || len(r.Vaults) != 4 || station.Kind != "beacon" {
			t.Fatal("uncleared", r)
		}
		sounding(t, w, p, Command{Mode: "loot", Ref: s.ID}, false)
		for i := range 4 {
			e := p.grid.crate(i)
			if e == nil || e.Variant != 9412+i {
				t.Fatal("lost crate")
			}
			standAt(p, 0)
			p.ship.X, p.ship.Y, p.ship.Z = e.X+1, e.Y, e.Z
			lockSurvey(t, w, p)
			decode.Slot, decode.Target = i, e.ID
			sounding(t, w, p, decode, true)
			if !sounding(t, w, q, Command{}, true).Room.Vaults[0].Busy {
				t.Fatal("reader missing")
			}
			if i == 1 {
				for tries := 2; tries > 0; tries-- {
					if tries == 1 {
						sounding(t, w, p, decode, true)
					}
					sounding(t, w, p, Command{Mode: "abort", Ref: s.ID}, true)
				}
				if p.grid.crate(i) != nil {
					t.Fatal("damaged node present")
				}
				continue
			}
			finishSeal(t, w, p, s)
			collect := Command{Mode: "collect", Ref: s.ID, Slot: i, Target: e.ID}
			standAt(q, 0)
			q.ship.X, q.ship.Y, q.ship.Z = e.X+2.501, e.Y, e.Z
			view := sounding(t, w, q, collect, false).Room
			if !maps.Equal(view.Vaults[0].Contents, s.contents(i)) {
				t.Fatal("physical cargo mismatch")
			}
			q.ship.X = e.X + 2.499
			print := s.labPrint(i)
			if seen := view.Vaults[0].Print; (seen == nil) != (print == nil) || seen != nil && *seen != *print {
				t.Fatal("cargo manifest mismatch")
			}
			old := q.printCargo
			before := maps.Clone(q.Load)
			sounding(t, w, q, collect, true)
			if print != nil {
				d := h.Markets.prints(q.ID)
				if q.printCargo != old+1 || len(d.Blueprints) == 0 || d.Blueprints[len(d.Blueprints)-1].Item != print.Item || p.printCargo != 0 {
					t.Fatal("ownership")
				}
			} else if old != q.printCargo {
				t.Fatal("unexpected print")
			}
			for k, n := range s.contents(i) {
				if q.Load[k] != before[k]+n {
					t.Fatal("transfer", k)
				}
			}
			sounding(t, w, p, collect, false)
			if p.grid.objects[station.ID] != station || p.grid.objects[e.ID] != nil {
				t.Fatal("object lifetime")
			}
		}
		closed := h.stage(home, s.Way)
		if closed.Caches != 0 || closed.Empty == 0 || closed.labReport().Lost != 1 || closed.labReport().Taken != 3 || !closed.valid(reachKey(home, s.Way), &h.ledger, h.names) {
			t.Fatal(closed)
		}
		w = deckReload(t, w)
		if w.hub.stage(home, s.Way).occupied() {
			t.Fatal("reopened on reload")
		}
	}
}

func labPair(t *testing.T, w *World, ids []string, stage string) (*pilot, *pilot) {
	t.Helper()
	a := launchSurvey(t, w, ids[0], 0)
	b := launchSurvey(t, w, ids[1], 0)
	home, kind, tier := moveBand(8)[0], chemicalLab, 4
	if stage == "labMirror" {
		home, kind, tier = moveBand(9)[0], digitalLab, 6
	}
	h := &w.hub
	var s surveySite
	for range 128 {
		s = h.createSite(home, kind, tier, w.now())
		if len(s.contents(0)) > 1 {
			break
		}
	}
	if len(s.contents(0)) < 2 {
		t.Fatal("test requires notebook in forward bay")
	}
	h.setSite(s)
	if stage == "labProbe" {
		for _, p := range []*pilot{a, b} {
			w.shiftRealm(p, mouth{home, 0}, 2)
			p.Readings = []fixRecord{{Realm: home, ID: s.ID, Way: s.Way, Percent: 7830, Point: echoPosition(home, s.Way), Hits: 7, Rank: 3}}
		}
		steps(w, 6)
		return a, b
	}
	for _, p := range []*pilot{a, b} {
		w.shiftRealm(p, mouth{home, s.Way}, 3)
	}
	steps(w, 6)
	if stage != "labWatch" {
		beatSurvey(t, w, a)
	}
	for i, p := range []*pilot{a, b} {
		p.ship.HP = p.ship.MaxHP
		standAt(p, 0)
		e := p.grid.crate(0)
		p.ship.X, p.ship.Y, p.ship.Z = e.X+1.28+float64(i)*.45, e.Y+.46, e.Z+.02
	}
	return a, b
}

func TestLabEveryArchiveOnGrid(t *testing.T) {
	for _, tag := range []int{artifact, dataVault, derelict, blackout, chemicalLab, digitalLab} {
		w := New()
		now := justiceClock(w)
		home := moveBand(9)[0]
		p := launchSurvey(t, w, "column", 0)
		s := w.hub.createSite(home, tag, 7, *now)
		w.hub.setSite(s)
		w.shiftRealm(p, mouth{home, s.Way}, 1)
		steps(w, 6)
		z := p.grid
		if z.shelf == nil {
			t.Fatal("no shelf", tag)
		}
		for _, left := range []int{31, 15, 14, 10, 2, 0} {
			s.Caches &= left
			z.syncCrates(s)
			seen := map[string]int{}
			z.drawSpace(func(e Entity) { seen[e.ID]++ })
			for i := range s.maxCrates() {
				id := z.localID("archive-" + string(rune('0'+i)))
				visible := s.Caches&(1<<i) != 0
				if seen[id] > 1 || (seen[id] == 1) != visible || (z.objects[id] != nil) != visible || (z.crate(i) != nil) != visible {
					t.Fatal(tag, "grid membership", seen, id, s.Caches)
				}
			}
			if laboratory(tag) && seen[z.shelf.plant.ID] != 1 {
				t.Fatal("missing district")
			}
		}
		z.disperse()
		if z.shelf != nil || z.objects[z.localID("pilot-plant")] != nil {
			t.Fatal("orphan")
		}
	}
}

// A previously purchased wheel must remain tradable after removal of the
// direct supply quote. No player can still invoke the vendor action by hand.
func TestLabOrderEscrow(t *testing.T) {
	w := New()
	justiceClock(w)
	p, q := slotPilot(t, w, "glass", 0, 0), slotPilot(t, w, "pearl", 0, 0)
	p.Credits, q.Credits = 500000000, 500000000
	const price = 252502
	active := map[int]int64{}
	for k := 8522; k <= 8711; k++ {
		if k > 8527 && k < 8680 {
			continue
		}
		denyDeck(t, w, p, k, workRequest{Action: "dealer", Price: product(k).Price, Count: 1})
		if k == 8522 || k == 8527 || k == 8680 || k == 8711 {
			w.hub.Markets.account(p.ID).at(0).Kits.add(k, 2)
			v := doDeck(t, w, p, k, workRequest{Action: "ask", Price: price, Count: 1, Days: 7})
			if v.Vendor != 0 || v.Stock[k] != 1 {
				t.Fatal("seller", k, v.Stock)
			}
			for _, o := range v.Open {
				if o.Item == k {
					active[k] = o.ID
				}
			}
		}
	}
	if len(active) != 4 {
		t.Fatal("no order", active)
	}
	w = deckReload(t, w)
	p, q = w.registry[p.ID], w.registry[q.ID]
	for _, k := range []int{8522, 8527, 8680, 8711} {
		req := workRequest{Action: "takeAsk", Ticket: active[k], Count: 1, Price: price}
		v := doDeck(t, w, q, k, req)
		if v.Stock[k] != 1 || w.hub.Markets.account(p.ID).kits(0)[k] != 1 {
			t.Fatal("cargo escrow", k)
		}
		denyDeck(t, w, q, k, req)
	}
	for _, k := range []int{8519, 8520, 8521, 8679, 8712} {
		if product(k).Field {
			t.Fatal("supplier withdrawn", k)
		}
		acquire(t, w, q, k, 1)
	}
}
