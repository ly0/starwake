package sim

import (
	"sync"
)

// The longest valid saved effect may originate in an air wing. Older
// capacitor effects only lasted 15 frames. Derive the additional bound
// from the shipped data, using the same conversion as an active flight.
func (v *article) jamTicks() int { return airFrames(max(5000, v.n("lock"))) }

var longestJam = sync.OnceValue(func() int {
	n := 15
	for i := range harbors.Articles {
		a := &harbors.Articles[i]
		if a.Group == "drone" && a.Stats["jam"] > 0 {
			n = max(n, a.jamTicks())
		}
	}
	return n
})

// Only the grid owning a contact can apply or clear these effects. Effects
// expire on simulation ticks. A second source never compounds a stronger snare.
type disruption struct {
	pins                               map[pointSource]pointPulse
	total                              int
	Pull, Haze, Glow, Mute, Fade, Held int
	left                               [4]int
}

func (s *disruption) apply(effect int, strength, duration int) {
	fields := [...]*int{&s.Pull, &s.Haze, &s.Glow, &s.Mute}
	dst := fields[effect]
	strength = min(90, max(0, strength))
	if strength == *dst {
		s.left[effect] = max(s.left[effect], duration)
	} else if strength > *dst {
		*dst = strength
		s.left[effect] = duration
	}
	s.Fade = max(s.Fade, s.left[effect])
}
func (s *disruption) elapse() {
	if s.pins != nil {
		s.countPins(1)
	} else if s.Held > 0 {
		s.Held--
	}
	if s.Fade <= 0 {
		return
	}
	s.Fade--
	for i, dst := range [...]*int{&s.Pull, &s.Haze, &s.Glow, &s.Mute} {
		if s.left[i] > 0 {
			s.left[i]--
		}
		if s.left[i] == 0 {
			*dst = 0
		}
	}
}

func (p *pilot) radioReach() float64 {
	x := float64(p.stats.Receiver.Range)
	if p.field != nil {
		x *= p.field.lock
	}
	if p.haze.Fade > 0 {
		x *= 1 - .01*float64(p.haze.Haze)
	}
	return p.systemReach(x)
}
func (p *pilot) activeRange(km float64) float64 {
	if p.haze.Fade > 0 {
		return km * (1 - .01*float64(p.haze.Mute))
	}
	return km
}
func (z *sector) canProject(p *pilot) bool {
	a := z.posts[z.commandPost]
	return z.operator != "" && z.operator == p.ID && a != nil && !a.disabled && !a.Immortal && distance(&a.Entity, &p.ship) <= 30 && !p.Docked && !p.crossing() && p.Action != "spool"
}
func (z *sector) projectCraft(p *pilot, u *airUnit, a *sortie, v *article, e *Entity, frame uint64, f airEnvelope, primary, effect bool) {
	if effect {
		a.effectAt = frame + uint64(f.Interval)
		chance := airAttenuation(distance(&a.Entity, e), f.Effect, f.AssistFade)
		if float64(riftMix(int(frame)+int(pilotPhase(p.ID)), u.Serial)%10000) < 10000*chance {
			z.projectEffect(p.ID, v, e, f.Kind, f.Interval, frame, u.Serial, p.supportEffect(v, f.Kind+"Strength"))
			z.impact(&a.Entity, e, "echo", 0)
		}
	}
	if !primary {
		return
	}
	a.cooldown = f.Total
	hits := v.Stats["strength"]
	if hits == 0 {
		hits = v.Stats["burstBase"]
	}
	z.wingImpulse(p, u, a, v, e, hits, z.efficiency(a, e, v, f))
}
func (z *sector) effectCraft(v *article, e *Entity, role string, span int, frame uint64, serial int) {
	z.projectEffect("", v, e, role, span, frame, serial, 1)
}
func (z *sector) projectEffect(owner string, v *article, e *Entity, role string, span int, frame uint64, serial int, gain float64) {
	if q := z.players[e.ID]; q != nil {
		if q.sheltered() || q.invulnerable() {
			return
		}
		switch role {
		case "snare":
			q.haze.apply(0, adjusted(-v.n(role), gain), span)
		case "paint":
			q.haze.apply(2, v.n(role), span)
		case "mute":
			q.haze.apply(1, -v.n(role), span)
		case "dim":
			q.haze.apply(3, -v.n(role), span)
		case "tether", "displace":
			before := q.foldHeld()
			if role == "tether" {
				q.haze.apply(0, -v.n(role), span)
			}
			q.haze.holdWing(pointSource{owner, serial}, max(1, v.n("point"), v.n("displace")), span)
			if !before && q.foldHeld() {
				q.notice(q.heldReason())
			}
		case "jam":
			if !q.jamShield() && float64(riftMix(int(frame), serial)%1000) < v.Stats["jam"]*120*gain {
				q.Combat.Jam = max(q.Combat.Jam, v.jamTicks())
				q.clearSensors()
			}
		case "drain":
			q.Energy = max(0, q.Energy-adjusted(v.n(role), gain))
		}
		q.fresh = true
	} else if r := z.space.raid; r != nil {
		for _, b := range r.units {
			if &b.Entity != e {
				continue
			}
			switch role {
			case "jam", "mute", "dim", "drain":
				b.cooldown = max(b.cooldown, min(span, adjusted(10+v.n("jam"), gain)))
			case "tether", "displace", "snare":
				b.helm.velocity = b.helm.velocity.mul(max(.10, 1-.45*gain))
			case "paint":
				b.cooldown += 3
			}
			break
		}
	}
}
func (z *sector) wingImpulse(p *pilot, u *airUnit, a *sortie, v *article, e *Entity, hits, efficiency float64) {
	if p.invulnerable() || p.running("triage") != nil {
		return
	}
	damage := z.wingVolley(p, u, v, hits, efficiency)
	if damage <= 0 {
		z.impact(&a.Entity, e, "echo", 0)
		return
	}
	if q := z.players[e.ID]; q != nil {
		z.hitPilotWith(q, damage, &p.ship, &a.Entity, "pulse")
		return
	}
	if e.Kind == "drone" {
		z.strikeKite(p, &a.Entity, e, damage, "pulse")
		return
	}
	if z.resolveCivil(p, e, damage, "pulse", &a.Entity) {
		return
	}
	if z.battle != nil {
		damage = z.battle.applyResistance(e, wingSpectrum(v), damage)
	}
	z.impact(&a.Entity, e, "pulse", min(damage, e.Shield+e.HP))
	switch e.Kind {
	case "pirate":
		if !z.hitCutter(p, e, damage) {
			z.finishPirate(e, damage, p)
		}
	case "raider", "warden":
		z.shareInvaderHit(z.space.raid, p, e, damage)
	}
}

