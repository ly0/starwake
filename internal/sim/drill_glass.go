package sim

import (
	"fmt"
	"maps"
	"math"
)

const glassFirst = 7716

type cuttingLens struct {
	ID     int `json:"id"`
	Damage int `json:"damage,omitempty"` // parts per ten thousand
}
type cuttingTray [8]cuttingLens

func (t cuttingTray) valid(hull int) bool {
	if hull < 0 || hull >= hullCount {
		return false
	}
	for i, l := range t {
		if l == (cuttingLens{}) {
			continue
		}
		if i >= codex.Frames[hull].Slots[0] || l.Damage < 0 || l.Damage >= 10000 || l.ID < glassFirst || l.ID >= glassFirst+48 {
			return false
		}
	}
	return true
}
func (c *career) setCutters(h int, v cuttingTray) {
	if c.Cutters[h] == v {
		return
	}
	c.Cutters = maps.Clone(c.Cutters)
	if v == (cuttingTray{}) {
		delete(c.Cutters, h)
		return
	}
	if c.Cutters == nil {
		c.Cutters = map[int]cuttingTray{}
	}
	c.Cutters[h] = v
}
func (p *pilot) hasCutSlot(k int) bool {
	if k < 0 || k >= 8 || p.inCapsule() {
		return false
	}
	f, ok := parseEquipment(p.Equipment.Ships[p.Active])
	if !ok {
		return false
	}
	// The Mark II collector and its two faction variants expose a crystal socket.
	switch f.Slots[k] {
	case 104, 105, 106:
		return p.Equipment.Wear[p.Active][k] < 100
	}
	return false
}
func (p *pilot) sliceGlass(c Command, now int64) string {
	if p.inCapsule() || c.Value != p.Active || c.Origin != p.sector+1 || c.Item != p.grid.info.Orbit || c.Slot < 0 || c.Slot >= 8 ||
		c.Ref != p.Equipment.Order || c.Ref >= maxEquipmentOrder {
		return "舰体或槽位已改变，请刷新"
	}
	if p.Action == "mine" || p.Sensors.Extracting || p.Hull <= 0 || p.crossing() || p.Action == "slip" || p.Action == "spool" || p.masked() || p.GateWait > 0 || p.SlingMS > 0 || p.TransferUntil > now {
		return "请结束当前采集或航程后更换晶体"
	}
	lenses := p.Cutters[p.Active]
	lens := lenses[c.Slot]
	if c.Pulse != lens.ID {
		return "晶体已改变"
	}
	cargo := p.Load.copy()
	switch c.Mode {
	case "load":
		a := product(c.Charge)
		if lens.ID != 0 || a == nil || a.Branch != "drillGlass" || !p.hasCutSlot(c.Slot) {
			return "请先选用空置的高级辉脉采集器晶体槽"
		}
		if why := p.unmet(a.Need); why != "" {
			return why
		}
		if cargo[a.ID] < 1 {
			return "请先从市场购入并装入随舰货舱"
		}
		cargo.add(a.ID, -1)
		lenses[c.Slot] = cuttingLens{ID: a.ID}
	case "unload":
		if lens.ID == 0 || lens.Damage != 0 || cargo[lens.ID] >= maxDeposit {
			return "已磨损的晶体不能退回新品库存"
		}
		cargo.add(lens.ID, 1)
		lenses[c.Slot] = cuttingLens{}
	case "discard":
		if lens.ID == 0 || lens.Damage <= 0 || c.Price != lens.Damage {
			return "请重新确认晶体磨损量"
		}
		lenses[c.Slot] = cuttingLens{}
	default:
		return "请选择装入、卸下或销毁晶体"
	}
	diff := p.holdSpace(cargo) - p.holdSpace(p.Load)
	if !cargo.valid(maxDeposit) || cargo.space() > maxDeposit || diff > p.room() {
		return "随舰货舱剩余空间不足"
	}
	p.Freight += diff
	p.Load = cargo
	p.setCutters(p.Active, lenses)
	p.Equipment.Order++
	p.dirty()
	p.notice(fmt.Sprintf("高槽 %d · 采矿晶体已更新", c.Slot+1))
	return ""
}
func glassBand(e *Entity) int {
	if x := moonLot(e); x >= lunarFeed && x < lunarPress {
		return 3 + (x-lunarFeed)/12
	}
	switch e.Variant {
	case ore:
		return 0
	case titanium:
		return 1
	case iridium:
		return 2
	}
	return -1
}

type drillFactors struct {
	gain, drain, interval float64
	region                int
	// A ship has a common collection order. Apply each fitted crystal
	// to its own share of the cut, including any residue rolled for it.
	used [8]*article
}

