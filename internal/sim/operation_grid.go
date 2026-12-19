package sim

import (
	"fmt"
	"math"
	"slices"
)

const (
	opAllyMax     = 1600
	opRockLot     = 36
	opLivery      = 72
	opPostVariant = 9100
)

type operationGrid struct {
	carrierAbsent bool
	banks         [3]*Entity
	drives        [8]*Entity
	remains       []*flightWreck
	record        *operationRecord
	raid          *encounter
	ground        *Entity
	body          structure
	ally          *Entity
	tug           *npc
	relays        [2]*Entity
	crates        [3]*Entity
	deposits      []deposit
	meta          map[*Entity]operationUnit
	influence     int
}

func (g *operationGrid) post(z *sector, code int, name string, x, y, z0 float64) *Entity {
	v := g.record
	e := &Entity{ID: z.localID(fmt.Sprintf("op%x-p%d", v.ID, code)), Name: name, Kind: "beacon", Variant: opPostVariant + code, X: x, Y: y, Z: z0, Immortal: true}
	if code >= 1 && code <= 2 {
		e.RimM = 218
	} else if code >= 3 && code <= 5 {
		e.RimM = 62
	}
	z.objects[e.ID] = e
	return e
}
func (z *sector) purgeOperation() {
	g := z.battle
	if g == nil {
		return
	}
	erase := func(e *Entity) {
		if e != nil {
			delete(z.objects, e.ID)
			for _, p := range z.pilots {
				p.cease(e.ID)
			}
		}
	}
	erase(g.ally)
	erase(g.ground)
	for _, e := range g.banks {
		erase(e)
	}
	for _, e := range g.relays {
		erase(e)
	}
	for _, e := range g.crates {
		erase(e)
	}
	z.disperse()
	z.pocketID = 0
	z.battle = nil
	z.fresh = true
}

// Share the pre-flight exclusion volume with the live escort target.
func (a *operationPlan) allyHull() Entity {
	title, craft := "星港回收船", 136
	switch a.Rule {
	case "guard":
		title, craft = "护送目标 · 云杉医院船", 64
		if a.ID == opRescueContract {
			title, craft = "护送目标 · 红索拖轮", 208
		}
	case "charge":
		title, craft = "友军无畏舰 · 晨钟", 156
	case "research":
		title, craft = "极光分析信标", 0
	case "haul":
		title, craft = "医疗物资接收船", 140
	}
	e := Entity{Kind: "trader", Variant: 2, Class: craft, Livery: opLivery, Name: title, MaxHP: opAllyMax, HP: opAllyMax, X: 2.9, Y: -1.5, Z: .6, Action: "guard", RimM: (codex.Hulls[craft].RadiusMM + 999) / 1000}
	if a.combatLink() {
		e.RimM = 400
		e.Variant = opPostVariant + 9
	}
	return e
}

