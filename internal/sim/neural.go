package sim

import (
	"fmt"
	"math"
	"math/rand/v2"
	"slices"
)

// Percentages combine multiplicatively. An incomplete set still contributes.
// The set coefficients scale the secondary effects of linked components,
// never the learning attribute on the first five sockets.
type neuralEffects map[string]float64

func (b neuralEffects) mult(key string) float64 { return max(.1, 1+b[key]*.01) }
func (b neuralEffects) less(key string) float64 { return max(.1, 1-b[key]*.01) }
func (b neuralEffects) plus(key string, n float64) {
	b[key] = rounded((b.mult(key)*(1+n*.01) - 1) * 100)
}
func (a *faculty) effects() neuralEffects {
	if a == nil || a.Implants == [10]int{} && len(a.Doses) == 0 {
		return nil
	}
	result := neuralEffects{}
	factors := map[int]float64{}
	for _, id := range a.Implants {
		if x := product(id); x != nil && x.n("link") != 0 {
			n := x.n("link")
			factors[n] = max(1, factors[n]) * max(1, x.Stats["multiply"])
		}
	}
	add := func(id int) {
		if id == 0 {
			return
		}
		x := product(id)
		factor := max(1, factors[x.n("link")])
		for k, v := range x.Stats {
			switch k {
			case "link", "multiply", "charm", "logic", "recall", "sense", "resolve", "cutoff", "ms", "risk", "travels", "stable":
				continue
			}
			if k == "decode" || k == "preserve" {
				result[k] += v
				continue
			}
			result.plus(k, v*factor)
		}
	}
	for _, id := range a.Implants {
		add(id)
	}
	for _, d := range a.Doses {
		add(d.Item)
		for k, n := range d.Adverse {
			result.plus(k, -n)
		}
	}
	return result
}
func (p *pilot) syncImplants() {
	p.mind = p.Institute.effects()
	p.setStats()
	p.Hull = min(p.Hull, p.MaxHull)
	p.Shield = min(p.Shield, p.MaxShield)
}
func (p *pilot) applyNeuralStats() {
	b := p.mind
	if len(b) == 0 {
		return
	}
	p.MaxShield = adjusted(p.MaxShield, b.mult("shield"))
	p.MaxHull = adjusted(p.MaxHull, b.mult("bulk"))
	t := &p.stats
	if t.Mine > 0 {
		t.Mine = adjusted(t.Mine, b.mult("mining"))
	}
	t.Damage = adjusted(t.Damage, b.mult("hit")*b.mult("aim")*b.mult("rate"))
	t.Repair = adjusted(t.Repair, b.mult("repair")*b.mult("restore"))
	t.Link = adjusted(t.Link, b.mult("assist"))
	t.Energy = adjusted(t.Energy, b.mult("recharge")*b.mult("cell"))
	t.Receiver.Resolution = adjusted(t.Receiver.Resolution, b.mult("lock")*b.mult("sensor"))
	t.Receiver.Range = adjusted(t.Receiver.Range, b.mult("target"))
	t.Receiver.Signature = adjusted(t.Receiver.Signature, b.less("signature")*b.less("evade"))
	t.Drive.Cruise = adjusted(t.Drive.Cruise, b.mult("speed"))
	t.Drive.Peak = adjusted(t.Drive.Peak, b.mult("speed"))
	t.Drive.Inertia *= b.less("turn")
	if t.Drive.Cost != 0 {
		t.Drive.Cost = adjusted(t.Drive.Cost, b.less("efficiency"))
	}
	p.MaxSpeed = t.Drive.Cruise
	p.reachBase *= b.mult("reach") * b.mult("flight")
	p.tuneReach()
}

