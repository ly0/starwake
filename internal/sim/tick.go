package sim

import (
	"math"
)

type deposit struct {
	Entity
	refill int
}
type npc struct {
	field fieldLock
	helm  npcHelm
	Entity
	home              Entity
	cooldown, respawn int
	recovery          int
}

func (z *sector) init() {
	loc := z.locale()
	z.port = Entity{ID: "port", Name: stationName(z.info.ID, 0), Kind: "station", Variant: loc.PortClass, X: firstPierX, Y: firstPierY}
	z.gate = Entity{ID: "beacon", Name: "出港引航标", Kind: "beacon", X: -11.1, Y: 21.45}
	z.players = make(map[string]*pilot)
	z.objects = map[string]*Entity{z.port.ID: &z.port, z.gate.ID: &z.gate}
	if z.info.Orbit == 0 {
		z.showRelay()
	}
	power := 0
	if z.info.Security < .5 {
		power = 30
	}
	for i, e := range [...]Entity{
		{ID: "p1", Name: "灰烬掠袭者", Kind: "pirate", X: -1.2, Y: 22.2, MaxHP: 80 + power, Shield: 10},
		{ID: "p2", Name: "灰烬猎手", Kind: "pirate", X: 26, Y: -10, MaxHP: 120 + power, Shield: 20},
		{ID: "g1", Name: loc.Patrol, Kind: "guard", X: -4, Y: 10, MaxHP: 280, Shield: 180},
		{ID: "t1", Name: loc.Trader, Kind: "trader", X: -13, Y: 15, MaxHP: 130, Shield: 80},
	} {
		// A station is a service point. Static outlaw patrols live only in
		// the frontier, away from berths. Belt visits have their own clock.
		if e.Kind == "pirate" && (z.info.Security >= .5 || hasStation(z.info.ID, z.info.Orbit) || z.world != nil && z.world.flightSchool) {
			continue
		}
		e.HP = e.MaxHP
		z.crew[i] = npc{Entity: e, home: e}
		z.objects[e.ID] = &z.crew[i].Entity
	}
	if z.info.Orbit == 0 {
		z.approaches()
		z.clearCrew()
	}
}

// Instruments and proximity checks use clearance to the transit volume.
// Motion integration, projection and physical collision use centre vectors.
func distance(a, b *Entity) float64 {
	d := centerDistance(a, b)
	if a.RimM|b.RimM == 0 {
		return d
	}
	return max(0, d-a.rim()-b.rim())
}

func centerDistance(a, b *Entity) float64 {
	x, y, h := a.X-b.X, a.Y-b.Y, a.Z-b.Z
	return math.Sqrt(x*x + y*y + h*h)
}

