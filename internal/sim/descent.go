package sim

import (
	"encoding/json"
	"math"
)

// The survey service operates a local, teleoperated fusion lander. The
// pilot's interstellar hull remains in the shared, targetable orbit. The
// remote is not a hull in inventory, an escape pod or a new jump drive.
func (p *pilot) flightHeld() bool {
	if p.nearFlight == nil {
		return false
	}
	p.notice("登陆舰遥控中 · 请先返舰")
	p.fresh = true
	return true
}
func (p *pilot) endFlight(why string) {
	if p.nearFlight == nil {
		return
	}
	p.nearFlight = nil
	p.Descent = nil
	p.notice(why)
	p.fresh = true
	if p.grid != nil {
		p.grid.fresh = true
	}
}
func (z *sector) launchProblem(p *pilot, now int64) string {
	switch {
	case p.nearFlight != nil:
		return "已接入登陆舰"
	case p.Docked || p.hospital != 0 || p.inCapsule():
		return "请驾驶完整舰船到达天体轨道"
	case p.receiving() || p.veiled() || p.crossing() || p.Action != "idle" || p.SlingMS != 0 || p.Shuttle.Total > 0 || p.PodDeadline != 0:
		return "请先解除隐形并结束航行或自毁程序"
	case p.poweredTicks() > 0:
		return "请先结束母舰的推进增强循环"
	case p.handoffLeft() > 0 || p.TransferUntil > now || p.fastening(now) || p.shiftLocked() || p.foldHeld():
		return "母舰交接或系统锁止中"
	case p.Combat.Jam > 0 || p.regenDelay > 0 || p.PendingTrace > now || p.Law.Weapons > now || p.Law.Intercept > 0 || p.escortGuard != nil && p.escortGuard.Flag == "police" || p.Law.Criminal > now && z.info.Security >= .5:
		return "母舰处于交战、干扰或执法追缉中"
	case p.Sensors.Extracting || p.Sensors.Fire != "" || p.Sensors.Link != "" || p.Fire != "" || p.Combat.Flying > 0 || p.Combat.Returning > 0 || len(p.air) > 0 || p.winglets != nil || p.launch != nil || p.service.mask != 0:
		return "请停止作业、召回在外机体并解除舰船服务"
	case p.practice != nil || p.racing() || p.run != nil || p.tapped != 0 || p.ReleaseSilo != 0 || p.lattice != nil:
		return "请先结束母舰当前作业"
	}
	return ""
}
func (z *sector) landingZone(p *pilot, c Command) (*descentChart, string) {
	if c.Origin != p.sector+1 || c.Item != z.info.Orbit {
		return nil, "母舰已离开该轨道"
	}
	b, ok := bodyOrbit(p.sector, c.Item)
	if !ok {
		return nil, "请先跃迁到行星或卫星的临空轨道"
	}
	if b.Index == 0 {
		return nil, "恒星轨道不可部署登陆舰"
	}
	// The sector owner prepares its immutable watercourses once for all
	// pilots. Archive lookups only need the lightweight orbital survey.
	if z.flightMap == nil || z.flightMap.Body != b.Index || z.flightMap.Realm != b.Realm {
		z.flightMap = flightChart(b)
		z.flightMap.Terminal = freightTerminal(z.flightMap)
	}
	if e := p.nearFlight; e != nil && e.world != nil && e.world.key() == z.flightMap.key() {
		return e.world, ""
	}
	return z.approachChart(z.flightMap, p.ID, z.world.now()), ""
}
func (z *sector) newDescent(p *pilot, c *descentChart, save *flightSave, now int64) {
	if z.biota == nil && c.speciesSet() != 0 {
		z.biota = seedBiosphere(c)
	}
	e := &nearFlight{world: c}
	p.nearFlight = e
	p.convoyAccept = nil
	p.stop()
	p.clearSensors()
	e.Ref = int64(z.world.launchSeq.Add(1))
	e.Sector, e.Way = c.Sector, c.Way
	e.At, e.Height = c.Home, c.Start
	_, e.Yaw = c.Home.fix(c.Samples[0].At, c.Radius)
	if !c.solid() {
		e.Target = signalSlot
	}
	e.Seen = p.atlas[c.key()]
	if save == nil {
		e.leg("depart", c.Home, floatOrbit, 30)
		e.say("脱离母舰 · 本地短距航行")
	} else {
		e.At, e.Yaw, e.Heat, e.Target, e.Mark = save.At, save.Yaw, save.Heat, save.Target, save.Mark
		e.Hot = e.Heat >= 100
		e.Height = save.Height
		// A new pier could have gone up around a disconnected pilot.
		if c.terminalHit(e.At, e.Height, e.At, e.Height) {
			e.At = c.Sites[0].At
			e.Height = c.Sites[0].H + 148
		}
		// Never replay a held key or a half-completed scan, and never jump
		// a new ship onto another pilot's legs during a reconnect.
		if !c.solid() || e.Height > 13000 {
			e.Height = floatOrbit
			e.stage("orbit")
		} else {
			e.stage("air")
			e.Tilt = 1
			z.landingRadio(e)
			if save.Landed && e.Surface.Block == "" && math.Abs(e.Skids) < .55 {
				e.stage("ground")
				e.Gear = 1
				e.Height = e.Surface.Level + footHeight
				e.Pitch, e.Bank = e.Surface.Pitch, e.Surface.Roll
			} else {
				e.Height = max(e.Height, e.Surface.Ceiling+footHeight+26)
			}
		}
		e.say("遥控恢复 · 已清除旧输入")
	}
	p.addField(e, e.Seen, now)
	e.Seen = p.atlas[c.key()]
	e.guide(z.biota)
	z.landingRadio(e)
	e.nextSignal(z.biota)
	z.fresh, p.fresh = true, true
}
func (z *sector) resumeDescent(p *pilot, s *flightSave, now int64) {
	if s == nil {
		return
	}
	c, why := z.landingZone(p, Command{Origin: p.sector + 1, Item: z.info.Orbit})
	if why != "" || c.key() != s.Key || z.launchProblem(p, now) != "" {
		p.notice("母舰状态已变更 · 考察记录已保留")
		return
	}
	z.newDescent(p, c, s, now)
}

