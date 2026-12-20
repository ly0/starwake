package sim

import (
	"fmt"
	"math"
)

// Both PvP and NPC attacks use the same damage and recovery model.
func absorb(shield, hull *int, damage int) bool {
	blocked := min(*shield, damage)
	*shield -= blocked
	*hull = max(0, *hull-damage+blocked)
	return *hull == 0
}

func (z *sector) hitPilot(victim *pilot, damage int, attacker *Entity) bool {
	return z.hitPilotWith(victim, damage, attacker, attacker, "pulse")
}
func (z *sector) hitPilotWith(victim *pilot, damage int, attacker, source *Entity, label string) bool {
	if victim.Docked || victim.sheltered() || victim.receiving() || victim.crossing() || victim.Action == "slip" {
		return false
	}
	if victim.invulnerable() && attacker.Kind != "guard" {
		z.impact(source, &victim.ship, "immune", 0)
		return false
	}
	if victim.regenDelay == 0 {
		victim.notice(attacker.Name + " 正在攻击你的舰船")
	}
	victim.endFlight("母舰遭受攻击 · 紧急接管，考察记录已保留")
	victim.regenDelay = 30
	if weather, penalty := z.climate(); weather >= 0 && weather != 3 && attacker.Variant%4 == weather%4 {
		damage = damage * (100 + penalty) / 100
	}
	if victim.fastening(z.world.now()) && damage > 0 {
		damage = adjusted(damage, .9)
	}
	if label == "pulse" && attacker.Kind == "habitat" && stationCraft(product(z.salvo.unit)) && z.salvo.to == victim.ID && !victim.inCapsule() {
		damage = victim.spectrumHit(wingSpectrum(product(z.salvo.unit)), damage)
	} else if label == "nova" && attacker.Kind == "habitat" && z.salvo.fromBattery() && z.salvo.to == victim.ID && !victim.inCapsule() {
		damage = victim.spectrumHit(operationSpectrum{1, 1, 1, 1}, damage)
	} else if b := product(z.salvo.charge); label == "nova" && b != nil && b.Branch == "bombRound" && !victim.inCapsule() && z.salvo.to == victim.ID && z.salvo.pilot == attacker.ID {
		damage = victim.spectrumHit(operationSpectrum(ringSpectrum(b)), damage)
	} else if a := product(z.salvo.unit); label == "pulse" && ringDevice(a) && !victim.inCapsule() && z.salvo.to == victim.ID && z.salvo.pilot == attacker.ID {
		damage = victim.spectrumHit(operationSpectrum(ringSpectrum(a)), damage)
	} else if z.battle != nil {
		damage = z.battle.incoming(victim, attacker, damage)
	} else {
		damage = victim.reducedHit(damage)
	}
	applied := min(damage, victim.Shield+victim.Hull)
	victim.incoming.record(z.attackerStamp(attacker, label), applied, z.world.now())
	z.impact(source, &victim.ship, label, applied)
	if !victim.suffer(damage) {
		return false
	}
	z.detachLock(&victim.ship)
	if farKind(z.info.Orbit) == abyss {
		z.abyssLoss(victim, z.world.now(), attacker)
		return true
	}
	z.impact(attacker, &victim.ship, "shatter", 0)
	now := z.world.now()
	if victim.inCapsule() {
		z.capsuleHit(victim, attacker, now)
	} else {
		z.loseShip(victim, attacker, now)
	}
	return true
}

func (z *sector) hitPirate(e *Entity, damage int) {
	z.finishPirate(e, damage, nil)
}
func (z *sector) finishPirate(e *Entity, damage int, finisher *pilot) {
	if e.HP <= 0 || !absorb(&e.Shield, &e.HP, damage) {
		return
	}
	z.wreck(e)
	reward := 1200
	for i := 0; i < 2; i++ {
		a := &z.crew[i]
		if &a.Entity == e {
			if z.field != nil && z.info.Security >= .5 {
				a.respawn = 0
			} else {
				a.respawn = 90 + 30*i
			}
			reward += i * 600
			break
		}
	}
	if z.info.Security < .5 {
		reward *= 2
	}
	// Divide one bounty among pilots engaged within firing range. The guard
	// can land a finishing shot without denying the cooperating pilots credit.
	count := 0
	for _, p := range z.pilots {
		if p == finisher || p.covering(e) {
			count++
		}
	}
	if count > 0 {
		z.systemActivity(1, 0, 0)
	}
	for _, p := range z.pilots {
		if p == finisher || p.contactFor(e.ID) != nil || p.Fire == e.ID {
			if p == finisher || p.covering(e) {
				share := reward / count
				share = min(share, maxBalance-p.Credits)
				p.Credits += share
				p.write(z.world.now(), "赏金 · "+e.Name, share)
				p.commend(z.world.now(), reward)
				p.progress("kill", 1)
				p.notice(fmt.Sprintf("击败 %s，赏金 +%d", e.Name, share))
			}
			p.cease(e.ID)
		}
	}
}

