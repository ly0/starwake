package sim

import (
	"fmt"
	"math"
	"slices"
)

func operatingType(x *article) string {
	switch x.Branch {
	case "harvest":
		return "mine"
	case "scrap":
		return "salvage"
	case "tender":
		return "assist"
	default:
		return "engage"
	}
}
func (z *sector) orderCraft(p *pilot, c Command, now int64) string {
	if c.Slot < 0 || c.Ref < 0 || c.Ref > 8 {
		return "无效机库序号"
	}
	b, space := p.hangarLimits(), p.bayUsage(p.Active)
	var picked []int
	bulk := c.Mode == "scramble"
	if bulk && (c.Ref != 0 || c.Slot != 0 || c.Target != "") {
		return "批量放飞只接受本舰当前就绪队列"
	}
	launch := c.Mode == "launch" || c.Mode == "link" || bulk
	var destination axis3
	var target *Entity
	var risk string
	for _, u := range p.Bay.Units {
		if u.Ship != p.Active || c.Slot > 0 && u.Serial != c.Slot || c.Ref > 0 && u.Wing != int(c.Ref) {
			continue
		}
		v := product(u.Model)
		d := p.air[u.Serial]
		if bulk {
			if space.prepare(v, &u, b, d != nil, p.unmet(v.Need), now) {
				picked = append(picked, u.Serial)
			}
			continue
		}
		if launch {
			if d != nil || c.Mode == "launch" && u.Moor != nil || c.Mode == "link" && u.Moor == nil {
				continue
			}
			if k := u.Moor; k != nil {
				if k.System != p.sector || k.Orbit != z.info.Orbit || k.Until <= now {
					return "失联机体已过期或不在当前航区"
				}
				// Only conventional drones require the radio link radius.
				// An abandoned squadron still needs its own grid, a live bay,
				// a clear position, and an unexpired assignment.
				if v.Branch != "fighter" && p.position().sub(axis3{k.Point[0], k.Point[1], k.Point[2]}).length() > float64(b.Reach) {
					return "失联机体不在控制范围内"
				}
			}
			if msg := p.unmet(v.Need); msg != "" {
				return v.Name + " · " + msg
			}
			if u.Rest > now {
				return "舰载机仍在整备"
			}
			if v.n("bay") == 1 {
				if !z.canProject(p) {
					return "仅可在获准操控的建筑旁放飞城防中队"
				}

			}
			if v.Branch == "fighter" {
				space.useTube(v)
				for i, n := range space.Classes {
					if n > b.Classes[i] {
						return "已达该舰" + [3]string{"轻型", "支援", "重型"}[i] + "舰载机中队上限"
					}
				}
				for i, x := range space.Posts {
					if x > b.Posts[i] {
						return "超过建筑发射管或中队类型上限"
					}
				}
			} else {
				space.Band += float64(v.n("bw"))
				space.Air++
			}
			if space.Tubes > b.Tubes {
				return "可用发射管不足"
			}
			if space.Air > b.Control {
				return fmt.Sprintf("无人机操控等级只允许同时指挥 %d 架", b.Control)
			}
			if space.Band+float64(b.Reserve) > b.Band {
				return "机载带宽不足，请先召回部分机体"
			}
		} else {
			if d == nil {
				continue
			}
			if d.recovery != nil && c.Mode != "recall" {
				return "中队正在跃迁返航，请等待落地"
			}
			switch c.Mode {
			case "recall", "circle", "hold":
			case "vector":
				goal, reason := z.squadGoal(p, d, c)
				if reason != "" {
					return reason
				}
				destination = goal
			case "burst":
				if v.Branch != "fighter" || d.next > z.world.frame || u.Engine > now || v.fleetMode() == 0 {
					return "仅已就绪的舰载机可突进"
				}
				if z.scramWing(d) && v.fleetMode() != 2 {
					return "中队受近距扰频，推进系统无法启动"
				}
				if v.fleetMode() == 3 && (d.mode != "engage" || d.mark == nil || z.objects[d.mark.ID] != d.mark || !z.hasFix(p, d.mark) || farKind(z.info.Orbit) == abyss) {
					return "请在常规航区先指派有效目标，再沿方位短跳"
				}
			case "relay":
				if c.Slot <= 0 || c.Ref != 0 || d.mark == nil || d.mark.ID != c.Target {
					return "请指定单支中队和它当前的行动目标"
				}
				if reason := z.canRelay(p, &u, d, v, now); reason != "" {
					return reason
				}
			case "work":
				e := z.objects[c.Target]
				if e == nil || !z.hasFix(p, e) {
					return "请先锁定视野内的实体"
				}
				if d.amount > 0 {
					return "所选无人机正在运回货物"
				}
				reach := float64(b.Reach)
				if v.Branch == "fighter" {
					reach = math.Inf(1)
				}
				if distance(&p.ship, e) > reach {
					return "目标超出控制距离"
				}
				switch operatingType(v) {
				case "mine":
					if e.Kind != "asteroid" || e.Variant < 0 || e.Variant >= goodsCount || v.Role == "ice" && (e.Variant != ice || moonLot(e) != 0) || v.Role == "mine" && e.Variant == ice && moonLot(e) == 0 {
						return "请选择匹配的矿体或冰体"
					}
					if _, room := z.heldStock(p, e); room <= 0 {
						return "采集舱位已满"
					}
				case "salvage":
					if e.Kind == "wreck" && e.Livery&4 != 0 && recoveryDroneChance(p, v, e.Variant) <= 0 {
						return "该无人机无法分离此级残骸，请换用高槽打捞器"
					}
					if e.Kind != "wreck" || z.find(e.ID) == nil {
						return "请锁定可打捞的残骸"
					}
				case "assist":
					if z.fieldActor(e) != nil {
						if _, why := z.smallFieldAid(p, nil, e, droneBand(v), 0); why != "" {
							return why
						}
						risk = ""
						break
					}
					if g := z.battle; g != nil && g.ally == e && g.record.live(now) {
						risk = ""
						break
					}
					q := z.players[e.ID]
					if q == nil || p == q {
						return "维修无人机需要另一艘舰船"
					}
					risk = z.assistanceRisk(p, q, now)
				case "engage":
					risk = z.liability(p, e, now)
					if risk == forbidden || e.Immortal {
						return "行动目标受保护或不可损坏"
					}
				}
				if !p.allowRisk(risk) || risk != "" && (c.Work == nil || c.Work.Aim != risk) {
					return "请核对治安后果和交战保护"
				}
				target = e
			default:
				return "未知无人机指令"
			}
		}
		picked = append(picked, u.Serial)
	}
	if len(picked) == 0 && bulk {
		return "没有已就绪且有空闲发射管的中队"
	}
	if len(picked) == 0 {
		return "没有符合本次调度的机体"
	}
	var rails []launchRail
	if launch {
		// Validate the entire order first. An occupied last tube must not
		// leave the first members in flight or drop a mooring.
		for _, serial := range picked {
			rail, ok := z.planRail(p, p.unit(serial), rails)
			if !ok {
				return "发射通道受阻，请远离障碍或移至开阔航区"
			}
			rails = append(rails, rail)
		}
	}
	if p.receiving() {
		p.unmoor()
	}
	for i, serial := range picked {
		u := p.unit(serial)
		if launch {
			z.assignFlight(p, u, rails[i])
			continue
		}
		d := p.air[u.Serial]
		if d.recovery != nil {
			continue
		}
		if c.Mode == "burst" {
			d.powerOn(u, product(u.Model), z.world.frame, now)
			continue
		}
		if c.Mode == "relay" {
			if !z.relayWing(p, u, d, product(u.Model), now) {
				return "目标状态已改变，请重新确认"
			}
			continue
		}
		if d.mark != target {
			if d.shifting {
				d.shifting = false
				d.boost = 0
			}
			d.attempts = 0
			if target != nil && product(u.Model).n("scan") > 0 {
				d.cooldown = max(d.cooldown, airFrames(product(u.Model).n("scan")))
			}
		}
		d.mark = target
		if c.Mode != "recall" {
			d.returnAlign = false
		}
		d.departureTicks = 0
		if d.mode == "vector" || c.Mode == "vector" || c.Mode == "hold" {
			// Discard the old waypoint's detour or burn. Keep the velocity.
			d.helm.burn, d.helm.lane = manoeuvre{}, nil
		}
		d.mode = c.Mode
		d.destination = destination
		d.agreement = risk
		d.Target = ""
		if target != nil {
			d.mode = operatingType(product(u.Model))
			d.Target = target.ID
		}
		if d.amount > 0 {
			d.mode = "recall"
		}
	}
	p.dirty()
	z.fresh = true
	return ""
}

