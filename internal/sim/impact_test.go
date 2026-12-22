package sim

import (
	"math"
	"testing"
)

func TestTerrainPolarTile(t *testing.T) {
	checkReliefTile(t, polarField, 24.082, 6e-6)
}

func TestTerrainEjecta(t *testing.T) {
	body, ok := bodyAt(0, 2)
	if !ok {
		t.Fatal("missing mare")
	}
	c := flightChart(body)
	if c.Terrain != 4 || c.liquid() {
		t.Fatal("expected a dry moon")
	}
	sites, rocks, highs, lips := 0, 0, 0, 0
	for i, pad := range c.Sites {
		var top, low = math.Inf(-1), math.Inf(1)
		for deg := 0; deg < 360; deg += 3 {
			s, co := math.Sincos((float64(deg) + .173) * math.Pi / 180)
			at := func(d float64) globePoint { return pad.At.offsetMeters(s*d, co*d, c.Radius) }
			height := func(d float64) float64 {
				p := at(d).up().mul(c.Radius)
				return c.relief(p)
			}
			for d := 305.; d <= 11500; d += 20 {
				h := height(d)
				if math.IsNaN(h) || math.IsInf(h, 0) {
					t.Fatal("invalid floor", d, h)
				}
				top, low = max(top, h), min(low, h)
				sites++
			}
			for _, d := range []float64{362, 649, 1157, 1587, 2053, 2650, 7060, 11332} {
				a, b := height(d-.005), height(d+.005)
				if math.Abs(a-b) > .082 {
					t.Fatal("height step", i, deg, d, a, b)
				}
				lips++
			}
		}
		if top-low < 890 {
			t.Fatal("lost basin relief", i, top, low)
		}
		t.Log("moon site", i, low, top)
		c.obstacles(pad.At, 1580, func(v solidFeature) {
			if v.Kind != 0 {
				return
			}
			if v.Rise <= 0 || v.Rise > 13.75 || v.Width > 15.65 || v.Width <= 0 {
				t.Fatal("block dimensions", v)
			}
			p := v.At.up().mul(c.Radius)
			h := c.relief(p)
			if math.Abs(h-v.H) > 1e-6 {
				t.Fatal("detached block", v)
			}
			if v.Rise > 10.7 {
				highs++
			}
			delta := p.sub(c.pads[i])
			if delta.dot(delta) > 362*362 {
				d := min(v.Width, 10.)
				x := c.relief(v.At.offsetMeters(d, 0, c.Radius).up().mul(c.Radius)) - h
				z := c.relief(v.At.offsetMeters(0, d, c.Radius).up().mul(c.Radius)) - h
				if x*x+z*z > d*d*.564 {
					t.Fatal("block on an exposed wall", x, z, v)
				}
			}
			rocks++
		})
	}
	t.Log("floor", sites, "edges", lips, "ejecta", rocks, "large", highs)
	if rocks < 160 || highs == 0 {
		t.Fatal("missing blocks")
	}
}
