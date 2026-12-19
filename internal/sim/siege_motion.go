package sim

// The controller sees the effective displacement and the number of future
// motion steps already paid for. At the start of a tick we decrement Left
// before flying. Another cycle is possible, but it can fail (fuel, damage,
// cancelled repeat). Forecast one committed cycle and refresh on renewal.
type ballastReading struct {
	ID      int     `json:"id"`
	Mass    int     `json:"mass"`
	Inertia float64 `json:"inertia"`
	Ticks   int     `json:"ticks"`
}

func (p *pilot) ballast(d handling) ballastReading {
	if p.systems != nil {
		for i := range p.systems.slots {
			r := &p.systems.slots[i]
			if r.Left <= 0 || r.Cold {
				continue
			}
			// Siege, triage and industrial cores are mutually exclusive on
			// these hulls. Other movement locks do not change displacement.
			if scale := product(r.ID).factor("siegeMassMultiplier"); scale > 1 {
				return ballastReading{ID: r.ID, Mass: adjusted(d.Mass, scale), Inertia: d.Inertia, Ticks: r.Left - 1}
			}
		}
	}
	return ballastReading{}
}

func (p *pilot) flightHandling() handling {
	d := p.unanchoredHandling()
	if b := p.ballast(d); b.Mass > 0 {
		// The drives are offline. Keep a nonzero envelope limit so that
		// zero thrust decays incoming velocity instead of erasing it.
		d.Mass, d.HotMass = b.Mass, b.Mass
	}
	return d
}
