package sim

import "fmt"

// A convoy exposes one common integrity pool. A working repairer repairs
// that pool using its own capacitor bill, skill multipliers and range falloff.
// Equipment is checked again on the actual application frame, including
// armour/hull repairers whose effect occurs at the end of a cycle.
func (g *operationGrid) checkAid(z *sector, p *pilot, a *article, r *systemRun) string {
	e, v := g.ally, g.record
	if e == nil || !v.live(z.world.now()) || e.HP <= 0 || r.Target != e.ID || z.objects[e.ID] != e || !z.hasFix(p, e) || p.masked() {
		return "先锁定行动中的友方目标"
	}
	if p.relayScale(e, a) <= 0 {
		return "目标超出后勤设备作用范围"
	}
	if a.Role == "powerRelay" {
		if v.plan().Rule != "charge" {
			return "目标没有开放输电接口"
		}
		if v.Energy >= 100 {
			return "主炮电容已满"
		}
	} else if e.HP >= e.MaxHP {
		return "目标完好，无需维修"
	}
	r.source = e
	return ""
}
func (g *operationGrid) assist(z *sector, p *pilot, band, n int) int {
	return g.relay(z, p, &p.ship, band, n)
}
func (g *operationGrid) relay(z *sector, p *pilot, src *Entity, band, n int) int {
	if !g.record.live(z.world.now()) || p.Hull < 1 || p.inCapsule() || p.crossing() || p.masked() || p.Docked || g.record.Crew[p.ID].Sabotage {
		return 0
	}
	e := g.ally
	if e == nil || e.HP < 1 || n <= 0 {
		return 0
	}
	if band < 0 {
		if g.record.plan().Rule != "charge" {
			return 0
		}
		n = min(n, 100-g.record.Energy)
		if n == 0 {
			return 0
		}
		g.record.Energy += n
		g.contribute(p, n*6, 2)
		z.layerImpact(src, e, "supply", 0, healthBands{})
	} else {
		n = min(n, e.MaxHP-e.HP)
		if n == 0 {
			return 0
		}
		e.HP += n
		g.contribute(p, n, 1)
		z.repairEffect(src, e, band, n)
	}
	p.progress("assist", 1)
	p.fresh = true
	z.fresh = true
	return n
}
func (g *operationGrid) aidEstimate(p *pilot, a *article) aidProjection {
	band, key := relayBand(a.Role)
	if g.ally == nil || key == "" || band < 0 && g.record.plan().Rule != "charge" {
		return aidProjection{}
	}
	x := aidProjection{Range: p.relayScale(g.ally, a)}
	if x.Range <= 0 {
		return x
	}
	x.Delivered = adjusted(int(a.factor(key)), p.transferScale(a)*x.Range)
	x.Applied = min(x.Delivered, g.ally.MaxHP-g.ally.HP)
	if band < 0 {
		x.Applied = min(x.Delivered, (100-g.record.Energy)*10)
	}
	return x
}
func (g *operationGrid) applyAid(z *sector, p *pilot, a *article, r *systemRun) {
	if g.checkAid(z, p, a, r) != "" {
		r.Repeat = false
		return
	}
	band, key := relayBand(a.Role)
	if key == "" {
		r.Repeat = false
		return
	}
	n := g.aidEstimate(p, a).Applied
	// The allied gun's dedicated starting bank stores 1,000 GJ.
	if band < 0 && n > 0 {
		n = (n + 9) / 10
	}
	if g.assist(z, p, band, n) == 0 {
		r.Repeat = false
	}
}

