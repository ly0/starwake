package sim

import (
	"encoding/json"
	"math"
	"os"
	"testing"
)

func exportTerrainProof(t *testing.T, path string) {
	var items []any
	for _, realm := range []int{0, 34, 4608, 6694} {
		for _, b := range skySurvey(realm)[1:] {
			c := flightChart(b)
			if !c.solid() {
				continue
			}
			var rows []any
			for i := range 60 {
				at := c.Sites[i%3].At.offsetMeters(float64(17*i), float64(i*i), c.Radius)
				switch i {
				case 1:
					at = globePoint{math.Pi / 2, 0}
				case 2:
					at = globePoint{-math.Pi / 2, math.Pi}
				case 3:
					at = globePoint{-.57, math.Pi - 1e-7}
				case 4:
					at = globePoint{.38, -math.Pi}
				}
				h, y, _ := c.floor(at)
				var props []solidFeature
				r := 0.
				if i < 5 {
					r = 224
					c.obstacles(at, r, func(v solidFeature) { props = append(props, v) })
				}
				rows = append(rows, []any{at, h, y, r, props})
			}
			// Include the old and new apron boundaries and the ramps into
			// the floor. Compare boulder dimensions at both lips and in valleys.
			if c.Terrain == 4 {
				for _, pad := range c.Sites {
					for i := range 24 {
						e, n := math.Sincos((float64(i) + .131) * math.Pi / 12)
						for j, d := range []float64{361.99, 362.01, 364, 366, 368, 369.99, 370.01, 537, 638, 721, 822, 973, 1156.99, 1157.01, 1296, 1544, 2615, 3188, 4544, 6577, 7059.99, 7060.01, 8533, 9718, 11331.99, 11332.01} {
							at := pad.At.offsetMeters(e*d, n*d, c.Radius)
							h, level, _ := c.floor(at)
							var props []solidFeature
							r := 0.
							if j == 5 || j == 9 || j == 11 || j == 19 {
								r = 126
								c.obstacles(at, r, func(v solidFeature) { props = append(props, v) })
							}
							rows = append(rows, []any{at, h, level, r, props})
						}
					}
				}
			}
			// Compare both lips of the glacial troughs and their rolling
			// shoulders. Include the four transitions onto and off the DEM.
			if c.Terrain == 3 {
				for _, pad := range c.Sites {
					for i := range 18 {
						e, n := math.Sincos((float64(i) + .813) * math.Pi / 9)
						for _, d := range []float64{357.99, 358.01, 1193.99, 1194.01, 2353, 3140, 3762, 5211, 5517, 6483, 7472.99, 7473.01, 9161, 10426, 11326.99, 11327.01} {
							at := pad.At.offsetMeters(e*d, n*d, c.Radius)
							h, level, _ := c.floor(at)
							rows = append(rows, []any{at, h, level, 0, nil})
						}
					}
				}
				for _, pool := range c.Samples {
					for i := range 9 {
						e, n := math.Sincos((float64(i) + .285) * math.Pi * 2 / 9)
						for j, d := range []float64{31, 87, 201, 286, 484.9, 485.1, 631, 887, 1202} {
							at := pool.At.offsetMeters(e*d, n*d, c.Radius)
							h, level, _ := c.floor(at)
							radius := 0.
							var posts []solidFeature
							if j == 3 || j == 7 {
								radius = 141
								c.obstacles(at, radius, func(v solidFeature) { posts = append(posts, v) })
							}
							rows = append(rows, []any{at, h, level, radius, posts})
						}
					}
				}
			}
			// Include the dry approach and both edges of the former
			// step in the JavaScript flight mesh and collision comparison.
			if c.Terrain == 5 {
				for _, pad := range c.Sites {
					for bearing := range 8 {
						e, n := math.Sincos(float64(bearing) * math.Pi / 4)
						for _, distance := range []float64{117, 210, 347.99, 348.01, 755} {
							at := pad.At.offsetMeters(distance*e, distance*n, c.Radius)
							h, level, _ := c.floor(at)
							rows = append(rows, []any{at, h, level, 0, nil})
						}
					}
				}
			}
			// Check both sides of the shelf transitions, inside the
			// main escarpment and out on the dry plateau. Compare
			// obstacle rejection as well as elevations at matching posts.
			if c.Terrain == 5 {
				for _, pad := range c.Sites {
					for i := range 24 {
						e, n := math.Sincos((float64(i) + .167) * math.Pi / 12)
						for j, d := range []float64{275.99, 276.01, 345.99, 346.01, 628.99, 629.01, 783, 976, 1679.99, 1680.01, 1530, 1867, 2387, 2757, 3691, 4578, 5120, 5902, 6650, 7102, 7719.99, 7720.01, 9021, 11372.99, 11373.01} {
							for _, side := range []float64{-.811, .811} {
								at := pad.At.offsetMeters(e*d+n*side, n*d-e*side, c.Radius)
								h, level, _ := c.floor(at)
								radius := 0.
								var posts []solidFeature
								if side < 0 && j%4 == 1 {
									radius = 149
									c.obstacles(at, radius, func(v solidFeature) { posts = append(posts, v) })
								}
								rows = append(rows, []any{at, h, level, radius, posts})
							}
						}
					}
				}
			}
			// Compare both sides of each mountain transition against the
			// renderer. Include prop footprints to check slope exclusion.
			if c.Terrain == 0 || c.Terrain == 7 {
				for _, pad := range c.Sites {
					// Cross the fractures on oblique transects as well as
					// the eight axes. Include close pairs on either side
					// of each point so discrepancies in slope also show.
					for i := range 32 {
						e, n := math.Sincos((float64(i) + .317) * math.Pi / 16)
						for j := range 16 {
							d := 1380 + float64(j)*579 + float64(i%5)*7
							for _, side := range []float64{-.72, .72} {
								at := pad.At.offsetMeters(e*d+n*side, n*d-e*side, c.Radius)
								h, y, _ := c.floor(at)
								rows = append(rows, []any{at, h, y, 0, nil})
							}
						}
					}
					for i := range 8 {
						e, n := math.Sincos(float64(i) * math.Pi / 4)
						for _, d := range []float64{369.99, 370.01, 768, 1225, 1460, 2174, 2774, 4427, 7659, 7661, 9318, 11433.99, 11434.01} {
							at := pad.At.offsetMeters(e*d, n*d, c.Radius)
							h, level, _ := c.floor(at)
							r := 0.
							var props []solidFeature
							if d == 768 || d == 4427 {
								r = 121
								c.obstacles(at, r, func(v solidFeature) { props = append(props, v) })
							}
							rows = append(rows, []any{at, h, level, r, props})
						}
					}
				}
			}
			// Probe the bed, the wet/dry transition, gravel bars and the
			// shoulders. Include full obstacle surveys at bends.
			for _, bed := range c.channels {
				if bed == nil {
					continue
				}
				r := bed.path
				for _, j := range []int{0, 18, 97, 143, 202, 236, 255} {
					node := r.Nodes[j]
					for _, offset := range []float64{-2.7, -1.02, -.57, 0, .29, .92, 1.1, 2.36} {
						point := bed.point(c, r.Start+float64(j)*r.Step, node[0]+node[2]*offset)
						at := groundAt(point)
						h, y, _ := c.floor(at)
						var plants []solidFeature
						d := 0.
						if offset == 0 {
							d = 109
							c.obstacles(at, d, func(v solidFeature) { plants = append(plants, v) })
						}
						rows = append(rows, []any{at, h, y, d, plants})
					}
				}
			}
			items = append(items, []any{c, rows})
		}
	}
	f, err := os.Create(path)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	if err = json.NewEncoder(f).Encode(items); err != nil {
		t.Fatal(err)
	}
}
func TestSurveyAllDistricts(t *testing.T) {
	count := [8]int{}
	moons, broken, pads := 0, 0, 0
	for realm := range SectorCount + reachCount {
		for _, b := range skySurvey(realm) {
			if b.Index == 0 {
				if airChart(b) != nil {
					t.Fatal("photosphere as a solid surface")
				}
				continue
			}
			c := airChart(b)
			if !c.solid() {
				if c.Broken {
					broken++
				} else if c.Terrain != 1 && c.Terrain != 6 {
					t.Fatal("missing", realm, b.Index)
				}
				continue
			}
			count[b.Terrain]++
			if c.Moon {
				moons++
			}
			if c.Start <= floatOrbit {
				t.Fatal("low carrier", c)
			}
			for i, m := range c.Sites {
				h, level, site := c.floor(m.At)
				if site != i || !m.At.good() || math.Abs(m.H-h) > .001 || level != m.H+deckRise || m.At.up().dot(c.Sun.up()) < 0 {
					t.Fatal("pad level", c.Name, realm, b.Index, i, m, h, level, site)
				}
				if q := c.surveyLanding(m.At, 0); q.Block != "" || q.Site != i {
					t.Fatal(q)
				}
				pads++
			}
			if b.Index%13 == 0 {
				for i, f := range c.Samples {
					h, y, j := c.floor(f.At)
					if j >= 0 || math.Abs(h-f.H) > .001 || math.Abs(h-y) > .001 {
						t.Fatal("core", c.Name, realm, i, h, f)
					}
				}
			}
		}
	}
	t.Log("terrain", count, "solid moons", moons, "broken", broken, "pads", pads)
}

