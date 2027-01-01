package sim

import "strconv"

func clamp(x, a, b int) int { return min(max(x, a), b) }

func (p *pilot) notice(msg string) {
	if len(p.notices) < 8 {
		p.notices = append(p.notices, msg)
	}
}

// Changing course cancels any uncommitted alignment and its progress.
func (p *pilot) course(action, target string) {
	if action != "idle" && action != "castoff" && p.PortClock.Guard > 0 {
		p.uncover()
	}
	if p.PodDeadline != 0 && interruptsDestruct(action) {
		p.cancelDestruction()
	}
	if action == "slip" || action == "cross" {
		p.Emergence = nil
		p.clearSensors()
	} else {
		p.GateMode = ""
	}
	if action != "mine" || p.Target != target {
		p.Sensors.Extracting = false
		p.Mining, p.miningTTL = miningCycle{}, 0
	}
	if action != "slip" {
		p.slipEnd = Entity{}
		p.slipStandOff = 0
		p.slipDock = 0
	}
	if !assisted(action) || !assisted(p.Action) || (p.Action != action || p.Target != target) && (p.velocity == (axis3{}) || p.guide.phase >= 1) {
		p.guide = thrustRamp{}
	}
	if assisted(action) {
		p.throttle = p.setting()
	} else {
		p.throttle = 0
	}
	p.Helm = helmReading{}
	p.departure = departureTrack{}
	p.hoistRun = false
	p.landing, p.DockEntry, p.withdrawn = landingStart{}, nil, nil
	p.demand = axis3{}
	p.trackNets(action)
	p.Action, p.Target = action, target
	p.alongside = action == "dock" && p.velocity == (axis3{})
	p.approachSet = false
	p.formation = formationRef{}
	p.burn = manoeuvre{}
	p.pass = localPass{}
	p.blockedCount = 0
	p.orbitNormal, p.orbitLift = axis3{}, 0
	p.turn = steering{}
	p.Alignment = nil
	p.Lane = 0
	p.Fix, p.Drop, p.Inbound = nil, nil, nil
	p.bound, p.Wing = 0, nil
	p.wingChoice, p.wingNumber = WingPlan{}, 0
	p.sensingStar = 0
	p.Phase, p.slipTicks = 0, 0
	p.TaskTime, p.Sync, p.Signal, p.calibrate, p.OrbitKM = 0, 0, 0, 0, 0
}

func (p *pilot) stop() {
	p.course("idle", "")
}

func (z *sector) isNeighbor(id int) bool {
	for _, n := range z.neighbors {
		if n.ID == id {
			return true
		}
	}
	return false
}

