package sim

import (
	"fmt"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"
)

// Titles are cosmetic, unlocked by activity. Do not grant new players a
// combat advantage for an account age they have no way to make up.
var titles = [...]string{"见习领航员", "星砂技师", "猎潮者", "远航客", "光铸师", "守门人", "寂海引航者", "深空医师", "星河信使", "长夜护航人", "沿途点灯人", "栖灯守夜人", "听见群星的人", "逐港蜂群", "新岸拓荒者", "拾光人"}

type honors [len(titles)]int

func (p *career) progressCard() honors {
	h := p.History
	a := p.Accord.tally()
	results := honors{
		1, h.Mined, h.Defeats, h.Jumps, h.Produced, h.Battles, p.Chapter, h.Assists, h.Couriers, h.Convoys,
		a.Index, a.Index, a.Index, h.Shipments, h.Harvested, h.Salvages,
	}
	if a.Index == storyLength {
		for i := range partners {
			if a.Leader != i {
				results[partnerTitle+i] = 0
			}
		}
	}
	return results
}
func (result honors) mask() int {
	mask := 0
	for i, n := range result {
		if n >= codex.Honors[i].Goal {
			mask |= 1 << i
		}
	}
	return mask
}
func (p *career) ribbons() int { return p.progressCard().mask() }

func (p *pilot) count(event string, n int) {
	p.advanceVote(event, n)
	h := &p.History
	switch event {
	case "mine":
		h.Mined += n
	case "kill":
		h.Defeats += n
	case "dock":
		h.Sorties += n
	case "loss":
		h.Losses += n
	case "surge":
		h.Battles += n
	case "scan":
		h.Scans += n
	case "recover":
		h.Recoveries += n
	case "salvage":
		h.Salvages += n
	case "jump":
		h.Jumps += n
	case "sell":
		h.Sold += n
	case "forge":
		h.Produced += n
	case "deliver":
		h.Couriers += n
	case "convoy":
		h.Convoys += n
	case "assist":
		h.Assists += n
	}
	if p.Chapter < len(codex.Campaign) {
		a := codex.Campaign[p.Chapter]
		if a.Event == event && p.Achieved < a.Qty {
			p.Achieved = min(a.Qty, p.Achieved+n)
			if p.Achieved == a.Qty {
				p.notice("航路档案已更新 · " + a.Title + " 可结算")
			}
		}
	}
	if p.Task.Event == event && p.Task.Count < p.Task.Required {
		p.Task.Count = min(p.Task.Required, p.Task.Count+n)
		if p.Task.Count == p.Task.Required {
			p.notice("时限委托已达成，请及时领取")
		}
	}
	p.dirty()
}

func (p *pilot) chapter(i int, now int64) {
	if i != p.Chapter || p.Chapter >= len(codex.Campaign) {
		p.notice("档案章节已变更")
		return
	}
	a := codex.Campaign[p.Chapter]
	if p.Achieved < a.Qty || p.Credits > maxBalance-a.Reward {
		p.notice("未达成任务条件或账户已满")
		return
	}
	p.Credits += a.Reward
	p.Standing += a.Standing
	p.learnStanding(a.Standing)
	p.Chapter++
	p.Achieved = 0
	p.write(now, "寂海回声 · "+a.Title, a.Reward)
	p.notice(fmt.Sprintf("章节完成 · %s   +%d CR  +%d 声望", a.Title, a.Reward, a.Standing) + p.earnLoyalty(a.Agent, 120))
	if p.Chapter == codex.Accord.From {
		p.notice("来自栖灯号的通讯 · 已解锁任务中心「长夜公约」")
	}
	if p.Chapter < len(codex.Campaign) {
		if codex.Campaign[p.Chapter].Event == "commission" && (p.Owned > 1 || p.Fleet != (shipRoster{})) {
			p.count("commission", 1)
		}
	} else {
		p.Title = 6
		p.notice("寂海回声 · 终章。你已获得寂海引航者称号")
	}
}

