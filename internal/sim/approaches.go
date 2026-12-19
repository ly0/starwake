package sim

import "math"

// Each capital has its own arrival corridor. Angle is relative to the
// inbound heading, range is in km, in the same plane as pilot movement.
// The harbour pilot directs in-system freight to the clearance beacon.
// Interstellar travel takes place in separate gate volumes.
type mooring [2]float64
type anchorage [3]mooring // station, departure beacon, historical survey

// The first five grids have scripted landmarks. Their instruments are
// intentionally separate from the civic harbor layouts below.
type harbourPlan struct {
	pattern     int
	tilt, scale float64
}

const firstPierX, firstPierY = -7., 5.

func harbourAt(id, i int) harbourPlan {
	if i > 0 && i < 5 || id == 0 && (i == 0 || i == 18) {
		return harbourPlan{pattern: -1}
	}
	a := &geo.Stars[id]
	dx, dy, dz := a.Apron[0], a.Apron[1], a.Apron[2]
	pattern := a.Region
	tilt := 4.35 * math.Sin(dx*.024+dy*.037)
	scale := 1 + .087*math.Sin(dz*.161)
	if i >= 5 {
		w := a.Ways[i]
		// Moons favor the refinery apron and the outer docks. Follow the
		// illuminated hemisphere instead of indexing an unrelated layout.
		phase := math.Atan2(float64(w[1]), float64(w[0]))
		pattern = (a.Region + 3*w[5] + 2*w[2] + w[3]) % len(geo.Anchorages)
		tilt = 6.9 * math.Sin(phase)
		scale = 1 + .089*math.Cos(phase)
	}
	return harbourPlan{pattern, tilt, scale}
}

func (h harbourPlan) place(e *Entity, m mooring) {
	x, y := math.Sincos((m[0]+h.tilt)*math.Pi/180 - .65)
	e.X = math.Round(x*m[1]*h.scale*1000) / 1000
	e.Y = math.Round(y*m[1]*h.scale*1000) / 1000
}

func (z *sector) approaches() {
	i := z.info.Orbit
	h := harbourAt(z.info.ID, i)
	pattern := h.pattern
	if pattern < 0 {
		z.clearDepartureBeacon()
		return
	}
	b := geo.Anchorages[pattern]
	place := h.place
	place(&z.port, b[0])
	if i == 0 {
		place(&z.gate, b[1])
	} else {
		place(&z.gate, mooring{89, 17})
	}
	z.clearDepartureBeacon()
	// Patrol and traffic start at the actual berth, not the old origin.
	guard, trade := &z.crew[2], &z.crew[3]
	guard.X, guard.Y = z.port.X+3, z.port.Y+5
	trade.X, trade.Y = (z.port.X+z.gate.X)*.5, (z.port.Y+z.gate.Y)*.5
	// The feeder starts on the side of the transfer hall facing the
	// freight district. Both its depth and its offset use the local dock.
	if z.port.Kind == "station" && trade.Kind == "trader" {
		body := portBody(z.info.ID, i, &z.port)
		out := body.outbound()
		up := out.cross(body.x)
		theta := float64(z.info.ID+17*i) * 2.399963229728653
		side := body.x.mul(math.Copysign(1, flightCenter(&z.gate).sub(flightCenter(&z.port)).dot(body.x)))
		arm := side.mul(7.1 + 1.12*math.Cos(theta)).add(up.mul(1.32 * math.Sin(theta)))
		flyAlong(&trade.Entity, &z.port, arm.sub(out.mul((stationDepthM+stationLeadM)*.001)))
	}
	guard.home, trade.home = guard.Entity, trade.Entity
}

// These are local navigation marks, not stargates. Keep the published
// station and the distance to the mark fixed. Rotate a hidden mark into
// the same half-space as the side quay, leaving room for the service
// loop and the hauler's approach on the orbital plane.
func (z *sector) clearDepartureBeacon() {
	if z.port.Kind != "station" || (z.gate.Kind != "beacon" && z.gate.Kind != "ferry") {
		return
	}
	s, c := math.Sincos(stationYaw(&z.port))
	n, side := axis3{s, -c, 0}, axis3{c, s, 0}
	arm := flightCenter(&z.gate).sub(flightCenter(&z.port))
	d := math.Hypot(arm.x, arm.y)
	minimum := min(.78*d, 8.4)
	if arm.dot(n) >= minimum {
		return
	}
	projected := max(minimum, -arm.dot(n))
	off := math.Copysign(math.Sqrt(max(0, d*d-projected*projected)), arm.dot(side))
	point := n.mul(projected).add(side.mul(off))
	z.gate.X, z.gate.Y = z.port.X+point.x, z.port.Y+point.y
}
