package sim

// A local guidance order owns a thrust ceiling, not the ship's velocity.
// Raise the ceiling progressively when setting off. The actual motion on
// each step is still integrated from the previous velocity by the drive.
// Direct throttle, alignment and scheduled transfers have separate inputs.
func assisted(action string) bool {
	return helmSteers(action) || action == "mine"
}

// Docking uses the same smooth launch and terminal ramp as local
// guidance, but it remains an automatic order with its own drive limit.
// A pilot trim command must never turn a berth request into a hold.
func progressive(action string) bool {
	return assisted(action) || action == "dock" || action == "castoff"
}

type thrustRamp struct {
	phase, from float64
}

func (g *thrustRamp) apply(m envelope, v, order axis3) (axis3, bool) {
	if g.phase >= 1 || m.limit <= 0 {
		return order, false
	}
	if g.phase == 0 {
		g.from = min(1., v.length()/m.limit)
	}
	// Inertial time includes skills, fitted agility, plating and live
	// drive mass. The bounds are tuning choices for automatic pilots.
	duration := min(4.8, max(1.6, 1.2*m.tau))
	g.phase = min(1., g.phase+flightStep/duration)
	f := g.phase
	cap := m.limit * (g.from + (1-g.from)*f*f*(3-2*f))
	// A heading change at low speed can have negative dot(v,order)
	// even when the first step would *increase* speed. Limit every
	// scheduled turn here. Obstacle braking has a separate path.
	if cap >= m.limit || order.dot(order) <= cap*cap {
		return order, false
	}
	return order.clipped(cap), true
}
