package sim

import "fmt"

const (
	miningPeriod     = 5 // simulation steps
	miningNormalCost = 3
	miningHighCost   = 12
)

// Only the pilot sees the order, actual last cut and remaining demand.
// This is a live instrument. Only cargo and earned progress are durable.
// Keep it comparable, as the owner packet cache compares Self by value.
type miningCycle struct {
	Dispersed    int    `json:"dispersed,omitempty"`
	CrystalCount int    `json:"crystals,omitempty"`
	Duration     int    `json:"duration,omitempty"`
	Lunar        int    `json:"lunar,omitempty"`
	Stone        bool   `json:"stone,omitempty"`
	Run          int64  `json:"run"`
	Target       string `json:"target"`
	Item         int    `json:"item"`
	Goal         int    `json:"goal,omitempty"` // desired usable onboard inventory, 0 = continuous
	High         bool   `json:"high,omitempty"`
	Base         int    `json:"base"`
	Peak         int    `json:"peak"`
	Recharge     int    `json:"recharge"`
	Miners       int    `json:"miners,omitempty"`
	Carry        int    `json:"carry,omitempty"`
	Held         int    `json:"held"`
	Taken        int    `json:"taken"`
	Rounds       int    `json:"rounds,omitempty"`
	Boosted      int    `json:"boosted,omitempty"`
	Last         int    `json:"last,omitempty"`
	Cost         int    `json:"cost,omitempty"`
	Wait         int    `json:"wait,omitempty"`
	Result       string `json:"result,omitempty"`
}

// Visual synchronization only. Neither a pilot's inventory, order size nor
// remaining energy leaves its private owner record. Expire each pulse at
// the next cycle, independently of the combat event buffer.
type orePulse struct {
	Ship string `json:"ship"`
	Rock string `json:"rock"`
	At   uint64 `json:"at"`
	High bool   `json:"high,omitempty"`
}

func (o orePulse) current(frame uint64) bool {
	return o.Ship != "" && frame >= o.At && frame-o.At < miningPeriod
}

// Estimate with the same integer rounding and order of bonuses as the
// actual cut. A group project or a claim can change between cycles.
func (z *sector) miningRate(p *pilot, e *Entity) int {
	n := p.stats.Mine
	if z.field != nil && (z.info.Orbit == 2 || e.Variant == z.field.primary) {
		n += max(1, n/2)
	}
	if badge := p.insignia.Load(); badge != nil {
		n += badge.Projects[0]
		h := &z.world.hub
		h.Lock()
		f := h.Network.Frontier[z.realm()]
		if f != nil && f.Owner == badge.ID {
			n += 3
		}
		h.Unlock()
	}
	if z.info.Security < .5 {
		n += 3
	}
	return n
}

func (z *sector) measureOre(p *pilot, e *Entity) {
	work := &p.Mining
	work.Held, _ = z.heldStock(p, e)
	f := p.cutFactors(e, z.crystal(e))
	work.CrystalCount = 0
	for _, a := range f.used {
		if a != nil {
			work.CrystalCount++
		}
	}
	work.Duration = adjusted(miningPeriod, p.pulseFactor(24)*f.interval)
	work.Base = z.miningRate(p, e)
	if work.CrystalCount > 0 {
		work.Base = adjusted(work.Base, f.gain)
	}
	work.Peak = work.Base + max(1, work.Base/2)
	work.Wait = p.cooldown
	work.Recharge, work.Carry = p.stats.Energy, p.energyCycle
	if a := p.stats.Equipment; a != nil {
		work.Miners = a.Miners
	}
}

func (z *sector) miningOrder(p *pilot, c Command) {
	// Ordinary F2 remains backwards compatible with existing clients.
	// A measured order, like a lock, belongs to a specific system and grid.
	if c.Op != "mine" && (c.Origin != p.sector+1 || c.Item != z.info.Orbit) {
		p.notice("航区已变化，请重新选定矿脉")
		return
	}
	e := z.objects[c.Target]
	if e == nil || e.Kind != "asteroid" || e.HP <= 0 {
		p.notice("请指定可采集的矿脉")
		return
	}
	running := p.Action == "mine" && p.Target == e.ID && p.Mining.Run != 0 && p.Mining.Result == ""
	if c.Op != "mine" && (c.Ref != 0 || c.Op == "miningPower") && (!running || c.Ref != p.Mining.Run) {
		p.notice("采集任务已变化，请重新核对")
		return
	}
	if c.Op == "miningPower" {
		if c.Value != 0 && c.Value != 1 {
			p.notice("采集功率设定无效")
			return
		}
		p.Mining.High = c.Value == 1
		return
	}
	have, space := z.heldStock(p, e)
	if space <= 0 {
		p.notice("货舱已满")
		return
	}
	goal := 0
	if c.Op == "mineTo" {
		// The preset is part of the initial order. Edits and retransmitted
		// start commands cannot silently turn high draw back on.
		if (c.Mode != "" && c.Mode != "normal" && c.Mode != "high") || (running && c.Ref == 0 && c.Value != p.Mining.Goal) {
			p.notice("采集计划已变化，请重新核对")
			return
		}
		goal = c.Value
		if c.Slot != e.Variant || goal < 0 || goal > have+space {
			p.notice("矿种或目标数量与可用舱容不符")
			return
		}
		if goal > 0 && goal <= have {
			p.notice("舰内已有足量" + e.Name)
			return
		}
	}
	if !z.acquire(p, e, true) {
		return
	}
	if p.stats.Equipment == nil {
		p.holdFire()
	}
	if running {
		// Amend in place. Repeated F2, quantity edits and power changes
		// must not replace the inertial approach, lock or shared timer.
		if c.Op == "mineTo" {
			p.Mining.Goal = goal
		}
		return
	}
	p.course("mine", e.ID)
	p.miningSerial++
	p.Mining = miningCycle{Lunar: moonLot(e), Stone: z.crystal(e), Run: p.miningSerial, Target: e.ID, Item: e.Variant, Goal: goal, High: c.Op == "mineTo" && c.Mode == "high"}
	z.measureOre(p, e)
}

