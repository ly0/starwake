package sim

import (
	"encoding/json"
	"fmt"
	"math"
	"testing"
)

func TestHullTraitMedevac(t *testing.T) {
	for h := 180; h <= 185; h++ {
		t.Run(fmt.Sprint(h), func(t *testing.T) {
			w, p, _ := systemHull(t, h)
			mountSystem(t, w, p, 0, 7621)
			supplyShip(t, p, 7689, 250)
			airframe(t, w, p, 6701, 1)
			airframe(t, w, p, patrolOne(), 1)
			systemsAway(t, w, p, -12, 60)
			q := systemsMate(t, w, p, "rescue", 156, 4)
			fireDevice(t, w, p, launchDevice(p, 0))
			targetDevice(t, w, p, &q.ship)
			r := airOrder(t, w, p, Command{Mode: "launch", Slot: 1}, true)
			want, life := 90, 1.25
			if h == 185 {
				want, life = 330, 13.75
			}
			u := r.Crew[0]
			if u.Profile.Mend != want || u.Profile.Body != life || u.Profile.Shield != life || !r.Crew[1].Profile.Silenced || r.Crew[1].Profile.Volley != 0 {
				t.Fatal("wrong profile", u.Profile, r.Crew[1].Profile)
			}
			q.Hull -= 1000
			before := q.Hull
			airOrder(t, w, p, Command{Mode: "work", Slot: 1, Target: q.ID}, true)
			for step := 0; step < 80 && q.Hull == before; step++ {
				steps(w, 1)
			}
			if q.Hull-before != want {
				t.Fatal("mend", q.Hull-before, want, p.notices)
			}
			if h != 185 {
				return
			}
			// At 13.75x durability 55 points of incoming damage cost 4 raw HP.
			craft := p.unit(1)
			shield := craft.Shield
			for range 55 {
				p.grid.breakWing(p, craft, p.air[1], 1, &q.ship, "pulse")
			}
			if shield-craft.Shield != 4 || craft.Wear != 0 {
				t.Fatal("health", shield, craft.Shield, craft.Wear)
			}
		})
	}
}

func TestHullTraitWear(t *testing.T) {
	// Shield HP bonuses should not reduce the unprotected armor damage.
	var u airUnit
	if v := u.incoming(25, 10, 1, 2, 1); v != 15 || u.Wear != 0 {
		t.Fatal("spill", v, u.Wear)
	}
	if v := u.incoming(1, 1, 1, 2, 1); v != 0 || u.Wear != .5 {
		t.Fatal(v, u.Wear)
	}
	if v := u.incoming(4, 1, 1, 2, 1); v != 4 || u.Wear != 0 {
		t.Fatal("split", v, u.Wear)
	}
	w, p, _ := systemHull(t, 185)
	airframe(t, w, p, 6701, 1)
	crew := p.unit(1)
	crew.Wear = .812345
	w = deckReload(t, w)
	p = w.registry[p.ID]
	if p.unit(1).Wear != .812345 {
		t.Fatal("lost wear on restore")
	}
	denyDeck(t, w, p, 6701, workRequest{Action: "bayOut", Node: 1})
	doDeck(t, w, p, 6701, workRequest{Action: "bayRepair", Node: 1})
	if p.unit(1).Wear != 0 {
		t.Fatal("repair")
	}
	doDeck(t, w, p, 6701, workRequest{Action: "bayOut", Node: 1})
}

func TestHullTraitCarrier(t *testing.T) {
	for h := 172; h <= 179; h++ {
		t.Run(fmt.Sprint(h), func(t *testing.T) {
			w, p, _ := systemHull(t, h)
			mountSystem(t, w, p, 8, 7633)
			var b systemsBoard
			if err := json.Unmarshal(p.grid.readSystems(p, "", w.now()), &b); err != nil || len(b.Slots) != 1 {
				t.Fatal(err, b)
			}
			x := b.Slots[0]
			_, capacity := p.conduitSeat()
			wantRiders, wantTicks, wantSeats := 50, 50, 30
			if h >= 176 {
				wantRiders, wantTicks, wantSeats = 60, 38, 60
			}
			if x.Riders != wantRiders || x.Capitals != 4 || x.Steps != wantTicks || x.Delay != x.Steps || capacity != wantSeats {
				t.Fatal("capacity", x, capacity)
			}
			if h >= 176 {
				p.Institute.Points[274] = courseThreshold(274, 2)
				p.Institute.Points[270+h-176] = courseThreshold(270+h-176, 3)
				_, seats := p.conduitSeat()
				if seats != 48 || p.systemLength(product(7633)) != 45 || p.jumpQuota(product(7633)) != [2]int{60, 4} {
					t.Fatal("partial", seats)
				}
			}
		})
	}
}

