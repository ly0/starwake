package sim

import (
	"fmt"
	"slices"
)

// Installations are personal concessions on a shared world. Stock is
// local to the planet, never magically transported with a pilot. Only
// the automated schedule can be managed over a long-distance link.
type installation struct {
	Sector   int    `json:"sector"`
	Site     int    `json:"site"`
	Ref      int64  `json:"ref"`
	Level    [3]int `json:"level"`
	Bins     [3]int `json:"bins"`
	Fuel     int    `json:"fuel"`
	Total    int64  `json:"total"`
	Schedule cycle  `json:"schedule"`
}
type cycle struct {
	Program int   `json:"program"`
	Units   int   `json:"units"`
	Left    int   `json:"left"`
	Seconds int   `json:"seconds"`
	Next    int64 `json:"next"`
}
type prospect struct {
	Lat     int    `json:"lat"`
	Lon     int    `json:"lon"`
	Yield   [3]int `json:"yield"`
	Seconds [3]int `json:"seconds"`
}
type planetSurvey struct {
	Type    string       `json:"type"`
	Time    int64        `json:"time"`
	Sector  int          `json:"sector"`
	Globe   int          `json:"globe"`
	Slots   int          `json:"slots"`
	Details [12]prospect `json:"details"`
	Ref     int64        `json:"ref"`
}

func planetKind(sector int) int      { return (codex.Sectors[sector%16].Globe + sector/64) % 4 }
func (p *pilot) licenses() int       { return min(4, 1+p.Standing/80) }
func (b installation) capacity() int { return b.Level[1] * codex.Outpost.Capacity }
func (b installation) occupied() int { return b.Bins[0] + b.Bins[1] + b.Bins[2] }
func (p *pilot) base(id int) *installation {
	for i := range p.Outposts {
		if p.Outposts[i].Sector == id {
			return &p.Outposts[i]
		}
	}
	return nil
}

// Each site has different draw rates, processing and sun exposure. A
// site's best deposit is never also its best processor. Acquisition and
// forecasts use the same function, even across a change of client.
func (p *pilot) prospect(port, site int) prospect {
	info := codex.Surfaces[planetKind(port)]
	hash := uint32(port*73 + site*8153 + 13)
	roll := func(max uint32) int {
		hash = 1664525*hash + 1013904223
		return int((hash >> 11) % max)
	}
	hot := (site + port) % 3
	s := prospect{Lat: 46 - 46*(site/4) + roll(17) - 8, Lon: -148 + (site%4)*90 + roll(27) - 13 + (site/4)*12}
	level := [3]int{1, 1, 1}
	if b := p.base(port); b != nil && b.Site == site {
		level = b.Level
	}
	for i := range s.Yield {
		base := info.Rate[i]
		if i < 2 {
			base += level[0] - 1
		} else {
			base += level[2] - 1
		}
		if i == hot && i < 2 {
			base += max(1, base/2)
		}
		s.Yield[i] = base
		efficiency := 92 + roll(21) - 3*p.Ranks[7]
		if i == hot {
			efficiency -= 20
		}
		s.Seconds[i] = max(15, (codex.Outpost.BaseSeconds[i]*efficiency+50)/100)
	}
	return s
}
func (p *pilot) geologicalSurvey(port int, now int64) planetSurvey {
	s := planetSurvey{Type: "planet", Time: now, Sector: port, Globe: planetKind(port), Slots: p.licenses()}
	for i := range s.Details {
		s.Details[i] = p.prospect(port, i)
	}
	if b := p.base(port); b != nil {
		s.Ref = b.Ref
	}
	return s
}