func (z *sector) landingCommand(p *pilot, c Command, now int64) []byte {
	if c.Mode == "directory" {
		v, _ := json.Marshal(p.fieldDirectory(c.Value))
		return v
	}
	e := p.nearFlight
	problem := ""
	if c.Mode == "read" || c.Mode == "launch" {
		field, msg := z.landingZone(p, c)
		switch {
		case msg != "":
			problem = msg
		case c.Mode == "read":
			held := ""
			if e == nil {
				held = z.launchProblem(p, now)
			}
			answer, _ := json.Marshal(map[string]any{"type": "descentChart", "weatherMS": z.world.millis(), "chart": field, "log": p.atlas[field.key()], "supplies": field.tray(), "grants": field.grants(), "available": field.surveySet(), "held": held})
			return answer
		case c.Slot == markSlot && !field.hasBuilding(globePoint{c.X, c.Y}):
			problem = "设施位置已变更 · 请刷新航图"
		case c.Slot < 0 || c.Slot >= coreSlot && c.Slot != markSlot || c.Pulse < 0 || c.Pulse > 2 ||
			!field.solid() && c.Slot > 0 && c.Slot < signalSlot:
			problem = "初始航线无效"
		case c.Lane != 0 && (field.monument(c.Lane) == nil || c.Pulse == 0 || c.Slot != (c.Lane-1)/3),
			c.Pulse == 2 && len(field.series(c.Lane)) < 2:
			problem = "巨构航线无效，请刷新航图"
		case c.Value != p.Active || c.Note != "acceptRisk":
			problem = "请重新核对母舰和出动风险"
		default:
			problem = z.launchProblem(p, now)
			if problem == "" {
				z.newDescent(p, field, nil, now)
				if c.Slot == markSlot {
					p.nearFlight.Mark = globePoint{c.X, c.Y}
				}
				if c.Slot != 0 {
					p.nearFlight.Target = c.Slot
				}
				p.nearFlight.Vista = c.Lane
				if c.Pulse == 2 {
					p.nearFlight.Series = field.series(c.Lane)
				}
				p.nearFlight.Auto = c.Pulse != 0
				p.nearFlight.guide(z.biota)
			}
		}
	} else if e != nil && e.Ref == c.Ref && p.sector+1 == c.Origin && z.info.Orbit == c.Item {
		if c.Mode == "evac" && z.ringThreat(p, now) != nil {
			p.endFlight("中断遥控 · 请立即驾驶母舰撤离临空轨道")
			return nil
		}
		if c.Mode == "gear" {
			z.syncStations(p, e, now)
		}
		problem = z.groundOrder(e, c)
		if problem != "" {
			e.say(problem)
		}
		if c.Mode != "input" {
			p.fresh, z.fresh = true, true
		}
		return nil
	} else if c.Mode != "input" {
		problem = "登陆舰连接已变化"
	}
	if problem != "" {
		response, _ := json.Marshal(map[string]any{"type": "descentDenied", "message": problem})
		return response
	}
	return nil
}