// The cockpit speed is rounded to whole m/s. Use the same unrounded
// velocity and helm state in the private action readout and at dispatch.
func (p *pilot) beaconStopped() bool {
	return p.Action == "idle" && p.velocity.length() <= .001
}
func (g *operationGrid) link(h *clearingHouse, z *sector, p *pilot, now int64) string {
	v := g.record
	if v.Plan != opAnalysis || v.Linked != 0 {
		return "没有可用的连接端口"
	}
	if p.ID != v.Originator {
		return "仅限部署者连接"
	}
	if !beaconPilot(p.Active) {
		return "仅允许无畏舰、航母、超级航母或泰坦连接"
	}
	if v.Start+60 > now {
		return "信标仍在锚定"
	}
	if distance(&p.ship, g.ally) > 2.5 {
		return "请接近至 2,500 m"
	}
	if !p.beaconStopped() {
		return "请停车，等待速度降至 1 m/s 或以下"
	}
	if p.fastening(now) || p.Law.pending(now) || p.run != nil || p.practice != nil || p.launch != nil || p.Manifest != 0 || p.bound != 0 || p.SlingMS != 0 {
		return "请结束当前限制状态"
	}
	if max(now, p.RelayKey.Full)+fullRecovery/3 > now+fullRecovery {
		return "个人连接次数恢复中"
	}
	if h.interference(v.Star) > now {
		return "当前星系信号干扰过强"
	}
	if now+opContactSeconds+opScanSeconds >= v.Limit {
		return "信标剩余时间不足"
	}
	if h.Airwaves == nil {
		h.Airwaves = map[int]fieldStrength{}
	}
	c := h.Airwaves[v.Star]
	c.Drift = max(now, c.Drift) + quietSpan/12
	h.Airwaves[v.Star] = c
	p.RelayKey = fieldAccess{Full: max(now, p.RelayKey.Full) + fullRecovery/3, Fixed: now + opContactSeconds + opReleaseSeconds, Site: v.ID}
	p.rest()
	p.dirty()
	v.Linked, v.LinkPilot, v.LinkHull = now, p.ID, p.Active
	g.contribute(p, 50, 2)
	z.announce("分析信标已连接 · 连接舰固定 300 秒，受到的伤害降低 10%")
	return ""
}
func (g *operationGrid) decode(z *sector, p *pilot, e *Entity, c Command, now int64) string {
	v := g.record
	j := 0
	if e != g.relays[0] {
		j = 1
	}
	if e != g.relays[j] || v.Codes[j] >= 3 || v.Window > 0 {
		return "此发射器当前无需破解"
	}
	if !z.hasFix(p, e) || distance(&p.ship, e) > opControlKM {
		return "请在 6 km 内锁定发射器"
	}
	if c.Pulse != v.Errors*4+v.Codes[j]+1 || c.Lane < 1 || c.Lane > 3 {
		return "频段已更新，按当前信号重试"
	}
	if v.Crew[p.ID].Cool > now {
		return "紧急通道正在冷却"
	}
	m := v.Crew[p.ID]
	m.Cool = now + 1
	v.Crew[p.ID] = m
	if c.Lane != v.commandPulse(j) {
		v.Codes[j] = 0
		v.Errors = min(20000, v.Errors+1)
		if g.counts("light") < 4 {
			g.spawn(z, "light")
		}
		z.announce("接线错误 · 本发射器重置，警卫收到报警")
		return ""
	}
	v.Codes[j]++
	g.contribute(p, 18, 2)
	z.impact(&p.ship, e, "supply", 0)
	if v.Codes[0]+v.Codes[1] == 6 {
		v.Window = 300
		if (surveySite{}).readerModule(p) != nil {
			v.Window = 450
		}
		z.announce(fmt.Sprintf("保护场中断 · %d 秒内摧毁发报舰", v.Window/5))
	} else {
		p.notice(fmt.Sprintf("%s · 已匹配 %d / 3", e.Name, v.Codes[j]))
	}
	return ""
}
func (z *sector) operationAction(h *clearingHouse, p *pilot, c Command, now int64) string {
	g := z.battle
	if g == nil || g.raid == nil || c.Ref != g.record.ID || c.Value != g.record.Plan || !g.record.live(now) {
		return "行动已更新"
	}
	v := g.record
	archive := h.Battles[v.key()]
	if archive == nil || archive.ID != v.ID || !archive.live(now) {
		return "该行动已关闭"
	}
	if p.Hull <= 0 || p.Docked || p.crossing() || p.masked() || p.Action == "slip" || p.Action == "jump" || p.Action == "spool" || p.invulnerable() {
		return "当前舰船状态无法操作"
	}
	e := z.objects[c.Target]
	if e == nil {
		return "目标已离场"
	}
	if c.Mode != "invert" && c.Mode != "inspect" && c.Mode != "load" && c.Mode != "decode" && (e != g.ally || e.HP <= 0) {
		return "请指定仍在场的支援目标"
	}
	if v.Crew[p.ID].Sabotage {
		return "攻击援护对象后不能再使用行动通道"
	}
	switch c.Mode {
	case "invert":
		if why := g.invert(z, p, e, c, now); why != "" {
			return why
		}
	case "inspect":
		if why := g.inspect(z, p, e); why != "" {
			return why
		}
	case "link":
		if why := g.link(h, z, p, now); why != "" {
			return why
		}
	case "repair", "charge":
		if !z.hasFix(p, e) || distance(&p.ship, e) > opControlKM {
			return "请在 6 km 内锁定友方目标"
		}
		if v.Crew[p.ID].Cool > now {
			return "紧急通道正在冷却"
		}
		band, n := frameBand, 120
		if c.Mode == "charge" {
			if v.plan().Rule != "charge" || v.Energy == 100 {
				return "目标不需要供电"
			}
			band, n = -1, 18
		} else if e.HP >= e.MaxHP {
			return "目标完好，无需维修"
		}
		if p.Energy < 14 {
			return "应急通道需要 14% 电容"
		}
		if g.assist(z, p, band, n) <= 0 {
			return "目标状态已更新"
		}
		p.drainSystem(14)
		m := v.Crew[p.ID]
		m.Cool = now + 5
		v.Crew[p.ID] = m
		p.notice("紧急通道已启用 · 消耗 14% 电容")
	case "decode":
		if why := g.decode(z, p, e, c, now); why != "" {
			return why
		}
	case "load":
		found := false
		for j, x := range g.crates {
			if x == e {
				if why := g.collect(z, p, j); why != "" {
					return why
				}
				found = true
				break
			}
		}
		if !found {
			return "请选中行动转运箱"
		}
	case "deliver":
		item, _ := v.freight()
		if item == 0 || v.Picked <= v.Delivered {
			return "请先取得行动货物"
		}
		if distance(&p.ship, e) > 2.5 {
			return "请靠近接收船至 2,500 米"
		}
		n := min(v.Picked-v.Delivered, p.available(item))
		if n <= 0 {
			return "随舰货舱内没有所需货物"
		}
		p.adjust(item, -n)
		v.Delivered += n
		g.contribute(p, n*6, 2)
		p.notice(fmt.Sprintf("已交付 %d m³ 物资", n))
	default:
		return "未知现场指令"
	}
	g.sync(z, now)
	g.store(z, h)
	return ""
}

// Called inside JoinClient, before the new connection is visible to
// commands. Counting only verified seconds prevents a disconnect or server
// restart from being used as a substitute for 240 seconds on the beacon.
func (h *clearingHouse) resumeOperationLink(z *sector, p *pilot, now int64) {
	v := h.Battles[reachKey(z.realm(), z.info.Orbit)]
	if !v.live(now) || !v.plan().combatLink() || v.Linked == 0 || v.Synced >= opContactSeconds || v.LinkPilot != p.ID || v.ID != p.RelayKey.Site || v.LinkHull != p.Active {
		return
	}
	p.RelayKey.Fixed = now + int64(opContactSeconds-v.Synced+opReleaseSeconds)
	p.dirty()
}
