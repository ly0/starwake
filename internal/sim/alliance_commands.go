package sim

import (
	"fmt"
	"strings"
)

// The world serial numbers both charters and alliances. The server resolves
// every ID and all authority again inside the same hub transaction.
func (s *society) organization(id int64) (string, string, string) {
	if g := s.Charters[id]; g != nil {
		return g.Name, g.Tag, "军团"
	}
	if a := s.Alliances[id]; a != nil {
		return a.Name, a.Tag, "联盟"
	}
	return "", "", ""
}
func (z *sector) assembly(p *pilot, c Command, now int64) {
	w := z.world
	h := &w.hub
	s := &h.Network
	g := s.member(p.ID)
	if g == nil || c.Ref != g.ID {
		p.notice("请从当前军团重新打开联盟档案")
		return
	}
	rank := g.Members[p.ID]
	chief := rank == 3
	if rank < 2 {
		p.notice("只有团长或获得授权的执行官可以办理联盟事务")
		return
	}
	if c.Mode == "found" {
		name, tag := clean(c.Note, 24), strings.ToUpper(strings.TrimSpace(c.Target))
		if !chief || g.Alliance != 0 || g.Petition != 0 {
			p.notice("仅无所属联盟且无待办申请的团长可创立联盟")
			return
		}
		if !p.Docked || p.management()[2] != 5 {
			p.notice("团长须停靠星港并完成跨域统筹 V")
			return
		}
		if name == "" || !validTag(tag) {
			p.notice("联盟名称限 24 字，标识限 1 至 5 个文字或数字")
			return
		}
		if c.Price != formationCost || g.Bank < formationCost {
			p.notice("请确认军团金库有 1,000,000,000 CR 成立费用")
			return
		}
		for _, u := range s.Alliances {
			if strings.EqualFold(u.Name, name) || strings.EqualFold(u.Tag, tag) {
				p.notice("联盟名称或标识已登记")
				return
			}
		}
		a := &alliance{ID: h.next(), Name: name, Tag: tag, Founded: now, Executor: g.ID,
			Members:   map[int64]delegation{g.ID: {Since: now, Supports: g.ID}},
			Petitions: map[int64]petition{}, Relations: map[int64]int{},
			Cycle: 1, Billed: 1, Due: billDate(now, 1)}
		s.Alliances[a.ID] = a
		g.Alliance = a.ID
		h.recheckDefense(now)
		g.note(now, z.info.ID, "创立联盟 · "+name, -formationCost)
		a.note(now, g.Name+" 注册联盟并担任执行军团", formationCost)
		h.nextAlliance = 0
		w.alertAssembly(a)
		p.notice("联盟登记成功 · " + name)
		return
	}
	a := s.Alliances[c.Trade]
	if a == nil || len(a.Members) == 0 {
		p.notice("联盟已关闭或不存在")
		return
	}
	// The applicant can retract without the executor's latest private revision.
	if c.Mode == "withdraw" {
		if !chief || g.Petition != a.ID {
			p.notice("没有可由本团撤回的申请")
			return
		}
		if proposal := a.Petitions[g.ID]; proposal.Submitted != c.RunID || proposal.Effective != int64(c.Value) {
			p.notice("入盟进度已有变动，请刷新后确认")
			return
		}
		w.cancelApplication(g, now, "撤回入盟申请")
		p.notice("申请已撤回")
		return
	}
	target := int64(c.Value)
	if c.Mode == "apply" {
		if !chief || g.Alliance != 0 {
			p.notice("只能由尚未入盟的团长提出申请")
			return
		}
		if g.Petition == a.ID {
			p.notice("已提交过入盟申请")
			return
		}
		if target != g.Petition {
			p.notice("现有申请已变动，请核对后重新提交")
			return
		}
		note := clean(c.Note, 200)
		if c.Note != "" && note == "" {
			p.notice("申请说明限 200 字")
			return
		}
		if g.Petition != 0 {
			w.cancelApplication(g, now, "更换申请联盟")
		}
		a.Petitions[g.ID] = petition{Submitted: now, Note: note}
		g.Petition = a.ID
		a.note(now, g.Name+" 提交入盟申请", 0)
		g.note(now, g.Home, "提交入盟申请 · "+a.Name, 0)
		w.bulletin(g)
		w.alertAssembly(a)
		p.notice("已向 " + a.Name + " 提交申请")
		return
	}
	if a.ID != g.Alliance || c.RunID != a.Revision {
		p.notice("联盟档案已有更新，请重新核对")
		return
	}
	executive := g.ID == a.Executor
	switch c.Mode {
	case "capital", "rescind", "prime", "localPrime":
		if !executive {
			p.notice("只有执行军团的执行官能更改首都或防御时段")
			return
		}
		p.notice(h.defenseOrder(a, c, now))
	case "accept", "decline", "revoke":
		offer, ok := a.Petitions[target]
		candidate := s.Charters[target]
		if !executive || !ok || candidate == nil || candidate.Petition != a.ID || candidate.Alliance != 0 || (offer.Effective != 0) != (c.Mode == "revoke") {
			p.notice("无审批权限或申请状态已经变化")
			return
		}
		if c.Mode != "accept" {
			label := "入盟申请未获批准"
			if c.Mode == "revoke" {
				label = "执行军团撤销入盟批准"
			}
			w.cancelApplication(candidate, now, label)
			p.notice(label)
			return
		}
		offer.Effective = now + accessionDelay
		offer.Ratified = now
		a.Petitions[target] = offer
		candidate.note(now, candidate.Home, "入盟已批准 · 等待 24 小时 · "+a.Name, 0)
		a.note(now, "批准 "+candidate.Name+" 入盟，24 小时后生效", 0)
		w.bulletin(candidate)
		p.notice("批准完成，24 小时后生效")
	case "endorse":
		x := a.Members[g.ID]
		if !chief || a.Members[target].Since == 0 || target == x.Supports {
			p.notice("只能由团长改为支持另一家正式成员军团")
			return
		}
		x.Supports = target
		a.Members[g.ID] = x
		a.note(now, g.Name+" 支持 "+s.Charters[target].Name+" 担任执行军团", 0)
		a.election(s, now)
		p.notice("已登记本团的支持")
	case "leave":
		if !chief || target != g.ID {
			p.notice("仅团长可以退出联盟")
			return
		}
		w.removeSignatory(a, g, now, "主动退出联盟")
		p.notice("已退出 " + a.Name)
	case "expel":
		if !chief || !executive || target == g.ID || a.Members[target].Since == 0 {
			p.notice("请由执行军团团长选择其他正式成员军团")
			return
		}
		w.removeSignatory(a, s.Charters[target], now, "被移出联盟")
		p.notice("已移除成员军团")
	case "about":
		note := clean(c.Note, 240)
		if !executive || c.Note != "" && note == "" {
			p.notice("执行军团可更新联盟简介，限 240 字")
			return
		}
		a.About = note
		a.note(now, g.Name+" 更新联盟简介", 0)
		p.notice("已发布联盟简介")
	case "pay":
		if !chief || !executive || c.Price != a.fee() || c.Value != a.Cycle || !w.chargeDues(a, now, false) {
			p.notice("请检查执行军团团长权限、未付账期和金库余额")
			return
		}
		p.notice("本期联盟月费已结清")
	case "debit":
		if !chief || !executive || c.Value != 0 && c.Value != 1 || a.Closing != 0 || c.Price != a.fee() {
			p.notice("请由执行军团团长核对本期月费，逾期应先手动补缴")
			return
		}
		label := "关闭到期自动扣费"
		a.Auto = 0
		if c.Value == 1 {
			a.Auto = g.ID
			label = "开启到期自动扣费"
		}
		g.note(now, g.Home, label+" · "+a.Name, 0)
		a.note(now, g.Name+" "+label, 0)
		p.notice(label)
	case "standing", "forget":
		name, _, _ := s.organization(target)
		if !executive || target == a.ID || name == "" || c.Slot < -2 || c.Slot > 2 {
			p.notice("请由执行军团为有效组织设定外交关系")
			return
		}
		_, exists := a.Relations[target]
		if c.Mode == "forget" {
			if !exists {
				p.notice("外交关系不存在")
				return
			}
			delete(a.Relations, target)
			a.note(now, "移除外交记录 · "+name, 0)
		} else {
			if !exists && len(a.Relations) >= maxRelations {
				p.notice("联盟外交名录已满")
				return
			}
			a.Relations[target] = c.Slot
			a.note(now, fmt.Sprintf("更新外交关系 · %s · %+d", name, 5*c.Slot), 0)
		}
		p.notice("联盟外交名录已更新")
	default:
		p.notice("未知的联盟事务")
		return
	}
	h.nextAlliance = 0
	w.settleAlliances(now)
	w.alertAssembly(a)
}
