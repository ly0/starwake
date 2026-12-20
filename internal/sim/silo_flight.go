package sim

import "fmt"

type siphonLock struct {
	Port     int64 `json:"port,omitempty"`
	Until    int64 `json:"until,omitempty"`
	Capable  bool  `json:"capable,omitempty"`
	Friendly bool  `json:"friendly,omitempty"`
}

func raidVessel(id int) bool {
	if id < 0 || id >= hullCount {
		return false
	}
	switch codex.Hulls[id].Line {
	case "HA", "BR", "DT", "AR",
		"CL", "CA", "LL", "HX", "RE", "MX", "IC",
		"BC", "BA", "CO", "BN", "BS", "BL", "BH", "NV", "MR", "BO", "PX",
		"DN", "ND", "XD", "LC", "CV", "CC", "FA", "FX", "SC", "XC", "TT", "XT":
		return true
	}
	return id == 6 || id == 7
}

func (p *pilot) siphoning() bool {
	return p.tapped != 0 || p.ReleaseSilo > 0 && p.grid != nil && p.ReleaseSilo > p.grid.world.now()
}
func (p *pilot) theftBlock(op string) bool {
	if !p.siphoning() {
		return false
	}
	switch op {
	case "slip", "slipMark", "returnMark", "arrivalOrbit", "transferOrbit", "spool", "standby", "jump", "dock", "eject", "boardEmpty", "shuttle", "passenger", "cloak", "veil", "joinTrial", "lightRun":
		p.notice("试剂接入约束中，不能跃迁、过门、隐形、离舰或停靠")
		return true
	}
	return false
}

// The collector boom sits beside the parent, never in the docking volume.
// Keep its own target, shield and signature independent from the host.
func (x *stead) siloPoint() axis3 {
	v := axis3{x.Pad[0], x.Pad[1], x.Pad[2]}
	side := 1.0
	if v.x > 0 {
		side = -1
	}
	v.x += side * 5.4
	v.y += .48
	return v
}
func (z *sector) exposeSilo(a *yardActor, x *stead, now int64) {
	if !x.collects() || !x.built(now) {
		return
	}
	if a.silo == nil {
		loc := x.siloPoint()
		a.silo = &Entity{ID: siloID(x.ID), Kind: "silo", Name: "试剂仓 · " + x.Title, Variant: planetFlux(x.Realm, x.Planet).Material,
			X: loc.x, Y: loc.y, Z: loc.z, HP: siloShield, MaxHP: siloShield, RimM: siloRadiusM}
		z.coldStore = a.silo
		z.objects[a.silo.ID] = a.silo
		z.fresh = true
	}
	e := a.silo
	was := e.Immortal
	e.Principal = x.Owner
	e.Silo = z.world.hub.siloCard(x, "", true, now)
	e.Immortal = now < e.Silo.Open || now >= e.Silo.Close
	e.Shield = e.Silo.Shield
	switch {
	case e.Immortal:
		e.Badge = "封存"
	case e.Silo.Beam != nil:
		e.Badge = "试剂接入中"
	case e.Shield < siloShield/10:
		e.Badge = "可接入"
	default:
		e.Badge = "余量仓开放"
	}
	if e.Immortal != was {
		z.fresh = true
	}
}
func (z *sector) siloInfo(p *pilot, now int64) (out siphonLock) {
	if p.ReleaseSilo > now {
		out.Until = p.ReleaseSilo
	}
	out.Port = p.tapped
	if e := z.coldStore; e != nil && e.Silo != nil {
		out.Capable = raidVessel(p.Active) && !p.inCapsule()
		h := &z.world.hub
		h.Lock()
		if x := h.Yards[e.Silo.Port]; x != nil {
			out.Friendly = x.reagents(h, p.ID)
		}
		h.Unlock()
	}
	return
}
func (z *sector) strikeSilo(p *pilot, e *Entity, n int, source *Entity, label string) {
	if p != nil {
		p.Combat.Last = 0
	}
	if n <= 0 || e.Silo == nil {
		return
	}
	h, now := &z.world.hub, z.world.now()
	h.Lock()
	defer h.Unlock()
	a := z.posts[e.Silo.Port]
	if a == nil || a.silo != e {
		return
	}
	raw := h.yard(a.id, now)
	if raw == nil || !raw.Silo.live(now) || !raw.built(now) || raw.Silo.Damage >= siloShield {
		z.impact(source, e, "limit", 0)
		if p != nil {
			p.stopAt(e.ID)
		}
		return
	}
	prev := siloShield - raw.Silo.Damage
	loss := min(prev, n)
	x := raw.clone()
	x.Silo.Damage += loss
	h.publishYard(x)
	z.exposeSilo(a, x, now)
	z.layerImpact(source, e, label, loss, healthBands{loss})
	if p != nil {
		p.Combat.Last = loss
	}
	if prev >= siloShield/10 && e.Shield < siloShield/10 {
		z.announce(x.Title + " · 试剂仓护盾低于 10%，已可接入")
	}
	if e.Shield == 0 {
		for _, u := range z.pilots {
			u.stopAt(e.ID)
		}
	}
}

