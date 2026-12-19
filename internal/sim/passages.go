package sim

import (
	"math"
	"slices"
)

// An arrival is committed once, under the world lock that moves the pilot.
// Profiles and brief messages may still be encoding an older version. Treat
// every published book, slice and leg as immutable.
const recentPassages = 18
const (
	moonCall = iota
	orbitalPass
	outerPass
	twinPass
	localCrossing
	groupCrossing
	regionCrossing
	passageSeals
)

type travelLeg struct {
	CurrentGate bool      `json:"currentGate,omitempty"` // only passages touching a newly orbital feeder
	CurrentHub  bool      `json:"currentHub,omitempty"`  // only passages involving a relocated hub
	Meter       foldMeter `json:"charge,omitzero"`
	From        int       `json:"from"` // system + orbit*SectorCount, including non-port grids
	To          int       `json:"to"`
	At          int64     `json:"at"` // authoritative arrival, milliseconds since Unix epoch
	Hull        int       `json:"hull"`
	AU          float64   `json:"au,omitempty"` // orbital beacon to beacon
	LY          float64   `json:"ly,omitempty"` // primary to primary for a jump
}

type travelBook struct {
	Folds    int64                    `json:"folds"`
	Jumps    int64                    `json:"jumps"`
	AU       float64                  `json:"au"`
	LY       float64                  `json:"ly"`
	Started  int64                    `json:"started"`
	Seen     []uint16                 `json:"seen"`
	Legs     []travelLeg              `json:"legs"` // most recent first
	First    [passageSeals]*travelLeg `json:"first"`
	LongFold *travelLeg               `json:"longFold,omitempty"`
	LongJump *travelLeg               `json:"longJump,omitempty"`
}

func (v travelLeg) endpoints() (a, i, b, j int) {
	return v.From % SectorCount, v.From / SectorCount, v.To % SectorCount, v.To / SectorCount
}

// Each seal corresponds to one of the geographic relationships, never to
// a specific route. Any equivalent pair in the universe qualifies.
func (v travelLeg) seal() int {
	a, i, b, j := v.endpoints()
	origin, dest := &geo.Stars[a], &geo.Stars[b]
	if a != b {
		switch {
		case origin.Region != dest.Region:
			return regionCrossing
		case origin.Group != dest.Group:
			return groupCrossing
		default:
			return localCrossing
		}
	}
	if midAddress(i) || midAddress(j) {
		return -1
	}
	at := orbitEpoch{oldGates: !v.CurrentGate}
	first, last := at.way(a, i), at.way(a, j)
	left, right := exitAt(a, i) >= 0, exitAt(a, j) >= 0
	if left && right && first[2] != 0 && first[2] == last[2] {
		return twinPass
	}
	if left && last[5] != 0 || right && first[5] != 0 {
		if left && first[2] != 0 || right && last[2] != 0 {
			return orbitalPass
		}
		return outerPass
	}
	if first[5] != 0 && last[5] != 0 && (first[3] != 0 || last[3] != 0) {
		return moonCall
	}
	return -1
}

func includeSystem(seen []uint16, id int) []uint16 {
	k, ok := slices.BinarySearch(seen, uint16(id))
	if ok {
		return seen
	}
	dst := make([]uint16, len(seen)+1)
	copy(dst, seen[:k])
	dst[k] = uint16(id)
	copy(dst[k+1:], seen[k:])
	return dst
}

// Only successful transfers call this method. Calibration, rejected commands,
// intra-grid movement, docking, respawns and loading a profile are excluded.
func (p *pilot) recordPassage(from, to *sector, ms int64) {
	p.recordMeteredPassage(from, to, ms, foldMeter{})
}
func (p *pilot) recordMeteredPassage(from, to *sector, ms int64, reading foldMeter) {
	a, b := from.info.ID, to.info.ID
	i, j := from.info.Orbit, to.info.Orbit
	v := travelLeg{From: a + i*SectorCount, To: b + j*SectorCount, At: ms, Hull: p.Class, Meter: reading}
	v.CurrentGate = relocatedGate(a, i) || relocatedGate(b, j)
	next := travelBook{Started: ms}
	if p.Travel != nil {
		next = *p.Travel
	}
	if a == b {
		v.CurrentHub = involvesNewHub(a, i, j)
		v.AU = orbitAU(a, i, j)
		next.Folds++
		next.AU += v.AU
		if next.LongFold == nil || next.LongFold.AU < v.AU {
			next.LongFold = &v
		}
	} else {
		v.LY = heliocentric(a, b).length() / lightYearKM
		next.Jumps++
		next.LY += v.LY
		if next.LongJump == nil || next.LongJump.LY < v.LY {
			next.LongJump = &v
		}
	}
	next.Seen = includeSystem(includeSystem(next.Seen, a), b)
	if k := v.seal(); k >= 0 && next.First[k] == nil {
		next.First[k] = &v
	}
	history := make([]travelLeg, 1+min(len(next.Legs), recentPassages-1))
	history[0] = v
	copy(history[1:], next.Legs)
	next.Legs = history
	p.Travel = &next
}