func TestHullTraitCost(t *testing.T) {
	_, p, _ := systemHull(t, 150)
	for _, test := range []struct {
		h, id   int
		cpu, pg float64
	}{
		{151, 7674, 50, 10}, {150, 7674, 50, 100}, {180, 7672, 25, 100}, {185, 7675, 25, 100}, {184, 7640, 40, 15000}, {182, 7640, 40, 150000},
	} {
		v := fittedShip{Hull: test.h}
		a := product(test.id)
		var rack meterRack
		rack[(a.n("rack")-1)*8] = a.ID
		use, why := v.inspectSlots(p.Ranks, p.mind, p, rack)
		if why != "" || math.Abs(use.UsedCPU-test.cpu) > .0001 || math.Abs(use.UsedPG-test.pg) > .0001 {
			t.Errorf("%d %d %v %v %s", test.h, test.id, use.UsedCPU, use.UsedPG, why)
		}
	}
}

func TestHullTraitIndustry(t *testing.T) {
	for h := 150; h <= 155; h++ {
		t.Run(fmt.Sprint(h), func(t *testing.T) {
			_, p, _ := systemHull(t, h)
			// Each of these is a real primary I device on the relevant hull.
			item, fuel := 7627, 563
			if h == 150 {
				item, fuel = 7625, 141
			}
			if h == 151 {
				item, fuel = 7623, 94
			}
			_, n, _ := p.systemBill(product(item), 0)
			if n != fuel {
				t.Fatal("fuel", h, n, fuel)
			}
			if best, fall := p.relayBands(product(7639)); best != 45000 || fall != 12000 {
				t.Fatal(best, fall)
			}
			a, b, c := p.droneWork(product(6591)), p.grid.workCurve(p, product(6586)), p.wingOutput(product(patrolOne()))
			s := p.trainedHold(h)
			o := p.deckCapacity(h, miningStore)
			for _, id := range []int{268, 269} {
				p.Institute.Points[id] = 0
			}
			p.setStats()
			if h <= 151 {
				if s != adjusted(p.trainedHold(h), 1.25) || o != adjusted(p.deckCapacity(h, miningStore), 1.25) {
					t.Fatal("holds", s, o)
				}
			} else if s != p.trainedHold(h) || o != p.deckCapacity(h, miningStore) {
				t.Fatal("leaked hold")
			}
			if a <= p.droneWork(product(6591)) || b.Total >= p.grid.workCurve(p, product(6586)).Total || c <= p.wingOutput(product(patrolOne())) {
				t.Fatal(a, b, c)
			}
		})
	}
}
func TestHullTraitResistanceAndAid(t *testing.T) {
	for _, tc := range []struct {
		h, id, expected int
		shield, armor   float64
	}{
		{180, 7640, 913, 0, 20}, {181, 7637, adjusted(int(product(7637).factor("shieldBonus")), 1.375), 0, 0}, {182, 7638, adjusted(int(product(7638).factor("armorDamageAmount")), 1.375), 0, 0},
		{183, 7642, 1250, 20, 0}, {184, 7638, adjusted(int(product(7638).factor("armorDamageAmount")), 1.25), 0, 0}, {185, 7639, 1200, 20, 0},
	} {
		_, p, _ := systemHull(t, tc.h)
		x := p.systemPrice(1, tc.id, product(tc.id))
		if x.Gain != tc.expected {
			t.Errorf("%d aid got %d want %d", tc.h, x.Gain, tc.expected)
		}
		if tc.h == 181 || tc.h == 182 || tc.h == 184 {
			if p.systemLength(product(7640)) != 57 {
				t.Fatal("cycle", tc.h, p.systemLength(product(7640)))
			}
		}
		a := p.stats.Equipment
		if a.ShieldResistance != tc.shield || a.HullResistance != tc.armor {
			t.Errorf("resistance %d %+v", tc.h, a)
		}
		if tc.shield > 0 || tc.armor > 0 {
			if tc.armor > 0 {
				p.Shield = 0
			}
			if cost := p.reducedHit(1000); cost != 800 {
				t.Fatal("resistance applied more than once", tc.h, cost)
			}
			p.stats.Equipment = nil
			if cost := p.reducedHit(1000); cost != 800 {
				t.Fatal("base fit", tc.h, cost)
			}
		}
	}
}
func TestHullTraitSortieProfiles(t *testing.T) {
	var count int
	for h := range harbors.Systems.Traits {
		_, p, _ := systemHull(t, h)
		for i := range harbors.Articles {
			v := &harbors.Articles[i]
			if v.Group != "drone" {
				continue
			}
			curve := p.grid.workCurve(p, v)
			q := p.grid.wingProfile(p, &airUnit{Model: v.ID, Count: 1}, v, curve)
			if !(q.Body >= 1 && q.Shield >= 1 && q.Speed >= 0 && q.Body < 16 && q.Shield < 16) || v.n("bay") == 1 && (q.Body != 1 || q.Shield != 1 || q.Speed != v.Stats["speed"] || q.Force > 1) {
				t.Fatalf("%d %d invalid profile %+v", h, v.ID, q)
			}
			if h == 177 && v.ID == 6789 {
				if q.Force != 1.5 || q.Shield != 2 || q.Body != 1 || curve.Effect != 12 || math.Abs(q.Speed-715*1.25*1.5) > .01 {
					t.Fatal("snare", q, curve)
				}
			}
			count++
		}
	}
	if count != 26*239 {
		t.Fatal("coverage", count)
	}
}
func TestHullTraitStack(t *testing.T) {
	_, p, _ := systemHull(t, 190)
	v := product(6747)
	p.Institute.Points[273] = 0
	p.Institute.Points[270] = 0
	base := p.wingOutput(v)
	p.Institute.Points[273] = courseThreshold(273, 3)
	p.Institute.Points[270] = courseThreshold(270, 5)
	if got := p.wingOutput(v) / base; math.Abs(got-1.25*1.15) > 1e-9 {
		t.Fatal(got)
	}
	if p.wingTrait(v, "fighterExpansion") != 1.25 || p.wingTrait(v, "fighterBlast") != .75 {
		t.Fatal("application")
	}
}

