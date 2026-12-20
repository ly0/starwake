package sim

import (
	"fmt"
	"math"
)

// Survey addresses retain the host, not the ID of an installation. Token
// zero denotes the primary. Positive tokens are either the 1-based survey
// number, or the established deep-space planet and moon pair.
type skyBody struct {
	Realm, Index, Planet, Moon, Terrain, Spectral int
	Center                                        axis3
	Radius                                        float64
}

func (b skyBody) orbit() int { return farWay(b.Realm, observationOrbit, b.Index, 0) }

func (b skyBody) name() string {
	if b.Index == 0 {
		return realmName(b.Realm) + "主星"
	}
	if b.Realm < SectorCount {
		return planetName(b.Realm, 4+b.Index)
	}
	name := outerName(b.Realm, b.Planet)
	if b.Moon != 0 {
		name += fmt.Sprintf("-%d", b.Moon)
	}
	return name
}

// Calibrate the sphere in the same frame as the optical survey. The
// historical deep-space table describes a navigation fix, not the centre.
func bodyAt(realm, index int) (skyBody, bool) {
	if !knownRealm(realm) || index < 0 || index >= tokenMod {
		return skyBody{}, false
	}
	s := &geo.Stars[hostStar(realm)]
	b := skyBody{Realm: realm, Index: index, Spectral: s.Star, Terrain: -1}
	if index == 0 {
		b.Radius = emitterKM[b.Spectral]
		return b, true
	}
	if realm < SectorCount {
		if index > len(s.Bodies) {
			return skyBody{}, false
		}
		w, r := s.Ways[4+index], s.Bodies[index-1]
		b.Planet, b.Moon, b.Terrain = w[2], w[3], w[4]
		b.Center = axis3{float64(r[0]), float64(r[1]), float64(r[2])}
		b.Radius = float64(r[3])
		return b, true
	}
	no, moon := index&15, index>>4
	if !planetOK(realm, no) || moon > moonCensus(realm, no) {
		return skyBody{}, false
	}
	b.Planet, b.Moon = no, moon
	seed := riftMix(realm, farWay(realm, outerPlanet, index, 0))
	theta := float64(seed) / 4294967296 * 2 * math.Pi
	lane := 1.72 + float64(seed%71)*.01
	b.Radius = float64(outerRadius(realm, no))
	b.Terrain = [...]int{0, 7, 4, 0, 3, 1, 2, 6, 5, 4}[climate(realm, no)]
	if moon > 0 {
		b.Radius = max(243, min(math.Round(b.Radius*.58), 490+float64(seed%3240)))
		lane = 2.64 + float64(seed%71)*.01
		b.Terrain = 4
	}
	sn, cs := math.Sincos(theta)
	b.Center = orbitalGlass(realm, no, moon).add(axis3{lane * cs, lane * sn, -1.45}.mul(b.Radius))
	return b, true
}

func bodyOrbit(id, way int) (skyBody, bool) {
	if farKind(way) != observationOrbit || farStage(way) != 0 || !validSector(id) {
		return skyBody{}, false
	}
	if uncharted(way) && nightIndex()[id] < SectorCount {
		return skyBody{}, false
	}
	return bodyAt(realmOf(id, way), stellarAngle(way))
}

// The navigation point is in illuminated free space. A tilted approach
// gives the pilot a terminator and an unobstructed view of the horizon.
// km, east/south/up. The client's ephemeral projection uses the same
// construction. Ownership or removal of a station cannot move this fix.
func (b skyBody) position() axis3 {
	theta := float64(riftMix(b.Realm, b.Index+913)) / 4294967296 * 2 * math.Pi
	// The main ring ends at 2.21 radii. Set an inclined sight line
	// above the ring sheet so an arriving ship can see the far limb.
	ring := b.Moon == 0 && (b.Terrain == 1 || b.Terrain == 6)
	if ring {
		theta = math.Pi*.5 + .46*math.Sin(theta)
	}
	sn, cs := math.Sincos(theta)
	if b.Index == 0 {
		return axis3{cs, sn, .37}.direction().mul(3.75*b.Radius + 1100)
	}
	light := b.Center.direction().mul(-1)
	east := axis3{-light.y, light.x, 0}.direction()
	north := light.cross(east)
	tangent := east.mul(.6 * cs).add(north.mul(.6 * sn))
	radius := 1.7*b.Radius + 1200
	if ring {
		radius = 3.6*b.Radius + 1200
	}
	p := b.Center.add(light.mul(.8).add(tangent).mul(radius))
	// Small moons sometimes have a receiving terminal exactly where
	// this crescent would be. Mirror the viewing angle, then raise the
	// orbit if both arcs would overlap the published arrival volume.
	unsafe := func(pt axis3) bool {
		if b.Realm < SectorCount {
			for _, w := range geo.Stars[b.Realm].Ways {
				delta := pt.sub(axis3{float64(w[0]), float64(w[1]), float64(w[6])})
				if delta.dot(delta) < 1450*1450 {
					return true
				}
			}
			return false
		}
		return pt.sub(orbitalGlass(b.Realm, b.Planet, b.Moon)).length() < 1450
	}
	if unsafe(p) {
		dir := light.mul(.8).sub(tangent)
		p = b.Center.add(dir.mul(radius))
		if unsafe(p) {
			p = b.Center.add(dir.mul(3100 + radius))
		}
	}
	return p
}

func celestialOrder(id, from int, c Command) bool {
	if c.Op != "arrivalOrbit" && c.Op != "transferOrbit" && c.Op != "standby" {
		return false
	}
	if c.Lane != 0 || c.Mode != "" || uncharted(from) != uncharted(c.Value) || farKind(from) == abyss {
		return false
	}
	_, ok := bodyOrbit(id, c.Value)
	return ok
}
