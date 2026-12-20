package sim

import (
	"fmt"
	"math"
)

const (
	fieldRole  = "movingField"
	massRole   = "massCoil"
	fieldRank  = 283
	focusPoint = 8306
	focusBrake = 8307
	massLens   = 8308
)

func generator(a *article) bool { return a != nil && a.Role == fieldRole }
func focusScript(id int) bool   { return id == focusPoint || id == focusBrake }
func fieldMode(id int) string {
	if focusScript(id) {
		return product(id).Role
	}
	return fieldRole
}

// The hull skill scales the instrument before the lens. An empty chamber
// projects a sphere and is a valid configuration. A lens changes the field,
// timer, drain and signature penalty together and never gets spent.
type limiterView struct {
	Charge  int  `json:"charge"`
	Rank    int  `json:"rank"`
	Radius  int  `json:"radius"`
	Bloom   int  `json:"bloom"`
	Cycle   int  `json:"cycle"`
	Hot     int  `json:"hot"`
	Wear    int  `json:"wear"`
	Allowed bool `json:"allowed"`
}

func (p *pilot) fieldReach(a *article, id int) int {
	r := a.Stats["radiusM"] * (1 + .01*a.factor("rangePerRank")*float64(p.subject(fieldRank)))
	if focusScript(id) {
		r *= product(id).ratio("warpScrambleRangeBonus")
	}
	return int(math.Round(r))
}
func fieldCycleMS(a *article, id int, hot bool) int {
	m := a.Stats["cycleMS"]
	if focusScript(id) {
		m *= product(id).ratio("durationBonus")
	}
	if hot {
		m *= a.ratio("overloadSelfDurationBonus")
	}
	return int(math.Round(m))
}
func (p *pilot) fieldBloom() float64 {
	v := 1.
	if p.systems != nil {
		for i := range p.systems.slots[:8] {
			r := &p.systems.slots[i]
			if r.ID == 0 || r.Left <= 0 || r.Cold || r.Charge != 0 {
				continue
			}
			if a := product(r.ID); generator(a) {
				v *= 1 + .01*a.Stats["signaturePct"]
			}
		}
	}
	return v
}

func (p *pilot) priceField(unit *systemReadout, a *article, slot int) {
	id := p.magazine(slot).ID
	cycle := fieldCycleMS(a, id, false)
	v := &limiterView{Charge: id, Rank: p.subject(fieldRank), Radius: p.fieldReach(a, id), Bloom: a.n("signaturePct"), Cycle: cycle, Hot: fieldCycleMS(a, id, true), Wear: int(p.Equipment.Wear[p.Active][slot]), Allowed: p.Ranks[20] > 0}
	if id != 0 {
		v.Bloom = 0
	}
	unit.Focus = v
	unit.Gun = &gunSolution{chamberLoad: p.magazine(slot), Capacity: 1, Steps: systemSteps(cycle), Reach: float64(v.Radius)}
	unit.Reach = v.Radius
	_, _, unit.Draw = p.systemBill(a, id)
	unit.Steps = systemSteps(cycle)
}
func (z *sector) mobileAllowed() bool {
	return z.info.Security <= 0 && permittedProbeGrid(z.info.ID, z.info.Orbit)
}

func (z *sector) focusContact(p *pilot, a *article, r *systemRun, now int64) string {
	e := z.objects[r.Target]
	if e == nil || e == &p.ship || r.source != nil && e != r.source || !waveTarget(e, a) {
		return "聚焦脚本需要另一艘可作用的舰船"
	}
	if !z.hasFix(p, e) {
		return "请等待目标锁定完成"
	}
	if 1000*distance(&p.ship, e) > float64(p.fieldReach(a, r.Charge))+1e-6 {
		return "目标离开聚焦作用范围"
	}
	if q := z.players[e.ID]; q != nil && q.invulnerable() {
		return "目标受无敌保护"
	}
	risk := z.liability(p, e, now)
	if risk == forbidden || !p.Safety.permits(risk) || risk != "" && risk != r.risk {
		return "请核对安全等级与交战许可"
	}
	return ""
}

