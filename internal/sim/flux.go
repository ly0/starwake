package sim

import (
	_ "embed"
	"encoding/json"
	"fmt"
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
		clock := x.raidWindow(now)
		if clock != x.Silo {
			x = x.clone()
			x.Silo = clock
		}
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
		return h.settleHub(x, now, outage)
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
		if r.Mode != "" && r.Mode != "secured" {
			return "余量仓只能在开放期内到场接入，不能直接提取"
		}
		bin := &x.Secured
		if r.Count <= 0 || r.Count > *bin {
			return "请选择存量范围内的取货数量"
		}
		if why := t.supplyStead(x, b.Material, r.Count); why != "" {
			return why
		}
		*bin -= r.Count
		q.Label = fmt.Sprintf("提取 · %s × %d", t.item.Name, r.Count)
	case "yardPrioritize":
		return t.reorderUpgrade(x)
	}
	return ""
}
