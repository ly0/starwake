package sim

import (
	"fmt"
	"math"
)

// A public criminal flag and an outstanding response are different. Being
// offline can expire the former, but does not resolve the latter. Destruction
// and rescue clear the obligation; the original public timer keeps running.
func (l justice) pending(now int64) bool {
	return l.Criminal > now || l.Intercept > 0
}

// Measure to the first effect, not the creation of a ship. The middle
// on-grid and remote-grid entries are our interpolation. Routine patrols,
// marshals and low-security sentries never count as criminal response.
// ResponseGuide publishes the ordinary response for grades 0.5 to 0.9.
// The HUD shows a local estimate only. Already-dispatched pilots always
// use their own authoritative deadline, even when another ship arrives.
func ResponseGuide() [5]int64 {
	return [5]int64{19, 14, 10, 7, 6}
}

func (z *sector) responseSeconds() int64 {
	i := clamp(int(math.Round(z.info.Security*10)), 5, 9) - 5
	at := z.world.millis()
	if z.policeHere > 0 || z.watch != nil && z.watch.Until > at {
		return [...]int64{9, 8, 6, 4, 2}[i]
	}
	home := &z.world.sectors[z.info.ID]
	if home.policeActive.Load() > 0 || home.watchExpires.Load() > at {
		return [...]int64{24, 19, 15, 12, 11}[i]
	}
	return ResponseGuide()[i]
}

func (z *sector) scheduleResponse(p *pilot) {
	due := z.world.millis() + z.responseSeconds()*1000
	p.Law.Intercept = due
	p.Law.Response = due/1000 - 1
	p.fresh = true
}

func (z *sector) dismissPatrol(p *pilot) {
	if a := p.escortGuard; a != nil {
		if a.Flag == "police" {
			z.policeHere--
			z.world.sectors[z.info.ID].policeActive.Add(-1)
		}
		if z.objects[a.ID] == &a.Entity {
			delete(z.objects, a.ID)
		}
		z.fresh = true
	}
	p.escortGuard = nil
	p.reliefAt = 0
	p.sentry = false
}

// A patrol is a public, server-flown ship. The pilot owns no part of its
// state. A fleeing offender moving between grids carries the sentence,
// never a pointer into the previous grid. Berth rescue ends a pursuit.
func (z *sector) dispatchGuard(p *pilot, strong bool) {
	id := fmt.Sprintf("watch-%x-%x", z.world.frame, pilotPhase(p.ID))
	for z.objects[id] != nil {
		id += "x"
	}
	name, flag := "港务警备艇", "sentry"
	if strong {
		name, flag = "联防 · 巡缉舰", "marshal"
		if p.Law.pending(z.world.now()) {
			name, flag = "联防 · 执法舰", "police"
		}
	}
	a := &npc{Entity: Entity{ID: id, Name: name, Flag: flag, Action: "attack", Target: p.ID, HP: 480, MaxHP: 480, Shield: officerShield,
		Kind: "guard", Variant: officerVariant}, cooldown: 4}
	bearing := float64(pilotPhase(p.ID)%360) * math.Pi / 180
	offset := axis3{math.Cos(bearing) * 11, math.Sin(bearing) * 11, 3}
	start := p.position().add(offset)
	if !z.inside(start.x, start.y, start.z) {
		start = p.position().mul(.90)
	}
	f := z.trafficSpace(&a.Entity)
	if q, changed := f.checkedFix(start); changed {
		start = q
	}
	a.X, a.Y, a.Z = start.x, start.y, start.z
	a.home = a.Entity
	if flag == "police" {
		z.policeHere++
		z.world.sectors[z.info.ID].policeActive.Add(1)
		a.cooldown = 0
	}
	p.escortGuard = a
	z.objects[id] = &a.Entity
	z.announce(name + " 抵达 · 追缉 " + p.ship.Name)
}