func (z *sector) theftOrder(p *pilot, c Command) {
	now, h := z.world.now(), &z.world.hub
	h.Lock()
	defer h.Unlock()
	if c.Mode == "break" {
		if p.tapped != 0 && c.Ref == p.tapped && siloID(c.Ref) == c.Target {
			z.endTheft(h, p, now, "已主动断开")
		}
		return
	}
	a := z.posts[c.Ref]
	if c.Mode != "start" || a == nil || a.silo == nil || a.silo.ID != c.Target || c.Item != p.Active || c.Origin != z.info.ID+1 {
		p.notice("请在当前航区重新选择试剂仓")
		return
	}
	x := h.yard(a.id, now)
	switch {
	case x == nil || !x.collects() || !x.built(now) || !x.Silo.live(now) || c.RunID != x.Silo.Open:
		p.notice("试剂仓当前不在开放期")
	case h.thefts[x.ID] != nil:
		p.notice("已有舰船接入此试剂仓")
	case p.inCapsule() || !raidVessel(p.Active):
		p.notice("需巡洋级以上作战舰或合资格运输舰")
	case p.siphoning() || p.dockLocked() || p.shiftLocked() || p.fastening(now) || p.running("leapField") != nil:
		p.notice("请先解除已有接入或机动约束")
	case p.Hull <= 0 || p.Docked || p.masked() || p.Action == "slip" || p.Action == "spool" || p.Action == "jump" || p.crossing() || p.TransferUntil > now || p.launch != nil || p.SlingMS != 0:
		p.notice("当前舰船状态不能接入")
	case x.Silo.Damage <= siloShield*9/10:
		p.notice("先把试剂仓局部护盾打到 10% 以下")
	case distance(&p.ship, a.silo) > siloRange:
		p.notice("请靠近试剂仓至 30 km 内")
	case x.Surplus == 0:
		p.notice("余量仓为空")
	default:
		friendly := x.reagents(h, p.ID)
		length := int64(siloLink)
		if friendly {
			length /= 2
		}
		if int64(c.Value) != length {
			p.notice("接入耗时已变，请重新核对授权")
			return
		}
		if now+length >= x.Silo.closes() {
			p.notice("本次开放的剩余时间不足以完成接入")
			return
		}
		if h.thefts == nil {
			h.thefts = map[int64]*raidBeam{}
		}
		run := &raidBeam{Pilot: p.ID, Start: now, End: now + length, Friendly: friendly}
		h.thefts[x.ID] = run
		p.tapped = x.ID
		p.ReleaseSilo = now + siloExit
		p.castLoose()
		p.velocityAt(p.velocity.clipped(1))
		p.notice(fmt.Sprintf("试剂仓已接入 · 保持 30 km 内 %d 分钟", length/60))
		hops := 0
		if friendly {
			hops = 2
		}
		h.raiseAlarm(x, run, hops, now)
		z.exposeSilo(a, x, now)
		z.fresh, p.fresh = true, true
	}
}

func (z *sector) endTheft(h *clearingHouse, p *pilot, now int64, reason string) {
	id := p.tapped
	if id == 0 {
		return
	}
	if run := h.thefts[id]; run != nil && run.Pilot == p.ID {
		delete(h.thefts, id)
	}
	p.tapped = 0
	if reason != "" {
		p.ReleaseSilo = now + siloExit
		p.notice("试剂仓 · " + reason + "，机动约束剩余 120 秒")
	} else {
		p.ReleaseSilo = 0
	}
	if a := z.posts[id]; a != nil {
		if x := h.Yards[id]; x != nil {
			z.exposeSilo(a, x, now)
		}
	}
	z.fresh, p.fresh = true, true
}
func (z *sector) interruptTheft(p *pilot, now int64) {
	if p.tapped == 0 {
		return
	}
	h := &z.world.hub
	h.Lock()
	z.endTheft(h, p, now, "连接中断")
	h.Unlock()
}

func (z *sector) runTheft(p *pilot, now int64) {
	if p.tapped == 0 {
		if p.ReleaseSilo > 0 && p.ReleaseSilo <= now {
			p.ReleaseSilo = 0
			p.fresh = true
		}
		return
	}
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	a := z.posts[p.tapped]
	run := h.thefts[p.tapped]
	x := h.Yards[p.tapped]
	if a == nil || a.silo == nil || run == nil || run.Pilot != p.ID || x == nil || !x.built(now) || !x.Silo.live(now) || run.Start < x.Silo.Open || p.inCapsule() || p.Hull <= 0 || p.masked() || p.Docked || p.crossing() || !raidVessel(p.Active) {
		z.endTheft(h, p, now, "连接失效")
		return
	}
	if distance(&p.ship, a.silo) > siloRange {
		z.endTheft(h, p, now, "超出 30 km")
		return
	}
	if run.Friendly && !x.reagents(h, p.ID) {
		z.endTheft(h, p, now, "试剂授权已撤销")
		return
	}
	p.ReleaseSilo = now + siloExit
	if run.sent < 1 && now >= run.Start+120 {
		h.raiseAlarm(x, run, 1, now)
	}
	if run.sent < 2 && now >= run.Start+300 {
		h.raiseAlarm(x, run, 2, now)
	}
	if now < run.End {
		return
	}
	x = h.yard(x.ID, now)
	if x.Surplus <= 0 || !x.Silo.live(now) {
		z.endTheft(h, p, now, "余量仓已关闭")
		return
	}
	after := x.clone()
	f := planetFlux(x.Realm, x.Planet)
	n := after.Surplus
	after.Surplus = 0
	after.Silo = x.drawWindow(now)
	h.publishYard(after)
	z.dropReagents(h, x, p.ID, n, now)
	z.endTheft(h, p, now, "")
	z.announce(fmt.Sprintf("%s · %s × %d 已落入试剂货柜", x.Title, product(f.Material).Name, n))
	if g := h.Network.Charters[x.Corporation]; g != nil {
		g.note(now, x.Realm, fmt.Sprintf("余量仓已开启 · %s · %d 件", x.Title, n), 0)
		z.world.bulletin(g)
	}
}
