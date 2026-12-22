package sim

import (
	"encoding/json"
	"math"
	"os"
	"testing"
)

func TestTerrainMidstory(t *testing.T) {
	body, ok := bodyAt(1, 6)
	if !ok {
		t.Fatal("mountain exercise missing")
	}
	c := flightChart(body)
	if c.Terrain != 7 {
		t.Fatal("wrong biome")
	}
	type plot struct {
		At     globePoint     `json:"at"`
		Radius float64        `json:"radius"`
		Chart  *descentChart  `json:"chart"`
		Trees  []solidFeature `json:"trees"`
	}
	var plots []plot
	checks, probes, close, trees := 0, 0, 0, 0
	nearest := math.Inf(1)
	// The same query should work on the date line and in rows adjacent
	// to the poles, where several cells can fit in one search window.
	poleBody, ok := bodyAt(6, 6)
	if !ok {
		t.Fatal("polar exercise missing")
	}
	caps := flightChart(poleBody)
	if caps.Terrain != 7 {
		t.Fatal("wrong polar biome")
	}
	centres := []globePoint{c.Sites[0].At, c.Sites[1].At, c.Sites[2].At, {.18, -math.Pi + 13/caps.Radius}, {math.Pi/2 - 710/caps.Radius, -2.98}, {-math.Pi/2 + 65/caps.Radius, .37}}
	for site, origin := range centres {
		if site >= 3 {
			c = caps
		}
		district := plot{At: origin, Radius: 1120, Chart: c}
		cells := make(map[[3]int][]axis3)
		c.obstacles(origin, district.Radius, func(o solidFeature) {
			if o.Kind != 1 {
				return
			}
			district.Trees = append(district.Trees, o)
			trees++
			p := o.At.up().mul(c.Radius)
			h, water := c.reliefWater(p)
			if math.Abs(h-o.H) > .0001 || h-water < 2.49 || o.Width > 14 || o.Rise > 49.01 {
				t.Fatal("root", site, o, h, water)
			}
			key := [3]int{int(math.Floor(p.x / 8)), int(math.Floor(p.y / 8)), int(math.Floor(p.z / 8))}
			for i := -1; i <= 1; i++ {
				for j := -1; j <= 1; j++ {
					for k := -1; k <= 1; k++ {
						for _, q := range cells[[3]int{key[0] + i, key[1] + j, key[2] + k}] {
							closest := p.sub(q).length()
							nearest = min(nearest, closest)
							if closest < 4.92 {
								t.Fatal("neighbour", site, o, closest)
							}
							close++
						}
					}
				}
			}
			cells[key] = append(cells[key], p)
			if trees%113 == 1 {
				check := c.surveyLanding(o.At, 0)
				if check.Block == "" || check.Ceiling+.001 < o.H+o.Rise {
					t.Fatal("landing under canopy", o, check)
				}
				probes++
			}
		})
		if len(district.Trees) < 500 || site < 3 && len(district.Trees) < 3200 {
			t.Fatal("missing grove", site, len(district.Trees))
		}
		for j := 0; j < 32; j++ {
			u, v := math.Sincos(float64(j) * 2.39996)
			focus := origin.offsetMeters(u*548, v*548, c.Radius)
			radius := 43. + float64(19*j%370)
			inside := make(map[solidFeature]bool)
			point := focus.up().mul(c.Radius)
			for _, o := range district.Trees {
				if o.At.up().mul(c.Radius).sub(point).length() <= radius {
					inside[o] = true
				}
			}
			c.obstacles(focus, radius, func(o solidFeature) {
				if o.Kind == 1 {
					if !inside[o] {
						t.Fatal("new tree on rebase", site, j, o)
					}
					delete(inside, o)
					checks++
				}
			})
			if len(inside) != 0 {
				t.Fatal("lost stems on rebase", site, j, len(inside))
			}
		}
		plots = append(plots, district)
		t.Log("survey", site, len(district.Trees))
	}
	if checks < 9000 || probes < 100 || close < 500 {
		t.Fatal("coverage", checks, probes, close)
	}
	t.Log("stems", trees, "overlaps", checks, "landing", probes, "neighbour pairs", close, "closest", nearest)
	if dst := os.Getenv("SW_TEST_MIDSTORY"); dst != "" {
		data, err := json.Marshal(plots)
		if err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(dst, data, 0600); err != nil {
			t.Fatal(err)
		}
	}
}
