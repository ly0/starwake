package sim

import (
	"math"
	"sort"
)

// The hull and selected module modifiers are part of the server's compiled
// catalogue. Only the server resolves a fitting into a flight envelope.
// Mass in kg, speeds in m/s. Inertial response has a time unit of seconds.
type hullDrive struct {
	Mass, Addition, Thrust int
	Inertia, Bonus         float64
}

func (d hullDrive) valid() bool {
	return d.Mass > 0 && d.Addition > 0 && d.Thrust > 0 && d.Inertia > 0 && d.Bonus > 0
}

type mobilityMod struct {
	Plating, Agility, Velocity float64
	Pulse                      bool
}
type handling struct {
	// Only non-catalogue warp ratings need sending to the owner's
	// pre-flight computer. The committed clock is published separately.
	Warp    float64 `json:"warp,omitempty"`
	Mass    int     `json:"mass"`
	HotMass int     `json:"hotMass"`
	Inertia float64 `json:"inertia"`
	Cruise  int     `json:"cruise"`
	Peak    int     `json:"peak"`
	Thrust  int     `json:"thrust"`
	Bonus   float64 `json:"bonus"`
	Cost    int     `json:"cost"`
}

// Percentage modifiers compete within the *same attribute*, strongest
// first. Skills, absolute bonuses and added mass are outside that list.
func stacking(values []float64, sign float64) float64 {
	sort.Float64s(values)
	result := 1.
	for i := range values {
		rank := float64(i) / 2.67
		result *= 1 + sign*values[len(values)-i-1]*math.Exp(-rank*rank)
	}
	return result
}

// A 2000 m/s baseline translates the founding flat equipment changes
// into relative trims on later hulls. Navigation grants 5% per rank.
func yardVelocity(h hullSpec, speed, nav int) int {
	if h.Line == "" {
		return speed
	}
	return adjusted(h.Speed, max(.20, 1+float64(speed-h.Speed+20*nav)/2000))
}

func (p *pilot) handling(h hullSpec) handling {
	base := h.Drive
	mass := base.Mass
	bonus, cost := base.Bonus, 30
	var agility, velocity [sockets]float64
	ni, nv := 0, 0
	for _, slot := range p.Installed[p.Class] {
		if slot == 0 {
			continue
		}
		mod := codex.Modules[slot].Drive
		mass += int(math.Round(float64(base.Mass) * mod.Plating))
		if mod.Agility > 0 {
			agility[ni] = mod.Agility
			ni++
		}
		if mod.Velocity > 0 {
			velocity[nv] = mod.Velocity
			nv++
		}
		if mod.Pulse {
			bonus, cost = 3.2, 60
		}
	}
	inertia := base.Inertia * (1 - .05*float64(p.Ranks[12])) * stacking(agility[:ni], -1)
	bonus *= 1 + .05*float64(p.Ranks[13])
	cruise := int(math.Round(float64(yardVelocity(h, p.MaxSpeed, p.Ranks[0])) * stacking(velocity[:nv], 1)))
	hot := mass + base.Addition
	peak := int(math.Round(float64(cruise) * (1 + bonus*float64(base.Thrust)/float64(hot))))
	return handling{Mass: mass, HotMass: hot, Inertia: inertia, Cruise: cruise, Peak: peak, Thrust: base.Thrust, Bonus: bonus, Cost: cost}
}

const (
	flightStep = float64(TickMS) / 1000
	// Stop once residual drift is under 0.5 m/s. Only an actual berth,
	// transfer, or a committed auxiliary drive can reset a faster vector.
	driftFloor = .0005
)

type envelope struct{ limit, tau float64 }

func (d handling) cruise(hot bool) envelope {
	speed, mass := d.Cruise, d.Mass
	if hot {
		speed, mass = d.Peak, d.HotMass
	}
	return envelope{float64(speed) / 1000, float64(mass) * d.Inertia * 1e-6}
}
func (p *pilot) drive() envelope {
	v := p.flightHandling().cruise(p.poweredTicks() > 0)
	if p.veiled() {
		v.limit *= product(p.Optics.Device).Stats["drift"]
	}
	if p.haze.Fade > 0 {
		v.limit *= 1 - .01*float64(p.haze.Pull)*(1-.5*p.skyShift(2))
	}
	if p.siphoning() {
		v.limit = min(v.limit, 1)
	}
	if a := p.activeChain(); a != nil {
		v.limit = min(v.limit, a.factor("speedLimit")/1000)
	}
	return v
}
func (v axis3) clipped(maximum float64) axis3 {
	if d := v.length(); d > maximum {
		return v.mul(maximum / d)
	}
	return v
}

