package sim

import (
	"fmt"
	"slices"
)

// Skills belong to a pilot. A book belongs to a specific hangar or to
// the cargo hold until it is consumed. Existing trained levels and paid
// lessons from the original academy are never charged retroactively.
type shelf [skillCount]uint8
type skillLibrary struct {
	Plans    []studyPlan       `json:"plans,omitempty"`
	Known    int               `json:"known,omitempty"`
	Order    int64             `json:"order,omitempty"`
	Paused   int64             `json:"paused,omitempty"`
	Hold     shelf             `json:"hold,omitzero"`
	Depots   map[int]shelf     `json:"depots,omitempty"`
	Progress [skillCount]int64 `json:"progress,omitzero"`
}

func verifyBooks() {
	// Prerequisites precede the skills they unlock. Besides making the
	// catalogue auditable this bounds recursive plans even on bad input.
	for i, s := range codex.Skills {
		if s.Price <= 0 || s.Seconds <= 0 || s.TrainingFactor < 1 || s.TrainingFactor > 10 {
			panic("missing skill price or time")
		}
		for _, q := range s.Prerequisites {
			if q[0] < 0 || q[0] >= i || q[1] < 1 || q[1] > skillCap {
				panic("invalid skill prerequisite")
			}
		}
	}
}
func (s shelf) total() int {
	n := 0
	for _, x := range s {
		n += int(x)
	}
	return n
}
func (c *career) injected(i int) bool {
	if i < 0 || i >= skillCount {
		return false
	}
	if c.Ranks[i] > 0 || codex.Skills[i].Starter || c.Books.Known&(1<<i) != 0 {
		return true
	}
	for _, old := range c.Study {
		if old.Skill == i && old.Cost > 0 {
			return true
		}
	}
	return false
}
func lessonTime(i, level int) int64 { return int64(codex.Skills[i].Seconds * level * level) }
func (c *career) validLibrary() bool {
	b := &c.Books
	if !b.validPlans() || b.Known < 0 || b.Known >= 1<<skillCount || b.Order < 0 || b.Order >= 1<<52 || b.Paused < 0 || b.Paused > 0 && (len(c.Study) == 0 || b.Paused < c.Study[0].Start || b.Paused >= c.Study[0].End) || len(b.Depots) > 128 {
		return false
	}
	for port, books := range b.Depots {
		if !validPort(port) || books == (shelf{}) {
			return false
		}
	}
	for i, n := range b.Progress {
		if n < 0 || n > 0 && (c.Ranks[i] < 0 || c.Ranks[i] >= skillCap || !c.injected(i) || n >= lessonTime(i, c.Ranks[i]+1)) {
			return false
		}
	}
	return true
}
func missingSkill(i int, ranks [skillCount]int) string {
	for _, q := range codex.Skills[i].Prerequisites {
		if ranks[q[0]] < q[1] {
			return fmt.Sprintf("需要 %s %s", codex.Skills[q[0]].Name, skillRoman[q[1]])
		}
	}
	return ""
}

var skillRoman = [...]string{"0", "I", "II", "III", "IV", "V"}

