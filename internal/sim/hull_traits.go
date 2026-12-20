package sim

import (
	"fmt"
	"math"
)

// Hull traits are read from the same generated edition as fitting data.
// A zero Course denotes a built-in bonus. Skill-dependent bonuses do not
// change which existing ships a returning pilot can board.
type hullTrait struct {
	Stat           string
	Percent        float64
	Course, Effect int
}

func checkHullTraits() {
	if len(harbors.Systems.Traits) != 26 {
		panic("missing ship traits")
	}
	total := 0
	for hull, traits := range harbors.Systems.Traits {
		if hull < 150 || hull > 191 || hull > 155 && hull < 172 || len(traits) == 0 {
			panic("unknown support ship")
		}
		seen := make(map[string]bool)
		for _, x := range traits {
			key := fmt.Sprintf("%s/%d", x.Stat, x.Course)
			if x.Stat == "" || x.Effect <= 0 || x.Course != 0 && (x.Course < 267 || x.Course >= subjectCount) ||
				x.Percent == 0 || x.Percent > 1000 || x.Percent <= -100 || x.Course > 0 && x.Percent <= -20 || seen[key] {
				panic(fmt.Sprintf("invalid ship trait %d: %+v", hull, x))
			}
			seen[key] = true
			total++
		}
	}
	if total != 181 {
		panic("incomplete ship trait table")
	}
}

// Multiply independent role and skill effects once per source. Calculations
// with no pilot (e.g. fitting an inactive hull) only get built-in bonuses.
func hullFactor(h int, stat string, level func(int) int) float64 {
	if h < 150 || h > 191 {
		return 1
	}
	x := 1.
	for _, b := range harbors.Systems.Traits[h] {
		if b.Stat != stat {
			continue
		}
		rank := 1
		if b.Course != 0 {
			if level == nil {
				continue
			}
			rank = level(b.Course)
		}
		x *= 1 + b.Percent*.01*float64(rank)
	}
	return x
}
func (p *pilot) trait(stat string) float64 {
	if p == nil || p.Active < 150 || p.Active > 191 || p.inCapsule() {
		return 1
	}
	return hullFactor(p.Active, stat, p.subject)
}

func (p *pilot) aidMultiplier(a *article) float64 {
	switch a.Role {
	case "bulkShield", "bulkPlate", "shieldRelay", "armorRelay", "powerRelay":
		return p.trait(a.Role + "Amount")
	}
	return 1
}

// The carrier's passenger limit is separate from the capital limit and
// from the micro field's fixed physical radius.
func (p *pilot) jumpQuota(a *article) [2]int {
	n := a.factor("mjdShipJumpCap")
	if a.Flight.Family != 1533 {
		n *= p.trait("microRiders")
	}
	return [2]int{int(math.Round(n)), int(a.factor("mjdCapitalShipJumpCap"))}
}

// Fighters launched via a structure have that installation as their
// platform. They cannot inherit the operator's personal ship bonuses.
func (p *pilot) wingTrait(v *article, stat string) float64 {
	if v.n("bay") == 1 {
		return 1
	}
	return p.trait(stat)
}
func (p *pilot) aidDrone(v *article) float64 {
	if v.Branch == "tender" && v.n("repair") > 0 {
		return p.wingTrait(v, "aidOutput")
	}
	return 1
}

func relayBand(role string) (int, string) {
	switch role {
	case "bulkPlate", "armorRelay":
		return armorBand, "armorDamageAmount"
	case "hullRelay":
		return frameBand, "structureDamageAmount"
	case "powerRelay":
		return -1, "powerTransferAmount"
	case "bulkShield", "shieldRelay":
		return shieldBand, "shieldBonus"
	}
	return -1, ""
}
func (p *pilot) transferAmount(a *article) (int, bool) {
	_, key := relayBand(a.Role)
	if key == "" {
		return 0, false
	}
	return adjusted(int(a.factor(key)), p.transferScale(a)), true
}

// Use the same base amount for the fitting panel and for the server tick.
// Receiver restrictions, range, missing HP and conversions are applied on hit.
func (p *pilot) transferScale(a *article) float64 {
	x := p.aidMultiplier(a)
	switch a.Role {
	case "bulkPlate", "bulkShield":
		b := p.running("fortify")
		if b == nil {
			b = p.running("triage")
		}
		return x * b.ratio("siegeLocalLogisticsAmountBonus") * p.running("core").ratio("industrialCoreLocalLogisticsAmountBonus")
	case "armorRelay":
		x *= p.pulseFactor(53)
	case "shieldRelay":
		x *= p.pulseFactor(52)
	}
	return x * p.running("triage").ratio("siegeRemoteLogisticsAmountBonus")
}

