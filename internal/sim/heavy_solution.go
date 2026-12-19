package sim

import "math"

// Weapon calculations use metres, seconds, radians and reference HP until
// impact. Positions and velocity vectors in the flight model are km and km/s.
type gunSolution struct {
	fuseMetres float64
	chamberLoad
	Capacity  int              `json:"capacity"`
	Steps     int              `json:"steps"`
	Reload    int              `json:"reload"`
	Draw      int              `json:"draw"`
	Reach     float64          `json:"reach"`
	Falloff   float64          `json:"falloff,omitempty"`
	Tracking  float64          `json:"tracking,omitempty"`
	Velocity  float64          `json:"velocity,omitempty"`
	Duration  float64          `json:"duration,omitempty"`
	Blast     float64          `json:"blast,omitempty"`
	Expansion float64          `json:"expansion,omitempty"`
	Exponent  float64          `json:"exponent,omitempty"`
	Volley    [4]float64       `json:"volley"`
	Ramp      float64          `json:"ramp,omitempty"`
	Limit     float64          `json:"limit,omitempty"`
	Target    *batteryEstimate `json:"target,omitempty"`
}
type batteryEstimate struct {
	Range     float64 `json:"range"`
	Angular   float64 `json:"angular"`
	Signature float64 `json:"signature"`
	Speed     float64 `json:"speed"`
	Chance    float64 `json:"chance"`
	Applied   float64 `json:"applied"`
	Time      float64 `json:"time,omitempty"`
}

var gunSpectrum = [4]string{"emDamage", "thermalDamage", "kineticDamage", "explosiveDamage"}

func (s gunSolution) total() float64 { return s.Volley[0] + s.Volley[1] + s.Volley[2] + s.Volley[3] }
func (p *pilot) gunBonus(a *article, key string) float64 {
	multiplier := 1.
	for _, bonus := range harbors.Systems.Bonuses[p.Active] {
		if bonus.Family == a.Flight.Family && bonus.Stat == key {
			rank := 1
			if bonus.Course != 0 {
				rank = p.subject(bonus.Course)
			}
			multiplier *= 1 + .01*bonus.Percent*float64(rank)
		}
	}
	return multiplier
}
func (p *pilot) heavyProfile(a, b *article, ramp int) gunSolution {
	var s gunSolution
	if !heavyBattery(a) {
		return s
	}
	skill := func(i int, x float64) float64 {
		if i == 0 {
			return 1
		}
		return 1 + float64(p.subject(i))*x
	}
	mul := func(key string) float64 {
		// Unspecified dogma multipliers have a neutral value.
		if v := b.factor(key); v > 0 {
			return v
		}
		return 1
	}
	mod := func(key string) float64 { return p.gunBonus(a, key) }
	siege := p.running("fortify")
	ms := a.Stats["cycleMS"] * mod("speed")
	draw := a.Stats["drawGJ"] * mod("capacitorNeed") * b.ratio("capNeedBonus")
	reload := a.factor("reloadTime") * mod("reloadTime")
	if reload >= 1 {
		s.Reload = systemSteps(int(math.Round(reload)))
	}
	mult := skill(a.n("training"), .05)
	if a.Branch == "xlRack" {
		ms *= skill(227, -.02) * skill(237, -.03) * skill(a.n("specialistCourse"), -.02)
		if a.Role == "torpRapid" {
			ms *= siege.ratio("siegeHAWMissileROFBonus")
		} else {
			ms *= siege.ratio("siegeLauncherROFBonus")
		}
		mult *= skill(236, .02) * siege.ratio("siegeMissileDamageBonus")
		s.Velocity = b.factor("maxVelocity") * skill(233, .10) * p.fieldRatio("castDisrupt", "missileVelocityBonus") * p.spectralEmitter(tideDrive)
		// Only ordinary torpedoes (the rapid launcher) use the siege
		// velocity modifier. XL ammunition has its own flight envelope.
		if a.Role == "torpRapid" {
			s.Velocity *= siege.ratio("siegeTorpedoVelocityBonus")
		}
		s.Duration = b.factor("explosionDelay") * .001 * skill(232, .10) * p.fieldRatio("castDisrupt", "explosionDelayBonus")
		s.Reach = s.Velocity * s.Duration
		s.fuseMetres = b.factor("detonationRange")
		s.Blast = b.factor("aoeCloudSize") * skill(234, -.05) * mod("aoeCloudSize") * p.fieldRatio("castDisrupt", "aoeCloudSizeBonus")
		s.Expansion = b.factor("aoeVelocity") * skill(235, .10) * p.fieldRatio("castDisrupt", "aoeVelocityBonus")
		s.Exponent = b.factor("aoeDamageReductionFactor")
	} else {
		ms *= skill(148, -.02) * skill(221, -.04)
		draw *= skill(225, -.05)
		mult *= a.factor("damageMultiplier") * skill(224, .03) * skill(a.n("specialistCourse"), .02) * mod("damageMultiplier") * siege.ratio("siegeTurretDamageBonus")
		s.Limit = a.factor("damageMultiplierBonusMax")
		s.Ramp = min(s.Limit, float64(ramp)*a.factor("damageMultiplierBonusPerCycle"))
		mult *= 1 + s.Ramp
		s.Reach = a.Stats["reachM"] * mul("weaponRangeMultiplier") * skill(222, .05) * mod("maxRange") * p.emitterFactor(prismDrive)
		s.Falloff = a.factor("falloff") * mul("fallofMultiplier") * skill(226, .05) * mod("falloff") * p.fieldRatio("castDisrupt", "falloffBonus")
		s.Tracking = a.factor("trackingSpeed") * mul("trackingSpeedMultiplier") * skill(223, .05) * mod("trackingSpeed") * p.fieldRatio("castDisrupt", "trackingSpeedBonus") * p.spectralEmitter(prismDrive)
		if p.grid != nil {
			s.Tracking *= p.grid.trackingFactor(&p.ship)
		}
	}
	for i, key := range gunSpectrum {
		s.Volley[i] = b.factor(key) * mult * mod(key)
	}
	s.Capacity = roundsIn(a, b)
	s.Steps = max(1, systemSteps(int(math.Round(ms))))
	s.Draw = max(0, int(math.Round(draw)))
	return s
}

