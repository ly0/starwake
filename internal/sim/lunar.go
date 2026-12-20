package sim

import "math"

// A moon is addressed within its parent system. The bridge between a
// published orbit (K space) and an isolated orbit (the reaches) is local.
// The low 12 bits carry the planet and moon. A traditional tower occupies
// the opposite arc from the single industrial lease.
func moonWay(realm, planet, moon int) int {
	if !planetOK(realm, planet) || moon < 1 || moon > moonCensus(realm, planet) {
		return -1
	}
	if realm >= SectorCount {
		return farWay(realm, outerPlanet, planet+moon*16, 0)
	}
	g := &geo.Stars[realm]
	j := 0
	for i := 5 + g.Planets; i < 5+len(g.Bodies); i++ {
		f := g.Ways[i]
		if f[2] == planet && f[3] > 0 {
			j++
			if j == moon {
				return i
			}
		}
	}
	return -1
}
func arcWay(realm, planet, moon int, keep bool) int {
	token := planet + 16*moon
	if keep {
		token += 4096
	}
	return farWay(realm, mooringArc, token, 0)
}
func arcBody(way int) (int, int, bool) {
	n := (way >> 8) & (tokenMod - 1)
	return n & 15, (n >> 4) & 255, n&4096 != 0
}
func validArc(id, way int) bool {
	if !validSector(id) || farStage(way) != 0 {
		return false
	}
	realm := realmOf(id, way)
	if realm < 0 {
		return false
	}
	planet, moon, tower := arcBody(way)
	return moonWay(realm, planet, moon) >= 0 && arcWay(realm, planet, moon, tower) == way
}
func arcPosition(id, way int) axis3 {
	realm := realmOf(id, way)
	planet, moon, keep := arcBody(way)
	base := moonWay(realm, planet, moon)
	if base < 0 {
		return axis3{}
	}
	theta := float64(riftMix(realm, planet*512+moon)%360) * math.Pi / 180
	gap := 24000. + float64(riftMix(planet*512+moon, realm)%32000)
	if keep {
		gap *= -1
	}
	return waySpace(id, base).add(axis3{math.Cos(theta) * gap, math.Sin(theta) * gap, gap * .5})
}
func (x *stead) lunarSeat() bool {
	return x != nil && (x.starbase() || x.refinery() || x.well())
}
func (x *stead) refinery() bool { return x != nil && (x.Item == 5344 || x.Item == 5345) }
func (x *stead) well() bool     { return x != nil && x.Item == 5348 }
func (x *stead) satellite() int {
	if !x.lunarSeat() {
		return 0
	}
	if farKind(x.Way) == mooringArc {
		_, n, _ := arcBody(x.Way)
		return n
	}
	return 1 // Already built installations remain on their original moon.
}
func (x *stead) accurateOrbit() bool {
	if x.mobile() {
		return true
	}
	if stellarWay(x.Way) {
		return x.Item == jurisdictionHub && x.Planet == 0 && x.Pad == ([3]float64{}) && x.Azimuth == 0 && farValid(x.Realm, x.Way)
	}
	if farKind(x.Way) == moored {
		return true
	}
	if farKind(x.Way) == mooringArc && !x.portPlot() && x.plotType() {
		no, _, _ := arcBody(x.Way)
		return no == x.Planet && validSector(x.Realm)
	}
	if farKind(x.Way) != mooringArc || !x.lunarSeat() {
		return false
	}
	no, _, tower := arcBody(x.Way)
	return no == x.Planet && tower == x.starbase()
}
func (h *clearingHouse) placeMoon(x *stead, n int, now int64) bool {
	if moonWay(x.Realm, x.Planet, n) < 0 || !x.lunarSeat() {
		return false
	}
	x.Way = arcWay(x.Realm, x.Planet, n, x.starbase())
	site := x.dot()
	for _, other := range h.Yards {
		if other.Indoor || other.Realm != x.Realm || other.expired(now) {
			continue
		}
		if other.lunarSeat() && x.Planet == other.Planet && n == other.satellite() && x.starbase() == other.starbase() {
			return false
		}
		if !other.mobile() && site.sub(other.dot()).length() < 2048 {
			return false
		}
	}
	return true
}

type lunarFraction struct {
	Ore   int `json:"ore"`
	Parts int `json:"parts"`
}

// An original geological map. All consumers use the same integer fractions
// (basis points), including the auto drill and the player's in-flight probe.
// Only the two remote security bands can carry R8, R16, R32 and R64 seams.
func lunarComposition(realm, planet, moon int) []lunarFraction {
	seed := int(riftMix(realm, planet*512+moon))
	scale := func(n, offset int) int { return int(riftMix(seed, offset) % uint32(n)) }
	count := 2 + scale(3, 1)
	rare := realm < SectorCount && territorySecurity(realm) < .5
	rem := 10000
	out := make([]lunarFraction, 0, count)
	var reserved [20]bool
	for i := 0; i < count; i++ {
		rank := 0
		if rare && i > 0 {
			switch v := scale(1000, 3+i); {
			case v < 24:
				rank = 4
			case v < 113:
				rank = 3
			case v < 318:
				rank = 2
			case v < 713:
				rank = 1
			}
		}
		a := scale(4, 21+i)
		for reserved[rank*4+a] {
			a = (a + 1) % 4
		}
		family := rank*4 + a
		reserved[family] = true
		share := rem
		if i < count-1 {
			share = rem * (39 + scale(22, i+30)) / 100
		}
		rem -= share
		out = append(out, lunarFraction{lunarFeed + family*3, share})
	}
	return out
}
