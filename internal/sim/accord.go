package sim

import "fmt"

const (
	storyLength  = 9
	partners     = 3
	term         = int64(30 * 60)
	maxTerm      = term * 4
	partnerTitle = 10
)

type sponsor struct {
	Name, Title, Work string
	Goods, Units      int
}
type option struct {
	Name, Event                string
	Faction, Qty, Goods, Agent int
}
type vote struct {
	Title   string
	Reward  int
	Choices []option
}
type accordSpec struct {
	From       int
	Principals []sponsor
	Steps      []vote
}

func (s *accordSpec) check() {
	if len(s.Steps) != storyLength || len(s.Principals) != partners || s.From < 1 || s.From > len(codex.Campaign) || len(titles) < partnerTitle+partners {
		panic("invalid accord")
	}
	supply := func(item, n int) bool {
		return item > 0 && item < goodsCount && codex.Goods[item].Tradable && n > 0 && n <= 100
	}
	for i, g := range s.Principals {
		if !supply(g.Goods, g.Units) || g.Title != titles[partnerTitle+i] || codex.Honors[partnerTitle+i].Goal != storyLength {
			panic("invalid sponsor")
		}
	}
	for _, q := range s.Steps {
		if len(q.Choices) < 2 || q.Reward < 1 || q.Reward > 1e6 || q.Title == "" {
			panic("invalid accord vote")
		}
		used := [partners]bool{}
		for _, o := range q.Choices {
			if o.Faction < 0 || o.Faction >= partners || used[o.Faction] || o.Qty < 1 || o.Qty > 1000 || o.Agent < 0 || o.Agent >= 9 || o.Name == "" {
				panic("invalid accord option")
			}
			used[o.Faction] = true
			switch o.Event {
			case "gift":
				if !supply(o.Goods, o.Qty) {
					panic("invalid story supplies")
				}
			case "mine", "scan", "forge", "deliver", "salvage", "recover", "jump", "kill", "convoy":
				if o.Goods != 0 {
					panic("unexpected story supplies")
				}
			default:
				panic("invalid accord goal")
			}
		}
	}
}

// A path stores signed choices as one-based indices. Zeroes are unsigned.
// Derive influence and ending from the signed prefix, never from the client.
type accord struct {
	Path     [storyLength]uint8 `json:"path"`
	Plan     int                `json:"plan"`
	Progress int                `json:"progress"`
	Version  int64              `json:"version"`
}

func (a accord) stage() int {
	for i, n := range a.Path {
		if n == 0 {
			return i
		}
	}
	return storyLength
}
func (a accord) active() *option {
	if a.Plan <= 0 {
		return nil
	}
	i := a.stage()
	if i == storyLength || a.Plan > len(codex.Accord.Steps[i].Choices) {
		return nil
	}
	return &codex.Accord.Steps[i].Choices[a.Plan-1]
}
func (a accord) valid(chapter int) bool {
	if a == (accord{}) {
		return true
	}
	if chapter < codex.Accord.From || a.Progress < 0 || a.Version < 1 || a.Version > 1<<52 {
		return false
	}
	k := a.stage()
	for i, n := range a.Path {
		if int(n) > len(codex.Accord.Steps[i].Choices) || i > k && n != 0 {
			return false
		}
	}
	if a.Version < int64(k*2) {
		return false
	}
	if a.Plan == 0 {
		return a.Progress == 0 && k > 0
	}
	o := a.active()
	return a.Version > int64(k*2) && o != nil && a.Progress <= o.Qty && (o.Event != "gift" || a.Progress == 0)
}

type mandate struct {
	Trust  [partners]int `json:"trust"`
	Leader int           `json:"leader"`
	Index  int           `json:"index"`
}

func (a accord) tally() mandate {
	m := mandate{Index: a.stage(), Leader: -1}
	for i := 0; i < m.Index; i++ {
		id := codex.Accord.Steps[i].Choices[a.Path[i]-1].Faction
		weight := 1
		if i == storyLength-1 {
			weight = 3
		}
		m.Trust[id] += weight
		if m.Leader < 0 || m.Trust[id] >= m.Trust[m.Leader] {
			m.Leader = id
		}
	}
	return m
}

func (p *pilot) advanceVote(event string, n int) {
	a := &p.Accord
	o := a.active()
	if o == nil || o.Event != event || o.Event == "gift" || a.Progress >= o.Qty || n <= 0 {
		return
	}
	a.Progress += min(n, o.Qty-a.Progress)
	if a.Progress == o.Qty {
		p.notice("长夜公约 · " + o.Name + "，请在任意星港签署")
	}
}

