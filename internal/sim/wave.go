package sim

import (
	"fmt"
	"math"
)

// One independent clock per physical middle socket. Effects are rebuilt from
// live sources on the owning grid. A disconnected socket never leaves a
// timer on a victim in another grid. IDs alone cannot identify a respawn.
type waveRack [8]waveRun
type waveRun struct {
	device            *article
	ref               *Entity
	id, risk          string
	serial            int64
	until             uint64
	repeat, cold, hit bool
	power, chance     float64
}

func onBoard(a *article) bool { return a.Role == "resolve" || a.Role == "surge" }

func (p *pilot) waveAt(slot int) *article {
	if slot < 8 || slot >= 16 || p.inCapsule() || p.stats.Equipment == nil {
		return nil
	}
	id := p.Equipment.Instruments[p.Active][slot]
	if id <= 0 {
		return nil
	}
	if a := mounted(id); a != nil && a.Group == "electronic" {
		return a
	}
	return nil
}

func (r *waveRun) quench() {
	if r.until == 0 {
		*r = waveRun{}
		return
	}
	// Dropping the lock stops projection immediately. Reacquiring it
	// cannot grant a second ECM roll inside an already paid cycle.
	r.repeat, r.cold, r.ref, r.hit, r.power, r.chance = false, true, nil, false, 0, 0
}
func (p *pilot) breakBeams(id string) {
	if p.emitters == nil {
		return
	}
	for i := range p.emitters {
		r := &p.emitters[i]
		if r.device != nil && !onBoard(r.device) && (id == "" || id == r.id) {
			r.quench()
		}
	}
}

func (p *pilot) resetSignals() {
	affected := p.field != nil
	p.emitters, p.field, p.Waves = nil, nil, nil
	if affected && !p.inCapsule() {
		p.tuneReach()
	}
}

func waveTarget(e *Entity, a *article) bool {
	if e == nil || e.Immortal {
		return false
	}
	switch e.Kind {
	case "player":
		return true
	case "drone":
		return ratesOf(e.Variant).sensor > 0 && e.Action != "slip" && a.Role != "shear"
	case "pirate", "raider", "warden", "guard", "trader":
		// These NPCs never engage a fold drive. Their flight model,
		// targeting and weapons do accept the applicable projections.
		if a.n("points") != 0 {
			return false
		}
		if e.Kind == "trader" {
			return e.Variant != launchVariant && (a.Role == "web" || a.Role == "illuminate")
		}
		return true
	}
	return false
}

func waveFalloff(a *article, km float64) float64 {
	d := km*1000 - a.Stats["reach"]
	if d <= 1e-6 {
		return 1
	}
	f := a.Stats["falloff"]
	if f <= 0 || d > 2*f+1e-6 {
		return 0
	}
	return math.Exp2(-d * d / (f * f))
}

