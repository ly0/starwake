package sim

import (
	"fmt"
	"maps"
	"math"
)

// All chambers belong to the physical hull. They remain loaded through
// boarding, maintenance storage and repackaging checks. Ammunition is
// removed from cargo exactly once at the beginning of a valid reload.
type chamberLoad struct {
	ID    int `json:"id"`
	Units int `json:"units"`
	Wear  int `json:"wear,omitempty"` // millionths, for per-crystal attrition
}
type gunDeck [8]chamberLoad

func heavyBattery(a *article) bool { return a != nil && (a.Branch == "xlGun" || a.Branch == "xlRack") }
func chamberDevice(a *article) bool {
	return heavyBattery(a) || probeLauncher(a) || generator(a) || dropBay(a)
}
func chargeMatches(a, b *article) bool {
	if dropBay(a) {
		return flightPair(a, b)
	}
	if generator(a) {
		return b != nil && focusScript(b.ID) && b.Branch == "focusScript"
	}
	if probeLauncher(a) {
		return b != nil && sphereRound(b.ID) && b.Branch == "sphereRound"
	}
	if !heavyBattery(a) || b == nil || b.Branch != "xlStock" || b.Flight == nil || b.Flight.Family <= 0 {
		return false
	}
	group := b.Flight.Family
	return int(a.factor("chargeGroup1")) == group || int(a.factor("chargeGroup2")) == group
}
func roundsIn(a, b *article) int {
	if !chargeMatches(a, b) {
		return 0
	}
	return a.n("magazine") / b.Volume
}
func (v gunDeck) valid(k meterRack) bool {
	for i, s := range v {
		if s == (chamberLoad{}) {
			continue
		}
		b := product(s.ID)
		if s.Units < 1 || s.Units > roundsIn(mounted(k[i]), b) || s.Wear < 0 || s.Wear >= 1000000 {
			return false
		}
		if s.Wear > 0 && (s.Units != 1 || b.factor("crystalsGetDamaged") == 0) {
			return false
		}
	}
	return true
}
func (c *career) setDeckGuns(h int, v gunDeck) {
	if c.Magazines[h] == v {
		return
	}
	c.Magazines = maps.Clone(c.Magazines)
	if v == (gunDeck{}) {
		delete(c.Magazines, h)
		return
	}
	if c.Magazines == nil {
		c.Magazines = map[int]gunDeck{}
	}
	c.Magazines[h] = v
}
func (p *pilot) magazine(i int) chamberLoad {
	if i < 0 || i >= 8 {
		return chamberLoad{}
	}
	return p.Magazines[p.Active][i]
}

