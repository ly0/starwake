package sim

import (
	"encoding/json"
	"fmt"
	"testing"
)

func TestCompressionReach(t *testing.T) {
	covered := 0
	for _, k := range byBranch["millHead"] {
		a := product(k)
		from, to := -1, 0
		for _, item := range []int{ore, ice, upperAir, lunarFeed, rainbowStone} {
			if recipe, result := pressRecipe(item); recipe == a.Role {
				from, to = item, result
			}
		}
		if from < 0 {
			t.Fatal("missing raw material", k)
		}
		for _, hull := range a.Flight.Ships {
			covered++
			t.Run(fmt.Sprintf("%d-%d", k, hull), func(t *testing.T) {
				core, base := 7627, 144000
				switch hull {
				case 150:
					core, base = 7625, 83000
				case 151:
					core, base = 7623, 44000
				}
				w, p, _ := systemHull(t, hull)
				mountSystem(t, w, p, 0, core)
				mountSystem(t, w, p, 1, k)
				fuel, units, _ := p.systemBill(product(core), 0)
				supplyShip(t, p, fuel, units)
				systemsAway(t, w, p, -90, 77)
				q := systemsMate(t, w, p, "miner", 144, 10)
				ids := []string{p.ID, q.ID}
				r0 := fireDevice(t, w, p, launchDevice(p, 0))
				r := fireDevice(t, w, p, launchDevice(p, 1))
				c := requestFleet(q, "compress", ids...)
				c.Slot, c.Target, c.Mode, c.Charge, c.Pulse, c.RunID = 1, p.ID, "hold", from, 1, r.Key
				if !q.storeMined(from, 7) {
					t.Fatal("hold", from)
				}
				for level := 0; level <= 5; level++ {
					p.Institute.Points[fleetCompression] = courseThreshold(fleetCompression, level)
					q.Institute.Points[fleetCompression] = courseThreshold(fleetCompression, 5-level)
					limit := base * (10 + level) / 10
					if n := p.systemPrice(1, k, a).Reach; n != limit {
						t.Fatalf("level %d readout %v want %v", level, n, limit)
					}
					if band, ok := p.grid.instrumentBand(p, &q.ship, 1, k); !ok || band.Kind != "compress" || band.Optimal != float64(limit) || band.Limit != band.Optimal || band.Center {
						t.Fatal("instrument", level, band)
					}
					q.ship.X = p.ship.X + p.ship.rim() + q.ship.rim() + float64(limit)/1000
					q.ship.Y, q.ship.Z = p.ship.Y, p.ship.Z
					boundary := q.ship.X
					for _, offset := range []float64{.00025, 0} {
						q.ship.X = boundary + offset
						v := seeService(t, w, q, ids).Options
						if len(v) != 1 || v[0].Limit != limit || v[0].Key != r.Key || v[0].Pilot != p.ID || (v[0].Range <= limit) != (offset == 0) {
							t.Fatalf("service level %d limit %d dx %g %v", level, limit, offset, v)
						}
						before := q.Decks[q.Active]
						if offset == 0 {
							outdated := c
							outdated.RunID++
							w.Command(q.ID, outdated)
							if before != q.Decks[q.Active] {
								t.Fatal("obsolete service cycle")
							}
						}
						w.Command(q.ID, c)
						expected := level
						if offset == 0 {
							expected++
						} else if before != q.Decks[q.Active] {
							t.Fatal("cutoff bypass")
						}
						if q.minedUnits(to) != expected || q.minedUnits(from) != 7-expected || !q.validDecks() {
							t.Fatalf("level %d dx %g %v", level, offset, q.notices)
						}
					}
				}
				// A saved confirmation cannot lock in a longer radius or a stopped core.
				p.Institute.Points[fleetCompression] = 0
				w.Command(q.ID, c)
				q.ship.X = p.ship.X + 2
				r0.Cold = true
				if v := seeService(t, w, q, ids); len(v.Options) != 0 {
					t.Fatal("offline core advertised", v.Options)
				}
				w.Command(q.ID, c)
				if q.minedUnits(from) != 1 || q.minedUnits(to) != 6 {
					t.Fatal("stale authorization")
				}
				r0.Cold = false
				w.Command(q.ID, c)
				if q.minedUnits(from) != 0 || q.minedUnits(to) != 7 {
					t.Fatal("valid retry", q.notices)
				}
			})
		}
	}
	if covered != 27 {
		t.Fatal("expected all 27 compatible combinations", covered)
	}
}

func TestCompressionCourseAndLegacyPilot(t *testing.T) {
	w, p, _ := systemHull(t, 152)
	i := fleetCompression
	book := harbors.Courses[i].Item
	if book != 8107 || product(book).n("course") != i || product(book).n("pressRange") != 10 || courseThreshold(i, 5) != 1024000*studyScale {
		t.Fatal("course", book)
	}
	// Decode the previous width of both arrays, retaining existing skills verbatim.
	sample := p.Institute.copy()
	raw, err := json.Marshal(sample)
	if err != nil {
		t.Fatal(err)
	}
	var value map[string]json.RawMessage
	if err := json.Unmarshal(raw, &value); err != nil {
		t.Fatal(err)
	}
	value["points"], _ = json.Marshal(sample.Points[:i])
	value["injected"], _ = json.Marshal(sample.Injected[:i])
	raw, err = json.Marshal(value)
	if err != nil {
		t.Fatal(err)
	}
	var legacy faculty
	if err := json.Unmarshal(raw, &legacy); err != nil || !legacy.valid() || legacy.Injected[i] || legacy.Points[i] != 0 {
		t.Fatal("old pilot", err)
	}
	for n := 0; n < i; n++ {
		if sample.Points[n] != legacy.Points[n] || sample.Injected[n] != legacy.Injected[n] {
			t.Fatal("course migration", n)
		}
	}
	p.installFaculty(&legacy)
	p.Institute.Bank = 1100000
	p.Institute.Points[29] = courseThreshold(29, 2)
	denyDeck(t, w, p, book, workRequest{Action: "train", Course: i, Slot: 1})
	acquire(t, w, p, book, 1)
	doDeck(t, w, p, book, workRequest{Action: "inject", Course: i})
	denyDeck(t, w, p, book, workRequest{Action: "train", Course: i, Slot: 1})
	p.Institute.Points[29] = courseThreshold(29, 3)
	teachDeck(t, w, p, i, 5)
	if p2 := deckReload(t, w).registry[p.ID]; p2 == nil || p2.subject(i) != 5 || p2.Institute.Bank != 76000 || p2.millReach(product(7679)) != 216000 {
		t.Fatal("trained operator did not persist")
	}
}
