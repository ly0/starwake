package sim

import "math"

// Work in km and simulation frames once the catalogue has been read.
// Engagement, optimal work distance and accuracy falloff are separate.
// A squad's effect, normal output and formation movement have their own clocks.
type airEnvelope struct {
	Optimal    float64 `json:"optimal"`
	Limit      float64 `json:"limit"`
	Falloff    float64 `json:"falloff,omitempty"`
	Effect     float64 `json:"effect,omitempty"`
	AssistFade float64 `json:"effectFade,omitempty"`
	Special    float64 `json:"special,omitempty"`
	Total      int     `json:"total"`
	Interval   int     `json:"interval"`
	Kind       string  `json:"kind,omitempty"`
}

func airFrames(ms int) int { return max(1, (ms+199)/200) }
func (z *sector) workCurve(p *pilot, v *article) airEnvelope {
	a := airEnvelope{Optimal: v.Stats["reach"] * .001, Limit: v.Stats["optimal"] * .001,
		Falloff: v.Stats["falloff"] * .001, Effect: v.Stats["effectRange"] * .001, AssistFade: v.Stats["effectFade"] * .001}
	if v.Branch == "fighter" {
		a.Limit = v.Stats["targetRange"] * .001
		if v.n("ms") == 0 && v.Stats["burstBase"] > 0 {
			a.Optimal = v.Stats["burstReach"] * .001
		}
		if v.n("holdReach") > 0 {
			a.Special = v.Stats["holdReach"] * .001
		} else if v.n("burstReach") > 0 {
			a.Special = v.Stats["burstReach"] * .001
		} else if v.n("ringMs") > 0 {
			a.Special = a.Optimal
		}
	} else if v.Branch == "patrol" || v.Branch == "mixed" {
		a.Optimal *= 1 + .05*float64(p.subject(61))
	}
	if v.Branch == "spectrum" || v.Branch == "tug" || v.Branch == "mixed" {
		a.Kind = v.Role
		if a.Effect == 0 {
			a.Effect = a.Optimal
		}
	} else if v.Role == "support" {
		for _, role := range []string{"jam", "snare", "displace", "drain"} {
			if v.Stats[role] != 0 {
				a.Kind = role
				break
			}
		}
	}
	if a.Kind != "" {
		a.Effect *= p.supportEffect(v, a.Kind+"Range")
	}
	if a.Kind != "" && v.Stats["strength"] == 0 {
		a.Optimal = a.Effect
	}
	if a.Limit == 0 {
		a.Limit = max(a.Optimal, a.Effect)
	}
	if weather, penalty := z.climate(); weather == 3 && operatingType(v) == "engage" {
		scale := 1 - .01*float64(penalty)
		a.Optimal *= scale
		a.Falloff *= scale
	}
	ms := v.n("ms")
	if ms == 0 {
		ms = v.n("burstMs")
	}
	if ms == 0 {
		ms = v.n("effectMs")
	}
	if v.Role == "ice" {
		ms = adjusted(ms, p.mind.less("ice")*p.wingTrait(v, "iceCycle")*p.running("core").ratio("industrialCoreBonusDroneIceHarvesting")*(1-.05*float64(p.subject(21)))*(1-.02*float64(p.subject(22))))
	}
	if ms == 0 {
		ms = 5000
	}
	a.Total = airFrames(ms)
	a.Interval = airFrames(max(ms, v.n("effectMs")))
	return a
}
func airAttenuation(gap, optimal, falloff float64) float64 {
	if gap <= optimal+.000001 {
		return 1
	}
	if falloff <= 0 {
		return 0
	}
	d := (gap - optimal) / falloff
	return math.Exp2(-d * d)
}
func (f airEnvelope) reachable(v *article, dist float64) bool {
	if dist > f.Limit+.001 {
		return false
	}
	if f.Kind != "" && dist <= f.Effect+2*f.AssistFade+.001 {
		return true
	}
	return (f.Kind == "" || v.Stats["strength"] > 0) && (f.Falloff > 0 || dist <= f.Optimal+.001)
}
func (z *sector) efficiency(d *sortie, e *Entity, v *article, f airEnvelope) float64 {
	delta := separationVector(&d.Entity, e)
	dist := distance(&d.Entity, e)
	if dist > f.Limit+.001 {
		return 0
	}
	value := airAttenuation(dist, f.Optimal, f.Falloff)
	size := float64(max(1, z.signature(e)))
	going := z.movingMark(e).v
	if v.Stats["tracking"] > 0 {
		// Use relative transverse motion. Parallel ships can have a high
		// absolute speed and near-zero angular separation rate.
		across := going.sub(d.helm.velocity).cross(delta.direction()).length() / max(.001, dist)
		turn := v.Stats["tracking"] * z.trackingFactor(&d.Entity)
		ratio := across * v.Stats["resolution"] / (turn * size)
		value *= math.Exp2(-ratio * ratio)
	} else if v.Stats["targetMark"] > 0 {
		mark, speed := v.Stats["targetMark"], v.Stats["flightPace"]
		if q := z.players[d.Principal]; q != nil && v.Branch == "fighter" {
			mark *= q.wingTrait(v, "fighterBlast")
			speed *= q.wingTrait(v, "fighterExpansion")
			if a := q.running("integrated"); a != nil && v.n("bay") != 1 {
				mark *= a.factor("ISAFighterExplosionRadiusReductionBonusActive")
				speed *= a.factor("ISAFighterExplosionVelocityBonusActive")
			}
		}
		fill := math.Min(1., size/mark)
		pace := math.Min(1., speed/(1.+1000*going.length()))
		value *= math.Sqrt(max(0., fill*pace))
	}
	return value
}

