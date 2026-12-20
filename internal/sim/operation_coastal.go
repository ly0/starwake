package sim

import (
	"fmt"
	"math"
	"math/bits"
)

// These are objectives, not additional inventories. A recorder refers to an
// actual wreck in the recovery ledger. A released pilot never owns a second
// copy of its contents. Charge and dwell time belong to the whole formation.
type operationWork struct {
	Drives   [8]int64 `json:"drives,omitzero"`
	Saved    uint8    `json:"saved,omitempty"`
	Lost     uint8    `json:"lost,omitempty"`
	Cells    [3]int   `json:"cells,omitzero"`
	Dwell    int      `json:"dwell,omitempty"`
	Cleared  int      `json:"cleared,omitempty"`
	Arrested int      `json:"arrested,omitempty"`
}

func (v *operationRecord) validWork(serial int64) bool {
	m := v.MissionWork
	if !v.plan().coastal() {
		return m == (operationWork{})
	}
	if geo.Stars[v.Star].Security < .5 {
		return false
	}
	if v.Start == 0 {
		return m == (operationWork{})
	}
	switch v.Plan {
	case opDrives:
		if m.Saved&m.Lost != 0 {
			return false
		}
		prev := v.ID
		for _, id := range m.Drives {
			if id <= prev || id > serial {
				return false
			}
			prev = id
		}
		m.Drives, m.Saved, m.Lost = [8]int64{}, 0, 0
	case opDampers:
		for _, power := range m.Cells {
			if power < 0 || power > 100 {
				return false
			}
		}
		if m.Dwell < 0 || m.Dwell > 40 {
			return false
		}
		m.Cells, m.Dwell = [3]int{}, 0
	case opCustoms:
		if m.Cleared < 0 || m.Cleared > v.Wave*4 || m.Arrested < 0 || m.Arrested > v.Wave || m.Arrested > m.Cleared {
			return false
		}
		m.Cleared, m.Arrested = 0, 0
	}
	return m == (operationWork{})
}
func (v *operationRecord) seedWork(z *sector, h *clearingHouse, now int64) {
	m := &v.MissionWork
	switch v.Plan {
	case opDrives:
		if h.Wrecks == nil {
			h.Wrecks = map[int64]*flightWreck{}
		}
		for i := range m.Drives {
			const hull = 8
			a := (float64(i) + .32) * math.Pi / 4
			at := [3]float64{6.3 * math.Cos(a), 6.3 * math.Sin(a), 1.4 * math.Sin(a*3)}
			id := h.next()
			role, _ := wreckClass(hull)
			f := recoveryLot{Role: role, HP: 30, Claim: v.Originator, Taken: true, Released: true, Expiry: now + wreckLifetime, Rest: at, Scrap: 1}
			w := &flightWreck{ID: id, Mission: v.ID, Plan: opDrives, Call: fmt.Sprintf("测绘艇 %02d", i+1), System: v.Star, Orbit: z.info.Orbit, Hull: hull, Face: initialHeading, Born: now, Revision: 1, Lot: f}
			h.Wrecks[id] = w
			m.Drives[i] = id
			z.attachWreck(w, now)
		}
	case opDampers:
		m.Cells = [3]int{80, 80, 80}
	}
}
func (m *operationWork) drive(id int64) int {
	if id <= 0 {
		return -1
	}
	for j, val := range m.Drives {
		if id == val && (m.Lost|m.Saved)&(1<<j) == 0 {
			return j
		}
	}
	return -1
}