func (c *career) validOutposts() bool {
	if len(c.Outposts) > min(4, 1+c.Standing/80) || c.Serial > 1<<52 {
		return false
	}
	for i, b := range c.Outposts {
		if !validSector(b.Sector) || b.Site < 0 || b.Site >= 12 || b.Ref <= 0 || b.Ref > c.Serial || b.Fuel < 0 || b.Fuel > codex.Outpost.MaxFuel || b.Total < 0 || b.Total > 1<<52 {
			return false
		}
		for _, other := range c.Outposts[:i] {
			if other.Sector == b.Sector || other.Ref == b.Ref {
				return false
			}
		}
		for j, l := range b.Level {
			if l < 1 || l > 3 || b.Bins[j] < 0 || b.Bins[j] > 3*codex.Outpost.Capacity {
				return false
			}
		}
		q := b.Schedule
		if q != (cycle{}) && (q.Next <= 0 || q.Next > 1<<48 || q.Program < 0 || q.Program > 2 || q.Units < 1 || q.Units > 64 || q.Seconds < 15 || q.Seconds > 300 || q.Left <= 0 || q.Left > codex.Outpost.MaxFuel) {
			return false
		}
		if b.Fuel+max(0, q.Left-1) > codex.Outpost.MaxFuel {
			return false
		}
		if q.Program == 2 {
			feed := codex.Surfaces[planetKind(b.Sector)].Feed
			if b.occupied()+(q.Left-1)*(feed[0]+feed[1]) > b.capacity() {
				return false
			}
		}
		if b.occupied()+q.Left*q.Units > b.capacity() {
			return false
		}
	}
	return true
}
func (p *pilot) amend(b *installation) {
	p.Serial++
	b.Ref = p.Serial
	p.dirty()
}

// Consume fuel and reserve all inputs at start. Tick, login and command
// paths share this calculation. Catch-up is constant time per outpost,
// independent of how long the pilot was offline. A run never changes its
// recipe, deposit efficiency or duration halfway through.
func (p *pilot) advanceOutposts(now int64) {
	for i := range p.Outposts {
		b := &p.Outposts[i]
		q := &b.Schedule
		if q.Left == 0 || now < q.Next {
			continue
		}
		n := min(q.Left, 1+int((now-q.Next)/int64(q.Seconds)))
		b.Bins[q.Program] += n * q.Units
		b.Total += int64(n * q.Units)
		q.Left -= n
		q.Next += int64(n * q.Seconds)
		if q.Left == 0 {
			*q = cycle{}
			p.notice(fmt.Sprintf("行星作业完成 · %04d 星区，等待提货", b.Sector))
		}
		p.amend(b)
	}
}

func (p *pilot) deploy(c Command, now int64) {
	spec := codex.Outpost
	if !p.Docked || p.sector != c.Value || c.Item < 0 || c.Item >= 12 || p.base(c.Value) != nil || len(p.Outposts) >= p.licenses() {
		p.notice("请停靠目标星港，确认选址和剩余许可")
		return
	}
	if p.Credits < spec.Price || p.available(6) < spec.Glass {
		p.notice("建造需要足够资金和随舰折光玻璃")
		return
	}
	p.Credits -= spec.Price
	p.adjust(6, -spec.Glass)
	b := installation{Sector: c.Value, Site: c.Item, Level: [3]int{1, 1, 1}, Fuel: spec.Charge}
	p.amend(&b)
	p.Outposts = append(p.Outposts, b)
	s := codex.Surfaces[planetKind(c.Value)]
	p.write(now, "建立"+s.Building, -spec.Price)
	p.notice(s.Sites[c.Item] + " 完成建设，可以开始作业")
}