func (p *pilot) bookPrice(i int, remote bool) int {
	price := codex.Skills[i].Price
	if remote {
		return (price*130 + 99) / 100
	}
	if p.Docked && p.specialty() == 6 {
		return price * 85 / 100
	}
	return price
}
func (p *pilot) bookOrder(c Command, now int64) {
	b, i := &p.Books, c.Item
	if i < 0 || i >= skillCount || c.Ref != b.Order+1 || c.Origin != p.sector+1 || c.Slot != p.grid.info.Orbit {
		p.notice("技能书或航区已变更，请重新核对")
		return
	}
	port := p.berth()
	books := b.Depots[port]
	name := codex.Skills[i].Name
	label := "技能书 · " + name
	inject, queue, price, ship := false, false, 0, 0
	switch c.Mode {
	case "buy":
		if !p.Docked || !validPort(port) || books[i] == 255 || len(b.Depots) >= 128 && books == (shelf{}) {
			p.notice("请在有储位的空间站购买技能书")
			return
		}
		price = p.bookPrice(i, false)
		books[i]++
	case "direct", "enroll":
		inject = true
		queue = c.Mode == "enroll"
		price = p.bookPrice(i, true)
		label = "购买并注入 · " + name
	case "depot", "trainDepot", "load":
		if !p.Docked || books[i] == 0 {
			p.notice("当前空间站没有该技能书")
			return
		}
		books[i]--
		if c.Mode == "load" {
			if p.room() < 1 || b.Hold[i] == 255 {
				p.notice("货舱空间不足")
				return
			}
			ship = 1
		} else {
			inject = true
			queue = c.Mode == "trainDepot"
		}
	case "hold", "trainHold", "store":
		if b.Hold[i] == 0 {
			p.notice("舰船货舱中没有该技能书")
			return
		}
		ship = -1
		if c.Mode == "store" {
			if !p.Docked || !validPort(port) || books[i] == 255 || len(b.Depots) >= 128 && books == (shelf{}) {
				p.notice("请在有储位的空间站存入")
				return
			}
			books[i]++
		} else {
			inject = true
			queue = c.Mode == "trainHold"
		}
	default:
		return
	}
	if c.Price != price || p.Credits < price {
		p.notice("请核对技能书价格和余额")
		return
	}
	if inject && p.injected(i) {
		p.notice("已经注入，技能书已保留")
		return
	}
	var plan []courseWork
	if queue {
		var why string
		plan, why = p.planLessons(i, 1, true, false, now)
		if why != "" {
			p.notice(why)
			return
		}
	}
	// All checks precede changes to inventory, queue and wallet.
	if books == (shelf{}) {
		delete(b.Depots, port)
	} else {
		if b.Depots == nil {
			b.Depots = make(map[int]shelf)
		}
		b.Depots[port] = books
	}
	b.Hold[i] = uint8(int(b.Hold[i]) + ship)
	p.Freight += ship
	if inject {
		b.Known |= 1 << i
	}
	if queue {
		p.Study = append(p.Study, plan...)
	}
	b.Order++
	if price != 0 {
		p.Credits -= price
		p.write(now, label, -price)
	} else {
		p.dirty()
	}
	switch {
	case queue:
		p.notice(name + " 已注入并加入训练队列")
	case inject:
		p.notice(name + " 已注入 · 0 级，可加入训练队列")
	case ship > 0:
		p.notice(name + " 技能书已装入货舱")
	default:
		p.notice(name + " 技能书已存入本地机库")
	}
}

func (p *pilot) planLessons(i, target int, inject, path bool, now int64) ([]courseWork, string) {
	if i < 0 || i >= skillCount || target < 0 || target > skillCap {
		return nil, "技能或目标等级无效"
	}
	if target == 0 {
		target = p.Ranks[i] + 1
		for _, job := range p.Study {
			if job.Skill == i {
				target++
			}
		}
	}
	if target > skillCap {
		return nil, "已达到或排至所选等级"
	}
	permit := 0
	if inject {
		permit = 1 << i
	}
	plan, _, why := p.computePlan([]skillGoal{{i, target}}, permit, path, now)
	return plan, why
}

