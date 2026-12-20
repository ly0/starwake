package sim

import "math"

type wingRates struct {
	drive, stock, rearm int
	warp                float64
	recharge            int
	sensor              float64
	resist              [4]int
}

func ratesOf(model int) wingRates {
	if i := model - firstSquadron; i >= 0 && i < len(flightRates) {
		return flightRates[i]
	}
	return wingRates{}
}

func (z *sector) fighterExposure(rate wingRates, src *Entity) float64 {
	if rate.resist == ([4]int{}) || src == nil {
		return 1
	}
	var mix [4]float64
	if src.Kind == "drone" {
		if a := product(src.Variant); a != nil {
			mix = [4]float64{a.Stats["arc"], a.Stats["heat"], a.Stats["pulse"], a.Stats["impact"]}
		}
	} else if z.salvo.charge != 0 && z.salvo.pilot == src.ID {
		for i, key := range gunSpectrum {
			mix[i] = product(z.salvo.charge).factor(key)
		}
	}
	// Unclassified environmental and legacy hits have no elemental mix.
	total, stopped := 0., 0.
	for i, power := range mix {
		total += power
		stopped += power * float64(rate.resist[i])
	}
	if total <= 0 {
		return 1
	}
	return 1 - .01*stopped/total
}

// Shields in the save are the sum remaining, not a common shield shared
// by every fighter. Rear aircraft have priority when distributing that
// sum. Resolve the current aircraft's shield and frame in order before
// the next one, including when a volley penetrates multiple aircraft.
func (u *airUnit) hitFlight(a *sortie, damage int, rate, guard, frame float64) int {
	if damage <= 0 || a.HP <= 0 || rate <= 0 || guard <= 0 || frame <= 0 {
		return 0
	}
	raw := float64(damage) * rate
	start := a.HP + a.Shield
	maxShield, maxHP := product(u.Model).n("shield"), u.hitpoints()
	take := func(layer int, cost float64) int {
		if layer <= 0 || raw <= 0 {
			return 0
		}
		needed := (float64(layer) - u.Wear) * cost
		if raw+1e-9 >= needed {
			raw = max(0., raw-needed)
			u.Wear = 0
			return layer
		}
		n := u.Wear + raw/cost
		raw = 0
		hit := int(math.Floor(n + 1e-10))
		u.Wear = max(0., n-float64(hit))
		return hit
	}
	for a.HP > 0 && raw > 0 {
		rear := (a.HP - 1) / maxHP
		front := max(0, a.Shield-rear*maxShield)
		a.Shield -= take(front, guard)
		a.HP -= take(a.HP-rear*maxHP, frame)
	}
	a.chargeFraction = 0
	return start - a.HP - a.Shield
}

// The square-root shield state recovers exponentially. Keep fractions
// on the live actor so a shield just above zero can recharge without an
// arbitrary one-HP floor per second. Only the depleted members recharge.
func (d *sortie) rechargeWing(u *airUnit) int {
	r := ratesOf(u.Model)
	if r.recharge <= 0 {
		return max(1, u.shieldMax()/80)
	}
	per := product(u.Model).n("shield")
	if per <= 0 {
		return 0
	}
	full := u.Shield / per
	if full >= u.Count {
		return 0
	}
	empty := u.Count - full - 1
	level := float64(u.Shield%per) + d.chargeFraction
	step := -math.Expm1(-5000 / float64(r.recharge))
	charge := math.Sqrt(min(1., level/float64(per)))
	next := charge + (1-charge)*step
	total := (next*next + float64(empty)*step*step) * float64(per)
	gain := max(0, total-float64(u.Shield%per))
	d.chargeFraction = gain - math.Floor(gain)
	return int(gain)
}

func (d *sortie) blockedBy(z *sector, target *Entity) string {
	if target == nil {
		return ""
	}
	if !z.npcAccepts(&d.Entity, target.ID) {
		return "中队感应遭干扰"
	}
	if x := z.spectra[&d.Entity]; x != nil && x.lock < 1 && distance(&d.Entity, target) > .001*float64(product(d.Variant).n("targetRange"))*x.lock {
		return "中队锁定距离受压制"
	}
	return ""
}

func (z *sector) scramWing(d *sortie) bool {
	b := z.spectra[&d.Entity]
	return z.focused[&d.Entity].brake || b != nil && b.scram
}
