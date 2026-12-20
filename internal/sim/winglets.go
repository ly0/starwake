package sim

import (
	"fmt"
	"math"
)

// The three mirror craft are ordinary, independently addressable contacts.
// A launch leases a target for one emitter cycle. If authorization, power
// or the owner's lock goes away the group heads back under its own drive.
type flightGroup struct {
	solution fireSolution
	members  [3]npc
	lease    uint64
	mark     *Entity
	rate     int
}

func (z *sector) principal(e *Entity) *pilot {
	if e.Kind == "drone" {
		return z.players[e.Principal]
	}
	return z.players[e.ID]
}

func (z *sector) launchGroup(p *pilot, e *Entity, rate int) {
	if p.winglets == nil {
		p.winglets = &flightGroup{}
		count, _ := p.wingFeed()
		var rails [3]launchRail
		for i := 0; i < count; i++ {
			id := fmt.Sprintf("kite-%x-%x-%d", z.world.frame, pilotPhase(p.ID), i+1)
			for z.objects[id] != nil {
				id += "x"
			}
			a := &p.winglets.members[i]
			a.Entity = Entity{ID: id, Kind: "drone", Principal: p.ID, Variant: i,
				Name: fmt.Sprintf("镜雀 %02d · %s", i+1, p.ship.Name), Shield: 12, HP: 24, MaxHP: 24, Action: "approach", Target: e.ID}
			rail, ok := z.planRail(p, &airUnit{Model: i, Serial: i + 1}, rails[:i])
			if !ok {
				*a = npc{}
				continue
			}
			rails[i] = rail
			at := rail.at
			a.Face = initialHeading.turned(at.sub(p.position()))
			a.X, a.Y, a.Z = at.x, at.y, at.z
			a.cooldown = i + 1
			z.objects[id] = &a.Entity
		}
		z.fresh = true
	}
	g := p.winglets
	g.solution = z.salvo
	g.mark, g.rate, g.lease = e, rate, z.world.frame+uint64(codex.Emitters[kiteDrive].Cycle)
}
func (z *sector) showGroup(p *pilot, show func(Entity)) {
	for _, u := range p.Bay.Units {
		if a := p.air[u.Serial]; a != nil {
			show(a.helm.visibleMotion(a.Entity))
		}
	}
	if g := p.winglets; g != nil {
		for i := range g.members {
			a := &g.members[i]
			if a.HP > 0 {
				show(a.helm.visibleMotion(a.Entity))
			}
		}
	}
}
func (z *sector) withdrawGroup(p *pilot) {
	if g := p.winglets; g != nil {
		for i := range g.members {
			a := &g.members[i]
			if a.ID != "" && z.objects[a.ID] == &a.Entity {
				delete(z.objects, a.ID)
			}
		}
		p.winglets = nil
		z.fresh = true
	}
	p.Combat.Flying, p.Combat.Returning = 0, 0
}
func (z *sector) strikeKite(p *pilot, source, e *Entity, dmg int, label string) {
	if f := z.stationWing(e); f != nil {
		z.hitStationWing(f, source, dmg, label)
		if e.HP <= 0 && p != nil {
			p.cease(e.ID)
		}
		return
	}
	if owner, u, a := z.airborne(e); a != nil {
		z.breakWing(owner, u, a, dmg, source, label)
		if e.HP <= 0 {
			p.cease(e.ID)
		}
		return
	}
	owner := z.players[e.Principal]
	if owner == nil || owner.winglets == nil || e.HP <= 0 {
		return
	}
	z.impact(source, e, label, min(dmg, e.Shield+e.HP))
	if !absorb(&e.Shield, &e.HP, dmg) {
		return
	}
	z.impact(source, e, "shatter", 0)
	delete(z.objects, e.ID)
	owner.loseWing()
	owner.notice("镜雀失去联络 · 返回后可补充")
	owner.fresh = true
	z.fresh = true
	p.cease(e.ID)
}
func (z *sector) flyGroup(p *pilot, frame uint64) {
	if p.Docked || p.crossing() || p.Action == "slip" {
		z.withdrawGroup(p)
		return
	}
	g := p.winglets
	e := g.mark
	flying, returning := 0, 0
	target, consent := p.wingTarget()
	active := e != nil && frame < g.lease && z.objects[e.ID] == e && target == e.ID && z.hasFix(p, e) && distance(&p.ship, e) <= p.slotReach(kiteDrive)+.001
	if active {
		risk := z.liability(p, e, z.world.now())
		active = p.Safety.permits(risk) && (risk == "" || risk == consent)
	}
	for i := range g.members {
		a := &g.members[i]
		if a.HP <= 0 {
			continue
		}
		if a.cooldown > 0 {
			a.cooldown--
		}
		vel := envelope{limit: 5.4, tau: .54}
		target, _ = p.wingTarget()
		if !active || target != e.ID || z.objects[e.ID] != e || !z.scannable(p, e) {
			a.Action, a.Target = "approach", p.ID
			out := separationVector(&p.ship, &a.Entity).direction()
			z.steerFlight(p, a, &p.ship, &p.ship, vel, p.position().add(out.mul(approachRadius(&p.ship)+.63)))
			if distance(&a.Entity, &p.ship) <= .95 {
				delete(z.objects, a.ID)
				*a = npc{}
				z.fresh = true
				continue
			}
			returning++
		} else {
			a.Action, a.Target = "approach", e.ID
			// A moving three-dimensional fan rather than three coincident
			// points. Each cycle is billed once at the owner.
			phase := float64(i)*math.Pi*2/3 + float64(frame%180)*math.Pi/30
			goal := Entity{X: e.X + math.Cos(phase)*1.24, Y: e.Y + math.Sin(phase)*1.24, Z: e.Z + .46*math.Cos(phase*2)}
			wish := flightCenter(&goal)
			if e.RimM > 0 || e.Kind == "player" {
				wish = circuitPoint(a, e, vel, 1.24, frame, i+1)
			}
			z.steerFlight(p, a, &p.ship, e, vel, wish)
			if distance(&a.Entity, e) <= 2.4 {
				a.Action = "attack"
				if a.cooldown == 0 {
					amount := g.rate / 3
					if i < g.rate%3 {
						amount++
					}
					z.deliver(g.solution, p, &a.Entity, e, kiteDrive, amount)
					a.cooldown = 5
				}
			}
		}
		flying++
	}
	if flying == 0 {
		z.withdrawGroup(p)
		if a := p.stats.Equipment; a != nil {
			p.reloadChannel(a.plan, wingChannel)
		} else if p.Rack.Loaded[p.Active] < p.emitter().Magazine {
			p.startReload()
		}
	} else {
		p.Combat.Flying, p.Combat.Returning = flying, returning
	}
}
