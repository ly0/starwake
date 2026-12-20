package sim

import (
	"fmt"
	"math"
	"slices"
)

func (z *sector) clearSystems(p *pilot) {
	z.unlinkCarrier(p)
	p.convoyAccept = nil
	p.service = mobileBayAccess{}
	p.systems = nil
	p.Systems = nil
	for _, q := range z.pilots {
		if q.systems == nil {
			continue
		}
		for i := range q.systems.slots {
			r := &q.systems.slots[i]
			if r.source == &p.ship {
				r.source = nil
				r.Cold = true
				r.Repeat = false
			}
		}
	}
}

func (p *pilot) noRemote() bool {
	if p.systems == nil {
		return false
	}
	return p.running(fieldRole) != nil || capital(p.Active) && p.activeChain() != nil || p.running("fortify") != nil || p.running("triage") != nil || p.running("core").factor("remoteRepairImpedanceBonus") <= -99 || p.invulnerable()
}
func (p *pilot) invulnerable() bool {
	return p.systems != nil && (p.running("shelter") != nil || p.fieldEffect("shelter") != nil)
}
func (p *pilot) ewarMuted() bool {
	return p.systems != nil && (p.running("triage") != nil || p.running("networked") != nil || p.invulnerable())
}
func (p *pilot) jamShield() bool {
	return p.systems != nil && (p.running("fortify") != nil || p.running("triage") != nil || p.running("core") != nil)
}

func validBroadcast(a *article) bool {
	return a != nil && a.Flight != nil && (a.Branch == "orderAmmo" || a.Branch == "remotePulse" || a.Role == "weather" || a.Role == "shelter")
}
func (p *pilot) broadcast(a *article, n int, x float64) {
	if !validBroadcast(a) || n <= 0 || p.inCapsule() || p.Docked {
		return
	}
	k := p.controller()
	for i := range k.buffs {
		if k.buffs[i].ID != a.ID {
			continue
		}
		if k.buffs[i].Scale > x {
			return
		}
		if k.buffs[i].Scale == x {
			n = max(n, k.buffs[i].Left)
		}
		k.buffs[i] = fleetBoost{a.ID, n, x}
		return
	}
	if len(k.buffs) < 64 {
		k.buffs = append(k.buffs, fleetBoost{a.ID, n, x})
	}
}

