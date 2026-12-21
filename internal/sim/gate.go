package sim

import (
	"math"
)

const (
	gateX, gateY  = -7.8, 10.4
	gateUseKM     = 2.5
	gateDropKM    = 7.8 // Observation ledge for a plain survey / coordinated formation.
	gateHandKM    = 2   // Inside the aperture, still clear of the ring.
	gateRouteKM   = 10  // A navigation computer hands back the final 7.5 km.
	gateArrivalKM = 12.
)

// The smallest metre-aligned sphere centred on the installation that
// encloses every structural vertex. See web/flightbounds.js and the model
// bounds test. A hollow aperture is inside its own transit envelope.
func gateGrade(id, dest int) int {
	a, b := &geo.Stars[id], &geo.Stars[dest]
	if a.Region != b.Region {
		return 2
	}
	if a.Group != b.Group {
		return 1
	}
	return 0
}
func gateRim(id, dest int) int {
	return [...]int{1333, 2085, 2287}[gateGrade(id, dest)]
}
func (e *Entity) rim() float64 { return float64(e.RimM) / 1000 }

// Separate close-range flight volumes. No static mesh, ore deposit, orbital
// station or second gate leaks in from the system's civic harbour.
func (z *sector) gateVolume(dest int) {
	id := z.info.ID
	// The physical station is AU away. A guard protects the apparatus, and
	// liners enter its traffic lane. Empty fields are not valid targets.
	z.port = Entity{}
	z.rocks = nil
	z.objects = make(map[string]*Entity)
	z.gate = Entity{
		ID: gateID(id, dest), Name: wayName(id, z.info.Orbit), Kind: "gate",
		Variant: dest + 1, X: gateX, Y: gateY, RimM: gateRim(id, dest),
	}
	z.objects[z.gate.ID] = &z.gate
	for i := range z.crew {
		a := &z.crew[i]
		switch i {
		case 0, 1:
			if z.info.Security >= .5 || a.ID == "" {
				*a = npc{}
				continue
			}
			a.X = 16. + float64(i)*9
			a.Y = -11. + float64(i)*18
		case 2:
			a.X, a.Y = z.gate.X-5, z.gate.Y-4
		case 3:
			// Registered packet lines enter this approach on their own clock.
			*a = npc{}
			continue
		}
		a.ID = z.localID(a.ID)
		a.home = a.Entity
		z.objects[a.ID] = &a.Entity
	}
}

// Place arriving pilots along one of the approach arcs.
func (z *sector) approach(p *pilot, km float64) (float64, float64) {
	return arrivalPoint(p.ID, &z.gate, km+p.ship.rim())
}

func pilotPhase(pilotID string) uint32 {
	var seed uint32
	for _, ch := range pilotID {
		seed = seed*31 + uint32(ch)
	}
	return seed
}

// Offset along a pilot-specific radial lane, on the traffic side of the
// beacon. This remains the default when no explicit direction was chosen.
func arrivalPoint(pilotID string, hub *Entity, km float64) (float64, float64) {
	seed := pilotPhase(pilotID)
	a := math.Atan2(hub.X, hub.Y) + (float64(seed%997)/996-.5)*.26
	return hub.X - km*math.Sin(a), hub.Y - km*math.Cos(a)
}
func (z *sector) setApproach(p *pilot, km float64) {
	p.ship.X, p.ship.Y = z.approach(p, km)
	p.ship.Z = z.gate.Z
	p.face = p.face.turned(separationVector(&z.gate, &p.ship))
}

// Reconstruct the old 0.9 arrival pads only while loading old saves.
// The old office order, including the distributed secondary customs pads,
// is preserved by the stable office IDs in the new orbital chart.
var priorLanes = [...][2]float64{{-7.1, 26.1}, {-18.85, 20.3}, {24, 3}, {-12, -22}, {5, -25}, {-27, 14}, {-19, -19}, {26, 17}}

func legacyGate(id, way int, ship *Entity) (int, bool) {
	if !hasStation(id, way) || ship.Z != 0 {
		return 0, false
	}
	a := &geo.Stars[id]
	offices := [7]int{}
	// Old arrival pads were allocated before companion ports opened.
	for i, v := range a.Ways[:a.Gates[0]] {
		if v[5] > 0 {
			offices[v[5]] = i
		}
	}
	var aux []int
	for _, i := range offices[2:] {
		if i != 0 {
			aux = append(aux, i)
		}
	}
	seq := 0
	for j, dest := range a.Links {
		pad := 0
		if j >= 3 {
			pad = aux[(j-3)%len(aux)]
		}
		if pad != way {
			continue
		}
		x, y := -11.1, 21.45
		if j != 0 {
			x, y = priorLanes[seq][0], priorLanes[seq][1]
			seq++
		}
		if math.Abs(ship.X-(x+1.92)) < 1e-5 && math.Abs(ship.Y-(y-.56)) < 1e-5 {
			return dest, true
		}
	}
	return 0, false
}
