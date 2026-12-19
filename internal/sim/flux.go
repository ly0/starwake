package sim

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"slices"
	"sync"
)

// Public power, workforce and reagent histograms. The solar and planetary
// populations are sampled independently of geographical addresses.
//
//go:embed flux.json
var fluxData []byte

type worldFlux struct {
	Power    int `json:"power"`
	People   int `json:"people"`
	Material int `json:"material"`
	Output   int `json:"output"`
	Interval int `json:"interval"`
	Safe     int `json:"safe"`
	Free     int `json:"free"`
}

var spectrum = sync.OnceValue(func() [9][]worldFlux {
	var hist [9][][8]int
	var expanded [9][]worldFlux
	if err := json.Unmarshal(fluxData, &hist); err != nil {
		panic(err)
	}
	for i, rows := range hist {
		for _, x := range rows {
			v := worldFlux{x[0], x[1], x[2], x[3], x[4], x[5], x[6]}
			for range x[7] {
				expanded[i] = append(expanded[i], v)
			}
		}
		if len(expanded[i]) == 0 {
			panic("empty planet class")
		}
	}
	return expanded
})

func planetFlux(id, no int) worldFlux {
	if !validSector(id) || territorySecurity(id) != 0 {
		return worldFlux{}
	}
	kind := 0
	if no != 0 {
		if !planetOK(id, no) {
			return worldFlux{}
		}
		kind = climate(id, no)
	}
	rows := spectrum()[kind]
	return rows[int(riftMix(7113+id, no))%len(rows)]
}
func officeParts() stockpile { return stockpile{7010: 8, 7011: 8, 7014: 8, 7016: 8} }
func (h *clearingHouse) loseCustoms(x *stead) {
	for id, a := range h.Markets.Investors {
		c := a.fieldAt(x.Realm, x.Planet)
		if c == nil || len(c.Office) == 0 {
			continue
		}
		next := c.copy()
		next.Office = nil
		h.Markets.account(id).putLand(c, next)
	}
}

type hubBudget struct {
	Fields   []detectorPlan `json:"fields,omitempty"`
	Power    int            `json:"power"`
	Labor    int            `json:"labor"`
	Drain    int            `json:"drain"`
	Jobs     int            `json:"jobs"`
	Excluded []int          `json:"excluded,omitempty"`
	Burn     stockpile      `json:"burn,omitempty"`
}

