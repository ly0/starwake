package sim

import "fmt"

func (p *pilot) operationPayment(now int64, a *operationPlan, id int64, pay, lp, points int, status string) {
	pay = min(pay, max(0, maxBalance-p.Credits))
	if !a.siege() {
		for i, w := range codex.Workshops {
			if w.Name == codex.Agents[a.Agent].Network {
				lp = min(lp, maxLoyalty-p.Equipment.Loyalty[i])
				break
			}
		}
	}
	p.Credits += pay
	p.ServiceLog.Won[a.index()] = min(maxBalance, p.ServiceLog.Won[a.index()]+1)
	p.ServiceLog.remember(operationResult{ID: id, Plan: a.ID, Star: p.sector, When: now, Income: pay, LP: lp, Points: points, Status: status})
	p.write(now, "作战 · "+a.Name, pay)
	extra := ""
	if a.siege() {
		extra = fmt.Sprintf(" · 战役暂存 %d LP", lp)
	} else {
		extra = p.earnLoyalty(a.Agent, lp)
		if a.solo() && status == "安保交付" {
			p.learnStanding(a.LP)
		}
	}
	p.notice(fmt.Sprintf("%s · +%d CR%s", status, pay, extra))
}
func (p *pilot) failTicket(now int64, reason string) {
	b := &p.ServiceLog
	t := &b.Ticket
	if t.ID <= 0 || t.Failed != 0 || t.Complete > 0 {
		return
	}
	t.Failed = min(now, t.Due)
	b.Trust = moveAffinity(b.Trust, -100)
	b.Lost = min(maxBalance, b.Lost+1)
	b.remember(operationResult{ID: t.ID, Plan: t.Plan, Star: t.Home, When: now, Status: reason})
	p.dirty()
}

// The readout and the settlement pass use the same rules. A pilot may
// change ships or leave the payout sphere between two status requests.
func (g *operationGrid) exclusion(z *sector, p *pilot) string {
	if p == nil || p.Hull < 1 || p.inCapsule() {
		return "需驾驶完好的舰船"
	}
	v := g.record
	m := v.Crew[p.ID]
	if m.Sabotage {
		return "破坏援护目标"
	}
	if v.plan().solo() {
		if p.ID == v.Originator {
			if p.ServiceLog.Ticket.ID != v.ID {
				return "委托已失效"
			}
		} else if p.ServiceLog.Escort != v.ID {
			return "未受邀协助委托"
		}
	}
	if v.Plan == opDuel && !duelPilot(p.Active) {
		return "限护卫舰级"
	}
	if g.raid == nil || distance(&p.ship, &g.raid.source.Entity) > opPayKM {
		return "请回到中心 45 km 内"
	}
	if p.Action == "spool" || !eligible(z, p, g.raid, opPayKM) {
		return "请解除隐形或离开保护状态"
	}
	if m.Points < min(24, v.plan().Grade*8) && m.Duties == 0 && m.Logistics == 0 {
		if m.Points == 0 {
			return "尚未贡献"
		}
		return fmt.Sprintf("还需 %d 点火力或有效支援", min(24, v.plan().Grade*8)-m.Points)
	}
	return ""
}
func (g *operationGrid) qualified(z *sector, p *pilot) bool { return g.exclusion(z, p) == "" }

// Never broadcast this data through a sector snapshot. After the result,
// return the frozen receipt, not the pilot's current range or hull state.
type operationAccount struct {
	LinkReady bool            `json:"linkReady,omitempty"`
	Personal  operationMember `json:"personal,omitzero"`
	Pending   string          `json:"pending,omitempty"`
	Settled   bool            `json:"settled,omitempty"`
	Receipt   operationResult `json:"receipt,omitzero"`
}

func (g *operationGrid) account(z *sector, p *pilot) operationAccount {
	v := g.record
	out := operationAccount{Personal: v.Crew[p.ID], Settled: v.Finish != 0}
	if !out.Settled {
		out.LinkReady = v.Plan == opAnalysis && v.Linked == 0 && p.ID == v.Originator && g.ally != nil &&
			p.beaconStopped() && distance(&p.ship, g.ally) <= 2.5
		out.Pending = g.exclusion(z, p)
		return out
	}
	for _, line := range p.ServiceLog.History {
		if line.ID == v.ID {
			out.Receipt = line
			return out
		}
	}
	out.Pending = "未参与本次结算"
	return out
}

