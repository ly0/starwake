package sim

import (
	"fmt"
	"math"
)

// The objective and warnings are public. Contribution and AI target scores
// stay server-owned. All positions use exactly the flight integrator's km.
type raidState struct {
	Objective *operationGoal `json:"objective,omitempty"`
	Reef      int            `json:"reef,omitempty"`
	Waves     int            `json:"waves,omitempty"`
	Post      int64          `json:"post,omitempty"`
	Name      string         `json:"name"`
	Level     int            `json:"level"`
	Wave      int            `json:"wave"`
	Size      int            `json:"size"`
	Remaining int            `json:"remaining"`
	Next      int            `json:"next"`
	Time      int            `json:"time"`
	ID        string         `json:"id"`
	Pulse     int            `json:"pulse"`
	X         float64        `json:"x"`
	Y         float64        `json:"y"`
	Z         float64        `json:"z,omitempty"`
	Radius    float64        `json:"radius"`
}
type encounter struct {
	fallen    uint32
	marks     map[*Entity]*guardCredit
	ward      *wardGroup
	transient bool
	raidState
	source     *site
	units      []*npc
	credit     map[string]int
	restored   map[string]int
	scale      int
	pulseTimer int
	// A three-chamber dive shares one absolute server deadline even
	// across idle sectors, snapshots and a character reconnect.
	ends int64
}

func (z *sector) state() *raidState {
	if r := z.space.raid; r != nil {
		return &r.raidState
	}
	return nil
}
func (z *sector) announce(s string) {
	for _, p := range z.pilots {
		p.notice(s)
	}
	z.fresh = true
}
func (z *sector) begin(p *pilot, s *site) {
	l := clamp(p.difficulty, 1, 3)
	strength := 0
	for _, u := range z.pilots {
		if !u.Docked && !u.masked() && !u.crossing() && distance(&u.ship, &s.Entity) < 15 {
			strength++
		}
	}
	r := &encounter{
		raidState: raidState{Name: [3]string{"静海回声", "暗潮侵入", "恒星之墓"}[l-1], Level: l, Next: 15, Time: 1500, ID: s.ID},
		source:    s, credit: make(map[string]int), restored: make(map[string]int), scale: [3]int{100, 218, 425}[l-1] + 32*min(11, max(0, strength-1)),
	}
	z.space.raid = r
	z.announce(fmt.Sprintf("%s 开启 · %s 正在呼叫增援", r.Name, p.ship.Name))
}

func (z *sector) spawn(r *encounter) {
	r.Wave++
	r.units = nil
	current := (r.Wave - 1) * salvageSlots
	if r.automata() {
		r.marks = make(map[*Entity]*guardCredit)
	}
	add := func(name string, variant, health, shield int, angle float64) {
		idx := current
		current++
		if r.fallen&(1<<idx) != 0 {
			return
		}
		kind := "raider"
		if variant == 4 {
			kind = "warden"
		}
		z.space.serial++
		eid := z.localID(fmt.Sprintf("unit-%x", z.space.serial))
		for z.objects[eid] != nil {
			z.space.serial++
			eid = z.localID(fmt.Sprintf("unit-%x", z.space.serial))
		}
		if weather, _ := z.climate(); weather == 2 {
			health = health * 3 / 2
		} else if weather == 4 {
			shield = shield * 3 / 2
		}
		h := health * r.scale / 100
		e := Entity{ID: eid, Name: name, Kind: kind, Variant: variant, HP: h, MaxHP: h, Shield: shield * r.scale / 100,
			X: r.source.X + 7*math.Cos(angle), Y: r.source.Y + 7*math.Sin(angle)}
		if r.ward != nil {
			if r.automata() {
				e.Livery = 64
			}
			r.ward.offset(&e, angle)
		}
		a := &npc{Entity: e, home: e, cooldown: 5}
		r.units = append(r.units, a)
		if r.marks != nil {
			r.marks[&a.Entity] = &guardCredit{index: idx}
		}
		z.objects[eid] = &a.Entity
	}
	if r.ward != nil {
		r.ward.deploy(r.Wave, add)
		if r.Wave == 3 {
			r.pulseTimer = 28
		}
	} else {
		switch r.Wave {
		case 1:
			add("空鸣游弋体", 1, 65, 10, .52)
			add("空鸣破片", 1, 60, 12, 3.09)
		case 2:
			add("潜光护卫", 2, 126, 36, 1.7)
			add("相移修复体", 3, 66, 18, 2.6)
		case 3:
			add("门阙 · 寂海守望者", 4, 346, 112, 4.6)
			if r.Level >= 2 {
				add("相移修复体", 3, 72, 21, .66)
			}
			if r.Level >= 3 {
				add("潜光护卫", 2, 132, 42, 2.7)
			}
			r.pulseTimer = 28
		}
	}
	r.Size, r.Remaining = len(r.units), len(r.units)
	if farKind(z.info.Orbit) == outcrop || farKind(z.info.Orbit) == frostField {
		z.announce("碎冰与陨石间出现一队警戒舰")
	} else if farAddress(z.info.Orbit) {
		z.announce(fmt.Sprintf("警戒群 %d / %d · %d 艘进入航区", r.Wave, r.lastWave(), r.Size))
	} else {
		z.announce(fmt.Sprintf("裂隙波次 %d / 3 · %d 个信号进入航区", r.Wave, r.Size))
	}
}