// One random draw determines both hit and quality. Below 1% chance,
// even a wrecking hit must pass the range and tracking roll.
func (s gunSolution) hit(angular, signature, metres float64) float64 {
	tr := angular * 40000 / max(.000000001, s.Tracking*signature)
	miss := max(0., metres-s.Reach)
	if s.Falloff == 0 && miss > 0 {
		return 0
	}
	far := miss / max(1., s.Falloff)
	return math.Exp2(-(tr*tr + far*far))
}
func gunRoll(chance, roll float64) float64 {
	if roll >= chance {
		return 0
	}
	if roll < .01 {
		return 3
	}
	return roll + .49
}
func (s gunSolution) yieldAt(signature, speed float64) float64 {
	if s.Blast <= 0 || s.Expansion <= 0 || signature <= 0 {
		return 0
	}
	ratio := signature / s.Blast
	return min(1., ratio, math.Pow(ratio*s.Expansion/max(.000001, speed), s.Exponent))
}
func (z *sector) predictHeavy(p *pilot, e *Entity, s gunSolution) *batteryEstimate {
	v := z.movingMark(e).v
	span := separationVector(&p.ship, e)
	b := &batteryEstimate{Range: distance(&p.ship, e) * 1000, Signature: float64(max(1, z.signature(e))), Speed: v.length() * 1000}
	b.Angular = v.sub(p.velocity).cross(span.direction()).length() / max(.000001, span.length())
	if s.Velocity > 0 {
		if eta, ok := s.intercept(p, e, v); ok {
			b.Time = eta
			b.Chance = 1
			b.Applied = s.yieldAt(b.Signature, b.Speed)
		}
	} else {
		b.Chance = s.hit(b.Angular, b.Signature, b.Range)
		// Integrate the same shared roll used when the weapon actually fires.
		ordinary := max(0., b.Chance-.01)
		b.Applied = min(.01, b.Chance)*3 + ordinary*(.50+.5*ordinary)
	}
	return b
}