func (e *nearFlight) stable() bool {
	return e.Phase == "ground" || e.Phase == "air" || e.Phase == "orbit"
}
func (z *sector) groundOrder(e *nearFlight, c Command) string {
	switch c.Mode {
	case "input":
		if c.Value < 0 || c.Value >= inputMax {
			return ""
		}
		if e.Phase == "ground" && c.Value&(advanceBit|raiseBit) != 0 {
			e.clearOrders()
			e.liftOff()
		}
		if e.Phase == "orbit" || e.Phase == "air" {
			e.controls(c.Value)
		}
		return ""
	case "return":
		if e.Recall || e.Phase == "board" {
			return ""
		}
		e.clearOrders()
		e.Recall = true
		if e.Phase == "depart" || e.Phase == "coast" || e.Phase == "orbit" {
			if e.Height > floatOrbit {
				e.leg("board", e.world.Home, e.world.Start, 24)
			} else {
				e.orbitalRoute()
			}
		} else {
			e.rise()
		}
		e.say("返舰指令确认 · 升轨后交接考察成果")
		return ""
	case "orbit":
		if e.Phase == "orbit" {
			return "已在停泊轨道"
		}
		if e.Phase == "depart" || e.Phase == "board" {
			return "母舰交接中"
		}
		e.clearOrders()
		if e.Phase == "coast" {
			e.stage("orbit")
		} else {
			e.rise()
		}
		return ""
	case "brake":
		if e.Phase == "depart" || e.Phase == "board" {
			return "母舰交接中"
		}
		e.armBrake()
		switch e.Phase {
		case "coast":
			e.stage("orbit")
		case "entry", "climb":
			if e.Height > 8100 {
				e.rise()
				e.say("中止进近 · 返回停泊轨道")
			} else {
				e.stage("air")
				e.Tilt = 1
			}
		}
		return ""
	}
	if !e.stable() {
		return "飞行程序执行中 · X 中止"
	}
	switch c.Mode {
	case "select", "point":
		if c.Mode == "point" {
			q := globePoint{c.X, c.Y}
			if !q.good() || !e.world.solid() {
				return "坐标无效或没有地表"
			}
			e.Mark = q
			c.Value = markSlot
		}
		if _, ok := e.target(c.Value, z.biota); !ok {
			return "该地点不可用"
		}
		e.stopCircuit()
		e.Auto = false
		e.Target = c.Value
		e.guide(z.biota)
		e.nextSignal(z.biota)
		e.say("导航目标已变更 · R 引导")
	case "native":
		if z.biota == nil {
			return "这里没有已知活动生物"
		}
		nearest, chosen := math.Inf(1), -1
		for slot := trackSlot; slot < fieldSlot; slot++ {
			if e.Seen.Seen&(1<<(slot-signalSlot)) != 0 {
				continue
			}
			if v, ok := e.target(slot, z.biota); ok {
				if d, _ := e.At.fix(v.At, e.world.Radius); d < nearest {
					nearest, chosen = d, slot
				}
			}
		}
		if chosen < 0 {
			return "本地物种已经全部收录"
		}
		e.stopCircuit()
		e.Auto = false
		e.Target = chosen
		e.guide(z.biota)
		e.nextSignal(z.biota)
		e.say("已指向最近的未收录物种")
	case "gear":
		if e.Phase == "ground" {
			e.clearOrders()
			e.liftOff()
			return ""
		}
		if e.Phase != "air" {
			return "请进入低空"
		}
		z.landingRadio(e)
		if e.Risk != "" {
			return "拒绝着陆 · " + e.Risk
		}
		e.clearOrders()
		e.leg("settle", e.At, e.Surface.Level+footHeight, max(16, int(math.Ceil(max(0., e.Skids)*.175))))
		e.say("净空确认 · 放下起落架")
	case "visit":
		return e.visit(c.Value)
	case "circuit":
		return e.beginCircuit()
	case "course":
		if e.Auto {
			e.armBrake()
			return ""
		}
		e.clearOrders()
		e.guide(z.biota)
		e.Auto = true
		e.plot()
		if e.Auto {
			e.say("航线已接通 · X 解除")
		}
	case "direct":
		if !e.world.solid() {
			return "没有连续固体地表"
		}
		if e.Phase != "orbit" {
			return "请在停泊轨道选择直接进入"
		}
		e.clearOrders()
		e.selectEntry(e.At)
		e.say("沿当前星下点进入 · X 中止")
	case "scan":
		return e.beginScan(z.biota)
	default:
		return "未知的登陆舰指令"
	}
	return ""
}

func (z *sector) landingTick(p *pilot, frame uint64) {
	e := p.nearFlight
	if e == nil {
		return
	}
	if p.grid != z || p.sector != e.Sector || z.info.Orbit != e.Way || p.Docked || p.inCapsule() || p.Action != "idle" || p.masked() || p.Combat.Jam > 0 {
		p.endFlight("母舰状态改变 · 遥控中断")
		return
	}
	if z.biota != nil {
		z.biota.advance(z, frame)
	}
	e.Tick++
	e.infoFor--
	if e.infoFor <= 0 {
		e.Message = ""
	}
	e.guide(z.biota)
	now := z.world.now()
	if e.Tick%5 == 0 || e.Phase == "settle" {
		z.syncStations(p, e, now)
	}
	switch e.Phase {
	case "air", "orbit":
		if !e.circuitTick() {
			e.pilotage()
		}
	case "ground":
		e.manualBoost(0, e.world.Air)
	default:
		if e.Phase == "settle" && z.fieldBusy(e) {
			e.armBrake()
			e.say("着陆区被占用 · 自动复飞")
			e.liftOff()
		}
		e.flyLeg(p, now)
		if p.nearFlight == nil {
			return
		}
	}
	e.guide(z.biota)
	z.landingRadio(e)
	e.scanTick(p, z.biota, now)
	z.fresh, p.fresh = true, true
}