func (z *sector) support(p, q *pilot, amount int) {
	r := z.space.raid
	if r == nil || r.credit[q.ID] == 0 || distance(&p.ship, &r.source.Entity) > assistKM {
		return
	}
	if g := z.battle; g != nil && g.raid == r {
		if p != q && g.record.live(z.world.now()) {
			g.contribute(p, amount, 1)
		}
		return
	}
	r.credit[p.ID] += amount
	r.restored[p.ID] += amount
}

func (z *sector) hitInvader(p *pilot, e *Entity, damage int) {
	r := z.space.raid
	if r == nil || e.HP <= 0 {
		return
	}
	if weather, penalty := z.climate(); p != nil && weather >= 0 && weather != 3 && p.Active%4 == weather%4 {
		damage = damage * (100 + penalty) / 100
	}
	z.shareInvaderHit(r, p, e, damage)
}
func (z *sector) shareInvaderHit(r *encounter, p *pilot, e *Entity, damage int) {
	if damage <= 0 || r == nil || e.HP <= 0 {
		return
	}
	if g := z.battle; g != nil && g.raid == r {
		g.shoot(z, p, e, damage)
		return
	}
	r.marks[e].record(p, min(e.HP+e.Shield, damage))
	if p != nil {
		r.credit[p.ID] += min(e.HP+e.Shield, damage)
	}
	if !absorb(&e.Shield, &e.HP, damage) {
		return
	}
	if p != nil && e.Kind != "warden" {
		z.systemActivity(1, 0, 0)
	}
	r.Remaining--
	if e.Kind == "warden" {
		r.Pulse = 0
	}
	if v := r.marks[e]; v != nil {
		z.fallAt(r, e, v)
	} else if farKind(z.info.Orbit) != abyss && !r.transient {
		z.wreck(e)
	}
	delete(z.objects, e.ID)
	for _, u := range z.pilots {
		if !r.transient && p != nil && (u == p || u.Fire == e.ID && distance(&u.ship, e) <= u.AttackRange+.001) {
			u.progress("kill", 1)
		}
		u.cease(e.ID)
	}
	if r.Post != 0 {
		z.retireWatch(r, p, e)
		return
	}
	if r.Remaining == 0 {
		if r.transient || r.Wave >= r.lastWave() {
			z.finish(r, true)
			return
		}
		if farAddress(z.info.Orbit) {
			h := &z.world.hub
			h.Lock()
			s := h.stage(z.realm(), z.info.Orbit)
			if s.ID == z.pocketID && s.live(z.world.now()) && s.guards(z.info.Orbit) {
				s.Wave = r.Wave
				h.setSite(s)
			}
			h.Unlock()
		}
		r.Next = 20
		z.announce("波次清除 · 4 秒后出现新信号")
	}
}

