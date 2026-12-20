package sim

import (
	"fmt"
	"math"
)

const (
	opLeaderDown = 1 << iota
	opCoreDown
	opRunnerLost
	opCivilianDown
	opRare
)

func (g *operationGrid) restoreUnit(z *sector, m operationUnit) {
	kind := "raider"
	if m.Role == "cargo" || m.Role == "clear" {
		kind = "trader"
	}
	if m.Style == 4 {
		kind = "warden"
	}
	e := Entity{ID: z.localID(fmt.Sprintf("op%x-e%d", g.record.ID, m.Slot)), Kind: kind, Variant: m.Style, Class: m.Hull, Livery: opLivery, Name: m.Call,
		MaxHP: m.Max, HP: m.HP, Shield: m.Shield, peakShield: m.Peak, framesLost: m.Breach, RimM: m.Rim, X: m.XYZ[0], Y: m.XYZ[1], Z: m.XYZ[2]}
	a := &npc{Entity: e, home: e, cooldown: m.Next}
	a.helm.velocity = axis3{m.Velocity[0], m.Velocity[1], m.Velocity[2]}
	z.objects[e.ID] = &a.Entity
	g.raid.units = append(g.raid.units, a)
	g.meta[&a.Entity] = m
}
func (g *operationGrid) spawn(z *sector, role string) {
	v, a := g.record, g.record.plan()
	if v.Serial >= 200 || len(g.raid.units) >= 32 {
		return
	}
	v.Serial++
	hull, style, hp, shield, name := 8, 1, 44, 12, "巡游艇"
	switch role {
	case "heavy":
		hull, style, hp, shield, name = 56, 2, 106, 35, "护卫舰"
	case "rare":
		hull, style, hp, shield, name = 68, 2, 122, 53, "密钥护航舰"
	case "captain":
		hull, style, hp, shield, name = 68, 2, 138, 44, "领航舰"
		if a.ID == opScoutContract {
			name = "联络船"
		}
		if a.ID == opDuel {
			hull, name, hp = 24, "王牌截击手", 154
		}
	case "drain":
		hull, style, hp, shield, name = 72, 2, 87, 18, "中和舰"
	case "snare":
		hull, style, hp, shield, name = 20, 1, 72, 18, "牵制艇"
	case "sapper":
		hull, style, hp, shield, name = 40, 2, 73, 20, "破袭舰"
	case "charger":
		hull, style, hp, shield, name = 28, 3, 72, 24, "供电中继舰"
	case "medic":
		hull, style, hp, shield, name = 28, 3, 53, 18, "远程维修舰"
	case "runner":
		hull, style, hp, shield, name = 208, 2, 130, 37, "走私运输舰"
	case "node":
		hull, style, hp, shield, name = 52, 2, 103, 39, "供电枢纽"
		if a.Rule == "mother" || a.Rule == "bastion" {
			name = "相位反射器"
		}
	case "core":
		hull, style, hp, shield, name = 112, 4, 264, 98, "拆解母机"
		switch a.Rule {
		case "hack":
			hull, name, hp, shield = 72, "发报舰", 168, 58
		case "bastion":
			hull, name, hp, shield = 168, "封锁旗舰", 545, 165
		case "mother":
			hull, name, hp, shield = 191, "黯星母舰", 910, 225
		}
	case "anchor":
		hull, style, hp, shield, name = 112, 4, 266, 88, "蜂群母体"
	}
	prefix := a.doctrine(v.Star).Name
	if a.Rule == "swarm" || a.combatLink() {
		hp += shield / 2
		shield = 0
	}
	if role == "runner" {
		name += fmt.Sprintf(" %02d", v.Wave)
	}
	if role == "node" {
		name += fmt.Sprintf(" %02d", g.counts("node")+1)
	}
	factor := [6]int{0, 60, 102, 152, 268, 450}[a.Grade]
	if a.Rule == "mother" {
		factor = 670
	}
	if a.ID == opDuel {
		factor = 88
	}
	if schoolSpace(v.Star) {
		factor = min(factor, 52)
	}
	hp = max(1, hp*factor/100)
	shield = shield * factor / 100
	phase := (float64(riftMix(int(v.ID), v.Serial)%1700)*.001 + float64(v.Serial)*2.4)
	orbit := 8.0 + float64(v.Serial%3)*1.4
	if role == "node" {
		phase, orbit = float64(g.counts("node"))*2.095+1.2, 10
	}
	if role == "core" {
		phase, orbit = math.Pi*.6, 14.2
	}
	if role == "runner" {
		phase, orbit = .2+float64(v.Wave-1)*math.Pi, 5.2
	}
	if a.combatLink() {
		orbit += 4
	}
	if a.Grade == 1 {
		orbit *= .6
	}
	loc := [3]float64{orbit * math.Cos(phase), orbit * math.Sin(phase), 1.65 * math.Sin(3*phase)}
	g.restoreUnit(z, operationUnit{Slot: v.Serial, Role: role, Style: style, Hull: hull, Call: prefix + " · " + name, HP: hp, Max: hp, Shield: shield, Peak: shield, Rim: (codex.Hulls[hull].RadiusMM + 999) / 1000, Next: 5, XYZ: loc})
}
func (g *operationGrid) deploy(z *sector) {
	v := g.record
	a := v.plan()
	if v.Wave >= a.Waves {
		return
	}
	v.Wave++
	wave := v.Wave
	launch := func(names ...string) {
		for _, x := range names {
			g.spawn(z, x)
		}
	}
	switch a.Rule {
	case "drives":
		if wave == 1 {
			launch("light", "sapper")
		} else {
			launch("sapper", "snare")
		}
	case "balance":
		launch("charger")
		if wave == 1 {
			launch("drain")
		} else {
			launch("light")
		}
	case "inspect":
		g.convoy(z)
	case "sweep":
		if wave == 1 {
			launch("light")
		} else {
			launch("light", "light")
		}
	case "head":
		if wave == 1 {
			launch("light")
			if a.Grade >= 2 {
				launch("heavy")
			}
		} else if wave == 2 {
			launch("captain")
			if a.Grade >= 2 {
				launch("snare")
			}
		} else {
			launch("medic", "heavy")
		}
	case "duel":
		launch("captain", "snare", "medic")
	case "swarm":
		if wave == 4 {
			launch("anchor", "heavy", "snare")
		} else {
			launch("light", "heavy")
			if wave > 1 {
				launch("drain")
			}
			if wave == 3 {
				launch("medic")
			}
		}
	case "guard", "mine", "recover":
		launch("sapper", "light")
		if wave > 1 {
			launch("sapper")
		}
		if wave > 2 {
			launch("heavy")
		}
	case "haul":
		launch("runner", "light")
		if wave == 2 {
			launch("snare")
		}
	case "charge":
		launch("drain", "sapper")
		if wave > 1 {
			launch("light")
		}
		if wave > 2 {
			launch("medic")
		}
	case "hack":
		if wave == 1 {
			launch("core", "light", "snare")
		} else {
			launch("heavy", "light")
			if wave > 2 {
				launch("medic")
			}
		}
	case "relay", "mother", "bastion":
		if wave == 1 {
			launch("core", "node", "node")
			if a.Rule != "relay" {
				launch("node", "drain")
			}
			launch("medic")
		} else if wave%2 == 0 {
			launch("heavy", "snare")
		} else {
			launch("medic", "drain")
		}
	case "research":
		launch("sapper", "heavy")
		if wave == 2 || wave == 4 {
			launch("snare", "medic")
		}
		if wave == 3 || wave == 5 {
			launch("anchor", "drain")
		}
	}
	if v.Wave == a.Waves && a.Family == "alert" && v.Plan != opPatrol && riftMix(int(v.ID), v.Star)%6 == 0 {
		launch("rare")
		z.announce("截获加密呼号 · 额外护航舰携带潮汐结晶")
	}
	z.announce(fmt.Sprintf("第 %d / %d 波 · %s", v.Wave, a.Waves, a.Objective))
	z.fresh = true
}
func (g *operationGrid) shoot(z *sector, p *pilot, e *Entity, n int) {
	m, ok := g.meta[e]
	if !ok || n <= 0 || e.Kind == "trader" || e.Immortal || e.HP <= 0 || !g.record.live(z.world.now()) || z.objects[e.ID] != e {
		return
	}
	if p != nil && g.record.Plan == opDuel && !duelPilot(p.Active) {
		p.cease(e.ID)
		p.notice("该拦截线只接受护卫舰级交战")
		return
	}
	paid := min(n, e.HP+e.Shield)
	g.contribute(p, paid, 0)
	if p != nil && g.record.Crew[p.ID].Points > 0 && !g.record.Crew[p.ID].Sabotage {
		if m.Damage == nil {
			m.Damage = map[string]int{}
		}
		m.Damage[p.ID] = min(opPointCap, m.Damage[p.ID]+paid)
		g.meta[e] = m
	}
	if !absorb(&e.Shield, &e.HP, n) {
		return
	}
	if len(m.Damage) > 0 && m.Role != "core" && m.Role != "node" && m.Role != "anchor" && m.Role != "cargo" {
		z.systemActivity(1, 0, 0)
	}
	v := g.record
	switch m.Role {
	case "wanted":
		v.MissionWork.Arrested++
		z.announce("走私船已拦截 · 请继续查验其余货船")
	case "rare":
		v.Trigger |= opRare
	case "core":
		v.Trigger |= opCoreDown
		v.Pulse = 0
	case "captain":
		v.Trigger |= opLeaderDown
	case "runner":
		j := v.Wave - 1
		if j >= 0 && j < 2 && v.Lots[j] == 0 {
			v.LotAt[j] = [3]float64{e.X, e.Y, e.Z}
			g.lot(z, j, 12)
		}
		z.announce("运输舰已拦截 · 请靠近转运箱，取回复苏凝胶")
	case "anchor":
		v.Pulse = 0
	}
	delete(z.objects, e.ID)
	g.drop(z, e, m)
	g.raid.Remaining = max(0, g.raid.Remaining-1)
	for _, u := range z.pilots {
		if p != nil && (p == u || u.Fire == e.ID && distance(&u.ship, e) <= u.AttackRange+.001) {
			u.progress("kill", 1)
		}
		u.cease(e.ID)
	}
	if m.Role == "node" && g.counts("node") == 0 {
		z.announce("外接节点已全部断开 · 可攻击主目标")
		for _, u := range g.raid.units {
			if g.meta[&u.Entity].Role == "core" {
				u.Immortal = false
			}
		}
	}
	z.fresh = true
}
func (g *operationGrid) choose(z *sector, u *npc, frame uint64, m operationUnit) *pilot {
	var best *pilot
	score := math.MaxFloat64
	for _, p := range z.pilots {
		if p.inCapsule() || !eligible(z, p, g.raid, 85) || !z.npcAccepts(&u.Entity, p.ID) {
			continue
		}
		d := distance(&p.ship, &u.Entity)
		if d > 70*z.npcLock(&u.Entity) {
			continue
		}
		c := g.record.Crew[p.ID]
		val := d - math.Min(10, float64(c.Points)*.014) - math.Min(13, float64(c.Logistics)*.029)
		if u.Target == p.ID {
			val -= 3
		}
		if m.Role == "snare" || g.record.Plan == opNest {
			val += float64(riftMix(int(pilotPhase(p.ID)), m.Slot+int(frame/55))%450) * .01
		}
		if val < score || val == score && best != nil && p.ID < best.ID {
			best, score = p, val
		}
	}
	return best
}