func (z *sector) orderArray(p *pilot, c Command) {
	if p.Docked || p.crossing() || p.Action == "slip" || p.veiled() || p.Hull <= 0 ||
		c.Origin != z.info.ID+1 || c.Item != z.info.Orbit || c.Ref != p.Equipment.Order {
		p.notice("航区或装配已改变，请重新选择设备")
		return
	}
	a := p.waveAt(c.Slot)
	if a == nil || a.ID != c.Value || c.Pulse < 1 || c.Pulse > 3 {
		p.notice("请核对中槽与电子设备的在线状态")
		return
	}
	var r *waveRun
	if p.emitters != nil {
		r = &p.emitters[c.Slot-8]
	}
	if c.Pulse == 3 {
		if r == nil || r.device != a || r.serial != c.RunID || r.cold {
			return
		}
		if r.until == 0 {
			*r = waveRun{}
			p.notice("已取消待机 · " + a.Name)
		} else {
			r.repeat = false
			p.notice("本轮结束后关闭 · " + a.Name)
		}
		p.fresh = true
		return
	}
	if !onBoard(a) && p.ewarMuted() || a.Role == "surge" && p.anchored() {
		p.notice("旗舰系统运行中，当前无法启动")
		return
	}
	if r != nil && r.device != nil {
		p.notice("中槽正在工作或冷却中")
		return
	}
	if c.RunID != 0 {
		return
	}
	if why := p.unmet(a.Need); why != "" {
		p.notice(why)
		return
	}
	if p.Energy < p.moduleCost(a.n("draw")) {
		p.notice("电容不足 · " + a.Name)
		return
	}
	e := &p.ship
	if onBoard(a) {
		if c.Target != "" || c.Mode != "" {
			return
		}
		if a.Role == "surge" {
			if p.scrambled() {
				p.notice("近距扰频中，微型折跃推进器无法启动")
				return
			}
			if p.BoostTicks > 0 {
				p.notice("请等待当前推进周期结束")
				return
			}
		}
	} else {
		e = z.objects[c.Target]
		if !waveTarget(e, a) || e == &p.ship {
			p.notice("该目标不适用此电子设备")
			return
		}
		now := z.world.now()
		risk := z.liability(p, e, now)
		if risk == forbidden {
			p.notice("该目标受保护或不允许交战")
			return
		}
		if !p.allowRisk(risk) {
			return
		}
		if c.Mode != risk {
			p.notice("交战许可已变更，请重新确认目标")
			return
		}
		if waveFalloff(a, distance(&p.ship, e)/p.waveRangeScale(a)) == 0 {
			p.notice("超出设备作用距离 · " + a.Name)
			return
		}
		if !z.acquire(p, e, false) {
			return
		}
	}
	if p.emitters == nil {
		p.emitters = &waveRack{}
	}
	z.radiating = true
	p.waveSerial++
	p.emitters[c.Slot-8] = waveRun{device: a, ref: e, id: e.ID, risk: c.Mode, serial: p.waveSerial, repeat: c.Pulse == 1}
	p.fresh = true
}

// One draw per paid cycle, salted independently by both endpoints, the
// physical socket and the grid's current frame. The client never chooses
// the probability or supplies a roll.
func waveRoll(source, target string, slot int, frame uint64) float64 {
	x := riftMix(int(frame), slot+379)
	for _, s := range []string{source, target} {
		x = riftMix(int(x), len(s))
		for i := 0; i < len(s); i++ {
			x = riftMix(int(x), int(s[i]))
		}
	}
	return float64(x) / 4294967296
}

func (z *sector) waveStrength(e *Entity) float64 {
	if q := z.players[e.ID]; q != nil {
		return q.sensorStrength()
	}
	switch e.Kind {
	case "drone":
		return max(1., ratesOf(e.Variant).sensor)
	case "warden":
		return 23
	case "guard":
		return 19
	case "raider":
		return 10 + 2*float64(max(0, e.Variant))
	default:
		return 7 + float64(max(0, e.Variant))
	}
}

func (r *waveRun) stop(p *pilot, why string) {
	if why != "" {
		p.notice(why + " · " + r.device.Name)
	}
	r.quench()
	p.fresh = true
}

