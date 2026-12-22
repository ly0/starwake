package sim

import (
	"math"
	"testing"
)

func TestTerrainVolcanicTile(t *testing.T) {
	checkReliefTile(t, craterField, 14.084, 4e-6)
}
func TestTerrainRift(t *testing.T) {
	body, ok := bodyAt(0, 10)
	if !ok {
		t.Fatal("no rift")
	}
	c := flightChart(body)
	if !c.liquid() || c.Terrain != 2 {
		t.Fatal("not a volcanic terrain")
	}
	for i, site := range c.Sites {
		if len(c.valleys[i]) != [3]int{0, 2, 2}[i] {
			t.Fatal("survey branches", i)
		}
		lo, hi, steps := math.Inf(1), math.Inf(-1), 0
		for deg := 0; deg < 360; deg += 2 {
			e, n := math.Sincos(float64(deg) * math.Pi / 180)
			at := func(d float64) globePoint { return site.At.offsetMeters(d*e, d*n, c.Radius) }
			h := func(d float64) float64 { return c.relief(at(d).up().mul(c.Radius)) }
			for _, r := range []float64{348, 370, 373, 822, 2650, 7494, 11285, 11434, 11500} {
				if x := math.Abs(h(r-.001) - h(r+.001)); !(x < .023) {
					t.Fatalf("join %d %d %.0f: %g", i, deg, r, x)
				}
			}
			for r := 373.; r < 11285; r += 26 {
				v := h(r)
				lo, hi = min(lo, v), max(hi, v)
				if v < -4 {
					steps++
				}
			}
		}
		if steps < 35 || hi-lo < 640 || hi > 2690 {
			t.Fatal("missing floor or rim", i, steps, lo, hi)
		}
		t.Log("site", i, "range", lo, hi, "hot", steps)
	}
	// A lake has the same surface height as the sea but never the same
	// radio warning. The flight line is sampled on either side of the rim.
	blocked := 0
	for d := 860.; d <= 1920; d += 10 {
		e, n := math.Sincos(262 * math.Pi / 180)
		at := c.Sites[1].At.offsetMeters(e*d, n*d, c.Radius)
		if c.relief(at.up().mul(c.Radius)) >= -2 {
			continue
		}
		q := c.surveyLanding(at, 0)
		if q.Block != "高温熔岩" || q.Ceiling < 0 {
			t.Fatalf("unprotected lake %.0f %+v", d, q)
		}
		blocked++
	}
	if blocked < 70 {
		t.Fatal("missing connected reach", blocked)
	}
	t.Log("refused", blocked)
}
