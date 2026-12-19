package sim

import "math"

// The flight path of a remote transponder follows the same acceleration
// curve as its pilot's instruments (web/foldspeed.js). Work near the
// closer end of the chord to keep sub-km precision at interplanetary range.
func driveFraction(au, seconds, rate, phase float64) float64 {
	if phase <= 0 {
		return 0
	}
	if phase >= 1 {
		return 1
	}
	if phase == .5 {
		return .5
	}
	if phase > .5 {
		return 1 - driveFraction(au, seconds, rate, 1-phase)
	}
	if au <= 0 || seconds <= 0 || rate <= 0 {
		return phase
	}
	slack := seconds - au/rate
	if slack <= 0 {
		return phase
	}
	ratio := min(.04, max(seconds*1.35e-9, .16*seconds/kmAU/au))
	gain := -math.Log(ratio)
	mean := (1 - ratio) / gain
	apron := min(.34, slack/4)
	kick := min(seconds*.001, apron*.5)
	bias := ratio*(apron-kick/2) - mean*apron
	ramp := min(seconds/2, (.5*slack+bias)/(1-mean))
	peak := au / (seconds - 2*((1-mean)*ramp-bias))
	entry := peak * ratio
	tau := (ramp - apron) / gain
	lip := entry * (apron - kick/2)
	t := phase * seconds
	switch {
	case t < kick:
		return .5 * t * entry * t / kick / au
	case t < apron:
		return entry * (t - kick/2) / au
	case t < ramp:
		return (lip + entry*tau*math.Expm1((t-apron)/tau)) / au
	default:
		return (lip + (peak-entry)*tau + (t-ramp)*peak) / au
	}
}

func transitFraction(id, from, to, hull, frames int, phase float64) float64 {
	au, rate := orbitAU(id, from, to), geo.WarpSpeed[hull]
	// The near-planet crossing is governed by the chord's length. The
	// schedule does not change. Keep in sync with web/astrometry.js.
	if from != to && exitAt(id, from) >= 0 && exitAt(id, to) >= 0 {
		w := geo.Stars[id].Ways
		if w[from][2] > 0 && w[from][2] == w[to][2] {
			rate = min(rate, au/1.92)
		}
	}
	return driveFraction(au, float64(frames)*.2, rate, phase)
}

// A survey of the fixed navigation chord has no local ship offsets.
func transitPosition(id, from, to, hull, frames int, phase float64) axis3 {
	return (foldTrack{from: waySpace(id, from), to: waySpace(id, to)}).at(transitFraction(id, from, to, hull, frames, phase))
}

func (z *sector) chartPosition(ship *Entity) axis3 {
	anchor := &z.port
	if z.gate.Kind == "gate" {
		anchor = &z.gate
	}
	offset := offsetAtGrid(axis3{ship.X, ship.Y, ship.Z}, anchor)
	return waySpace(z.info.ID, z.info.Orbit).add(offset)
}

// The departing bow reaches the end of its local lane at exactly
// fraction zero of the next leg. The first arrival tick belongs to
// the destination grid. Project both using the live lane equations.
func (l *packetLine) localPoint(id, way int, q passage) axis3 {
	hub := radialAnchor(id, way)
	var place sector
	place.info.ID, place.info.Orbit = id, way
	if exitAt(id, way) >= 0 {
		place.gate = hub
		place.gate.Kind = "gate"
	} else {
		place.port = hub
	}
	var ship Entity
	l.project(&place, q, &ship)
	return place.chartPosition(&ship)
}

func (l *packetLine) track(id, from, to int, q passage) foldTrack {
	start, end := q, q
	start.stage = castOff
	if q.stage == inboundLeg {
		start.stage = leaveGate
	}
	start.total = l.Span[start.stage]
	start.ticks = start.total
	end.stage = makeFast
	if q.stage == outboundLeg && q.from%SectorCount != q.to%SectorCount {
		end.stage = enterGate
	}
	end.total = l.Span[end.stage]
	end.ticks = 0
	return foldTrack{from: l.localPoint(id, from, start), to: l.localPoint(id, to, end)}
}

// Each line emits in only one system at a time. A sleeping facility does
// not have to be instantiated to hear a public beacon. The same flight
// calculation and the same approach code work in either direction.
func (l *packetLine) response(id int, tick int64) (axis3, int, bool) {
	q := l.phase(tick)
	a, b := q.from%SectorCount, q.to%SectorCount
	var from, to int
	switch q.stage {
	case outboundLeg:
		if id != a {
			return axis3{}, -1, false
		}
		from = q.from / SectorCount
		if a == b {
			to = q.to / SectorCount
		} else {
			to = gateGrid(id, b)
		}
	case inboundLeg:
		if id != b {
			return axis3{}, -1, false
		}
		from = gateGrid(id, a)
		to = q.to / SectorCount
	default:
		local, way := q.grid()
		if local != id {
			return axis3{}, -1, false
		}
		return l.localPoint(id, way, q), way, true
	}
	phase := float64(q.ticks) / float64(q.total)
	return l.track(id, from, to, q).at(transitFraction(id, from, to, carrierHull, q.total, phase)), -1, true
}