// The desert terraces start inside the 348 m shoreline used on wet
// planets. Compare the same two chord distances on both sides of each
// boundary. A one-centimetre change in radius could lower the ground by 22 m.
func TestTerrainDesertBasin(t *testing.T) {
	const bearings = 16
	var sampled int
	var largest float64
	for realm := range SectorCount + reachCount {
		for _, b := range skySurvey(realm)[1:] {
			if b.Terrain != 5 {
				continue
			}
			c := airChart(b)
			if !c.solid() {
				continue
			}
			for i, pad := range c.Sites {
				for bearing := range bearings {
					e, n := math.Sincos(float64(bearing) * 2 * math.Pi / bearings)
					height := func(chord float64) float64 {
						dist := 2 * c.Radius * math.Asin(chord/(2*c.Radius))
						at := pad.At.offsetMeters(dist*e, dist*n, c.Radius)
						h, level, site := c.floor(at)
						if site != -1 || h != level || !at.good() {
							t.Fatalf("unexpected landing deck on %s near site %d", c.Name, i)
						}
						return h
					}
					for _, radius := range [...]float64{117, 348, 755} {
						a, b := height(radius-.005), height(radius+.005)
						delta := math.Abs(a - b)
						if math.IsNaN(delta) || delta >= .1 {
							t.Fatalf("%s site %d bearing %d at %.0f m: %.5f to %.5f", c.Name, i, bearing, radius, a, b)
						}
						largest = max(largest, delta)
						sampled++
					}
				}
			}
		}
	}
	if sampled == 0 {
		t.Fatal("no desert landing sites")
	}
	t.Logf("%d paired heights, maximum change %.6f m", sampled, largest)
}