func (p *pilot) outpostCommand(c Command, now int64) {
	if !validSector(c.Value) {
		return
	}
	if c.Mode == "deploy" {
		p.deploy(c, now)
		return
	}
	b := p.base(c.Value)
	if b == nil || b.Ref != c.Ref {
		p.notice("行星设施状态已变更，请重新确认")
		return
	}
	// The freight elevator can transfer bins and batteries in orbit. Only
	// the licensed starport can build, upgrade or remove a colony.
	elevator := p.grid != nil && p.grid.info.Orbit == 1 && !p.crossing() && p.Action != "slip" && (c.Mode == "collect" || c.Mode == "charge") && distance(&p.ship, &p.grid.port) <= 4
	if c.Mode != "run" && c.Mode != "stop" && ((!p.Docked && !elevator) || p.sector != b.Sector) {
		p.notice("请先停靠设施所在星港")
		return
	}
	spec := codex.Outpost
	info := codex.Surfaces[planetKind(c.Value)]
	switch c.Mode {
	case "run":
		i, n := c.Item, c.Slot
		if b.Schedule.Left != 0 || i < 0 || i > 2 || n < 1 || n > b.Fuel {
			p.notice("生产线忙碌、计划无效或储能不足")
			return
		}
		profile := p.prospect(c.Value, b.Site)
		bins := b.Bins
		if i == 2 {
			for j, cost := range info.Feed {
				bins[j] -= cost * n
				if bins[j] < 0 {
					p.notice("加工需要本地行星仓库内的两种原料")
					return
				}
			}
		}
		if bins[0]+bins[1]+bins[2]+n*profile.Yield[i] > b.capacity() {
			p.notice("请先提货或扩建轨道仓库")
			return
		}
		b.Bins = bins
		b.Fuel -= n
		b.Schedule = cycle{i, profile.Yield[i], n, profile.Seconds[i], now + int64(profile.Seconds[i])}
		p.notice(fmt.Sprintf("生产线启动 · %d 个周期", n))
	case "stop":
		q := b.Schedule
		if q.Left <= 0 {
			p.notice("没有运行中的生产线")
			return
		}
		// Inputs for the current cycle have already been consumed. There is
		// no import operation while running, so reserved storage is always
		// sufficient to return unused reagents. Fuel caps include this reserve.
		idle := q.Left - 1
		b.Fuel += idle
		if q.Program == 2 {
			for j, cost := range info.Feed {
				b.Bins[j] += cost * idle
			}
		}
		b.Schedule = cycle{}
		p.notice("已停机，未开始周期的原料和储能已退回")
	case "charge":
		n := c.Slot
		if n < 1 || n > spec.MaxFuel/spec.Charge || n > p.available(cell) || b.Fuel+n*spec.Charge+max(0, b.Schedule.Left-1) > spec.MaxFuel {
			p.notice("随舰电池不足或充能将超过上限")
			return
		}
		p.adjust(cell, -n)
		b.Fuel += n * spec.Charge
		p.notice("行星电网已充能")
	case "collect":
		total := 0
		for j, id := range info.Resource {
			amount := min(p.room(), b.Bins[j])
			if amount > 0 {
				p.adjust(id, amount)
				b.Bins[j] -= amount
				total += amount
			}
		}
		if total == 0 {
			p.notice("没有可提取的物资或随舰货舱已满")
			return
		}
		p.History.Harvested += total
		p.notice(fmt.Sprintf("从行星提取 %d 单位货物", total))
	case "expand":
		index := c.Item
		if index < 0 || index >= 3 || b.Level[index] >= 3 || b.Schedule.Left != 0 {
			p.notice("请选择可升级的设施并等待生产线停机")
			return
		}
		l := b.Level[index]
		column := spec.Columns[index]
		cost, materials := l*column.Price, l*column.Amount
		if p.Credits < cost || p.available(column.Parts) < materials {
			p.notice("扩建设施需要足够资金与随舰物资")
			return
		}
		p.Credits -= cost
		p.adjust(column.Parts, -materials)
		b.Level[index]++
		p.write(now, "扩建 · "+column.Name, -cost)
		p.notice(column.Name + " 扩建完成")
	case "dismantle":
		if b.occupied() != 0 || b.Schedule.Left != 0 {
			p.notice("请先停机并清空行星仓库")
			return
		}
		p.Outposts = slices.DeleteFunc(p.Outposts, func(v installation) bool { return v.Sector == c.Value })
		p.write(now, "撤销行星设施", 0)
		p.notice("设施已拆除，许可已收回")
		return
	default:
		return
	}
	p.amend(b)
}