func (z *sector) pulseArray(p *pilot, i int, r *waveRun, frame uint64, now int64) bool {
	a := r.device
	if a == nil {
		return false
	}
	renew := frame >= r.until
	if renew && r.until > 0 {
		if !r.repeat || r.cold {
			*r = waveRun{}
			p.fresh = true
			return false
		}
		r.until = 0
	}
	if r.cold {
		return false
	}
	if p.waveAt(i+8) != a || p.Hull <= 0 || p.Docked || p.crossing() || p.veiled() || p.Action == "slip" {
		r.stop(p, "")
		return false
	}
	remote := !onBoard(a)
	e := &p.ship
	scale := 1.
	if remote {
		e = z.objects[r.id]
		if e == nil || e != r.ref || !waveTarget(e, a) || !z.scannable(p, e) || !p.canSense(e.ID) {
			r.stop(p, "失去目标")
			return false
		}
		if p.ewarMuted() {
			r.stop(p, "旗舰系统封锁投射")
			return false
		}
		scale = waveFalloff(a, distance(&p.ship, e)/p.waveRangeScale(a))
		if a.Role != "interdict" && a.Role != "shackle" && a.Role != "web" {
			scale *= p.pulseFactor(17)
		}
		if q := z.players[e.ID]; q != nil {
			if a.Role == "jammer" && q.jamShield() {
				r.stop(p, "对方舰体屏蔽电子干扰")
				return false
			}
			if a.Role == "dampen" || a.Role == "shear" || a.Role == "decoy" {
				scale *= q.signalScale(a.Role)
			}
		}
		if scale == 0 {
			r.stop(p, "目标离开作用范围")
			return false
		}
		if !z.hasFix(p, e) {
			if c := p.contactFor(r.id); c != nil && c.ref == e && c.Left > 0 && !c.Waiting && r.until == 0 {
				return false
			}
			r.stop(p, "锁定中断")
			return false
		}
		risk := z.liability(p, e, now)
		if !p.Safety.permits(risk) || risk != "" && risk != r.risk {
			r.stop(p, "交战保护已中断投射")
			return false
		}
	} else if a.Role == "surge" && (p.anchored() || p.scrambled() || p.BoostTicks > 0) {
		r.stop(p, "推进器受限")
		return false
	}
	if renew {
		cost := p.moduleCost(a.n("draw"))
		if p.Energy < cost {
			r.stop(p, "电容不足")
			return false
		}
		if remote && !z.commitAuthorized(p, e, now, r.risk) {
			r.stop(p, "交战授权已撤销")
			return false
		}
		p.Energy -= cost
		r.hit = true
		r.until = frame + uint64(waveSpan(a))
		if a.Role == "jammer" {
			r.chance = min(1., a.Stats["jammer"]*scale/z.waveStrength(e))
			r.hit = waveRoll(p.ID, e.ID, i, frame) < r.chance
			if r.hit {
				p.notice("干扰命中 · " + e.Name)
			} else {
				p.notice("干扰未命中 · " + e.Name)
			}
		}
		p.fresh = true
	}
	if remote {
		// Refresh the weapons hold through the last active tick. Do not
		// charge standing or trigger a new police response on each tick.
		if q := z.players[e.ID]; q != nil {
			p.Law.Weapons = max(p.Law.Weapons, now+weaponsSeconds)
			p.PendingTrace, q.PendingTrace = now+900, now+900
		} else if r.risk != "" {
			p.Law.Weapons = max(p.Law.Weapons, now+weaponsSeconds)
		}
	}
	switch a.Role {
	case "interdict", "shackle":
		r.power = a.Stats["points"]
	case "jammer":
		r.power = 100 * r.chance
	default:
		r.power = a.Stats[a.Role] * scale
	}
	return r.hit
}

func (p *pilot) foldHeld() bool {
	n := p.pointPressure()
	return p.lockedField().count > 0 || p.shiftLocked() || p.fieldEffect("castHold") != nil || n > 0 && n > p.coreStrength()
}
func (p *pilot) scrambled() bool {
	return p.lockedField().brake || p.quenching() || p.systems != nil && p.systems.arrest > 0 || p.field != nil && p.field.scram
}
func (p *pilot) canSense(id string) bool {
	return p.fieldEffect("castBlind") == nil && (p.field == nil || p.jamShield() || p.field.accepts(id))
}
func (p *pilot) sensorStrength() float64 {
	n := math.Sqrt(float64(max(1, p.stats.Receiver.Signature)))
	base := math.Max(6, math.Min(96, 4+n))
	if p.Active >= legacyShips && p.Active < hullCount {
		base = float64(harbors.Sensors[p.Active-legacyShips][1])
	}
	base *= (1 + .025*float64(p.subject(13))) * p.mind.mult("sensor")
	if p.field != nil {
		base *= p.field.defence
	}
	return max(1, base*p.strengthFactor())
}
func (p *pilot) scanResolution() int {
	factor := p.scanFactor()
	if p.field != nil {
		factor *= p.field.lock
	}
	return max(1, int(math.Round(float64(p.stats.Receiver.Resolution)*factor)))
}

func (p *pilot) heldReason() string {
	if hit := p.lockedField(); hit.count > 0 {
		if hit.brake {
			return "聚焦扰断 · 无法跃迁、微跳或使用微型跃迁推进器"
		}
		return "聚焦干扰 · 核心稳定强度无法抵消"
	}
	if p.quenching() {
		return "零点减质器运行中，禁止跃迁和微曲"
	}
	if p.siphoning() {
		return "试剂接入约束中，不能跃迁或使用引线"
	}
	if p.shiftLocked() {
		return "舰载系统或干扰长矛限制跃迁"
	}
	if p.fieldEffect("castHold") != nil {
		return "航线受跃迁干扰脉冲阻断"
	}
	return fmt.Sprintf("折航受阻 · 干扰 %d 点，核心稳定 %d 点", p.pointPressure(), p.coreStrength())
}
