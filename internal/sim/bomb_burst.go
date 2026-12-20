package sim

import (
	"fmt"
	"math"
	"slices"
)

func sumFlux(s [4]float64) float64 { return s[0] + s[1] + s[2] + s[3] }

// Armor has one highly resistant band, but a bare fuse has none.
// Carry the unabsorbed fraction into structure without rounding each hit.
// Rounding 14.5 to an integer here changes the maximum safe volley.
func (f *shellFlight) sufferFlux(s [4]float64) {
	raw := sumFlux(s)
	if raw <= 0 {
		return
	}
	if f.armor > 0 {
		applied := raw
		if f.Variant >= arcBomb && f.Variant <= scatterBomb {
			applied -= s[f.Variant-arcBomb] * (1 - product(f.Variant).factor("armorResonance"))
		}
		if applied <= f.armor {
			f.armor -= applied
			raw = 0
		} else {
			raw *= 1 - f.armor/applied
			f.armor = 0
		}
	}
	f.hull = max(0., f.hull-raw)
	f.HP = max(0, int(math.Ceil(f.hull+f.armor-1e-7)))
}

func (z *sector) shotGone(f *shellFlight) {
	z.removeRound(f)
	z.impact(&f.Entity, &f.Entity, "intercept", 0)
	if p := z.players[f.owner]; p != nil {
		p.notice(f.Name + "在飞行中被击毁")
	}
}

func (z *sector) cutOrdnance(at axis3, radius float64, s [4]float64) int {
	n := z.cutWallShots(at, radius, int(math.Round(sumFlux(s))))
	for _, f := range z.liveShots() {
		if f.point.sub(at).length() > radius+f.rim()+1e-9 {
			continue
		}
		f.sufferFlux(s)
		if f.HP <= 0 {
			z.shotGone(f)
			n++
		}
	}
	return n
}

// Gunfire directed at an individual bomb goes through lock acquisition,
// tracking, range and ammunition checks before reaching the physical fuze.
func (z *sector) hitMunition(p *pilot, source, e *Entity, damage int, label string) {
	f := z.ordnance[e.ID]
	if f == nil || e != &f.Entity || damage <= 0 {
		return
	}
	s := [4]float64{1, 1, 1, 1}
	if b := product(z.salvo.charge); b != nil && b.Flight != nil {
		if v := ringSpectrum(b); sumFlux(v) > 0 {
			s = v
		}
	}
	gain := float64(damage) / sumFlux(s)
	for i := range s {
		s[i] *= gain
	}
	old := e.HP
	f.sufferFlux(s)
	effective := old - e.HP
	if p != nil {
		p.Combat.Last = effective
	}
	z.impact(source, e, label, effective)
	if f.HP == 0 {
		z.shotGone(f)
	}
}

func (z *sector) eligibleForBomb(e *Entity, p *pilot, now int64) bool {
	if e == &p.ship {
		return p.Hull > 0 && !p.Docked && !p.invulnerable() && !p.sheltered() && !p.receiving() && !p.crossing() && p.Action != "slip"
	}
	_, ok := z.ringLiability(p, e, now)
	return ok
}

func (z *sector) applyDisruption(f *shellFlight, b *article, v *pilot, fraction float64) {
	if b.ID == hushBomb && !v.jamShield() && waveRoll(f.ID, v.ID, 0, z.world.frame) < b.Stats["jam"]/v.sensorStrength() {
		v.clearSensors()
		v.notice("破锁炸弹打断了锁定 · 可以重新锁定")
		v.fresh = true
		if !v.masked() {
			z.impact(&f.Entity, &v.ship, "lockbreak", 0)
		}
	}
	if b.ID != needleBomb && b.ID != voidBomb {
		return
	}
	cap := v.systemGJ(1)
	if cap <= 0 {
		return
	}
	before := float64(v.Energy) + v.remainderGJ
	v.drainSystem(b.Stats["neutralGJ"] * fraction * cap)
	paid := int(math.Round((before - float64(v.Energy) - v.remainderGJ) / cap))
	v.fresh = true
	if paid > 0 {
		v.notice(fmt.Sprintf("%s · 电容损失 %d GJ", b.Name, paid))
		if !v.masked() {
			z.impact(&f.Entity, &v.ship, "siphon", paid)
		}
	}
}

func (z *sector) bombBurst(f *shellFlight) {
	b := product(f.Variant)
	radius := float64(b.n("radiusM")) / 1000
	raw := sumFlux(f.spectrum)
	origin := millimetres(f.point)
	burst := fireZone{Shape: bombKind, Weapon: b.ID, Key: int64(f.serial), Radius: b.n("radiusM"), From: origin, To: origin, Sender: f.owner, Mark: f.ID}
	z.impact(&f.Entity, &f.Entity, "detonate", 0)
	z.effects[len(z.effects)-1].Burst = &burst

	// A bomb can be killed by a blast ahead of it, including one from its
	// own wing. No kill may leave a queued second detonation behind.
	z.cutOrdnance(f.point, radius, f.spectrum)
	z.blastProbes(f.point, radius, int(math.Round(raw*math.Min(1, 90/b.Stats["explosionRadius"]))))
	z.interceptProjectiles(f.point, radius, int(math.Round(raw)))
	p := z.players[f.owner]
	if p == nil {
		// Never reach into the shooter's new sector or account. The detached
		// identity is only used for damage attribution in this sector.
		p = &pilot{}
		p.ID = f.owner
		p.Active = f.shooter.Class
		p.sector = z.info.ID
		p.grid = z
		p.ship = f.shooter
		p.ship.X, p.ship.Y, p.ship.Z = f.X, f.Y, f.Z
	}
	now := z.world.now()
	var victims []*Entity
	for _, e := range z.objects {
		if flightCenter(e).sub(f.point).length() > radius+e.rim()+1e-9 || !z.eligibleForBomb(e, p, now) {
			continue
		}
		victims = append(victims, e)
	}
	// Freeze victims to avoid also hitting an escape capsule spawned by the
	// same blast. Take the source last so a loss cannot rewrite its own hit.
	slices.SortFunc(victims, func(x, y *Entity) int {
		if x == y {
			return 0
		}
		if x == &p.ship {
			return 1
		}
		if y == &p.ship || x.ID < y.ID {
			return -1
		}
		return 1
	})
	prior := z.salvo
	defer func() { z.salvo = prior }()
	for _, e := range victims {
		if z.objects[e.ID] != e {
			continue
		}
		fraction := z.signatureScale(e, b.Stats["explosionRadius"])
		damage := int(math.Round(raw * fraction))
		z.salvo = f.solution
		z.salvo.to = e.ID
		z.salvo.base, z.salvo.efficiency = int(math.Round(raw)), int(math.Round(100*fraction))
		if q := z.principal(e); q != nil {
			if q != p {
				q.PendingTrace = now + 900
				q.fresh = true
				if !q.masked() {
					p.PendingTrace = now + 900
				}
			}
			if e.Kind == "player" {
				z.applyDisruption(f, b, q, fraction)
				if damage > 0 {
					damage = q.localHealth(adjusted(damage, q.weatherDamage(b)), -1)
				}
			}
		}
		if damage <= 0 {
			continue
		}
		if z.battle != nil {
			damage = z.battle.applyResistance(e, f.spectrum, damage)
		}
		z.weaponHit(p, &f.Entity, e, damage, "nova", fraction)
	}
	z.fresh = true
}
