package sim

import "math"

// Flying low across a cliff requires starting the climb well out over
// the water or forest. All five animals in the flock share the field.
// Relax the minimum climb height along eight directions, then interpolate
// the resulting slopes. A ravine between two summits is no longer an
// instruction to dive down one wall and fly straight up the other.
const (
	wingPitch   = 28.
	wingReach   = 35
	wingSamples = 2*wingReach + 1
)

type windShelf struct {
	origin, east, north axis3
	grid                [wingSamples * wingSamples]float64
}

func flightHeights(c *descentChart, p globePoint) *windShelf {
	// Forest birds fly faster than rays. Start crossing a ridge earlier
	// so that even at alarm speed its slope fits the climb budget.
	wingSlope := .264
	if c.speciesSet()&(1<<sailBird) != 0 {
		wingSlope = .181
	}
	e, n, u := p.basis()
	a := &windShelf{east: e, north: n, origin: u.mul(c.Radius)}
	for j := 0; j < wingSamples; j++ {
		for i := 0; i < wingSamples; i++ {
			q := p.offsetMeters(float64(i-wingReach)*wingPitch, float64(j-wingReach)*wingPitch, c.Radius)
			_, a.grid[j*wingSamples+i], _ = c.floor(q)
		}
	}
	for _, step := range []int{1, -1} {
		for y := range wingSamples {
			for x := range wingSamples {
				i := x + y*wingSamples
				if step < 0 {
					i = len(a.grid) - 1 - i
				}
				h := a.grid[i]
				if x > 0 {
					h = max(h, a.grid[i-step]-wingPitch*wingSlope)
				}
				if y > 0 {
					k := i - step*wingSamples
					h = max(h, a.grid[k]-wingPitch*wingSlope)
					if x > 0 {
						h = max(h, a.grid[k-step]-math.Sqrt2*wingPitch*wingSlope)
					}
					if x+1 < wingSamples {
						h = max(h, a.grid[k+step]-math.Sqrt2*wingPitch*wingSlope)
					}
				}
				a.grid[i] = h
			}
		}
	}
	return a
}

func (a *windShelf) sample(p axis3) (float64, bool) {
	d := p.sub(a.origin)
	x, y := wingReach+d.dot(a.east)/wingPitch, wingReach+d.dot(a.north)/wingPitch
	if x < 1 || y < 1 || x >= wingSamples-2 || y >= wingSamples-2 || d.dot(d) > 2e6 {
		return 0, false
	}
	i, j := int(x), int(y)
	k := i + j*wingSamples
	h := mixHeight(a.grid[k], a.grid[k+1], x-float64(i))
	h1 := mixHeight(a.grid[k+wingSamples], a.grid[k+wingSamples+1], x-float64(i))
	return mixHeight(h, h1, y-float64(j)), true
}

func (v *specimen) soar(c *descentChart, q globePoint, ground, t float64) float64 {
	if v.ridge == nil {
		v.ridge = flightHeights(c, q)
	}
	p := q.up().mul(c.Radius)
	h, ok := v.ridge.sample(p)
	// A startled bird can cross the current survey on its way out
	// and approach the same cliff from behind on its return. Refresh
	// before reaching the margin, leaving at least 400 m of overlap.
	const edge = (wingReach-1)*wingPitch - 400.
	relative := p.sub(v.ridge.origin)
	if !ok || (v.Kind == sailBird && relative.dot(relative) > edge*edge) {
		v.ridge = flightHeights(c, q)
		h, _ = v.ridge.sample(p)
	}
	offset := 133. + 14.*math.Sin(.237*t+v.tide) + v.tide*6
	// The canopy extends above the terrain. Leave space for the tops
	// and a full downstroke when passing an upwind shoulder.
	if v.Kind == sailBird {
		offset += 22
	}
	if v.Height == 0 {
		return max(ground+93, h+offset)
	}
	sn, cs := math.Sincos(v.Yaw)
	e, n, _ := q.basis()
	if ahead, ok := v.ridge.sample(p.add(e.mul(sn * v.Speed * 1.68)).add(n.mul(cs * v.Speed * 1.68))); ok {
		h = mixHeight(h, ahead, .621)
	}
	rate := airLimit((h+offset-v.Height)*.813, 18.)
	v.climb += airLimit(rate-v.climb, flightStep*5.71)
	return max(ground+67, v.Height+flightStep*v.climb)
}
