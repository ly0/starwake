package sim

import (
	"math"
	"testing"
)

func TestTerrainMesaTile(t *testing.T) {
	checkReliefTile(t, canyonField, 18.084, 4e-6)
}

func checkReliefTile(t *testing.T, field *reliefGrid, maximum, epsilon float64) {
	t.Helper()
	// Projected talus reaches both seams. No virtual cliff is allowed
	// between the last and first posts, even at the corners.
	const n = massifWidth
	largest := 0.
	for y := 0; y < n; y++ {
		for x := 0; x < n; x++ {
			a := float64(field[y*n+x]) / 16
			if a != field.at(float64(x-n), float64(y+n)) {
				t.Fatal("wrapped integer post", x, y)
			}
			for _, d := range [4][2]int{{1, 0}, {1, 1}, {0, 1}, {-1, 1}} {
				b := float64(field[((y+d[1])%n)*n+(x+n+d[0])%n]) / 16
				grade := math.Abs(a-b) / math.Hypot(float64(d[0]), float64(d[1]))
				largest = max(largest, grade)
				if grade > maximum {
					t.Fatalf("excess drop at %d,%d by %v: %g", x, y, d, grade)
				}
			}
		}
		for _, sub := range []float64{0, .125, .5, .875} {
			v := float64(y) + sub
			for _, x := range []float64{-n, 0, n} {
				eps := 1e-7
				for _, delta := range []float64{
					field.at(x-eps, v) - field.at(x+eps, v),
					field.at(v, x-eps) - field.at(v, x+eps),
				} {
					if math.Abs(delta) > epsilon {
						t.Fatalf("seam %.6f at %.3f", delta, v)
					}
				}
			}
		}
	}
	t.Log("shelf", len(field), "posts, maximum drop per cell", largest)
}

func TestTerrainMesaRoutes(t *testing.T) {
	body, ok := bodyAt(0, 1)
	if !ok {
		t.Fatal("survey body")
	}
	c := flightChart(body)
	if !c.solid() || c.Terrain != 5 {
		t.Fatal("wrong chart")
	}
	const start = 346
	minRise := math.Inf(1)
	tested := 0
	for _, site := range c.Sites {
		low, high := math.Inf(1), math.Inf(-1)
		for bearing := 0; bearing < 360; bearing += 3 {
			e, n := math.Sincos(float64(bearing) * math.Pi / 180)
			height := func(d float64) float64 {
				a := site.At.offsetMeters(e*d, n*d, c.Radius)
				h, _, _ := c.floor(a)
				return h
			}
			for _, d := range []float64{start, 629, 783, 1680, 7720, 11373, 11434} {
				if diff := math.Abs(height(d+.001) - height(d-.001)); !(diff < .03) {
					t.Fatalf("discontinuity %g on %d degrees at %g", diff, bearing, d)
				}
			}
			for d := 400.; d < 8000; d += 32 {
				h := height(d)
				if math.IsNaN(h) || math.IsInf(h, 0) || h > 2690 {
					t.Fatal("invalid mesa height", h)
				}
				low, high = min(h, low), max(h, high)
				tested++
			}
		}
		minRise = min(minRise, high-low)
	}
	if minRise < 520 {
		t.Fatal("lost the valley floor or far mesas", minRise)
	}
	marks := 0
	c.obstacles(c.Sites[0].At, 2800, func(f solidFeature) {
		if f.Kind != 3 {
			return
		}
		survey := c.surveyLanding(f.At, 0)
		if survey.Ceiling < f.H+f.Rise-.0001 {
			t.Fatalf("missing pillar at %.5f,%.5f", f.At[0], f.At[1])
		}
		marks++
	})
	if marks < 12 {
		t.Fatal("no remnants at the river bends", marks)
	}
	t.Log(tested, "floor samples, minimum relief", minRise, "metres,", marks, "obstacles")
}

func TestTerrainTalusSurvey(t *testing.T) {
	body, _ := bodyAt(0, 1)
	c := flightChart(body)
	checked := 0
	var largest float64
	c.obstacles(c.Sites[0].At, 2800, func(parent solidFeature) {
		if parent.Kind != 3 {
			return
		}
		c.talus(parent, func(chip solidFeature) {
			p := chip.At.up().mul(c.Radius)
			d := p.sub(parent.At.up().mul(c.Radius)).length()
			if d >= 22 || chip.Kind != 0 || chip.Width <= 0 || chip.Rise <= 0 || chip.H != c.relief(p) {
				t.Fatalf("invalid talus %+v at %.3f", chip, d)
			}
			largest = max(largest, d)
			// Survey a disk that contains the fallen slab but not its parent.
			seen := 0
			c.obstacles(chip.At, .25, func(other solidFeature) {
				if other == chip {
					seen++
				}
			})
			if seen != 1 {
				t.Fatal("missing or repeated slab", chip.Salt)
			}
			if h := c.surveyLanding(chip.At, 0).Ceiling; h < chip.H+chip.Rise-.0001 {
				t.Fatal("missing from landing forecast", chip.Salt)
			}
			checked++
		})
	})
	if checked < 128 {
		t.Fatal("sparse talus", checked)
	}
	t.Log("surveyed", checked, "fallen slabs independently, longest slide", largest)
}
