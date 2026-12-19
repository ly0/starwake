package sim

import (
	"fmt"
	"math"
)

// Static orbit numbers remain small indices into the immutable star chart.
// A midcourse address can be reconstructed from a pilot file without saving
// private marks in the chart or assigning public waypoints. Its bits hold
// two ordered six-bit endpoints, a three-bit drive and a ten-bit tick.
// Epoch 1 uses literal ordered source indices. No static system has
// 64 berths. Source code 63 is reserved for new flights touching a
// relocated central berth (logical index zero). A source of 0 remains
// the founding orbit forever. Reversed indices (source strictly greater
// than destination, excluding the hub alias) identify live chords touching
// a gate relocated by the feeder survey. Ticks are still canonical, from
// the lower logical index to the higher one. See web/midcourse.js.
const (
	currentHubCode = 63
	midBase        = 1 << 25
	midLimit       = 2 * midBase
	// Bit 26 is free outside the frontier range. A second page stores
	// a speed code, so equal drives reconstruct identical positions.
	fleetPage  = 1 << 26
	midPadding = 3000. // Outside the 2400 km departure and arrival turns.
)

func midAddress(i int) bool {
	return i >= midBase && i < midLimit || i >= midBase+fleetPage && i < midLimit+fleetPage || farAddress(i) || onChord(i)
}

var fleetSpeeds = [...]float64{1.5, 2.5, 3, 3.5, 4, 4.5, 5}
var fleetSample [len(fleetSpeeds)]int
var markSpeed [vehicleCount]int

func initMarkSpeeds() {
	for i := legacyShips; i < vehicleCount; i++ {
		slot := -1
		for j, rate := range fleetSpeeds {
			if geo.WarpSpeed[i] == rate {
				slot = j
				if fleetSample[j] == 0 {
					fleetSample[j] = i
				}
				break
			}
		}
		if slot < 0 {
			panic("unknown bookmark speed")
		}
		markSpeed[i] = slot
	}
}

func encodeMidpoint(from, to, hull, step, frames int) int {
	if from > to {
		from, to, step = to, from, frames-step
	}
	// The exact halfway point is shared by all ships and either direction.
	if 2*step == frames {
		hull, step = 0, 0
	}
	page := midBase
	if hull >= legacyShips {
		page += fleetPage
		hull = markSpeed[hull]
	}
	return page + (((from*64+to)*8+hull)*1024 + step)
}

func involvesNewHub(id, a, b int) bool {
	return (a == 0 || b == 0) && geo.Stars[id].FormerHub != nil
}

func flightMark(id, from, to, hull, step, frames int) int {
	address := encodeMidpoint(from, to, hull, step, frames)
	if feederLeg(id, from, to) {
		a, b := min(from, to), max(from, to)
		return midBase + (address & fleetPage) + (b*64+a)*8192 + (address-midBase)%8192
	}
	if involvesNewHub(id, from, to) {
		address += currentHubCode * 64 * 8192
	}
	return address
}

// Historical distances use exactly the arithmetic of orbitAU (normalise
// before subtracting). Old ticks at a drive boundary must be identical.
func originalHub(id int) axis3 {
	q := geo.Stars[id].FormerHub
	return axis3{float64(q[0]), float64(q[1]), float64(q[2])}
}
func originalHubDistance(id, way int) float64 {
	p := originalHub(id)
	x, y, z := orbitPoint(id, way)
	return math.Hypot(math.Hypot(p.x/kmAU-x, p.y/kmAU-y), p.z/kmAU-z)
}

type midFix struct {
	a, b  int
	u     float64
	point axis3
}

// A local coordinate is relative to the *grid* origin. The orbital chart
// identifies the position of the installation, which is offset from that
// origin. Interpolate both origins so every convex combination of legal
// pilot positions remains inside the local navigation envelope.
func gridOrigin(id, i int) axis3 {
	hub := radialAnchor(id, i)
	return waySpace(id, i).add(offsetAtGrid(axis3{}, &hub))
}

func readMidpoint(id, i int) (midFix, bool) {
	if onChord(i) {
		return readChord(id, i)
	}
	if !validSector(id) || !midAddress(i) || farAddress(i) {
		return midFix{}, false
	}
	key := (i &^ fleetPage) - midBase
	step, hull := key%1024, key/1024%8
	if i&fleetPage != 0 {
		if step == 0 || hull >= len(fleetSpeeds) || fleetSample[hull] == 0 {
			return midFix{}, false
		}
		hull = fleetSample[hull]
	}
	a, b := key/8192/64, key/8192%64
	at := orbitEpoch{oldPort: a == 0 && geo.Stars[id].FormerHub != nil, oldGates: true}
	if a == currentHubCode {
		if geo.Stars[id].FormerHub == nil {
			return midFix{}, false
		}
		a = 0
	} else if a > b {
		a, b = b, a
		if !feederLeg(id, a, b) {
			return midFix{}, false
		}
		at = orbitEpoch{}
	}
	if a >= b || !validOrbit(id, b) {
		return midFix{}, false
	}
	f := .5
	if step == 0 {
		if hull != 0 {
			return midFix{}, false
		}
	} else {
		distance := at.distance(id, a, b)
		frames := driveTicks(distance, hull)
		if step >= frames || 2*step == frames {
			return midFix{}, false
		}
		phase := float64(step) / float64(frames)
		f = driveFraction(distance, float64(frames)*.2, at.rate(id, a, b, hull, distance), phase)
	}
	point := (foldTrack{from: at.grid(id, a), to: at.grid(id, b)}).at(f)
	return midFix{a, b, f, point}, true
}