// Apply each activity's own skill. Specialist certificates correspond to the
// equipment family chosen by the player, not to their birthplace.
func (p *pilot) wingOutput(v *article) float64 {
	if p.inCapsule() {
		return 0
	}
	if v.n("bay") == 1 {
		return 1
	}
	ratio := p.mind.mult("hit")
	if v.Branch != "fighter" {
		ratio *= p.trait("droneDamage") * p.running("triage").ratio("droneDamageBonus") * p.running("core").ratio("industrialCoreBonusDroneDamageHP")
	}
	if v.Branch == "fighter" {
		ratio *= p.trait("fighterDamage") * (1 + .05*float64(p.subject(15)))
		if f := codex.Frames[p.Active]; f.Role == "wing" {
			ratio *= 1 + .01*float64(f.Bonus)
		}
		switch v.Role {
		case "heavy":
			ratio *= 1 + .05*float64(p.subject(19))
		case "light":
			ratio *= 1 + .05*float64(p.subject(26))
		}
	} else {
		ratio *= 1 + .10*float64(p.subject(60))
		key := 25
		switch {
		case v.Role == "sentry":
			key = 43
		case v.n("bw") >= 25:
			key = 18
		case v.n("bw") >= 10:
			key = 27
		}
		ratio *= 1 + .05*float64(p.subject(key))
	}
	for _, req := range v.Need {
		switch req[0] {
		case 1, 2, 6, 7, 16, 17, 32, 33:
			ratio *= 1 + .02*float64(p.subject(req[0]))
		}
	}
	return ratio
}
func (v *article) fleetMode() int {
	if v.n("rushMs") > 0 {
		return 1
	}
	if v.n("evade") > 0 {
		return 2
	}
	if v.n("strideMs") > 0 {
		return 3
	}
	return 0
}
func (d *sortie) boostStats(v *article, frame uint64) (pace, glow, tough float64) {
	if frame >= d.boost {
		return 1, 1, 1
	}
	switch v.fleetMode() {
	case 1:
		return 1 + v.Stats["rush"]*.01, 1 + v.Stats["rushGlow"]*.01, 1
	case 2:
		return 1 + v.Stats["veilSpeed"]*.01, 1 + v.Stats["veilGlow"]*.01, v.Stats["veilFactor"]
	case 3:
		return 1, 1 + v.Stats["foldGlow"]*.01, 1
	}
	return 1, 1, 1
}
func (d *sortie) powerOn(u *airUnit, v *article, frame uint64, now int64) {
	span := max(v.n("rushMs"), v.n("evade"), v.n("strideMs"))
	d.boost = frame + uint64(airFrames(span))
	cooldown := ratesOf(v.ID).drive
	d.next = frame + uint64(airFrames(cooldown*1000))
	u.Engine = now + int64(cooldown)
	if v.fleetMode() == 3 {
		d.align = separationVector(&d.Entity, d.mark).direction()
		d.shifting = true
	}
}
func (z *sector) wingShift(p *pilot, d *sortie, v *article, frame uint64) {
	if !d.shifting {
		return
	}
	if d.mode != "engage" || d.mark == nil || z.objects[d.mark.ID] != d.mark || !z.hasFix(p, d.mark) || z.scramWing(d) {
		d.shifting = false
		d.boost = 0
		p.notice("中队取消短跳，锁定或指令已改变")
		return
	}
	if frame < d.boost {
		return
	}
	d.shifting = false
	at := axis3{d.X, d.Y, d.Z}.add(d.align.mul(.001 * v.Stats["stride"]))
	if !z.inside(at.x, at.y, at.z) || farKind(z.info.Orbit) == abyss {
		p.notice("超出可用航区，中队留在原处")
		return
	}
	pos, _ := z.trafficSpace(&d.Entity).checkedFix(at)
	if !z.clearLanding(p, d, z.airHost(p, d), pos) {
		p.notice("中队短跳落点受阻，已取消")
		return
	}
	d.X, d.Y, d.Z = pos.x, pos.y, pos.z
	d.helm = npcHelm{}
	z.fresh = true
}
func (d *sortie) cruise(v *article, dist float64, vel envelope) envelope {
	if v.Stats["cruise"] > 0 {
		goal := max(v.Stats["switchAt"], v.Stats["orbit"]*1.5) * .001
		if dist <= goal {
			vel.limit = min(vel.limit, v.Stats["cruise"]*.001)
		}
	}
	return vel
}