// Sensor contacts with non-player ships use stable spawn slots. A new
// target or an ECM break restarts acquisition, including after a save/load.
// Slot -1 is the protected ship or deployment, 0 means no contact.
func (g *operationGrid) scanVessel(z *sector, u *npc, other *Entity, mark int) bool {
	m := g.meta[&u.Entity]
	if m.Mark != mark {
		resolution := [5]int{0, 620, 495, 385, 332}[u.Variant]
		m.Mark = mark
		m.Acquire = min(10000, acquisitionTicks(adjusted(resolution, z.npcLock(&u.Entity)), z.signature(other)))
	} else if m.Acquire > 0 {
		m.Acquire--
	}
	g.meta[&u.Entity] = m
	if m.Acquire > 0 {
		u.Action = "approach"
	}
	return m.Acquire == 0
}
func (g *operationGrid) hostileRepair(z *sector, u *npc) bool {
	var low *npc
	for _, x := range g.raid.units {
		if x == u || x.HP <= 0 || x.Immortal || x.HP == x.MaxHP || !z.npcAccepts(&u.Entity, x.ID) || distance(&u.Entity, &x.Entity) > 70*z.npcLock(&u.Entity) {
			continue
		}
		if low == nil || x.HP*low.MaxHP < low.HP*x.MaxHP {
			low = x
		}
	}
	if low == nil {
		return false
	}
	u.dropMarks()
	u.Action, u.Target = "link", low.ID
	_, near := z.follow(u, &low.Entity, npcDrive(1, 1500), 6*z.npcLock(&u.Entity))
	if g.scanVessel(z, u, &low.Entity, g.meta[&low.Entity].Slot) && near && u.cooldown == 0 && z.energize(&u.Entity, 3) {
		z.mendVessel(&u.Entity, &low.Entity, 3+g.record.plan().Grade*2)
		u.cooldown = 14
	}
	return true
}
func (g *operationGrid) fireAlly(z *sector, u *npc, m operationUnit) bool {
	e, v := g.ally, g.record
	if e == nil || e.HP <= 0 || !z.npcAccepts(&u.Entity, e.ID) || distance(&u.Entity, e) > 70*z.npcLock(&u.Entity) {
		return false
	}
	if m.Role != "sapper" && m.Role != "drain" && !(v.Plan == opAid && m.Role == "heavy") {
		return false
	}
	u.Action, u.Target = "attack", e.ID
	u.dropMarks()
	_, near := z.follow(u, e, npcDrive(0, 870), z.npcReach(&u.Entity, 6.5))
	if !g.scanVessel(z, u, e, -1) || u.cooldown != 0 || !near || !z.energize(&u.Entity, 3) {
		return true
	}
	if m.Role == "drain" && v.plan().Rule == "charge" {
		v.Energy = max(0, v.Energy-4)
		z.impact(&u.Entity, e, "null", 0)
	} else {
		n := 15 + v.plan().Grade*2
		if v.Plan == opAid {
			n = 29
		}
		if v.mine() {
			n = 9
		}
		n = z.npcHit(&u.Entity, n)
		z.impact(&u.Entity, e, "pulse", min(n, e.HP))
		e.HP = max(0, e.HP-n)
	}
	u.cooldown = 13
	return true
}
func (g *operationGrid) pulse(z *sector, frame uint64) {
	v := g.record
	if v.Pulse == 0 {
		return
	}
	v.Pulse--
	if v.Pulse != 0 {
		return
	}
	center := Entity{X: v.Blast[0], Y: v.Blast[1], Z: v.Blast[2]}
	src := &g.raid.source.Entity
	for _, u := range g.raid.units {
		if u.HP > 0 && u.Variant == 4 {
			src = &u.Entity
			break
		}
	}
	z.impact(src, &center, "nova", 0)
	for _, p := range z.pilots {
		if !p.inCapsule() && eligible(z, p, g.raid, 80) && distance(&p.ship, &center) <= g.raid.Radius {
			z.hitPilot(p, 14*v.plan().Grade, src)
		}
	}
}
func (g *operationGrid) moveEnemies(z *sector, frame uint64) {
	v, a := g.record, g.record.plan()
	if tug := g.tug; tug != nil && tug.HP > 0 {
		_, done := z.follow(tug, &Entity{X: 16.5, Y: 9, Z: 3.9}, npcDrive(tug.Class, 142), 0)
		tug.Action = "move"
		if done {
			tug.Action = "guard"
		}
	}
	g.pulse(z, frame)
	for i, u := range g.raid.units {
		if u.HP <= 0 {
			continue
		}
		m := g.meta[&u.Entity]
		if u.cooldown > 0 {
			u.cooldown--
		}
		if m.Freighter != 0 {
			g.transit(z, u, m)
			continue
		}
		if m.Role == "charger" && g.feed(z, u) {
			continue
		}
		if m.Role == "sapper" && v.Plan == opDrives && g.erode(z, u) {
			continue
		}
		if m.Role == "runner" {
			u.Action, u.Target = "move", ""
			end := Entity{X: 62 * float64(3-2*v.Wave), Y: 4, Z: 1}
			z.follow(u, &end, npcDrive(0, 360), 0)
			if u.X*u.X+u.Y*u.Y+u.Z*u.Z >= 45*45 {
				v.Trigger |= opRunnerLost
			}
			continue
		}
		if m.Role == "node" {
			u.Action = "guard"
			continue
		}
		if m.Role == "medic" && g.hostileRepair(z, u) {
			continue
		}
		if g.fireAlly(z, u, m) {
			continue
		}
		if m.Mark != 0 {
			m.Mark, m.Acquire = 0, 0
			g.meta[&u.Entity] = m
		}
		if a.Rule == "swarm" && frame%20 == 0 && u.HP < u.MaxHP/2 && z.energize(&u.Entity, 1) {
			z.mendVessel(&u.Entity, &u.Entity, 5)
		}
		prey := g.choose(z, u, frame, m)
		if prey == nil {
			u.dropMarks()
			u.Action, u.Target = "patrol", ""
			continue
		}
		u.Target, u.Action = prey.ID, "attack"
		reach := z.npcReach(&u.Entity, [...]float64{0, 6, 9, 9, 17}[u.Variant])
		if m.Role != "core" {
			z.weave(u, prey, g.raid, i, reach, frame)
		}
		if !z.scanMark(u, prey, frame) {
			u.Action = "approach"
			continue
		}
		if u.Variant == 4 && !u.Immortal && v.Pulse == 0 {
			v.PulseDelay--
			if v.PulseDelay <= 0 && z.energize(&u.Entity, 4) {
				v.Pulse = 24
				v.PulseDelay = 92
				if u.HP*2 < u.MaxHP {
					v.PulseDelay = 56
				}
				v.Blast = [3]float64{prey.ship.X, prey.ship.Y, prey.ship.Z}
				z.announce("警报 · 敌方脉冲将在 4.8 秒后引爆，驶离标记区")
			}
		}
		if u.cooldown > 0 || distance(&u.Entity, &prey.ship) > reach || !z.energize(&u.Entity, 3) {
			continue
		}
		g.disrupt(z, u, prey, m)
		if m.Role == "snare" {
			prey.haze.apply(0, 30, 12)
		}
		if m.Role == "drain" {
			prey.drainSystem(6)
			z.impact(&u.Entity, &prey.ship, "null", 0)
		}
		base := [...]int{0, 3, 6, 3, 10}[u.Variant]
		d := float64(base) * [6]float64{0, .75, 1, 1.4, 2.05, 2.75}[a.Grade]
		if a.siege() {
			d *= 1 + float64(g.influence)/300
		}
		if a.ID == opDuel {
			d *= .85
		}
		if a.ID == opMother {
			d *= 1.35
		}
		if a.Rule == "guard" || a.Rule == "mine" || a.Rule == "charge" || a.Rule == "recover" {
			d *= .76
		}
		// Angular velocity, apparent size and tracking all affect an NPC salvo.
		angular := prey.velocity.sub(u.helm.velocity).cross(separationVector(&u.Entity, &prey.ship).direction()).length()
		loss := angular * 13 / (float64(max(14, z.signature(&prey.ship))) * z.trackingFactor(&u.Entity))
		hit := max(1, int(math.Round(d/(1+loss*loss))))
		z.hitPilot(prey, z.npcHit(&u.Entity, hit), &u.Entity)
		u.cooldown = 11
	}
}