func (g *operationGrid) install(z *sector) {
	v, a := g.record, g.record.plan()
	z.pocketID = v.ID
	g.installWorks(z)
	z.syncBeacon("beacon", a.Name, opPostVariant+10+v.Plan)
	z.riftBeacon.RimM = operationMarkerM
	g.raid = &encounter{ward: &wardGroup{bearing: int(v.ID % 360), waves: a.Waves}, source: &site{Entity: *z.riftBeacon}, credit: map[string]int{}, restored: map[string]int{}, raidState: raidState{ID: z.riftBeacon.ID, Name: a.Name, Level: min(3, a.Grade), Waves: a.Waves, Wave: v.Wave, Time: max(0, int(v.Limit-z.world.now())*5), Next: v.Next}}
	z.space.raid = g.raid
	if v.Finish != 0 {
		g.raid.Objective = g.goal(nil, z.world.now())
		return
	}
	for id, c := range v.Crew {
		g.raid.credit[id] = c.Points
		g.raid.restored[id] = c.Logistics
	}
	if v.Allied > 0 {
		hull := a.allyHull()
		e := &hull
		e.ID, e.HP = z.localID(fmt.Sprintf("op%x-ally", v.ID)), v.Allied
		e.framesLost = v.RepairLoss
		if v.Plan == opRescueContract {
			if v.TugPos != [3]float64{} {
				e.X, e.Y, e.Z = v.TugPos[0], v.TugPos[1], v.TugPos[2]
			}
			g.tug = &npc{Entity: *e, home: *e}
			e = &g.tug.Entity
			g.tug.helm.velocity = axis3{v.TugMove[0], v.TugMove[1], v.TugMove[2]}
		}
		g.ally = e
		z.objects[e.ID] = e
	}
	if v.Plan == opDampers {
		g.installBanks(z)
	}
	if v.Plan == opDrives {
		g.driveScene(z)
	}
	if a.Rule == "hack" {
		for i, x := range []float64{-4.1, 4.1} {
			g.relays[i] = g.post(z, i+1, []string{"蓝线发射器", "金线发射器"}[i], x, 1.7, float64(i)*2.4-1.2)
		}
	}
	if v.mine() {
		n := 3
		if v.Plan == opSample {
			n = 2
		}
		z.rocks = make([]deposit, n)
		g.deposits = z.rocks
		for j := range z.rocks {
			a := float64(j)*math.Pi*2/float64(n) + .7
			e := &z.rocks[j].Entity
			*e = Entity{ID: z.localID(fmt.Sprintf("op%x-r%d", v.ID, j)), Kind: "asteroid", Variant: ore, Name: fmt.Sprintf("星砂矿壳 %02d", j+1), X: 5.2 * math.Cos(a), Y: 5.2 * math.Sin(a), Z: float64(j-1) * 1.15, HP: opRockLot - v.Spent[j], MaxHP: opRockLot}
			if e.HP > 0 {
				z.objects[e.ID] = e
			}
		}
	}
	for j := range v.Lots {
		if v.Lots[j] > 0 {
			g.lot(z, j, v.Lots[j])
		}
	}
	for _, u := range v.Forces {
		g.restoreUnit(z, u)
	}
	g.sync(z, z.world.now())
	z.fresh = true
}
func (g *operationGrid) addPublic(show func(Entity)) {
	if g.ground != nil {
		show(*g.ground)
	}
	for _, e := range g.banks {
		if e != nil {
			show(*e)
		}
	}
	if g.ally != nil && g.ally.HP > 0 {
		show(*g.ally)
	}
	for _, e := range g.relays {
		if e != nil {
			show(*e)
		}
	}
	for _, e := range g.crates {
		if e != nil {
			show(*e)
		}
	}
}
func (g *operationGrid) lot(z *sector, j, n int) {
	if n < 1 || j < 0 || j >= len(g.crates) || g.crates[j] != nil {
		return
	}
	x, y, height := float64(2*j-1)*6.2, 3., .6
	label := "复苏凝胶转运箱"
	if g.record.Plan == opSample {
		if j >= len(z.rocks) {
			return
		}
		e := z.rocks[j]
		x, y, height = e.X, e.Y, e.Z
		label = "航迹记录盒"
	} else if g.record.LotAt[j] != ([3]float64{}) {
		loc := g.record.LotAt[j]
		x, y, height = loc[0], loc[1], loc[2]
	}
	e := g.post(z, 3+j, fmt.Sprintf("%s %02d", label, j+1), x, y, height)
	e.Units = n
	g.crates[j] = e
	g.record.Lots[j] = n
	z.fresh = true
}
func (g *operationGrid) collect(z *sector, p *pilot, j int) string {
	v := g.record
	item, _ := v.freight()
	e := g.crates[j]
	if e == nil || v.Lots[j] < 1 || item == 0 {
		return "转运箱已空"
	}
	if distance(&p.ship, e) > 2.5 {
		return "请靠近转运箱至 2,500 米"
	}
	n := min(p.room(), v.Lots[j])
	if n < 1 {
		return "随舰货舱已满"
	}
	p.adjust(item, n)
	v.Lots[j] -= n
	v.Picked += n
	e.Units = v.Lots[j]
	if e.Units == 0 {
		delete(z.objects, e.ID)
		g.crates[j] = nil
		for _, u := range z.pilots {
			u.cease(e.ID)
		}
	}
	g.contribute(p, n*3, 2)
	p.notice(fmt.Sprintf("已取回 %d m³ · 运至接收船", n))
	return ""
}

func (z *sector) openOperation() {
	h, way, now := &z.world.hub, z.info.Orbit, z.world.now()
	h.Lock()
	defer h.Unlock()
	b := h.Battles[reachKey(z.realm(), way)]
	g := z.battle
	if g != nil && (b == nil || b.ID != g.record.ID || b.Finish != 0 && now >= b.Finish+60) {
		z.purgeOperation()
		g = nil
	}
	if b == nil || g != nil || b.Finish != 0 && now >= b.Finish+60 {
		return
	}
	if !b.live(now) && b.Finish == 0 {
		return
	}
	v := b.copy()
	a := v.plan()
	if v.Start == 0 {
		ready := false
		for _, p := range z.pilots {
			if !p.inCapsule() && !p.Docked && !p.crossing() && (!a.solo() || p.ID == b.Originator) && (!a.combatLink() || p.ID == b.Originator) {
				ready = true
				break
			}
		}
		if !ready {
			return
		}
		v.Start = now
		v.seedWork(z, h, now)
		v.Limit = now + int64(a.Minutes*60)
		if a.solo() {
			v.Limit = min(v.Limit, v.Born+86400)
		}
		if a.siege() {
			f := h.frontAt(b.Star, now)
			if f == nil || f.ID != v.Front || !f.active(now) || opAdvance+f.Cleared != a.ID {
				return
			}
			v.Limit = min(v.Limit, f.Until)
		}
		v.Next = 20
		switch a.Rule {
		case "guard", "charge", "mine", "recover", "haul", "research":
			v.Allied = opAllyMax
		}
		if a.combatLink() {
			v.Next = 0
		}
		v.Crew = map[string]operationMember{}
		h.Battles[v.key()] = v.copy()
		z.announce("行动开始 · " + a.Name + " · " + a.Objective)
	}
	if v.Crew == nil {
		v.Crew = map[string]operationMember{}
	}
	g = &operationGrid{record: v, meta: map[*Entity]operationUnit{}}
	if a.siege() {
		g.influence = h.frontAt(v.Star, now).influence()
	}
	z.battle = g
	g.install(z)
}

