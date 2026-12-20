package sim

import "fmt"

func gateFlight(mode string) (string, int) {
	if mode == "auto" {
		return "auto", gateRouteKM
	}
	return "manual", gateHandKM
}

func gateLegText(mode string, gap float64) string {
	if gap <= gateUseKM+1e-8 {
		return "已进入 2.5 km 通行区 · 正在过门"
	}
	title := "接近星门"
	if mode == "auto" {
		title = "自动导航 · 常规推进"
	}
	return fmt.Sprintf("%s · 距通行区 %.2f km", title, gap-gateUseKM)
}

// Gate range is checked again by the physics step. At 10 km, for example,
// displacement remains continuous even for the single-key jump command.
func (z *sector) continueGate(p *pilot, e *Entity, mode string, dest int) {
	p.holdFire()
	p.course("jump", e.ID)
	p.GateMode, p.dest = mode, dest
	gap := distance(&p.ship, e)
	if p.handoffLeft() > 0 && gap <= gateUseKM {
		p.notice("已进入通行区 · 等待星门放行")
		return
	}
	p.notice(gateLegText(mode, gap))
}

func (z *sector) departGate(p *pilot, e *Entity, c Command) {
	mode, stand := gateFlight(c.Mode)
	if distance(&p.ship, e) < slipMinKM {
		if p.Action == "jump" && p.dest == c.Value && p.Target == e.ID {
			return
		}
		z.continueGate(p, e, mode, c.Value)
		return
	}
	if p.foldHeld() {
		p.notice(p.heldReason())
		return
	}
	if !p.canSlipTo(e) {
		return
	}
	p.holdFire()
	p.course("align", e.ID)
	p.GateMode, p.dest, p.slipStandOff = mode, c.Value, float64(stand)
	p.beginAlignment(separationVector(&p.ship, e), 0)
}

// Adding a jump in flight may not change a launch, its reserved landing,
// or an explicit arrival distance. In particular the reverse link (0) is
// a valid destination: presence of the order is not encoded in the ID.
func (z *sector) queueGate(p *pilot, c Command) {
	id := z.info.ID
	target := gateGrid(id, c.Value)
	valid := c.Origin == id+1 && c.Mode == "" && c.Lane == 0 && c.RangeKM == 0 && target >= 0 && c.Target == gateID(id, c.Value)
	switch {
	case !valid:
	case p.GateMode != "":
		p.notice("已安排过门")
		return
	case p.crossing() && p.voyage.To == target && p.voyage.After == "" && p.Fix == nil && p.Wing == nil && p.launch == nil:
		p.voyage.After, p.voyage.Gate = "jump", c.Value
		p.GateMode = "queued"
	case p.Action == "slip" && p.Target == c.Target && p.slipEnd.Kind == "gate" && z.gateFor(c.Value) != nil:
		p.GateMode, p.dest = "queued", c.Value
	}
	if p.GateMode == "queued" && valid {
		p.notice("已排入过门 · 保留原落点")
		return
	}
	p.notice("仅能在前往该星门时追加过门")
}
