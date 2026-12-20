package sim

import (
	"fmt"
	"math"
	"slices"
)

const damageFee = 3

type wearMap [firstRig]uint8
type switchState struct {
	Thermal int                 `json:"thermal,omitempty"`
	Cycles  [channelCount]uint8 `json:"cycles,omitzero"`
	Drive   int                 `json:"drive,omitempty"`
	Hot     int                 `json:"hot,omitempty"`
	Heat    [3]uint8            `json:"heat,omitzero"`
	Repair  int                 `json:"repair,omitempty"`
	Patch   int                 `json:"patch,omitempty"`
	Shield  int                 `json:"shield,omitempty"`
}

func (v fittedShip) canHeat(i int) bool {
	if i < 0 || i >= firstRig || v.Slots[i] == 0 || v.Slots[i] >= offline {
		return false
	}
	return codex.Hardware[v.Slots[i]].Active != ""
}

func (p *pilot) equipmentCondition() bool {
	b := &p.Rack.Switches
	if b.Drive != 0 && (b.Drive < 0 || b.Drive >= hardwareCount || codex.Hardware[b.Drive].Active != "boost") {
		return false
	}
	for _, t := range b.Cycles {
		if t > 10 {
			return false
		}
	}
	if b.Patch < 0 || b.Patch > 100000 || (b.Repair == 0 && b.Patch != 0) {
		return false
	}
	if b.Repair < 0 || b.Repair > 5 || b.Shield < 0 || b.Shield > 12 || b.Hot < 0 || b.Hot >= 1<<firstRig {
		return false
	}
	if b.Thermal < 0 || b.Thermal > thermalUnit {
		return false
	}
	for _, h := range b.Heat {
		if h > 100 {
			return false
		}
	}
	if !p.equipped(p.Active) && *b != (switchState{}) {
		return false
	}
	for hull, w := range p.Equipment.Wear {
		v, ok := parseEquipment(p.Equipment.Ships[hull])
		if !ok && w != (wearMap{}) {
			return false
		}
		for i, n := range w {
			if n > 0 {
				id := p.Equipment.Instruments[hull][i]
				if n > 100 {
					return false
				}
				if id != 0 {
					if i >= 8 || mounted(id) == nil || v.Slots[i] != 0 || n == 100 && id > 0 {
						return false
					}
				} else if n == 100 && v.Slots[i] < offline || v.Slots[i] == 0 || int(v.Slots[i]&127) >= hardwareCount || i >= 8 && codex.Hardware[v.Slots[i]&127].Active == "" {
					return false
				}
			}
			if hull == p.Active && b.Hot&(1<<i) != 0 && (!v.canHeat(i) || p.Ranks[20] < 1) {
				return false
			}
		}
	}
	return true
}

func (p *pilot) serviceFee(i int) int {
	price := 0
	for _, x := range p.Equipment.Wear[i] {
		price += int(x) * damageFee
	}
	return price
}

func (p *pilot) cycleHeat(action string, match int, commit bool) int {
	return p.maskHeat(action, match, commit, 1<<firstRig-1)
}
func (p *pilot) maskHeat(action string, match int, commit bool, mask int) int {
	b := &p.Rack.Switches
	if b.Hot == 0 {
		return 0
	}
	v, ok := parseEquipment(p.Equipment.Ships[p.Active])
	if !ok {
		return 0
	}
	n := 0
	before := v
	broken := false
	for i, s := range v.Slots {
		if b.Hot&mask&(1<<i) == 0 || !v.canHeat(i) || codex.Hardware[s].Active != action || match > 0 && int(s) != match {
			continue
		}
		n++
		if !commit {
			continue
		}
		rack := position(i)
		b.Heat[rack] = min(100, b.Heat[rack]+18)
		damage := (8 + int(b.Heat[rack])/8) * (100 - 5*p.Ranks[20])
		damage = adjusted(damage, p.mind.less("heat")*(1+.5*p.skyShift(5)))
		wear := &p.Equipment.Wear[p.Active][i]
		*wear = uint8(min(100, int(*wear)+(damage+50)/100))
		if *wear == 100 {
			v.Slots[i] |= offline
			b.Hot &^= 1 << i
			broken = true
			p.notice(codex.Hardware[s].Name + " 热损坏，已停用。停靠后可维修")
		}
	}
	if commit && n > 0 {
		if broken {
			if action == "emitter" {
				p.stopChannels(mask)
			} else if action == "mine" && p.Action == "mine" {
				p.stop()
			}
			v.chooseHead()
			p.Rack.reseat(before, v)
			p.setEquipment(v)
			p.Rack.Order++
			p.setStats()
			p.clampVitals()
		}
		p.dirty()
	}
	return n
}

func (p *pilot) clampVitals() {
	p.Hull = min(p.MaxHull, p.Hull)
	p.Shield = min(p.MaxShield, p.Shield)
}