func (z *sector) advance(frame uint64, jumps *[]*pilot) {
	z.launchFrame = frame
	z.coastVacant()
	z.farPulse(frame)
	z.disperseBursts()
	z.atmosphere(frame)
	z.checkYards(frame)
	z.syncProbes()
	z.staffPort()
	z.catchUpShift(frame)
	now := z.world.now()
	// Kinematics and module time belong to one simulation sample. Use
	// the civil clock when a replay has a separate presentation clock.
	flightMS := z.world.sampled
	if flightMS/1000 != now {
		flightMS = now * 1000
	}
	z.advanceLinks(now)
	z.advanceRipples(frame, now)
	z.advanceSystems(frame, now)
	z.refreshFields(now)
	z.triggerProbes(frame)
	z.advanceSignals(frame, now)
	for _, p := range z.pilots {
		if e := p.Emergence; e != nil && (frame-e.Frame > 16 || e.System != z.info.ID || e.To != z.info.Orbit) {
			p.Emergence = nil
		}
		p.advanceLanding(frame)
		if p.PodDeadline != 0 {
			z.destructTick(p)
		}
		z.refreshTether(p, now)
	}
	clear(z.skims)
	z.skims = z.skims[:0]
	if !midAddress(z.info.Orbit) {
		z.scheduled(z.world.sampled / TickMS)
	}
	z.ageImpacts()
	z.phenomena(frame)
	for i := range z.rocks {
		r := &z.rocks[i]
		if r.refill > 0 {
			r.refill--
			if r.refill == 0 {
				r.HP = r.MaxHP
			}
		}
	}
	if frame%50 == 0 {
		if z.demand > 0 {
			z.demand--
		} else if z.demand < 0 {
			z.demand++
		}
	}
	// Formation guidance reads one common instant, independently of
	// the contest order for shared resources and interactions.
	for _, p := range z.pilots {
		if helmSteers(p.Action) {
			p.formation = z.movingMark(z.objects[p.Target])
		} else if p.formation.id != "" {
			p.formation = formationRef{}
		}
	}
	// Rotate first mover so contested deposits and combat initiative are fair.
	n := len(z.pilots)
	for i := 0; i < n; i++ {
		p := z.pilots[(i+int(frame))%n]
		if p.workDue() && frame%5 == 0 {
			p.advanceJobs(z.world.now())
		}
		if p.Manifest != 0 && frame%5 == 0 {
			z.world.checkManifest(p, z.world.now())
		}
		z.expireArrival(p)
		if p.changeUntil != 0 {
			p.ageHandover(z.world.gateTime(), 1)
		}
		if p.portUntil != 0 {
			p.agePortClock(z.world.gateTime(), 1)
		}
		if p.survey != nil && p.survey.Queued {
			p.advanceTubes(z.world.gateTime())
		}
		if v := p.survey; v != nil && (v.SampleAt != 0 || frame%5 == 0) {
			now := z.world.now()
			if v.Until <= now {
				p.survey = nil
				p.notice("探针回收 · 阵列剩余时间结束")
			} else if v.SampleAt > 0 && v.SampleAt <= now {
				z.world.sectors[z.info.ID].requested.Store(true)
			}
		}
		if frame%5 == 0 && len(p.sampling.rows) > 0 {
			p.sampling.update(z.world.now(), z.realm(), p.Docked, p)
		}
		z.rackTick(p)
		z.systemsTick(p)
		if p.salvagers != nil {
			z.processSalvage(p, frame)
		}
		if p.run != nil {
			z.trialTick(p, frame)
		}
		old := axis3{p.ship.X, p.ship.Y, p.ship.Z}
		before := p.velocity
		free, hot := p.freeHelm(), p.poweredTicks() > 0
		if p.practice != nil {
			p.checkThrust()
		}
		z.fly(p, jumps)
		if p.nearFlight != nil {
			z.landingTick(p, frame)
		}
		if p.tapped != 0 || p.ReleaseSilo != 0 {
			z.runTheft(p, now)
		}
		p.motionAt = flightMS
		if free {
			z.tracePilot(p, old, before, hot)
		}
		if p.practice != nil {
			z.checkLights(p, old, before)
		}
		z.followHeading(p, old)
		if p.launch != nil {
			z.advanceLaunch(p, frame)
		}
		if p.run != nil {
			z.checkLine(p)
		}
		z.checkOptics(p)
		z.refreshTether(p, now)
		z.tracking(p)
	}
	if z.field != nil {
		z.traceMiners(frame)
	}
	z.flyCrew(frame)
	if z.world.hub.BattleSchool && z.world.hub.SurveySchool && z.info.ID == 0 && z.info.Orbit == armadaOrbit {
		z.fleetExercise()
	}
	if mission := z.world.hub.SiegeSchool; mission != nil {
		z.advanceSiege(mission)
	}
	z.advanceDecks()
	z.flyStation(frame)
	z.advanceOrdnance()
	z.advanceEffects(frame)
	for _, p := range z.pilots {
		p.haze.elapse()
		z.advanceAir(p, frame)
	}
	z.responseTick()
	z.runSpace(frame)
	z.runConvoy(frame)
	if z.rescue != nil {
		z.runRescue()
	}
	if frame%5 == 0 {
		z.runBorder()
	}
	if z.armada != nil {
		z.armada.finish(z)
	}
	if z.assault != nil {
		z.assault.finish(z)
	}
	// Movement, depletion and dock transitions can invalidate a fix
	// after this pilot's turn, before the shared snapshot is emitted.
	for _, p := range z.pilots {
		z.checkContacts(p, false)
		z.refreshTether(p, now)
		if p.lattice != nil && p.lattice.Watch != nil {
			p.checkReader(now, false)
		}
		p.serviceShore()
	}
	z.refreshFields(now)
	z.observeLocks(frame)
}

