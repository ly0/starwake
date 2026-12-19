package sim

import (
	"math"
	"testing"
)

func TestApproachEnvelopes(t *testing.T) {
	w := New()
	regions := map[int][2]float64{}
	pads := 0
	locations := 0
	migrated := 0
	for id, a := range geo.Stars {
		home := &w.sectors[id]
		home.init()
		if id == geo.Regions[a.Region].Capital {
			regions[a.Region] = [2]float64{home.port.X, home.port.Y}
		}
		for i := range a.Ways {
			if i >= 1 && i < 5 {
				continue
			}
			z := home.arrival(i)
			if i > 0 {
				home.outer[i-1] = nil
			}
			if dest := exitAt(id, i); dest >= 0 {
				if z.gate.Kind != "gate" || z.port.Kind != "" || z.gateFor(dest) == nil || len(z.rocks) != 0 {
					t.Fatal("not isolated", id, i)
				}
				pads++
				continue
			}
			locations++
			fixtures := []*Entity{&z.port, &z.gate}
			for j := range z.rocks {
				fixtures = append(fixtures, &z.rocks[j].Entity)
			}
			for j, e := range fixtures {
				if d := math.Hypot(e.X, e.Y); d < 5 || d > 34 {
					t.Fatalf("bad grid radius %d %d %s %.4f", id, i, e.ID, d)
				}
				if e.Kind == "gate" {
					t.Fatal("local gate leaked into a station", id, i)
				}
				for _, q := range fixtures[:j] {
					if d := distance(q, e); d < 5 {
						t.Fatalf("in %d %d: %s and %s %.4f", id, i, q.ID, e.ID, d)
					}
				}
			}
		}
		// Enumerate the real prior port order independently of migration code.
		var berths []int
		for role := 2; role <= 6; role++ {
			if idx := roleIndex(id, role); idx > 0 && idx < a.Gates[0] {
				berths = append(berths, idx)
			}
		}
		seq := map[int]int{}
		for j, dest := range a.Links {
			old := 0
			if j >= 3 {
				old = berths[(j-3)%len(berths)]
			}
			x, y := -11.1, 21.45
			if j > 0 {
				pos := priorLanes[seq[old]]
				x, y = pos[0], pos[1]
				seq[old]++
			}
			e := Entity{X: x + 1.92, Y: y - .56}
			if d, ok := legacyGate(id, old, &e); !ok || d != dest {
				t.Fatal("migration", id, old, d, dest)
			}
			migrated++
		}
	}
	for i, u := range regions {
		for j, v := range regions {
			if j != i && u == v {
				t.Fatal("identical capital", i, j)
			}
		}
	}
	if pads != 11088 || migrated != pads || len(regions) != 16 {
		t.Fatal(pads, migrated, len(regions))
	}
	t.Logf("%d civic and planetary locations, %d gates, %d former receiver coordinates migrated", locations, pads, migrated)
}
func TestApproachLegacyBerth(t *testing.T) {
	w := New()
	for _, id := range []int{1, 3, 213, 2748} {
		for i := range geo.Stars[id].Ways {
			if !hasStation(id, i) {
				continue
			}
			s := profile{Version: 1, Level: 1, Sector: id, Orbit: i, X: -7, Y: 5, Hull: 100, Docked: true}
			if err := w.Join("traveler", "归航人", 0, s.encode()); err != nil {
				t.Fatal(err)
			}
			p := w.registry["traveler"]
			if p.grid.info.ID != id || p.grid.info.Orbit != i || distance(&p.ship, &p.grid.port) != 0 || !p.Docked {
				t.Fatal(id, i, p.ship)
			}
			w.Leave(p.ID)
		}
	}
}
