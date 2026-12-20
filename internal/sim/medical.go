package sim

import "fmt"

// A dead ship and a dead pilot are different events. This receipt also
// survives a disconnect before the first post-loss scene reaches the client.
type escapeReport struct {
	Record   int64  `json:"record,omitempty"`
	At       int64  `json:"at"`
	Mode     string `json:"mode"`
	Hull     int    `json:"hull"`
	Cause    string `json:"cause,omitempty"`
	Home     int    `json:"home"`
	Insured  bool   `json:"insured,omitempty"`
	Lost     int    `json:"lost,omitempty"`
	Saved    int    `json:"saved,omitempty"`
	Implants int    `json:"implants,omitempty"`
	HullRef  string `json:"hullRef,omitempty"`
}

func (r *escapeReport) valid() bool {
	if r == nil {
		return true
	}
	if r.Record < 0 || r.Record > 1<<52 || r.At < 0 || r.At > 1<<52 || !validPort(r.Home) || r.Hull < 0 || r.Hull >= vehicleCount || len(r.Cause) > 160 || r.Implants < 0 || r.Implants > 10 || r.Lost < 0 || r.Saved < 0 || len(r.HullRef) > 36 {
		return false
	}
	switch r.Mode {
	case "eject", "loss":
		return r.Hull < hullCount
	case "medical", "abyss":
		return true
	}
	return false
}

// The pilot id remains stable in chat, fleets and the directory. The body
// acquired by a targeting computer does not. Cancel queued impacts before
// reusing &p.ship so a burst cannot hit both the ship and its capsule.
func (z *sector) clearVehicle(p *pilot) {
	z.detachLock(&p.ship)
	z.clearSystems(p)
	p.clearPortClock()
	p.PodDeadline = 0
	p.incoming = battleTrace{}
	now := z.world.now()
	for _, other := range z.pilots {
		if other != p {
			other.cease(p.ID)
			if other.Fire == p.ID {
				other.Fire = ""
			}
			if other.Sensors.Fire == p.ID {
				other.Sensors.Fire = ""
			}
			for _, d := range other.air {
				if d.Target == p.ID {
					d.Target = ""
				}
			}
		}
	}
	p.releaseJump(now)
	p.castLoose()
	p.endSoundings()
	p.expose("离舰", z.world.gateTime())
	p.endSling()
	p.survey = nil
	p.lattice = nil
	p.salvagers = nil
	p.Reclaim = nil
	p.practice = nil
	p.listen = nil
	p.intakes = intakeTimers{}
	z.standDown(p)
	p.haze = disruption{}
	z.withdrawGroup(p)
	z.cancelEffects(p)
	p.Combat = monitor{}
	z.dismissPatrol(p)
	p.Law.Response, p.Law.Intercept = 0, 0
	z.dismiss(p, false)
	p.retire("离舰，计时终止")
	if z.rescue != nil {
		z.leaveRescue(p.ID)
	}
	p.Rack.Switches = switchState{}
	p.endCombat()
	p.stop()
	p.rest()
	p.voyage = transit{}
	p.feed = probeFeed{}
	p.sleeves = compactCases{}
	p.ship.Fire, p.ship.Target = "", ""
	p.ship.Action = "idle"
	p.ship.Flare, p.ship.Barrier = false, false
	p.ship.Wake = wake{}
	p.ship.Touch = [3]int32{}
	p.ship.Offer, p.ship.Units = 0, 0
	p.fresh, z.fresh, z.visibilityChanged = true, true, true
}

// Removing the school ship must not materialise an unassigned duplicate.
// An empty capsule can request its civilian replacement in a regular port.
func (p *pilot) detachVehicle() retainedHull {
	old := p.Active
	parked := p.reserveHull(0, old)
	p.Engine.Tanks[old] = [4]int{}
	if old == 0 {
		p.NoStarter = true
	}
	p.Active, p.LastShip = capsuleClass, 0
	p.setStats()
	p.restore()
	p.dirty()
	return parked
}

func (p *pilot) requestStarter(c Command, now int64) {
	if !p.Docked || p.Citadel != 0 || p.grid.port.Kind != "station" || !p.inCapsule() || !p.NoStarter || c.Origin != p.berth()+1 || c.Mode != "school" {
		p.notice("仅可在普通空间站为缺失的初始舰申领替补")
		return
	}
	if p.capsuleWait(now) {
		return
	}
	p.deliverHull(0)
	p.write(now, "学院补发 · "+codex.Hulls[0].Name, 0)
	p.notice("初始舰已补发至本港，请在私人机库中登舰")
}