func (p *pilot) disabledSystem(slot int, a *article) string {
	if counterRole(a.Role) {
		if why := p.counterPending(slot, a.Role); why != "" {
			return why
		}
		if a.Role == nullifierRole && (p.Action == "align" || p.Action == "spool") {
			return "航线已确定，请先停止校准再启动反拦截器"
		}
	}
	if a.Role == "weather" && p.fieldEffect("weather") != nil {
		return "当前已有天象发生器覆盖，无法叠加"
	}
	if a.Branch == "millHead" && p.running("core") == nil {
		return "压缩机需要在线运行的工业核心"
	}
	if a.Branch == "pike" && p.running("fortify") == nil {
		return "请先启动会战模块，再使用干扰长矛"
	}
	if p.systems != nil {
		if p.systems.snare > 0 && (a.Branch == "foldKit" || a.Role == "shelter") {
			return "干扰长矛仍在影响舰体"
		}
		if p.systems.exhaust > 0 && a.Branch == "foldKit" {
			return "武器正在散热，无法跳跃"
		}
		if p.invulnerable() && a.Branch != "commandHead" {
			return "应急核心正在保护舰体，设备操作受限"
		}
		for i := range p.systems.slots {
			old := &p.systems.slots[i]
			if old.ID == 0 || i == slot {
				continue
			}
			other := product(old.ID)
			if other.Flight.Family == a.Flight.Family && a.factor("maxGroupActive") == 1 && a.Branch != "commandHead" {
				return "同组设备正在运转或重启"
			}
		}
	}
	if p.anchored() && (a.Branch == "foldKit" || a.Role == "integrated") {
		return "舰体当前不能移动"
	}
	return ""
}
func (z *sector) checkSystem(p *pilot, a *article, r *systemRun, c Command) string {
	if p.Hull <= 0 || p.Docked || p.veiled() && !counterRole(a.Role) || p.crossing() || p.Action == "slip" || p.Action == "spool" || p.systemAt(c.Slot) != a {
		return "当前状态无法启用该设备"
	}
	if p.siphoning() {
		switch a.Role {
		case "leapDrive", "leapField", "bridge", "industryBridge", "cloneLine", "shelter", "cloak":
			return "试剂接入约束中，不能使用机动与隐形设备"
		}
		if a.Branch == "foldKit" {
			return "试剂接入约束中，不能转场"
		}
	}
	if p.fastening(z.world.now()) {
		// The analysis link permits stationary fire and logistics. A jump,
		// bridge, teleport or cloak must not bypass the ship lock via a rack.
		switch a.Role {
		case "leapDrive", "leapField", "bridge", "industryBridge", "cloneLine", "shelter", "cloak":
			return "信标连接期间不能使用此设备"
		}
		if a.Branch == "foldKit" {
			return "分析信标正在固定舰体"
		}
	}
	if a.factor("disallowInEmpireSpace") != 0 && z.info.Security > 0 && !generator(a) {
		return "该设备只可在零安或无主航区启用"
	}
	if a.Role != linkRole {
		if why := p.linkExclusion(a); why != "" {
			return why
		}
	}
	if reason := p.disabledSystem(c.Slot, a); reason != "" {
		return reason
	}
	if c.Note != "" && a.Role != "sweep" && a.Role != linkRole && !ringDevice(a) && !generator(a) {
		return "请重新确认设备选项"
	}
	if a.Branch == "commandHead" || a.Role == "shelter" || a.Role == "cloneLine" || a.Role == "bridge" || a.Role == "industryBridge" {
		// A fleet authorization comes from this command's transport roster.
		// The next pulse must use a new roster, never an old client-supplied list.
		r.party = slices.Clone(c.Party)
		r.Repeat = false
	}
	switch a.Role {
	case fieldRole, massRole:
		return z.checkField(p, a, r, c)
	case ringRole:
		return z.checkRing(p, p.projectedUnit(p.Active, c.Slot, a), c)
	case linkRole:
		v := z.checkMandate(p, a, r, false)
		if v.Why == "" && c.Note != v.Intent {
			return "目标归属或攻守立场已变化，请重新确认"
		}
		return v.Why
	case "bulkShield", "bulkPlate":
		return z.checkRepair(p, p, a, r)
	case "shieldRelay", "armorRelay", "powerRelay", "hullRelay":
		if g := z.battle; g != nil && g.ally != nil && g.ally.ID == c.Target {
			return g.checkAid(z, p, a, r)
		}
		if z.fieldActor(z.objects[c.Target]) != nil {
			_, why := z.fieldCycle(p, a, r, false)
			return why
		}
		return z.checkRepair(p, z.players[c.Target], a, r)
	case "towLine":
		r.party = slices.Clone(c.Party)
		return z.checkTractor(p, a, r)
	case "shelter":
		rock := z.objects[c.Target]
		if rock == nil || rock.Kind != "asteroid" || rock.HP <= 0 || !z.hasFix(p, rock) {
			return "应急核心需要锁定仍可开采的小行星"
		}
		if p.running("core") == nil {
			return "应急核心需要工业核心正在运行"
		}
	case "leapDrive", "leapField":
		r.party = slices.Clone(c.Party)
		return z.checkLeap(p, a, r)
	case "bridge", "industryBridge", "cloneLine":
		return z.checkPortal(p, a, r, c)
	case "daystar", "sunbeam", "sweep", "cone", "pike":
		return z.checkHeavy(p, a, r, c)
	default:
		if a.Branch == "remotePulse" {
			return z.checkHeavy(p, a, r, c)
		}
	}
	return ""
}
func (z *sector) fireSystem(p *pilot, a *article, r *systemRun) {
	if !counterRole(a.Role) {
		p.uncover()
	}
	if probeLauncher(a) {
		z.releaseSphere(p, r)
		return
	}
	if a.Role == stabilizerRole {
		p.notice(fmt.Sprintf("稳芯生效 %.1f 秒 · 核心 %d 点，干扰 %d 点", float64(r.Left)*flightStep, p.coreStrength(), p.pointPressure()))
		return
	}
	if a.Role == nullifierRole {
		p.notice(fmt.Sprintf("反拦截生效 · %.1f 秒内下达起跳指令", float64(r.Left)*flightStep))
		return
	}
	p.unmoor()
	p.releaseJump(z.world.now())
	p.castLoose()
	if dropBay(a) {
		z.releaseShot(p, a, r)
		return
	}
	if generator(a) || a.Role == massRole {
		z.energizeField(p, r)
		return
	}
	if ringDevice(a) {
		z.fireRing(p, p.projectedUnit(p.Active, r.Slot, a), r)
		return
	}
	if p.anchored() {
		p.stop()
		activeDrive := p.Rack.Switches.Drive != 0 || p.boostHot
		p.Boost, p.BoostTicks = 0, 0
		p.Rack.Switches.Drive = 0
		p.boostHot = false
		if activeDrive {
			// A cut short pulse must shed the selected propulsor and
			// overheat bonuses just as it would at normal expiry.
			p.setStats()
			p.dirty()
		}
	}
	if p.ewarMuted() && p.emitters != nil {
		for i := range p.emitters {
			b := &p.emitters[i]
			if b.device != nil && !onBoard(b.device) {
				b.stop(p, "旗舰核心正在使用感应通道")
			}
		}
	}
	switch a.Role {
	case linkRole:
		z.fireLink(p, r)
	case "bulkShield", "shieldRelay", "powerRelay":
		z.applySystemRepair(p, a, r)
	case "daystar", "sunbeam", "sweep", "cone", "pike":
		z.launchHeavy(p, a, r)
	case "leapDrive", "leapField":
		if a.Flight.Family == 1533 {
			p.leapCourse()
		}
		r.Delay = r.Left
	case "shelter", "weather":
		z.launchOrder(p, a, r)
	case "bridge", "industryBridge", "cloneLine":
		z.openPortal(p, a, r)
	default:
		if a.Branch == "remotePulse" {
			z.launchHeavy(p, a, r)
		}
		if a.Branch == "commandHead" {
			z.launchOrder(p, a, r)
		}
	}
	p.notice(fmt.Sprintf("%s · 已启动，周期 %.1f 秒", a.Name, float64(r.Length)*flightStep))
}
func (z *sector) advanceSystems(frame uint64, now int64) {
	for _, p := range z.pilots {
		p.advancePulseTemperature()
		k := p.systems
		if k == nil {
			continue
		}
		k.anchor = max(0, k.anchor-1)
		k.snare = max(0, k.snare-1)
		k.wash = max(0, k.wash-1)
		k.arrest = max(0, k.arrest-1)
		k.exhaust = max(0, k.exhaust-1)
		live := k.buffs[:0]
		for _, b := range k.buffs {
			b.Left--
			if b.Left > 0 {
				live = append(live, b)
			}
		}
		k.buffs = live
	}
	// Decrement existing effects for the entire grid before applying
	// impacts. A rider must get the full five seconds of post-jump
	// scrambling regardless of whether the emitter ticks first.
	for _, p := range z.pilots {
		k := p.systems
		if k == nil {
			continue
		}
		for i := range k.slots {
			if p.systems != k {
				break
			}
			r := &k.slots[i]
			if r.ID == 0 {
				continue
			}
			if r.Left == 0 {
				r.Cool--
				if r.Cool <= 0 {
					*r = systemRun{}
				}
				continue
			}
			a := product(r.ID)
			r.Left--
			if (ringDevice(a) || generator(a)) && !r.Cold {
				p.Law.Weapons = max(p.Law.Weapons, now+weaponsSeconds)
			}
			if r.Heated && r.Left == 0 {
				p.thermalStrike(a, i, uint64(r.Key))
			}
			if a.Role == stabilizerRole && r.Left == 0 && !r.Cold && p.pointPressure() > p.coreStrength() {
				p.notice("稳芯结束 · " + p.heldReason())
			}
			if r.Delay > 0 {
				r.Delay--
			}
			if p.systemAt(i) != a || p.Hull <= 0 || p.Docked || !counterRole(a.Role) && (p.crossing() || p.Action == "slip" || p.veiled()) || a.Branch == "millHead" && p.running("core") == nil {
				r.Cold = true
				r.Repeat = false
			}
			if !r.Cold {
				switch a.Role {
				case "towLine":
					z.tickTractor(p, a, r)
				case "bulkPlate", "armorRelay", "hullRelay":
					if r.Left == 0 {
						z.applySystemRepair(p, a, r)
					}
				case "leapDrive", "leapField":
					if r.Left == 0 {
						z.completeLeap(p, a, r, now)
					}
				case "pike", "daystar", "sunbeam", "sweep", "cone":
					z.advanceHeavy(p, a, r, now)
				default:
					if a.Branch == "remotePulse" {
						z.advanceHeavy(p, a, r, now)
					}
				}
			}
			if p.systems != k {
				break
			}
			if r.Left > 0 {
				continue
			}
			p.fresh = true
			if r.Cool > 0 {
				r.Cold = true
				r.Repeat = false
				continue
			}
			finished := *r
			*r = systemRun{}
			if !finished.Repeat || finished.Cold {
				continue
			}
			if finished.source != nil && (z.objects[finished.Target] != finished.source || !z.hasFix(p, finished.source)) {
				continue
			}
			c := Command{Slot: i, Target: finished.Target, Mode: finished.risk, Charge: finished.Charge, Pulse: 2}
			if generator(a) {
				c.Price = p.magazine(i).Units
			}
			if a.Role == linkRole || ringDevice(a) || generator(a) {
				c.Note = finished.mode
			}
			if heavyBattery(a) {
				// A reload takes ammunition out of the hold. Do not reserve
				// the next magazine on a now-protected target or after a
				// safety change. startBattery checks again at commitment.
				if p.magazine(i).Units == 0 {
					risk := z.liability(p, finished.source, now)
					if risk == forbidden || (risk != "" && risk != c.Mode) || !p.Safety.permits(risk) {
						p.notice(a.Name + " 已停机 · 请核对安全等级与交战许可")
						continue
					}
				}
				if p.autoFeed(a, &finished) {
					continue
				}
				ramp := 0
				if a.Role == "tideGun" && !finished.Reloading {
					ramp = min(100, finished.Ramp+1)
				}
				if why := z.startBattery(p, a, c, ramp); why != "" {
					p.notice(a.Name + " 已停机 · " + why)
				}
				continue
			}
			if why := z.igniteSystemClock(p, c, a, finished.carryMS); why != "" {
				p.notice(a.Name + " 已停机 · " + why)
			} else if a.Role == linkRole {
				next := &k.slots[i]
				if next.league == finished.league && next.site == finished.site && next.source == finished.source {
					next.Delay, next.Tuned = 0, true
					if !finished.Tuned {
						z.warnIntrusion(next, now)
						p.notice("校准完成 · 接管链保持连接")
					}
				}
			}
		}
		if p.systems == k && k.idle() {
			p.systems = nil
			p.fresh = true
		}
	}
}

