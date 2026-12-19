package sim

import "math"

// The pilot's hangar and flight controls read the same modifiers as each
// movement / firing tick. These numbers are private. They don't belong in
// the sector broadcast, nor should they be written back into the hangar.
type sortieProfile struct {
	Speed    float64 `json:"speed"`
	Shield   float64 `json:"shield"`
	Body     float64 `json:"body"`
	Mend     int     `json:"mend,omitempty"`
	Harvest  int     `json:"harvest,omitempty"`
	Volley   int     `json:"volley,omitempty"`
	Silenced bool    `json:"silenced,omitempty"`
	Force    float64 `json:"force,omitempty"`
}

func (z *sector) wingSpeed(p *pilot, v *article, pace float64) float64 {
	speed := v.Stats["speed"]
	if v.n("bay") != 1 {
		speed *= (1 + .05*float64(p.subject(11))) * p.mind.mult("wingSpeed")
	}
	speed *= p.flightPace(v, pace)
	if weather, _ := z.climate(); weather == 3 {
		speed *= 1.5
	}
	return speed
}

func (p *pilot) wingDefense(v *article, rate float64) (scale, shield, body float64) {
	if v.Branch != "fighter" {
		rate /= (1 + .05*float64(p.subject(62))) * p.running("core").ratio("industrialCoreBonusDroneDamageHP")
	}
	shield, body = p.wingProtection(v)
	return rate, shield, body
}

func (z *sector) wingVolley(p *pilot, u *airUnit, v *article, hits, efficiency float64) int {
	if p.invulnerable() || p.running("triage") != nil {
		return 0
	}
	scale := .16
	if v.Branch == "fighter" {
		// Preserve the authored full-flight volley, then count only live guns.
		scale = .055 * float64(u.Count) / math.Sqrt(float64(max(1, v.n("count"))))
	}
	if weather, penalty := z.climate(); weather >= 0 && weather != 3 && v.Stats["strength"] > 0 {
		key := [...]string{"arc", "impact", "heat", "", "pulse"}[weather]
		efficiency *= 1 + .01*float64(penalty)*v.Stats[key]/v.Stats["strength"]
	}
	return int(math.Round(hits * scale * p.wingOutput(v) * efficiency))
}

func (z *sector) wingProfile(p *pilot, u *airUnit, v *article, curve airEnvelope) sortieProfile {
	pace, rate := 1., 1.
	if d := p.air[u.Serial]; d != nil {
		pace, _, rate = d.boostStats(v, z.world.frame)
	}
	rate, shield, body := p.wingDefense(v, rate)
	stats := sortieProfile{Speed: z.wingSpeed(p, v, pace), Shield: shield / rate, Body: body / rate}
	switch v.Branch {
	case "harvest":
		stats.Harvest = p.droneWork(v)
	case "tender":
		stats.Mend = p.droneMend(v, 1)
	default:
		hits := v.Stats["strength"]
		if hits == 0 {
			hits = v.Stats["burstBase"]
		}
		if hits > 0 {
			stats.Silenced = p.invulnerable() || p.running("triage") != nil
			stats.Volley = z.wingVolley(p, u, v, hits, 1)
		}
	}
	if curve.Kind != "" {
		stats.Force = p.supportEffect(v, curve.Kind+"Strength")
	}
	return stats
}