// The ship may save a point along a chord through a moon's shadow, but
// never inside a celestial body or on top of an existing installation.
// These checks also apply when reloading a snapshot or a travel history.
func (m midFix) clear(id int) bool {
	star := &geo.Stars[id]
	if m.point.length() < emitterKM[star.Star]+200 {
		return false
	}
	for _, v := range star.Bodies {
		center := axis3{float64(v[0]), float64(v[1]), float64(v[2])}
		if m.point.sub(center).length() < float64(v[3])+200 {
			return false
		}
	}
	for i := range star.Ways {
		if m.point.sub(waySpace(id, i)).length() < midPadding {
			return false
		}
	}
	return true
}

func validPosition(id, i int) bool {
	if farAddress(i) {
		return farValid(id, i)
	}
	if validOrbit(id, i) {
		return true
	}
	m, ok := readMidpoint(id, i)
	return ok && m.clear(id)
}

// Sample an actual tick, never a requested position. The action, energy,
// calibration and destination are unchanged. A command delayed until the
// next leg cannot create a mark in the wrong system or arrival volume.
func (z *sector) markInFlight(p *pilot, c Command) {
	id, from, to := z.info.ID, z.info.Orbit, p.voyage.To
	if !p.crossing() || c.Origin != id+1 || c.Item != from || c.Value != to {
		p.notice("航程已改变，未保存途中位置")
		return
	}
	if !validOrbit(id, from) || !validOrbit(id, to) {
		p.notice("请在两个固定航点之间记录途中位置")
		return
	}
	if len(p.Markers) >= bookmarkLimit {
		p.notice("航标已满，请先整理个人航标")
		return
	}
	step, frames := p.slipTicks, p.voyage.Frames
	if step <= 0 || step >= frames || p.Inbound == nil && frames >= 1024 {
		p.notice("尚未进入可记录航段")
		return
	}
	fraction := p.crossingFraction(step)
	physical := z.pilotTrack(p).at(fraction)
	var way int
	var m midFix
	var ok bool
	if p.Inbound != nil {
		way, m, ok = markByDistance(id, from, to, fraction, physical)
	} else {
		way = flightMark(id, from, to, p.pace(), step, frames)
		m, ok = readMidpoint(id, way)
	}
	if !ok || !m.clear(id) {
		p.notice("距航点或天体太近，请在深空记录")
		return
	}
	for _, q := range p.Markers {
		if q.ID == id && q.Orbit == way {
			p.notice("已记录这处途中位置 · " + q.Name)
			return
		}
	}
	delta := physical.sub(m.point)
	// The projected trajectory and the origin are two double-precision
	// positions up to tens of billions of km from the sun. Permit the last
	// few centimetres of numerical error at an exact movement boundary.
	// Keep millimetres in the personal file. Ordinary broadcasts still
	// describe ships at a ten-metre resolution.
	limit := chartLimit(id, way)
	local := func(v float64) float64 { return math.Round(max(-limit, min(limit, v))*1e6) / 1e6 }
	if max(math.Abs(delta.x), math.Abs(delta.y), math.Abs(delta.z)) > limit+.0001 {
		p.notice("坐标超出本地航区，未保存")
		return
	}
	name := clean(c.Note, 24)
	if name == "" {
		name = fmt.Sprintf("%s · 航程 %.1f%%", geo.Stars[id].Name, fraction*100)
	}
	p.Markers = append(p.Markers, bookmark{way, id, name, local(delta.x), local(-delta.y), local(delta.z)})
	p.dirty()
	if !p.flagRelaySite(id, way) {
		p.notice("已保存深空航标 · " + name)
	}
}

func (home *sector) deepArrival(way int) *sector {
	if home.deep == nil {
		home.deep = make(map[int]*sector)
	}
	if z := home.deep[way]; z != nil {
		return z
	}
	z := &sector{world: home.world, info: home.info, basePrice: home.basePrice, neighbors: home.neighbors,
		objects: make(map[string]*Entity), players: make(map[string]*pilot)}
	z.info.Orbit = way
	z.prepareReach()
	home.openGrid(z)
	home.deep[way] = z
	return z
}
