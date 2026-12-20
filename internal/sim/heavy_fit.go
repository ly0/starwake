package sim

// Static readout for the owner's fitting panel. Only the fitted hull's
// online, loaded launchers and turrets contribute. No target data, deck
// contacts or reload orders go into a potential-output comparison.
type fittingLoad struct {
	Slot  int `json:"slot"`
	Unit  int `json:"unit"`
	Steps int `json:"steps"`
	Draw  int `json:"draw"`
}

type batteryPlan struct {
	Search     int           `json:"search,omitempty"`
	Screen     *screenUnit   `json:"screen,omitempty"`
	Stabilizer *screenUnit   `json:"stabilizer,omitempty"`
	Stability  int           `json:"stability,omitempty"`
	Link       *fittingLoad  `json:"link,omitempty"`
	Hull       int           `json:"hull"`
	Capacity   int           `json:"capacity"`
	Recharge   int           `json:"recharge"`
	Banks      []batteryBank `json:"banks,omitempty"`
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
	b := &batteryPlan{Stability: p.naturalCore(), Hull: p.Active, Capacity: p.cell(0), Recharge: p.cell(1)}
	for i, k := range p.Equipment.Instruments[p.Active] {
		if k > 0 {
			if k == defenseTube && p.systemAt(i) != nil {
				b.Search = p.roundSpeed(product(catcher)) * product(catcher).n("durationMS") / 1000
				continue
			}
			if a := p.systemAt(i); a != nil && a.Role == stabilizerRole {
				b.Stabilizer = p.screenPrice(a, i)
				continue
			}
			if a := p.systemAt(i); a != nil && a.Role == nullifierRole {
				b.Screen = p.screenPrice(a, i)
				continue
			}
		}
		if k < 8111 || k > 8116 {
			continue
		}
		if a := p.systemAt(i); a != nil && a.Role == linkRole && p.unmet(a.Need) == "" && !linkBarredHull(p.Active) {
			_, _, draw := p.systemBill(a, 0)
			b.Link = &fittingLoad{Slot: i, Unit: a.ID, Steps: p.systemLength(a), Draw: draw}
		}
	}
	for i, ammo := range p.Magazines[p.Active] {
		if ammo.Units <= 0 {
			continue
		}
		a := p.systemAt(i)
		q := product(ammo.ID)
		if !heavyBattery(a) || !chargeMatches(a, q) || p.unmet(a.Need) != "" || p.unmet(q.Need) != "" {
			continue
		}
		g := p.heavyProfile(a, q, 0)
		b.Banks = append(b.Banks, batteryBank{Slot: i, Unit: a.ID, Charge: q.ID, Steps: g.Steps, Draw: g.Draw, Reach: g.Reach, Volley: g.total()})
	}
	return b
}
