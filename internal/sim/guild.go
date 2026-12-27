package sim

import (
	"fmt"
	"slices"
	"strings"
)

type charter struct {
	Alliance      int64          `json:"alliance,omitempty"`
	Petition      int64          `json:"petition,omitempty"`
	Establishment [4]int         `json:"establishment,omitzero"`
	Office        int            `json:"office,omitempty"`
	ID            int64          `json:"id"`
	Founded       int64          `json:"founded"`
	Name          string         `json:"name"`
	Tag           string         `json:"tag"`
	About         string         `json:"about"`
	Home          int            `json:"home"`
	Rally         int            `json:"rally"`
	Bank          int            `json:"bank"`
	Points        int            `json:"points"`
	Members       map[string]int `json:"members"`
	Applications  []string       `json:"applications,omitempty"`
	Projects      [3]int         `json:"projects"`
	Records       []entry        `json:"records,omitempty"`
}

func (g *charter) note(now int64, id int, title string, amount int) {
	g.Bank += amount
	if len(g.Records) >= 40 {
		g.Records = slices.Delete(g.Records, 0, 1)
	}
	g.Records = append(g.Records, entry{now, id, title, amount, g.Bank})
}
func (w *World) bulletin(g *charter) {
	if g == nil {
		return
	}
	for id := range g.Members {
		w.signal(id)
	}
}
func (w *World) affiliate(g *charter, id string, role int) {
	s := &w.hub.Network
	if role == 0 {
		delete(g.Members, id)
		delete(s.Rosters, id)
	} else {
		g.Members[id] = role
		s.Rosters[id] = g.ID
	}
	if u := w.registry[id]; u != nil {
		w.label(u)
		w.signal(id)
	}
}
func (w *World) revoke(id string) {
	s := &w.hub.Network
	b := s.address(id)
	if g := s.Charters[b.Applied]; g != nil {
		if i := slices.Index(g.Applications, id); i >= 0 {
			g.Applications = slices.Delete(g.Applications, i, i+1)
			w.bulletin(g)
		}
	}
	b.Applied = 0
	w.signal(id)
}
func (z *sector) corporate(p *pilot, c Command, now int64) {
	w := z.world
	h := &w.hub
	s := &h.Network
	g := s.member(p.ID)
	id := z.info.ID
	switch c.Mode {
	case "create":
		tag := strings.ToUpper(strings.TrimSpace(c.Target))
		name := clean(c.Note, 18)
		if g != nil || !p.Docked || p.Credits < 12000 {
			p.notice("请先离开原军团，在星港准备注册费 12,000 CR")
			return
		}
		if name == "" || !validTag(tag) {
			p.notice("军团名限 18 字，标识限 1–5 个文字或数字")
			return
		}
		for _, other := range s.Charters {
			if strings.EqualFold(name, other.Name) || strings.EqualFold(tag, other.Tag) {
				p.notice("名称或标识已被注册")
				return
			}
		}
		qualifications := p.management()
		if qualifications[0] < 1 {
			p.notice("注册需先完成组织管理 I，可在专业技能中购买并注入教材")
			return
		}
		p.Credits -= 12000
		p.write(now, "军团注册 · "+name, -12000)
		w.revoke(p.ID)
		g = &charter{ID: h.next(), Name: name, Tag: tag, Office: z.berth() + 1, Home: id, Rally: id, Founded: now, Members: make(map[string]int)}
		g.Establishment = qualifications
		s.Charters[g.ID] = g
		w.affiliate(g, p.ID, 3)
		g.note(now, id, p.ship.Name+" 创立军团", 0)
		p.notice("军团已注册 · " + name)
		return
	case "apply":
		other := s.Charters[c.Ref]
		if g != nil || other == nil || len(other.Members) >= other.capacity() || len(other.Applications) >= applicationLimit {
			p.notice("军团不存在、名额已满或你已有军团")
			return
		}
		w.revoke(p.ID)
		other.Applications = append(other.Applications, p.ID)
		s.address(p.ID).Applied = other.ID
		w.signal(p.ID)
		w.bulletin(other)
		p.notice("已发出申请 · " + other.Name)
		return
	case "retract":
		w.revoke(p.ID)
		p.notice("申请已撤回")
		return
	}
	if g == nil || g.ID != c.Ref {
		p.notice("请刷新当前军团档案")
		return
	}
	rank := g.Members[p.ID]
	admin := rank >= 2
	target := c.Target
	rankOf := g.Members[target]
	name := p.ship.Name
	switch c.Mode {
	case "establishment":
		plan := p.management()
		if rank != 3 || plan[0] == 0 {
			p.notice("仅已完成组织管理 I 的团长可以更新军团编制")
			return
		}
		limit := seats(plan)
		if c.Value != limit || c.Price != g.capacity() {
			p.notice("登记编制或团长技能已有变动，请重新确认")
			return
		}
		if limit <= g.capacity() {
			p.notice("现有登记编制较高或相同，保留原有名额")
			return
		}
		g.Establishment = plan
		g.note(now, id, fmt.Sprintf("%s 更新编制至 %d 人", name, limit), 0)
		p.notice(fmt.Sprintf("军团编制已扩充至 %d 人", limit))
	case "approve", "decline":
		if !admin || !slices.Contains(g.Applications, target) || s.Rosters[target] != 0 {
			p.notice("无审批权限或申请已失效")
			return
		}
		if c.Mode == "approve" && len(g.Members) >= g.capacity() {
			p.notice("编制已满")
			return
		}
		w.revoke(target)
		if c.Mode == "approve" {
			w.affiliate(g, target, 1)
			g.note(now, id, h.names[target]+" 加入军团", 0)
		}
		p.notice("申请已处理")
	case "rank":
		if rank != 3 || rankOf == 0 || target == p.ID || c.Value < 1 || c.Value > 3 {
			p.notice("仅团长可调整其他成员职务")
			return
		}
		if c.Value == 3 {
			g.Members[p.ID] = 2
		}
		g.Members[target] = c.Value
		g.note(now, id, fmt.Sprintf("%s 任命 %s 为%s", name, h.names[target], []string{"", "成员", "执行官", "团长"}[c.Value]), 0)
		p.notice("职务已更新")
	case "kick":
		if !admin || rankOf == 0 || rank <= rankOf {
			p.notice("无权移除这名成员")
			return
		}
		w.affiliate(g, target, 0)
		g.note(now, id, name+" 移除成员 "+h.names[target], 0)
	case "leave":
		if rank == 3 {
			if g.Alliance != 0 || g.Petition != 0 {
				p.notice("请先退出联盟或撤回入盟申请，再解散军团")
				return
			}
			if len(g.Members) > 1 || g.Bank != 0 {
				p.notice("请移交团长，或在成员和金库均已清空后解散")
				return
			}
			for _, f := range s.Frontier {
				if f.Owner == g.ID || f.Contender == g.ID {
					p.notice("请先放弃领地或结束当前争夺")
					return
				}
			}
			for _, x := range h.Yards {
				if x.Corporation == g.ID {
					p.notice("请先回收军团名下的建筑")
					return
				}
			}
			for _, b := range h.Safety {
				if b.Corporation == g.ID {
					p.notice("请先领取军团名下的安全转移物资")
					return
				}
			}
			for len(g.Applications) > 0 {
				w.revoke(g.Applications[0])
			}
			w.discardDiplomacy(g.ID, now)
			h.removeAffiliation(g.ID, now)
			h.releaseLandings(g.ID)
			delete(s.Charters, g.ID)
		}
		w.affiliate(g, p.ID, 0)
		g.note(now, id, name+" 离开军团", 0)
		p.notice("已离开 " + g.Name)
	case "donate", "withdraw":
		n := c.Value
		if !p.Docked || n <= 0 || n > maxBalance {
			p.notice("请停靠星港并输入正整数金额")
			return
		}
		if c.Mode == "donate" {
			if p.Credits < n || g.Bank > maxBalance-n {
				p.notice("个人余额不足或金库已满")
				return
			}
			p.Credits -= n
			g.note(now, id, name+" 捐赠", n)
			p.write(now, "捐赠 · "+g.Name, -n)
		} else {
			if rank != 3 || g.Bank < n || p.Credits > maxBalance-n {
				p.notice("仅团长可提取，请检查余额")
				return
			}
			p.Credits += n
			g.note(now, id, name+" 提取", -n)
			p.write(now, "军团拨款 · "+g.Name, n)
		}
		p.notice("金库交易完成")
	case "about":
		text := clean(c.Note, 120)
		if !admin || text == "" {
			p.notice("需要执行官权限，公告限 120 字")
			return
		}
		g.About = text
		g.note(now, id, name+" 更新公告", 0)
	case "rally":
		if !admin || !validSector(c.Value) {
			p.notice("需要执行官权限与有效星系")
			return
		}
		g.Rally = c.Value
		g.note(now, id, name+" 指定集结点 · "+w.sectors[c.Value].info.Name, 0)
	case "project":
		i := c.Item
		if !admin || !p.Docked || i < 0 || i >= 3 || g.Projects[i] >= 3 {
			p.notice("请以执行官身份入港，选择未满级的项目")
			return
		}
		level := g.Projects[i] + 1
		amount := 20000 * level
		if c.Price > 0 && c.Price != amount {
			p.notice("项目等级已变化，请重新确认")
			return
		}
		if g.Bank < amount {
			p.notice("金库资金不足")
			return
		}
		g.Projects[i]++
		g.Points += level * 100
		g.note(now, id, fmt.Sprintf("%s 启动 %s · %d 级", name, []string{"矿场协作", "会战悬赏", "领地中继"}[i], level), -amount)
		for member := range g.Members {
			if u := w.registry[member]; u != nil {
				w.label(u)
			}
		}
		p.notice("军团项目生效")
	default:
		return
	}
	w.bulletin(g)
}
