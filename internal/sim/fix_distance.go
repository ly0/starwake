package sim

import "math"

// Version 3 deep fixes encode a position along the ordered chord, independent
// of the ship, velocity, acceleration law and elapsed ticks. One grid is shared
// by both directions. Store the remaining metres in the ordinary private XYZ
// fields. This page does not overlap any historical, expedition or night page.
// Even the largest address multiplied by SectorCount is an exact JS integer.
const (
	chordBase  = 1 << 39
	chordSteps = 1 << 27
	chordCells = 9
	chordPairs = orbitCount * (orbitCount - 1) / 2
	chordLimit = chordBase + chordPairs*chordCells*chordSteps
	chordShift = 128.
)

func onChord(i int) bool { return i >= chordBase && i < chordLimit }

// The central origin is sufficient in ordinary flight. The eight satellite
// origins preserve the original split at 192 km. Their addresses remain
// stable for prior bookmarks. Each cell may now span 304 km per side of
// its origin, allowing an outbound leg from the extended envelope.
// At the greatest chart distance half a sample is under 116 km, so adding
// 128 km in the sign of each residual always brings it back into the box.
func cellBias(n int) axis3 {
	if n == 0 {
		return axis3{}
	}
	n--
	at := func(mask int) float64 {
		if n&mask != 0 {
			return chordShift
		}
		return -chordShift
	}
	return axis3{at(1), at(2), at(4)}
}
func readChord(id, i int) (midFix, bool) {
	if !validSector(id) || !onChord(i) {
		return midFix{}, false
	}
	key := i - chordBase
	bin, block := key%chordSteps, key/chordSteps
	if bin == 0 {
		return midFix{}, false
	}
	a, cell := block/chordCells, block%chordCells
	b := 1
	for a >= b {
		a -= b
		b++
	}
	if b >= orbitCount || !validOrbit(id, b) {
		return midFix{}, false
	}
	u := float64(bin) / chordSteps
	base := (foldTrack{from: gridOrigin(id, a), to: gridOrigin(id, b)}).at(u)
	return midFix{a, b, u, base.add(cellBias(cell))}, true
}

func markByDistance(id, from, to int, part float64, actual axis3) (int, midFix, bool) {
	if from == to || !validOrbit(id, from) || !validOrbit(id, to) || !(part > 0 && part < 1) {
		return 0, midFix{}, false
	}
	if from > to {
		from, to, part = to, from, 1-part
	}
	index := int(math.Round(part * chordSteps))
	if index <= 0 || index >= chordSteps {
		return 0, midFix{}, false
	}
	key := chordBase + (to*(to-1)/2+from)*chordCells*chordSteps + index
	m, ok := readChord(id, key)
	if !ok {
		return 0, midFix{}, false
	}
	delta := actual.sub(m.point)
	if !occupies(closeEnvelope, delta.x, delta.y, delta.z) {
		cell := 1
		if delta.x > 0 {
			cell += 1
		}
		if delta.y > 0 {
			cell += 2
		}
		if delta.z > 0 {
			cell += 4
		}
		m.point = m.point.add(cellBias(cell))
		key += cell * chordSteps
		delta = actual.sub(m.point)
		if !fitsChart(id, key, delta.x, delta.y, delta.z) {
			return 0, midFix{}, false
		}
	}
	return key, m, true
}