// The only mutable copy belongs to the locked combat grid. Saving replaces
// the ledger value rather than changing data already held by World.Capture.
func (g *operationGrid) store(z *sector, h *clearingHouse) {
	v := g.record
	if old := h.Battles[v.key()]; old == nil || old.ID != v.ID || old.Finish != 0 {
		return
	}
	g.writeRemains(z, h)
	v.Forces = v.Forces[:0]
	r := g.raid
	if r != nil {
		for _, u := range r.units {
			if u.HP <= 0 {
				continue
			}
			m := g.meta[&u.Entity]
			m.XYZ = [3]float64{u.X, u.Y, u.Z}
			m.HP, m.Shield, m.Next = u.HP, u.Shield, u.cooldown
			m.Peak, m.Breach = max(u.Shield, u.peakShield), min(u.MaxHP, u.framesLost)
			m.Velocity = [3]float64{u.helm.velocity.x, u.helm.velocity.y, u.helm.velocity.z}
			v.Forces = append(v.Forces, m)
		}
	}
	if g.ally != nil {
		v.Allied = g.ally.HP
		v.RepairLoss = min(g.ally.MaxHP, g.ally.framesLost)
		if u := g.tug; u != nil {
			v.TugPos = [3]float64{u.X, u.Y, u.Z}
			v.TugMove = [3]float64{u.helm.velocity.x, u.helm.velocity.y, u.helm.velocity.z}
		}
	}
	h.Battles[v.key()] = v.copy()
}
func (g *operationGrid) contribute(p *pilot, n, source int) {
	if p == nil || p.inCapsule() || p.Docked || p.crossing() || p.masked() || n <= 0 {
		return
	}
	v := g.record
	if v.Plan == opDuel && !duelPilot(p.Active) {
		return
	}
	m := v.Crew[p.ID]
	if m.Sabotage || len(v.Crew) >= SectorLimit*2 && m == (operationMember{}) {
		return
	}
	n = min(n, opPointCap-m.Points)
	m.Points += n
	if source == 1 {
		m.Logistics += n
	}
	if source == 2 {
		m.Duties += n
	}
	v.Crew[p.ID] = m
	g.raid.credit[p.ID] = m.Points
	g.raid.restored[p.ID] = m.Logistics
}
func (z *sector) operationMined(p *pilot, e *Entity, n int) {
	g := z.battle
	if g == nil || !g.record.mine() || !g.record.live(z.world.now()) || n <= 0 {
		return
	}
	for j := range z.rocks {
		if &z.rocks[j].Entity == e {
			g.contribute(p, n*6, 2)
			break
		}
	}
}
func (g *operationGrid) updateRocks(z *sector) {
	if !g.record.mine() {
		return
	}
	for j := range z.rocks {
		d := &z.rocks[j]
		was := g.record.Spent[j]
		g.record.Spent[j] = opRockLot - d.HP
		if was < opRockLot && d.HP == 0 {
			d.refill = 0
			delete(z.objects, d.ID)
			if g.record.Plan == opSample {
				g.lot(z, j, 4)
			}
		}
	}
}
func (g *operationGrid) counts(role string) int {
	n := 0
	if g.raid != nil {
		for _, u := range g.raid.units {
			if u.HP > 0 && g.meta[&u.Entity].Role == role {
				n++
			}
		}
	}
	return n
}
func (g *operationGrid) exposed() bool {
	switch g.record.plan().Rule {
	case "hack":
		return g.record.Window > 0
	case "bastion", "mother", "relay":
		return g.counts("node") == 0
	}
	return true
}
func (g *operationGrid) sync(z *sector, now int64) {
	v, r := g.record, g.raid
	if r == nil {
		return
	}
	r.Wave, r.Next, r.Time, r.Pulse = v.Wave, v.Next, 5*max(0, int(v.Limit-now)), v.Pulse
	r.X, r.Y, r.Z, r.Radius = v.Blast[0], v.Blast[1], v.Blast[2], 4.1+.6*float64(r.Level)
	exposed := g.exposed()
	for _, u := range r.units {
		if g.meta[&u.Entity].Role == "core" {
			u.Immortal = !exposed
		}
	}
	r.units = slices.DeleteFunc(r.units, func(a *npc) bool { return a.HP <= 0 })
	r.Remaining = len(r.units)
	if v.Plan == opCustoms {
		r.Remaining -= g.counts("clear") + g.counts("cargo")
	}
	r.Size = max(r.Size, r.Remaining)
	r.Objective = g.goal(nil, now)
}