func TestHullTraitReceivingShip(t *testing.T) {
	w, p, _ := systemHull(t, 185)
	p.Institute.Points[272] = courseThreshold(272, 3)
	mountSystem(t, w, p, 0, 7639)
	systemsAway(t, w, p, -20, 60)
	q := systemsMate(t, w, p, "medbay", 156, 6)
	z := p.grid
	q.Shield = 1
	q.regenDelay = 1000
	view := func() systemReadout {
		var r systemsBoard
		if err := json.Unmarshal(z.readSystems(p, q.ID, w.now()), &r); err != nil || len(r.Slots) != 1 {
			t.Fatal(err, r)
		}
		return r.Slots[0]
	}
	if x := view(); x.Gain != 1104 || x.Service != nil {
		t.Fatal("before lock", x)
	}
	targetDevice(t, w, p, &q.ship)
	x := view()
	if x.Service == nil || x.Service.Range != 1 || x.Service.Applied != q.localHealth(1104, shieldBand) {
		t.Fatal("projection", x.Service)
	}
	before := q.Shield
	cmd := launchDevice(p, 0)
	cmd.Target = q.ID
	cmd.Mode = z.assistanceRisk(p, q, w.now())
	fireDevice(t, w, p, cmd)
	if q.Shield-before != x.Service.Applied {
		t.Fatal("delivery", x.Service, q.Shield-before)
	}
	t.Log("shield", x.Gain, x.Service.Delivered, q.Shield-before)
	q.Shield = q.MaxShield - 2
	if x := view().Service; x == nil || x.Applied != 2 || x.Delivered <= 2 {
		t.Fatal("cap", x)
	}
	q.Shield = 1
	q.ship.X = p.ship.X + 21 + float64(p.ship.RimM+q.ship.RimM)*.001
	q.ship.Y, q.ship.Z = p.ship.Y, p.ship.Z
	if x := view().Service; x == nil || math.Abs(x.Range-.5) > 1e-6 || x.Applied != q.localHealth(552, shieldBand) {
		t.Fatal("falloff", x)
	}
	q.controller().snare = 50
	if x := view().Service; x == nil || x.Applied != q.localHealth(276, shieldBand) {
		t.Fatal("penalty", x)
	}
	q.ship.X = p.ship.X + 60 + float64(p.ship.RimM+q.ship.RimM)*.001
	if x := view().Service; x == nil || x.Range != 0 || x.Applied != 0 {
		t.Fatal("outside", x)
	}
}

