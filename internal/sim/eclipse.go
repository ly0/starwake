package sim

import (
	_ "embed"
	"encoding/json"
	"slices"
	"sync"
)

// Numeric histograms only. No original system, visual model, route, or name
// is stored. The beacon strength is an independent measurement: it cannot be
// inferred from the system class (e.g. two class 4 systems use strength 100).
//
//go:embed orbits.json
var observatory []byte

type orbitSamples struct {
	Sun    [][4]int
	Routes [6][9]int // 1-based index into the published, aggregated passage table.
}

var orbitalData = sync.OnceValue(func() orbitSamples {
	var q orbitSamples
	if json.Unmarshal(observatory, &q) != nil || len(q.Sun) != 38 {
		panic("bad sky measurements")
	}
	for _, rules := range q.Routes {
		for j, code := range rules {
			if code != 0 && (code < 1 || code > len(harbors.Passages) || harbors.Passages[code-1][0] != j+1) {
				panic("unknown route profile")
			}
		}
	}
	return q
})

func distributeSkies(stars []nebularFamily) {
	rings := map[int][]int{}
	for id := range stars {
		band := nightClass(SectorCount + id)
		rings[band] = append(rings[band], id)
	}
	for _, ids := range rings {
		slices.SortFunc(ids, func(a, b int) int { return int(riftMix(a, 313)) - int(riftMix(b, 313)) })
	}
	for _, r := range orbitalData().Sun {
		band, kind, magnitude, n := r[0], r[1], r[2], r[3]
		if n < 1 || len(rings[band]) < n || kind < 1 || kind > 6 || magnitude < 30 || magnitude > 100 {
			panic("bad sky distribution")
		}
		for _, i := range rings[band][:n] {
			stars[i].Effect = kind
			stars[i].Magnitude = magnitude
		}
		rings[band] = rings[band][n:]
	}
}

func nightField(realm int) (int, int) {
	if realm < SectorCount || realm >= SectorCount+reachCount {
		return 0, 0
	}
	sky := &families()[realm-SectorCount]
	return sky.Effect, sky.Magnitude
}
func (p *pilot) skyShift(which int) float64 {
	if p.grid == nil || !uncharted(p.grid.info.Orbit) || farKind(p.grid.info.Orbit) == abyss {
		return 0
	}
	effect, magnitude := nightField(p.grid.realm())
	if effect != which {
		return 0
	}
	return .01 * float64(magnitude)
}
func (p *pilot) heatGain(base int) int {
	return adjusted(base, 1+p.skyShift(5))
}

// A split static never changes its two destination bands. The first leg
// of a class 2 pair leads back to ordinary space. A class 4 pair always
// goes to two different deep regions. Other K-space lanes can wander.
var shoalPairs = [...][2]int{{7, 1}, {7, 3}, {7, 4}, {8, 2}, {9, 5}, {9, 6}}
var distantPairs = [...][2]int{{1, 2}, {1, 3}, {1, 4}, {2, 3}, {2, 4}, {2, 5}, {3, 4}, {3, 5}, {3, 6}, {4, 5}, {4, 6}, {5, 6}}

func splitDestination(realm, branch int) int {
	switch nightClass(realm) {
	case 2:
		return shoalPairs[int(riftMix(realm, 533))%len(shoalPairs)][branch]
	case 4:
		return distantPairs[int(riftMix(realm, 117))%len(distantPairs)][branch]
	}
	return 0
}
func staticCode(realm, branch, band int) int {
	if realm < SectorCount {
		return 0
	}
	class := nightClass(realm)
	if class <= 6 && band >= 1 && band <= 9 {
		if q := orbitalData().Routes[class-1][band-1]; q != 0 {
			return q
		}
	}
	// Shattered additional known-space leg, the central basin and small
	// ship exits use a fixed draw too, with their own mass restrictions.
	return 0
}

// Power is shown in normalized units (0 to 100). Apply the local capacity
// modifier at the module boundary. This keeps reserves portable across
// systems. Navigation receipts are priced separately and do not use this.
func (p *pilot) moduleCost(units int) int {
	if units < 1 {
		return units
	}
	if extra := p.skyShift(4); extra > 0 {
		return adjusted(units, 1/(1+extra))
	}
	return units
}
func (p *pilot) adjustPulse(n int) int {
	if n <= 0 {
		return n
	}
	return adjusted(n, 1-.5*p.skyShift(4))
}
func (p *pilot) ecoRepair(n int) int { return n * (100 + p.heatGain(15)) / 100 }
func (p *pilot) transitFrames(n int) int {
	if f := p.skyShift(2); f > 0 {
		return adjusted(n, 1/(1+.5*f))
	}
	return n
}