func (z *sector) finish(r *encounter, success bool) {
	if r.transient {
		z.leaveCovert(r)
		return
	}
	if farAddress(z.info.Orbit) && z.pocketID != 0 {
		z.clearRoom(r, success)
		return
	}
	for _, a := range r.units {
		delete(z.objects, a.ID)
	}
	if success {
		winners := 0
		for _, p := range z.pilots {
			record := r.standing(p)
			if record.State != "ready" {
				if record.Points > 0 {
					p.notice(record.missed())
				}
				continue
			}
			qty := [3]int{1, 2, 4}[r.Level-1]
			pay := min([3]int{14800, 36800, 78600}[r.Level-1], maxBalance-p.Credits)
			if b := p.insignia.Load(); b != nil {
				pay = min(maxBalance-p.Credits, pay*(100+8*b.Projects[1])/100)
			}
			p.Credits += pay
			loot := min(qty, p.room())
			if loot > 0 {
				p.adjust(relic, loot)
			}
			if loot < qty {
				p.Reserve += qty - loot
				p.notice("结晶暂存保险库，入港后可领取")
			}
			p.Standing += 35 * r.Level
			p.progress("surge", 1)
			p.write(z.world.now(), "裂隙 · "+r.Name, pay)
			p.notice(fmt.Sprintf("会战结算 · +%d CR，潮汐结晶 × %d · 贡献 %d，含修复 %d", pay, qty, record.Points, record.Repairs))
			winners++
		}
		z.announce(fmt.Sprintf("%s 已关闭 · %d 位舰长记录在册", r.Name, winners))
	} else {
		z.announce("裂隙已坍缩，本次清剿逾时")
	}
	z.retire(r.source)
	z.space.raid = nil
	z.space.cooldown = 200
}

