package sim

import (
	"math"
	"testing"
)

func TestConvoyCorridors(t *testing.T) {
	w := New()
	bends, failed := 0, 0
	longest := 0.
	for id := range w.sectors {
		z := &w.sectors[id]
		z.init()
		c := &escortRoute{crossing: crossing{Path: append([]waypoint(nil), codex.ConvoyPath...)}}
		if !z.plotConvoy(c) {
			failed++
			if failed < 7 {
				t.Log(id, "blocked")
			}
			continue
		}
		longest = math.Max(longest, c.length)
		s := z.solid()
		last := c.Path[0].point()
		for _, q := range c.Path[1:] {
			step := func(point axis3) {
				if s.cast(last, point.sub(last), padKM).hit() || s.occupied(point, padKM) {
					t.Fatalf("%d obstructed %v -> %v", id, last, point)
				}
				last = point
			}
			if v := q.Via; v != ([3]float64{}) {
				step(axis3{v[0], v[1], v[2]})
				bends++
			}
			step(q.point())
		}
		if c.Path[0].point() != last {
			t.Fatal("not home", id)
		}
	}
	t.Log(len(w.sectors), "home ports", bends, "turns, longest km", longest, "failures", failed)
	if failed > 0 {
		t.Fatal("missing routes", failed)
	}
}
