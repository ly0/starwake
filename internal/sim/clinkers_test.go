package sim

import (
	"math"
	"testing"
)

// Pick several planets and moons independently of the training chart.
// Check that a probe under each style is warned about the summit.
func TestTerrainFlowFront(t *testing.T) {
	styles := [4]int{}
	bodies, checked := 0, 0
	for realm := 0; realm < SectorCount && bodies < 12; realm++ {
		for _, b := range skySurvey(realm) {
			if b.Index == 0 || b.Terrain != 2 {
				continue
			}
			c := airChart(b)
			if !c.solid() {
				continue
			}
			bodies++
			for _, m := range c.Sites {
				c.obstacles(m.At, 1150, func(f solidFeature) {
					if f.Kind != 3 {
						return
					}
					p := f.At.up().mul(c.Radius)
					if f.Width < 7.6 || f.Width > 20.81 || f.H < 2.5 || math.Abs(c.relief(p)-f.H) > .001 || f.Rise > 41.02 {
						t.Fatal("invalid ledge", f)
					}
					style := int(float64(f.Salt) / 4294967296 * 3.9999)
					styles[style]++
					if styles[style]%11 != 1 {
						return
					}
					q := c.surveyLanding(f.At, float64(style)*.684)
					if q.Ceiling+.0001 < f.H+f.Rise {
						t.Fatal("missing from landing forecast", f, q)
					}
					checked++
				})
			}
			if bodies >= 12 {
				break
			}
		}
	}
	t.Logf("bodies %d styles %v radar checks %d", bodies, styles, checked)
	for _, count := range styles {
		if count < 100 {
			t.Fatal("no flow fronts", styles)
		}
	}
}