// Insurance covers commodities, not a hull or its installed hardware.
// Recovery returns surviving cargo to a real locker. A zero-volume capsule
// must never inherit freight, special reservations or cargo capacity.
func (z *sector) recoverFreight(p *pilot, r *escapeReport, log *lossLog) {
	if p.Manifest != 0 {
		z.world.breakSeal(p, r.At)
	}
	if p.Task.Units > 0 {
		p.Task = assignment{}
		p.notice("随舰任务货物损毁，运输委托已终止")
	}
	r.Insured = p.Insured
	p.Insured = false
	log.Insured = r.Insured
	if p.loaded() > 0 || p.Active == 5 && len(p.Truss) > 0 {
		h := &z.world.hub
		h.Lock()
		a := h.Markets.account(p.ID)
		box := a.at(r.Home)
		if p.printCargo > 0 && a.Press != nil {
			for i, b := range a.Press.Blueprints {
				if b.Port == printHold {
					a.Press.Blueprints[i].Port = r.Home
					log.Prints++
					log.PrintStatus = "home"
					r.Saved++
				}
			}
			a.Press.Ref = min(a.Press.Ref+1, maxEquipmentOrder)
			p.printCargo = 0
		}
		deposit := func(k, qty int, dst *int) {
			n := min(qty, max(0, maxDeposit-*dst))
			*dst += n
			r.Saved += n
			r.Lost += qty - n
			log.rescued(k, qty, n, "cargo")
		}
		for i := range p.Items {
			n := p.balance(i)
			left := n
			if !r.Insured && (i == ore || codex.Goods[i].Tradable) {
				left -= n / 2
				r.Lost += n / 2
				log.line(i, n/2, "cargo", "space", 0)
			}
			deposit(i, left, &box.Items[i])
		}
		for k, n := range p.Crates {
			if n > 0 {
				deposit(parcelOffset+k, int(n), &box.Parcels[k])
			}
		}
		for i, n := range p.Books.Hold {
			if n > 0 {
				deposit(parcelOffset+bookKey+i, int(n), &box.Parcels[bookKey+i])
			}
		}
		for i, n := range p.Equipment.Cargo {
			if n > 0 {
				deposit(partOffset+i, int(n), &box.Parts[i])
			}
		}
		stash := func(stock stockpile, src string) {
			for _, k := range stock.ids() {
				n := stock[k]
				saved := min(n, max(0, warehouseCeiling(k)-box.Kits[k]))
				if saved > 0 {
					box.Kits.add(k, saved)
				}
				r.Saved += saved
				r.Lost += n - saved
				log.rescued(k, n, saved, src)
			}
		}
		stash(p.Load, "cargo")
		for _, f := range p.Prisms {
			log.rollPiece(f, "cargo", 0)
			r.Lost++
		}
		p.Prisms = nil
		if p.Active == 5 {
			stash(p.Truss, "truss")
			p.Truss = nil
		}
		if a.Deals < maxEquipmentOrder {
			a.Deals++
		}
		h.Unlock()
	}
	p.Items = inventory{}
	p.Cargo, p.Freight = 0, 0
	p.Books.Hold = shelf{}
	p.Crates = parcelHold{}
	p.Load = nil
	clear(p.Equipment.Cargo[:])
	p.Rescue.Mask, p.Rescue.Port, p.Rescue.Incident = 0, 0, ""
}

// Voluntary launch and emergency separation leave the wreck or empty
// ship at the original coordinates. The capsule launches 65 m beyond the
// hull envelope. Try both normals before the other axes at a grid edge.
func (p *pilot) separateCapsule(radiusM int) {
	at, f := p.position(), p.flightSpace()
	d := float64(radiusM+65) / 1000
	for _, off := range [...]axis3{{0, 0, d}, {0, 0, -d}, {d, 0, 0}, {-d, 0, 0}, {0, d, 0}, {0, -d, 0}} {
		q := at.add(off)
		if f.holds(q) && !f.body.occupied(q, f.radius) {
			p.ship.X, p.ship.Y, p.ship.Z = q.x, q.y, q.z
			return
		}
	}
	// No clear normal inside dense station geometry. Retain a legal
	// small-ship position rather than moving through a solid wall.
	p.clearSavedFix()
}

