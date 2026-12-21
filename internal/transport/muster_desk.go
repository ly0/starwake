package transport

import (
	"slices"
	"strings"
	"time"
)

// The unjoined pilot sees the sender and public terms only. Do not attach
// a roster, an orbit, a chat message, or a hidden Finder code.
type paperView struct {
	Ref       int64  `json:"ref"`
	Kind      string `json:"kind"`
	Name      string `json:"name"`
	Chief     string `json:"chief,omitempty"`
	Code      string `json:"code,omitempty"`
	Until     int64  `json:"until"`
	CanCancel bool   `json:"canCancel,omitempty"`
	Listing   int64  `json:"listing,omitempty"`
	Origin    int    `json:"origin,omitempty"`
	Plan      int    `json:"plan,omitempty"`
	Role      int    `json:"role,omitempty"`
	Limit     int    `json:"limit,omitempty"`
	Size      int    `json:"size,omitempty"`
	Policy    string `json:"policy,omitempty"`
}

type musterView struct {
	Type     string      `json:"type"`
	Now      int64       `json:"now"`
	Done     string      `json:"done,omitempty"`
	Failed   bool        `json:"failed,omitempty"`
	Message  string      `json:"message,omitempty"`
	Code     string      `json:"code,omitempty"`
	Stamp    int64       `json:"stamp,omitempty"`
	ChiefID  string      `json:"chiefId,omitempty"`
	Deputies []string    `json:"deputies,omitempty"`
	Policy   string      `json:"policy,omitempty"`
	Limit    int         `json:"limit,omitempty"`
	Notice   string      `json:"notice,omitempty"`
	Quiet    bool        `json:"quiet,omitempty"`
	Log      []crewEvent `json:"log,omitempty"`
	Pending  []paperView `json:"pending,omitempty"`
	Excluded []exclusion `json:"excluded,omitempty"`
}

func (a *application) view(p *peer) paperView {
	v := paperView{Ref: a.ref, Kind: "request", Until: a.until.UnixMilli()}
	if a.ad != nil {
		v.Listing = a.ad.id
		v.Origin = a.ad.star + 1
		v.Plan = a.ad.plan
		v.Role = a.role
	}
	if a.offered {
		v.Kind = "invite"
	} else if a.issuer != nil {
		v.Kind = "approved"
	}
	c := a.crew
	if p == a.candidate {
		v.Chief = callSign(c.owner)
		v.Name = v.Chief
		if a.issuer != nil {
			v.Name = callSign(a.issuer)
		}
		if !a.offered && a.ad == nil {
			v.Code = c.code
		}
		v.Limit = c.limit
		v.Size = len(c.members)
		v.Policy = c.policy
	} else {
		v.Name = callSign(a.candidate)
		v.CanCancel = a.issuer != nil && (a.issuer == p || p == c.owner)
	}
	return v
}
func (b *musterBook) view(p *peer, r receipt, now time.Time) musterView {
	v := musterView{Type: "muster", Now: now.UnixMilli(), Done: r.action, Message: r.message, Failed: r.failed, Quiet: p.quiet}
	papers := p.mailbox
	if c := b.crews[p.team]; c != nil {
		v.Code = c.code
		v.Stamp = c.stamp
		v.ChiefID = c.owner.pilot.ID
		v.Limit = c.limit
		v.Policy = c.policy
		v.Notice = c.notice
		v.Log = c.events
		for member, j := range c.members {
			if j.deputy {
				v.Deputies = append(v.Deputies, member.pilot.ID)
			}
		}
		slices.Sort(v.Deputies)
		if c.officer(p) {
			papers = c.pending
		}
		if c.owner == p {
			for _, e := range c.excluded {
				v.Excluded = append(v.Excluded, e)
			}
			slices.SortFunc(v.Excluded, func(a, b exclusion) int { return int(b.Ref - a.Ref) })
		}
	}
	for _, a := range papers {
		if now.Before(a.until) && a.visible(p) {
			v.Pending = append(v.Pending, a.view(p))
		}
	}
	slices.SortFunc(v.Pending, func(a, b paperView) int { return int(b.Ref - a.Ref) })
	return v
}