func (p *pilot) finishMining(reason string) {
	work := p.Mining
	p.stop()
	work.Result = reason
	work.Wait = 0
	work.High = false
	p.Mining = work
	p.miningTTL = 25
	switch reason {
	case "quota":
		p.notice(fmt.Sprintf("%s已备齐 · 舰内可用 %d 份", work.title(), work.Held))
	case "full":
		p.notice("货舱已满，可返港出售")
	case "empty":
		if work.Lunar > 0 {
			p.notice("月岩已采尽，本批矿石不会再生")
		} else {
			p.notice("矿脉已枯竭，等待矿砂回流")
		}
	}
}

// Called after steering, under the grid lock. Charge only for a real
// extraction and never charge the high rate for a nominal-size tail.
func (z *sector) cutOre(p *pilot, e *Entity) {
	if !z.hasFix(p, e) || distance(&p.ship, e) > p.miningRange()+1e-8 {
		return
	}
	work := &p.Mining
	p.Sensors.Extracting = work.Rounds > 0 && p.cooldown > 0
	miners := 1
	if a := p.stats.Equipment; a != nil {
		miners = max(1, a.Miners)
	}
	if p.cooldown > 0 {
		return
	}
	f := p.cutFactors(e, work.Stone)
	normal := adjusted(p.miningDraw(miningNormalCost*miners), f.drain)
	high := adjusted(p.miningDraw(miningHighCost*miners), f.drain)
	if p.Energy < normal {
		return
	}

	_, free := z.heldStock(p, e)
	room := min(free, e.HP)
	if work.Goal > 0 {
		room = min(room, work.Goal-work.Held)
		if work.Held >= work.Goal {
			p.finishMining("quota")
			return
		}
	}
	if room <= 0 {
		if e.HP <= 0 {
			p.finishMining("empty")
		} else {
			p.finishMining("full")
		}
		return
	}
	yield, cost := work.Base, normal
	// room counts whole cargo units. Stone rates are cubic metres and
	// may settle zero units, so compare before rounding to whole parcels.
	activeDraw := room > work.Base
	if work.Lunar != 0 {
		activeDraw = room*product(work.Lunar).Volume > work.Base*1000
	}
	if work.Stone {
		rate := 10
		if z.lode.Stable > z.world.now() {
			rate = 1
		}
		activeDraw = room*product(rainbowStone).Volume*rate > work.Base*1000
	}
	if work.High && activeDraw {
		if p.Energy >= high {
			yield, cost = work.Peak, high
		} else {
			work.High = false
			p.notice("电容不足，采集器已切回常规功率")
		}
	}
	if hot := p.cycleHeat("mine", 0, false); hot > 0 {
		yield = adjusted(yield, 1+.01*float64(p.heatGain(15)*hot)/float64(miners))
		defer p.cycleHeat("mine", 0, true)
	}
	if p.systems != nil {
		// Critical extra yield is still bounded by real deposits and hold space.
		if roll := waveRoll(p.ID, e.ID, 0, z.world.frame); roll < .01*p.fleetValue(2516) {
			yield *= 2
		}
	}
	var n int
	if work.Lunar != 0 {
		n = z.mineMoon(p, e, yield, room, false)
		if n > 0 {
			if p.storeMined(work.Lunar, n) {
				z.systemActivity(0, work.Lunar, n)
			}
		}
	} else if work.Stone {
		n = z.prismCut(e, yield, room, false)
		if n > 0 {
			if p.storeMined(rainbowStone, n) {
				z.systemActivity(0, rainbowStone, n)
			}
		}
	} else {
		n = z.extract(e, min(yield, room))
		if n == 0 {
			return
		}
		if p.storeMined(e.Variant, n) {
			z.systemActivity(0, e.Variant, n)
		}
		z.operationMined(p, e, n)
	}
	p.Sensors.Extracting = true
	p.lastCut = z.world.frame
	p.progress("mine", n)
	if z.info.Orbit == 2 {
		p.plot(2)
	}
	work.Dispersed += z.spentGlass(p, e, f, miners, n)
	p.cooldown, p.Energy = adjusted(miningPeriod, p.pulseFactor(24)*f.interval), p.Energy-cost
	work.Cost, work.Last, work.Wait = cost, n, p.cooldown
	work.Rounds++
	if cost == high {
		work.Boosted++
	}
	work.Taken += n
	var remaining int
	work.Held, remaining = z.heldStock(p, e)
	switch {
	case work.Goal > 0 && work.Held >= work.Goal:
		p.finishMining("quota")
	case e.HP == 0:
		p.finishMining("empty")
	case remaining <= 0:
		p.finishMining("full")
	}
}