func TestHullTraitSalvagedMiner(t *testing.T) {
	for h := 150; h <= 151; h++ {
		w, p, clock := systemHull(t, h)
		systemsAway(t, w, p, -24, 34)
		load := p.deckCapacity(h, miningStore)
		if load <= deckLimit(h, miningStore) {
			t.Fatal("untrained capacity")
		}
		p.setDeck(h, &shipDeck{Ore: [4]int{load}})
		v := unpilot(t, w, p)
		w = checkpointPress(t, w, clock)
		p = w.registry[p.ID]
		v = p.grid.vacant[v.Body.ID]
		if v == nil || v.Hold.Deck.Ore[0] != load {
			t.Fatal("cargo missing after ejection")
		}
		*clock += 11
		p.Institute.Points[268] = courseThreshold(268, 4)
		w.Command(p.ID, enterOrder(p, v))
		if !p.inCapsule() || p.owns(h) || p.grid.vacant[v.Body.ID] != v || v.Hold.Deck.Ore[0] != load {
			t.Fatal("too much cargo was adopted or lost")
		}
		p.Institute.Points[268] = courseThreshold(268, 5)
		w.Command(p.ID, enterOrder(p, v))
		if p.Active != h || !p.owns(h) || p.Decks[h].Ore[0] != load || p.grid.vacant[v.Body.ID] != nil {
			t.Fatal(p.notices)
		}
	}
}

func TestHullTraitMicroPassengers(t *testing.T) {
	for _, h := range []int{172, 176} {
		w, p, clock := systemHull(t, h)
		systemsAway(t, w, p, -60, 65)
		wave := systemRun{party: []string{p.ID}}
		var group []*pilot
		for i := 0; i < 68; i++ {
			hull := 8
			if i >= 62 {
				hull = 156
			}
			if i == 67 {
				hull = 192
			}
			q := systemsMate(t, w, p, fmt.Sprintf("jump-%02d", i), hull, 1+.1*float64(i))
			wave.party = append(wave.party, q.ID)
			group = append(group, q)
		}
		p.grid.completeLeap(p, product(7633), &wave, *clock)
		for i, q := range group {
			want := i < 50 || i < 60 && h == 176 || i >= 62 && i < 66
			if jumped := q.ship.X > 0; jumped != want {
				t.Fatalf("%d position %d hull %d moved=%t want=%t", h, i, q.Active, jumped, want)
			}
		}
	}
}
func TestHullTraitSkillEffects(t *testing.T) {
	_, p, _ := systemHull(t, 178)
	// Only the thruster's added speed, not the cruising speed, is amplified.
	if p.flightPace(product(6788), 3) != 4 || p.flightPace(product(6792), 3) != 3 {
		t.Fatal("rush")
	}
	for h, device := range map[int]int{186: 7670, 187: 7669, 188: 7668, 189: 7671} {
		_, q, _ := systemHull(t, h)
		a := product(device)
		if got, want := q.systemLength(a), systemSteps(adjusted(a.n("cycleMS"), .75*.75)); got != want {
			t.Fatal(h, got, want)
		}
	}
}
