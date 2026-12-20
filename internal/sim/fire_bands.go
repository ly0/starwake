package sim

import (
	"encoding/json"
	"math/bits"
)

// Range bands are an on-demand, private instrument, never a target
// designation. The viewer supplies no equipment, ammunition or distances.
// All distances here are metres. A zero cutoff means that the boundary is
// probabilistic, not that the weapon has unlimited useful range.
type fireBand struct {
	Name       string           `json:"name"`
	Kind       string           `json:"kind"`
	Slot       int              `json:"slot"`
	Unit       int              `json:"unit"`
	Optimal    float64          `json:"optimal"`
	Falloff    float64          `json:"falloff,omitempty"`
	Limit      float64          `json:"limit,omitempty"`
	Center     bool             `json:"center,omitempty"`
	Group      int              `json:"group,omitempty"`
	Primary    bool             `json:"primary,omitempty"`
	Load       string           `json:"load,omitempty"`
	Charge     int              `json:"charge,omitempty"`
	Empty      bool             `json:"empty,omitempty"`
	Reload     bool             `json:"reload,omitempty"`
	Invalid    bool             `json:"invalid,omitempty"`
	Offline    bool             `json:"offline,omitempty"`
	Scale      *float64         `json:"scale,omitempty"`
	Shot       *batteryEstimate `json:"shot,omitempty"`
	Area       int              `json:"area,omitempty"`
	Cycle      int              `json:"cycle,omitempty"` // ticks per volley
	Cost       int              `json:"cost,omitempty"`  // GJ for the entire group
	Cell       int              `json:"cell,omitempty"`  // capital system bank in GJ
	Magazine   int              `json:"magazine,omitempty"`
	Units      int              `json:"units,omitempty"`
	Wear       int              `json:"wear,omitempty"`
	ReloadTime int              `json:"reloadTime,omitempty"`
}

type fireBands struct {
	Type     string     `json:"type"`
	Pilot    string     `json:"pilot"`
	System   int        `json:"system"`
	Orbit    int        `json:"orbit"`
	Hull     int        `json:"hull"`
	Revision int64      `json:"revision"`
	Serial   int64      `json:"serial"`
	Frame    uint64     `json:"frame"`
	Sensor   float64    `json:"sensor"`
	Mine     float64    `json:"mine"`
	Target   string     `json:"target,omitempty"`
	Gap      float64    `json:"gap,omitempty"`
	Locked   bool       `json:"locked,omitempty"`
	Immune   bool       `json:"immune,omitempty"`
	Risk     string     `json:"risk,omitempty"`
	Bands    []fireBand `json:"bands,omitempty"`
}

func (z *sector) readBands(p *pilot, c Command) []byte {
	if c.Origin != p.sector+1 || c.Item != z.info.Orbit || c.Value != p.Active ||
		c.RunID < 1 || c.RunID > 1<<52 || p.Docked || p.crossing() || p.Action == "slip" {
		return nil
	}
	d := fireBands{Type: "fireBands", Pilot: p.ID, System: p.sector, Orbit: z.info.Orbit,
		Hull: p.Active, Revision: p.Equipment.Order, Serial: c.RunID, Frame: z.world.frame}
	if !p.inCapsule() {
		if p.channelLimit() > 0 {
			d.Sensor = 1000 * p.radioReach()
		}
		d.Mine = 1000 * p.miningRange()
		e := z.objects[c.Target]
		if e != nil && z.scannable(p, e) && p.canSense(c.Target) {
			d.Target = e.ID
			d.Gap = 1000 * distance(&p.ship, e)
			d.Locked = z.hasFix(p, e)
			now := z.world.now()
			_, d.Immune = z.disposition(e, now)
			d.Risk = z.liability(p, e, now)
		} else {
			e = nil
		}
		d.Bands = z.installedBands(p, e)
	}
	out, _ := json.Marshal(d)
	return out
}

// Numeric slots address the actual drawing (0..27). Negative slots
// identify the old starter controls, which do not have a drawing.
const (
	shieldLinkKM = 16.0
	startGun     = -1
	startMiner   = -2
	startLink    = -3
)

func boundedBand(slot, unit int, name, kind string, km float64) fireBand {
	return fireBand{Name: name, Kind: kind, Unit: unit, Slot: slot, Optimal: 1000 * km, Limit: 1000 * km}
}