// Loading is a change of custody, not a purchase. Feed and unload both
// carry a receipt for the previous slot contents. An update to a stack,
// crystal or fitting cannot silently act on the next one in its place.
func (p *pilot) feedGuns(c Command, now int64) string {
	if p.inCapsule() || p.Active != c.Value || c.Slot < 0 || c.Slot >= 8 || c.Item != p.grid.info.Orbit || c.Origin != p.sector+1 || p.Equipment.Order != c.Ref || c.Ref >= maxEquipmentOrder {
		return "舰体、航区或槽位已更新，请重新选择弹药"
	}
	if p.Hull <= 0 || p.crossing() || p.Action == "slip" || p.Action == "spool" || p.masked() || p.GateWait > 0 || p.SlingMS > 0 || p.TransferUntil > now || p.practice != nil || p.run != nil {
		return "请在航行状态稳定后更换弹药"
	}
	a := mounted(p.Equipment.Instruments[p.Active][c.Slot])
	if !chamberDevice(a) {
		return "请先安装可装填的设备"
	}
	remaining := 0
	if p.systems != nil {
		r := p.systems.slots[c.Slot]
		if r.ID != 0 {
			if !dropBay(a) || r.ID != a.ID || r.Left != 0 || r.Cool <= 0 {
				return "设备循环或装填尚未完成"
			}
			remaining = r.Cool
		}
	}
	v := p.Magazines[p.Active]
	old := v[c.Slot]
	if old.ID != c.Pulse || old.Units != c.Price || int64(old.Wear) != c.RunID {
		return "弹舱内的弹药已改变"
	}
	b := product(c.Charge)
	switch c.Mode {
	case "load":
		if !chargeMatches(a, b) {
			return "请核对发射器或炮台的弹药规格"
		}
		if p.systemAt(c.Slot) != a {
			return "请先将武器上线"
		}
		if why := p.unmet(a.Need); why != "" {
			return why
		}
		if why := p.unmet(b.Need); why != "" {
			return why
		}
		if old.ID == b.ID && old.Units == roundsIn(a, b) {
			return "弹舱已满"
		}
		if old.Wear > 0 {
			return "磨损晶体需继续使用或确认销毁后再更换"
		}
		if p.Load[b.ID] <= 0 {
			return "请先从市场购入并装进随舰货舱"
		}
	case "unload":
		if c.Charge != 0 || old.ID == 0 || old.Wear != 0 {
			return "仅可卸下未磨损的弹药"
		}
	case "discard":
		if c.Charge != 0 || old.Wear <= 0 {
			return "请核对损耗后再确认销毁"
		}
	default:
		return "请选择装填、卸下或销毁"
	}
	next := old
	stock := p.Load.copy()
	if c.Charge != old.ID {
		if c.Mode != "discard" && old.ID != 0 {
			stock.add(old.ID, old.Units)
		}
		next = chamberLoad{ID: c.Charge}
	}
	reload := 0
	if c.Mode == "load" {
		units := min(roundsIn(a, b)-next.Units, stock[b.ID])
		if units < 1 {
			return "没有可装填的弹药"
		}
		stock.add(b.ID, -units)
		next.Units += units
		if !p.Docked && a.factor("reloadTime") >= 1 {
			if p.systemSerial >= 1<<52-2 {
				return "装填流水已满"
			}
			if probeLauncher(a) || dropBay(a) {
				reload = a.early("reloadTime")
			} else {
				reload = p.heavyProfile(a, b, 0).Reload
			}
		}
	}
	diff := p.holdSpace(stock) - p.holdSpace(p.Load)
	if !stock.valid(maxDeposit) || stock.space() > maxDeposit || diff > p.room() {
		return "货舱无法容纳卸下的弹药"
	}
	v[c.Slot] = next
	p.Freight += diff
	p.Load = stock
	p.setDeckGuns(p.Active, v)
	p.Equipment.Order++
	if reload > 0 {
		p.beginReload(c.Slot, a, next, reload, nil)
		// Reload runs concurrently with the outstanding reactivation delay.
		p.systems.slots[c.Slot].Cool = max(0, remaining-reload)
	}
	p.dirty()
	p.fresh = true
	if next.ID != 0 {
		p.notice(fmt.Sprintf("高槽 %d · %s × %d", c.Slot+1, b.Name, next.Units))
	} else {
		p.notice(fmt.Sprintf("高槽 %d · 弹舱已清空", c.Slot+1))
	}
	return ""
}

func (p *pilot) beginReload(i int, a *article, q chamberLoad, n int, previous *systemRun) {
	p.systemSerial++
	r := systemRun{runRecord: runRecord{Slot: i, ID: a.ID, Charge: q.ID, Key: p.systemSerial, Length: n, Left: n, Reloading: true}}
	if previous != nil && previous.Repeat {
		r.Target, r.source, r.risk, r.Repeat = previous.Target, previous.source, previous.risk, true
	}
	p.controller().slots[i] = r
	p.fresh = true
}

// An automatic reload is only attempted after an authorized repeat.
// No timer or extra round is introduced by disconnecting mid-cycle.
func (p *pilot) autoFeed(a *article, r *systemRun) bool {
	i := r.Slot
	v := p.Magazines[p.Active]
	if v[i].Units > 0 || r.Reloading {
		return false
	}
	b := product(r.Charge)
	n := min(p.Load[r.Charge], roundsIn(a, b))
	if n < 1 || p.systemSerial >= 1<<52-2 || p.unmet(b.Need) != "" {
		p.notice(a.Name + " · 弹药耗尽，停止射击")
		return true
	}
	before := p.holdSpace(p.Load)
	p.Load = p.Load.copy()
	p.Load.add(b.ID, -n)
	p.Freight += p.holdSpace(p.Load) - before
	v[i] = chamberLoad{ID: b.ID, Units: n}
	p.setDeckGuns(p.Active, v)
	p.dirty()
	if ticks := p.heavyProfile(a, b, 0).Reload; ticks > 0 {
		p.beginReload(i, a, v[i], ticks, r)
		return true
	}
	return false
}
func (p *pilot) spendRound(i int, b *article, roll float64) {
	v := p.Magazines[p.Active]
	shot := v[i]
	if b.Role != "laserCell" {
		shot.Units--
	} else if b.factor("crystalsGetDamaged") > 0 && roll < b.factor("crystalVolatilityChance") {
		shot.Wear += int(math.Round(1000000 * b.factor("crystalVolatilityDamage") / max(1., b.factor("hp"))))
		if shot.Wear >= 1000000 {
			shot.Units = 0
		}
	}
	if shot.Units == 0 {
		shot = chamberLoad{}
	}
	if shot != v[i] {
		v[i] = shot
		p.setDeckGuns(p.Active, v)
		p.dirty()
	}
	p.fresh = true
}