func (p *pilot) useGlass(band, miners int) drillFactors {
	f := drillFactors{gain: 1, drain: 1, interval: 1, region: band}
	if band < 0 || len(p.Cutters) == 0 {
		return f
	}
	for i, lens := range p.Cutters[p.Active] {
		if lens.ID == 0 || !p.hasCutSlot(i) {
			continue
		}
		a := product(lens.ID)
		if a.n("glassBand") != band || p.unmet(a.Need) != "" {
			continue
		}
		f.used[i] = a
		f.gain += (a.Stats["cutGain"] - 1) / float64(miners)
		f.drain += .01 * a.Stats["cutDraw"] / float64(miners)
		f.interval += (a.Stats["cutTime"] - 1) / float64(miners)
	}
	return f
}
func (p *pilot) wearChance(a *article) float64 {
	return a.Stats["fragility"] * p.pulseFactor(25)
}
func (z *sector) spentGlass(p *pilot, e *Entity, glass drillFactors, miners, n int) (waste int) {
	if n < 1 || len(p.Cutters) == 0 {
		return 0
	}
	lenses := p.Cutters[p.Active]
	for i, a := range glass.used {
		if a == nil {
			continue
		}
		probability := .01 * (a.Stats["wasteBase"] + a.Stats["residueOdds"]) * p.pulseFactor(2517) * p.mind.less("waste")
		if e.HP > 0 && waveRoll(p.ID, e.ID, 211+i, z.world.frame) < probability {
			count := int(math.Round(float64(n) * a.Stats["cutGain"] / (float64(miners) * glass.gain) * (a.Stats["wasteMass"] + a.Stats["residueMass"])))
			count = min(e.HP, count)
			if count > 0 {
				if glass.region >= 3 {
					waste += z.mineMoon(p, e, 0, count, true)
				} else {
					waste += z.extract(e, count)
				}
			}
		}
		if waveRoll(p.ID, e.ID, 227+i, z.world.frame) >= p.wearChance(a) {
			continue
		}
		lenses[i].Damage += int(math.Round(a.Stats["fracture"] * 10000))
		if lenses[i].Damage >= 10000 {
			lenses[i] = cuttingLens{}
			p.notice(fmt.Sprintf("高槽 %d · %s 已耗尽", i+1, a.Name))
		}
	}
	if lenses != p.Cutters[p.Active] {
		p.setCutters(p.Active, lenses)
		p.dirty()
	}
	return waste
}

type glassSlot struct {
	Slot   int     `json:"slot"`
	Ready  bool    `json:"ready,omitempty"`
	ID     int     `json:"id,omitempty"`
	Damage int     `json:"damage,omitempty"`
	Chance float64 `json:"chance,omitempty"`
	Reason string  `json:"reason,omitempty"`
}

func (p *pilot) glassPanel() (out []glassSlot) {
	if p.inCapsule() {
		return nil
	}
	lenses := p.Cutters[p.Active]
	for i, l := range lenses {
		ok := p.hasCutSlot(i)
		if !ok && l.ID == 0 {
			continue
		}
		v := glassSlot{Slot: i, Ready: ok, ID: l.ID, Damage: l.Damage}
		if l.ID != 0 {
			a := product(l.ID)
			v.Chance = p.wearChance(a)
			v.Reason = p.unmet(a.Need)
		}
		if !ok {
			v.Reason = "当前高槽没有在线的高级辉脉采集器"
		}
		out = append(out, v)
	}
	return out
}
func (p *pilot) cutFactors(e *Entity, rainbow bool) drillFactors {
	if rainbow || len(p.Cutters) == 0 || p.stats.Equipment == nil {
		return drillFactors{gain: 1, drain: 1, interval: 1, region: -1}
	}
	return p.useGlass(glassBand(e), max(1, p.stats.Equipment.Miners))
}

type assayedRock struct {
	ID    string `json:"id"`
	Item  int    `json:"item"`
	Units int    `json:"units"`
	Value int64  `json:"value"`
	Band  int    `json:"band"`
}

// The enhanced Mining Surveyor is a private estimate, sampled at request
// time. A base price does not guarantee any outstanding regional bid.
func (z *sector) surveyRocks(p *pilot) (out []assayedRock) {
	if p.Docked || p.fleetValue(2474) < 1 || p.veiled() || p.crossing() || p.Action == "slip" {
		return nil
	}
	for i := range z.rocks {
		e := &z.rocks[i].Entity
		if e.HP <= 0 || e.Kind != "asteroid" || z.objects[e.ID] != e {
			continue
		}
		id, band := e.Variant, glassBand(e)
		if j := moonLot(e); j != 0 {
			id = j
		} else if z.crystal(e) {
			id = rainbowStone
			band = -1
		}
		unit := 0
		if a := product(id); a != nil {
			unit = a.Price
		} else if id >= ore && id <= iridium {
			unit = codex.Goods[id].Base
		}
		if unit > 0 {
			out = append(out, assayedRock{e.ID, id, e.HP, int64(e.HP) * int64(unit), band})
		}
	}
	return out
}
