package sim

import (
	"fmt"
	"math"
	"slices"
)

// Commands identify the item as well as the physical socket, fitting
// revision and grid. A receipt for a former ship cannot fire a new one.
func (p *pilot) systemAt(slot int) *article {
	if slot < 0 || slot >= firstRig || p.inCapsule() || p.stats.Equipment == nil {
		return nil
	}
	id := p.Equipment.Instruments[p.Active][slot]
	if id <= 0 {
		return nil
	}
	a := mounted(id)
	if a == nil || a.Flight == nil || !slices.Contains(a.Flight.Ships, p.Active) {
		return nil
	}
	return a
}

func (a *article) factor(k string) float64 {
	if a == nil || a.Flight == nil {
		return 0
	}
	return a.Flight.Flags[k]
}
func (a *article) ratio(k string) float64 { return 1 + a.factor(k)*.01 }
func (p *pilot) cell(i int) int {
	if p.Active < 8 || p.Active >= hullCount {
		if bus := starterCell(p.Active); bus != 0 && i >= 0 && i < 2 && p.systemEquipped() {
			return harbors.Systems.Cells[bus-legacyShips][i]
		}
		return 0
	}
	return harbors.Systems.Cells[p.Active-8][i]
}

func systemSteps(ms int) int { return (ms + TickMS - 1) / TickMS }

type runRecord struct {
	Heated    bool   `json:"heated,omitempty"`
	Tuned     bool   `json:"tuned,omitempty"`
	Launch    uint64 `json:"launch,omitempty"` // private association with a live missile
	Reloading bool   `json:"reloading,omitempty"`
	Ramp      int    `json:"ramp,omitempty"`
	ID        int    `json:"id"`
	Slot      int    `json:"slot"`
	Key       int64  `json:"key"`
	Target    string `json:"target,omitempty"`
	Gate      int64  `json:"gate,omitempty"`
	System    int    `json:"system,omitempty"`
	Charge    int    `json:"charge,omitempty"`
	Length    int    `json:"length"`
	Left      int    `json:"left"`
	Delay     int    `json:"delay,omitempty"`
	Cool      int    `json:"cool,omitempty"`
	Repeat    bool   `json:"repeat,omitempty"`
	Cold      bool   `json:"cold,omitempty"`
}
type systemRun struct {
	node         int64
	carryMS      int // remainder of an automatic pulse train, 0..TickMS-1
	site, league int64
	runRecord
	meter    *pressMeter // only while this compression cycle is running
	source   *Entity
	siege    *siegeLock // live charge only, never restored from a checkpoint
	risk     string
	start    axis3
	axis     axis3
	end      axis3
	lastTick int
	mode     string
	party    []string
}
type fleetBoost struct {
	ID    int     `json:"id"`
	Left  int     `json:"left"`
	Scale float64 `json:"scale"`
}
type systemView struct {
	Channels int          `json:"channels,omitempty"`
	Reach    int          `json:"reach,omitempty"`
	Hull     int          `json:"hull"`
	At       int64        `json:"at,omitempty"`
	Runs     []runRecord  `json:"runs,omitempty"`
	Buffs    []fleetBoost `json:"buffs,omitempty"`
	Anchor   int          `json:"anchor,omitempty"`
	Exhaust  int          `json:"exhaust,omitempty"`
	Snare    int          `json:"snare,omitempty"`
	Wash     int          `json:"wash,omitempty"`
	Arrest   int          `json:"arrest,omitempty"`
}
type shipController struct {
	hull                                 int
	slots                                [firstRig]systemRun
	buffs                                []fleetBoost
	anchor, exhaust, snare, arrest, wash int
}

func (p *pilot) controller() *shipController {
	if p.systems == nil {
		p.systems = &shipController{hull: p.Active}
	}
	return p.systems
}

