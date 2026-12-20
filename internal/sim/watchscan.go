package sim

import (
	"cmp"
	"math/rand/v2"
	"slices"
	"unicode/utf8"
)

const reconLimit = 8

// This is an observation, never a reference to a yard. Empty upgrade
// lists are meaningful. Position in the list is the power priority.
// A successful scout receives no inventories, ACLs or fuel balances.
type observedUpgrade struct {
	Item int  `json:"item"`
	On   bool `json:"on"`
}
type observation struct {
	Ref     int64             `json:"ref"`
	At      int64             `json:"at"`
	Name    string            `json:"name"`
	Realm   int               `json:"realm"`
	Way     int               `json:"way"`
	Item    int               `json:"item"`
	Tool    int               `json:"tool"`
	Hour    int               `json:"hour"`
	Pending defenseShift      `json:"change,omitzero"`
	Parts   []observedUpgrade `json:"upgrades,omitempty"`
}
type reconArchive []observation

func (a reconArchive) valid() bool {
	if len(a) > reconLimit {
		return false
	}
	for _, o := range a {
		if o.Ref <= 0 || o.Ref >= 1<<52 || o.At <= 0 || o.At >= 1<<44 || !knownRealm(o.Realm) || !validPosition(hostStar(o.Realm), o.Way) || realmOf(hostStar(o.Realm), o.Way) != o.Realm || !utf8.ValidString(o.Name) || len(o.Name) == 0 || utf8.RuneCountInString(o.Name) > 30 || !reconTool(product(o.Tool)) || !canReadPost(o.Item) {
			return false
		}
		if o.Item == jurisdictionHub {
			if o.Pending != (defenseShift{}) || o.Hour != 0 || len(o.Parts) > 256 {
				return false
			}
			for _, v := range o.Parts {
				if it := product(v.Item); it == nil || it.Branch != "frontier" || it.deployable() {
					return false
				}
			}
		} else if len(o.Parts) > 0 || o.Hour < 0 || o.Hour >= 24 || !(&stead{Item: o.Item, Shift: o.Pending, Timer: o.Hour}).validClock() {
			return false
		}
	}
	return true
}

func canReadPost(item int) bool {
	a := product(item)
	return a != nil && a.deployable() && (item == jurisdictionHub || (&stead{Item: item}).defendedClock())
}

func reconTool(a *article) bool {
	return a != nil && a.Branch == "kit" && (a.Role == "data" || a.Role == "relic" || a.Role == "hybrid") && a.n("reach") > 0 && a.n("aids") >= 1 && a.n("aids") <= 3
}

type scanChoice struct {
	Item     int    `json:"item"`
	Slot     int    `json:"slot"`
	Reach    int    `json:"reach"`
	Strength int    `json:"strength"`
	Health   int    `json:"health"`
	Slots    int    `json:"tools"`
	Draw     int    `json:"draw"`
	Reason   string `json:"reason,omitempty"`
}
type scanSubject struct {
	ID     string  `json:"id"`
	Ref    int64   `json:"ref"`
	Name   string  `json:"name"`
	Item   int     `json:"item"`
	Range  float64 `json:"range"`
	Level  int     `json:"level"`
	Lock   bool    `json:"locked"`
	Reason string  `json:"reason,omitempty"`
}
type scanSession struct {
	Run      int64  `json:"run"`
	Target   string `json:"target"`
	Ref      int64  `json:"ref"`
	Tool     int    `json:"tool"`
	Slot     int    `json:"slot"`
	Revision int64  `json:"-"`
	actor    *Entity
}
type scanDesk struct {
	Sites    []scanSubject `json:"sites,omitempty"`
	Choices  []scanChoice  `json:"tools,omitempty"`
	Revision int64         `json:"revision"`
	Active   *scanSession  `json:"active,omitempty"`
	Board    *decodeView   `json:"board,omitempty"`
	Records  reconArchive  `json:"records,omitempty"`
}