func (z *sector) installedBands(p *pilot, e *Entity) []fireBand {
	if p.inCapsule() {
		return nil
	}
	out := make([]fireBand, 0, 8)
	addEmitter := func(slot, phase, mask, units, wait int, primary bool) {
		r := codex.Emitters[phase]
		b := boundedBand(slot, firstHead+phase, r.Name, "emitter", p.slotReach(phase))
		if slot < 0 {
			b.Limit = p.AttackRange * 1000
			b.Optimal = b.Limit
		} else {
			effective, cost := p.volleyCost(phase, bits.OnesCount(uint(mask)))
			b.Cycle, b.Cost = effective.Cycle, cost
		}
		b.Primary = primary
		if bits.OnesCount(uint(mask)) > 1 {
			b.Group = mask
		}
		b.Load = p.lens().Name
		b.Empty = r.Magazine > 0 && units < 1
		b.Reload = wait > 0
		if e != nil && !b.Empty && !b.Reload && distance(&p.ship, e)*1000 <= b.Limit+.001 {
			scale := z.coupling(p, e, phase)
			b.Scale = &scale
		}
		out = append(out, b)
	}
	if a := p.stats.Equipment; a == nil {
		if p.AttackRange > 0 {
			addEmitter(startGun, p.head(), 0, p.Rack.Loaded[p.Active], p.Rack.Loading[p.Active], true)
		}
		out = append(out, boundedBand(startMiner, 0, "采矿器", "mine", p.miningRange()))
		if p.stats.Abilities&(1<<3) != 0 {
			out = append(out, boundedBand(startLink, 0, "护盾投送", "link", shieldLinkKM))
		}
		return out
	}
	v := p.stats.Equipment.plan
	for slot, raw := range v.Slots {
		if raw == 0 {
			continue
		}
		id := int(raw & 127)
		part := codex.Hardware[id]
		if raw >= offline {
			if part.Active == "emitter" || part.Active == "link" || part.Active == "mine" {
				out = append(out, fireBand{Name: part.Name, Kind: part.Active, Slot: slot, Unit: id, Offline: true})
			}
			continue
		}
		switch part.Active {
		case "emitter":
			j := channel(slot)
			if j < 0 || j >= channelCount {
				continue
			}
			mask := p.Rack.Groups[p.Active].mask(j)
			if bits.TrailingZeros(uint(mask)) != j {
				continue
			}
			count, wait := p.Rack.feed(v, j)
			for n := j + 1; n < channelCount; n++ {
				if mask&(1<<n) != 0 {
					k, t := p.Rack.feed(v, n)
					count = min(count, k)
					wait = max(wait, t)
				}
			}
			if phase := v.kindAt(j); phase >= 0 {
				addEmitter(slot, phase, mask, count, wait, v.main() >= 0 && mask&(1<<v.main()) != 0)
			}
		case "mine":
			out = append(out, boundedBand(slot, id, part.Name, "mine", p.miningRange()))
		case "link":
			out = append(out, boundedBand(slot, id, part.Name, "link", shieldLinkKM))
		}
	}
	for slot, id := range p.Equipment.Instruments[p.Active] {
		if id == 0 {
			continue
		}
		if b, ok := z.instrumentBand(p, e, slot, id); ok {
			out = append(out, b)
		}
	}
	return out
}