// Only this detached view can reach the transport or a saved profile.
// A disconnected pilot never continues to fire, tow, or repair a contact.
func (p *pilot) controlView(save bool) *systemView {
	k := p.systems
	if k == nil {
		return nil
	}
	v := &systemView{Hull: k.hull, Anchor: k.anchor, Exhaust: k.exhaust, Snare: k.snare, Wash: k.wash, Arrest: k.arrest, Buffs: slices.Clone(k.buffs)}
	for i := range k.slots {
		r := k.slots[i].runRecord
		if r.ID == 0 {
			continue
		}
		if save {
			r.Tuned = false
			r.Launch = 0
			r.Repeat = false
			r.Target = ""
			role := product(r.ID).Role
			if !counterRole(role) && role != "fortify" && role != "triage" && role != "core" && role != "integrated" && role != "networked" && role != "shelter" {
				r.Cold = true
			}
		}
		v.Runs = append(v.Runs, r)
	}
	if len(v.Runs)+len(v.Buffs)+v.Anchor+v.Wash+v.Snare+v.Exhaust+v.Arrest == 0 {
		return nil
	}
	if !save {
		v.Channels = p.channelLimit()
		v.Reach = int(math.Round(p.radioReach() * 1000))
	}
	if save && p.grid != nil {
		v.At = p.grid.world.gateTime()
	}
	return v
}
func (p *pilot) resumeSystems(v *systemView, ms int64) bool {
	if v == nil {
		return true
	}
	if v.At <= 0 || v.At > 1<<52 || v.Hull != p.Active || p.inCapsule() || len(v.Runs) > firstRig || len(v.Buffs) > 64 {
		return false
	}
	gap := int(min(int64(100000), max(int64(0), ms-v.At)/TickMS))
	const maximum = 900000 / TickMS
	k := p.controller()
	for _, x := range []int{v.Anchor, v.Snare, v.Exhaust, v.Arrest} {
		if x < 0 || x > maximum {
			return false
		}
	}
	k.anchor = max(0, v.Anchor-gap)
	k.exhaust = max(0, v.Exhaust-gap)
	k.snare = max(0, v.Snare-gap)
	if v.Wash < 0 || v.Wash > systemSteps(product(washSphere).n("durationMS")) {
		return false
	}
	k.wash = max(0, v.Wash-gap)
	k.arrest = max(0, v.Arrest-gap)
	var used [firstRig]bool
	for _, r := range v.Runs {
		a := mounted(r.ID)
		limit := maximum
		if r.Heated && !ringDevice(a) && !generator(a) {
			return false
		}
		if ringDevice(a) {
			limit = systemSteps(int(math.Ceil(p.projectedUnit(p.Active, r.Slot, a).Stats["cycleMS"])))
			if !r.Cold || r.Charge != 0 || r.Delay != 0 || r.Gate != 0 || r.System != 0 || r.Cool != 0 || r.Reloading {
				return false
			}
		}
		if generator(a) || a != nil && a.Role == massRole {
			if !r.Cold || r.Delay != 0 || r.Gate != 0 || r.System != 0 || r.Cool != 0 || r.Reloading || r.Charge != 0 && (!generator(a) || !focusScript(r.Charge)) {
				return false
			}
			limit = systemSteps(fieldCycleMS(a, r.Charge, r.Heated))
			if r.Length < max(1, limit-1) {
				return false
			}
		}
		if a != nil && counterRole(a.Role) {
			limit = p.systemLength(a)
			if r.Length != limit || r.Charge != 0 || r.Gate != 0 || r.System != 0 || r.Delay != 0 || r.Left > 0 && r.Cool != p.systemCooldown(a) || r.Left == 0 && !r.Cold {
				return false
			}
		}
		if dropBay(a) {
			limit = p.systemLength(a)
			if r.Reloading {
				limit = a.early("reloadTime")
			}
			if r.Length != limit || !r.Cold || r.Delay != 0 || r.Gate != 0 || r.System != 0 || !chargeMatches(a, product(r.Charge)) {
				return false
			}
		}
		if probeLauncher(a) {
			limit = p.systemLength(a)
			if r.Reloading {
				limit = a.early("reloadTime")
			}
			if r.Length != limit || !r.Cold || r.Delay != 0 || r.Gate != 0 || r.System != 0 || r.Cool != 0 || !sphereRound(r.Charge) {
				return false
			}
		}
		if a != nil && a.Role == linkRole {
			limit = systemSteps(a.n("cycleMS"))
			if capital(p.Active) {
				limit *= 5
			}
			if r.Length != limit || !r.Cold || r.Charge != 0 || r.Gate != 0 || r.System != 0 {
				return false
			}
		}
		if r.Tuned || r.ID <= 0 || r.Slot < 0 || r.Slot >= firstRig || used[r.Slot] || a == nil || a.Flight == nil || r.Launch != 0 || r.Repeat || r.Target != "" ||
			r.Key < 1 || r.Key >= 1<<52 || r.Length < 1 || r.Length > limit || r.Left < 0 || r.Left > r.Length || r.Delay < 0 || r.Delay > limit || r.Cool < 0 || r.Cool > maximum {
			return false
		}
		if r.Ramp < 0 || r.Ramp > 100 || (r.Ramp != 0 && a.Role != "tideGun") || r.Reloading && !chamberDevice(a) {
			return false
		}
		if !slices.Contains(a.Flight.Ships, p.Active) || a.n("rack") != position(r.Slot)+1 ||
			r.Delay > r.Left || r.Cool > p.savedCooldown(a) || r.Left+r.Cool == 0 {
			return false
		}
		if !r.Cold && (p.systemAt(r.Slot) != a || p.Docked || a.Branch != "furnace" && !counterRole(a.Role)) {
			return false
		}
		used[r.Slot] = true
		r.Cool = max(0, r.Cool-max(0, gap-r.Left))
		r.Left = max(0, r.Left-gap)
		if r.Left == 0 {
			r.Cold = true
		}
		r.Delay = max(0, r.Delay-gap)
		if r.Left+r.Cool > 0 {
			k.slots[r.Slot] = systemRun{runRecord: r}
		}
		p.systemSerial = max(p.systemSerial, r.Key)
	}
	for _, b := range v.Buffs {
		a := product(b.ID)
		if !validBroadcast(a) || b.Left < 1 || b.Left > maximum || !(b.Scale > 0 && b.Scale <= 20) {
			return false
		}
		b.Left -= gap
		if b.Left > 0 {
			k.buffs = append(k.buffs, b)
		}
	}
	if p.controlView(false) == nil {
		p.systems = nil
	}
	return true
}

