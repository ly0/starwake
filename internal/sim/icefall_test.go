package sim

import (
	"math"
	"testing"
)

func TestTerrainIceTile(t *testing.T) {
	checkReliefTile(t, iceField, 28.584, 6e-6)
}

func TestTerrainIceValleys(t *testing.T) {
	b, ok := bodyAt(0, 5)
	if !ok {
		t.Fatal("ice chart")
	}
	c := flightChart(b)
	if c.Terrain != 3 || c.liquid() {
		t.Fatal("ice surface")
	}
	for i, p := range c.Sites {
		if len(c.valleys[i]) != [3]int{0, 2, 2}[i] {
			t.Fatal("missing hanging valley", i)
		}
		low, high := math.Inf(1), math.Inf(-1)
		for j := 0; j < 360; j += 3 {
			e, n := math.Sincos(float64(j) * math.Pi / 180)
			h := func(d float64) float64 { a, _, _ := c.floor(p.At.offsetMeters(e*d, n*d, c.Radius)); return a }
			for _, d := range []float64{358, 1194, 2650, 7473, 11327, 11434, 11500} {
				if delta := math.Abs(h(d+.001) - h(d-.001)); !(delta < .03) {
					t.Fatal("ice district transition", i, j, d, delta)
				}
			}
			for d := 384.; d < 11327; d += 49 {
				v := h(d)
				low, high = min(low, v), max(high, v)
			}
		}
		if !(high-low > 510 && high <= 2690) {
			t.Fatal("ice relief", low, high)
		}
		t.Log("relief", i, low, high)
	}
	// Measure every bearing, including the distant ice core that once
	// left a 1,289 m circular cut in the summit within half a kilometre.
	for i, p := range c.Samples {
		drop, grade := 0., 0.
		for j := range 360 {
			e, n := math.Sincos(float64(j) * math.Pi / 180)
			last := p.H
			for d := 10.; d <= 560; d += 10 {
				a, _, _ := c.floor(p.At.offsetMeters(e*d, n*d, c.Radius))
				if d <= 30 && math.Abs(a-p.H) > 1e-6 {
					t.Fatal("buried core", i, d, a)
				}
				drop = max(drop, math.Abs(a-p.H))
				grade = max(grade, math.Abs(a-last)/10)
				last = a
			}
		}
		if !(drop < 515 && grade < 2.85) {
			t.Fatal("survey bowl", i, drop, grade)
		}
		t.Log("pool", i, "rise", drop, "steepest 10m sample", grade)
	}
}