func (z *sector) command(p *pilot, c Command) {
	switch c.Op {
	case "revealAtGate":
		z.unmaskAtGate(p, c)
		return
	case "battery":
		z.rackCommand(p, c)
		return
	case "mission":
		if p.Mission != "" {
			p.notice("已有进行中的委托")
			return
		}
		p.accept()
		p.notice("已接受委托 · " + p.Mission)
		return
	case "claim":
		if p.Mission == "" || p.Progress < p.Goal {
			p.notice("没有可领取的报酬")
			return
		}
		if p.Credits > maxBalance-p.Reward {
			p.notice("账户已达限额")
			return
		}
		p.Credits += p.Reward
		p.write(z.world.now(), "学院委托 · "+p.Mission, p.Reward)
		p.Mission, p.Progress, p.Goal, p.Reward = "", 0, 0, 0
		p.contract = (p.contract + 1) % len(contracts)
		p.notice("报酬已到账，可接受下一份委托")
		return
	case "upgrade", "buy", "sell", "transfer", "give", "trade", "offer", "fabricate", "fit":
		z.market(p, c)
		return
	case "castoff":
		z.castOff(p, c)
		return
	case "undock":
		if p.Docked {
			z.visibilityChanged, z.fresh = true, true
			p.primeTube()
			p.Docked = false
			p.startPortClock(false)
			p.rest()
			p.stop()
			p.ship.Offer, p.ship.Units = 0, 0
			if p.Citadel != 0 {
				z.launchCitadel(p)
				return
			}
			exit := z.undockPoint(p)
			p.ship.X, p.ship.Y, p.ship.Z = exit.x, exit.y, exit.z
			p.face = p.face.turned(separationVector(&z.port, &p.ship))
			p.notice("已离港")
		}
		return
	}
	if p.Docked {
		p.notice("请先离港")
		return
	}
	if p.Action == "slip" && c.Op != "repair" {
		p.notice("滑跃中，抵达后才可改变航向")
		return
	}
	if z.expeditionCommand(p, c) || z.useSystems(p, c) {
		return
	}
	switch c.Op {
	case "siphon":
		z.theftOrder(p, c)
	case "siegeOrder":
		z.siegeOrder(p, c)
	case "systemCycle":
		z.orderSystem(p, c)
	case "array":
		z.orderArray(p, c)
	case "lock", "unlock":
		z.lockCommand(p, c)
	case "slipMark":
		z.alignBookmark(p, c)
	case "slip":
		// A distance selected on a public contact belongs to the exact
		// local grid where it was previewed. Keep legacy zero-range orders.
		if c.RangeKM != 0 && (c.Origin != z.info.ID+1 || c.Item != z.info.Orbit ||
			c.RangeKM < 2 || c.RangeKM > maxArrivalKM || c.Lane != 0 || c.Mode != "") {
			p.notice("请在当前航区选择 2 至 100 km 的滑跃落距")
			return
		}
		e := z.objects[c.Target]
		if e == nil || !(e.Kind == "station" || e.Kind == "habitat" || e.Kind == "beacon" || e.Kind == "landmark" || e.Kind == "siphon" || e.Kind == "silo" || e.Kind == "ferry" || e.Kind == "gate" || e.Kind == "echo" || e.Kind == "breach" || z.portWreck(e) || (e.Kind == "asteroid" && e.HP > 0)) {
			p.notice("请选择固定设施、驻港废墟、星门或可采集的矿脉")
			return
		}
		if !p.canSlipTo(e) {
			return
		}
		p.holdFire()
		p.course("align", c.Target)
		p.OrbitKM, p.slipStandOff = c.RangeKM, float64(c.RangeKM)
		p.beginAlignment(separationVector(&p.ship, e), 0)
	case "stop":
		p.holdFire()
		p.Sensors.Link, p.linkRisk = "", ""
		p.stop()
	case "trim":
		z.trimHelm(p, c)
	case "cruise":
		if c.Value < 1 || c.Value > 100 || c.Origin != p.sector+1 || c.Item != z.info.Orbit {
			p.notice("请在当前航区选择 1 至 100% 推力")
			return
		}
		axis := p.face.vector()
		if p.Action == "cruise" {
			axis = p.courseAxis
		}
		if c.Mode == "along" {
			dir := axis3{c.X, c.Y, c.Z}
			if !(dir.length() >= .5 && dir.length() <= 1.5) {
				return
			}
			axis = dir.direction()
		} else if c.Mode == "reverse" {
			axis = axis.mul(-1)
		} else if c.Mode != "" {
			return
		}
		p.course("cruise", strconv.Itoa(c.Value))
		p.courseAxis = axis
		p.throttle = c.Value
	case "move":
		if c.Origin != 0 && (c.Origin != p.sector+1 || c.Item != z.info.Orbit) {
			p.notice("航区已变化，请重新选择坐标")
			return
		}
		switch c.Mode {
		case "skyway":
			q, ok := z.skyway(p, c)
			if !ok {
				return
			}
			c.X, c.Y, c.Z = q.x, q.y, q.z
		case "leaveField":
			if c.Origin == 0 || c.Value != p.Active {
				p.notice("舰船已更换，请重新选择航向")
				return
			}
			q, ok := z.leaveField(p, z.world.now())
			if !ok {
				return
			}
			c.X, c.Y, c.Z = q.x, q.y, q.z
		case "height":
			// No horizontal drift if the pilot used the vertical control while
			// the previous snapshot was still on its way to the client.
			c.X, c.Y = p.ship.X, p.ship.Y
		case "level":
			c.Z = p.ship.Z
		case "offset":
			// The two-click ruler follows a moving hull until commitment.
			// Anchor once at the server fix, never at an old display sample.
			if c.Origin == 0 || c.Value != p.Active || c.Target != "" {
				p.notice("请在当前舰船重新选择航点")
				return
			}
			c.X += p.ship.X
			c.Y += p.ship.Y
			c.Z += p.ship.Z
		case "":
		default:
			p.notice("航向模式无效")
			return
		}
		if !z.inside(c.X, c.Y, c.Z) {
			p.notice("坐标超出航区")
			return
		}
		p.point.X, p.point.Y, p.point.Z = c.X, c.Y, c.Z
		p.course("move", "")
		p.hoistRun = c.Mode == "skyway"
	case "dock":
		if why := berthRule(p.Active, z.berth()); why != "" {
			p.notice(why)
			return
		}
		if z.port.Kind != "station" {
			p.notice("这里没有可停靠的空间站")
			return
		}
		p.holdFire()
		z.requestBerth(p, &z.port)
	case "jump":
		if why := capitalEntry(p.Active, c.Value); why != "" {
			p.notice(why)
			return
		}
		e := z.gateFor(c.Value)
		if e == nil || c.Target != "" && c.Target != e.ID {
			p.notice("目标星系没有直达航线")
			return
		}
		if c.Mode != "" && c.Mode != "auto" {
			p.notice("请重新选择过门方式")
			return
		}
		z.departGate(p, e, c)
	case "boost":
		p.startBooster(0)
	case "repair":
		if a := p.stats.Equipment; a != nil && !a.Repairer {
			p.notice("请先装配并启用维修器")
			return
		}
		if p.Rack.Switches.Repair > 0 {
			p.notice("维修器循环中")
			return
		}
		if p.stats.Equipment != nil && p.condition().missing(armorBand) == 0 {
			p.notice("装甲完好 · 结构受损时可使用纳米封胶或返港维修")
			return
		}
		if p.Hull == p.MaxHull && p.Shield == p.MaxShield {
			p.notice("舰体和护盾完好")
			return
		}
		if p.Energy < p.moduleCost(40) {
			p.notice("能量不足")
			return
		}
		p.Energy -= p.moduleCost(40)
		amount := p.stats.Repair
		if p.stats.Equipment != nil {
			p.Rack.Switches.Repair = 5
			if p.cycleHeat("repair", 33, true) > 0 {
				amount = p.ecoRepair(amount)
			}
			// Charge and heat are committed now. The amount is frozen for
			// this cycle even if its last overheat takes the unit offline.
			p.Rack.Switches.Patch = amount
			p.notice("装甲维修器启动 · 周期结束时生效")
		} else {
			// The legacy, non-slotted rescue kit also carries an emergency cell.
			paid := p.overhaul(amount)
			paid[shieldBand] = p.mend(shieldBand, p.adjustPulse(20))
			z.layerImpact(&p.ship, &p.ship, "link", paid.sum(), paid)
			p.notice("维修完成")
		}
	case "mine", "mineTo", "miningPower":
		if a := p.stats.Equipment; a != nil && a.Miners == 0 {
			p.notice("请先装配并启用采矿器")
			return
		}
		z.miningOrder(p, c)
	case "approach", "orbit", "hold", "attack":
		e := z.objects[c.Target]
		if target := z.players[c.Target]; e == nil || e == &p.ship || target != nil && target.masked() {
			p.notice("目标不存在")
			return
		}
		if u := z.players[c.Target]; u != nil && (u.Docked || u.crossing()) {
			p.notice("目标已离开本航区")
			return
		}
		if c.Op == "attack" {
			if p.fastening(z.world.now()) {
				z.orderFire(p, e, c, false)
				return
			}
			if !z.orderFire(p, e, c, p.Action != "orbit" && p.Action != "hold") {
				return
			}
			if p.Action == "orbit" || p.Action == "hold" {
				return
			}
		}
		gap := 0
		if c.Op == "orbit" || c.Op == "hold" {
			gap = 5
			if c.Value > 0 {
				gap = clamp(c.Value, 1, 24)
			}
		}
		// Key repeat must not throw away a settled plane, a partly
		// executed brake, the ramp, or an already planned avoidance leg.
		if p.Action == c.Op && p.Target == e.ID && p.OrbitKM == gap {
			return
		}
		p.course(c.Op, c.Target)
		p.OrbitKM = gap
	default:
		p.notice("未知指令")
	}
}
