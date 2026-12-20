package sim

import "math"

// Local coordinates are centred on a navigation grid, independent of
// the orbital ephemeris. Fixed locations use the compact grid. A larger
// orbit uses the sparse coordinate extension. The chart tests also prove these boxes do not
// intersect a fixed neighbouring site, planet or moon.
const (
	localLimitKM = 304.0
	maxArrivalKM = 100
)

func inVolume(x, y, z float64) bool {
	// Positive conjunction also rejects NaN, before it reaches a save.
	return math.Abs(x) <= localLimitKM && math.Abs(y) <= localLimitKM && math.Abs(z) <= localLimitKM
}

func boundKM(x float64) float64 { return max(-localLimitKM, min(localLimitKM, x)) }

// The traffic plane is a reference frame, not a constraint. The local
// positive height axis is the chart's positive third coordinate. Each
// coordinate is in kilometres. The frame is reset on a sector handover.
func (v axis3) mul(t float64) axis3 { return axis3{v.x * t, v.y * t, v.z * t} }
func (v axis3) add(q axis3) axis3   { return axis3{v.x + q.x, v.y + q.y, v.z + q.z} }
func (v axis3) direction() axis3 {
	d := v.length()
	if d < 1e-9 {
		return axis3{1, 0, 0}
	}
	return v.mul(1 / d)
}

// Keep the initial 3D line of bearing. Recomputing it every tick
// would turn residual transverse momentum into an unwanted orbit.
func (p *pilot) formationGoal(e *Entity, radius float64) axis3 {
	if !p.approachSet {
		p.arm = p.approachArm(e, separationVector(e, &p.ship).direction(), radius)
		if p.Action == "mine" && p.grid != nil && distance(&p.ship, e) > p.miningRange() {
			p.arm = p.grid.workingArm(p, e, p.arm)
		}
		p.approachSet = true
	}
	return axis3{e.X, e.Y, e.Z}.add(p.arm)
}
