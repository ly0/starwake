package sim

import (
	"fmt"
	"slices"
)

const (
	wornPartStart     = 8341
	restoredPartStart = 8360
	jigStart          = 8379
	decoderStrip      = 8385
	scrapCutLimit     = 10000
)

type workshopBill struct {
	Formula int       `json:"formula,omitempty"`
	Service string    `json:"service,omitempty"`
	Inputs  stockpile `json:"inputs"`
	Skills  preflight `json:"skills"`
}

func checkWorkshopBills() {
	// An engineering modification may consume a lower grade assembly.
	// Walk through them at load time to rule out rework cycles.
	ready := map[int]bool{}
	active := map[int]bool{}
	var visit func(*article)
	visit = func(v *article) {
		if active[v.ID] {
			panic("cyclic workshop recipe")
		}
		b := v.Fabrication
		if ready[v.ID] || b == nil {
			return
		}
		active[v.ID] = true
		if v.Batch[0] <= 0 || v.Batch[1] < 1 || v.Batch[2] != len(b.Inputs) || len(b.Inputs) == 0 ||
			v.Batch[3] < 1 || v.Batch[3] > batchLimit(v) || v.Batch[1] > maxDeposit/v.Batch[3] ||
			!b.Inputs.validLines(v.Batch[3]) || !checkSubjects(b.Skills) {
			panic(fmt.Sprintf("invalid workshop recipe %d", v.ID))
		}
		for k := range b.Inputs {
			visit(product(k))
		}
		delete(active, v.ID)
		ready[v.ID] = true
	}
	for i := range harbors.Articles {
		v := &harbors.Articles[i]
		visit(v)
		if v.Role == "tower" && (v.n("block") < firstGrade || v.n("block") > lastGrade) {
			panic("unknown tower fuel")
		}
		if v.Group == "rig" && v.Fabrication == nil {
			panic("missing rig design")
		}
	}
	checkReactions()
	if len(ready) != 485 {
		panic("incomplete tooling inventory")
	}
	for id := wornPartStart; id <= decoderStrip; id++ {
		a := product(id)
		if a.Branch != "salvageParts" || !a.Field || a.Art != id {
			panic("invalid salvage part")
		}
		if id < restoredPartStart {
			next := product(id + 19)
			if a.n("shop") < 1 || a.n("shop") > 6 || a.Role != "worn" || next.Role != "restored" || next.Fabrication.Inputs[id] < 1 {
				panic("missing reclaimed mate")
			}
		}
	}
}

// A crate is a standard inventory unit used by the combat and recovery
// systems. Breaking it down yields workshop stock, never a second crate.
// No dice rolls or mutable counters are involved in quoting or replaying.
type salvageCard struct {
	Port   int       `json:"port"`
	InPort int       `json:"inPort"`
	InHold int       `json:"inHold"`
	Course int       `json:"course"`
	Yields stockpile `json:"yields"`
	Fee    int       `json:"fee"`
	Limit  int       `json:"limit"`
}

type scrapCut struct {
	From   string `json:"from"`
	Before int    `json:"before"`
	After  int    `json:"after"`
}

func (t *workTx) salvageCard() *salvageCard {
	v := t.item
	if v == nil || ((v.ID < wornPartStart || v.ID >= restoredPartStart) && (v.ID < firstContact || v.ID > lastContact)) {
		return nil
	}
	level := t.p.subject(40)
	m := &salvageCard{Port: t.local, Course: level, InHold: t.p.Items[salvage], Fee: 12, Limit: scrapCutLimit}
	if t.a != nil && t.local >= 0 && t.a.Vaults[t.local] != nil {
		m.InPort = t.a.Vaults[t.local].Items[salvage]
	}
	if t.local < 0 || !t.p.Docked || t.p.Citadel != 0 || shelterAddress(t.local) {
		m.Port = -1
	}
	// Grade the contacts separately from bulk rig salvage. A single
	// dismantling consumes the entire crate and returns its three
	// compatible fractions. It cannot produce a second set of rig parts.
	if v.ID >= firstContact {
		m.Fee = 36
		m.Yields = stockpile{}
		for k := firstContact; k <= lastContact; k++ {
			if product(k).n("sort") == v.n("sort") {
				m.Yields[k] = 1 + level/3
			}
		}
		m.Yields[v.ID] = 3 + level
		return m
	}
	// The target receives 60%, the rest is distributed among compatible
	// parts of the same workshop, deterministically in stock order. One
	// skilled run yields at most 1 m³ (100 individual 10-litre components).
	var others []int
	for id := wornPartStart; id < restoredPartStart; id++ {
		if id != v.ID && product(id).n("shop") == v.n("shop") {
			others = append(others, id)
		}
	}
	total := 80 + 4*level
	main := total * 3 / 5
	m.Yields = stockpile{v.ID: main}
	for index, id := range others {
		m.Yields[id] = (total - main + len(others) - 1 - index) / len(others)
	}
	return m
}
func (t *workTx) salvageCut() string {
	r, p, q := t.req, t.p, t.q
	m := t.salvageCard()
	if m == nil || m.Port < 0 {
		return "请选择可拆检的受损件或回收材料并停靠常规空间站"
	}
	if r.Count < 1 || r.Count > m.Limit || !slices.Contains([]string{"hold", "berth"}, r.Mode) {
		return "请选择残骸零件的来源与拆检数量"
	}
	have := m.InPort
	if r.Mode == "hold" {
		have = m.InHold
	}
	if have < r.Count {
		return fmt.Sprintf("所选位置还缺 %d 份残骸零件", r.Count-have)
	}
	q.Cut = &scrapCut{From: r.Mode, Before: have, After: have - r.Count}
	q.Label = fmt.Sprintf("残骸拆检 · %s × %d 份", t.item.Name, r.Count)
	q.Warning = "拆检会消耗残骸零件，所有产物进入本站个人仓库。"
	q.Charge = m.Fee * r.Count
	for id, n := range m.Yields {
		q.Changes.add(id, n*r.Count)
	}
	t.apply = func(a *holding) {
		if r.Mode == "hold" {
			p.adjust(salvage, -r.Count)
		} else {
			a.at(m.Port).Items[salvage] -= r.Count
		}
	}
	return ""
}
