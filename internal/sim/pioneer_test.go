package sim

import (
	"math"
	"testing"
)

// Real player-issued orders on both sides. Exercise the new hull IDs,
// parcel IDs, physical berths, ownership bits and the persisted loadout
// together, including the crossings of every 32-bit page.
func TestPioneerCommission(t *testing.T) {
	w := New()
	now := justiceClock(w)
	seller := slotPilot(t, w, "yards", 1, 0)
	buyer := slotPilot(t, w, "ships", 1, 0)
	officer := slotPilot(t, w, "high", 0, 0)
	const purse = 2_000_000_000
	seller.Credits, buyer.Credits, officer.Credits = purse, purse, purse
	var paid, large, haulers int
	for i := legacyShips; i < hullCount; i++ {
		h, k := codex.Hulls[i], shipKey(i)
		if shipItem(k) != i || k < newShipKey || h.Price > parcelCeiling(k) {
			t.Fatal(i, k, h.Name)
		}
		if capital(i) {
			w.Command(officer.ID, Command{Op: "purchase", Item: i})
			if officer.owns(i) || officer.Credits != purse {
				t.Fatal("high security", i)
			}
			large++
		}
		if freighter(i) {
			haulers++
		}
		w.Command(seller.ID, Command{Op: "purchase", Item: i})
		if supercapital(i) {
			if seller.owns(i) || seller.Credits != purse-paid {
				t.Fatal("NPC supercapital order", i)
			}
			continue // Independent XL orders and persistence in TestCitadelCommission.
		}
		code := seller.Equipment.Ships[i]
		v, ok := parseEquipment(code)
		paid += h.Price
		if !ok || v.Hull != i || !seller.here(i) || !seller.validEquipment() || seller.Credits != purse-paid {
			t.Fatal("delivery", i, h.Name, seller.notices)
		}
		sale := tradeParcel(t, w, seller, specific("offer", k, 1, h.Price, 1, 0))
		if seller.owns(i) || sale.Result < 1 || len(sale.Offers) != 1 || sale.Offers[0].Code != code {
			t.Fatal("escrow", i)
		}
		tradeParcel(t, w, buyer, specific("accept", k, 1, h.Price, 1, sale.Result))
		if buyer.owns(i) || buyer.Credits != purse-paid {
			t.Fatal("escrow accepted", i)
		}
		tradeParcel(t, w, buyer, specific("launch", k, 1, 0, 1, sale.Result))
		if buyer.Equipment.Ships[i] != code || !buyer.owns(i) || !buyer.here(i) {
			t.Fatal("collection", i)
		}
		w.Command(buyer.ID, Command{Op: "board", Item: i})
		if buyer.Active != i || buyer.Class != i || buyer.ship.RimM <= 0 {
			t.Fatal("boarding", i, buyer.notices)
		}
		z := buyer.grid
		z.castOff(buyer, Command{Op: "castoff", Origin: 2, Item: 0, Target: z.port.ID})
		f := buyer.flightSpace()
		if buyer.Docked || buyer.Action != "castoff" || f.body.occupied(buyer.position(), f.radius) || f.body.cast(buyer.position(), buyer.departure.end.sub(buyer.position()), f.radius).hit() {
			t.Fatal("launch", i, buyer.notices)
		}
		z.dock(buyer)
		if (i-legacyShips)%32 == 31 || i == hullCount-1 || supercapital(i+1) {
			w = checkpointPress(t, w, now)
			seller, buyer, officer = w.registry[seller.ID], w.registry[buyer.ID], w.registry[officer.ID]
			if buyer.Active != i || !buyer.Docked || !buyer.validEquipment() {
				t.Fatal("restored", i)
			}
			for j := legacyShips; j <= i; j++ {
				if supercapital(j) {
					if buyer.owns(j) || seller.owns(j) {
						t.Fatal("NPC order issued supercapital", j)
					}
					continue
				}
				fit, ok := parseEquipment(buyer.Equipment.Ships[j])
				if !buyer.owns(j) || !buyer.here(j) || !ok || fit.Hull != j || seller.owns(j) {
					t.Fatal("lost ship", i, j)
				}
			}
		}
	}
	if large != 48 || haulers != 10 || viewParcel(t, w, seller, shipKey(hullCount-1), nil).Proceeds != paid {
		t.Fatal(large, haulers, paid)
	}
	tradeParcel(t, w, seller, specific("settle", shipKey(hullCount-1), 1, 0, 1, 0))
	if seller.Credits != purse {
		t.Fatal("settle", seller.Credits)
	}
	t.Log("fitted sales and embarked hulls at ordinary stations", hullCount-legacyShips-14, "credits", paid, "capitals", large, "freighters", haulers)
}

