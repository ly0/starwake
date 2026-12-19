package sim

// Static readout for the owner's fitting panel. Only the fitted hull's
// online, loaded launchers and turrets contribute. No target data, deck
// contacts or reload orders go into a potential-output comparison.
type batteryPlan struct {
	Hull     int           `json:"hull"`
	Capacity int           `json:"capacity"`
	Recharge int           `json:"recharge"`
	Banks    []batteryBank `json:"banks,omitempty"`
}
type batteryBank struct {
	Slot   int     `json:"slot"`
	Unit   int     `json:"unit"`
	Charge int     `json:"charge"`
	Steps  int     `json:"steps"`
	Draw   int     `json:"draw"`
	Reach  float64 `json:"reach"`
	Volley float64 `json:"volley"`
}

func (p *pilot) fittedBatteries() *batteryPlan {
	if !p.systemEquipped() || p.cell(0) <= 0 || p.cell(1) <= 0 {
		return nil
	}
	b := &batteryPlan{Hull: p.Active, Capacity: p.cell(0), Recharge: p.cell(1)}
	for i, ammo := range p.Magazines[p.Active] {
		if ammo.Units <= 0 {
			continue
		}
		a := p.systemAt(i)
		q := product(ammo.ID)
		if !chargeMatches(a, q) || p.unmet(a.Need) != "" || p.unmet(q.Need) != "" {
			continue
		}
		g := p.heavyProfile(a, q, 0)
		b.Banks = append(b.Banks, batteryBank{Slot: i, Unit: a.ID, Charge: q.ID, Steps: g.Steps, Draw: g.Draw, Reach: g.Reach, Volley: g.total()})
	}
	return b
}