// Reject a destructive edit before it can leave an existing fit illegal.
// Only permanent sockets affect installation budgets.
func (p *pilot) checkBrains(a *faculty) string {
	b := a.effects()
	for _, k := range p.storedFrames() {
		if v, ok := parseEquipment(k.Fit); ok {
			if _, why := v.inspectSlots(p.Ranks, b, p, k.Instruments); why != "" {
				return whereShip(k.Port) + " 的封存舰依赖现有植入体 · " + why
			}
		}
	}
	for i, s := range p.Equipment.Ships {
		if v, ok := parseEquipment(s); ok {
			if _, why := p.inspectShip(v, b); why != "" {
				return codex.Hulls[i].Name + " 依赖现有植入体，请先调配装配 · " + why
			}
		}
	}
	return ""
}
func (t *workTx) neuralPlan(a *faculty) string {
	q, p, v, r := t.q, t.p, t.item, t.req
	private := func(id int) {
		if p.Docked {
			q.Changes = stockpile{id: -1}
		} else {
			q.Cargo = stockpile{id: -1}
		}
	}
	switch r.Action {
	case "implant", "extract":
		if v == nil || v.Branch != "implant" {
			return "请选择植入体"
		}
		slot := v.Slot - 1
		current := a.Implants[slot]
		if r.Action == "extract" {
			if current != v.ID {
				return "原有插槽已改变"
			}
			q.Label = fmt.Sprintf("移除 %d 号槽 · %s", v.Slot, v.Name)
			q.Warning = "拔除将永久销毁此植入体，无法回收"
			a.Implants[slot] = 0
		} else {
			if why := p.unmet(v.Need); why != "" {
				return why
			}
			if current == v.ID {
				return "同型号已就位"
			}
			if current > 0 {
				q.Warning = "更换会永久销毁 " + product(current).Name
			}
			private(v.ID)
			q.Label = fmt.Sprintf("植入 %d 号槽 · %s", v.Slot, v.Name)
			a.Implants[slot] = v.ID
		}
		return p.checkBrains(a)
	case "dose":
		if v == nil || v.Branch != "dose" && v.Branch != "accelerator" {
			return "请选择增效剂"
		}
		if why := p.unmet(v.Need); why != "" {
			return why
		}
		if until := v.n("cutoff"); until > 0 && int64(until) <= t.now {
			return "已过最后使用日期"
		}
		for _, d := range a.Doses {
			if product(d.Item).Slot == v.Slot {
				return fmt.Sprintf("%d 号增效槽仍有效，不能覆盖", v.Slot)
			}
		}
		private(v.ID)
		q.Wait = int(math.Round(v.Stats["ms"] * .001 * (1 + .2*float64(p.subject(5)))))
		q.Label = "使用 · " + v.Name
		chance := v.Stats["risk"] * (1 - .05*float64(p.subject(52))) * p.mind.less("recovery")
		penalty := (1 - .05*float64(p.subject(53))) * p.mind.less("tolerance")
		q.Scale = int(math.Round(chance * 10000))
		if chance > 0 {
			q.Warning = fmt.Sprintf("%d 项副作用分别判定，每项概率 %.2f%%，强度保留 %.1f%%", len(v.Risk), chance*100, penalty*100)
		}
		t.apply = func(_ *holding) {
			d := activeDose{v.ID, t.now + int64(q.Wait), nil}
			for key, n := range v.Risk {
				if rand.Float64() < chance {
					if d.Adverse == nil {
						d.Adverse = map[string]float64{}
					}
					d.Adverse[key] = n * penalty
				}
			}
			a.Doses = append(a.Doses, d)
			p.installFaculty(a)
		}
	case "clone", "swap", "retire":
		if !p.Docked || !validPort(t.local) {
			return "克隆设施仅在停靠后可用"
		}
		if r.Action == "clone" {
			if p.subject(65) == 0 {
				return "需要意识转存 I"
			}
			if len(a.Clones) >= p.subject(65)+p.subject(103) || a.Serial >= 1<<30 {
				return "已达到备用克隆上限"
			}
			a.Serial++
			a.Clones = append(a.Clones, bodyDouble{Port: t.local, ID: a.Serial})
			q.Charge = 9000
			q.Label = "在 " + whereShip(t.local) + " 建立空白克隆"
			return ""
		}
		index := slices.IndexFunc(a.Clones, func(c bodyDouble) bool { return c.ID == r.Node })
		if index < 0 {
			return "克隆档案已变动"
		}
		b := a.Clones[index]
		if r.Action == "retire" {
			q.Label = "注销备用克隆"
			q.Warning = "该克隆及所有插槽将永久销毁"
			a.Clones = slices.Delete(a.Clones, index, index+1)
			if b.Mobile != "" {
				q.Label = "注销移动克隆并释放母舰席位"
				q.Warning = "无法撤回。重新登记需要靠近母舰"
				t.apply = func(_ *holding) {
					t.retireMobile(b)
					p.installFaculty(a)
				}
			}
			return ""
		}
		if b.Mobile != "" {
			return "该躯体在移动克隆舱内，请从舰载系统的维护与克隆页接入"
		}
		if why := p.changeReason(); why != "" {
			return why
		}
		if b.Port != t.local {
			return t.remoteClone(a, index)
		}
		a.Implants, a.Clones[index].Implants = b.Implants, a.Implants
		a.Doses = slices.DeleteFunc(a.Doses, func(d activeDose) bool { return product(d.Item).n("travels") == 0 })
		q.Label = "切换本站克隆 · 不产生跨站冷却"
		q.Warning = "当前躯体的临时增效将结束，学习加速剂跟随意识。切换后交接 10 秒"
		t.apply = func(_ *holding) { p.installFaculty(a); p.beginHandover("swap") }
		return p.checkBrains(a)
	default:
		return "未识别的生体操作"
	}
	return ""
}
