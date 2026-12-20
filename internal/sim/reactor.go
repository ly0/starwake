package sim

import (
	"fmt"
	"maps"
	"math"
)

const (
	reactionSkill   = 116
	multiReaction   = 294
	extraReaction   = 295
	distantReaction = 296
	medicationSkill = 297
	reactionDays    = 28
)

// Signed work is booked once on the UTC day that the operator starts the
// batch. Completion, outages and collection do not charge the system twice.
// Only aggregate seconds leave the order ledger, never a customer's identity.
type reactionLedger map[int64]map[int]int64

func (l reactionLedger) copy() reactionLedger {
	v := maps.Clone(l)
	for d, m := range l {
		v[d] = maps.Clone(m)
	}
	return v
}
func (l reactionLedger) valid() bool {
	if len(l) > reactionDays {
		return false
	}
	for day, set := range l {
		if day < 0 || day > (1<<52)/86400 || len(set) == 0 {
			return false
		}
		for realm, n := range set {
			if !knownRealm(realm) || n < 1 || n > 1<<42 {
				return false
			}
		}
	}
	return true
}
func (l *reactionLedger) add(realm int, now int64, secs int) {
	day := now / 86400
	if *l == nil {
		*l = reactionLedger{}
	}
	for key := range *l {
		if key <= day-reactionDays || key > day {
			delete(*l, key)
		}
	}
	if (*l)[day] == nil {
		(*l)[day] = map[int]int64{}
	}
	(*l)[day][realm] += int64(secs)
}
func (l reactionLedger) rate(realm int, now int64) int {
	day := now / 86400
	var local, total int64
	for key, set := range l {
		if key <= day-reactionDays || key > day {
			continue
		}
		local += set[realm]
		for _, n := range set {
			total += n
		}
	}
	if local == 0 || total == 0 {
		return 1
	}
	return max(1, int(math.Round(10000*math.Sqrt(float64(local)/float64(total)))))
}

func (v *article) isReaction() bool {
	return v != nil && v.Fabrication != nil && v.Fabrication.Formula != 0
}

func reactorDomain(service string) int {
	switch service {
	case "alloy":
		return 3
	case "polymer":
		return 2
	case "serum":
		return 20
	}
	return 0
}
func checkReactions() {
	byService := map[string]int{}
	seen := map[int]bool{}
	recovery := 0
	for i := range harbors.Articles {
		v := &harbors.Articles[i]
		if len(v.Reclaim) > 0 {
			if !v.isReaction() || v.Role != "bloom" || !v.Reclaim.validLines(10000) {
				panic("invalid kiln yield")
			}
			for k := range v.Reclaim {
				if k == v.ID || product(k) == nil {
					panic("unknown kiln return")
				}
			}
			recovery++
		}
		if !v.isReaction() {
			continue
		}
		b := v.Fabrication
		f := product(b.Formula)
		if f == nil || f.Branch != "recipe" || f.n("reaction") != v.ID || seen[f.ID] || b.Inputs[f.ID] != 0 || len(b.Skills) != 1 || b.Skills[0][0] != reactionSkill || reactorDomain(b.Service) == 0 {
			panic(fmt.Sprintf("unpaired formula %d", v.ID))
		}
		seen[f.ID] = true
		byService[b.Service]++
	}
	if byService["alloy"] != 66 || byService["polymer"] != 9 || byService["serum"] != 44 || recovery != 17 {
		panic("incomplete refinery register")
	}
}

func (j factoryJob) escrow() int {
	v := product(j.Product)
	if v.isReaction() && j.Service == v.Fabrication.Service {
		return v.Fabrication.Formula
	}
	return 0
}

type reactionConsole struct {
	Busy     int    `json:"busy"`
	Slots    int    `json:"slots"`
	Limit    int    `json:"limit"`
	Jumps    int    `json:"jumps"`
	Remote   bool   `json:"remote"`
	Distance string `json:"distance,omitempty"`
	Index    int    `json:"index"`
}
type reactorPlan struct {
	reactionConsole
	Formula  int `json:"formula"`
	Estimate int `json:"estimate"`
	Base     int `json:"base"`
	Industry int `json:"industry"`
	Tariff   int `json:"tariff"`
	Skill    int `json:"skill"`
}

