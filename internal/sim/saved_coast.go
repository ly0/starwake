package sim

import (
	"fmt"
	"math"
)

// An optional part of the signed server profile. Velocity is the actual
// sublight vector in km/s. Thrust, approach and warp orders are transient.
// The position, fitted hull and paid reactor cycles already live in the
// same checkpoint. Neither a client time nor a client speed is accepted.
type savedCoast struct {
	At       int64      `json:"ms"`
	Velocity [3]float64 `json:"v"`
}

func (p *pilot) captureCoast(systems *systemView) savedCoast {
	if p.grid == nil || p.Docked || p.receiving() || p.crossing() || p.Action == "slip" || p.SlingMS != 0 || p.velocity == (axis3{}) {
		return savedCoast{}
	}
	// Repeated checkpoints of the same integration step must not shift
	// the time origin. This is a detached copy of the device clocks.
	at := p.motionAt
	if at == 0 {
		at = p.grid.world.gateTime()
	}
	if systems != nil {
		systems.At = at
	}
	return savedCoast{At: at, Velocity: [3]float64{p.velocity.x, p.velocity.y, p.velocity.z}}
}

func (c savedCoast) valid(s *profile) bool {
	if c == (savedCoast{}) {
		return true
	}
	if c.At < 0 || c.At > 1<<52 || s.Docked || s.Entry != (reception{}) || s.Devices != nil && c.At != s.Devices.At || c.Velocity == ([3]float64{}) {
		return false
	}
	for _, x := range c.Velocity {
		// Same component bound as an ejected, drifting hull.
		if !(math.Abs(x) <= 1000) {
			return false
		}
	}
	return true
}

// The ship leaves the live grid on disconnect. Reconstruct a cut-thrust
// trajectory only against persistent geometry. Never rewind moving ships,
// spend more fuel or repeat an attack while the pilot is absent.
func (p *pilot) resumeCoast(c savedCoast, systems *systemView, now int64) {
	if c == (savedCoast{}) {
		return
	}
	v := axis3{c.Velocity[0], c.Velocity[1], c.Velocity[2]}
	d := p.stats.Drive
	var boosts []fleetBoost
	paid := 0
	// Use the validated, unaged snapshot. A cycle may already have ended
	// by the time we rejoin. Its last tick decays at normal displacement.
	if systems != nil {
		boosts = systems.Buffs
		for _, run := range systems.Runs {
			if run.Cold || run.Left <= 0 {
				continue
			}
			if factor := product(run.ID).factor("siegeMassMultiplier"); factor > 1 {
				d.HotMass = adjusted(d.Mass, factor)
				paid = run.Left - 1
				break
			}
		}
	}
	// Bound work by time to rest even after years offline. A clock that
	// moved backwards grants neither additional speed nor negative travel.
	ticks := max(int64(0), now-c.At) / TickMS
	pos, space, km := p.position(), p.flightSpace(), 0.
	for elapsed := 0; int64(elapsed) < ticks && v != (axis3{}); {
		// Command bursts end before motion on their final tick. A weaker
		// burst can outlast the strongest and take over the next segment.
		m, span := d, int(ticks)-elapsed
		strength := 0.
		for _, b := range boosts {
			if left := b.Left - elapsed - 1; left > 0 {
				if x := b.effect(60); math.Abs(x) > math.Abs(strength) {
					strength, span = x, min(left, int(ticks)-elapsed)
				}
			}
		}
		m.Inertia *= max(.01, 1+.01*strength)
		heavy := max(0, paid-elapsed)
		span = min(span, m.coastLimit(v, heavy))
		var distance float64
		pos, v, distance, _ = space.coast(pos, v, m, heavy, span)
		km += distance
		elapsed += span
	}
	p.ship.X, p.ship.Y, p.ship.Z = pos.x, pos.y, pos.z
	p.velocityAt(v)
	p.motionAt = now
	if km > 0 {
		status := "推进器已收油"
		if v == (axis3{}) {
			status = "舰船已停稳"
		}
		p.notice(fmt.Sprintf("重新接入 · 断线期间滑行 %.1f 米 · %s", km*1000, status))
	}
}