func (z *sector) loseShip(p *pilot, attacker *Entity, now int64) {
	report := &escapeReport{At: now, Mode: "loss", Hull: p.Active, Cause: attacker.Name, Home: p.homePort()}
	r := z.newLoss(p.ID, p.ship.Name, "loss", p.Active, &p.incoming, attacker, now)
	at, face, fuel := p.position(), p.face, p.Engine.Tanks[p.Active]
	z.breakDeck(r, &p.ship, p.Decks[p.Active])
	p.setDeck(p.Active, nil)
	z.recoverFreight(p, report, r)
	z.clearVehicle(p)
	p.progress("loss", 1)
	r.equipment(p.detachVehicle(), fuel)
	z.archiveLoss(r, at, face)
	p.separateCapsule((codex.Hulls[report.Hull].RadiusMM + 999) / 1000)
	report.Record = r.ID
	p.Escape = report
	// A capsule may warp away immediately. Docking, boarding and
	// jumping are session changes, even after involuntary separation.
	p.vehicleHandover("loss", now)
	p.write(now, "舰船损失 · "+codex.Hulls[report.Hull].Name, 0)
	p.notice("舰船已被 " + attacker.Name + " 击毁 · 太空舱已脱离，请立即跃迁至安全地点")
	if report.Saved > 0 {
		p.notice(fmt.Sprintf("物流救援 · %d 件送至%s，另有 %d 件未送回", report.Saved, whereShip(report.Home), report.Lost))
	}
}

func (z *sector) activateMedical(p *pilot, report *escapeReport) {
	z.clearVehicle(p)
	if p.Institute != nil {
		for _, id := range p.Institute.Implants {
			if id != 0 {
				report.Implants++
			}
		}
	}
	p.loseBody()
	if report.Mode == "abyss" && report.Hull < hullCount {
		p.boardWard(report.Home, report.Hull)
	}
	p.syncImplants()
	p.TransferUntil = 0
	p.beginHandover("medical")
	p.hospital = report.Home + 1
	p.Escape = report
	p.PodDeaths++
	z.dock(p)
	p.write(report.At, "医疗克隆复苏 · "+whereShip(report.Home), 0)
	p.notice(fmt.Sprintf("太空舱被毁 · 已在%s复苏，损失 %d 枚植入体，保留技能与备用克隆", whereShip(report.Home), report.Implants))
}

func (z *sector) capsuleHit(p *pilot, attacker *Entity, now int64) {
	r := z.newLoss(p.ID, p.ship.Name, "medical", capsuleClass, &p.incoming, attacker, now)
	r.implants(p)
	z.archiveLoss(r, p.position(), p.face)
	z.activateMedical(p, &escapeReport{Record: r.ID, At: now, Mode: "medical", Hull: capsuleClass, Cause: attacker.Name, Home: p.homePort()})
}

// An otherwise stranded capsule may initiate a return at the cost of its
// active body. Arm only with a fresh on-grid acknowledgement. The countdown
// belongs to this live pilot session, never to a ship or a saved profile.
const podCountdownMS = 120_000

func interruptsDestruct(action string) bool {
	switch action {
	case "align", "slip", "cross", "spool", "jump", "dock", "docked":
		return true
	}
	return false
}
func (p *pilot) cancelDestruction() {
	if p.PodDeadline != 0 {
		p.PodDeadline = 0
		p.fresh = true
		p.notice("太空舱自毁已取消")
	}
}
func (z *sector) orderDestruction(p *pilot, c Command) {
	if c.Mode == "cancel" {
		p.cancelDestruction()
		return
	}
	implants := 0
	if p.Institute != nil {
		for _, k := range p.Institute.Implants {
			if k != 0 {
				implants++
			}
		}
	}
	if !p.inCapsule() || p.Docked || p.hospital != 0 || c.Mode != "space" || c.Note != "loseCurrentBody" || c.Origin != p.sector+1 || c.Value != z.info.Orbit || c.Item != capsuleClass || c.Ref != int64(p.homePort()+1) || c.Slot != implants {
		p.notice("驾驶员或航区已变化，请重新确认太空舱自毁")
		return
	}
	if interruptsDestruct(p.Action) || p.receiving() || p.veiled() || farKind(z.info.Orbit) == abyss {
		p.notice("请先结束当前航程，再启动自毁")
		return
	}
	if p.PodDeadline == 0 {
		p.PodDeadline = z.world.gateTime() + podCountdownMS
		p.fresh = true
		p.notice("太空舱将在 120 秒后自毁，跃迁会取消自毁")
	}
}
func (z *sector) destructTick(p *pilot) {
	if !p.inCapsule() || p.Docked || interruptsDestruct(p.Action) {
		p.cancelDestruction()
		return
	}
	if z.world.gateTime() < p.PodDeadline {
		return
	}
	z.impact(&p.ship, &p.ship, "shatter", 0)
	z.capsuleHit(p, &Entity{Name: "太空舱自毁"}, z.world.now())
}
