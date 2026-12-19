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
	Ticks   int      `json:"ticks,omitempty"`
}

func (p *pilot) dockingFix(e *Entity) axis3 {
	if e.Kind == "habitat" {
		return p.formationGoal(e, e.rim()+p.ship.rim()+citadelCaptureKM)
	}
	if p.ship.RimM > 0 {
		return p.formationGoal(e, p.ship.rim()+.54)
	}
	return axis3{e.X, e.Y, e.Z}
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
	if p.pass.braking {
		r.Phase = "clear"
		return r
	}
	if p.pass.leg {
		r.Phase = "via"
		r.Via = millimetres(p.pass.via)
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
		r.Ticks = left
	}
	return r
}
