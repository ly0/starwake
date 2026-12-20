package sim

import "fmt"

// The ship's existing gate receiver and departure tracker have their own
// effects after a handoff. A seat change must not grant either protection.
// The owner receives only a reason and remaining physics steps.
type handover struct {
	Cause string `json:"cause"`
	Left  int    `json:"left"`
}
type changeRecord struct {
	Session handover `json:"session"`
	Until   int64    `json:"until"`
}

func changeName(cause string) string {
	switch cause {
	case "join":
		return "加入舰队"
	case "leave":
		return "离开舰队"
	case "team":
		return "更换舰队"
	case "seat":
		return "变更编队席位"
	case "beacon":
		return "跳跃引擎抵达"
	case "bridge":
		return "跃桥抵达"
	case "swap":
		return "切换本站克隆"
	case "clone":
		return "跨站转存"
	case "mobile":
		return "移动克隆"
	case "medical":
		return "医疗复苏"
	case "loss":
		return "舰船被毁"
	case "pod":
		return "转入太空舱"
	case "board":
		return "载具换乘"
	}
	return ""
}
func (p *pilot) beginHandover(kind string) {
	now := p.grid.world.gateTime()
	// A destroyed ship may have been clearing a gate. A new ten-second
	// interval supersedes that shorter remainder, even in the same step.
	if kind == "loss" || kind == "medical" {
		p.GateWait, p.handoffUntil = 0, 0
	}
	p.Change = handover{kind, handoffTicks}
	p.changeUntil = now + int64(handoffTicks*TickMS)
	p.fresh = true
	p.dirty()
}
func (p *pilot) vehicleHandover(kind string, now int64) {
	p.TransferUntil = now + capsuleTransferSeconds
	p.beginHandover(kind)
}
func (p *pilot) ageHandover(now int64, steps int) {
	if p.Change.Left == 0 {
		return
	}
	p.Change.Left = ticksBefore(p.Change.Left-steps, p.changeUntil, now)
	if p.Change.Left > 0 {
		return
	}
	p.Change = handover{}
	p.changeUntil = 0
	if p.TransferUntil > 0 {
		p.TransferUntil = 0
		p.dirty()
	}
	p.fresh = true
}
func (p *pilot) restoreChange(c changeRecord, now int64) bool {
	if c == (changeRecord{}) {
		// Older profiles date a vehicle transfer to the whole second.
		if p.TransferUntil > 0 && p.TransferUntil <= 1<<52 {
			until := p.TransferUntil * 1000
			if n := ticksBefore(handoffTicks, until, now); n > 0 {
				p.Change = handover{"board", n}
				p.changeUntil = until
			}
		}
		return true
	}
	if c.Until < 1 || c.Until > 1<<52 || c.Session.Left <= 0 || c.Session.Left > handoffTicks || changeName(c.Session.Cause) == "" {
		return false
	}
	p.Change, p.changeUntil = c.Session, c.Until
	p.ageHandover(now, 0)
	return true
}

func (p *pilot) handoffLeft() int {
	if p.GateWait|p.PortClock.Hold|p.Change.Left == 0 {
		return 0
	}
	n := max(p.GateWait, p.PortClock.Hold, p.Change.Left)
	if p.grid == nil || p.grid.world == nil {
		return n
	}
	now := p.grid.world.gateTime()
	return max(ticksBefore(p.GateWait, p.handoffUntil, now),
		ticksBefore(p.PortClock.Hold, p.portUntil, now), ticksBefore(p.Change.Left, p.changeUntil, now))
}
func (p *pilot) changeReason() string {
	n := p.handoffLeft()
	if n == 0 {
		return ""
	}
	name := changeName(p.Change.Cause)
	if name == "" {
		name = "通行"
		if p.PortClock.Hold > 0 {
			name = "泊位"
		}
	}
	return fmt.Sprintf("%s交接中 · %.1f 秒后可再次切换地点、舰队或载具", name, float64(n)*flightStep)
}
func (p *pilot) changeWait() bool {
	if why := p.changeReason(); why != "" {
		p.notice(why)
		return true
	}
	return false
}
func (p *pilot) transferBlocked(c Command) bool {
	if p.GateWait|p.PortClock.Hold|p.Change.Left == 0 {
		return false
	}
	switch c.Op {
	case "shuttle":
		if c.Mode == "cancel" {
			return false
		}
	case "systemClone":
		if c.Mode != "transfer" {
			return false
		}
	case "pilotage":
		if c.Mode != "undock" {
			return false
		}
	case "commandJump":
		if c.Mode != "lead" {
			return false
		}
	case "castoff", "undock", "eject", "boardEmpty", "board", "starter", "leaveShip", "passenger", "jumpDrive", "bridge", "bridgeRide", "sling":
	default:
		return false
	}
	return p.changeWait()
}

// Called under the transport roster lock after capacity and admission
// checks. No session is started for rejected requests or roster refreshes.
func (w *World) ChangeFleet(id, cause string) string {
	switch cause {
	case "join", "team", "leave", "seat":
	default:
		return "请选择有效的舰队操作"
	}
	w.mu.RLock()
	defer w.mu.RUnlock()
	p := w.registry[id]
	if p == nil {
		return "驾驶员已离线"
	}
	z := p.grid
	z.Lock()
	defer z.Unlock()
	if p.hospital != 0 || p.Shuttle.Total > 0 {
		return "请在转运抵达后变更舰队"
	}
	if why := p.changeReason(); why != "" {
		return why
	}
	p.beginHandover(cause)
	return ""
}