func (p *pilot) scanTool(slot int) scanChoice {
	out := scanChoice{Slot: slot}
	if slot < 8 || slot >= 16 || p.inCapsule() {
		return out
	}
	id := p.Equipment.Instruments[p.Active][slot]
	it := mounted(id)
	if !reconTool(it) {
		return out
	}
	skill := p.subject(96)
	if it.Role == "relic" {
		skill = p.subject(95)
	} else if it.Role == "hybrid" {
		skill = max(skill, p.subject(95))
	}
	out.Item = it.ID
	out.Strength = it.n("packet") + p.analysisGrade(it)
	if p.Active == 3 {
		out.Strength += 5
	}
	out.Health = it.n("integrity") + 4*p.analysisGrade(it) + 10*skill + int(p.mind["decode"])
	out.Draw = p.moduleCost(it.n("draw"))
	out.Reach = it.n("reach")
	out.Slots = it.n("aids")
	if id < 0 {
		out.Reason = "分析仪离线"
	} else if why := p.unmet(it.Need); why != "" {
		out.Reason = why
	}
	return out
}

func scanLevel(item int) int {
	switch item {
	case jurisdictionHub:
		return 7
	case orbitalLift:
		return 4
	}
	if a := product(item); a != nil {
		switch a.n("size") {
		case 2:
			return 5
		case 3:
			return 7
		case 4:
			return 10
		}
	}
	return 3
}
func (x *stead) observed(now int64, tool int) observation {
	o := observation{Ref: x.ID, Name: x.Title, Item: x.Item, Realm: x.Realm, Way: x.Way, At: now, Tool: tool}
	if x.Item == jurisdictionHub {
		for _, q := range x.Parts {
			o.Parts = append(o.Parts, observedUpgrade{Item: q.Item, On: q.On && q.Done <= now})
		}
	} else {
		o.Hour = x.Timer
		o.Pending = x.Shift
	}
	return o
}

func (h *clearingHouse) localScan(p *pilot, a *yardActor, now int64) (*stead, scanSubject) {
	z := p.grid
	if a == nil || z.objects[a.ID] != &a.Entity || !canReadPost(a.Variant) || a.HP <= 0 {
		return nil, scanSubject{}
	}
	x := h.yard(a.id, now)
	if x == nil || x.Item != a.Variant || x.Realm != z.realm() || x.Way != z.info.Orbit || x.received(now) || x.expired(now) {
		return nil, scanSubject{}
	}
	row := scanSubject{ID: a.ID, Ref: x.ID, Name: x.Title, Item: x.Item, Level: scanLevel(x.Item), Range: distance(&p.ship, &a.Entity), Lock: z.hasFix(p, &a.Entity)}
	switch {
	case !x.built(now):
		row.Reason = "设施尚未启用"
	case p.Docked || p.Hull == 0 || p.inCapsule() || p.receiving() || p.crossing() || p.Action == "align" || p.Action == "slip" || p.Action == "spool" || p.Action == "jump" || p.SlingMS > 0 || p.masked():
		row.Reason = "请结束航程并解除隐形"
	case p.fastening(now) || p.siphoning():
		row.Reason = "舰体正在维持其他连接"
	}
	return x, row
}

func (h *clearingHouse) scanPanel(p *pilot, now int64) *scanDesk {
	h.checkScan(p, now, false)
	d := &scanDesk{Revision: p.Equipment.Order, Records: p.Recon}
	if !p.Docked && !p.crossing() {
		for _, a := range p.grid.posts {
			if _, q := h.localScan(p, a, now); q.Ref != 0 {
				d.Sites = append(d.Sites, q)
			}
		}
		slices.SortFunc(d.Sites, func(a, b scanSubject) int { return cmp.Compare(a.Ref, b.Ref) })
	}
	for slot := 8; slot < 16; slot++ {
		if t := p.scanTool(slot); t.Item > 0 {
			d.Choices = append(d.Choices, t)
		}
	}
	if board := p.lattice; board != nil && board.Watch != nil {
		d.Active = board.Watch
		d.Board = board.publicView()
	}
	if len(d.Sites) == 0 && len(d.Records) == 0 && len(d.Choices) == 0 && d.Active == nil {
		return nil
	}
	return d
}

