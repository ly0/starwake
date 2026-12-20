package sim

// Channels always run EM, thermal, kinetic, explosive. Incoming is a
// distribution of raw power. Resistance is a percent, not a multiplier.
// NPC doctrines are local balance data. Player hull response is compiled
// separately from the numerical references in the shipyard.
type operationSpectrum [4]float64
type operationResponse [3]operationSpectrum
type enemyDoctrine struct {
	Name       string            `json:"name"`
	Incoming   operationSpectrum `json:"incoming"`
	Resistance operationSpectrum `json:"resistance"`
	Effect     string            `json:"effect,omitempty"`
}

var enemyDoctrines = [...]enemyDoctrine{
	{"灰烬", operationSpectrum{15, 65, 20, 0}, operationSpectrum{36, 18, 7, 31}, opDisrupt},
	{"旧港", operationSpectrum{0, 5, 60, 35}, operationSpectrum{15, 38, 26, 5}, opMark},
	{"空环", operationSpectrum{0, 35, 10, 55}, operationSpectrum{40, 6, 19, 24}, opDampen},
	{"流明", operationSpectrum{60, 40, 0, 0}, operationSpectrum{6, 32, 34, 17}, opLeech},
	{"无光", operationSpectrum{25, 25, 25, 25}, operationSpectrum{22, 22, 22, 22}, opVary},
	{"无主", operationSpectrum{35, 5, 35, 25}, operationSpectrum{4, 14, 42, 32}, opMark},
	{"铸潮", operationSpectrum{10, 60, 0, 30}, operationSpectrum{18, 41, 30, 6}, opDampen},
	{"走私团伙", operationSpectrum{}, operationSpectrum{8, 18, 29, 27}, ""},
}

func (a *operationPlan) doctrine(star int) *enemyDoctrine {
	switch {
	case a.siege():
		return &enemyDoctrines[4]
	case a.Rule == "swarm" || a.combatLink():
		return &enemyDoctrines[5]
	case a.ID == opFoundry:
		return &enemyDoctrines[6]
	case a.ID == opDuel:
		return &enemyDoctrines[0]
	case a.ID == opCustoms:
		return &enemyDoctrines[7]
	}
	return &enemyDoctrines[(geo.Stars[star].Group+a.ID)%4]
}

const (
	opMark    = "目标标记"
	opDampen  = "感应抑阻"
	opDisrupt = "武器射程干扰"
	opLeech   = "电容中和"
	opVary    = "交替电子战"
)

func (s operationSpectrum) mean(response operationSpectrum, fallback float64) float64 {
	sum, n := 0., 0.
	for i, w := range s {
		if w > 0 {
			sum += w * response[i]
			n += w
		}
	}
	if n == 0 {
		return fallback
	}
	return sum / n
}

// The six local resonators have their own signatures. A gun or squadron
// that carries a measured load uses the actual load instead. A delayed
// rocket must use its stored firing solution even if the pilot has reloaded.
var operationEmitters = [driveCount]operationSpectrum{
	flowDrive:  {25, 25, 25, 25},
	prismDrive: {65, 35, 0, 0},
	tideDrive:  {0, 0, 25, 75},
	shardDrive: {0, 35, 65, 0},
	kiteDrive:  {0, 65, 35, 0},
	hushDrive:  {80, 0, 20, 0},
}

func wingSpectrum(wing *article) operationSpectrum {
	return operationSpectrum{wing.Stats["arc"], wing.Stats["heat"], wing.Stats["pulse"], wing.Stats["impact"]}
}

func (g *operationGrid) applyResistance(e *Entity, mix operationSpectrum, raw int) int {
	if raw < 1 || e.Kind != "raider" && e.Kind != "warden" {
		return raw
	}
	if _, ok := g.meta[e]; !ok {
		return raw
	}
	f := g.record.plan().doctrine(g.record.Star)
	return adjusted(raw, 1-.01*mix.mean(f.Resistance, 0))
}

func (p *pilot) operationProtection() operationResponse {
	out := operationResponses[p.Active]
	scale := p.layerResponse()
	for j := range out {
		for i := range out[j] {
			out[j][i] *= scale[j]
		}
	}
	return out
}
func (g *operationGrid) incoming(p *pilot, attacker *Entity, in int) int {
	if _, ok := g.meta[attacker]; !ok || p.inCapsule() {
		return p.reducedHit(in)
	}
	return p.spectrumHit(g.record.plan().doctrine(g.record.Star).Incoming, in)
}
func (p *pilot) spectrumHit(mix operationSpectrum, in int) int {
	response := p.operationProtection()
	var scale [3]float64
	for i, r := range response {
		scale[i] = mix.mean(r, 1)
	}
	// Account for the raw energy spent on one layer before taking the
	// remainder to the next layer. Do not apply fitting bonuses twice.
	return absorbBands(p.condition().Left, p.guardDamage(in), scale).sum()
}

// The disruption is a short, targeted burst. Caller already checked lock,
// range, cadence and targetability. It stops being renewed after a retreat,
// ECM break, or loss of the attacker.
func (g *operationGrid) disrupt(z *sector, u *npc, p *pilot, m operationUnit) {
	a := g.record.plan()
	if a.Grade < 2 || m.Role != "heavy" && m.Role != "captain" {
		return
	}
	effect := a.doctrine(g.record.Star).Effect
	if effect == opVary {
		effect = [...]string{opMark, opDampen, opDisrupt, opLeech}[(m.Slot+g.record.Elapsed/55)%4]
	}
	kind := -1
	switch effect {
	case opMark:
		kind = 2
	case opDisrupt:
		kind = 3
	case opDampen:
		kind = 1
	case opLeech:
		p.drainSystem(2)
		z.impact(&u.Entity, &p.ship, "null", 0)
		return
	default:
		return
	}
	if p.haze.left[kind] == 0 {
		p.notice(u.Name + " · " + effect)
	}
	p.haze.apply(kind, 7+2*a.Grade, 15)
	p.fresh = true
	z.impact(&u.Entity, &p.ship, "echo", 0)
}