func (z *sector) switchEquipment(p *pilot, c Command, now int64) {
	i := c.Slot
	v, ok := parseEquipment(p.Equipment.Ships[p.Active])
	if !ok || c.Target != p.Equipment.Ships[p.Active] || c.Ref != p.Equipment.Order || c.Ref >= maxEquipmentOrder ||
		p.Rack.Order >= maxEquipmentOrder || c.Origin != p.sector+1 || c.Item != z.info.Orbit || i < 0 || i >= equipmentSlots {
		p.notice("舰船或槽位已改变，请重新选择")
		return
	}
	if p.crossing() || p.Action == "slip" || p.Action == "align" || p.Action == "spool" || p.Action == "castoff" {
		p.notice("请等待航行切换完成")
		return
	}
	if c.Mode == "service" {
		fee := p.serviceFee(p.Active)
		if !p.Docked || fee <= 0 || c.Price != fee || p.Credits < fee {
			p.notice("请停靠并核对热损伤维修费用")
			return
		}
		p.Equipment.Wear[p.Active] = wearMap{}
		p.Equipment.Order++
		p.Credits -= fee
		p.write(now, "维修热损伤", -fee)
		p.notice("受损装备已修复，烧毁的装备请重新启用")
		return
	}
	before := v
	raw := v.Slots[i]
	if raw == 0 || position(i) == rigRack {
		p.notice("该槽位不能切换状态")
		return
	}
	id := int(raw & 127)
	g := codex.Hardware[id]
	b := &p.Rack.Switches
	switch c.Mode {
	case "group", "split", "combine", "detach":
		p.groupChannels(v, c)
		return
	case "refill":
		j := channel(i)
		if v.kindAt(j) < 0 || p.Rack.Tuning[p.Active] > 0 {
			return
		}
		p.refillChannels(v, p.Rack.Groups[p.Active].mask(j))
		return
	case "refillAll":
		if p.Rack.Tuning[p.Active] == 0 {
			p.refillChannels(v, 1<<channelCount-1)
		}
		return
	case "heat", "cool":
		if p.Docked || !v.canHeat(i) || p.Ranks[20] < 1 {
			p.notice("超载需要热力学 1 级和飞行中的主动装备")
			return
		}
		mask := 1 << i
		if i < 8 {
			mask = p.Rack.Groups[p.Active].mask(i)
		}
		if c.Mode == "heat" {
			b.Hot |= mask
		} else {
			b.Hot &^= mask
		}
		p.fresh = true
		return
	case "shield":
		if p.Docked || raw >= offline || g.Active != "shield" || p.Shield >= p.MaxShield {
			p.notice("请在飞行中使用已启用的护盾回充增量器")
			return
		}
		if b.Shield > 0 || p.Energy < p.moduleCost(g.Energy) {
			p.notice("装备尚未就绪或电容不足")
			return
		}
		strength := p.adjustPulse(g.Effect.PulseShield)
		if p.cycleHeat("shield", id, false) > 0 {
			strength = p.ecoRepair(strength)
		}
		p.Energy -= p.moduleCost(g.Energy)
		duration, strength := reducedCycle(g.Ticks, strength, p.weatherBand)
		if p.systems != nil {
			duration = adjusted(duration, p.pulseFactor(11))
			if b := p.running("fortify"); b != nil {
				duration = adjusted(duration, b.ratio("siegeLocalLogisticsDurationBonus"))
				strength = adjusted(strength, b.ratio("siegeLocalLogisticsAmountBonus"))
			}
		}
		n := min(strength, p.MaxShield-p.Shield)
		p.Shield += n
		z.repairEffect(&p.ship, &p.ship, shieldBand, n)
		b.Shield = duration
		p.notice(fmt.Sprintf("护盾回充 +%d", n))
		p.cycleHeat("shield", id, true)
		return
	case "drive":
		if p.Docked || raw >= offline || g.Active != "boost" {
			p.notice("请在飞行中使用已启用的推进装备")
			return
		}
		p.startBooster(id)
		return
	case "lead":
		if raw >= offline || g.Active != "emitter" || v.Primary == i+1 {
			p.notice("请选中其他已启用的高槽设备或机群")
			return
		}
		v.Primary = i + 1
	case "online", "offline":
		if i >= firstRig || (c.Mode == "online") != (raw >= offline) {
			p.notice("装备状态已改变")
			return
		}
		if p.Equipment.Wear[p.Active][i] >= 100 {
			p.notice("装备已烧毁，请回站维修")
			return
		}
		v.Slots[i] ^= offline
		v.chooseHead()
	default:
		return
	}
	if !p.Docked && (p.Fire != "" || p.Sensors.Fire != "" || p.Sensors.Link != "" || p.winglets != nil || p.Action == "mine" || p.Action == "attack" ||
		p.BoostTicks > 0 || p.Barrier > 0 || p.Flare > 0 || p.Rack.Tuning[p.Active] > 0 || p.Rack.Loading[p.Active] > 0 || p.cooldown > 0 || p.heldChannels(1<<channelCount-1) || b.Shield > 0 || b.Repair > 0) {
		p.notice("请先停止当前循环并等待装备就绪")
		return
	}
	if _, reason := p.inspectShip(v, p.mind); reason != "" {
		p.notice(reason)
		return
	}
	if p.fittedNumbers(v).hold < p.loaded() {
		p.notice("现有货物超出可用货舱")
		return
	}
	if !p.Docked && c.Mode == "online" {
		if p.Energy < 95 {
			p.notice("在太空启用装备至少需要 95% 电容")
			return
		}
		p.Energy -= 95
	}
	if c.Mode == "offline" {
		b.Hot &^= 1 << i
	}
	p.Rack.reseat(before, v)
	if v.primaryHead() != before.primaryHead() && !p.Docked {
		p.Rack.Tuning[p.Active] = 10
	}
	p.Rack.Order++
	p.setEquipment(v)
	p.setStats()
	if p.Docked {
		p.restore()
	} else {
		p.clampVitals()
		z.checkContacts(p, false)
	}
	p.dirty()
	p.notice(g.Name + map[string]string{"lead": " 已切换为主组", "online": " 已启用", "offline": " 已停用"}[c.Mode])
}

