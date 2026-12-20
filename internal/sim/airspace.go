package sim

import (
	"math"
	"sync"
)

// Fixed chart positions use signed 10-metre cells. Leave headroom for
// neighbouring volumes and the entire length of the largest moving hull.
// An already commissioned position in the original 192 km cube stays valid.
const closeEnvelope = 192.
const safeBorder = 12.

// Corporation installations use an independent deep-orbit grid. The
// largest private fix still fits in signed millimetres, including Z.
const harborLimitKM = 1280.

type airspaceMap struct {
	Maximum int         `json:"maximum"`
	Harbor  int         `json:"harbor"`
	Inset   map[int]int `json:"inset"`
	Stride  int         `json:"stride"`
}

// One immutable sparse table is shared between the helm, movement validation
// and the client chart. The unmodified stellar survey is the source of truth.
var airspace = sync.OnceValue(func() airspaceMap {
	radii := [...]float64{695700, 1120000, 3100000, 7300, 670000, 50, 18}
	limits := airspaceMap{Maximum: localLimitKM, Harbor: harborLimitKM, Inset: map[int]int{}, Stride: SectorCount}
	limit := func(id, way int, m float64) {
		v := int(math.Floor(m))
		if v >= localLimitKM {
			return
		}
		if v < closeEnvelope {
			panic("local volume would invalidate prior positions")
		}
		key := id + SectorCount*way
		if old, ok := limits.Inset[key]; !ok || v < old {
			limits.Inset[key] = v
		}
	}
	for id, star := range geo.Stars {
		points := make([]axis3, 0, len(star.Ways))
		for way := range star.Ways {
			centre := gridOrigin(id, way)
			for j, b := range points {
				d := centre.sub(b)
				m := max(math.Abs(d.x), math.Abs(d.y), math.Abs(d.z))/2 - safeBorder
				if m < localLimitKM {
					limit(id, way, m)
					limit(id, j, m)
				}
			}
			points = append(points, centre)
			// Clip a box against real spheres, not a surrounding sphere
			// which would cut away safe space near a planet's limb.
			check := func(d axis3, radius float64) {
				if d.length() > radius+safeBorder+localLimitKM*math.Sqrt(3) {
					return
				}
				outside := func(k int) bool {
					r := float64(k)
					v := axis3{max(0, math.Abs(d.x)-r), max(0, math.Abs(d.y)-r), max(0, math.Abs(d.z)-r)}
					return v.dot(v) > (radius+safeBorder)*(radius+safeBorder)
				}
				if outside(localLimitKM) {
					return
				}
				a, b := 0, int(localLimitKM)
				for b-a > 1 {
					m := (a + b) / 2
					if outside(m) {
						a = m
					} else {
						b = m
					}
				}
				limit(id, way, float64(a))
			}
			check(centre, radii[star.Star])
			for _, b := range star.Bodies {
				check(centre.sub(axis3{float64(b[0]), float64(b[1]), float64(b[2])}), float64(b[3]))
			}
		}
	}
	return limits
})

func FlightBounds() any { return airspace() }
func chartLimit(system, way int) float64 {
	if k := farKind(way); (k == moored || k == mooringArc) && farValid(system, way) {
		return harborLimitKM
	}
	if validSector(system) && onChord(way) {
		return localLimitKM
	}
	if !validOrbit(system, way) {
		return closeEnvelope
	}
	if n := airspace().Inset[system+way*SectorCount]; n > 0 {
		return float64(n)
	}
	return localLimitKM
}
func (z *sector) limitKM() float64 {
	if z == nil {
		return localLimitKM
	}
	return chartLimit(z.info.ID, z.info.Orbit)
}
func (z *sector) inside(x, y, w float64) bool {
	return occupies(z.limitKM(), x, y, w)
}
func occupies(r, x, y, z float64) bool {
	return math.Abs(x) <= r && math.Abs(y) <= r && math.Abs(z) <= r
}
func fitsChart(id, way int, x, y, z float64) bool { return occupies(chartLimit(id, way), x, y, z) }
func (z *sector) clamp(x float64) float64 {
	m := z.limitKM()
	return min(m, max(-m, x))
}
