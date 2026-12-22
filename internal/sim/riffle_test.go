package sim

import (
	"encoding/json"
	"math"
	"os"
	"testing"
)

func TestRiverRocks(t *testing.T) {
	type survey struct {
		Chart   *descentChart     `json:"chart"`
		Reaches [3][]solidFeature `json:"reaches"`
	}
	var plots []survey
	count, wet, dry, steep, checks := 0, 0, 0, 0, 0
	for _, key := range [][2]int{{1, 6}, {0, 3}, {6, 6}} {
		body, ok := bodyAt(key[0], key[1])
		if !ok {
			t.Fatal(key)
		}
		c := flightChart(body)
		if c.Terrain != 0 && c.Terrain != 7 {
			t.Fatal(key, c.Terrain)
		}
		plot := survey{Chart: c}
		for i, bed := range c.channels {
			if bed == nil {
				t.Fatal("missing river", key, i)
			}
			if len(bed.rocks) < 50 {
				t.Fatal("no deposits", key, i)
			}
			edge := make(map[solidFeature]bool)
			at := groundAt(bed.point(c, bed.path.Start+114*bed.path.Step, bed.path.Nodes[114][0]))
			centre := at.up().mul(c.Radius)
			for j, v := range bed.rocks {
				o := v.peak
				count++
				plot.Reaches[i] = append(plot.Reaches[i], o)
				if o.Kind != 0 || o.Width <= 0 || o.Rise <= 0 || o.Width > 6.59 || o.Rise > 11.4 || !o.At.good() || v.pos.sub(o.At.up().mul(c.Radius)).length() > .0001 {
					t.Fatal("footprint", o)
				}
				h, water := c.reliefWater(v.pos)
				if math.Abs(o.H-h) > .0001 || h+o.Rise <= water-.001 {
					t.Fatal("outcrop", key, o, h, water)
				}
				if h < water {
					wet++
				} else {
					dry++
				}
				if o.Rise > 4 {
					steep++
				}
				for _, p := range c.pads {
					if v.pos.sub(p).length() < 144.99 {
						t.Fatal("apron", o)
					}
				}
				for _, p := range c.cores {
					if v.pos.sub(p).length() < 73.99 {
						t.Fatal("sample", o)
					}
				}
				if j%29 == 0 {
					clearance := c.surveyLanding(o.At, math.Pi*.27)
					if clearance.Block == "" || clearance.Ceiling+.0001 < h+o.Rise {
						t.Fatal("clearance", o, clearance)
					}
					checks++
				}
				if v.pos.sub(centre).length() < 411 {
					edge[o] = true
				}
				for n := 0; n < j; n++ {
					q := bed.rocks[n]
					if v.pos.sub(q.pos).length()+.001 < .71*(o.Width+q.peak.Width) {
						t.Fatal("coincident rocks", o, q.peak)
					}
				}
			}
			c.obstacles(at, 411, func(o solidFeature) { delete(edge, o) })
			if len(edge) > 0 {
				t.Fatal("obstacle map dropped rocks", len(edge))
			}
			t.Log(key, i, len(bed.rocks))
		}
		plots = append(plots, plot)
	}
	if wet < 700 || dry < 500 || steep < 75 || checks < 80 {
		t.Fatal("poor coverage", wet, dry, steep, checks)
	}
	t.Log("count wet dry tall probes", count, wet, dry, steep, checks)
	if file := os.Getenv("SW_TEST_RIVER_BLOCKS"); file != "" {
		buf, err := json.Marshal(plots)
		if err != nil {
			t.Fatal(err)
		}
		if err = os.WriteFile(file, buf, 0600); err != nil {
			t.Fatal(err)
		}
	}
}