func (z *sector) assignFlight(p *pilot, u *airUnit, rail launchRail) {
	v := product(u.Model)
	a := &sortie{mode: "circle", post: rail.post, tube: rail.tube}
	if rail.tube > 0 {
		z.sortieSequence++
		a.flightID = z.sortieSequence
	}
	if v.Role == "sentry" {
		a.mode = "hold"
	}
	id := fmt.Sprintf("sw-%x-%x", pilotPhase(p.ID), u.Serial)
	for z.objects[id] != nil {
		id += "h"
	}
	e := Entity{ID: id, Kind: "drone", Name: v.Name, Principal: p.ID, Class: p.Active, Variant: v.ID, MaxHP: u.hitpoints() * u.Count, HP: u.body(), Shield: u.Shield, Action: "idle"}
	e.X, e.Y, e.Z = rail.at.x, rail.at.y, rail.at.z
	direction := rail.exit
	if direction == (axis3{}) {
		direction = separationVector(z.airHost(p, a), &e)
	}
	e.Face = initialHeading.turned(direction)
	a.Entity = e
	if u.Moor == nil && a.tube > 0 && rail.exit != (axis3{}) {
		a.departure = rail.exit
		a.departureTicks = 5
	}
	a.berth = separationVector(z.airHost(p, a), &e).direction()
	if u.Moor != nil {
		a.berth = deckVector(p, z.airHost(p, a), a.tube, u.Serial)
	}
	u.Moor = nil
	if p.air == nil {
		p.air = map[int]*sortie{}
	}
	p.air[u.Serial] = a
	z.objects[id] = &a.Entity
}
func (z *sector) airborne(e *Entity) (*pilot, *airUnit, *sortie) {
	if e == nil || e.Kind != "drone" {
		return nil, nil, nil
	}
	if a := z.stationWing(e); a != nil {
		return nil, &a.unit, &a.sortie
	}
	p := z.players[e.Principal]
	if p != nil {
		for id, v := range p.air {
			if &v.Entity == e {
				return p, p.unit(id), v
			}
		}
	}
	return nil, nil, nil
}
func (z *sector) breakWing(p *pilot, u *airUnit, a *sortie, dmg int, src *Entity, label string) {
	v := product(u.Model)
	_, _, factor := a.boostStats(v, z.world.frame)
	factor, tank, frame := p.wingDefense(v, factor)
	if a.recovery != nil || a.HP <= 0 {
		return
	}
	if v.Branch == "fighter" {
		tank /= z.fighterExposure(ratesOf(u.Model), src)
		shield, body := a.Shield, a.HP
		dmg = u.hitFlight(a, dmg, factor, tank, frame)
		z.layerImpact(src, &a.Entity, label, dmg, healthBands{shield - a.Shield, 0, body - a.HP})
	} else {
		dmg = u.incoming(dmg, a.Shield, factor, tank, frame)
		z.impact(src, &a.Entity, label, min(dmg, a.HP+a.Shield))
		absorb(&a.Shield, &a.HP, dmg)
	}
	if a.HP <= 0 {
		z.impact(src, &a.Entity, "shatter", 0)
		delete(z.objects, a.ID)
		p.notice(a.Name + " 已损失")
		p.ditchCraft(u.Serial)
		z.fresh = true
		return
	}
	n := (a.HP + u.hitpoints() - 1) / u.hitpoints()
	if n < u.Count {
		a.MaxHP = n * u.hitpoints()
		u.Count = n
		a.Shield = min(a.Shield, u.shieldMax())
		p.notice(fmt.Sprintf("%s · 中队剩余 %d 架", a.Name, n))
	}
	u.Lost = a.MaxHP - a.HP
	u.Shield = a.Shield
	p.dirty()
}
func (z *sector) orbitCraft(p *pilot, d *sortie, aim *Entity, vel envelope, gap float64, frame uint64, key int) {
	z.steerFlight(p, &d.npc, z.airHost(p, d), aim, vel, circuitPoint(&d.npc, aim, vel, gap, frame, key))
}
func (z *sector) airRetire(p *pilot, u *airUnit, d *sortie, now int64) {
	u.refuel(now)
	delete(z.objects, d.ID)
	delete(p.air, u.Serial)
	p.dirty()
	z.fresh = true
}
func (z *sector) advanceAir(p *pilot, frame uint64) {
	if len(p.air) == 0 {
		return
	}
	if p.Docked || p.crossing() || p.Action == "slip" {
		z.standDown(p)
		return
	}
	var ids [16]int
	n := 0
	for i := range p.air {
		ids[n] = i
		n++
	}
	slices.Sort(ids[:n])
	for _, i := range ids[:n] {
		d := p.air[i]
		u := p.unit(i)
		if u == nil || d == nil {
			continue
		}
		z.moveCraft(p, u, d, frame)
	}
}
func (z *sector) moveCraft(p *pilot, u *airUnit, d *sortie, frame uint64) {
	v := product(u.Model)
	now := z.world.now()
	if d.cooldown > 0 {
		d.cooldown--
	}
	if frame%5 == 0 && u.Shield < u.shieldMax() {
		u.Shield = min(u.shieldMax(), u.Shield+d.rechargeWing(u))
		d.Shield = u.Shield
		p.dirty()
	}
	if v.n("bay") == 1 && (!z.canProject(p) || d.post != z.commandPost) {
		d.mode = "recall"
		d.mark = nil
	}
	if d.boost > frame && v.fleetMode() == 1 && z.scramWing(d) {
		d.boost = 0
	}
	z.wingShift(p, d, v, frame)
	pace, _, _ := d.boostStats(v, frame)
	speed := z.wingSpeed(p, v, pace) * .001
	vel := envelope{limit: speed, tau: .54}
	home := z.airHost(p, d)
	gap := distance(&d.Entity, home)
	if d.departureTicks > 0 {
		// Continue straight along the launch axis under normal thrust for
		// one second. A new order, including recall, overrides this leg.
		if d.mode == "circle" {
			d.departureTicks--
			d.Action, d.Target = "approach", ""
			z.steerFlight(p, &d.npc, home, home, vel, flightCenter(&d.Entity).add(d.departure.mul(math.Max(2, 2*speed))))
			return
		}
		d.departureTicks = 0
	}
	if d.mode == "vector" {
		z.flyToPoint(p, d, home, vel)
		return
	}
	if d.mode == "hold" && d.tube > 0 && d.helm.velocity.length() > .0005 {
		// Cut thrust. Coasting remains subject to static and moving hulls.
		start := flightCenter(&d.Entity)
		f := z.trafficSpace(&d.Entity)
		d.helm.advance(f, &d.Entity, z.slowNPC(&d.Entity, z.windDrive(&d.Entity, vel)), axis3{})
		wingSpace(p, &d.npc, home, nil).sweep(&d.npc, f, start)
		d.Action = "idle"
		return
	}
	// A stopped sentry has no commanded orbit, but the mother can move
	// over the sentry. Resolve that contact just like a moving craft.
	if d.mode == "hold" || v.Role == "sentry" {
		space := wingSpace(p, &d.npc, home, d.mark)
		space.sweep(&d.npc, z.trafficSpace(&d.Entity), flightCenter(&d.Entity))
	}
	if d.mode == "hold" {
		d.Action = "idle"
		d.helm.velocity = axis3{}
		return
	}
	if d.mode == "recall" || d.amount > 0 {
		if v.Role == "sentry" && gap > 2.5 {
			d.mode = "hold"
			p.notice("固定哨戒机需接近至 2,500 m 内再回收")
			return
		}
		d.Target = home.ID
		d.Action = "approach"
		if v.Branch == "fighter" {
			if !z.recoverFlight(p, d, home, vel, gap) {
				return
			}
		} else if gap > 2.5 {
			out := separationVector(home, &d.Entity).direction()
			z.steerFlight(p, &d.npc, home, home, vel, flightCenter(home).add(out.mul(approachRadius(home)+.86)))
			return
		}
		if d.amount > 0 {
			take := min(d.amount, p.miningRoom(d.haul))
			if take <= 0 || !p.storeMined(d.haul, take) {
				d.mode = "recall"
				return
			}
			if d.haul == salvage {
				p.progress("salvage", 1)
			} else {
				p.progress("mine", take)
				z.systemActivity(0, d.haul, take)
			}
			d.amount -= take
			if d.amount > 0 {
				d.mode = "recall"
				return
			}
			if d.mode != "recall" && d.mark != nil {
				d.Target = d.mark.ID
				return
			}
		}
		z.airRetire(p, u, d, now)
		return
	}
	if d.mode == "circle" {
		d.Action = "orbit"
		d.Target = home.ID
		if v.Role != "sentry" {
			z.orbitCraft(p, d, home, vel, 1.35, frame, u.Serial)
		}
		return
	}
	e := d.mark
	if e == nil || z.objects[e.ID] != e || !z.scannable(p, e) || !z.hasFix(p, e) || v.n("bay") == 1 && !z.canProject(p) {
		d.mode = "circle"
		d.mark = nil
		d.Target = ""
		if v.Role == "sentry" {
			d.mode = "hold"
		}
		return
	}
	d.Action = "approach"
	d.Target = e.ID
	curve := z.workCurve(p, v)
	if v.Role != "sentry" {
		goal := max(.10, v.Stats["orbit"]*.001*p.supportEffect(v, curve.Kind+"Range"))
		if v.n("orbit") == 0 {
			goal = min(.75, .55*curve.Optimal)
		}
		dist := distance(&d.Entity, e)
		z.orbitCraft(p, d, e, d.cruise(v, dist, vel), goal, frame, u.Serial)
	}
	if v.Branch == "fighter" && d.blockedBy(z, e) != "" {
		return
	}
	if !curve.reachable(v, distance(&d.Entity, e)) {
		return
	}
	switch d.mode {
	case "mine", "salvage":
		d.Action = "mine"
	case "engage":
		d.Action = "attack"
	case "assist":
		d.Action = "link"
	}
	if d.mode == "engage" {
		usable := curve.Kind != "" && frame >= d.effectAt && distance(&d.Entity, e) <= curve.Effect+curve.AssistFade*2+.001
		primary := (v.Stats["strength"] > 0 || v.Stats["burstBase"] > 0) && d.cooldown == 0 && (curve.Falloff > 0 || distance(&d.Entity, e) <= curve.Optimal+.001)
		if !(primary || usable) {
			return
		}
		if !z.commitAuthorized(p, e, now, d.agreement) {
			d.mode = "circle"
			d.mark = nil
			d.Target = ""
			return
		}
		z.projectCraft(p, u, d, v, e, frame, curve, primary, usable)
		return
	}
	if d.cooldown > 0 {
		return
	}
	cycle := curve.Total
	if d.mode == "mine" || d.mode == "salvage" {
		if d.attempts == 0 {
			d.attempts++
			d.cooldown = cycle
			return
		}
		d.attempts++
		available := p.room()
		if d.mode == "mine" {
			_, available = z.heldStock(p, e)
		}
		if available <= 0 {
			d.mode = "recall"
			return
		}
		if d.mode == "mine" {
			n := min(available, p.droneWork(v))
			d.haul = e.Variant
			if k := moonLot(e); k != 0 {
				if p.mineralRoom(k) == 0 {
					d.mode = "recall"
					return
				}
				d.haul = k
				d.amount = z.mineMoon(p, e, n, p.mineralRoom(k), false)
			} else if z.crystal(e) {
				if p.crystalRoom() == 0 {
					d.mode = "recall"
					return
				}
				d.haul = rainbowStone
				d.amount = z.prismCut(e, n, p.crystalRoom(), false)
			} else {
				d.amount = z.extract(e, n)
				z.operationMined(p, e, d.amount)
			}
			if d.amount > 0 {
				z.impact(&d.Entity, e, "mine", d.amount)
				if float64(riftMix(int(d.attempts), u.Serial)%10000) < 100*v.Stats["waste"]*p.mind.less("waste")*p.pulseFactor(2517) {
					if moonLot(e) != 0 {
						z.mineMoon(p, e, 0, d.amount, true)
					} else if z.crystal(e) {
						z.prismCut(e, 0, d.amount, true)
					} else {
						z.extract(e, d.amount)
					}
				}
			}
		} else {
			site := z.find(e.ID)
			if site == nil {
				d.mode = "recall"
				return
			}
			if site.recovered.Site != 0 {
				chance := recoveryDroneChance(p, v, e.Variant)
				if recoveredOn(int(pilotPhase(p.ID))+u.Serial*23+int(site.recovered.Site), frame, chance) {
					z.droneSalvage(p, d, site)
					d.attempts = 0
				} else {
					d.cooldown = cycle
				}
				return
			}
			chance := v.Stats["scrap"]*(1+float64(p.subject(38))) + float64(p.subject(39)) + p.mind["salvage"]
			if float64(riftMix(int(frame), u.Serial)%1000) < chance*10 {
				d.haul = salvage
				d.amount = min(p.room(), max(1, site.Variant+1))
				z.impact(&d.Entity, e, "salvage", d.amount)
				z.retire(site)
				d.mode = "recall"
			}
		}
		if d.amount > 0 {
			d.attempts = 0
			return
		}
		d.cooldown = cycle
		return
	}
	d.cooldown = cycle
	if d.mode == "assist" {
		if z.fieldActor(e) != nil {
			if full, why := z.smallFieldAid(p, &d.Entity, e, droneBand(v), p.droneMend(v, 1)); full || why != "" {
				d.mode = "circle"
				d.mark = nil
				d.Target = ""
			}
			return
		}
		if g := z.battle; g != nil && g.ally == e {
			layer := shieldBand
			if v.Role == "patch" {
				layer = armorBand
			} else if v.Role == "hull" {
				layer = frameBand
			} else if v.Role != "aegis" {
				return
			}
			g.relay(z, p, &d.Entity, layer, p.droneMend(v, 1))
			return
		}
		q := z.players[e.ID]
		if q == nil || p == q || q.noRemote() {
			d.mode = "circle"
			return
		}
		risk := z.assistanceRisk(p, q, now)
		if risk != "" && (risk != d.agreement || !p.Safety.permits(risk)) {
			d.mode = "circle"
			return
		}
		if risk != "" {
			z.offense(p, e, risk, now)
		}
		p.Law.Weapons = max(p.Law.Weapons, q.Law.Weapons)
		n := p.droneMend(v, q.remoteRate())
		switch v.Role {
		case "aegis":
			n = q.mend(shieldBand, n)
		case "patch":
			n = q.mend(armorBand, n)
		case "hull":
			n = q.mend(frameBand, n)
		default:
			n = 0
		}
		if n > 0 {
			q.fresh = true
			layer := shieldBand
			if v.Role == "patch" {
				layer = armorBand
			} else if v.Role == "hull" {
				layer = frameBand
			}
			z.repairEffect(&d.Entity, e, layer, n)
			z.support(p, q, n)
		}
		return
	}
}
