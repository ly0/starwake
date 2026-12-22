package sim

import (
	"math"
	"testing"
)

// The terminal stands on the southeast side of the service road.
// Sweep a full circle just within wing contact at every local site.
func TestTerrainConcourse(t *testing.T) {
	kinds := map[int]int{}
	tests := 0
	for sector := 0; sector < 12; sector++ {
		for _, body := range skySurvey(sector)[1:] {
			c := airChart(body)
			if !c.solid() {
				continue
			}
			for _, b := range c.Sites {
				kinds[c.Terrain]++
				at := b.At.offsetMeters(30, -76, c.Radius)
				var found int
				c.obstacles(at, .1, func(s solidFeature) {
					if s.Kind != 5 {
						return
					}
					if s.Salt != 5 || s.Width != 20.75 || s.Rise != concourseRoof(c.Terrain) || s.H != b.H {
						t.Fatal("terminal", s)
					}
					found++
				})
				if found != 1 {
					t.Fatal("expected one terminal", found)
				}
				if check := c.surveyLanding(b.At, 0); check.Block != "" {
					t.Fatal("pad obstructed", check)
				}
				for i := 0; i < 32; i++ {
					a := float64(i) * math.Pi / 16
					const reach = 20.75 + flightSpan - .004
					p := at.offsetMeters(reach*math.Cos(a), reach*math.Sin(a), c.Radius)
					s := c.surveyLanding(p, a)
					if s.Block == "" || s.Ceiling < b.H+concourseRoof(c.Terrain) {
						t.Fatal("unprotected wing", sector, c.Terrain, i, s)
					}
					tests++
				}
			}
		}
	}
	for _, id := range []int{0, 2, 3, 4, 5, 7} {
		if kinds[id] == 0 {
			t.Fatal("missing terrain", id, kinds)
		}
	}
	t.Log(kinds, tests, "wing positions")
}