// Every port advertises the same rotating board to all visitors for 20min.
// Ref is bound to the accepted rotation to avoid silently replacing a route.
func (z *sector) offers(now int64, subsidized bool) []assignment {
	// Isolated grids never borrow the scheduler's home port or its neighbours.
	if z.separate() || len(z.neighbors) == 0 {
		return []assignment{}
	}
	k := int((now/1200 + int64(z.info.ID)*7) % 420)
	route := z.neighbors[k%len(z.neighbors)]
	for _, n := range z.neighbors {
		if n.Security >= .5 {
			route = n
			break
		}
	}
	other := z.neighbors[(k+3)%len(z.neighbors)]
	if route.ID == other.ID {
		other = z.neighbors[(k+4)%len(z.neighbors)]
	}
	here := z.info.ID
	bonus := func(d SectorInfo) int {
		if d.Security < .5 {
			return 6200
		}
		return 0
	}
	b := []assignment{
		{Event: "deliver", Agent: 4, Origin: here, Dest: route.ID, Units: 22, Cost: 1250, Required: 1, Pay: 4800 + bonus(route), Until: now + 1200},
		{Event: "deliver", Agent: 5, Origin: here, Dest: other.ID, Units: 108, Cost: 4700, Required: 1, Pay: 9300 + bonus(other), Until: now + 900},
		{Event: "mine", Agent: 1, Origin: here, Dest: here, Required: 60 + (k%3)*20, Pay: 3400, Until: now + 600},
		{Event: "kill", Agent: 3, Origin: here, Dest: here, Required: 2 + k%3, Pay: 7200, Until: now + 900},
		{Event: "recover", Agent: 2, Origin: here, Dest: here, Required: 2, Pay: 8600, Until: now + 1000},
		{Event: "surge", Agent: 8, Origin: here, Dest: here, Required: 1, Pay: 12500, Until: now + 1200},
	}
	b = z.courierOffers(b, route, now)
	if subsidized {
		for i := range b {
			if b[i].Event == "deliver" {
				b[i].Pay = b[i].Pay * 5 / 4
			}
		}
	}
	return b
}
func (z *sector) assignment(p *pilot, c Command, now int64) {
	switch c.Op {
	case "contract":
		offers := z.offers(now, z.facilities(now)[0] != 0)
		if !p.Docked || p.Task.Event != "" || c.Item < 0 || c.Item >= len(offers) {
			p.notice("请停靠星港并先结清当前时限委托")
			return
		}
		a := offers[c.Item]
		if c.Price > 0 && c.Price > a.Pay {
			p.notice("航标接力已到期，请重新核对报酬")
			p.dirty()
			return
		}
		if c.Ref != now/1200 || c.Value != z.info.ID {
			p.notice("委托板已刷新，请重新确认")
			return
		}
		if !a.confirmed(c) {
			p.notice("请刷新委托板，核对发件站和收件站")
			p.dirty()
			return
		}
		if p.room() < a.Units || p.Credits < a.Cost {
			p.notice("缺少空余舱位或押金")
			return
		}
		if a.Ports != nil && c.Mode == "ports" {
			// Two accepted jobs may expire in the same second.
			p.Serial++
			a.Ports.Ticket = p.Serial
		}
		p.Task = a
		p.Freight += a.Units
		p.Credits -= a.Cost
		p.write(now, "受理星港委托", -a.Cost)
		p.notice("合同生效，时限内结算可领回押金")
	case "abandon":
		if p.Task.Event == "" || c.Ref != p.Task.receipt() {
			p.notice("合同已变更")
			return
		}
		p.Freight -= p.Task.Units
		p.learnStanding(-5)
		p.Task = assignment{}
		p.write(now, "解除星港委托", 0)
		p.notice("委托已放弃，押金不予返还")
	case "deliver":
		a := p.Task
		if a.Event == "" || a.Until <= now || c.Ref != a.receipt() {
			p.notice("没有匹配的有效委托")
			return
		}
		if a.Event == "deliver" {
			if !p.Docked || p.sector != a.Dest || (a.Ports != nil && p.berth() != a.Ports.To) {
				if a.Ports != nil {
					p.notice("收件站为" + stationName(a.Dest, a.Ports.To/SectorCount) + "，请在该站停靠后交付")
				} else {
					p.notice("请将快件交付至合同指定的星港")
				}
				return
			}
		} else if a.Count < a.Required {
			p.notice("未达成合同目标")
			return
		}
		if a.Pay+a.Cost > maxBalance-p.Credits {
			p.notice("资金余额已达上限")
			return
		}
		p.Credits += a.Pay + a.Cost
		p.Freight -= a.Units
		p.Standing += 12
		p.learnStanding(12)
		p.Task = assignment{}
		if a.Event == "deliver" {
			p.progress("deliver", 1)
		}
		p.write(now, "委托报酬与押金", a.Pay+a.Cost)
		p.notice(fmt.Sprintf("合同结清 · 支付 %d CR，返还 %d CR", a.Pay, a.Cost) + p.earnLoyalty(a.Agent, 160))
	}
}

func clean(s string, n int) string {
	s = strings.TrimSpace(s)
	if !utf8.ValidString(s) || utf8.RuneCountInString(s) > n || strings.IndexFunc(s, func(c rune) bool { return unicode.IsControl(c) || unicode.Is(unicode.Cf, c) }) >= 0 {
		return ""
	}
	return s
}