// Compare the analytic skip in the private cut-thrust forecast with the
// ordinary tick loop, including a pulse ending before contact, deflection,
// a second face and slow exponential decay after the final impact.
func TestPioneerLongCoast(t *testing.T) {
	sites := physicalExamples(t, New())
	var contacts, longest int
	for n, z := range sites {
		for _, id := range []int{0, 8, 53, 100, 131, 149, 161, 176, 193, 199} {
			p := &pilot{grid: z}
			p.Level, p.Active = 1, id
			p.setStats()
			f, d := p.flightSpace(), p.stats.Drive
			dir := axis3{1, .13 * float64(n%5), .07 * float64(n%7)}.direction()
			s := f.body
			from := s.center.sub(dir.mul(f.radius + max(10., s.model.reach+1)))
			point := vertexAt(s.model.faces[((31*id+7*n)*1777%s.model.count)*18:], s.model.unit)
			line := s.center.add(s.world(point)).sub(from)
			hit := s.cast(from, line.mul(1.2), f.radius)
			if !hit.hit() {
				t.Fatal("no contact in fixture", n, id)
			}
			contact := from.add(line.mul(hit.fraction * 1.2))
			dir = line.direction()
			for _, hot := range []int{0, 24} {
				v := dir.mul(d.cruise(hot > 0).limit * .90)
				start := contact.sub(dir.mul(math.Min(4, v.length()*d.cruise(false).tau*.62)))
				if f.body.occupied(start, f.radius) {
					t.Fatal("fixture", n, id)
				}
				got := f.forecast(start, v, d, hot)
				var expected coastStrike
				var length float64
				pos := start
				for tick := 1; ; tick++ {
					if tick > 30000 {
						t.Fatal("coast", id)
					}
					leg := f.step(pos, v, d.cruise(tick <= hot), axis3{})
					if leg.contacts != 0 {
						if expected.Until == 0 {
							expected.Until = tick
							expected.First = millimetres(leg.first)
						}
						if last := millimetres(leg.last); last != expected.First {
							expected.Last = last
						}
					}
					length += leg.travel
					pos, v = leg.pos, leg.v
					if v == (axis3{}) {
						if expected.Until > 0 {
							expected.End = millimetres(pos)
							expected.Distance = int(math.Round(length * 1e6))
							expected.Steps = tick
							contacts++
						}
						longest = max(longest, tick)
						break
					}
				}
				if expected != got {
					t.Fatal("manual coast", n, id, hot, expected, got)
				}
			}
		}
	}
	if contacts < 300 || longest < 300 {
		t.Fatal("fixture coverage", contacts, longest)
	}
	t.Log("coast contacts", contacts, "longest trajectory ticks", longest)
}

// Shift+X always requests a survey, including while docked. Verify a
// real read and a disallowed entry order from every commissionable type.
func TestPioneerOpenSurvey(t *testing.T) {
	w := New()
	justiceClock(w)
	p := slotPilot(t, w, "sounder", 1, 0)
	var tally [4]int
	for i, h := range codex.Hulls {
		if i != 0 {
			p.deliverHull(i)
			w.Command(p.ID, Command{Op: "board", Item: i})
		}
		if p.Active != i {
			t.Fatal("board", i, p.notices)
		}
		q := sounding(t, w, p, Command{}, true)
		want := 0
		switch h.Family {
		case "护卫舰", "截击舰", "勘探舰", "勘探护卫舰", "突击护卫舰", "后勤护卫舰", "隐秘行动舰", "潜袭舰":
			want = 3
		case "驱逐舰", "战术驱逐舰", "指挥驱逐舰", "拦截驱逐舰":
			want = 2
		case "巡洋舰", "后勤巡洋舰", "重型突击巡洋舰", "侦察巡洋舰", "重型拦截巡洋舰":
			want = 1
		}
		if q.Seats != want || q.Clearance == "" || (want == 0) != (q.Clearance == "此舰型无深渊通行资质") {
			t.Fatal(i, h.Family, want, q.Seats, q.Clearance)
		}
		tally[q.Seats]++
		p.grid.command(p, Command{Op: "undock"})
		if p.Docked {
			t.Fatal(i, "undock", p.notices)
		}
		steps(w, p.PortClock.Hold)
		q = sounding(t, w, p, Command{}, true)
		if q.Seats != want {
			t.Fatal(i, "flight seats", q.Seats)
		}
		x := sounding(t, w, p, Command{Mode: "abyss"}, false)
		p.grid.dock(p)
		if x.Status != q.Clearance {
			t.Fatal(i, h.Family, x.Status, q.Clearance)
		}
	}
	if tally != [4]int{137, 25, 17, 35} {
		t.Fatal(tally)
	}
	t.Log("admission", tally)
}
