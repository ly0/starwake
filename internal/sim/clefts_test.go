package sim

import (
	"encoding/json"
	"math"
	"os"
	"testing"
)

// The uncut relief and channel survey are independent of the flight mesh.
func graniteReference(c *descentChart, p axis3) (float64, float64) {
	h := c.baseRelief(p)
	for i, b := range c.channels {
		d := p.sub(c.pads[i])
		if b != nil && d.dot(d) < channelSearch*channelSearch {
			return b.section(p, h, c.Seed)
		}
	}
	return h, 0
}
func TestTerrainGranite(t *testing.T) {
	body, ok := bodyAt(1, 6)
	if !ok {
		t.Fatal("district")
	}
	c := flightChart(body)
	c.Spring = nil // Isolate the granite pass from the local hanging valley.
	if c.Terrain != 7 {
		t.Fatal(c.Terrain)
	}
	var changed, deep, untouched, water, samples int
	peak := 0.
	for _, site := range c.Sites {
		for j := 0; j < 48; j++ {
			a := 2 * math.Pi * float64(j) / 48
			for r := .1; r < 11840; r += 21.75 {
				p := site.At.offsetMeters(r*math.Sin(a), r*math.Cos(a), c.Radius).up().mul(c.Radius)
				old, w := graniteReference(c, p)
				h, s := c.reliefWater(p)
				loss := old - h
				if w != s || math.IsNaN(h) || loss < 0 || loss > 106 || h < min(old, 124.) || h < w+36 && h != old {
					t.Fatal("outside granite or water envelope", r, a, h, old, w, s)
				}
				if (r < 727 || r > 11130 || old < 124 || old <= w+36) && loss != 0 {
					t.Fatal("protected apron, shore or district rim", r, h, old, w)
				}
				if w > 0 && old < w+36 {
					water++
				}
				if loss > 0 {
					changed++
				} else {
					untouched++
				}
				if loss > 16 {
					deep++
				}
				peak = max(peak, loss)
				samples++
			}
		}
	}
	for _, core := range c.cores {
		h, w := c.reliefWater(core)
		old, s := graniteReference(c, core)
		if h != old || w != s {
			t.Fatal("coring surface changed", h, w, old, s)
		}
	}
	if changed < 4500 || untouched < 5000 || deep < 500 || water < 20 {
		t.Fatal(samples, changed, deep, untouched, water)
	}
	t.Log("relief", samples, "cut", changed, "deeper than 16m", deep, "unchanged", untouched, "wet margin", water, "peak", peak)
}
func TestTerrainGraniteJoins(t *testing.T) {
	const eps = 1e-5
	variation := 0.
	for _, seed := range []uint32{0, 38724320, 0xffffffff} {
		for i := -257; i < 257; i++ {
			for _, pitch := range []float64{48.4, 123, 174} {
				for _, offset := range []float64{0, .5, .9999999} {
					x := pitch * (float64(i) + offset)
					d := planeDistance(x, pitch)
					if d < 0 || d > pitch*.5+1e-9 || math.Abs(planeDistance(x+eps, pitch)-planeDistance(x-eps, pitch)) > eps*2.01 {
						t.Fatal("bad crease", x, d)
					}
					h := float64(i)*54 + 37.12
					u := x*.36 - h*.31
					v := x*.72 + h*.51
					q := graniteFace(seed, u, v, h, 1)
					if q > h || h-q > 106 || graniteFace(seed, u, v, h, 0) != h {
						t.Fatal("face", seed, i, q, h)
					}
					a := graniteFace(seed, u+eps, v-eps, h+eps, 1)
					b := graniteFace(seed, u-eps, v+eps, h-eps, 1)
					variation = max(variation, math.Abs(a-b)/2/eps)
				}
			}
		}
	}
	if variation > 20 {
		t.Fatal(variation)
	}
	t.Log("maximum sampled variation", variation)
}

// The test projector writes the same world atlas used by the landing
// client. Include raw survey heights and both consumers of the new cut.
func exportGraniteSurvey(t *testing.T, path string) {
	t.Helper()
	var worlds []any
	seen := map[uint32]bool{}
	for _, realm := range []int{1, 0, 13, 482, 2145, 4608, 6694} {
		for _, b := range skySurvey(realm)[1:] {
			c := airChart(b)
			if c == nil || c.Terrain != 7 || !c.solid() || seen[c.Seed] {
				continue
			}
			c = flightChart(b)
			c.Spring = nil // Compare only the joint geometry.
			seen[c.Seed] = true
			var rows []any
			for _, site := range c.Sites {
				for i := 0; i < 16; i++ {
					e, n := math.Sincos(math.Pi * (float64(i) + .237) / 8)
					for j := 0; j < 168; j++ {
						d := float64(j) * 67.25
						if j < 14 {
							d = []float64{0, 550, 727.9999, 728, 728.0001, 1154.9999, 1155.0001, 3899.9999, 3900.0001, 7935.9999, 7936.0001, 11127.9999, 11128.0001, 12000}[j]
						}
						at := site.At.offsetMeters(e*d, n*d, c.Radius)
						p := at.up().mul(c.Radius)
						previous, stage := graniteReference(c, p)
						h, level, _ := c.floor(at)
						rows = append(rows, []any{at, h, level, previous, stage})
					}
				}
			}
			worlds = append(worlds, []any{c, rows})
			if len(worlds) >= 5 {
				break
			}
		}
		if len(worlds) >= 5 {
			break
		}
	}
	data, err := json.Marshal(worlds)
	if err != nil {
		t.Fatal(err)
	}
	if err = os.WriteFile(path, data, 0600); err != nil {
		t.Fatal(err)
	}
}
