package sim

import "math"

// GatePulse is a short-lived local rendering cue. Positions are in the same
// grid and use the same quantisation as a normal snapshot. The remote grid,
// destination-side pilot list, cargo and private state never travel with it.
type GatePulse struct {
	// Measure before rounding individual Cartesian coordinates. A 2.500 km
	// entry must never print as 2.51 km because of the transponder grid.
	KM       float64 `json:"km"`
	At       int64   `json:"at"`
	Frame    uint64  `json:"frame"`
	Ship     string  `json:"ship"`
	X        float64 `json:"x"`
	Y        float64 `json:"y"`
	Z        float64 `json:"z,omitempty"`
	Hull     int     `json:"hull"`
	Arriving bool    `json:"arriving,omitempty"`
	Packet   bool    `json:"packet,omitempty"`
}

// A receiving gate is public, but its cloaked arrivals have no public
// vector or hull. Aggregate simultaneous activations before serialization.
// A replay can never recover positions or identify pilots from this cue.
type gateFlash struct {
	Frame uint64 `json:"frame"`
	At    int64  `json:"at"`
	Count int    `json:"count"`
}

func (z *sector) lightReceiver(frame uint64, at int64) {
	if z.gate.Kind != "gate" {
		return
	}
	n := len(z.flashes)
	if n > 0 && z.flashes[n-1].Frame == frame {
		z.flashes[n-1].Count++
		return
	}
	if n >= gatePulseFrames {
		copy(z.flashes, z.flashes[1:])
		z.flashes = z.flashes[:n-1]
	}
	z.flashes = append(z.flashes, gateFlash{frame, at, 1})
}
func (z *sector) recentFlashes(frame uint64) []gateFlash {
	n := 0
	for _, f := range z.flashes {
		if frame >= f.Frame && frame-f.Frame >= gatePulseFrames {
			continue
		}
		z.flashes[n] = f
		n++
	}
	z.flashes = z.flashes[:n]
	return z.flashes
}

// Retain briefly across skipped publications. Even a busy gate has a fixed
// ceiling. No array is allocated on an unvisited gate or station.
const gatePulseLimit = 32
const gatePulseFrames = 11

func (z *sector) lightGate(frame uint64, at int64, ship string, x, y, h float64, hull int, arriving, packet bool) {
	if len(z.pilots) == 0 || z.gate.Kind != "gate" {
		return
	}
	if len(z.pulses) == gatePulseLimit {
		copy(z.pulses, z.pulses[1:])
		z.pulses = z.pulses[:gatePulseLimit-1]
	}
	z.pulses = append(z.pulses, GatePulse{
		At: at, KM: math.Round(distance(&Entity{X: x, Y: y, Z: h}, &z.gate)*100) / 100,
		Frame: frame, Ship: ship, X: math.Round(x*100) / 100, Y: math.Round(y*100) / 100, Z: math.Round(h*100) / 100,
		Hull: hull, Arriving: arriving, Packet: packet,
	})
}

func (z *sector) recentPulses(frame uint64) []GatePulse {
	n := 0
	for _, p := range z.pulses {
		if frame >= p.Frame && frame-p.Frame >= gatePulseFrames {
			continue
		}
		z.pulses[n] = p
		n++
	}
	clear(z.pulses[n:])
	z.pulses = z.pulses[:n]
	return z.pulses
}

// Packet ships follow the absolute line timetable. Both sides observe the
// first leaveGate tick as the crossing, even if the local clock skipped it.
// Never invent a crossing from a ship simply disappearing from view.
func (z *sector) watchPacket(tick int64, l *packetLine, q passage) {
	if z.gate.Kind != "gate" || q.stage != leaveGate || z.lastWatch == 0 || tick <= z.lastWatch || tick-z.lastWatch > gatePulseFrames {
		return
	}
	first := tick - int64(q.ticks)
	if first <= z.lastWatch {
		return
	}
	a, b := q.from%SectorCount, q.to%SectorCount
	arrival := z.info.ID == b
	if !(arrival && z.info.Orbit == gateGrid(b, a)) && !(z.info.ID == a && z.info.Orbit == gateGrid(a, b)) {
		return
	}
	km := gateUseKM
	if arrival {
		km = gateArrivalKM
	}
	d := l.course(z.info.ID, z.info.Orbit).mul(km + z.gate.rim())
	z.lightGate(z.world.frame, first*TickMS, l.ship, z.gate.X+d.x, z.gate.Y+d.y, z.gate.Z+d.z, carrierHull, arrival, true)
}