func (z *sector) fly(p *pilot, jumps *[]*pilot) {
	if p.miningTTL > 0 {
		p.miningTTL--
		if p.miningTTL == 0 {
			p.Mining = miningCycle{}
		}
	}
	p.keel = nil
	p.contact = [3]int32{}
	p.lights = 0
	if p.cooldown > 0 {
		p.cooldown--
	}
	if p.Docked {
		if p.Shuttle.Ticks > 0 {
			p.Shuttle.Ticks--
			if p.Shuttle.Ticks == 0 {
				*jumps = append(*jumps, p)
			}
		}
		return
	}
	if (p.Action == "jump" && capital(p.Active) || p.Action == "dock" && p.Target != z.port.ID) && z.insideNet(p, z.world.now()) {
		p.stop()
		p.notice("牵滞场阻止旗舰过门或军团建筑停靠")
	}
	if (p.Action == "jump" || p.Action == "dock") && z.held(p, p.Action, z.world.now()) {
		p.stop()
	}
	if (p.Action == "align" || p.Action == "spool" || p.Action == "standby") && (p.foldHeld() || z.info.Security >= .5 && p.Law.pending(z.world.now())) && z.held(p, "slip", z.world.now()) {
		p.stop()
	}
	p.recharge()
	if p.regenDelay > 0 {
		p.regenDelay--
	} else {
		p.Shield = min(p.MaxShield, p.Shield+1)
	}
	m := p.drive()
	if p.BoostTicks > 0 {
		p.BoostTicks--
		p.Boost = (p.BoostTicks + 4) / 5
		if p.BoostTicks == 0 && p.stats.Equipment != nil {
			p.Rack.Switches.Drive = 0
			p.boostHot = false
			p.setStats()
			p.dirty()
		}
	}
	if p.SlingMS > 0 {
		z.advanceSling(p, m)
		return
	}
	if p.anchored() && p.Action != "idle" {
		switch p.Action {
		case "mine", "attack", "sample", "salvage", "recover", "breach":
		default:
			p.stop()
		}
	}
	if p.Action == "standby" {
		z.updateStandby(p, m)
		return
	}
	if p.Action == "spool" || p.crossing() {
		z.advanceOrbit(p, jumps, m)
		return
	}
	if p.Action == "castoff" {
		if p.attain(p.localDrive(m), p.departure.end) && p.Action == "castoff" {
			p.stop()
			p.fresh, z.fresh = true, true
			p.notice("已抵达出港等候位 · 推进器待命")
		}
		return
	}
	if p.Action == "cruise" {
		p.thrust(m, p.courseAxis.mul(m.limit*float64(p.throttle)/100))
		if p.atEdge(p.courseAxis) {
			p.stop()
			p.notice("已抵达航区边缘，停止推进")
		}
		return
	}
	if p.Action == "idle" {
		p.thrust(m, axis3{})
		return
	}
	if p.Action == "parallax" {
		if p.Speed > 0 {
			p.thrust(m, axis3{})
			if p.TaskTime > 0 {
				p.stop()
				p.notice("舰船发生位移，观测已中断")
			} else if p.Action == "parallax" && p.Speed == 0 {
				if reason := checkPoint(p.Exposure, z.info.ID, p.sensingStar, z.surveyFix(p)); reason != "" {
					p.stop()
					p.notice(reason)
				}
			}
			return
		}
		z.expose(p)
		return
	}
	e := z.aimPoint(p)
	if p.Action == "move" {
		e = &p.point
	}
	if e == nil || (p.Action != "slip" && (e.Kind == "asteroid" || e.Kind == "pirate") && e.HP <= 0) {
		p.stop()
		p.notice("目标已离开扫描范围")
		return
	}
	if u := z.players[e.ID]; u != nil && (u.Docked || u.crossing() || u.masked()) {
		p.stop()
		p.notice("目标已离开本航区")
		return
	}
	var lead axis3
	if f := p.formation; f.id != "" && f.id == e.ID && helmSteers(p.Action) {
		fixed := *e
		fixed.X, fixed.Y, fixed.Z = f.pos.x, f.pos.y, f.pos.z
		e = &fixed
		lead = f.v
	}
	m = p.localDrive(m)
	radius := 1.0
	switch p.Action {
	case "align", "slip":
		before := p.Action
		p.advanceSlip(e, m)
		if p.Action != before {
			// Deliver the launch and arrival even between regular snapshots.
			p.fresh, z.fresh = true, true
		}
		return
	case "escort":
		z.followConvoy(p, m)
		return
	case "jump":
		radius = gateUseKM + e.rim() + p.ship.rim()
		if p.handoffLeft() > 0 {
			// Steer and brake while the receiver is still completing its
			// handoff. A completed return expires on the next allowed tick.
			if centerDistance(&p.ship, e) <= radius && p.velocity == (axis3{}) {
				return
			}
			end := p.formationGoal(e, radius-.12)
			if !p.flyPass(m, e, end) {
				p.attain(m, end)
			}
			return
		}
	case "move":
		radius = 0
	case "attack":
		if !z.canAttack(p, e) {
			p.stop()
			p.notice("目标受保护，已停火")
			return
		}
		radius = p.AttackRange + e.rim() + p.ship.rim()
	case "mine":
		p.Sensors.Extracting = false
		radius = p.miningRange()
		z.measureOre(p, e)
	case "sample":
		radius = 2
	case "salvage", "recover", "breach":
		radius = 1.65
	case "orbit":
		p.circleWith(m, e, lead)
		return
	case "hold":
		end := p.formationGoal(e, float64(max(1, p.OrbitKM))+e.rim()+p.ship.rim())
		if lead != (axis3{}) {
			p.matchFlight(m, end, lead)
		} else if !p.flyPass(m, e, end) {
			p.attain(m, end)
		}
		return
	}
	var arrived bool
	switch p.Action {
	case "move":
		end := axis3{e.X, e.Y, e.Z}
		if p.hoistRun {
			arrived = p.flyThrough(m, end)
		} else {
			arrived = p.attain(m, end)
		}
	case "dock":
		if e.Kind == "habitat" {
			// An existing in-range fix needs no extra approach or
			// synthetic timer. Otherwise brake towards the ring using
			// the same inertial solver as any other docking order.
			if insideCitadelRing(distance(&p.ship, e)) {
				arrived = true
				break
			}
			if z.controlTower(p, e) == nil {
				return
			}
		}
		// Already alongside and resting is a valid transfer. A moving
		// hull first completes an inertial approach to the apron.
		here := p.alongside
		p.alongside = false
		if here && distance(&p.ship, e) <= radius+1e-8 && p.velocity == (axis3{}) {
			arrived = true
			break
		}
		arrived = p.approachBerth(m, e)
	case "approach":
		radius += e.rim() + p.ship.rim()
		if lead != (axis3{}) {
			p.matchFlight(m, p.formationGoal(e, radius), lead)
			return
		}
		if centerDistance(&p.ship, e) <= radius+1e-7 && p.velocity == (axis3{}) {
			arrived = true
			break
		}
		end := p.formationGoal(e, radius)
		if !p.flyPass(m, e, end) {
			arrived = p.attain(m, end)
		}
	case "mine", "sample", "salvage", "recover", "breach":
		// Begin work when in range, but brake toward an interior point.
		// A long drift at full speed could cross the whole working area.
		if p.approachSet || distance(&p.ship, e) > radius || p.velocity != (axis3{}) {
			standoff := min(radius*.65, distance(&p.ship, e))
			end := p.formationGoal(e, standoff+e.rim()+p.ship.rim())
			if p.Action != "mine" || !p.flyPass(m, e, end) {
				p.attain(m, end)
			}
		}
		arrived = distance(&p.ship, e) <= radius+1e-8
	default:
		arrived = p.intercept(m, e, radius, p.Action == "jump")
	}
	if !arrived {
		return
	}
	switch p.Action {
	case "move", "approach":
		p.stop()
	case "dock":
		// Reaching the lip before the session changes is not a clearance.
		// Keep the accepted order. Revalidate it on every subsequent step.
		if p.handoffLeft() > 0 {
			p.alongside = true
			return
		}
		if e.Kind == "habitat" {
			z.captureCitadel(p, e)
			return
		}
		if e.Kind != "station" || e.ID != z.port.ID || berthRule(p.Active, z.berth()) != "" {
			p.stop()
			p.notice("停靠目标不再接收本舰")
			return
		}
		z.berthShip(p, e)
		p.progress("dock", 1)
		p.notice("已停靠" + z.port.Name + "，舰船整备完成")
	case "jump":
		*jumps = append(*jumps, p)
	case "mine":
		z.cutOre(p, e)
	case "sample":
		z.sample(p, e)
	case "salvage", "recover", "breach":
		z.interact(p, e)
	}
}

func (z *sector) dock(p *pilot) {
	p.clearPortClock()
	p.suspendSystems()
	p.service = mobileBayAccess{}
	p.convoyAccept = nil
	p.incoming = battleTrace{}
	p.cancelDestruction()
	p.releaseJump(z.world.now())
	p.castLoose()
	p.endSoundings()
	p.expose("停靠", z.world.gateTime())
	p.endSling()
	p.survey = nil
	p.intakes = intakeTimers{}
	z.standDown(p)
	p.haze = disruption{}
	z.withdrawGroup(p)
	z.cancelEffects(p)
	p.Combat = monitor{}
	z.dismissPatrol(p)
	p.Law.Response, p.Law.Intercept = 0, 0
	p.inviter, p.Invite = nil, challenge{}
	z.dismiss(p, false)
	p.retire("进站或救援，计时终止")
	p.endCombat()
	p.stop()
	p.rest()
	z.visibilityChanged, z.fresh = true, true
	p.Docked, p.Action = true, "docked"
	p.Citadel, p.DockName = 0, ""
	p.ship.X, p.ship.Y, p.ship.Z = z.port.X, z.port.Y, z.port.Z
	p.restore()
}