// Same sector + ledger critical section as retiring the wreck. An ordinary
// cargo transfer, a different enemy wreck and a repeat request do not count.
func (z *sector) logRecorder(h *clearingHouse, p *pilot, k *site, now int64) {
	g := z.battle
	if g == nil || !k.hulk || g.record.Plan != opDrives || !g.record.live(now) {
		return
	}
	m := &g.record.MissionWork
	i := m.drive(k.recovered.Site)
	if i < 0 {
		return
	}
	if p == nil {
		m.Lost |= 1 << i
		z.announce(fmt.Sprintf("测绘艇 %02d · 记录损毁", i+1))
	} else {
		m.Saved |= 1 << i
		g.contribute(p, 45, 2)
		z.announce(fmt.Sprintf("测绘艇 %02d · 记录提取 %d / 6", i+1, bits.OnesCount8(m.Saved)))
	}
	g.store(z, h)
}
func (g *operationGrid) driveScene(z *sector) {
	m := &g.record.MissionWork
	for j, k := range g.drives {
		if k != nil && z.objects[k.ID] != k {
			g.drives[j] = nil
		}
	}
	for _, f := range z.space.finds {
		if !f.hulk || f.HP <= 0 || f.Kind != "wreck" {
			continue
		}
		if i := m.drive(f.recovered.Site); i >= 0 {
			g.drives[i] = &f.Entity
		}
	}
}
func (g *operationGrid) vulnerableDrive() *Entity {
	for _, e := range g.drives {
		if e != nil && e.HP > 0 {
			return e
		}
	}
	return nil
}
func (g *operationGrid) erode(z *sector, u *npc) bool {
	e := g.vulnerableDrive()
	if e == nil {
		return false
	}
	u.Target, u.Action = e.ID, "attack"
	mark := 0
	for j, x := range g.drives {
		if x == e {
			mark = -2 - j
		}
	}
	if !z.npcAccepts(&u.Entity, e.ID) || distance(&u.Entity, e) > 20 || !g.scanVessel(z, u, e, mark) || u.cooldown > 0 {
		return true
	}
	u.cooldown = 60
	e.HP = max(0, e.HP-6)
	z.impact(&u.Entity, e, "pulse", 6)
	wreck := z.find(e.ID)
	if wreck == nil {
		return true
	}
	z.impactRemnant(wreck)
	if e.HP == 0 {
		z.retire(wreck)
		for _, p := range z.pilots {
			p.cease(e.ID)
		}
		z.impact(e, e, "shatter", 0)
	}
	z.fresh = true
	return true
}

