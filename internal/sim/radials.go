package sim

// A private order may select a side of a remote installation. It never
// supplies an XYZ point in the arrival volume. All bearings are fixed by
// this epoch of the chart. See web/approachplan.js for the preview.
const (
	laneTraffic = iota
	laneOrigin
	laneAbove
	laneBelow
	laneReference
)

// Read the immutable layout without creating, locking or even reading
// the destination sector while accepting a command in the origin sector.
func radialAnchor(id, to int) Entity {
	if n := shelterIndex(id, to); n >= 0 {
		return shelterSites[n].beacon()
	}
	if midAddress(to) || stellarWay(to) {
		return Entity{}
	}
	if dest := exitAt(id, to); dest >= 0 {
		return Entity{X: gateX, Y: gateY, RimM: gateRim(id, dest)}
	}
	h := harbourAt(id, to)
	hub := Entity{X: firstPierX, Y: firstPierY}
	if h.pattern >= 0 {
		h.place(&hub, geo.Anchorages[h.pattern][0])
	}
	return hub
}

// Chart coordinates in km are east, south, height. Keep the large
// interstellar offset out of same-system and planet-to-station baselines.
func waySpace(id, way int) axis3 {
	if farAddress(way) {
		return reachPoint(id, way)
	}
	if midAddress(way) {
		m, _ := readMidpoint(id, way)
		return m.point
	}
	v := geo.Stars[id].Ways[way]
	return axis3{float64(v[0]), float64(v[1]), float64(v[6])}
}
func chartDirection(from, to axis3) axis3 {
	d := to.sub(from)
	d.y = -d.y
	return d.direction()
}

func radialPoint(pilot string, id, from, to int, hub *Entity, km float64, lane int) (axis3, bool) {
	var n axis3
	switch lane {
	case laneTraffic:
		x, y := arrivalPoint(pilot, hub, km)
		return axis3{x, y, hub.Z}, fitsChart(id, to, x, y, hub.Z)
	case laneOrigin:
		n = chartDirection(waySpace(id, to), waySpace(id, from))
	case laneAbove:
		n.z = 1
	case laneBelow:
		n.z = -1
	case laneReference:
		var reference axis3
		if dest := exitAt(id, to); dest >= 0 {
			// Direction to the return gate includes the offset of both gates
			// from their primaries. Using the far star alone would be inexact.
			far := gateGrid(dest, id)
			if far < 0 {
				return axis3{}, false
			}
			reference = heliocentric(id, dest).add(waySpace(dest, far))
		} else {
			a := &geo.Stars[id]
			parent := a.bodyIndex(to)
			if !hasStation(id, to) || parent < 0 || parent >= len(a.Bodies) {
				return axis3{}, false
			}
			b := a.Bodies[parent]
			reference = axis3{float64(b[0]), float64(b[1]), float64(b[2])}
		}
		n = chartDirection(waySpace(id, to), reference)
	default:
		return axis3{}, false
	}
	pt := axis3{hub.X, hub.Y, hub.Z}.add(n.mul(km))
	return pt, fitsChart(id, to, pt.x, pt.y, pt.z)
}
