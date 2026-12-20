package sim

import "math"

// A distant recall is an actual, committed transit, followed by an
// ordinary rendezvous. All positions and rates remain server-owned.
const (
	recoveryRange = 300.0 // km from the launch platform's exterior
	recoveryExit  = 4.25  // km outside the platform, before final approach
	tubeStandOff  = .30
	tubeCapture   = .125
)

type recoveryLeg struct {
	from, delta axis3
	curve       *inboundFlight
	step        int
}

func (s deckSpace) open(point axis3) bool {
	for _, e := range s.bodies {
		if e == nil {
			break
		}
		if point.sub(flightCenter(e)).length() < approachRadius(e)+s.hull {
			return false
		}
	}
	return true
}

func (z *sector) clearLanding(p *pilot, d *sortie, home *Entity, point axis3) bool {
	f := z.trafficSpace(&d.Entity)
	return f.holds(point) && wingSpace(p, &d.npc, home, d.mark).open(point) && !f.body.occupied(point, f.radius)
}

func (z *sector) inhibitedFlight(d *sortie) bool {
	b := z.spectra[&d.Entity]
	return z.focused[&d.Entity].count > 0 || farKind(z.info.Orbit) == abyss || b != nil && (b.scram || b.points > 0)
}

func (z *sector) fastRecovery(p *pilot, d *sortie, home *Entity, vel envelope, gap float64) bool {
	if d.recovery == nil {
		if z.inhibitedFlight(d) || gap < slipMinKM || !d.returnAlign && gap <= recoveryRange+1e-9 {
			d.returnAlign = false
			return false
		}
		from := flightCenter(&d.Entity)
		normal := separationVector(home, &d.Entity).direction()
		exit := flightCenter(home).add(normal.mul(approachRadius(home) + recoveryExit))
		if !z.clearLanding(p, d, home, exit) {
			d.returnAlign = false
			return false
		}
		delta := exit.sub(from)
		// Align under normal thrust. The command can still be changed and
		// interdiction still has effect until the drive commits.
		direction := delta.direction()
		current := d.helm.velocity
		cruise := z.slowNPC(&d.Entity, z.windDrive(&d.Entity, vel)).limit
		if current.dot(direction) < .75*cruise || current.dot(direction) < .99*current.length() {
			d.returnAlign = true
			d.Action = "align"
			z.steerFlight(p, &d.npc, home, home, vel, exit)
			return true
		}
		d.returnAlign = false
		flight := flightEnvelope(delta.length()*1000, ratesOf(d.Variant).warp, cruise*1000)
		if flight == nil {
			return false
		}
		d.recovery = &recoveryLeg{from: from, delta: delta, curve: flight}
		d.boost = 0
		d.helm = npcHelm{}
		d.Face = d.Face.turned(delta)
		z.fresh = true
	}
	leg := d.recovery
	d.Action = "slip"
	leg.step++
	phase := float64(leg.step) / float64(leg.curve.Ticks)
	point := leg.from.add(leg.delta.mul(leg.curve.fraction(phase, leg.delta.length()*1000)))
	d.helm.velocity = leg.delta.direction().mul(.001 * leg.curve.speed(phase))
	if leg.step >= leg.curve.Ticks {
		// A mobile carrier can overtake the exit marker. Resolve overlap
		// at emergence, never chase a moving endpoint during transit.
		d.recovery = nil
		d.Action = "approach"
		z.fresh = true
	}
	d.X, d.Y, d.Z = point.x, point.y, point.z
	if d.recovery == nil {
		space := wingSpace(p, &d.npc, home, nil)
		space.sweep(&d.npc, z.trafficSpace(&d.Entity), point)
	}
	return true
}

// A structure's bearing stays fixed even if the operator leaves the
// control chair or flies around the installation. A ship's deck follows
// the rotation of its nose. A blocked landing light gets a safe alternate.
func (z *sector) landingLight(p *pilot, d *sortie, home *Entity) (axis3, bool) {
	lock := launchLock(p, home, d.tube, 0)
	if (p == nil || home != &p.ship) && d.berth != (axis3{}) {
		lock = flightLock{out: d.berth}
	}
	origin := flightCenter(home)
	r := approachRadius(home) + tubeStandOff
	for i := -2; i < 64; i++ {
		route := lock
		if i == -1 {
			route = flightLock{out: d.berth}
		}
		if i >= 0 {
			route = flightLock{out: railAlternative(i, d.tube)}
		}
		point := origin.add(route.marker(r))
		if !z.clearLanding(p, d, home, point) {
			continue
		}
		// Reject a clear point hidden in a metal pocket. The helm needs
		// room for the entire final approach, including its bend margin.
		f := z.trafficSpace(&d.Entity)
		outer := origin.add(route.marker(r + 1.05))
		if !f.holds(outer) || f.body.occupied(point, f.radius+.15) ||
			f.body.cast(point, outer.sub(point), f.radius+.15).hit() {
			continue
		}
		return point, true
	}
	return axis3{}, false
}

func (z *sector) recoverFlight(p *pilot, d *sortie, home *Entity, vel envelope, gap float64) bool {
	if z.fastRecovery(p, d, home, vel, gap) {
		return false
	}
	point, ok := z.landingLight(p, d, home)
	if !ok {
		z.orbitCraft(p, d, home, vel, 1.35, z.launchFrame, d.tube)
		return false
	}
	z.steerFlight(p, &d.npc, home, home, vel, point)
	// Capture only after braking, never just because a boosted flight
	// crosses the mouth of a tube at high speed.
	motion := d.helm.velocity
	if p != nil && home == &p.ship {
		motion = motion.sub(p.velocity)
	}
	return flightCenter(&d.Entity).sub(point).length() <= tubeCapture &&
		motion.length() <= math.Max(.25, .35*vel.limit)
}
