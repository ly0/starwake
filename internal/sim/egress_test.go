package sim

import (
	"math"
	"testing"
)

// Replay each end of the actual cargo service and use the entire swept
// segment, including intervals between projected snapshots.
func TestPioneerClearFairways(t *testing.T) {
	var z sector
	var count, blocked, outer, bad, permitted, reachable int
	rangeTable := map[int]int{}
	nearest, furthest := math.Inf(1), 0.
	var worst [3]int
	for id, star := range geo.Stars {
		for way := range star.Ways {
			if !hasStation(id, way) {
				continue
			}
			z.info = SectorInfo{ID: id, Orbit: way}
			z.port = radialAnchor(id, way)
			z.port.Kind = "station"
			hub := axis3{z.port.X, z.port.Y, z.port.Z}
			var lines [][2]axis3
			for _, l := range sailings()[id] {
				if a := id + SectorCount*way; a != l.A && a != l.B {
					continue
				}
				var e Entity
				l.project(&z, passage{stage: sortFreight, total: l.Span[sortFreight]}, &e)
				a := axis3{e.X, e.Y, e.Z}
				l.project(&z, passage{stage: makeFast, total: l.Span[makeFast]}, &e)
				b := axis3{e.X, e.Y, e.Z}
				if math.Abs(a.sub(b).length()-6.7) > 1e-9 {
					t.Fatal("packet projection changed", a, b)
				}
				lines = append(lines, [2]axis3{a, b})
			}
			for i := 8; i < hullCount; i++ {
				p := pilot{grid: &z, Self: Self{Class: i}}
				p.ship.RimM = (codex.Hulls[i].RadiusMM + 999) / 1000
				pos := z.undockPoint(&p)
				count++
				apron := pos.sub(hub).length() - p.ship.rim()
				if berthRule(i, z.berth()) == "" {
					reachable++
				}
				if apron > 1+1e-8 {
					outer++
					if berthRule(i, z.berth()) == "" {
						permitted++
						rangeTable[int(math.Round(apron*100))]++
					}
				}
				furthest = max(furthest, apron)
				if apron < .01 || !inVolume(pos.x, pos.y, pos.z) || z.solid().occupied(pos, portLibrary().radius[i]+hullPadding) {
					bad++
				}
				for _, s := range lines {
					ab := s[1].sub(s[0])
					at := min(1., max(0., pos.sub(s[0]).dot(ab)/ab.dot(ab)))
					v := s[0].add(ab.mul(at))
					gap := pos.sub(v).length() - p.ship.rim() - portLibrary().traffic[2]
					if gap < nearest {
						nearest = gap
						worst = [3]int{id, way, i}
					}
					if gap < .06-1e-8 {
						blocked++
						break
					}
				}
			}
		}
	}
	t.Logf("undocks=%d blocked=%d invalid=%d outer=%d furthest=%.6f min=%.6f at %v", count, blocked, bad, outer, furthest, nearest, worst)
	t.Log("accessible", reachable, "outer", permitted, rangeTable)
	if blocked > 0 || bad > 0 || count != (hullCount-legacyShips)*15206 || permitted > 40 || furthest > 1.51 {
		t.Fail()
	}
}

// The owner needs the actual landing even when no neighbouring pilot
// requested a diversion. In particular a manual side remains a firm order.
func TestPioneerDropReceipt(t *testing.T) {
	z := &sector{info: SectorInfo{ID: 1}}
	gate := gateGrid(1, 33)
	if gate < 1 {
		t.Fatal("gate unavailable")
	}
	for i := range hullCount {
		p := &pilot{grid: z}
		p.ID = "offset"
		p.Level, p.Active = 1, i
		p.setStats()
		for _, order := range []struct{ km, lane int }{{0, 0}, {10, laneTraffic}, {15, laneOrigin}, {7, laneAbove}, {10, laneBelow}} {
			p.OrbitKM, p.Lane = order.km, order.lane
			p.voyage = transit{To: gate}
			hub := radialAnchor(1, gate)
			expected := p.destination(1, 0, &hub)
			seat, ok := z.chooseDrop(p)
			if !ok || (seat == nil) != (p.ship.RimM == 0) {
				t.Fatal(i, order, seat)
			}
			if seat == nil {
				continue
			}
			if seat.Pilot != p.ID || seat.ShiftM != 0 || seat.point() != expected {
				t.Fatal("false diversion", i, order, seat, expected)
			}
			d := expected.sub(axis3{hub.X, hub.Y, hub.Z}).length() - hub.rim() - p.ship.rim()
			want := float64(order.km)
			if want == 0 {
				want = gateDropKM
			}
			if math.Abs(d-want) > 1e-7 {
				t.Fatalf("range %d %+v %.8f %.8f", i, order, d, want)
			}
			p.Drop = seat
			if p.destination(1, 0, &hub) != seat.point() {
				t.Fatal("lost committed endpoint")
			}
			p.Drop = nil
		}
	}
}