// Wing roles differ: seekers orbit, bruisers pursue, menders prioritize a
// damaged ally, the warden telegraphs an area pulse at the target's last fix.
func (z *sector) tickRaid(frame uint64) {
	r := z.space.raid
	if r.ends != 0 {
		r.Time = max(0, 5*int(r.ends-z.world.now()))
	} else {
		r.Time--
	}
	if r.Time <= 0 {
		if r.Post != 0 {
			z.leavePost(r.Post)
			return
		}
		z.finish(r, false)
		return
	}
	if r.Next > 0 {
		r.Next--
		if r.Next == 0 {
			z.spawn(r)
		}
		return
	}
	if r.Pulse > 0 {
		r.Pulse--
		if r.Pulse == 0 {
			center := Entity{X: r.X, Y: r.Y, Z: r.Z}
			z.impact(&r.source.Entity, &center, "nova", 0)
			for _, p := range z.pilots {
				if !p.inCapsule() && !p.Docked && !p.masked() && !p.crossing() && distance(&p.ship, &center) <= r.Radius && (z.port.Kind != "station" || distance(&p.ship, &z.port) > 5) {
					z.hitPilot(p, 52*r.Level, &r.source.Entity)
				}
			}
		}
	}
	distanceLimit := 24.
	if r.automata() {
		distanceLimit = 86.
	}
	if r.transient {
		distanceLimit = 30.
	}
	var assigned guardAllocation
	assigned.allocate(r.ward)
	for i, a := range r.units {
		if a.HP <= 0 {
			continue
		}
		z.wardMend(r, a, frame)
		if a.cooldown > 0 {
			a.cooldown--
		}
		if a.Variant == 3 {
			var low *npc
			for _, u := range r.units {
				if u != a && z.npcAccepts(&a.Entity, u.ID) && u.HP > 0 && u.HP < u.MaxHP && z.targetBands(&u.Entity).missing(armorBand) > 0 && (low == nil || u.HP*low.MaxHP < low.HP*u.MaxHP) {
					low = u
				}
			}
			if low != nil {
				a.dropMarks()
				a.Action, a.Target = "link", low.ID
				_, close := z.follow(a, &low.Entity, npcDrive(3, 1900), 5*z.npcLock(&a.Entity))
				if close && a.cooldown == 0 && z.energize(&a.Entity, 3) {
					z.mendVessel(&a.Entity, &low.Entity, 9*r.Level)
					a.cooldown = 9
				}
				continue
			}
		}
		var prey *pilot
		score := math.MaxFloat64
		for _, p := range z.pilots {
			if !eligible(z, p, r, distanceLimit*z.npcLock(&a.Entity)) || !z.npcAccepts(&a.Entity, p.ID) {
				continue
			}
			v := distance(&p.ship, &a.Entity) - math.Min(7, float64(r.credit[p.ID])*.015)
			if r.automata() {
				v -= math.Min(16., float64(r.restored[p.ID])*.025+float64(r.credit[p.ID])*.018)
				v += float64(riftMix(int(pilotPhase(p.ID)), int(frame/55)+i)%280) * .01
			}
			if assigned.primary != nil {
				v += float64(assigned.primary[p]) * 250
				if a.field.primary == p {
					v -= 12
				}
			}
			if p.ID == a.Target {
				v -= 2.5
			}
			if v < score || v == score && prey != nil && p.ID < prey.ID {
				prey = p
				score = v
			}
		}
		if r.Post != 0 && prey == nil {
			z.forceBack(r, a)
			if z.space.raid == nil {
				return
			}
			continue
		}
		if prey == nil {
			a.dropMarks()
			a.Action, a.Target = "patrol", ""
			z.follow(a, &a.home, npcDrive(0, 1800), .3)
			continue
		}
		if z.patrolAir(r, a, prey) {
			continue
		}
		a.Action, a.Target = "attack", prey.ID
		variant := a.Variant
		reach := z.npcReach(&a.Entity, []float64{0, 6.5, 7, 9, 12}[variant])
		if assigned.primary != nil {
			assigned.primary[prey]++
			z.weave(a, prey, r, i, reach, frame)
			assigned.secondaryMark(z, r, a, prey, frame)
			if !z.scanMark(a, prey, frame) {
				a.Action = "approach"
				continue
			}
		} else if variant == 1 {
			angle := float64(frame%1000)*math.Pi/42 + math.Pi*float64(i)
			pos := Entity{X: prey.ship.X + 5*math.Cos(angle), Y: prey.ship.Y + 5*math.Sin(angle), Z: prey.ship.Z}
			z.follow(a, &pos, npcDrive(1, 2300), 0)
		} else {
			z.follow(a, &prey.ship, npcDrive(0, 1350), max(.1, reach-1))
		}
		if variant == 4 {
			r.pulseTimer--
			if r.pulseTimer <= 0 && r.Pulse == 0 && z.energize(&a.Entity, 4) {
				r.Pulse = 21
				r.pulseTimer = 57
				if a.HP*2 < a.MaxHP {
					r.pulseTimer = 40
				}
				r.X, r.Y, r.Z = prey.ship.X, prey.ship.Y, prey.ship.Z
				r.Radius = 4.1 + .6*float64(r.Level)
				for _, p := range z.pilots {
					if distance(&p.ship, &r.source.Entity) < 31 {
						p.notice("警报 · 守望者脉冲正在汇聚，请立即离开橙色区域")
					}
				}
				z.fresh = true
			}
		}
		if weather, penalty := z.climate(); weather == 3 {
			reach *= 1 - .01*float64(penalty)
		}
		if distance(&a.Entity, &prey.ship) <= reach && a.cooldown == 0 && z.energize(&a.Entity, 2) {
			damage := [...]int{0, 5, 12, 4, 14}[variant]
			if variant == 4 && a.HP*2 < a.MaxHP {
				damage += 4
			}
			applied := damage * (r.Level + 1) / 2
			if z.shelf != nil {
				v := prey.velocity.cross(separationVector(&a.Entity, &prey.ship).direction()).length()
				size := float64(max(12, z.signature(&prey.ship)))
				loss := v * 15 / (size * z.trackingFactor(&a.Entity))
				applied = max(1, int(math.Round(float64(applied)/(1+loss*loss))))
			}
			z.hitPilot(prey, z.npcHit(&a.Entity, applied), &a.Entity)
			a.cooldown = 7
		}
	}
}