func (h *clearingHouse) energyAccount(x *stead, now int64) *hubBudget {
	v := &hubBudget{Power: planetFlux(x.Realm, 0).Power}
	for _, m := range h.Yards {
		if m.Realm != x.Realm || m.Corporation != x.Corporation || m.model().Role != "anchor" || !m.built(now) {
			continue
		}
		f := planetFlux(m.Realm, m.Planet)
		v.Power += f.Power
		people, _ := h.headcount(m, now)
		v.Labor += people
	}
	families := [32]bool{}
	for i, m := range x.Parts {
		if !m.On || m.Done > now {
			continue
		}
		a := product(m.Item)
		kind := a.n("exclusive")
		if kind == 0 {
			continue
		}
		if families[kind] || v.Drain+a.n("powerUse") > v.Power || v.Jobs+a.n("workerUse") > v.Labor {
			v.Excluded = append(v.Excluded, i)
			continue
		}
		families[kind] = true
		v.Drain += a.n("powerUse")
		v.Jobs += a.n("workerUse")
		v.Power += a.n("powerYield")
		v.Labor += a.n("workerYield")
		if k := a.n("reagent"); k != 0 {
			v.Burn.add(k, a.n("upkeep"))
		}
	}
	return v
}
func (h *clearingHouse) updateResources(x *stead, now int64) *stead {
	return h.settleResources(x, now, nil)
}
func (h *clearingHouse) settleResources(x *stead, now int64, outage *int64) *stead {
	if x == nil || !x.built(now) {
		return x
	}
	switch x.model().Role {
	case "proxy":
		return x.evolve(now)
	case "anchor":
		band := planetFlux(x.Realm, x.Planet)
		if band.Output == 0 {
			return x
		}
		d := max(x.Finish, x.Turn)
		period := int64(band.Interval)
		count := (now - d) / period
		if count <= 0 {
			return x
		}
		y := x.clone()
		// Allocate the odd unit on alternating cycles. Reading the ledger cannot
		// change which hold receives it, even across a restart.
		gross := int64(band.Output) * count
		fixed := (gross + ((d-x.Finish)/period*int64(band.Output))%2) / 2
		y.Secured = min(band.Safe, x.Secured+int(fixed))
		y.Surplus = min(band.Free, x.Surplus+int(gross-fixed))
		y.Turn = d + period*count
		return y
	case "hub":
		if len(x.Parts) == 0 {
			return x
		}
		u := h.energyAccount(x, now)
		if len(u.Excluded) == 0 && (len(u.Burn) == 0 || x.Turn > now) {
			return x
		}
		y := x.clone()
		for _, i := range u.Excluded {
			y.Parts[i].On = false
		}
		// Skip spans of identical full cycles. At a shortage honour priority
		// order and recalculate dependants rather than creating negative fuel.
		if y.Turn == 0 {
			y.Turn = now + 3600
		}
		for y.Turn <= now {
			u = h.energyAccount(y, now)
			for _, i := range u.Excluded {
				y.Parts[i].On = false
			}
			if len(u.Burn) == 0 {
				y.Turn = 0
				break
			}
			due := 1 + int((now-y.Turn)/3600)
			paid := due
			for k, n := range u.Burn {
				paid = min(paid, y.Locker[k]/n)
			}
			if paid > 0 {
				for k, n := range u.Burn {
					y.Locker.add(k, -paid*n)
				}
				y.Turn += int64(paid) * 3600
			}
			if paid == due {
				break
			}
			for i, m := range y.Parts {
				a := product(m.Item)
				k := a.n("reagent")
				if !m.On || k == 0 {
					continue
				}
				if y.Locker[k] < a.n("upkeep") {
					if m.Item == superYardGrid && outage != nil {
						*outage = y.Turn
					}
					y.Parts[i].On = false
					continue
				}
				y.Locker.add(k, -a.n("upkeep"))
			}
			y.Turn += 3600
		}
		for _, i := range h.energyAccount(y, now).Excluded {
			y.Parts[i].On = false
		}
		return y
	}
	return x
}
func (t *workTx) orbitalPlan(x *stead) string {
	q, r, now := t.q, t.req, t.now
	if x.Retirement > 0 || x.Reinforced > now || x.Finish > now {
		return "需先完成锚定并结束强化保护"
	}
	switch r.Action {
	case "yardComplete":
		if x.model().Role != "customs" || x.Connected {
			return "请选择未完成改造的海关桁架"
		}
		for _, k := range []int{7010, 7011, 7014, 7016} {
			if why := t.supplyStead(x, k, -8); why != "" {
				return why
			}
		}
		x.Connected = true
		x.Ready = now + 900
		x.Wounds = [3]int{}
		q.Label = "改造成轨道海关"
		q.Wait = 900
		q.Warning = "消耗四种高级行星产品各 8 件。建成后适用当前访问政策与税率。"
	case "yardGather":
		if x.model().Role != "anchor" || !x.built(now) {
			return "请先选择运行中的轨道吊港"
		}
		b := planetFlux(x.Realm, x.Planet)
		if b.Material == 0 || t.item == nil || t.item.ID != b.Material {
			return "该行星不生产这种试剂"
		}
		bin := &x.Secured
		if r.Mode == "free" {
			bin = &x.Surplus
		}
		if r.Count <= 0 || r.Count > *bin {
			return "请选择存量范围内的取货数量"
		}
		if why := t.supplyStead(x, b.Material, r.Count); why != "" {
			return why
		}
		*bin -= r.Count
		q.Label = fmt.Sprintf("提取 · %s × %d", t.item.Name, r.Count)
	case "yardPrioritize":
		if x.model().Role != "hub" || r.Node < 1 || r.Node >= len(x.Parts) {
			return "请选择要提高优先级的升级件"
		}
		a := x.Parts[r.Node]
		copy(x.Parts[1:r.Node+1], x.Parts[:r.Node])
		x.Parts[0] = a
		q.Label = "优先供能 · " + product(a.Item).Name
		t.trimBudget(x)
	}
	return ""
}
func (t *workTx) trimBudget(x *stead) {
	u := t.h.energyAccount(x, t.now)
	if len(u.Excluded) > 0 {
		for _, i := range u.Excluded {
			x.Parts[i].On = false
		}
		t.q.Warning += fmt.Sprintf(" 供给减少，%d 件低优先级升级将离线。", len(u.Excluded))
	}
}
func (t *workTx) powerUpgrade(x *stead, v *article) string {
	if x.model().Role != "hub" {
		return ""
	}
	action := t.req.Action
	if action != "yardEnable" {
		t.trimBudget(x)
		return ""
	}
	budget := t.h.energyAccount(x, t.now)
	if slices.Contains(budget.Excluded, t.req.Node) {
		return "电力、人力不足或高优先级升级已占用同一互斥组"
	}
	k, n := v.n("reagent"), v.n("firstFill")
	if k != 0 {
		if x.Locker[k] < n {
			return fmt.Sprintf("请存入公共储罐 · %s 还差 %d", product(k).Name, n-x.Locker[k])
		}
		x.Locker.add(k, -n)
		if x.Turn == 0 || x.Turn <= t.now {
			x.Turn = t.now + 3600
		}
		t.q.Warning = fmt.Sprintf("从公共储罐取用 %s × %d，之后每小时消耗 %d。", product(k).Name, n, v.n("upkeep"))
	}
	t.trimBudget(x)
	return ""
}