// Exact integration of dv/dt=(target-v)/tau, component by component.
// Treating end speed as average speed would add a step of travel on
// launch and lose it when braking. Position in km, velocity in km/s.
func (m envelope) advance(v, order axis3, seconds float64) (delta, next axis3) {
	if seconds <= 0 {
		return axis3{}, v
	}
	if m.tau <= 0 || m.limit <= 0 {
		return axis3{}, axis3{}
	}
	requested := order.clipped(m.limit)
	fraction := -math.Expm1(-seconds / m.tau)
	change := requested.sub(v).mul(fraction)
	return requested.mul(seconds).sub(change.mul(m.tau)), v.add(change)
}
func (p *pilot) velocityAt(v axis3) {
	p.velocity = v
	p.Speed = int(math.Round(1000 * v.length()))
}
func (p *pilot) rest()           { p.velocityAt(axis3{}); p.demand = axis3{} }
func (p *pilot) position() axis3 { return axis3{p.ship.X, p.ship.Y, p.ship.Z} }

// A local volume is finite. Clamp only the outward component at a wall.
// A glancing trajectory still has tangential velocity.
func wall(x, d, v, limit float64) (float64, float64) {
	if x+d > limit {
		return limit, min(0., v)
	}
	if x+d < -limit {
		return -limit, max(0., v)
	}
	return x + d, v
}
func (p *pilot) thrust(m envelope, order axis3) {
	// The last hot step still uses boosted mass even though the boost
	// countdown has reached zero. A guided limit is only the allowed
	// fraction of the full engine, never a brightness multiplier.
	if p.anchored() {
		order = axis3{}
		p.demand = axis3{}
	}
	full := m.limit
	if progressive(p.Action) && !p.anchored() {
		full *= 100 / float64(p.setting())
		if !p.pass.braking {
			var limited bool
			order, limited = p.guide.apply(m, p.velocity, order)
			if limited {
				// Re-plan the terminal burn from the actual fix next tick.
				p.burn = manoeuvre{}
			}
		}
	}
	p.lights = exhaust(order.clipped(m.limit), full)
	if p.lights != 0 && full > float64(p.stats.Drive.Cruise)*.001+1e-7 {
		p.lights |= litPulse
	}
	if p.Action == "cruise" || progressive(p.Action) {
		p.demand = order.clipped(m.limit)
	}
	if p.velocity == (axis3{}) && order == (axis3{}) {
		p.Speed = 0
		return
	}
	path := p.flightSpace().step(p.position(), p.velocity, m, order)
	p.ship.X, p.ship.Y, p.ship.Z = path.pos.x, path.pos.y, path.pos.z
	p.velocityAt(path.v)
	if path.contacts > 0 {
		p.burn = manoeuvre{}
		p.bumps++
		p.contact = millimetres(path.first)
		if p.grid != nil {
			p.grid.fresh = true
		}
		p.fresh = true
		switch p.Action {
		case "idle", "escort":
			// Already under zero thrust. Preserve the coast and avoid
			// repeatedly notifying the pilot on the same slide.
		case "dock", "jump":
			// A single braking arc can graze several adjacent panels before
			// the hull comes to rest. Count failed approaches, not distinct
			// contacts along the same deceleration. Re-plan only from rest.
			if !p.pass.braking {
				p.blockedCount++
			}
			if p.blockedCount <= 2 {
				p.pass = localPass{planned: true, braking: true}
			} else {
				p.stop()
				p.notice("进场受阻，已收油。请绕至设施另一侧")
			}
		default:
			p.stop()
			p.notice("接触设施外壁 · 已收油，保留沿壁速度")
		}
	}
}