// computePlan walks the prerequisite DAG against a private projection.
// No time, purchases or queue changes are committed by the planner.
func (p *pilot) computePlan(goals []skillGoal, permit int, path bool, now int64) ([]courseWork, int, string) {
	needed := 0
	ranks := p.Ranks
	stamp := now
	for _, q := range p.Study {
		ranks[q.Skill]++
		stamp = q.End
	}
	var plan []courseWork
	var include func(int, int) string
	include = func(k, to int) string {
		if ranks[k] >= to {
			return ""
		}
		skill := codex.Skills[k]
		if !p.injected(k) {
			if permit&(1<<k) == 0 {
				return "请先注入 " + skill.Name + " 技能书"
			}
			needed |= 1 << k
		}
		if path {
			for _, q := range skill.Prerequisites {
				if why := include(q[0], q[1]); why != "" {
					return why
				}
			}
		}
		if why := missingSkill(k, ranks); why != "" {
			return why
		}
		for ranks[k] < to {
			if len(p.Study)+len(plan) >= skillLimit {
				return "技能队列已满"
			}
			ranks[k]++
			duration := lessonTime(k, ranks[k])
			if ranks[k] == p.Ranks[k]+1 {
				duration -= p.Books.Progress[k]
			}
			plan = append(plan, courseWork{Skill: k, Rank: ranks[k], Start: stamp, End: stamp + duration})
			stamp += duration
		}
		return ""
	}
	if !validGoals(goals) {
		return nil, 0, "请核对技能目标"
	}
	for _, g := range goals {
		if why := include(g.Skill, g.Rank); why != "" {
			return nil, 0, why
		}
	}
	if len(plan) == 0 {
		return nil, 0, "已达到或排至所选等级"
	}
	return plan, needed, ""
}
func (p *pilot) train(i int, now int64) { p.enqueueLessons(i, 0, false, now) }
func (p *pilot) enqueueLessons(i, target int, path bool, now int64) {
	plan, why := p.planLessons(i, target, false, path, now)
	if why != "" {
		p.notice(why)
		return
	}
	p.Study = append(p.Study, plan...)
	p.Books.Order++
	p.dirty()
	p.notice(fmt.Sprintf("%s %s 已加入训练队列", codex.Skills[i].Name, skillRoman[plan[len(plan)-1].Rank]))
}
func (p *pilot) untrain(now int64) { p.editLessons(len(p.Study)-1, -1, now) }
func (p *pilot) studyOrder(c Command, now int64) {
	b := &p.Books
	if c.Ref != b.Order+1 {
		p.notice("训练队列已改变，请重新确认")
		return
	}
	switch c.Mode {
	case "applyPlan", "savePlan", "dropPlan":
		p.executePlan(c, now)
		return
	case "next", "path", "level":
		p.enqueueLessons(c.Item, c.Value, c.Mode == "path", now)
		return
	case "pause":
		if b.Paused != 0 || len(p.Study) == 0 {
			return
		}
		b.Paused = now
		p.notice("已暂停训练")
	case "resume":
		if b.Paused == 0 || now < b.Paused {
			return
		}
		for i := range p.Study {
			p.Study[i].Start += now - b.Paused
			p.Study[i].End += now - b.Paused
		}
		b.Paused = 0
		p.notice("已恢复训练")
	case "remove":
		p.editLessons(c.Slot, -1, now)
		return
	case "move":
		if c.Value >= 0 {
			p.editLessons(c.Slot, c.Value, now)
		}
		return
	default:
		return
	}
	b.Order++
	p.dirty()
}
func (p *pilot) editLessons(from, to int, now int64) {
	if from < 0 || from >= len(p.Study) || to == from || to >= len(p.Study) {
		return
	}
	b := &p.Books
	stamp := now
	if b.Paused != 0 {
		stamp = b.Paused
	}
	next := slices.Clone(p.Study)
	first, progress := next[0], b.Progress
	// Accrued time stays with the skill, even if the pilot moves another
	// job to the front or removes a partially completed level altogether.
	if stamp < first.Start || stamp >= first.End {
		return
	}
	progress[first.Skill] += stamp - first.Start
	next[0].Start = stamp
	changed := next[from]
	next = slices.Delete(next, from, from+1)
	if to >= 0 {
		next = slices.Insert(next, to, changed)
	}
	ranks := p.Ranks
	for i, q := range next {
		if q.Rank != ranks[q.Skill]+1 || q.Cost == 0 && missingSkill(q.Skill, ranks) != "" {
			p.notice("请保留前置技能和等级的先后顺序")
			return
		}
		ranks[q.Skill]++
		next[i].Start = stamp
		stamp += q.End - q.Start
		next[i].End = stamp
	}
	refund := 0
	if to < 0 && changed.Cost > 0 {
		refund = int(int64(changed.Cost) * (changed.End - changed.Start) / lessonTime(changed.Skill, changed.Rank))
		if refund < 0 || refund > maxBalance-p.Credits {
			p.notice("无法退款")
			return
		}
		b.Known |= 1 << changed.Skill
	}
	p.Study = next
	if len(next) == 0 {
		b.Paused = 0
	}
	b.Order++
	b.Progress = progress
	if refund != 0 {
		p.Credits += refund
		p.write(now, "退回旧版学费 · "+codex.Skills[changed.Skill].Name, refund)
	} else {
		p.dirty()
	}
	if to < 0 {
		p.notice("已移出训练队列 · 进度保留")
	} else {
		p.notice("训练顺序已更新")
	}
}
