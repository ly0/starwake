package sim

import "fmt"

const opInspectTicks = 20

func (g *operationGrid) convoy(z *sector) {
	v := g.record
	for j := 0; j < 4; j++ {
		v.Serial++
		hull := 208
		n := (v.Wave-1)*4 + j + 1
		call := fmt.Sprintf("过境货船 %02d", n)
		loc := [3]float64{-5.6, (float64(j) - 1.5) * 2.8, float64(j%2)*1.5 - .75}
		if v.Wave == 2 {
			loc[0] *= -1
		}
		g.restoreUnit(z, operationUnit{Slot: v.Serial, Freighter: j + 1, Role: "cargo", Style: 2, Hull: hull, Call: call, HP: 142, Max: 142, Shield: 40, Peak: 40, Rim: (codex.Hulls[hull].RadiusMM + 999) / 1000, Next: 5, XYZ: loc})
	}
}
func (g *operationGrid) protected(e *Entity) bool {
	if e == g.ally {
		return true
	}
	return e != nil && e.Kind == "trader" && g.meta[e].Freighter > 0
}
func (g *operationGrid) inspect(z *sector, p *pilot, e *Entity) string {
	m := g.meta[e]
	if g.record.Plan != opCustoms || m.Role != "cargo" || e.HP <= 0 {
		return "请指定尚未查验的过境货船"
	}
	if !z.hasFix(p, e) || distance(&p.ship, e) > 10 {
		return "请在 10 km 内锁定待检货船"
	}
	if m.ReadBy != "" {
		return "已有驾驶员正在查验这艘船"
	}
	for _, other := range g.raid.units {
		if g.meta[&other.Entity].ReadBy == p.ID {
			return "请先完成当前货船查验"
		}
	}
	if p.Energy < 4 {
		return "查验需要 4% 电容"
	}
	p.drainSystem(4)
	m.ReadBy, m.ReadTicks = p.ID, opInspectTicks
	g.meta[e] = m
	z.impact(&p.ship, e, "scan", 0)
	p.notice("查验开始 · 4 秒内保持锁定和距离")
	return ""
}

// A sealed manifest is never sent to the pilot. The shared ship becomes
// hostile only once the ordered scan completes. Its position, identity,
// damage and locks survive that change.
func (g *operationGrid) inspectStep(z *sector, u *npc, m operationUnit) {
	e := &u.Entity
	if m.ReadTicks <= 0 {
		return
	}
	p := z.players[m.ReadBy]
	if p == nil || p.inCapsule() || p.masked() || p.crossing() || !z.hasFix(p, e) || distance(&p.ship, e) > 10 || g.record.Crew[p.ID].Sabotage {
		if p != nil {
			p.notice("查验中止 · 失去锁定或超出距离")
		}
		m.ReadBy, m.ReadTicks = "", 0
		g.meta[e] = m
		return
	}
	m.ReadTicks--
	if m.ReadTicks != 0 {
		g.meta[e] = m
		return
	}
	m.ReadBy = ""
	v := g.record
	v.MissionWork.Cleared++
	g.contribute(p, 24, 2)
	wanted := int(riftMix(v.Star+v.Wave*13, int(v.ID))%4) + 1
	if m.Freighter == wanted {
		m.Role = "wanted"
		m.Call = fmt.Sprintf("缉私通缉 · 燃芯货船 %02d", 4*(v.Wave-1)+m.Freighter)
		e.Kind, e.Name = "raider", m.Call
		z.announce(e.Name + " · 已确认违禁物，准许拦截")
		g.spawn(z, "light")
		if v.Wave == 2 {
			g.spawn(z, "snare")
		}
	} else {
		m.Role = "clear"
		m.Call = fmt.Sprintf("准予放行 · 货船 %02d", 4*(v.Wave-1)+m.Freighter)
		e.Name = m.Call
		p.notice(e.Name + " · 申报货物与实载一致")
	}
	g.meta[e] = m
	z.fresh, z.visibilityChanged = true, true
}
func (g *operationGrid) transit(z *sector, u *npc, m operationUnit) {
	sign := 1.
	// Departure heading is tied to the convoy of origin, including
	// vessels still leaving as the next convoy crosses the boundary.
	if m.Slot > 4 {
		sign = -1
	}
	speed := 132.
	switch m.Role {
	case "cargo":
		g.inspectStep(z, u, m)
	case "wanted":
		speed = 280
	case "clear":
		speed = 435
	}
	u.Action, u.Target = "move", ""
	z.follow(u, &Entity{X: sign * 27, Y: u.home.Y, Z: u.home.Z}, npcDrive(u.Class, speed), 0)
	if sign*u.X < 18 {
		return
	}
	if m.Role != "clear" {
		g.record.Trigger |= opRunnerLost
		return
	}
	u.HP = 0
	delete(z.objects, u.ID)
	for _, p := range z.pilots {
		p.cease(u.ID)
	}
	z.fresh, z.visibilityChanged = true, true
}
func (g *operationGrid) expiredCargo(z *sector) {
	// Called only on the loss of a protected customs ship.
	g.record.Trigger |= opCivilianDown
	z.announce("海关通报 · 受保护的过境船被摧毁")
}
