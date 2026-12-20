package sim

import "math"

// Structure rigs have one family per calibration domain. Their effects are
// independent of ship implants and skills. Shared station attributes enter
// a single penalty list in trimInputs.apply. Only
// percentages and arc retention receive the area's multiplier.
type fireControl struct {
	Items   []int              `json:"items"`
	Factors []float64          `json:"factors"`
	Boost   map[string]float64 `json:"boost"`
}

func combatRig(a *article) bool {
	return a != nil && a.Group == "rig" && a.Branch == "shield" && a.ID >= 5454 && a.ID <= 5487
}

var opticAttributes = [...]string{
	"missileSpeedPct", "blastSpeedPct", "bombSpeedPct", "bombRadiusPct",
	"drainReachPct", "drainFallPct", "drainCostPct",
	"signalReachPct", "signalFallPct", "signalCostPct",
	"flakReachPct", "flakCostPct", "resolutionPct", "lockReachPct",
	"lockExtra", "jumpExtra", "retainExtra",
}

func (v *wallSpec) fitProcessor(a *article, g float64) {
	if v.Optics == nil {
		v.Optics = &fireControl{Boost: make(map[string]float64, 6)}
	}
	w := v.Optics
	w.Items = append(w.Items, a.ID)
	w.Factors = append(w.Factors, g)
	for _, name := range opticAttributes {
		if n := a.Stats[name]; n != 0 {
			if name != "lockExtra" && name != "jumpExtra" {
				n *= g
			}
			w.Boost[name] += n
		}
	}
	if arcRig(a) {
		v.ArcRig = a.ID
	}
}

func (v *wallSpec) enhance() (scan, reach float64) {
	if v.Optics == nil {
		return 1, 1
	}
	b := v.Optics.Boost
	v.ArcCount += int(b["jumpExtra"])
	v.ArcRetain += b["retainExtra"]
	v.Locks += int(b["lockExtra"])
	v.FlakReach += b["flakReachPct"] / 100
	v.FlakCost += b["flakCostPct"] / 100
	return 1 + b["resolutionPct"]/100, 1 + b["lockReachPct"]/100
}

func (v *wallSpec) factor(field string) float64 {
	if v.Optics == nil {
		return 1
	}
	return 1 + v.Optics.Boost[field]/100
}

// Group 1332 and 1719 only. Focused tackle (1441 and 1442), the seven
// pulse projectors and shipboard modules have separate range rules.
func projectedEW(a *article) bool {
	return signalMount(a) && (a.ID <= 5355 || a.ID >= 5360)
}

func (v *wallSpec) projection(a *article) (float64, float64) {
	opt, fall := a.Stats["reach"], a.Stats["lossM"]
	if v.Optics == nil {
		return opt, fall
	}
	switch {
	case projectedEW(a):
		return opt * v.factor("signalReachPct"), fall * v.factor("signalFallPct")
	case engineeringGun(a) && a.Role == "drain":
		return opt * v.factor("drainReachPct"), fall * v.factor("drainFallPct")
	default:
		return opt, fall
	}
}

// Store the adjusted solution at launch. An outgoing guided bomb keeps
// its blast profile and velocity even if a fitting changes mid-flight.
// Its damage application radius is distinct from its area of effect.
func (v *wallSpec) trajectory(b *article) gunSolution {
	shot := gunSolution{Velocity: b.Stats["velocity"], Duration: b.Stats["durationMS"] * .001,
		Blast: b.Stats["explosionRadius"], Expansion: b.Stats["expansion"], Exponent: b.Stats["exponent"]}
	switch b.n("family") {
	case 1546, 1547:
		if t := v.Trim; t != nil {
			shot.Velocity *= t.Velocity
			shot.Duration = math.Round(shot.Duration*t.Duration*1000) / 1000
			shot.Expansion *= t.Expansion
			shot.Blast *= t.Cloud
		} else {
			shot.Velocity *= v.factor("missileSpeedPct")
			shot.Expansion *= v.factor("blastSpeedPct")
		}
	case 1548:
		shot.Velocity *= v.factor("bombSpeedPct")
		shot.Blast *= v.factor("bombRadiusPct")
	}
	shot.Reach = shot.Duration * shot.Velocity
	return shot
}

func (v *wallSpec) neutralScale(a *article, meters float64, sig int) float64 {
	reach, loss := v.projection(a)
	if loss <= 0 {
		return 0
	}
	d := max(0, meters-reach) / loss
	if d >= 3-1e-12 {
		return 0
	}
	f := math.Exp2(-d * d)
	if n := a.n("filterM"); n > 0 {
		f *= min(1, float64(sig)/float64(n))
	}
	return f
}