func (z *sector) repairScale(p, q *pilot, a *article) float64 {
	if p == q {
		return 1
	}
	return p.relayScale(&q.ship, a)
}
func (p *pilot) relayScale(e *Entity, a *article) float64 {
	km := 1000 * distance(&p.ship, e)
	best, loss := p.relayBands(a)
	delta := km - best
	if delta <= 0 {
		return 1
	}
	if loss <= 0 || delta > 3*loss {
		return 0
	}
	return math.Pow(.5, (delta/loss)*(delta/loss))
}
func (z *sector) checkRepair(p, q *pilot, a *article, r *systemRun) string {
	local := a.Role == "bulkShield" || a.Role == "bulkPlate"
	if !local {
		if q == nil || q == p || !z.scannable(p, &q.ship) || !z.hasFix(p, &q.ship) {
			return "先锁定另一艘可接受远程支援的舰船"
		}
		if q.noRemote() {
			return "目标当前拒绝外部维修和供电"
		}
		if z.repairScale(p, q, a) <= 0 {
			return "目标超出后勤设备作用范围"
		}
		risk := z.assistanceRisk(p, q, z.world.now())
		if r.risk != risk || !p.Safety.permits(risk) {
			return "远程支援授权或安全等级不符"
		}
		r.source = &q.ship
	}
	if a.Role == "powerRelay" {
		if q.Energy >= 100 {
			return "目标电容已满"
		}
		return ""
	}
	band := shieldBand
	if a.Role == "bulkPlate" || a.Role == "armorRelay" {
		band = armorBand
	}
	if a.Role == "hullRelay" {
		band = frameBand
	}
	if q.condition().missing(band) == 0 {
		return "目标对应防护层完好"
	}
	return ""
}
func (z *sector) applySystemRepair(p *pilot, a *article, r *systemRun) {
	if g := z.battle; g != nil && g.ally != nil && r.source == g.ally {
		g.applyAid(z, p, a, r)
		return
	}
	if r.source != nil && r.source.Kind == "habitat" {
		if _, why := z.fieldCycle(p, a, r, true); why != "" {
			r.Repeat = false
			p.notice(why)
		}
		return
	}
	q := p
	if r.source != nil {
		q = z.players[r.Target]
		if q == nil || r.source != &q.ship || z.checkRepair(p, q, a, r) != "" {
			r.Repeat = false
			return
		}
		now := z.world.now()
		if r.risk != "" {
			z.offense(p, &q.ship, r.risk, now)
		}
		p.Law.Weapons = max(p.Law.Weapons, q.Law.Weapons)
	}
	projection := z.aidEstimate(p, q, a)
	if a.Role == "powerRelay" {
		if projection.Delivered > 0 {
			q.drainSystem(-q.systemGJ(projection.Delivered))
			q.fresh = true
			// A charge pulse is visible at both hulls, but the capacitor
			// level, actual delivery and remaining capacity stay private.
			// Zero HP keeps it out of damage, repairs and bounty totals.
			z.layerImpact(&p.ship, &q.ship, "supply", 0, healthBands{})
		}
		return
	}
	band, _ := relayBand(a.Role)
	n := q.mend(band, projection.Delivered)
	if n <= 0 {
		return
	}
	q.fresh = true
	z.repairEffect(&p.ship, &q.ship, band, n)
	if p != q {
		p.progress("assist", 1)
		z.support(p, q, n)
	}
}