func (p *pilot) running(role string) *article {
	if p.systems != nil {
		for i := range p.systems.slots {
			r := &p.systems.slots[i]
			if r.Left > 0 && !r.Cold {
				if a := product(r.ID); a != nil && (a.Role == role || a.Branch == role) {
					return a
				}
			}
		}
	}
	return nil
}
func (p *pilot) fieldEffect(role string) *article {
	if p.systems != nil {
		for _, b := range p.systems.buffs {
			if a := product(b.ID); a != nil && (a.Role == role || a.Branch == role) {
				return a
			}
		}
	}
	return nil
}
func (p *pilot) anchored() bool {
	if p.systems == nil {
		return false
	}
	if p.systems.anchor > 0 {
		return true
	}
	for _, role := range []string{"core", "fortify", "triage", "shelter", "cloneLine", "bridge", "industryBridge"} {
		if p.running(role) != nil {
			return true
		}
	}
	return false
}
func (p *pilot) shiftLocked() bool {
	return p.transitFixed() || p.systems != nil && (p.quenching() || p.systems.arrest > 0)
}
func (p *pilot) transitFixed() bool {
	return p.siphoning() || p.systems != nil && (p.activeChain() != nil || p.systems.snare > 0 || p.anchored() || p.running("integrated") != nil || p.running("networked") != nil || p.running("leapDrive") != nil || p.running("leapField") != nil)
}
func (p *pilot) dockLocked() bool {
	if p.siphoning() {
		return true
	}
	if p.systems == nil {
		return false
	}
	if p.activeChain() != nil || p.systems.exhaust > 0 || p.systems.snare > 0 || p.anchored() {
		return true
	}
	for i := range p.systems.slots {
		r := &p.systems.slots[i]
		if r.Left > 0 && !r.Cold && product(r.ID).factor("disallowDocking") > 0 {
			return true
		}
	}
	return false
}
func (p *pilot) systemBlock(op string) string {
	if p.systems == nil || p.Docked {
		return ""
	}
	if a := p.running("leapField"); a != nil && a.Flight.Family == 1533 {
		switch op {
		case "approach", "orbit", "hold", "cruise", "move", "boost", "align", "lightRun", "joinTrial", "stop", "trim", "dock", "jump", "eject", "boardEmpty", "shuttle", "mine", "cloak", "veil":
			return "微跳力场正在蓄能，航向和推力已锁定"
		}
	}
	switch op {
	case "dock", "jump", "eject", "boardEmpty", "shuttle":
		if p.dockLocked() {
			return "舰载系统或长矛干扰尚未解除，无法停靠、过门或离舰"
		}
	case "approach", "orbit", "hold", "cruise", "move", "boost", "align", "lightRun", "joinTrial":
		if p.anchored() {
			return "舰体已固定，待当前周期结束后才能推进"
		}
	case "slip", "slipMark", "returnMark", "transferOrbit", "arrivalOrbit", "standby":
		if p.shiftLocked() {
			return "舰载系统运转中，暂不可跃迁"
		}
	case "cloak", "veil":
		if p.systems.exhaust > 0 || p.dockLocked() {
			return "舰体能量尚未消散，无法隐形"
		}
	}
	return ""
}
func (p *pilot) runningSystems() bool {
	if p.systems != nil {
		for i := range p.systems.slots {
			if r := &p.systems.slots[i]; r.Left > 0 && !r.Cold {
				return true
			}
		}
	}
	return false
}

