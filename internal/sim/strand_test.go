package sim

import (
	"math"
	"testing"
)

func TestTerrainCoastalTile(t *testing.T) {
	checkReliefTile(t, coastalHeights, 14.09, 4e-6)
}

func TestTerrainCoastalProfiles(t *testing.T) {
	b, ok := bodyAt(0, 3)
	if !ok {
		t.Fatal("missing island world")
	}
	c := flightChart(b)
	if c.Terrain != 0 || !c.liquid() {
		t.Fatal("expected an ocean")
	}
	count, seams := 0, 0
	widest := 0.
	for i, site := range c.Sites {
		top, low := math.Inf(-1), math.Inf(1)
		for deg := 0; deg < 360; deg += 3 {
			s, k := math.Sincos((float64(deg) + .29) * math.Pi / 180)
			height := func(d float64) float64 {
				at := site.At.offsetMeters(d*s, d*k, c.Radius)
				p := at.up().mul(c.Radius)
				h, water := c.reliefWater(p)
				_, level, _ := c.floor(at)
				if math.IsNaN(h) || math.IsInf(h, 0) || math.Abs(max(h, water)-level) > 1e-7 {
					t.Fatal("coastal floor", i, deg, d, h, water, level)
				}
				return h
			}
			for d := 155.; d < 11500; d += 20 {
				h := height(d)
				top, low = max(top, h), min(low, h)
				count++
			}
			for _, d := range []float64{162, 348, 370, 741, 819, 1369, 2650, 6816, 11364, 11434, 11500} {
				change := math.Abs(height(d+.005) - height(d-.005))
				if change > .093 {
					t.Fatalf("seam %d %d at %.1f: %.7f m", i, deg, d, change)
				}
				widest = max(widest, change)
				seams++
			}
		}
		if low > -110 || top < 275 {
			t.Fatal("lost headland or open water", i, top, low)
		}
		t.Log("profile", i, "low", low, "crest", top)
	}
	t.Log("soundings", count, "seams", seams, "max step over 1 cm", widest)
}

// A growing ground speed in the controls cannot stand in for actual
// displacement. In particular pass the canopy near C-03 on heading 060.
func TestTerrainCoastalDeparture(t *testing.T) {
	b, ok := bodyAt(0, 3)
	if !ok {
		t.Fatal("missing island world")
	}
	c := flightChart(b)
	count := 0
	limit := math.Inf(1)
	for i, r := range c.Sites {
		_, level, _ := c.floor(r.At)
		for head := 0; head < 360; head += 5 {
			for _, boost := range []int{boostBit, 0} {
				z := &sector{}
				e := &nearFlight{world: c}
				e.At, e.Height = r.At, level+footHeight+86
				e.Yaw = float64(head) * math.Pi / 180
				e.Phase, e.Tick, e.Tilt = "air", 300, 1
				z.landingRadio(e)
				count++
				for tick := 1; tick <= 25; tick++ {
					e.Tick++
					e.controls(advanceBit | boost)
					prev := e.At
					e.pilotage()
					z.landingRadio(e)
					d, _ := prev.fix(e.At, c.Radius)
					clearance := e.Height - footHeight - e.Surface.Ceiling
					if (tick > 5 && d/flightStep < .5) || clearance <= 0 || math.Abs(d/flightStep-e.GroundSpeed) > .0001 {
						t.Fatal("lost progress or contact", i, head, tick, boost, d, e.GroundSpeed, clearance)
					}
					limit = min(limit, clearance)
				}
			}
		}
	}
	t.Log("approaches", count, "contact margin", limit)
}
