package sim

import (
	"math"
	"testing"
)

// District-local cuts are one-sided and continuous even across
// negative cell indices, shear diagonals and the return to the coast.
func TestTerrainLedges(t *testing.T) {
	largest := 0.
	depths := 0
	for _, seed := range []uint32{0, 1, 0x23b331, 0xfffffffe} {
		for i := -97; i <= 97; i++ {
			x, y := float64(i), float64(i*73%19)
			for _, off := range []float64{0, .5, .99999999} {
				for _, p := range [][2]float64{{x, y + off}, {x + off, y}, {x + off, y + off}} {
					const eps = 1e-8
					a := jointPlane(seed, p[0]+eps, p[1]-eps)
					b := jointPlane(seed, p[0]-eps, p[1]+eps)
					if math.Abs(a-b) > 8.1*eps || math.Abs(a) > 1 || math.Abs(b) > 1 {
						t.Fatal("joint discontinuity", seed, p, a, b)
					}
				}
			}
			for _, h := range []float64{-181, 0, 329.99, 330, 330.01, 388.99, 389, 389.01, 462, 713.99, 714, 714.01, 978.99, 979, 979.01, 1134, 1909, 2690} {
				const eps = .0001
				cut := func(d, exposed float64) float64 {
					return fluting(seed, x*23.117+d, y*174.99-d, h+d, exposed, .317, -.154, x*2.154)
				}
				z := cut(0, 1)
				if math.IsNaN(z) || z > h || z < h-177 || cut(0, 0) != h || h <= 330 && z != h || h > 330 && z < 330 {
					t.Fatal("outside erosion envelope", seed, i, h, z)
				}
				if z < h-1 {
					depths++
				}
				largest = max(largest, math.Abs(cut(eps, 1)-cut(-eps, 1))/(2*eps))
			}
		}
	}
	if largest > 13 || depths < 5000 {
		t.Fatal("surface variation", largest, depths)
	}
	t.Log("eroded posts", depths, "maximum sampled directional derivative", largest)
}