// Pirate patrol, target acquisition, pursuit, attacks, guard intervention and
// merchant convoys run even when all connected clients send no commands.
func (z *sector) runCrew(frame uint64) {
	phase := float64(frame%1000)*math.Pi/500 + float64(z.info.ID)
	anchor := &z.port
	if z.gate.Kind == "gate" {
		anchor = &z.gate
	}
	for i := range z.crew {
		a := &z.crew[i]
		if a.ID == "" {
			continue
		}
		if a.respawn > 0 {
			a.respawn--
			if a.respawn == 0 {
				a.Entity = a.home
				a.helm = npcHelm{}
			}
			continue
		}
		if a.HP <= 0 {
			continue
		}
		if a.cooldown > 0 {
			a.cooldown--
		}
		switch a.Kind {
		case "pirate":
			z.hunt(a, i, phase)
		case "guard":
			var threat *Entity
			for k := 0; k < 2; k++ {
				b := &z.crew[k]
				if b.HP > 0 && b.Action == "attack" && distance(&b.Entity, anchor) < 17*z.npcLock(&a.Entity) && z.npcAccepts(&a.Entity, b.ID) {
					threat = &b.Entity
					break
				}
			}
			if threat != nil {
				a.Action, a.Target = "attack", threat.ID
				_, inRange := z.follow(a, threat, npcDrive(4, 1900), z.npcReach(&a.Entity, 7))
				if inRange && a.cooldown == 0 && z.energize(&a.Entity, 2) {
					hit := z.npcHit(&a.Entity, 14)
					z.impact(&a.Entity, threat, "pulse", min(hit, threat.HP+threat.Shield))
					z.hitPirate(threat, hit)
					a.cooldown = 5
				}
			} else {
				a.Action, a.Target = "orbit", anchor.ID
				waypoint := z.watchPoint(anchor, phase*5)
				z.follow(a, &waypoint, npcDrive(4, 1350), 0)
			}
		case "trader":
			if z.field != nil {
				z.mineField(a)
				continue
			}
			if a.Target == "" {
				a.Action, a.Target = "approach", z.port.ID
			}
			_, arrived := z.guideBerth(&a.helm, &a.Entity, z.objects[a.Target], npcDrive(3, 1200), 1)
			if arrived {
				if a.Target == z.port.ID {
					a.Target = z.gate.ID
					z.demand = clamp(z.demand-12, -200, 200)
				} else {
					a.Target = z.port.ID
					z.demand = clamp(z.demand+12, -200, 200)
				}
			}
		}
	}
}

// A station watch follows a circuit in front of the working face.
// The tangent and height are relative to that port, independent of the
// azimuth of the ecliptic. Gate patrols keep their original patrol plane.
func (z *sector) watchPoint(anchor *Entity, angle float64) Entity {
	s, c := math.Sincos(angle)
	v := axis3{6 * c, 6 * s, 0}
	if anchor.Kind == "station" {
		body := z.solid()
		n := body.outbound()
		const lead = 2.48
		r := math.Sqrt(36 - lead*lead)
		v = body.x.mul(r * c).add(n.cross(body.x).mul(r * s)).add(n.mul(lead))
	}
	var e Entity
	flyAlong(&e, anchor, v)
	return e
}

func (z *sector) hunt(a *npc, index int, phase float64) {
	var prey *pilot
	rangeKM := 10.
	if z.info.Security < .5 {
		rangeKM = 17
	}
	rangeKM *= z.npcLock(&a.Entity)
	for _, p := range z.pilots {
		if !z.npcAccepts(&a.Entity, p.ID) {
			continue
		}
		if p.inCapsule() || p.Docked || p.sheltered() || p.masked() || p.crossing() || p.Action == "slip" || (z.port.Kind == "station" && distance(&p.ship, &z.port) <= 5) {
			continue
		}
		d := distance(&p.ship, &a.Entity)
		// Keep pursuing a fleeing pilot past the initial detection radius.
		if p.ID == a.Target && d <= rangeKM+3 {
			prey = p
			break
		}
		if d < rangeKM {
			rangeKM = d
			prey = p
		}
	}
	if prey == nil {
		a.Action, a.Target = "patrol", ""
		angle := phase*8 + float64(index)*math.Pi
		waypoint := Entity{X: a.home.X + 2*math.Cos(angle), Y: a.home.Y + 2*math.Sin(angle), Z: a.home.Z}
		z.follow(a, &waypoint, npcDrive(0, 950), 0)
		return
	}
	a.Action, a.Target = "attack", prey.ID
	_, inRange := z.follow(a, &prey.ship, npcDrive(0, 1450), z.npcReach(&a.Entity, 6))
	if inRange && a.cooldown == 0 && z.energize(&a.Entity, 2) {
		damage := 8 + 3*index
		if z.info.Security < .5 {
			damage += 5
		}
		z.hitPilot(prey, z.npcHit(&a.Entity, damage), &a.Entity)
		a.cooldown = 6
	}
}