func (p *pilot) startBooster(id int) {
	if p.anchored() {
		p.notice("当前舰体已固定")
		return
	}
	if p.poweredTicks() > 0 || p.surgeQueued() {
		p.notice("推进器已启动")
		return
	}
	d := p.stats.Drive
	hot := false
	if a := p.stats.Equipment; a != nil {
		if !a.AB && !a.MWD {
			p.notice("请先装配并启用推进装备")
			return
		}
		if id == 0 {
			id = a.driveID
		}
		if id <= 0 || id >= hardwareCount || codex.Hardware[id].Active != "boost" || !slices.Contains(a.plan.Slots[:], uint8(id)) {
			p.notice("推进器尚未上线")
			return
		}
		if id == 19 && p.scrambled() {
			p.notice("近距扰频中，微型跃迁推进器无法启动")
			return
		}
		setPropulsion(&d, codex.Hulls[p.Active].Drive, p.Ranks[13], id)
		hot = p.cycleHeat("boost", id, false) > 0
		if hot {
			d.overdrive(p.skyShift(5))
		}
	}
	if p.Energy < p.moduleCost(d.Cost) {
		p.notice("能量不足")
		return
	}
	p.Energy -= p.moduleCost(d.Cost)
	p.BoostTicks, p.Boost = 30, 6
	if p.stats.Equipment != nil {
		p.Rack.Switches.Drive = id
		p.boostHot = hot
		p.dirty()
	}
	p.cycleHeat("boost", id, true)
	p.stats.Drive = d
	p.fresh = true
	p.reviewPass()
	if p.Alignment != nil {
		p.showAlignment()
	}
	p.notice("推进器增压 6 秒")
}

func (p *pilot) moduleClock() {
	b := &p.Rack.Switches
	b.Shield = max(0, b.Shield-1)
	b.Repair = max(0, b.Repair-1)
	for i, n := range b.Heat {
		if n > 0 && (i != 0 || b.Thermal == 0) {
			b.Heat[i]--
		}
	}
}

// Evolve sqrt(C/Cmax) analytically. Fractional units below a displayed
// GJ survive even when no whole unit is added this frame. A fully depleted
// cell can charge again. At 99.5 GJ the indicator snaps to full.
func (p *pilot) recharge() {
	rate := p.stats.Energy
	if p.Combat.Jam > 0 {
		rate = max(1, rate/3)
	}
	if p.stats.Equipment == nil {
		p.energyCycle += rate
		p.Energy = min(100, p.Energy+p.energyCycle/5)
		p.energyCycle %= 5
		return
	}
	c := float64(p.Energy) + p.remainderGJ
	lambda := float64(rate) / 50
	if p.systemEquipped() && p.cell(1) > 0 {
		lambda = 5000 / float64(p.cell(1))
		if p.Combat.Jam > 0 {
			lambda /= 3
		}
		if p.stats.Energy > 5 {
			lambda *= 1 + .1*float64(p.stats.Energy-5)
		}
	}
	lambda /= p.pulseFactor(39)
	next := 1 - (1-math.Sqrt(min(c, 100.)/100))*math.Exp(-lambda*flightStep)
	c = 100 * next * next
	if c >= 99.5 {
		c = 100
	}
	p.Energy = int(c)
	p.remainderGJ = c - float64(p.Energy)
}
