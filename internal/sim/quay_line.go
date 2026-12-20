package sim

import "math"

// The 64 sill measurements are already in local east, north, up axes
// with the default unrotated casting. Keep the same datum for old saves.
// Advancing a bearing clockwise from north rotates east/north clockwise.
const defaultPortYaw = .65

type quayLine struct {
	number    int
	sill, out axis3 // sill is measured from the installation's centre
	width     float64
}

func berthDoor(item int, face heading, rim float64, index int) (quayLine, bool) {
	k := item - 5332
	if k < 0 || k >= len(installedDoors) || index < 0 || index >= len(installedDoors[k]) || rim <= 0 {
		return quayLine{}, false
	}
	q := installedDoors[k][index]
	sill, dir := axis3{q[0], q[1], q[2]}, axis3{q[3], q[4], 0}
	if face.valid() {
		s, c := math.Sincos(math.Pi - float64(face[0])/angleSteps - defaultPortYaw)
		rotate := func(v axis3) axis3 { return axis3{c*v.x - s*v.y, s*v.x + c*v.y, v.z} }
		sill, dir = rotate(sill), rotate(dir)
	}
	return quayLine{index + 1, sill.mul(rim), dir.direction(), q[5] * rim}, true
}

// Intersect a horizontal ray through the actual aperture with the
// external transfer sphere. Preserve the height and lateral offset of
// the model's door even on an asymmetric shipyard.
func (l quayLine) threshold(radius float64) (axis3, bool) {
	along := l.sill.dot(l.out)
	offset := l.sill.sub(l.out.mul(along))
	d := radius*radius - offset.dot(offset)
	if d <= 0 {
		return axis3{}, false
	}
	intercept := math.Sqrt(d)
	if intercept < along-1e-7 {
		return axis3{}, false
	}
	return offset.add(l.out.mul(intercept)), true
}

// A launch uses the nearest empty release shell before widening out.
// Test whole service runs as well as the live occupants. Service craft
// may have temporarily disappeared through their door during this tick.
func (z *sector) freeQuay(p *pilot, pt axis3, rim float64) bool {
	if z == nil {
		return true
	}
	for _, q := range z.pilots {
		if q != p && !q.Docked && !q.crossing() && q.position().sub(pt).length() < clearance(&p.ship, &q.ship, .12) {
			return false
		}
	}
	if z.portShips != nil {
		for _, d := range z.portShips.docks {
			for i := range d.runs {
				run := &d.runs[i]
				if run.job == nil {
					continue
				}
				safe := rim + portLibrary().traffic[run.job.model-8] + hullPadding + .12
				if laneDistance2(run.inner, run.outer, pt) < safe*safe {
					return false
				}
			}
		}
	}
	return true
}

type pierAdvice struct {
	Berth int     `json:"berth"`
	Total int     `json:"total"`
	Out   heading `json:"out"`
	Gap   int     `json:"gap"`
}
type pierRelease struct {
	spot    axis3
	lane    quayLine
	reading pierAdvice
}

func quayCount(item int) int {
	i := item - 5332
	if i < 0 || i >= len(installedDoors) {
		return 0
	}
	return len(installedDoors[i])
}

func releasePier(z *sector, p *pilot, item int, face heading, center axis3, rim float64, way int) (pierRelease, bool) {
	count := quayCount(item)
	if count == 0 {
		return pierRelease{}, false
	}
	seed := int(pilotPhase(p.ID)) % count
	hull := approachRadius(&p.ship)
	for k := range 16 {
		radius := rim + hull + .54 + float64(k)*max(1., 2*hull+.35)
		for i := range count {
			lane, ok := berthDoor(item, face, rim, (seed+i)%count)
			if !ok {
				continue
			}
			mark, ok := lane.threshold(radius)
			if !ok {
				continue
			}
			pt := center.add(mark)
			if !fitsChart(p.sector, way, pt.x, pt.y, pt.z) || !z.freeQuay(p, pt, hull) {
				continue
			}
			return pierRelease{pt, lane, pierAdvice{lane.number, count, heading{}.turned(lane.out), int(math.Round((radius - rim - p.ship.rim()) * 1000))}}, true
		}
	}
	return pierRelease{}, false
}

func (z *sector) readDeparture(p *pilot) pierAdvice {
	if p.Action == "dock" && p.landing.pier.Berth > 0 {
		return p.landing.pier
	}
	if p.Inbound != nil && p.Inbound.Pier.Berth > 0 {
		return p.Inbound.Pier
	}
	if p.Docked && p.Citadel != 0 && p.Shuttle.Total == 0 {
		if e := z.posts[p.Citadel]; e != nil {
			if turn, ok := releasePier(z, p, e.Variant, e.Face, flightCenter(&e.Entity), e.rim(), z.info.Orbit); ok {
				return turn.reading
			}
		}
	}
	return pierAdvice{}
}

// The launch station and receiving station can be simulated on different
// workers. Only the immutable doorway coordinates are consulted for an
// incoming ship. Do not reach across the flight grid to read traffic.
func incomingPier(item int, face heading, rim, radius float64, source axis3) (quayLine, axis3, bool) {
	var best quayLine
	var mark axis3
	distance := math.Inf(1)
	for i := range quayCount(item) {
		line, ok := berthDoor(item, face, rim, i)
		if !ok {
			continue
		}
		pt, ok := line.threshold(radius)
		if !ok {
			continue
		}
		delta := source.sub(pt)
		if delta.dot(pt) <= 0 || delta.dot(line.out) <= 0 {
			continue
		}
		if d := delta.dot(delta); d < distance {
			best, mark, distance = line, pt, d
		}
	}
	return best, mark, best.number > 0
}

func (l quayLine) advice(item int, gap int) pierAdvice {
	if l.number == 0 {
		return pierAdvice{}
	}
	return pierAdvice{l.number, quayCount(item), heading{}.turned(l.out), gap}
}