func (t *workTx) reactionConsole(x *stead) reactionConsole {
	p := t.p
	b := reactionConsole{Limit: p.subject(distantReaction) * 5, Slots: 1 + p.subject(multiReaction) + p.subject(extraReaction), Index: 1}
	if t.h != nil {
		b.Index = t.h.ReactionLog.rate(x.Realm, t.now)
		for _, y := range t.h.Yards {
			if y.expired(t.now) || len(y.Jobs) == 0 {
				continue
			}
			// The ledger lazily accounts for outages. Read the same effective
			// clock as the facility detail without mutating the other structure.
			for _, j := range y.advance(t.now).Jobs {
				if j.User == p.ID && j.escrow() != 0 && (j.Pause != 0 || j.Until > t.now) {
					b.Busy++
				}
			}
		}
	}
	if t.z == nil || x.ID <= 0 {
		return b
	}
	home := t.z.realm()
	if home == x.Realm && (t.local >= 0 || t.atCitadel(x) || x.inRange(t.z, p, 5)) {
		return b
	}
	b.Remote = true
	if home != x.Realm {
		b.Jumps = -1
		if validSector(x.Realm) && validSector(home) {
			for _, leg := range nearbyGates(home, 25) {
				if leg.Realm == x.Realm {
					b.Jumps = leg.Jumps
					break
				}
			}
		}
	}
	switch {
	case b.Jumps < 0:
		b.Distance = "厂址不在 25 跳常规星门航线内"
	case b.Jumps > b.Limit:
		b.Distance = fmt.Sprintf("厂址 %d 跳，远程反应范围 %d 跳", b.Jumps, b.Limit)
	case !t.canKeepOrder(x):
		b.Distance = "远程反应需要当地的个人仓储许可和供能"
	}
	return b
}

// A remote request may access only the caller's stock already at the
// destination. A station, a different facility and a ship are never couriers.
func (t *workTx) remoteOrder(x *stead) string {
	r := t.req
	if !x.refinery() || (r.Action != "yardBuild" && r.Action != "yardDeliver") {
		return "请到建筑所在星系操作"
	}
	if r.Action == "yardDeliver" {
		found := false
		for _, j := range x.Jobs {
			if j.User == t.p.ID && j.ID == int64(r.Node) && j.escrow() != 0 {
				found = true
				break
			}
		}
		if !found {
			return "只能远程交付本人的反应任务"
		}
	} else if !t.item.isReaction() {
		return "只能远程安装反应配方"
	}
	b := t.reactionConsole(x)
	if !b.Remote {
		return "请重新选择本地交付位置"
	}
	if b.Distance != "" {
		return b.Distance
	}
	if r.Dispatch != "private" || r.Action == "yardBuild" && r.Feed != "private" {
		return "远程反应仅限此设施的个人仓库取料和交付"
	}
	return ""
}
func (t *workTx) reactionSheet(x *stead, v *article, n int) *assemblyPlan {
	recipe := v.Fabrication
	key := recipe.Service
	perf := t.productionRecord(x, v, key)
	b := &reactorPlan{reactionConsole: t.reactionConsole(x), Formula: recipe.Formula, Skill: t.p.subject(reactionSkill)}
	title := "反应工艺 · 配方随成品返还"
	if v.Branch == "partial" {
		title = "粗矿反应 · 配方随成品返还"
	}
	m := &assemblyPlan{Performance: perf, Reactor: b, Area: title, Measured: true, Batches: n, Ceiling: v.Batch[3], Units: v.Batch[1] * n, Domain: reactorDomain(key), Service: key, Inputs: stockpile{b.Formula: 1}, Unadjusted: stockpile{b.Formula: 1}}
	for k, per := range recipe.Inputs {
		m.Inputs[k] = batchInput(per, n, perf.Material)
		m.Unadjusted[k] = per * n
		b.Estimate += product(k).Price * per * n
	}
	m.Seconds = batchSeconds(v.Batch[0], n, perf.Duration*(1-.04*float64(b.Skill)))
	b.Base = max(1, serviceLevy(b.Estimate, 200))
	b.Industry = int(math.Ceil(float64(b.Estimate) * perf.Cost * float64(b.Index) / 10000))
	b.Tariff = serviceLevy(b.Estimate, x.workBasis(t, key))
	m.Fee = b.Base + b.Industry + b.Tariff
	if n < 1 || n > m.Ceiling || m.Units > maxDeposit {
		m.Why = "超出反应批次上限"
	} else if why := t.p.unmet(recipe.Skills); why != "" {
		m.Why = why
	} else if !x.refinery() || x.security() >= .5 {
		m.Why = "需要低安、零安或渊海的精炼环厂"
	} else if !x.workOffered(t, key) {
		m.Why = "未获得" + serviceSpec(key).Label + "服务许可"
	} else if !x.service(key, t.now) {
		m.Why = "需要已上线的" + serviceSpec(key).Label + "服务"
	} else if b.Busy >= b.Slots {
		m.Why = "个人反应线已满，其他设施的在制反应也占用名额"
	} else if b.Distance != "" {
		m.Why = b.Distance
	}
	return m
}