func (p *pilot) storedCharge() float64 {
	if p.Energy < 100 && p.remainderGJ > 0 && p.systemEquipped() {
		return p.remainderGJ
	}
	return 0
}
func (p *pilot) systemGJ(draw int) float64 {
	return float64(draw) * 100 / float64(max(1, p.cell(0)))
}
func (p *pilot) drainSystem(cost float64) {
	energy := min(100., max(0., float64(p.Energy)+p.remainderGJ-cost))
	p.Energy = int(energy)
	p.remainderGJ = energy - float64(p.Energy)
}
func (p *pilot) systemBill(a *article, charge int) (int, int, int) {
	fuel, n, draw := a.n("fuelItem"), a.n("fuelCount"), a.n("drawGJ")
	switch a.Role {
	case "fortify":
		n = max(1, n-25*p.subject(164))
	case "triage":
		n = max(1, n-25*p.subject(170))
	case "core":
		if p.Active >= 152 {
			n = max(1, n-50*p.subject(172))
		} else {
			n = adjusted(n, 1-.05*float64(p.subject(104)))
		}
		n = adjusted(n, p.trait("coreFuel"))
	case "bridge":
		n = adjusted(n, 1-.1*float64(p.subject(165)))
	case "pike":
		draw = adjusted(draw, 1-.05*float64(p.subject(176)))
	case "bulkShield":
		draw = adjusted(draw, 1-.02*float64(p.subject(162)))
	case "shieldRelay":
		draw = adjusted(draw, 1-.05*float64(p.subject(168)))
	case "armorRelay":
		draw = adjusted(draw, 1-.05*float64(p.subject(167)))
	case "hullRelay":
		draw = adjusted(draw, 1-.05*float64(p.subject(182)))
	case "powerRelay":
		draw = adjusted(draw, 1-.05*float64(p.subject(169)))
	case "leapDrive", "leapField":
		if a.Flight.Family != 1533 {
			draw = adjusted(draw, 1-.05*float64(p.subject(177)))
		}
	}
	if a.Branch == "commandHead" {
		fuel, n = charge, 1
	}
	if a.Role == "bulkShield" || a.Role == "bulkPlate" {
		if b := p.running("integrated"); b != nil {
			draw = adjusted(draw, b.ratio("siegeLocalLogisticsCapacitorNeedBonus"))
		}
	}
	if generator(a) && focusScript(charge) {
		draw = adjusted(draw, product(charge).ratio("capNeedBonus"))
	}
	if draw > 0 && a.Role != linkRole {
		draw = adjusted(draw, p.maintenance(a))
	}
	return fuel, n, draw
}
func (p *pilot) systemLength(a *article) int {
	if generator(a) {
		return systemSteps(a.n("cycleMS"))
	}
	if ringDevice(a) {
		return systemSteps(p.ringCycleMS(a, false))
	}
	if enhancedScreen(p.Active, a) {
		return systemSteps(int(math.Round(float64(a.n("cycleMS")) * a.ratio("fleetSeconds"))))
	}
	if a.Role == linkRole {
		n := systemSteps(a.n("cycleMS"))
		if capital(p.Active) {
			n *= 5
		}
		return n
	}
	ms := float64(a.n("cycleMS"))
	if a.Branch == "solar" || a.Branch == "pike" {
		ms *= 1 - .04*float64(p.subject(179))
	}
	if a.Branch == "remotePulse" {
		ms *= (1 - .05*float64(p.subject(171))) * p.trait(a.Role+"Cycle")
	}
	if a.Role == "bulkPlate" {
		ms *= 1 - .05*float64(p.subject(163))
	}
	switch a.Role {
	case "shelter":
		ms *= 1 + .1*float64(p.subject(174))
	case "weather":
		ms *= 1 + .1*float64(p.subject(173))
	case "leapDrive":
		ms *= (1 - .05*float64(p.subject(161))) * p.trait("microSpool")
	case "leapField":
		if a.Flight.Family == 1533 {
			ms *= 1 - .05*float64(p.subject(161))
			ms *= 1 + .01*harbors.Systems.Wing[p.Active]["spool"]*float64(p.subject(211))
		} else {
			ms *= p.trait("microSpool")
		}
	case "bulkShield", "bulkPlate":
		for _, s := range []string{"integrated", "fortify", "triage", "core"} {
			b := p.running(s)
			ms *= b.ratio("siegeLocalLogisticsDurationBonus") * b.ratio("industrialCoreLocalLogisticsDurationBonus")
		}
	case "shieldRelay", "armorRelay", "powerRelay", "hullRelay":
		ms *= p.running("triage").ratio("siegeRemoteLogisticsDurationBonus") * p.trait(a.Role+"Cycle")
		if a.Role == "shieldRelay" {
			ms *= p.running("core").ratio("industrialCoreRemoteLogisticsDurationBonus")
		}
	}
	ms *= p.maintenance(a)
	if a.Role == "leapField" && a.Flight.Family == 1533 {
		// Small field activation completes on the next whole second.
		return max(1, int(math.Ceil(ms/1000-1e-9))) * systemSteps(1000)
	}
	return max(1, systemSteps(int(math.Round(ms))))
}