func TestTerrainClearance(t *testing.T) {
	sites := 0
	for _, b := range skySurvey(0)[1:] {
		c := airChart(b)
		if !c.solid() {
			continue
		}
		for _, pad := range c.Sites {
			safe := false
			for j := 0; j < 130; j++ {
				pos := pad.At.offsetMeters(float64((j%10)-5)*47, 125+float64(j/10)*48, c.Radius)
				check := c.surveyLanding(pos, 0)
				if check.Site < 0 && check.Block == "" {
					safe = true
					if check.Grade > 7.25 || check.Spread > 5.6 || math.IsNaN(check.Level) {
						t.Fatal(check)
					}
					break
				}
			}
			if safe {
				sites++
			}
			if c.surveyLanding(pad.At.offsetMeters(32, 0, c.Radius), 1).Block == "" {
				t.Fatal("landing off the edge")
			}
			if c.surveyLanding(pad.At.offsetMeters(-76, 38, c.Radius), 1).Block == "" {
				t.Fatal("tower ignored")
			}
		}
		if c.surveyLanding(c.Samples[0].At, 0).Block == "" {
			t.Fatal("core obstruction")
		}
	}
	if sites < 10 {
		t.Fatal("no option to land away from ports", sites)
	}
	t.Log("accessible clearings", sites)
}