func (t *travelBook) validLeg(v travelLeg) bool {
	if v.From < 0 || v.To < 0 || v.From == v.To || v.At < 0 || v.Hull < 0 || v.Hull >= vehicleCount {
		return false
	}
	a, i, b, j := v.endpoints()
	if !validPosition(a, i) || !validPosition(b, j) {
		return false
	}
	if _, ok := slices.BinarySearch(t.Seen, uint16(a)); !ok {
		return false
	}
	if _, ok := slices.BinarySearch(t.Seen, uint16(b)); !ok {
		return false
	}
	moved := a == b && involvesNewHub(a, i, j)
	if v.CurrentGate && (!relocatedGate(a, i) && !relocatedGate(b, j) || moved && !v.CurrentHub) {
		return false
	}
	if v.CurrentHub && !moved {
		return false
	}
	if a == b {
		// Validate both mileage and capacitor use against the dated
		// survey. Do not infer an epoch from a rounded displayed range.
		at := orbitEpoch{oldPort: moved && !v.CurrentHub, oldGates: !v.CurrentGate}
		distance := at.distance(a, i, j)
		return v.Meter.valid(v, distance) && t.LongFold != nil && v.LY == 0 && v.AU > 0 && v.AU <= t.AU && v.AU <= t.LongFold.AU && math.Abs(distance-v.AU) <= 1e-10
	}
	return v.Meter == (foldMeter{}) && t.LongJump != nil && v.AU == 0 && v.LY > 0 && v.LY <= t.LY && v.LY <= t.LongJump.LY && exitAt(a, i) == b && exitAt(b, j) == a && math.Abs(heliocentric(a, b).length()/lightYearKM-v.LY) <= 1e-11
}
func (t *travelBook) valid() bool {
	if t == nil {
		return true
	}
	if t.Started < 0 || len(t.Seen) == 0 || len(t.Seen) > SectorCount || t.Folds < 0 || t.Jumps < 0 || t.Folds > 1<<51 || t.Jumps > 1<<51 || t.Folds+t.Jumps == 0 || int64(len(t.Legs)) != min(t.Folds+t.Jumps, int64(recentPassages)) {
		return false
	}
	for i, id := range t.Seen {
		if !validSector(int(id)) || i > 0 && t.Seen[i-1] >= id {
			return false
		}
	}
	if (t.Folds > 0) != (t.LongFold != nil) || (t.Jumps > 0) != (t.LongJump != nil) || (t.Folds == 0) != (t.AU == 0) || (t.Jumps == 0) != (t.LY == 0) || !(t.AU >= 0 && t.AU <= float64(t.Folds)*1000 && t.LY >= 0 && t.LY <= float64(t.Jumps)*100) {
		return false
	}
	if t.LongFold != nil && (t.LongFold.AU <= 0 || !t.validLeg(*t.LongFold)) {
		return false
	}
	if t.LongJump != nil && (t.LongJump.LY <= 0 || !t.validLeg(*t.LongJump)) {
		return false
	}
	var folds, jumps int64
	var au, ly float64
	for _, v := range t.Legs {
		if !t.validLeg(v) {
			return false
		}
		if k := v.seal(); k >= 0 && t.First[k] == nil {
			return false
		}
		if v.AU > 0 {
			folds++
			au += v.AU
		} else {
			jumps++
			ly += v.LY
		}
	}
	if folds > t.Folds || jumps > t.Jumps || au > t.AU+1e-9 || ly > t.LY+1e-9 {
		return false
	}
	if folds == t.Folds && math.Abs(au-t.AU) > 1e-9 || jumps == t.Jumps && math.Abs(ly-t.LY) > 1e-9 {
		return false
	}
	for k, stamp := range t.First {
		if stamp != nil && (!t.validLeg(*stamp) || stamp.seal() != k) {
			return false
		}
	}
	return true
}