// The whole constellation shares one serial, including fleets in other
// systems. Only the winning stage can move influence and unlock reserves.
func (h *clearingHouse) advanceFront(v *operationRecord, now int64, winners []*pilot, lp int) bool {
	group := geo.Stars[v.Star].Group
	old := h.Fronts[group]
	if !old.active(now) || old.ID != v.Front || opAdvance+old.Cleared != v.Plan {
		return false
	}
	f := old.copy()
	if f.Escrow == nil {
		f.Escrow = map[string]int{}
	}
	for _, p := range winners {
		f.Escrow[p.ID] = min(maxLoyalty, f.Escrow[p.ID]+lp)
	}
	f.Cleared++
	if f.Cleared == 5 {
		if h.Awards == nil {
			h.Awards = map[string]int{}
		}
		for id, n := range f.Escrow {
			h.Awards[id] = min(maxLoyalty, h.Awards[id]+n)
		}
		f.Complete = now
		f.Escrow = nil
	}
	h.Fronts[group] = f
	return true
}
func (g *operationGrid) retire(z *sector, now int64) {
	r, v := g.raid, g.record
	remove := func(e *Entity) {
		if e == nil {
			return
		}
		delete(z.objects, e.ID)
		for _, p := range z.pilots {
			p.cease(e.ID)
		}
	}
	if r != nil {
		for _, u := range r.units {
			remove(&u.Entity)
		}
		r.units = nil
		r.Remaining = 0
		r.Time = 300
		r.Pulse = 0
		r.Next = 0
	}
	for i := range z.rocks {
		remove(&z.rocks[i].Entity)
	}
	z.rocks = nil
	g.deposits = nil
	for j, e := range g.relays {
		remove(e)
		g.relays[j] = nil
	}
	for j, e := range g.crates {
		remove(e)
		g.crates[j] = nil
	}
	for j, e := range g.banks {
		remove(e)
		g.banks[j] = nil
	}
	g.drives = [8]*Entity{}
	remove(g.ally)
	g.ally = nil
	g.tug = nil
	v.Forces = nil
	v.Next = 0
	v.Pulse = 0
	if r != nil {
		r.Objective = g.goal(nil, now)
	}
	z.fresh = true
}

// Called with grid and ledger locked. No combat or recursive wallet lookup
// may run in this section. New snapshots see either the live battlefield
// or the closed receipt and all online pilots' payments together.
func (g *operationGrid) settle(z *sector, h *clearingHouse, now int64, success bool, why string) {
	v := g.record
	old := h.Battles[v.key()]
	if old == nil || old.ID != v.ID || old.Finish != 0 || v.Finish != 0 {
		return
	}
	a := v.plan()
	if now >= v.Limit {
		success, why = false, "超过行动期限"
	}
	winners := make([]*pilot, 0, len(z.pilots))
	owner := false
	for _, p := range z.pilots {
		if g.qualified(z, p) {
			if p.ID == v.Originator {
				owner = true
			}
			winners = append(winners, p)
		}
	}
	if success && (len(winners) == 0 || a.solo() && !owner) {
		success, why = false, "结算范围内没有合格的参与者"
		if a.solo() {
			why = "委托人未在现场完成作战"
		}
	}
	// Scale down above the advertised fleet size. Excess alts cannot
	// increase the total budget. Private escorts have a separate allowance.
	count := max(1, len(winners))
	extra := a.premium(v.Star, now, v)
	pay := (a.Pay + extra) * min(count, a.Team) / count
	lp := a.LP * min(count, a.Team) / count
	if a.siege() && success && !h.advanceFront(v, now, winners, lp) {
		success, why = false, "星座战役已结束"
	}
	v.Finish = min(v.Limit, now)
	v.Outcome = "行动失败 · " + why
	if success {
		v.Outcome = "行动完成 · " + why
		if a.solo() {
			v.Outcome = "现场完成 · 委托人返港交付"
		}
		if v.Plan == opMother {
			v.Outcome = "母舰覆灭 · 前往星座战役领取暂存 LP"
		}
	}
	if g.ally != nil {
		v.Allied = g.ally.HP
	}
	z.announce(v.Outcome)
	for _, p := range z.pilots {
		m := v.Crew[p.ID]
		b := &p.ServiceLog
		if a.solo() && p.ID == v.Originator && b.Ticket.ID == v.ID {
			if success {
				b.Ticket.Complete = now
				b.remember(operationResult{ID: v.ID, Plan: v.Plan, Star: v.Star, When: now, Points: m.Points, Status: "等待返港交付"})
				p.dirty()
			} else {
				p.failTicket(now, v.Outcome)
			}
			continue
		}
		if m.Points < 1 && !m.Sabotage {
			continue
		}
		if !success || !g.qualified(z, p) {
			status := v.Outcome
			if success {
				status = g.exclusion(z, p)
			}
			if m.Sabotage {
				status = "破坏援护目标"
			}
			b.Lost = min(maxBalance, b.Lost+1)
			b.remember(operationResult{ID: v.ID, Plan: v.Plan, Star: v.Star, When: now, Points: m.Points, Status: status})
			p.notice(status)
			p.dirty()
			continue
		}
		if a.solo() {
			n := max(1, count-1)
			p.operationPayment(now, a, v.ID, a.Pay/(3*n), a.LP/(3*n), m.Points, "舰队协助")
			continue
		}
		status := "行动结算"
		if extra > 0 {
			status = "增援加酬"
		}
		if a.siege() {
			status = "星座战役"
		}
		p.operationPayment(now, a, v.ID, pay, lp, m.Points, status)
		if v.Trigger&opRare != 0 && p.room() > 0 {
			p.adjust(16, 1)
			p.notice("追加回收 · 潮汐结晶 × 1")
		}
		if a.combatLink() && p.ID == v.LinkPilot {
			for _, s := range [][2]int{{7076, 10}, {7077, 10}, {7079, 5}} {
				if !p.rewardCargo(s[0], s[1]) {
					p.notice("货舱不足 · 部分研究样本未能回收")
					break
				}
			}
		}
	}
	g.retire(z, now)
	g.store(z, h)
}
