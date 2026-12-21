package sim

import (
	"encoding/json"
	"math"
	"testing"
)

// Check the water at actual flight coordinates, including the two
// ends, between profile nodes, and a pair of unmodified service pads.
func TestRiverFlight(t *testing.T) {
	var count, sea, basins int
	for _, key := range [][2]int{{1, 6}, {0, 3}, {0, 7}, {0, 5}, {0, 10}, {0, 1}, {0, 2}} {
		b, ok := bodyAt(key[0], key[1])
		if !ok {
			t.Fatal(key)
		}
		c := flightChart(b)
		if c.Terrain != 7 && c.Terrain != 0 {
			if len(c.Streams) != 0 {
				t.Fatalf("channel on terrain %d", c.Terrain)
			}
			continue
		}
		if len(c.Streams) != 3 {
			t.Fatalf("incomplete survey %v: %d", key, len(c.Streams))
		}
		packet, err := json.Marshal(c)
		if err != nil || len(packet) > 48000 {
			t.Fatalf("survey bytes %d, %v", len(packet), err)
		}
		again := flightChart(b)
		for i, pad := range c.Sites {
			h, _, site := c.floor(pad.At)
			if h != pad.H || site != i {
				t.Fatal("pad changed", key, pad, site)
			}
			if *c.channels[i].path != *again.channels[i].path {
				t.Fatal("nonrepeatable profile")
			}
		}
		for i, core := range c.cores {
			if math.Abs(c.relief(core)-c.baseRelief(core)) > .001 {
				t.Fatal("sample disturbed", key, i)
			}
		}
		for _, bed := range c.channels {
			path := bed.path
			if path.Sea {
				sea++
			} else {
				basins++
			}
			if path.Sea != (path.Nodes[riverSamples-1][1] == 0) {
				t.Fatal("outlet")
			}
			for j, v := range path.Nodes {
				if v[2] < 13 || v[1] < 0 || math.IsNaN(v[1]) {
					t.Fatal("invalid width or level", v)
				}
				if j > 0 {
					prev := path.Nodes[j-1]
					if v[3] <= prev[3] || prev[1] <= v[1] || prev[1]-v[1] > path.Step*.217+.00101 {
						t.Fatal("uphill or unbounded", prev, v)
					}
				}
				p := bed.point(c, path.Start+path.Step*float64(j), v[0])
				at := groundAt(p)
				h, level, site := c.floor(at)
				if site >= 0 || h > v[1]-1.1 || math.Abs(level-v[1]) > .0001 {
					t.Fatal("channel", key, path.Site, j, h, level, v)
				}
				if j%19 == 0 || j == riverSamples-1 {
					e := &nearFlight{world: c}
					e.At, e.Height, e.Phase = at, level+footHeight+28, "air"
					e.Target, e.Mark = 20, at
					z := &sector{}
					z.landingRadio(e)
					e.guide(nil)
					if e.Surface.Block == "" || e.Risk == "" || math.Abs(e.Skids-28) > .001 || e.Surface.Ceiling+.001 < level || math.Abs(e.Focus.H-level) > .001 {
						t.Fatal("unsafe or incorrect flight clearance", key, j, e.Surface, e.Skids, e.Focus)
					}
					for _, kind := range []int{shoalFin, wakeWhale, reedCat, reedDeer} {
						a := specimen{wildTrack: wildTrack{Kind: kind}}
						if level > 0 && a.seek(c, at, 0) {
							t.Fatal("unsuitable habitat", kind, level)
						}
					}
				}
				if j > 0 {
					prev := path.Nodes[j-1]
					mid := bed.point(c, path.Start+path.Step*(float64(j)-.5), .5*(prev[0]+v[0]))
					h, w := c.reliefWater(mid)
					if math.Abs(w-.5*(prev[1]+v[1])) > .0001 || h > w-1.1 {
						t.Fatal("profile gap", h, w, j)
					}
				}
				count++
			}
		}
	}
	if count < 2000 || sea == 0 || basins == 0 {
		t.Fatal("missing outlet types", count, sea, basins)
	}
	t.Log("channel sections", count, "estuaries", sea, "closed basins", basins)
}

func TestRiverLimits(t *testing.T) {
	winds := [][]float64{{4, 94, 6, 138, 15, 84, 9, 32, 0}, {225, 118, 164, 83, 95, 51, 15}, {-23, 0, 0, -12}}
	for _, h := range winds {
		for _, open := range []bool{true, false} {
			grade, _ := riverGrade(h, 42, open)
			for i := 1; i < len(grade); i++ {
				if fall := (grade[i-1] - grade[i]) / 42; fall < .0064-1e-8 || fall > .217+1e-8 {
					t.Fatal(grade)
				}
			}
		}
	}
}

// A lakeside terrace used to lift the second coring rig by 76 mm
// even though the nearest river node was over 396 m away.
func TestRiverSurveyShelf(t *testing.T) {
	b, ok := bodyAt(1237, 10)
	if !ok {
		t.Fatal("missing chart")
	}
	c := flightChart(b)
	if c.channels[1] == nil {
		t.Fatal("survey adjustment removed river")
	}
	for i, s := range c.Samples {
		for j := range 32 {
			e, n := math.Sincos(float64(j) * math.Pi / 16)
			for d := 0.; d <= 31; d += 1 {
				p := s.At.offsetMeters(e*d, n*d, c.Radius).up().mul(c.Radius)
				h, w := c.reliefWater(p)
				if math.Abs(h-s.H) > .000001 || w != 0 {
					t.Fatal(i, j, d, s.H, h, w)
				}
			}
		}
	}
}
