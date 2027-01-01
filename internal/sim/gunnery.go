package sim

import (
	"encoding/json"
	"math"
)

// Only the firer receives the firing group, lenses and launch data. Copy
// these by value with delayed ordnance so an intervening order to another
// slot or a change of target cannot relabel a projectile in flight.
type fireSolution struct {
	siege        *siegeLock
	unit, charge int
	pilot        string
	to           string
	phase        int
	mask         int
	hot          int
	frame        uint64
	base         int
	efficiency   int
	lens         int
}

func (z *sector) chamber(p *pilot, e *Entity, k, mask, hot int) fireSolution {
	return fireSolution{pilot: p.ID, to: e.ID, phase: k, mask: mask, hot: hot, frame: z.world.frame, lens: p.Rack.Lens[p.Active]}
}
func (z *sector) deliver(solution fireSolution, p *pilot, source, e *Entity, phase, base int) {
	old := z.salvo
	z.salvo = solution
	z.applyResonance(p, source, e, phase, base)
	z.salvo = old
}

const maxBattleEvents = 64

type fireStamp struct {
	Unit       int `json:"unit,omitempty"`
	Charge     int `json:"charge,omitempty"`
	Group      int `json:"group,omitempty"`
	Lens       int `json:"lens,omitempty"`
	Emitter    int `json:"emitter"`
	Hot        int `json:"hot,omitempty"`
	Delay      int `json:"delay,omitempty"`
	Base       int `json:"base,omitempty"`
	Efficiency int `json:"efficiency,omitempty"`
}
type battleEvent struct {
	Number    uint64      `json:"n"`
	Frame     uint64      `json:"frame"`
	At        int64       `json:"at"`
	System    int         `json:"system"`
	Orbit     int         `json:"orbit"`
	Peer      string      `json:"peer"`
	Name      string      `json:"name"`
	Kind      string      `json:"kind"`
	Device    string      `json:"device,omitempty"`
	Range     int         `json:"meters"`
	Direction int         `json:"way"` // incoming -1, own 0, outgoing +1
	Effect    string      `json:"effect"`
	Applied   healthBands `json:"hp"`
	Fire      *fireStamp  `json:"fire,omitempty"`
}
type battleBatch struct {
	Type    string        `json:"type"`
	Rows    []battleEvent `json:"rows"`
	Skipped int           `json:"skipped,omitempty"`
}

func (p *pilot) fileBattle(row battleEvent) {
	// The queue lives only until this pilot's next flush. It follows the
	// pilot across a rescue or gate transfer and is never part of a save.
	if p.battle == nil {
		p.battle = &battleBatch{Type: "battle"}
	}
	if len(p.battle.Rows) == maxBattleEvents {
		p.battle.Skipped++
		return
	}
	p.battle.Rows = append(p.battle.Rows, row)
	p.fresh = true
}
func (p *pilot) dispatchBattle(send func(string, []byte)) {
	if p.battle == nil {
		return
	}
	b, _ := json.Marshal(p.battle)
	send(p.ID, b)
	p.battle = nil
}

func (z *sector) battlePilot(e *Entity) *pilot {
	if (e.Kind == "habitat" || z.stationWing(e) != nil) && z.salvo.fromBattery() && e.ID != z.salvo.to {
		return z.players[z.salvo.pilot]
	}
	if e.Kind == bombKind && e.ID != "" && z.salvo.charge == e.Variant {
		return z.players[z.salvo.pilot]
	}
	if p := z.principal(e); p != nil && (e == &p.ship || e.Kind == "drone") {
		return p
	}
	if e.Kind == "habitat" || e.Kind == "depot" {
		if x := z.postFor(e.ID); x != nil && x.id == z.commandPost {
			return z.players[z.operator]
		}
	}
	return nil
}
func (z *sector) report(a, b *Entity, label string, applied healthBands) {
	if applied.sum() <= 0 && label != "immune" && label != "limit" && label != "miss" {
		return
	}
	from, to := z.battlePilot(a), z.battlePilot(b)
	if from == nil && to == nil {
		return
	}
	m := battleEvent{Number: z.sequence, Frame: z.world.frame, At: z.world.millis(), System: z.info.ID, Orbit: z.info.Orbit,
		Range: int(math.Round(distance(a, b) * 1000)), Effect: label, Applied: applied}
	if from != nil && !(to != nil && b.Kind == "player" && to.masked() && (label == "pulse" && ringDevice(product(z.salvo.unit)) || label == "nova" && (dropBay(product(z.salvo.unit)) || flakGun(product(z.salvo.unit))))) {
		row := m
		row.Peer, row.Name, row.Kind = b.ID, b.Name, b.Kind
		if from != to {
			row.Direction = 1
		}
		if a.Kind == "drone" || a.Kind == "habitat" || a.Kind == "depot" {
			row.Device = a.Name
		}
		if s := z.salvo; s.pilot == from.ID && s.to == b.ID && label != "link" {
			row.Fire = &fireStamp{Unit: s.unit, Charge: s.charge, Group: s.mask, Hot: s.hot, Emitter: s.phase, Lens: s.lens, Delay: int(z.world.frame-s.frame) * TickMS, Base: s.base, Efficiency: s.efficiency}
			from.Combat.Last = applied.sum()
		}
		from.fileBattle(row)
	}
	if to != nil && from != to {
		row := m
		row.Direction = -1
		row.Peer, row.Name, row.Kind = a.ID, a.Name, a.Kind
		if b.Kind == "drone" || b.Kind == "habitat" || b.Kind == "depot" {
			row.Device = b.Name
		}
		to.fileBattle(row)
	}
}
func (z *sector) repairEffect(a, b *Entity, i, n int) {
	if n <= 0 {
		return
	}
	var paid healthBands
	paid[i] = n
	z.layerImpact(a, b, "link", n, paid)
}

// Passive recovery is not an activation. Only executed repairs and combat
// can create journal entries. Visual-only effects (loot, echoes, the origin
// of an area wave, the separate explosion) never contribute to totals.
func (z *sector) impact(a, b *Entity, label string, n int) {
	switch label {
	case "link":
		z.repairEffect(a, b, shieldBand, n)
	case "pulse", "prism", "tide", "shard", "kite", "null", "nova":
		if n > 0 {
			if b.Kind != "player" {
				b.peakShield = max(b.peakShield, b.Shield)
			}
			paid := z.targetBands(b).Left.take(n)
			// Other damageable objects such as destructible cargo lack ship layers.
			if paid.sum() != n {
				paid = healthBands{min(b.Shield, n), 0, max(0, n-b.Shield)}
			}
			if b.Kind != "player" {
				b.framesLost += paid[frameBand]
			}
			z.layerImpact(a, b, label, n, paid)
			return
		}
		z.layerImpact(a, b, label, n, healthBands{})
	default:
		z.layerImpact(a, b, label, n, healthBands{})
	}
}

func (z *sector) mendVessel(source, unit *Entity, n int) {
	c := z.targetBands(unit)
	gain := min(c.missing(armorBand), n)
	if gain <= 0 {
		return
	}
	unit.framesLost = c.missing(frameBand)
	unit.HP += gain
	z.repairEffect(source, unit, armorBand, gain)
}
