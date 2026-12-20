package sim

import (
	"fmt"
	"hash/fnv"
	"math"
)

// A fitted optical veil and a gate handoff have distinct restrictions and
// clocks. Never reuse the handoff countdown to announce a hidden ship.
type opticalState struct {
	Device     int   `json:"device,omitempty"`
	Since      int64 `json:"since,omitempty"`
	Steady     int64 `json:"steady,omitempty"`
	Reactivate int64 `json:"ready,omitempty"`
	Calibrate  int64 `json:"calibrate,omitempty"`
}

func (p *pilot) veiled() bool { return p.Optics.Device != 0 }
func (p *pilot) masked() bool { return p.receiving() || p.veiled() }
func (p *pilot) covert() bool { return p.veiled() && product(p.Optics.Device).n("concealed") != 0 }
func (p *pilot) shade(power bool) *article {
	for _, k := range p.Equipment.Instruments[p.Active][:8] {
		if k == 0 || power && k < 0 {
			continue
		}
		if a := mounted(k); a != nil && a.Role == "shade" {
			return a
		}
	}
	return nil
}
func (p *pilot) restoreOptics(x opticalState, now int64) bool {
	if x.Reactivate < 0 || x.Calibrate < 0 || x.Reactivate > 1<<52 || x.Calibrate > 1<<52 {
		return false
	}
	if x.Device != 0 {
		a := p.shade(true)
		if a == nil || x.Device != a.ID || p.Docked || p.receiving() || x.Since <= 0 || x.Since > 1<<52 || x.Steady != x.Since+1000*int64(a.n("grace")) || x.Reactivate != 0 || x.Calibrate != 0 {
			return false
		}
		p.lastLook = now / 1000
	} else if x.Since != 0 || x.Steady != 0 {
		return false
	}
	p.Optics = x
	return true
}
func (z *sector) veilChange(p *pilot) {
	p.privateScope, p.dictionary = nil, 0
	p.offGrid.Store(p.masked())
	p.fresh, z.fresh, z.visibilityChanged = true, true, true
}
func (p *pilot) expose(why string, ms int64) {
	if !p.veiled() {
		return
	}
	a := product(p.Optics.Device)
	delay := int64(math.Ceil(float64(a.n("reveal")) * float64(10-p.subject(83)) / 10))
	p.Optics = opticalState{Reactivate: ms + int64(a.n("repeat")), Calibrate: ms + delay}
	p.grid.veilChange(p)
	p.notice(fmt.Sprintf("光隐解除 · %s · 感应器重校 %.1f 秒", why, float64(delay)/1000))
}
func (z *sector) nearSolid(p *pilot) bool {
	if p.crossing() || p.Action == "slip" {
		return false
	}
	for id, e := range z.objects {
		if e == nil || e.ID == p.ID || e.Kind == "" || e.Kind == "probe" || e.MaxHP > 0 && e.HP <= 0 {
			continue
		}
		if u := z.players[id]; u != nil && (u.masked() || u.Docked || u.crossing() || u.Action == "slip") {
			continue
		}
		if distance(&p.ship, e) < 2 {
			return true
		}
	}
	return false
}
func (z *sector) shieldOptics(p *pilot, ms int64) string {
	a := p.shade(true)
	switch {
	case a == nil:
		return "请先在高槽上线光隐装置"
	case p.dockLocked() || p.fittedPike() || p.interruptsCloak():
		return "请先卸下干扰长矛并等待旗舰系统停机"
	case p.Docked || p.receiving() || p.veiled():
		return "须先离港并脱离过门保护"
	case p.survey != nil && p.survey.Queued:
		return "探针待发，取消或完成发射后可以启动光隐"
	case p.Optics.Reactivate > ms:
		return "光隐装置尚在冷却"
	case p.SlingMS > 0 || p.run != nil || p.launch != nil || p.practice != nil || p.Action == "castoff" || p.Action == "dock" || p.Action == "jump" || p.Action == "standby" || p.bound != 0:
		return "请先结束当前航程"
	case (p.crossing() || p.Action == "align" || p.Action == "slip" || p.Action == "spool") && a.n("concealed") == 0:
		return "普通光隐装置无法在跃迁中启动"
	case p.Law.pending(ms / 1000):
		return "执法追缉期间无法匿踪"
	case z.nearSolid(p):
		return "请与其他实体保持至少 2 km"
	}
	for _, u := range z.pilots {
		if u != p && z.hasFix(u, &p.ship) {
			return "已被其他舰船锁定"
		}
	}
	for _, e := range z.objects {
		if e.Target == p.ID && e.Action == "attack" && e.HP > 0 && z.players[e.ID] == nil {
			return "已被驻留单位锁定"
		}
	}
	if p.Action == "mine" || p.Action == "attack" {
		p.stop()
	}
	p.clearSensors()
	p.intakes = intakeTimers{}
	if p.lattice != nil {
		z.world.hub.closeReader(p, ms/1000, true)
	}
	p.Optics = opticalState{Device: a.ID, Since: ms, Steady: ms + 1000*int64(a.n("grace"))}
	p.lastLook = ms / 1000
	z.veilChange(p)
	// A partial acquisition has no right to survive a loss of contact.
	for _, u := range z.pilots {
		if s := u.contactFor(p.ID); s != nil {
			u.release(s)
			u.fresh = true
		}
	}
	p.notice("光隐已启动 · 与实体保持至少 2 km")
	return ""
}
func (z *sector) shadeOrder(p *pilot, c Command) string {
	ms := z.world.gateTime()
	if c.Value == 0 {
		if !p.veiled() {
			return "当前未隐身"
		}
		p.expose("手动", ms)
		return ""
	}
	if c.Value != 1 {
		return "无效的光隐指令"
	}
	return z.shieldOptics(p, ms)
}
func (z *sector) checkOptics(p *pilot) {
	if p.Optics == (opticalState{}) {
		return
	}
	ms := z.world.gateTime()
	if p.veiled() {
		if p.Docked || p.Law.pending(ms/1000) {
			p.expose("受到港务或执法管制", ms)
		} else if z.nearSolid(p) {
			p.expose("接近实体", ms)
		}
		return
	}
	if ms >= p.Optics.Calibrate {
		p.Optics.Calibrate = 0
	}
	if ms >= p.Optics.Reactivate {
		p.Optics.Reactivate = 0
	}
}
func (z *sector) veilBlock(p *pilot, c Command) bool {
	if !p.veiled() || p.screenOrder(c) {
		return false
	}
	switch c.Op {
	case "move", "orbit", "hold", "approach", "stop", "trim", "cruise", "unlock", "cease", "bookmark", "safety", "contact", "guild", "workshop", "duel", "aidCheck", "rename":
		return false
	case "boost", "repair":
		if z.world.gateTime()-p.Optics.Since < 5000 {
			return false
		}
	case "transferOrbit", "returnMark", "slipMark", "slip":
		if p.covert() {
			return false
		}
	}
	p.notice("请先解除光隐")
	return true
}
func (p *pilot) surveyHidden(c Command) bool {
	if !p.veiled() {
		return false
	}
	switch c.Mode {
	case "shade", "save", "recall", "chargeProbes", "unloadProbes", "autoProbes":
		return false
	case "pulse":
		return p.survey == nil || p.survey.Until <= p.grid.world.now() || c.Work == nil || c.Work.Node != p.survey.Probe
	case "shelter":
		return !p.covert() || c.Value != 0
	case "kiosk", "journal", "warp", "planet", "yard", "dispatch", "moonCourse", "moonAim":
		return !p.covert()
	}
	return true
}

// Each observatory has its own phase. Draw once per (pilot, device,
// scheduled pulse), even if several grid frames straddle the same second.
func caughtLight(id string, node, at int64) bool {
	d := fnv.New64a()
	d.Write([]byte(id))
	a := d.Sum64()
	r := riftMix(int(a^a>>32), int(node*120071+at))
	return r%10000 < 4000
}
func (z *sector) inspectWakes(h *clearingHouse, now int64) {
	if z.info.Security >= .5 || z.separate() {
		return
	}
	for _, p := range z.pilots {
		if !p.veiled() || p.lastLook >= now {
			continue
		}
		start := p.lastLook
		p.lastLook = now
		if now*1000 < p.Optics.Steady {
			continue
		}
		for id, x := range h.Yards {
			if x.Realm != z.realm() || x.model().Role != "lens" || !x.built(now) {
				continue
			}
			at := x.Finish + (now-x.Finish)/600*600
			if at <= start || at*1000 < p.Optics.Steady {
				continue
			}
			if caughtLight(p.ID, id, at) {
				p.expose("巡察镜脉冲", now*1000)
				break
			}
		}
	}
}
