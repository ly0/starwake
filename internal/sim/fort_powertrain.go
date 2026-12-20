package sim

import "math"

const siteLockLimit = 490000

// The station's range limiter acts after all modules and local rig bonuses.
// Keep the unconstrained reading for planning. Only Distance authorizes fire.
type stationTrim struct {
	Panels    []int   `json:"panels"`
	RawRange  int     `json:"rawRange"`
	Limit     int     `json:"limit"`
	Velocity  float64 `json:"velocity"`
	Duration  float64 `json:"duration"`
	Expansion float64 `json:"expansion"`
	Cloud     float64 `json:"cloud"`
}

func engineeringPanel(a *article) bool {
	if a == nil || a.Group != "module" {
		return false
	}
	switch a.ID {
	case 5370, 5371, 5372, 5373, 5374, 5375, 5381, 5382, 5383, 5384, 5387, 5388, 5389, 5390, 5391, 5392:
		return true
	}
	return false
}

type trimInputs struct {
	modules                                []int
	resolution, distance, damage, interval []float64
	velocity, duration, expansion, cloud   []float64
	channels                               int
}

func (s *trimInputs) add(a *article) {
	if !engineeringPanel(a) {
		return
	}
	s.modules = append(s.modules, a.ID)
	t := a.Stats
	switch {
	case a.Role == "radar":
		s.channels += a.n("extra")
		s.distance = append(s.distance, t["target"]/100)
		s.resolution = append(s.resolution, t["lock"]/100)
	case t["amp"] > 0:
		s.damage = append(s.damage, t["amp"]-1)
		s.interval = append(s.interval, 1-t["speed"])
	case t["flightSpeedPct"] > 0:
		s.velocity = append(s.velocity, t["flightSpeedPct"]/100)
		s.duration = append(s.duration, t["flightTimePct"]/100)
		s.expansion = append(s.expansion, t["applicationPct"]/100)
		s.cloud = append(s.cloud, -t["cloudPct"]/100)
	}
}

// A stronger rig can move an amplifier to second or third place. The
// penalty applies per *destination attribute*, never to the whole device.
func withRig(mods []float64, rig float64) float64 {
	if rig > 1 {
		mods = append(mods, rig-1)
	}
	return stacking(mods, 1)
}

func (s trimInputs) apply(v *wallSpec) {
	scanRig, reachRig := v.enhance()
	v.Gain = stacking(s.damage, 1) * (1 + .02*float64(v.Study))
	v.Period = stacking(s.interval, -1)
	v.Locks += s.channels
	v.Resolution = int(math.Round(float64(v.Resolution) * withRig(s.resolution, scanRig)))
	raw := int(math.Round(float64(v.Distance) * withRig(s.distance, reachRig)))
	v.Distance = min(raw, siteLockLimit)
	if len(s.modules) == 0 && raw <= siteLockLimit {
		return
	}
	v.Trim = &stationTrim{
		Panels: s.modules, RawRange: raw, Limit: siteLockLimit,
		Velocity:  withRig(s.velocity, v.factor("missileSpeedPct")),
		Duration:  stacking(s.duration, 1),
		Expansion: withRig(s.expansion, v.factor("blastSpeedPct")),
		Cloud:     stacking(s.cloud, -1),
	}
}

// Preserve an exact wound fraction when repeatedly isolating and restoring
// a plate. Rebase on the next hit or repair. The two boundaries matter for
// the reinforcement state machine, even when one point remains.
type armorDatum struct {
	Loss  int `json:"loss"`
	Scale int `json:"scale"`
}

func (a armorDatum) at(scale int) int {
	if a.Scale <= 0 || a.Loss <= 0 || scale <= 0 {
		return 0
	}
	if a.Loss >= a.Scale {
		return scale
	}
	return min(scale-1, max(1, int(math.Round(float64(a.Loss)*float64(scale)/float64(a.Scale)))))
}
func (x *stead) refitArmor(prior int) {
	n := x.hullLayers()[1]
	if prior == n || x.Wounds[1] == 0 {
		return
	}
	if x.ArmorDatum == (armorDatum{}) {
		x.ArmorDatum = armorDatum{Loss: x.Wounds[1], Scale: prior}
	}
	x.Wounds[1] = x.ArmorDatum.at(n)
	if n == x.ArmorDatum.Scale {
		x.ArmorDatum = armorDatum{}
	}
}

// Revision 3 assigned 15% to a grade II CPU card and 5% to a grade I.
// An old over-budget rack may keep running down to its exact previous
// usage. Spent margin is never reusable after a refit or fuel cutoff.
func (x *stead) reconcileTrim() {
	if x.CarriedCPU > 0 {
		u, _ := x.calculate()
		x.CarriedCPU = u.Carry
	}
	if x.ArmorDatum != (armorDatum{}) && x.ArmorDatum.at(x.hullLayers()[1]) != x.Wounds[1] {
		x.ArmorDatum = armorDatum{}
	}
}
func (x *stead) validTrim(edition int) bool {
	if edition < 4 {
		if x.CarriedCPU != 0 || x.ArmorDatum != (armorDatum{}) {
			return false
		}
		_, why := x.calculateAt(edition)
		return why == ""
	}
	u, why := x.calculate()
	if why != "" || u.Carry != x.CarriedCPU {
		return false
	}
	if a := x.ArmorDatum; a != (armorDatum{}) {
		base := x.model().n("armor")
		if !x.fixed() || a.Scale < base || a.Scale > base*3 || a.Loss <= 0 || a.Loss > a.Scale || a.at(x.hullLayers()[1]) != x.Wounds[1] {
			return false
		}
	}
	return true
}

// Only stable fit parameters belong to a signed quote. The capacitor's
// instantaneous charge and wall clock keep advancing during the dialog.
type stationCheck struct {
	stationOutput
	Fire wallSpec `json:"fire"`
}
type stationOutput struct {
	CPU    int     `json:"cpu"`
	Cap    int     `json:"cap"`
	Carry  int     `json:"carry,omitempty"`
	MW     int     `json:"mw"`
	Grid   int     `json:"grid"`
	Armor  int     `json:"armor"`
	Charge int     `json:"charge"`
	Refill int     `json:"refillMS"`
	Peak   float64 `json:"peak"`
}
type fitChange struct {
	Before stationCheck `json:"before"`
	After  stationCheck `json:"after"`
}

func (x *stead) checkTrim(p *pilot, now int64, u facilityLoad) stationCheck {
	cap, period := x.stationCurve()
	r := stationCheck{stationOutput: stationOutput{CPU: u.CPU, Cap: u.Cap, Carry: u.Carry, MW: u.Power, Grid: u.Grid, Armor: x.hullLayers()[1], Charge: cap, Refill: period}, Fire: x.wallParameters(p, now)}
	if period > 0 {
		r.Peak = 2500 * float64(cap) / float64(period)
	}
	return r
}