func (z *sector) canRelay(p *pilot, u *airUnit, d *sortie, v *article, now int64) string {
	if v.Branch != "fighter" || v.n("holdMs")+v.n("ringMs")+v.n("burstMs") == 0 {
		return "没有副指令"
	}
	if n := ratesOf(u.Model).stock; n > 0 && u.Spent >= n {
		return "副武器弹药用尽，请召回整备"
	}
	if reason := d.blockedBy(z, d.mark); reason != "" {
		return reason
	}
	if u.Relay > now {
		return "指令正在冷却"
	}
	e := d.mark
	if d.mode != "engage" || e == nil || z.objects[e.ID] != e || !z.hasFix(p, e) || !z.scannable(p, e) || e.Immortal {
		return "先派往一个已锁定的行动目标"
	}
	if v.n("bay") == 1 && !z.canProject(p) {
		return "请先接管已供能的建筑"
	}
	if distance(e, &d.Entity) > z.workCurve(p, v).Special+.001 {
		return "中队尚未到达作用范围"
	}
	risk := z.liability(p, e, now)
	if !p.Safety.permits(risk) || risk != "" && risk != d.agreement {
		return "行动条件已改变，请重新确认"
	}
	return ""
}
func (z *sector) relayWing(p *pilot, u *airUnit, d *sortie, v *article, now int64) bool {
	if z.canRelay(p, u, d, v, now) != "" || !z.commitAuthorized(p, d.mark, now, d.agreement) {
		return false
	}
	ms := max(v.n("holdMs"), v.n("ringMs"), v.n("burstMs"))
	u.Relay = now + int64((ms+999)/1000)
	if ratesOf(u.Model).stock > 0 {
		u.Spent++
	}
	if v.n("holdMs") > 0 {
		z.projectEffect(p.ID, v, d.mark, "tether", airFrames(v.n("holdMs")), z.world.frame, u.Serial, 1)
		z.impact(&d.Entity, d.mark, "echo", 0)
		return true
	}
	f := z.workCurve(p, v)
	hits := v.Stats["burstBase"]
	if v.n("ringMs") > 0 {
		hits = v.Stats["strength"] * 3
	}
	f.Optimal, f.Limit = f.Special, f.Special
	z.wingImpulse(p, u, d, v, d.mark, hits, z.efficiency(d, d.mark, v, f))
	return true
}

// Strength and ticks remaining are private to the affected cockpit.
// No source coordinates or information on uninvolved contacts are sent.
type signalEffects struct {
	Slow        [2]int `json:"slow,omitzero"`
	Sensor      [2]int `json:"sensor,omitzero"`
	Signature   [2]int `json:"signature,omitzero"`
	Attenuation [2]int `json:"attenuation,omitzero"`
	Tether      int    `json:"tether,omitempty"`
}

func (s disruption) report() signalEffects {
	return signalEffects{
		Slow: [2]int{s.Pull, s.left[0]}, Sensor: [2]int{s.Haze, s.left[1]},
		Signature: [2]int{s.Glow, s.left[2]}, Attenuation: [2]int{s.Mute, s.left[3]}, Tether: s.Held,
	}
}