func (z *sector) checkField(p *pilot, a *article, r *systemRun, c Command) string {
	if len(c.Party) != 0 || c.Trade != 0 || c.RunID != 0 || c.Pulse < 1 || c.Pulse > 2 {
		return "请重新选择拦截场运行方式"
	}
	if a.Role == massRole {
		if c.Target != "" || c.Note != "" || c.Mode != "" || c.Price != 0 || c.Charge != 0 {
			return "零点减质器只能对本舰使用"
		}
		return ""
	}
	if c.Note != "" && c.Note != "hot" {
		return "未知拦截场选项"
	}
	if c.Note == "hot" && p.Ranks[20] < 1 {
		return "超载需要热力学 I"
	}
	if p.Equipment.Wear[p.Active][c.Slot] >= 100 {
		return "发生器已烧毁，需先维修"
	}
	q := p.magazine(c.Slot)
	if q.ID != c.Charge || q.Units != c.Price || q.Wear != 0 {
		return "脚本已更换，请重新确认运行方式"
	}
	if q.ID == 0 {
		if c.Target != "" || c.Mode != "" || q.Units != 0 {
			return "范围拦截不接受目标"
		}
		if !z.mobileAllowed() {
			return "范围拦截仅用于零安与虫洞航区，可装入脚本聚焦"
		}
		if !fitsChart(z.info.ID, z.info.Orbit, p.ship.X, p.ship.Y, p.ship.Z) {
			return "舰体不在本地航区内"
		}
		return ""
	}
	if !focusScript(q.ID) || q.Units != 1 || !chargeMatches(a, product(q.ID)) {
		return "请核对聚焦脚本"
	}
	if p.ewarMuted() {
		return "投射系统受限"
	}
	if why := z.focusContact(p, a, r, z.world.now()); why != "" {
		return why
	}
	r.source = z.objects[r.Target]
	r.risk = z.liability(p, r.source, z.world.now())
	if r.risk != c.Mode {
		return "目标交战状态已改变，请重新确认"
	}
	return ""
}
func (z *sector) energizeField(p *pilot, r *systemRun) {
	if r.ID == massLens {
		p.applyField(p.field)
		p.notice(fmt.Sprintf("减质器启动 · 过洞质量 %d kg", p.launchMass()))
	} else {
		if z.carriers == nil {
			z.carriers = make(map[*pilot]bool)
		}
		z.carriers[p] = true
		if r.Charge == 0 {
			r.node = -z.world.hub.nets.serial.Add(1)
			p.notice(fmt.Sprintf("随舰拦截场开启 · 半径 %.2f km", float64(p.fieldReach(product(r.ID), 0))*.001))
		}
		z.refreshFields(z.world.now())
	}
	if (p.Action == "align" || p.Action == "spool" || p.Action == "standby") && (p.foldHeld() || z.insideNet(p, z.world.now())) {
		p.course("idle", "")
	}
}

// Terminal rooms only. A new stream avoids changing any existing prize rolls.
// Reopening a cache cannot roll again, and school systems never drop these.
func (s surveySite) limiterLot(stock stockpile, room int) {
	if room != s.Rooms || room <= 0 || schoolSpace(s.Realm) {
		return
	}
	origin, chance := 0, 0
	switch farKind(s.Way) {
	case skirmish:
		origin, chance = 1, 36+6*s.Tier
	case recess:
		origin, chance = 2, 10+3*s.Tier
	case compound:
		origin, chance = 3, 8+3*s.Tier
	case expeditionTrail:
		if s.Log == nil || s.Log.Stage != s.Log.Parts || s.Log.Parts <= 0 {
			return
		}
		origin, chance = 4, 3+2*s.Tier
	default:
		return
	}
	roll := riftMix(int(s.ID)+245371, origin*83+room)
	if roll%1000 >= uint32(chance) {
		return
	}
	var set []int
	for _, id := range byBranch["limiter"] {
		if a := product(id); a.Field && a.n("fieldOrigin") == origin {
			set = append(set, id)
		}
	}
	if len(set) > 0 {
		stock.add(set[int(riftMix(int(roll), s.Realm+9))%len(set)], 1)
	}
}