func (z *sector) instrumentBand(p *pilot, e *Entity, slot, id int) (fireBand, bool) {
	a := mounted(id)
	if a == nil {
		return fireBand{}, false
	}
	b := fireBand{Name: a.Name, Slot: slot, Unit: a.ID, Offline: id < 0}
	switch {
	case a.Group == "electronic" && !onBoard(a) && a.Stats["reach"] > 0:
		b.Kind = "wave"
		b.Cycle, b.Cost = waveSpan(a), p.moduleCost(a.n("draw"))
		sc := p.waveRangeScale(a)
		b.Optimal = a.Stats["reach"] * sc
		b.Falloff = a.Stats["falloff"] * sc
		b.Limit = b.Optimal + 2*b.Falloff
		b.Invalid = e != nil && !waveTarget(e, a)
		if e != nil && !b.Invalid {
			scale := waveFalloff(a, distance(&p.ship, e)/sc)
			b.Scale = &scale
		}
	case a.Branch == "kit" && a.Stats["reach"] > 0:
		b.Kind = a.Role
		b.Optimal = a.Stats["reach"]
		switch a.Role {
		case "gas":
			b.Center = true
			b.Optimal = 1000 * intakeRangeKM
			b.Invalid = e != nil && (e != z.riftBeacon && e != z.secondaryCloud || e.Kind != "cloud")
		case "reclaimer":
			b.Invalid = e != nil && (e.Kind != "wreck" || z.find(e.ID) == nil)
		case "data", "relic", "hybrid":
			b.Invalid = e != nil && (e.Kind != "archive" || (surveySite{Way: z.info.Orbit}).readerModule(p) != a)
		}
	case a.Flight == nil:
		return b, false
	case heavyBattery(a):
		b.Kind = "turret"
		if a.Branch == "xlRack" {
			b.Kind = "missile"
		}
		g := z.mountedSolution(p, e, slot, a)
		if p.systems != nil {
			b.Reload = p.systems.slots[slot].Reloading
		}
		if g.Units == 0 || !chargeMatches(a, product(g.ID)) {
			b.Empty = true
			break
		}
		b.Charge = g.ID
		b.Load = product(g.ID).Name
		b.Cycle, b.Cost, b.Cell = g.Steps, g.Draw, p.cell(0)
		b.Magazine, b.Units, b.Wear, b.ReloadTime = g.Capacity, g.Units, g.Wear, g.Reload
		b.Optimal = g.Reach
		b.Falloff = g.Falloff
		if g.Velocity > 0 || g.Falloff <= 0 || a.Role == "tideGun" {
			b.Limit = g.Reach
		}
		b.Shot = g.Target
	case a.Role == "armorRelay" || a.Role == "shieldRelay" || a.Role == "powerRelay" || a.Role == "hullRelay":
		b.Kind = "relay"
		_, _, b.Cost = p.systemBill(a, 0)
		b.Cycle, b.Cell = p.systemLength(a), p.cell(0)
		b.Optimal, b.Falloff = p.relayBands(a)
		b.Limit = b.Optimal + 3*b.Falloff
		isEscort := e != nil && z.battle != nil && e == z.battle.ally
		b.Invalid = e != nil && (isEscort && a.Role == "powerRelay" && z.battle.record.plan().Rule != "charge" || !isEscort && (z.players[e.ID] == nil || z.players[e.ID].noRemote()))
		if e != nil && !b.Invalid {
			scale := p.relayScale(e, a)
			b.Scale = &scale
		}
	case a.Branch == "commandHead" || a.Role == "shelter" || a.Role == "weather":
		b.Kind = "command"
		if a.Branch != "commandHead" {
			b.Kind = a.Role
		}
		_, km, _, _ := p.broadcastStats(a, &systemRun{})
		b.Optimal = km * 1000
		b.Center = true
	case a.Role == "leapDrive" || a.Role == "leapField":
		b.Kind = "leap"
		b.Optimal = a.factor("mjdJumpRange")
		b.Center = true
	case a.Role == "daystar":
		b.Kind = "direct"
		b.Optimal = 1000 * p.radioReach()
	case a.Role == "towLine":
		b.Kind = "tow"
		b.Invalid = e != nil && (e.Kind != "wreck" && e.Kind != "flotsam" || z.find(e.ID) == nil)
		b.Optimal = a.Stats["reachM"]
	case a.Branch == "remotePulse" || a.Role == "pike" || a.Role == "sweep" || a.Role == "sunbeam" || a.Role == "cone":
		b.Kind = "axis"
		if a.Branch == "remotePulse" {
			b.Kind = "cast"
		}
		b.Optimal = a.Stats["reachM"]
		b.Area = a.radiusM()
		b.Center = true
	case a.Role == "bridge" || a.Role == "industryBridge":
		b.Kind = "bridge"
		b.Optimal = 1000 * bridgeKM
	case a.Branch == "millHead" && p.millReach(a) > 0:
		b.Kind = "compress"
		b.Optimal = float64(p.millReach(a))
	default:
		return b, false
	}
	if b.Offline {
		b.Cycle, b.Cost, b.Cell = 0, 0, 0
		b.Magazine, b.Units, b.Wear, b.ReloadTime = 0, 0, 0, 0
		b.Optimal = 0
		b.Falloff = 0
		b.Limit = 0
		b.Scale = nil
		b.Shot = nil
	}
	if b.Limit == 0 && b.Falloff == 0 {
		b.Limit = b.Optimal
	}
	return b, b.Optimal > 0 || b.Empty || b.Offline
}

// Information shown on the tactical instrument and on the magazine
// page must come from exactly the same round and running effect stack.
func (z *sector) mountedSolution(p *pilot, e *Entity, slot int, a *article) gunSolution {
	load := p.magazine(slot)
	ramp := 0
	if p.systems != nil {
		run := p.systems.slots[slot]
		if !run.Cold && run.ID == a.ID && !run.Reloading {
			ramp = run.Ramp
		}
	}
	shot := p.heavyProfile(a, product(load.ID), ramp)
	shot.chamberLoad = load
	if e != nil && load.ID != 0 {
		shot.Target = z.predictHeavy(p, e, shot)
	}
	return shot
}
