package sim

import (
	"encoding/json"
	"fmt"
	"math"
	"testing"
)

func closestOnSegment(start, end, p axis3) float64 {
	line := end.sub(start)
	f := max(0., min(1., p.sub(start).dot(line)/line.dot(line)))
	return start.add(line.mul(f)).sub(p).length()
}

func TestCompanionAddresses(t *testing.T) {
	var planets, moons, prior, skipped, candidates int
	minClear := math.Inf(1)
	for id, s := range geo.Stars {
		if s.Companion == nil {
			continue
		}
		first, last := s.Companion[0], s.Companion[1]
		a, b := waySpace(id, first), waySpace(id, last)
		host := -1
		for i := 5; i < s.Gates[0]; i++ {
			if s.Ways[i][2] == s.Ways[last][2] && s.Ways[i][3] == s.Ways[last][3] {
				host = i - 5
				break
			}
		}
		if host < 0 || s.bodyIndex(first) != host || s.bodyIndex(last) != host || exitAt(id, last) != -1 || !hasStation(id, last) {
			t.Fatal("invalid host", id, host)
		}
		if s.Ways[last][3] == 0 {
			planets++
		} else {
			moons++
		}
		for _, q := range s.Bodies {
			center := axis3{float64(q[0]), float64(q[1]), float64(q[2])}
			km := closestOnSegment(a, b, center) - float64(q[3])
			if km < 300 {
				t.Fatal("blocked station approach", id, km)
			}
			minClear = min(minClear, km)
		}
		for _, i := range s.Gates {
			if orbitAU(id, last, i) < 1.3 {
				t.Fatal("gate at companion", id, i)
			}
		}
		link := findLine(id+first*SectorCount, id+last*SectorCount)
		if link == nil || link.serial <= 16206 || link.Span[outboundLeg] != timetableTicks(id, first, last, carrierHull) {
			t.Fatal("missing shuttle", id)
		}
		// Each pre-existing midcourse mark is a point on a chord between
		// grid origins. Outside the exclusion ball, an entire chord is safe.
		// Inside it, explicitly check every old drive tick in either direction.
		for j := 1; j < last; j++ {
			for i := 0; i < j; i++ {
				start, end := gridOrigin(id, i), gridOrigin(id, j)
				if closestOnSegment(start, end, b) > midPadding+1 {
					skipped++
					continue
				}
				// Only founding drives could have recorded a mark before
				// the companion ports were added.
				for hull := range legacyShips {
					n := timetableTicks(id, i, j, hull)
					for step := 1; step < n; step++ {
						candidates++
						f := transitFraction(id, i, j, hull, n, float64(step)/float64(n))
						at := start.add(end.sub(start).mul(f))
						if at.sub(b).length() > midPadding+1 {
							continue
						}
						// Re-read with the saved address decoder, including exact half ticks.
						m, ok := readMidpoint(id, encodeMidpoint(i, j, hull, step, n))
						if !ok {
							t.Fatal("decoder", id, i, j, hull, step)
						}
						if m.point.sub(b).length() >= midPadding {
							continue
						}
						oldClear := true
						for w := 0; w < last; w++ {
							if m.point.sub(waySpace(id, w)).length() < midPadding {
								oldClear = false
								break
							}
						}
						if oldClear {
							t.Fatal("lost former bookmark", id, i, j, hull, step)
						}
						prior++
					}
				}
			}
		}
	}
	if moons != 280 || planets != 168 {
		t.Fatal(planets, moons)
	}
	t.Logf("%d planets, %d moons; surface clearance %.3f km, excluded %d chords, checked %d ticks (%d already invalid)", planets, moons, minClear, skipped, candidates, prior)
}

// A common parent must not merge grids, inventories or flight orders.
func TestCompanionTransfers(t *testing.T) {
	w := New()
	n := 0
	for id, s := range geo.Stars {
		if s.Companion == nil {
			continue
		}
		from, to := s.Companion[0], s.Companion[1]
		pilotID := fmt.Sprintf("Ice%04d", id)
		p := join(t, w, pilotID, id)
		dockAt(t, w, p, from)
		src := p.grid
		p.adjust(ice, 2)
		w.Command(p.ID, Command{Op: "warehouse", Mode: "deposit", Item: ice, Value: 2})
		check := func(way, want int) {
			t.Helper()
			var market struct {
				Sector int
				Vault  inventory
			}
			if err := json.Unmarshal(w.Details(p.ID, Command{Mode: "exchange", Item: ice}), &market); err != nil {
				t.Fatal(err)
			}
			if !p.Docked || market.Vault[ice] != want || market.Sector != id+way*SectorCount || p.berth() != market.Sector || !((way == 0 && p.grid.gate.Kind == "beacon") || (way > 0 && p.grid.gate.Kind == "ferry")) || p.grid.port.Kind != "station" {
				t.Fatal("independence", id, way, want, market.Sector, market.Vault[ice], p.grid.gate.Kind, p.grid.port.Kind)
			}
		}
		check(from, 2)
		dockAt(t, w, p, to)
		if p.grid == src {
			t.Fatal("same grid", id)
		}
		check(to, 0)
		raw := w.Leave(p.ID)
		if err := w.Join(pilotID, pilotID, -1, raw); err != nil {
			t.Fatal(err)
		}
		p = w.registry[pilotID]
		check(to, 0)
		dockAt(t, w, p, from)
		check(from, 2)
		w.Leave(p.ID)
		n++
	}
	if n != 448 {
		t.Fatal(n)
	}
	t.Logf("%d station pairs with both directions docked and save restored", n)
}