func (f *fleets) manage(p *peer, c *charter, m request, now time.Time) string {
	b := &f.muster
	if m.Mode == "restore" {
		for id, x := range c.excluded {
			if x.Ref == m.Ref {
				delete(c.excluded, id)
				c.log(x.Name + "　解除入队限制")
				b.change(c)
				return ""
			}
		}
		return "限制名单已更新"
	}
	if m.Mode == "settings" {
		if why := m.Muster.valid(); why != "" {
			return why
		}
		if m.Muster.Limit < len(c.members) {
			return "上限不能低于当前人数"
		}
		f.configure(c, m.Muster)
		b.countChanged(c)
		return ""
	}
	var member *peer
	for q := range c.members {
		if q.pilot.ID == m.Target && q != p {
			member = q
			break
		}
	}
	if member == nil {
		return "请重新选择队员"
	}
	seat := c.members[member]
	name := callSign(member)
	switch m.Mode {
	case "remove":
		if len(c.excluded) >= refusalMax {
			return "限制名单已满，请先解除部分限制"
		}
		if why := member.server.world.ChangeFleet(member.pilot.ID, "leave"); why != "" {
			return "对方" + why
		}
		c.excluded[member.pilot.ID] = exclusion{name, b.next()}
		c.log(name + "　由队长移出")
		f.assign(member, "")
		b.tell(member, receipt{message: "队长已将你移出「" + c.code + "」"})
		return ""
	case "hand":
		if !member.musterReady {
			return "该队员需刷新至新版再接任"
		}
		f.closeRecruitment(c)
		b.handover(c, member)
		return ""
	case "promote", "demote":
		add := m.Mode == "promote"
		if add == seat.deputy {
			return "职务已变更"
		}
		if add && !member.musterReady {
			return "该队员需刷新至新版再受任"
		}
		seat.deputy = add
		c.members[member] = seat
		if add {
			c.log(name + "　获任副队长")
			b.tell(member, receipt{message: "队长已委任你为副队长　·　按 F 处理邀请与申请"})
		} else {
			c.log(name + "　卸任副队长")
			b.revoke(c, member)
			b.tell(member, receipt{message: "你已卸任副队长"})
		}
		b.change(c)
		return ""
	}
	return "未知的编组操作"
}

func (f *fleets) processMuster(p *peer, m request, now time.Time) string {
	b := &f.muster
	code := strings.TrimSpace(m.Note)
	switch m.Mode {
	case "sync":
		return ""
	case "quiet", "listen":
		p.quiet = m.Mode == "quiet"
		if p.quiet {
			for _, a := range p.mailbox {
				if a.offered {
					b.unlink(a)
				}
			}
		}
		return ""
	case "found":
		if p.team != "" {
			return "请先离开当前舰队"
		}
		if !validName(code) {
			return "代号限 1–14 个文字、数字、空格、短横线或下划线"
		}
		if why := m.Muster.valid(); why != "" {
			return why
		}
		if len(f.teams[code]) != 0 {
			return "该代号已在使用中，请换一个代号"
		}
		if why := f.enlist(p, code); why != "" {
			return why
		}
		f.configure(b.crews[code], m.Muster)
		return ""
	case "apply":
		return b.apply(p, b.crews[code], nil, 0, now)
	case "accept", "decline", "withdraw":
		return f.respond(p, m.Mode, m.Ref, now)
	}
	c := b.crews[p.team]
	if c == nil || c.code != code || !f.teams[p.team][p] || !c.officer(p) || c.stamp != m.Stamp {
		return "舰队或管理权限已变化，请重新确认"
	}
	switch m.Mode {
	case "invite":
		return b.invite(p, c, m.Target, now)
	case "cancel", "reject", "approve":
		return f.review(p, c, m.Mode, m.Ref, now)
	}
	if c.owner != p {
		return "仅队长可执行此操作"
	}
	return f.manage(p, c, m, now)
}
func (f *fleets) musterOrder(p *peer, m request, now time.Time) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if !p.musterReady {
		p.problem("请刷新驾驶舱以使用入队管理")
		return
	}
	b := &f.muster
	b.expire(now)
	why := f.processMuster(p, m, now)
	reply := receipt{action: m.Mode}
	if why != "" {
		reply = receipt{message: why, failed: true}
	}
	b.tell(p, reply)
	b.flush(now)
}
