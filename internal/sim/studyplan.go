package sim

import (
	"fmt"
	"math/bits"
	"slices"
)

// Plans describe outcomes. The server derives all intervening courses,
// prerequisites, remaining time and fees from the pilot's actual state.
const personalPlans = 10

type skillGoal struct {
	Skill int `json:"skill"`
	Rank  int `json:"rank"`
}

type studyPlan struct {
	ID    int64       `json:"id"`
	Name  string      `json:"name"`
	Goals []skillGoal `json:"goals"`
}

// Each set bit authorizes one book from exactly that source. A change in
// source, even at the same price, requires a new confirmation.
type trainingBid struct {
	Goals  []skillGoal `json:"goals"`
	Depot  int         `json:"depot,omitempty"`
	Hold   int         `json:"hold,omitempty"`
	Remote int         `json:"remote,omitempty"`
}

func validGoals(goals []skillGoal) bool {
	if len(goals) < 1 || len(goals) > skillCount {
		return false
	}
	seen := 0
	for _, g := range goals {
		if g.Skill < 0 || g.Skill >= skillCount || g.Rank < 1 || g.Rank > skillCap || seen&(1<<g.Skill) != 0 {
			return false
		}
		seen |= 1 << g.Skill
	}
	return true
}

func (b *skillLibrary) validPlans() bool {
	if len(b.Plans) > personalPlans {
		return false
	}
	var last int64
	for i, v := range b.Plans {
		if v.ID <= last || v.ID > b.Order || v.Name == "" || v.Name != clean(v.Name, 20) || !validGoals(v.Goals) {
			return false
		}
		for _, q := range b.Plans[:i] {
			if q.Name == v.Name || slices.Equal(q.Goals, v.Goals) {
				return false
			}
		}
		last = v.ID
	}
	return true
}

func (p *pilot) executePlan(c Command, now int64) {
	b := &p.Books
	if c.Op != "study" || c.Ref != b.Order+1 || c.Ref >= 1<<52 {
		return
	}
	if c.Mode == "dropPlan" {
		for j, stored := range b.Plans {
			if stored.ID != int64(c.Item) || stored.Name != c.Note {
				continue
			}
			b.Plans = slices.Delete(b.Plans, j, j+1)
			b.Order++
			p.dirty()
			p.notice("已删除计划，已有训练保持不变")
			return
		}
		p.notice("技能计划已变更")
		return
	}
	bid := c.Training
	if bid == nil || !validGoals(bid.Goals) {
		p.notice("请核对技能目标")
		return
	}
	switch c.Mode {
	case "savePlan":
		name := clean(c.Note, 20)
		if name == "" {
			p.notice("请填写计划名称")
			return
		}
		if len(b.Plans) >= personalPlans {
			p.notice("个人计划已满，可先删除旧计划")
			return
		}
		for _, stored := range b.Plans {
			if slices.Equal(stored.Goals, bid.Goals) {
				p.notice("相同目标已保存为「" + stored.Name + "」")
				return
			}
			if stored.Name == name {
				p.notice("请使用其他计划名称")
				return
			}
		}
		b.Order++
		b.Plans = append(b.Plans, studyPlan{ID: b.Order, Name: name, Goals: slices.Clone(bid.Goals)})
		p.dirty()
		p.notice("已保存技能计划「" + name + "」")
		return
	case "applyPlan":
	default:
		return
	}
	if c.Origin != p.sector+1 || c.Slot != p.grid.info.Orbit {
		p.notice("所在航区已改变，请重新核对")
		return
	}
	depot, hold, remote := bid.Depot, bid.Hold, bid.Remote
	sources := depot | hold | remote
	if sources < 0 || sources >= 1<<skillCount || depot&hold != 0 || (depot|hold)&remote != 0 || depot != 0 && !p.Docked {
		p.notice("请核对技能书来源")
		return
	}
	plan, needed, why := p.computePlan(bid.Goals, sources, true, now)
	if why != "" {
		p.notice(why)
		return
	}
	if needed != sources || len(plan) != c.Value {
		p.notice("训练清单已变更，请重新核对")
		return
	}
	port := p.berth()
	local, cargo := b.Depots[port], b.Hold
	cost := 0
	for i := 0; i < skillCount; i++ {
		key := 1 << i
		switch {
		case depot&key != 0:
			if local[i] == 0 {
				p.notice("当地机库中缺少 " + codex.Skills[i].Name + " 技能书")
				return
			}
			local[i]--
		case hold&key != 0:
			if cargo[i] == 0 {
				p.notice("货舱中缺少 " + codex.Skills[i].Name + " 技能书")
				return
			}
			cargo[i]--
		case remote&key != 0:
			cost += p.bookPrice(i, true)
		}
	}
	if cost != c.Price || p.Credits < cost {
		p.notice("请核对技能书价格和余额")
		return
	}
	// Both shelves are arrays copied by value. A failed order has no side
	// effects, even if some requested books were available at this station.
	if depot != 0 {
		if local == (shelf{}) {
			delete(b.Depots, port)
		} else {
			b.Depots[port] = local
		}
	}
	b.Hold = cargo
	p.Freight -= bits.OnesCount(uint(hold))
	b.Known |= needed
	p.Study = append(p.Study, plan...)
	b.Order++
	if cost > 0 {
		p.Credits -= cost
		p.write(now, fmt.Sprintf("计划购书 · 远程注入 %d 本", bits.OnesCount(uint(remote))), -cost)
	} else {
		p.dirty()
	}
	p.notice(fmt.Sprintf("已注入 %d 本技能书，追加 %d 项训练", bits.OnesCount(uint(needed)), len(plan)))
}