func (g *operationGrid) installBanks(z *sector) {
	for j := range g.banks {
		a := float64(j)*math.Pi*2/3 + .3
		e := g.post(z, 6+j, fmt.Sprintf("储能器 %02d", j+1), 4.1*math.Cos(a), 4.1*math.Sin(a), .72*math.Sin(a))
		e.RimM = 184
		g.banks[j] = e
	}
}
func (g *operationGrid) invert(z *sector, p *pilot, e *Entity, c Command, now int64) string {
	v := g.record
	j := -1
	for i, x := range g.banks {
		if e == x {
			j = i
		}
	}
	if j < 0 || v.Plan != opDampers {
		return "请选择行动储能器"
	}
	if !z.hasFix(p, e) || distance(&p.ship, e) > opControlKM {
		return "请在 6 km 内锁定储能器"
	}
	m := v.Crew[p.ID]
	if m.Cool > now {
		return "反向放电器正在冷却"
	}
	power := v.MissionWork.Cells[j]
	if power == 0 {
		return "储能器已放空"
	}
	if p.Energy < 10 {
		return "反向放电需要 10% 电容"
	}
	n := min(power, 36)
	p.drainSystem(10)
	m.Cool = now + 3
	v.Crew[p.ID] = m
	v.MissionWork.Cells[j] -= n
	g.contribute(p, n, 2)
	z.impact(&p.ship, e, "null", n)
	p.notice(fmt.Sprintf("%s · 已降至 %d%%", e.Name, power-n))
	return ""
}
func (g *operationGrid) feed(z *sector, u *npc) bool {
	m := &g.record.MissionWork
	j := -1
	for i, n := range m.Cells {
		if n < 100 && (j < 0 || n < m.Cells[j]) {
			j = i
		}
	}
	if j < 0 {
		return false
	}
	e := g.banks[j]
	if e == nil || !z.npcAccepts(&u.Entity, e.ID) {
		return false
	}
	u.dropMarks()
	u.Action, u.Target = "link", e.ID
	_, near := z.follow(u, e, npcDrive(u.Class, 960), 7*z.npcLock(&u.Entity))
	if g.scanVessel(z, u, e, -2-j) && near && u.cooldown == 0 && z.energize(&u.Entity, 3) {
		n := min(100-m.Cells[j], 22)
		m.Cells[j] += n
		z.impact(&u.Entity, e, "supply", n)
		u.cooldown = 30
	}
	return true
}
func (m *operationWork) under() int {
	n := 0
	for _, x := range m.Cells {
		if x < 20 {
			n++
		}
	}
	return n
}
func (g *operationGrid) coastalGoal(q *operationGoal) {
	v := g.record
	m := &v.MissionWork
	switch v.Plan {
	case opDampers:
		q.Phase, q.Count, q.Total = "反向放电", m.under(), 3
		q.Instruction = "保持三座储能器均低于 20%，优先拦截中继舰"
		if m.Dwell > 0 {
			q.Phase = "抑制回路"
			q.Window = (40 - m.Dwell + 4) / 5
			q.Instruction = fmt.Sprintf("守住相位，剩余 %d 秒", q.Window)
		}
		for j, e := range g.banks {
			if e != nil {
				q.Marks = append(q.Marks, operationMark{ID: e.ID, Role: "bank", Act: "invert", Step: m.Cells[j]})
			}
		}
	case opDrives:
		q.Phase, q.Count, q.Total = "记录提取", bits.OnesCount8(m.Saved), 6
		first := g.vulnerableDrive()
		q.Instruction = fmt.Sprintf("打捞测绘艇 · 已损毁 %d 具", bits.OnesCount8(m.Lost))
		for j, e := range g.drives {
			if e == nil || e.HP <= 0 || m.Saved&(1<<j) != 0 {
				continue
			}
			q.Marks = append(q.Marks, operationMark{ID: e.ID, Role: "drive", Act: "recoverDrive", Step: j + 1})
			if first == e && g.counts("sapper") > 0 {
				q.Instruction = fmt.Sprintf("阻止破袭舰摧毁测绘艇 %02d", j+1)
			}
		}
	case opCustoms:
		q.Phase, q.Count, q.Total = "查验货物", m.Cleared, 8
		q.Instruction = fmt.Sprintf("查验每艘货船 · 已拦截 %d / 2", m.Arrested)
		if g.counts("wanted") > 0 {
			q.Phase, q.Instruction = "拦截走私", "只攻击已通缉的目标，其他货船仍需查验"
		}
	}
}
func (g *operationGrid) coastalObjective(extra bool) (bool, string) {
	v := g.record
	m := &v.MissionWork
	switch v.Plan {
	case opDrives:
		n := bits.OnesCount8(m.Saved)
		if n >= 6 {
			return true, "航迹已复原"
		}
		if bits.OnesCount8(m.Lost) > 2 {
			return false, "剩余记录仪不足"
		}
		if extra && n >= v.Wave*2-1 {
			v.Next = 40
		}
	case opDampers:
		if v.Elapsed%25 == 0 {
			for i, n := range m.Cells {
				m.Cells[i] = min(100, n+1)
			}
		}
		if m.under() == 3 {
			m.Dwell++
			if m.Dwell >= 40 {
				return true, "伪造引航信号已切断"
			}
		} else {
			m.Dwell = 0
		}
		if extra && (v.Elapsed >= v.Wave*320 || v.Wave == 1 && m.under() >= 1) {
			v.Next = 30
		}
	case opCustoms:
		if v.Trigger&opCivilianDown != 0 {
			return false, "未获授权的货船被摧毁"
		}
		if v.Wave > 0 && m.Cleared == v.Wave*4 && m.Arrested == v.Wave {
			if !extra && v.Wave == v.plan().Waves {
				return true, "两列船队查验完毕"
			}
			if extra {
				v.Next = 45
			}
		}
	}
	return false, ""
}