// Fractional wear stays with the airframe. Converting effective damage
// before applying it means recall, boarding and bonus loss cannot create HP.
// A shield-only modifier cannot also reduce the damage that spills into armor.
func (p *pilot) wingProtection(v *article) (shield, body float64) {
	if v.n("bay") == 1 {
		return 1, 1
	}
	if v.Branch == "fighter" {
		shield = p.trait("fighterShield")
		if v.Role == "support" {
			shield *= p.trait("supportShield")
		}
		return shield, 1
	}
	body = p.trait("droneLife")
	if v.Branch == "tender" && v.n("repair") > 0 {
		body *= p.trait("aidLife")
	}
	return body, body
}

func (u *airUnit) incoming(damage, shield int, rate, protection, plating float64) int {
	if damage <= 0 {
		return 0
	}
	if rate == 1 && protection == 1 && plating == 1 && u.Wear == 0 {
		return damage
	}
	raw := float64(damage) * rate
	worn := u.Wear
	left := max(0., float64(shield)-worn)
	if raw >= left*protection {
		worn += left + (raw-left*protection)/plating
	} else {
		worn += raw / protection
	}
	// Keep the full remainder between hits and across saves. Quantizing
	// every strike separately makes 55 light hits bypass the fourth HP
	// boundary on a logistics drone with 13.75x durability.
	n := int(math.Floor(worn + 1e-10))
	u.Wear = max(0., worn-float64(n))
	if u.Wear < 1e-10 {
		u.Wear = 0
	}
	return n
}

func (p *pilot) supportEffect(v *article, stat string) float64 {
	if v.Branch != "fighter" || v.Role != "support" || v.n("bay") == 1 {
		return 1
	}
	return p.wingTrait(v, stat)
}
func (p *pilot) flightPace(v *article, pace float64) float64 {
	if v.n("bay") == 1 {
		return pace
	}
	if v.Branch != "fighter" {
		return pace * p.running("core").ratio("industrialCoreBonusDroneVelocity")
	}
	if v.Role == "support" {
		if v.fleetMode() == 1 && pace > 1 {
			pace = 1 + (pace-1)*p.trait("rushStrength")
		}
		pace *= p.trait("supportSpeed")
	}
	return pace * p.trait("fighterSpeed")
}
func (p *pilot) droneWork(v *article) int {
	if v.Role == "ice" {
		return 1
	}
	return int(math.Ceil(v.Stats["rock"] * p.running("core").ratio("industrialCoreBonusDroneMining") *
		(1 + .05*float64(p.subject(30))) * (1 + .02*float64(p.subject(31))) * p.mind.mult("mining") * p.wingTrait(v, "oreYield")))
}
func (p *pilot) droneMend(v *article, rate float64) int {
	return max(1, int(math.Round(v.Stats["repair"]*p.droneAssist(v)*rate)))
}
func (p *pilot) droneAssist(v *article) float64 {
	return (1 + .05*float64(p.subject(37))) * p.mind.mult("assist") * p.mind.mult("wingRepair") * p.aidDrone(v)
}

func (p *pilot) trainedHold(h int) int {
	base := codex.Hulls[h].Hold
	if h != 150 && h != 151 || base <= 0 {
		return base
	}
	return adjusted(base, hullFactor(h, "cargoHold", p.subject))
}

// The equipment sheet gives nominal output. The receiver uses separate
// shield, armour and frame pools, and the ship in the sights may be beyond
// optimal range or affected by a repair penalty. Do not expose another
// pilot's private capacitor level when previewing energy transfers.
type aidProjection struct {
	Range     float64 `json:"coverage"`
	Delivered int     `json:"delivered"`
	Applied   int     `json:"applied"`
}

func (z *sector) aidEstimate(p, q *pilot, a *article) aidProjection {
	band, key := relayBand(a.Role)
	if key == "" || q == nil {
		return aidProjection{}
	}
	x := aidProjection{Range: z.repairScale(p, q, a)}
	if x.Range <= 0 {
		return x
	}
	multiplier := p.transferScale(a) * x.Range
	if band >= 0 && p != q {
		multiplier *= q.remoteRate()
	}
	n := adjusted(int(a.factor(key)), multiplier)
	if band < 0 {
		x.Delivered = n
		x.Applied = n
	} else {
		x.Delivered = q.localHealth(n, band)
		x.Applied = min(x.Delivered, q.condition().missing(band))
	}
	return x
}
