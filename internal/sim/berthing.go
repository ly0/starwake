package sim

import "math"

// A private readout for the pilot. All positions and velocities are local
// three-dimensional quantities in millimetres and millimetres per second.
// A guide point is an actual intermediate waypoint, never another station.
type berthReading struct {
	Phase   string   `json:"phase"`
	Closing int      `json:"closing"`
	Point   [3]int32 `json:"point"` // Station fix used for the closing rate, even on a detour.
	Via     [3]int32 `json:"via,omitzero"`
	Lead    bool     `json:"lead,omitempty"`
	Ticks   int      `json:"ticks,omitempty"`
}

func (p *pilot) dockingFix(e *Entity) axis3 {
	if e.Kind == "habitat" {
		radius := e.rim() + p.ship.rim() + citadelCaptureKM
		if lane := p.landing.pier; !p.approachSet && lane.Berth > 0 {
			// The warp exit may miss the centre of the flight lane by 2.5 km.
			// Keep that parallel track, closing the last gap horizontally.
			along := lane.Out.vector()
			now := p.position().sub(flightCenter(e))
			across := now.sub(along.mul(now.dot(along)))
			if d := radius*radius - across.dot(across); d > 0 && now.dot(along) > 0 {
				p.arm = across.add(along.mul(math.Sqrt(d)))
				p.approachSet = true
			}
		}
		return p.formationGoal(e, radius)
	}
	hub := flightCenter(e)
	if !p.approachSet {
		// The outer turn is on the extended centreline. A pilot already
		// inside the approach cone may continue directly. Cross traffic
		// and traffic arriving over a roof first line up outside the lip.
		out := p.grid.solid().outbound()
		p.arm = axis3{}
		if p.ship.RimM > 0 {
			p.arm = out.mul(p.ship.rim() + .54)
		}
		p.approachSet = true
		p.landing.turn = axis3{}
		delta := p.position().sub(hub.add(p.arm))
		const halfAngle = 18 * math.Pi / 180
		if span := delta.length(); span > .025 && delta.dot(out) < span*math.Cos(halfAngle) {
			run := min(3.4, max(1.1, .42*span, .9*p.ship.rim()))
			p.landing.turn = hub.add(p.arm).add(out.mul(run))
		}
	}
	return hub.add(p.arm)
}

func (p *pilot) approachBerth(m envelope, e *Entity) bool {
	end := p.dockingFix(e)
	if turn := p.landing.turn; turn != (axis3{}) {
		// The outer leg may itself need a detour or an emergency stop.
		// Run the regular inertial solver on both legs. A change of
		// speed, interruption or repeated order must not skip the turn.
		if !p.flyPass(m, e, turn) && p.attain(m, turn) {
			p.pass = localPass{}
			p.landing.turn = axis3{}
		}
		return false
	}
	return !p.flyPass(m, e, end) && p.attain(m, end)
}

func (p *pilot) berthStatus() berthReading {
	if p.Action != "dock" || p.grid == nil {
		return berthReading{}
	}
	port := &p.grid.port
	if a := p.grid.postFor(p.Target); a != nil {
		port = &a.Entity
	} else if port.Kind != "station" || port.ID != p.Target {
		return berthReading{}
	}
	end := axis3{port.X, port.Y, port.Z}
	if (p.ship.RimM > 0 || port.Kind == "habitat") && p.approachSet {
		end = end.add(p.arm)
	}
	dir := end.sub(p.position()).direction()
	r := berthReading{Phase: "approach", Point: millimetres(end), Closing: int(math.Round(p.velocity.dot(dir) * 1e6))}
	if p.PortClock.Hold > 0 && p.alongside && distance(&p.ship, port) <= 1+1e-8 {
		r.Phase = "handoff"
		r.Ticks = p.PortClock.Hold
		return r
	}
	if p.pass.braking {
		r.Phase = "clear"
		return r
	}
	if p.pass.leg {
		r.Phase = "via"
		r.Via = millimetres(p.pass.via)
		return r
	}
	if p.landing.turn != (axis3{}) {
		r.Phase, r.Via, r.Lead = "via", millimetres(p.landing.turn), true
		return r
	}
	// A reverse plume can turn the ship without reducing its speed. Use
	// the component of actual acceleration along the velocity instead.
	if p.velocity.dot(p.demand.sub(p.velocity)) < -1e-12 {
		r.Phase = "brake"
	}
	// Only announce the remaining duration once the two-part approach is
	// committed. A pulse expiring mid-plan or a ramp that is still limiting
	// thrust can invalidate the current solution even on an empty apron.
	left := p.burn.push + p.burn.reverse
	if left > 0 && p.guide.phase == 1 && p.burn.end == end && p.burn.mode == p.drive() && (p.poweredTicks() == 0 || p.poweredTicks() >= left) {
		r.Ticks = max(left, p.PortClock.Hold)
	}
	return r
}