// Index alone is unstable after deletion. All echoes below must match
// the entry, including its sector, orbit and three exact saved coordinates.
// No client-supplied vector is ever used to place the ship. Copy on acceptance
// so a rename or a change to the logbook cannot redirect an active flight.
func (p *pilot) matchMark(c Command) *bookmark {
	if c.Value < 0 || c.Value >= len(p.Markers) {
		return nil
	}
	q := p.Markers[c.Value]
	if q.Orbit != c.Slot || q.ID+1 != c.Origin || q.Name != c.Note || q.X != c.X || q.Y != c.Y || q.Z != c.Z {
		return nil
	}
	return &q
}

func (p *pilot) bookmark(c Command) {
	switch c.Mode {
	case "add":
		name := clean(c.Note, 24)
		if len(p.Markers) >= bookmarkLimit || name == "" {
			p.notice("请输入有效航标名称，最多保存 32 个地点")
			return
		}
		p.Markers = append(p.Markers, bookmark{p.grid.info.Orbit, p.sector, name, p.ship.X, p.ship.Y, p.ship.Z})
		p.dirty()
		p.notice("已保存位置 · " + name)
	case "rename":
		q := p.matchMark(c)
		name := clean(c.Target, 24)
		if q == nil || name == "" {
			p.notice("航标已变更或新名称无效")
			return
		}
		p.Markers[c.Value].Name = name
		p.dirty()
		p.notice("已更名 · " + name)
	case "remove":
		if c.Item < 0 || c.Item >= len(p.Markers) || p.Markers[c.Item].Name != c.Note || (c.Origin != 0 && (c.Item != c.Value || p.matchMark(c) == nil)) {
			p.notice("航标已变更")
			return
		}
		removed := p.Markers[c.Item]
		p.Markers = slices.Delete(p.Markers, c.Item, c.Item+1)
		p.dirty()
		p.notice("航标已删除")
		p.relayRemoved(removed)
	}
}

func (z *sector) careerCommand(p *pilot, c Command, now int64) bool {
	switch c.Op {
	case "relaySurvey":
		z.relaySurvey(p, c, now)
	case "parallax":
		z.astrometry(p, c, now)
	case "submitChart":
		z.fileChart(p, c, now)
	case "enamel":
		p.enamel(c, now)
	case "accord":
		z.accords(p, c, now)
	case "rescue":
		z.rescueCommand(p, c, now)
	case "convoy":
		z.convoyCommand(p, c, now)
	case "outpost":
		p.outpostCommand(c, now)
	case "chapter":
		p.chapter(c.Item, now)
	case "contract", "abandon", "deliver":
		z.assignment(p, c, now)
	case "bookmark":
		p.bookmark(c)
	case "identity":
		if c.Item < 0 || c.Item >= 9 || c.Value < 0 || c.Value >= len(titles) || p.ribbons()&(1<<c.Value) == 0 {
			p.notice("档案标识尚未解锁")
			return true
		}
		p.Emblem, p.Title = c.Item, c.Value
		p.dirty()
		p.notice("个人档案已更新")
	case "design":
		p.manageDesign(c)
	case "switchgear":
		z.switchEquipment(p, c, now)
	case "outfit":
		z.refitEquipment(p, c, now)
	case "refit":
		z.applyDesign(p, c, now)
	case "purchase", "board", "install", "device", "insurance":
		premium := 1800
		if c.Op == "insurance" && z.facilities(now)[1] != 0 {
			premium /= 2
		}
		p.equip(c, now, premium)
	case "book":
		p.bookOrder(c, now)
	case "study":
		p.studyOrder(c, now)
	case "train":
		if c.Ref == 0 && c.Mode == "" {
			p.train(c.Item, now)
		} else {
			p.studyOrder(c, now)
		}
	case "untrain":
		if c.Ref > 0 && (len(p.Study) == 0 || p.Study[len(p.Study)-1].End != c.Ref) {
			p.notice("研习队列已变更，请重新确认")
		} else {
			p.untrain(now)
		}
	case "produce":
		p.makeProduct(c.Item, c.Value, now, z.facilities(now)[2] != 0, c.Slot, c.Mode == "packed")
	case "reserve":
		n := min(p.room(), p.Reserve)
		if p.Docked && n > 0 {
			p.adjust(relic, n)
			p.Reserve -= n
			p.notice("结晶已放入货舱")
		} else {
			p.notice("请停靠并确认货舱空间和可领取数量")
		}
	case "collect":
		p.collect(c.Ref, now)
	default:
		return false
	}
	return true
}
