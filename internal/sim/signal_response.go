package sim

import "math"

func (p *pilot) phaseDrive() bool {
	return p.BoostTicks > 0 && p.Rack.Switches.Drive == 19
}

func (p *pilot) surgeQueued() bool {
	if p.emitters != nil {
		for _, r := range p.emitters {
			if r.device != nil && r.device.Role == "surge" && !r.cold {
				return true
			}
		}
	}
	return false
}

func (p *pilot) poweredTicks() int {
	if p.field != nil && p.field.phase != nil {
		return p.field.burn
	}
	return p.BoostTicks
}

// Never rescale velocity. Change the speed command, time constant and
// subsequent route predictions together. Untouched base values continue
// to describe the cold hull at the fitting desk.
func (p *pilot) unanchoredHandling() handling {
	d := p.stats.Drive
	b := p.field
	if b == nil {
		return p.boostedHandling(d)
	}
	if a := b.phase; a != nil {
		h := codex.Hulls[p.Active].Drive
		d.HotMass = d.Mass + h.Addition
		d.Thrust = h.Thrust
		d.Bonus = .01 * a.Stats["surge"] * (1 + .05*float64(p.Ranks[13]))
		d.Peak = adjusted(d.Cruise, 1+d.Bonus*float64(d.Thrust)/float64(max(1, d.HotMass)))
	}
	if b.web < 1 {
		f := 1 - (1-b.web)*(1-.5*p.skyShift(2))
		d.Cruise = max(1, adjusted(d.Cruise, f))
		d.Peak = max(1, adjusted(d.Peak, f))
	}
	return p.boostedHandling(d)
}

func (p *pilot) emitterFactor(phase int) float64 {
	return p.emitterScale(phase) * p.spectralEmitter(phase)
}
func (p *pilot) spectralEmitter(phase int) float64 {
	if b := p.field; b != nil {
		switch phase {
		case flowDrive, prismDrive, shardDrive:
			return b.turrets
		case tideDrive:
			return b.launchers
		}
	}
	return 1
}
func attenuatedTracking(factor, side, size float64) float64 {
	if factor >= 1 {
		return 1
	}
	x := side * 42 / size
	return (1 + x*x*factor*factor) / (1 + x*x)
}

func (z *sector) slowNPC(e *Entity, m envelope) envelope {
	if b := z.spectra[e]; b != nil {
		m.limit *= b.web
	}
	return m
}
func (z *sector) npcLock(e *Entity) float64 {
	if b := z.spectra[e]; b != nil {
		return b.lock
	}
	return 1
}
func (z *sector) npcAccepts(e *Entity, id string) bool {
	return z.spectra[e].accepts(id)
}

// Variant two raiders and the outer guard use guided salvos. Patrols
// and cargo escorts use turrets. Area pulses do not depend on a lock.
func (z *sector) npcWeapon(e *Entity) float64 {
	if b := z.spectra[e]; b != nil {
		if e.Kind == "warden" || e.Kind == "raider" && e.Variant == 2 {
			return b.launchers
		}
		return b.turrets
	}
	return 1
}
func (z *sector) npcReach(e *Entity, km float64) float64 {
	return km * min(z.npcLock(e), z.npcWeapon(e))
}
func (z *sector) npcHit(e *Entity, hit int) int {
	if eff := z.npcWeapon(e); eff < 1 {
		return max(1, int(math.Round(float64(hit)*eff)))
	}
	return hit
}