func (z *sector) orderSystem(p *pilot, c Command) {
	if p.Docked || p.inCapsule() || p.Hull <= 0 || p.crossing() || p.practice != nil || p.launch != nil || p.run != nil || p.SlingMS != 0 || p.Action == "spool" || p.Action == "slip" || p.veiled() && !p.screenOrder(c) ||
		c.Origin != z.info.ID+1 || c.Item != z.info.Orbit || c.Ref != p.Equipment.Order {
		p.notice("舰体、航区或装配状态已改变，请重新确认")
		return
	}
	a := p.systemAt(c.Slot)
	if a == nil || a.ID != c.Value || c.Pulse < 1 || c.Pulse > 3 {
		p.notice("请核对舰载系统的型号与槽位")
		return
	}
	if counterRole(a.Role) && (!p.screenOrder(c) || c.Target != "" || c.Mode != "" || c.Note != "" || len(c.Party) != 0 || c.Charge != 0) {
		p.notice(a.Name + "只接受本舰单次启动")
		return
	}
	if c.Pulse == 3 {
		if p.systems == nil {
			return
		}
		r := &p.systems.slots[c.Slot]
		if r.ID == a.ID && r.Key == c.RunID && r.Left > 0 {
			r.Repeat = false
			p.notice(a.Name + " · 本轮结束后停机")
		}
		return
	}
	if c.RunID != 0 {
		return
	}
	if p.systems != nil && p.systems.slots[c.Slot].ID != 0 {
		p.notice("此槽位仍在循环或重启中")
		return
	}
	if reason := z.igniteSystem(p, c, a); reason != "" {
		p.notice(reason)
	}
}
func (z *sector) igniteSystem(p *pilot, c Command, a *article) string {
	return z.igniteSystemClock(p, c, a, 0)
}
func (z *sector) igniteSystemClock(p *pilot, c Command, a *article, carry int) string {
	effective := p.projectedUnit(p.Active, c.Slot, a)
	if why := p.unmet(effective.Need); why != "" {
		return why
	}
	if a.factor("disallowInHighSec") != 0 && z.info.Security >= .5 {
		return "高安航区不允许启动该设备"
	}
	if heavyBattery(a) {
		return z.startBattery(p, a, c, 0)
	}
	if dropBay(a) {
		if why := z.checkDrop(p, c, a); why != "" {
			return why
		}
	} else if probeLauncher(a) {
		if why := z.checkSphere(p, c, a); why != "" {
			return why
		}
	} else if a.Branch == "commandHead" {
		b := product(c.Charge)
		if b == nil || b.Branch != "orderAmmo" || b.Flight.Family != a.n("chargeType") {
			return "请装入与该脉冲匹配的装药"
		}
	} else if c.Charge != 0 && !generator(a) {
		return "此设备不能使用该装药"
	}
	fuel, n, draw := p.systemBill(a, c.Charge)
	tank := 0
	if n > 0 && fuel >= saltStart && fuel < saltStart+4 {
		tank = min(n, p.Engine.Tanks[p.Active][fuel-saltStart])
	}
	if n > 0 && p.Load[fuel]+tank < n {
		return fmt.Sprintf("随舰货舱或燃料舱需要 %s ×%d", product(fuel).Name, n)
	}
	need := float64(draw)
	if ringDevice(a) {
		need = effective.Stats["drawGJ"]
	}
	cost := need * p.systemGJ(1)
	if cost > float64(p.Energy)+p.remainderGJ+1e-9 {
		return fmt.Sprintf("电容不足 · 启动需要 %g GJ", need)
	}
	cycle := p.systemLength(a)
	r := systemRun{runRecord: runRecord{ID: a.ID, Slot: c.Slot, Target: c.Target, Charge: c.Charge, Length: cycle, Left: cycle, Cool: p.systemCooldown(a), Repeat: c.Pulse == 2 && canLoop(a)}, risk: c.Mode, mode: c.Note}
	if ringDevice(a) || generator(a) {
		r.Heated = c.Note == "hot"
		var interval int
		if generator(a) {
			interval = fieldCycleMS(a, c.Charge, r.Heated) - carry
		} else {
			interval = p.ringCycleMS(effective, r.Heated) - carry
		}
		r.Length = systemSteps(interval)
		r.Left = r.Length
		r.carryMS = r.Length*TickMS - interval
	}
	if p.systemSerial >= 1<<52-2 {
		return "设备流水已满"
	}
	if reason := z.checkSystem(p, a, &r, c); reason != "" {
		return reason
	}
	if generator(a) && r.Charge != 0 && !z.commitAuthorized(p, r.source, z.world.now(), r.risk) {
		return "交战授权已失效"
	}
	// No debits until stock, target, risk, timers and geometry agree.
	p.systemSerial++
	r.Key = p.systemSerial
	if tank > 0 {
		p.Engine.Tanks[p.Active][fuel-saltStart] -= tank
		p.dirty()
	}
	if n > tank {
		before := p.holdSpace(p.Load)
		p.Load = p.Load.copy()
		p.Load.add(fuel, tank-n)
		p.Freight += p.holdSpace(p.Load) - before
		p.dirty()
	}
	if draw > 0 {
		p.drainSystem(cost)
	}
	p.controller().slots[c.Slot] = r
	z.fireSystem(p, a, &p.systems.slots[c.Slot])
	p.fresh = true
	return ""
}

func (k *shipController) idle() bool {
	if k.anchor+k.exhaust+k.arrest+k.snare+k.wash+len(k.buffs) > 0 {
		return false
	}
	for i := range k.slots {
		if k.slots[i].ID != 0 {
			return false
		}
	}
	return true
}
func (p *pilot) systemEquipped() bool {
	if p.inCapsule() || p.stats.Equipment == nil {
		return false
	}
	for _, k := range p.Equipment.Instruments[p.Active] {
		// A powered-down unit still occupies a physical rack. Conserving
		// charge and recharge time must not depend on toggling the last slot.
		if a := mounted(k); a != nil && a.Flight != nil {
			return true
		}
	}
	return false
}
func (p *pilot) suspendSystems() {
	if p.systems == nil {
		return
	}
	p.systems.buffs = nil
	for i := range p.systems.slots {
		r := &p.systems.slots[i]
		if r.ID == 0 {
			continue
		}
		r.Cold = true
		r.Repeat = false
		r.source = nil
	}
}