func (h *clearingHouse) checkContact(p *pilot, q *scanSession, now int64) (*stead, scanChoice, string) {
	x, subject := h.localScan(p, p.grid.posts[q.Ref], now)
	if x == nil || q.Target != subject.ID || p.grid.objects[q.Target] != q.actor {
		return nil, scanChoice{}, "侦察目标已离场"
	}
	if subject.Reason != "" {
		return nil, scanChoice{}, subject.Reason
	}
	if !subject.Lock {
		return nil, scanChoice{}, "请保持对该建筑的稳定锁定"
	}
	m := p.scanTool(q.Slot)
	switch {
	case m.Item == 0 || m.Item != q.Tool || p.Equipment.Order != q.Revision:
		return nil, m, "请重新确认分析仪和槽位"
	case m.Reason != "":
		return nil, m, m.Reason
	case subject.Range*1000 > float64(m.Reach):
		return nil, m, "建筑已超出分析仪作用范围"
	}
	return x, m, ""
}

func (h *clearingHouse) checkScan(p *pilot, now int64, force bool) {
	if p.lattice == nil || p.lattice.Watch == nil {
		return
	}
	if force {
		p.lattice = nil
		return
	}
	if _, _, why := h.checkContact(p, p.lattice.Watch, now); why != "" {
		p.lattice = nil
		p.notice("建筑侦察中断 · " + why)
	}
}

func (h *clearingHouse) scanOrder(p *pilot, c Command, now int64) string {
	d := p.lattice
	if c.Mode == "surveyPost" {
		if d != nil {
			return "已有解析进程，请先结束当前连接"
		}
		m := &scanSession{Target: c.Target, Ref: c.Ref, Tool: c.Value, Slot: c.Slot, Revision: c.RunID, actor: p.grid.objects[c.Target]}
		x, tool, why := h.checkContact(p, m, now)
		if why != "" {
			return why
		}
		if p.Energy < tool.Draw {
			return "电容不足，无法启动分析仪"
		}
		p.Energy -= tool.Draw
		m.Run = 1 + rand.Int64N(1<<51)
		p.lattice = (&decipher{Watch: m, Strength: tool.Strength, Coherence: tool.Health, Max: tool.Health, Revision: 1, Buffer: int(p.mind["preserve"]), Slots: tool.Slots, Level: scanLevel(x.Item), Key: rand.IntN(1 << 30)}).populate()
		p.dirty()
		return ""
	}
	if d == nil || d.Watch == nil || d.Watch.Run != c.RunID || d.Watch.Ref != c.Ref || d.Watch.Target != c.Target {
		return "侦察连接已更换或中断"
	}
	if c.Mode == "releasePost" {
		p.lattice = nil
		return ""
	}
	x, m, why := h.checkContact(p, d.Watch, now)
	if why != "" {
		p.lattice = nil
		return why
	}
	switch c.Mode {
	case "readPost":
		c.Mode = "open"
	case "assistPost":
		c.Mode = "utility"
	default:
		return "未知建筑侦察指令"
	}
	if reason := d.choose(c); reason != "" {
		return reason
	}
	if d.Coherence <= 0 {
		p.lattice = nil
		return "分析仪连接损坏，可重新接入。建筑未受损。"
	}
	if d.settle() {
		scan := x.observed(now, m.Item)
		p.Recon = append(reconArchive{scan}, p.Recon[:min(len(p.Recon), reconLimit-1)]...)
		p.lattice = nil
		p.dirty()
		p.notice("侦察完成 · 已保存「" + x.Title + "」的观测记录")
	}
	return ""
}
