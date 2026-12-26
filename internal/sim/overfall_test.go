package sim

import (
	"encoding/json"
	"math"
	"os"
	"testing"
)

func (c *descentChart) springPoint(d, x float64) globePoint {
	s := c.Spring
	a, b := s.Axis[0], s.Axis[1]
	return c.Sites[s.Site].At.offsetMeters(s.Mouth[0]+(d+s.Lip)*a+x*b, s.Mouth[1]+(d+s.Lip)*b-x*a, c.Radius)
}
func springChart(t *testing.T) *descentChart {
	t.Helper()
	body, ok := bodyAt(1, 6)
	if !ok {
		t.Fatal("no valley")
	}
	c := flightChart(body)
	if c.Spring == nil || c.Spring.Speed <= 0 || c.Gravity <= 0 {
		t.Fatal("missing spring")
	}
	return c
}
func TestTerrainOverfall(t *testing.T) {
	c := springChart(t)
	s := c.Spring
	raw := *c
	raw.Spring = nil
	dry, wet, protected := 0, 0, 0
	high := 0.
	for d := -112.; d <= 245; d += .81 {
		for x := -138.; x <= 138; x += 1.81 {
			p := c.springPoint(d, x).up().mul(c.Radius)
			h, w := c.reliefWater(p)
			old, water := raw.reliefWater(p)
			if math.IsNaN(h+w) || w < 0 || w > 250 || math.Abs(h-old) > 280 {
				t.Fatal("range", d, x, h, w, old, water)
			}
			if math.Abs(x) > 110 || d < -85 || d > 217 {
				if h != old || w != water {
					t.Fatal("out of basin", d, x, h, w, old, water)
				}
				protected++
			}
			if h < w && w > 1 {
				wet++
				if d < -3 || d > 130 || w-h > 6 {
					t.Fatal("unexpected wet surface", d, x, h, w)
				}
			} else {
				dry++
			}
			high = max(high, math.Abs(h-old))
		}
	}
	if protected < 10000 || dry < 20000 || wet < 1000 {
		t.Fatal("counts", protected, dry, wet)
	}
	last := s.Rise - .02
	minDepth := math.Inf(1)
	for i := 0; i <= 600; i++ {
		d := float64(i) * .2
		x := 6.4 + coastBlend(d/42)*(7.72*math.Sin(d*.074)-5.2*math.Sin(d*.032))
		p := c.springPoint(d, x)
		h, level, _ := c.floor(p)
		if level < last || h > level-.91 {
			t.Fatal("interrupted headwater", d, x, h, level, last)
		}
		minDepth = min(minDepth, level-h)
		last = level
	}
	// The stream crosses the rim in free flight. No elevated solid or
	// wet plane should remain under the sheet or obstruct a pilot below.
	impact := math.Sqrt(2*s.Rise/c.Gravity) * s.Speed
	clearance := math.Inf(1)
	for i := -10; i <= 10; i++ {
		for j := 2; j <= 100; j++ {
			a := float64(j) / 100
			p := c.springPoint(-a*impact, 6.4+float64(i))
			h, w := c.reliefWater(p.up().mul(c.Radius))
			gap := s.Rise*(1-a*a) - h
			if gap < 0 || a > .16 && w != 0 || a == 1 && h > -3 {
				t.Fatal("plume", i, j, h, w, gap)
			}
			clearance = min(clearance, gap)
		}
	}
	for _, set := range [][]fieldPoint{c.Sites[:], c.Samples[:]} {
		for _, spot := range set {
			a, h, _ := c.floor(spot.At)
			b, w, _ := raw.floor(spot.At)
			if a != b || h != w {
				t.Fatal("pad or survey moved", spot, a, b, h, w)
			}
		}
	}
	t.Log("dry", dry, "wet", wet, "margin", protected, "relief", high, "depth", minDepth, "throw", impact, "gap", clearance)
}
func exportOverfall(t *testing.T, path string) {
	t.Helper()
	c := springChart(t)
	var rows []any
	for d := -88.; d < 224; d += 1.8 {
		for x := -112.; x < 114; x += 3.1 {
			at := c.springPoint(d, x)
			h, w := c.reliefWater(at.up().mul(c.Radius))
			_, level, _ := c.floor(at)
			rows = append(rows, []any{at, h, w, level})
		}
	}
	data, err := json.Marshal([]any{c, rows})
	if err != nil {
		t.Fatal(err)
	}
	if err = os.WriteFile(path, data, 0600); err != nil {
		t.Fatal(err)
	}
}