type facilities [partners]int64

// Readers hold their sector's lock. Projects and inventory are immutable
// for the duration of a checkpoint. The write path asks exchange for a copy.
func (z *sector) facilities(now int64) (f facilities) {
	if z.separate() || farKind(z.info.Orbit) == moored {
		return
	}
	h := &z.world.hub
	h.Lock()
	if v := h.Markets.Venues[z.berth()]; v != nil {
		f = v.Facilities
	}
	h.Unlock()
	for i, until := range f {
		if until <= now {
			f[i] = 0
		}
	}
	return
}
func (z *sector) sponsor(id int, now int64) {
	h := &z.world.hub
	h.Lock()
	f := &h.Markets.exchange(z.berth(), now).Facilities
	f[id] = min(now+maxTerm, max(now, f[id])+term)
	h.Unlock()
	// All local pilots must refresh their quotes even if otherwise idle.
	for _, u := range z.players {
		u.dirty()
	}
	z.announce(codex.Accord.Principals[id].Name + " · " + codex.Accord.Principals[id].Work + " 已在本港生效")
}

func (z *sector) accords(p *pilot, c Command, now int64) {
	a := &p.Accord
	if p.Chapter < codex.Accord.From {
		p.notice("完成寂海航篇前三章后接入长夜公约")
		return
	}
	if a.Version != c.Ref || a.Version >= 1<<52 {
		p.notice("公约记录已更新，请重新确认")
		return
	}
	k := a.stage()
	if c.Mode == "renew" {
		id := c.Item - 1
		if k != storyLength || id < 0 || id >= partners || !p.Docked || c.Origin != p.sector+1 {
			p.notice("请完成长夜公约后，在星港选择要增援的项目")
			return
		}
		g := codex.Accord.Principals[id]
		if z.facilities(now)[id] > now+maxTerm-term {
			p.notice("本港项目剩余时间超过 90 分钟，稍后再增援")
			return
		}
		if p.available(g.Goods) < g.Units {
			p.notice("随舰物资不足，请从市场采购或转入货舱")
			return
		}
		p.adjust(g.Goods, -g.Units)
		a.Version++
		z.sponsor(id, now)
		p.write(now, "公约增援 · "+g.Work, 0)
		p.notice(fmt.Sprintf("已捐赠 %s × %d，%s 延长 30 分钟", codex.Goods[g.Goods].Name, g.Units, g.Work))
		return
	}
	if k >= storyLength || c.Value != k+1 {
		p.notice("请查看当前公约进度")
		return
	}
	q := codex.Accord.Steps[k]
	if c.Item < 1 || c.Item > len(q.Choices) {
		p.notice("请选择一项提案")
		return
	}
	o := q.Choices[c.Item-1]
	switch c.Mode {
	case "plan":
		if a.Plan == c.Item {
			return
		}
		a.Plan, a.Progress = c.Item, 0
		a.Version++
		p.dirty()
		p.notice("长夜公约 · " + o.Name + " 已选定")
	case "sign":
		if a.Plan != c.Item || !p.Docked || c.Origin != p.sector+1 {
			p.notice("请在当前星港核对已选提案")
			return
		}
		if p.Credits > maxBalance-q.Reward {
			p.notice("资金余额已达上限")
			return
		}
		if o.Event == "gift" {
			if p.available(o.Goods) < o.Qty {
				p.notice("所需物资必须放在随舰货舱")
				return
			}
			p.adjust(o.Goods, -o.Qty)
		} else if a.Progress < o.Qty {
			p.notice("本项提案尚未达成")
			return
		}
		a.Path[k] = uint8(c.Item)
		a.Plan, a.Progress = 0, 0
		a.Version++
		p.Credits += q.Reward
		p.Standing += 20
		z.sponsor(o.Faction, now)
		p.write(now, "长夜公约 · "+q.Title, q.Reward)
		p.notice(fmt.Sprintf("公约签署 · %s   +%d CR   +20 声望", q.Title, q.Reward))
		if k+1 == storyLength {
			p.notice("长夜公约 · 终幕已送达，解锁称号「" + titles[partnerTitle+a.tally().Leader] + "」")
		}
	default:
		p.notice("无效的公约操作")
	}
}