func (z *sector) responseTick() {
	now := z.world.now()
	for _, p := range z.pilots {
		if p.inviter != nil && (p.Invite.Until <= now || z.players[p.Invite.From] != p.inviter) {
			p.Invite, p.inviter = challenge{}, nil
			p.fresh = true
		}
		z.refreshLocal(p, now)
		if p.Law == (justice{}) && p.escortGuard == nil {
			continue
		}
		l := &p.Law
		old := *l
		l.expire(now)
		if old.Standing != l.Standing {
			p.notice(fmt.Sprintf("巡防复核 · 个人安等 %+.2f → %+.2f", float64(old.Standing)/100, float64(l.Standing)/100))
		}
		high := z.info.Security >= .5
		police := high && l.pending(now)
		strong := police || z.factionPursuit(p)
		local := !high && p.sentry && (l.Suspect > now || l.Criminal > now)
		if !strong && !local || p.Docked || p.inCapsule() {
			if p.escortGuard != nil || p.sentry {
				z.dismissPatrol(p)
			}
			l.Response, l.Intercept = 0, 0
		}
		if old != *l {
			p.fresh, z.fresh = true, true
		}
		if (!strong && !local) || p.inCapsule() || p.Docked || p.sheltered() || p.crossing() || p.Action == "slip" || p.receiving() {
			continue
		}
		if police {
			if l.Intercept == 0 {
				if p.escortGuard != nil && p.escortGuard.Flag == "marshal" {
					z.dismissPatrol(p)
					l.Response = 0
				}
				if l.Response > 0 { // Existing v1 checkpoint in transit.
					l.Intercept = (l.Response + 1) * 1000
					p.fresh = true
				} else {
					z.scheduleResponse(p)
				}
			}
			if z.world.millis()+1000 < l.Intercept {
				continue
			}
		} else if strong {
			if l.Response == 0 {
				l.Response = now + 5
				p.fresh = true
			}
			if l.Response > now {
				continue
			}
		}
		// A local patrol does not silently acquire the powers of the
		// criminal response unit or retain them after the timer expires.
		if a := p.escortGuard; strong && a != nil && (a.Flag == "police") != police {
			z.dismissPatrol(p)
		}
		if p.escortGuard == nil {
			if !police && p.reliefAt > now {
				continue
			}
			p.reliefAt = 0
			z.dispatchGuard(p, strong)
		}
		a := p.escortGuard
		if police {
			z.chargeOfficer(a)
		}
		if a.cooldown > 0 {
			a.cooldown--
		}
		_, inRange := z.follow(a, &p.ship, npcDrive(4, 3600), 7)
		if police {
			// Normally visible a second before contact. A late rejoin may be overdue.
			// Do not make dispatch or the visible bracket the first effect.
			inRange = z.world.millis() >= l.Intercept && distance(&a.Entity, &p.ship) <= 24
		}
		if !inRange || a.cooldown != 0 {
			continue
		}
		a.cooldown = 5
		loss := 9
		if strong {
			loss = 38
		}
		if police {
			loss = max(76, (p.MaxShield+p.MaxHull+2)/3)
		}
		if z.hitPilot(p, loss, &a.Entity) {
			l.Response = 0
			if police {
				z.leaveWatch(a)
			}
			z.announce(a.Name + " 已结案 · " + p.ship.Name + " 的舰船已被击毁")
		}
	}
}

func (z *sector) resolveCivil(p *pilot, e *Entity, damage int, label string, source *Entity) bool {
	if e.Kind == bombKind {
		z.hitMunition(p, source, e, damage, label)
		return true
	}
	if e.Kind == "vacant" {
		z.strikeVacant(p, e, damage, label, source)
		return true
	}
	if e.Kind == "silo" {
		z.strikeSilo(p, e, damage, source, label)
		return true
	}
	if e.Kind == "coffer" {
		z.breachCase(p, source, e, damage, label)
		return true
	}
	if e.Kind == "habitat" || e.Kind == "depot" {
		z.damagePost(p, e, damage, source, label)
		return true
	}
	_, immune := z.disposition(e, z.world.now())
	if immune {
		p.Combat.Last = 0
		z.impact(source, e, "immune", 0)
		p.stopAt(e.ID)
		p.notice(e.Name + " · 不可损坏 · 未造成伤害，已停火")
		return true
	}
	if responseHull(e) {
		z.hitResponse(p, e, damage, label, source)
		return true
	}
	if e.Kind != "trader" && e.Kind != "guard" && e.Kind != "wreck" && e.Kind != "flotsam" {
		return false
	}
	z.impact(source, e, label, min(damage, e.Shield+e.HP))
	gone := absorb(&e.Shield, &e.HP, damage)
	if e.Kind == "wreck" || e.Kind == "flotsam" {
		z.impactRemnant(z.find(e.ID))
	}
	if g := z.battle; g != nil && g.protected(e) {
		if damage > 0 && p != nil {
			m := g.record.Crew[p.ID]
			if !m.Sabotage {
				p.notice("攻击支援目标 · 本次行动奖励资格取消")
			}
			m.Sabotage = true
			g.record.Crew[p.ID] = m
		}
		if gone {
			if g.record.Plan == opCustoms {
				g.expiredCargo(z)
			}
			z.impact(e, e, "shatter", 0)
			for _, u := range z.pilots {
				u.cease(e.ID)
			}
		}
		return true
	}
	if z.workerHit(e, gone) || !gone {
		return true
	}
	p.cease(e.ID)
	if e.Kind == "guard" && e.Variant == officerVariant {
		z.retireOfficer(e)
		return true
	}
	if e.Kind == "wreck" || e.Kind == "flotsam" {
		if s := z.find(e.ID); s != nil {
			z.retire(s)
		}
		z.impact(e, e, "shatter", 0)
		p.notice("残骸已解体，不能再打捞")
		return true
	}
	if c := z.convoy; c != nil && e == &c.vessel && !c.ended() {
		z.finishConvoy(c, false)
		return true
	}
	for i := 2; i < len(z.crew); i++ {
		if &z.crew[i].Entity == e {
			z.crew[i].respawn = 300
			z.impact(e, e, "shatter", 0)
			z.announce(e.Name + " 失联 · 港务署正在调派替补")
			break
		}
	}
	return true
}
