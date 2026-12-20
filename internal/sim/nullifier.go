package sim

import (
	"math"
)

const nullifierRole = "nullifier"

// The family is installed on real high sockets. Offline units retain
// their socket and one-per-hull limit, but have no online penalties.
func (k meterRack) nullifier() *article {
	for _, id := range k[:8] {
		if id > 0 {
			if a := product(id); a != nil && a.Role == nullifierRole {
				return a
			}
		}
	}
	return nil
}

// The original eight starter designs have local legacy fittings. Their
// instrument bus uses the published profile of the corresponding
// Starwake hull line when rack power is available.
func starterCell(i int) int {
	switch i {
	case 0:
		return 8
	case 2:
		return 144
	case 4:
		return 40
	case 6:
		return 56
	case 7:
		return 100
	case 1:
		return 23
	case 3:
		return 32
	case 5:
		return 128
	}
	return 0
}

type screenUnit struct {
	Slot       int     `json:"slot"`
	Device     int     `json:"device"`
	Steps      int     `json:"steps"`
	Cool       int     `json:"cool"`
	Draw       int     `json:"draw"`
	Range      int     `json:"range"`
	Resolution int     `json:"resolution"`
	Band       float64 `json:"band"`
	Advance    bool    `json:"advance,omitempty"`
}

func enhancedScreen(hull int, a *article) bool {
	return a != nil && a.Role == nullifierRole && hull == int(a.factor("fleetFrame"))
}
func screenMultiplier(hull int, a *article) float64 {
	if enhancedScreen(hull, a) {
		return 1 - a.factor("fleetRelief")*.01
	}
	return 1.
}
func (p *pilot) systemCooldown(a *article) int {
	if dropBay(a) {
		return p.launchCooldown(a)
	}
	return systemSteps(int(math.Round(float64(a.n("recastMS")) * screenMultiplier(p.Active, a))))
}
func screenStat(hull int, a *article, key string) float64 {
	n := a.Stats[key]
	if key != "dronePenalty" {
		n *= screenMultiplier(hull, a)
	}
	return 1 + n*.01
}
func (p *pilot) screenPrice(a *article, slot int) *screenUnit {
	b := p.hangarLimits()
	return &screenUnit{slot, a.ID, p.systemLength(a), p.systemCooldown(a), a.n("drawGJ"),
		p.stats.Receiver.Range, p.stats.Receiver.Resolution, b.Band, enhancedScreen(p.Active, a)}
}

// Only this exact activation may draw power under gate protection or
// optical concealment. Normal revision, slot and price checks still run.
func (p *pilot) screenOrder(c Command) bool {
	if c.Op != "systemCycle" || c.Pulse != 1 || c.RunID != 0 {
		return false
	}
	a := p.systemAt(c.Slot)
	return a != nil && a.ID == c.Value && counterRole(a.Role)
}

func (p *pilot) interruptsCloak() bool {
	if p.systems != nil {
		for i := range p.systems.slots {
			r := &p.systems.slots[i]
			if r.Left > 0 && !r.Cold && !counterRole(product(r.ID).Role) {
				return true
			}
		}
	}
	return false
}
