package sim

import (
	"math"
	"slices"
)

// A flight record and a free-space fix predate only the most recent gate
// relocation. Optical plates can be older and retain the founding addresses.
// The two charts therefore cannot be substituted for each other.
func relocatedGate(id, way int) bool {
	return validSector(id) && slices.Contains(geo.Stars[id].FeederSurvey, way)
}
func feederLeg(id, a, b int) bool {
	return relocatedGate(id, a) || relocatedGate(id, b)
}

type orbitEpoch struct {
	oldPort  bool
	oldGates bool
}

func (at orbitEpoch) way(id, i int) [7]int {
	s := &geo.Stars[id]
	if at.oldGates && relocatedGate(id, i) {
		return s.OriginGates[i]
	}
	w := s.Ways[i]
	if at.oldPort && i == 0 && s.FormerHub != nil {
		h := s.FormerHub
		w[0], w[1], w[6] = h[0], h[1], h[2]
	}
	return w
}

// Midcourse addresses contain their own epoch. Their coordinates must
// not be shifted a second time by the date of the connecting passage.
func (at orbitEpoch) point(id, i int) axis3 {
	if midAddress(i) {
		return waySpace(id, i)
	}
	p := at.way(id, i)
	return axis3{float64(p[0]), float64(p[1]), float64(p[6])}
}
func (at orbitEpoch) distance(id, a, b int) float64 {
	x, y := at.point(id, a), at.point(id, b)
	return math.Hypot(math.Hypot(x.x/kmAU-y.x/kmAU, x.y/kmAU-y.y/kmAU), x.z/kmAU-y.z/kmAU)
}
func (at orbitEpoch) grid(id, i int) axis3 {
	hub := radialAnchor(id, i)
	return at.point(id, i).add(offsetAtGrid(axis3{}, &hub))
}
func (at orbitEpoch) rate(id, a, b, hull int, au float64) float64 {
	speed := geo.WarpSpeed[hull]
	if exitAt(id, a) >= 0 && exitAt(id, b) >= 0 {
		x, y := at.way(id, a), at.way(id, b)
		if x[2] > 0 && x[2] == y[2] {
			return min(speed, au/1.92)
		}
	}
	return speed
}
