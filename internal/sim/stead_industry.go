package sim

import (
	"fmt"
	"math"
	"slices"
)

// Manufacturing lots match batch profiles from the engineering registry.
// Starwake's materials, industrial specializations and prices are independent.
type assemblyPlan struct {
	Dossier     *doseSelection    `json:"dossier,omitempty"`
	Reactor     *reactorPlan      `json:"reactor,omitempty"`
	Desk        *materialDesk     `json:"desk,omitempty"`
	Unadjusted  stockpile         `json:"unadjusted,omitempty"`
	Performance *productionRecord `json:"performance,omitempty"`
	Hull        int               `json:"hull,omitempty"`
	Parent      int               `json:"parent,omitempty"`
	LaunchOnly  bool              `json:"launchOnly,omitempty"`
	BaseSeconds int               `json:"baseSeconds,omitempty"`
	Service     string            `json:"service"`
	Inputs      stockpile         `json:"inputs"`
	Seconds     int               `json:"seconds"`
	Fee         int               `json:"fee"`
	Units       int               `json:"units"`
	Batches     int               `json:"batches"`
	Ceiling     int               `json:"ceiling"`
	Domain      int               `json:"domain"`
	Area        string            `json:"area"`
	Why         string            `json:"why,omitempty"`
	Measured    bool              `json:"measured"`
}

func factoryDomain(v *article) (string, int) {
	if fixedRelay(v.ID) {
		return "", 0
	}
	if v.isReaction() {
		return v.Fabrication.Service, reactorDomain(v.Fabrication.Service)
	}
	if v.Fabrication != nil {
		if v.Group == "module" {
			return "forge", 15
		}
		if v.Fabrication.Service != "" {
			if v.Fabrication.Service == "drydock" {
				return "drydock", 18
			}
			if v.Branch == "relay" {
				return "forge", 16
			}
			if v.Group == "base" {
				return "forge", 12
			}
		}
		if v.Group == "rig" {
			return "forge", 6
		}
		return "forge", 5
	}
	if legacyCitadel(v.ID) {
		return "", 0
	}
	switch v.Group {
	case "planet":
		return "forge", 11
	case "drone":
		return "forge", 4
	case "rig":
		return "forge", 6
	case "module":
		if v.Role == "heart" {
			return "", 0
		}
		return "forge", 15
	case "base":
		switch v.Branch {
		case "mobile":
			return "forge", 7
		case "frontier", "moon":
			return "forge", 11
		case "haven", "works", "foundry":
			if v.n("size") == 4 {
				return "drydock", 18
			}
			return "forge", 12
		case "relay":
			return "forge", 16
		}
	case "neural":
		if v.Branch == "dose" {
			return "serum", 20
		}
		if v.Branch == "implant" {
			return "invent", 17
		}
	case "capital", "electronic":
		// Installed systems and their consumables. Sealed, recovered
		// and otherwise field-only objects remain outside the factory.
		if v.Field {
			return "", 0
		}
		if productProcess(v, "forge") == "ammo" {
			return "forge", 8
		}
		return "forge", 9
	case "rift":
		if v.Branch == "kit" {
			return "forge", 9
		}
		if v.Branch == "filament" {
			return "invent", 13
		}
	case "supply":
		if v.Branch == "siegeStock" || v.Branch == "flak" {
			return "forge", 8
		}
		if v.Branch == "stores" {
			switch v.Role {
			case "ingot", "ceramic":
				return "refine", 1
			case "gel", "foam", "stabiliser":
				return "polymer", 2
			case "wafer", "drive":
				return "alloy", 3
			case "fuel", "wire", "seed", "pin":
				return "forge", 5
			}
		}
	}
	return "", 0
}
func (t *workTx) productionSheet(x *stead, v *article, n int) *assemblyPlan {
	if v == nil || n < 1 || n > batchLimit(v) {
		return nil
	}
	if m := t.keelSheet(x, v, n); m != nil {
		return m
	}
	if v.isReaction() {
		return t.reactionSheet(x, v, n)
	}
	key, domain := factoryDomain(v)
	if key == "" {
		return nil
	}
	m := &assemblyPlan{Service: key, Domain: domain, Inputs: stockpile{}, Batches: n, Ceiling: 100, Units: n, Area: "自研生产批次"}
	varieties := 3
	if v.Batch[0] > 0 && v.Batch[1] > 0 {
		m.Seconds = v.Batch[0]
		m.Units = n * v.Batch[1]
		varieties = v.Batch[2]
		m.Ceiling = max(1, v.Batch[3])
		m.Measured = true
		m.Area = "同类蓝图批次参数"
	} else {
		m.Seconds = 25 + min(3600, v.Price/10)
	}
	m.Performance = t.productionRecord(x, v, key)
	cost, duration, material := m.Performance.Cost, m.Performance.Duration, m.Performance.Material
	if key == "refine" {
		material *= (1 - .02*float64(t.p.subject(102))) / t.p.mind.mult("refine")
	}
	if key == "forge" {
		duration *= 1 - .04*float64(t.p.subject(82))
	}
	duration *= t.p.mind.less("factory")
	m.Seconds = batchSeconds(m.Seconds, n, duration)
	m.Fee = max(1, int(math.Ceil(float64(v.Price*m.Units)*cost*float64(200+x.workBasis(t, key))/10000)))
	if recipe := v.Fabrication; recipe != nil {
		m.Area = "车间工艺单"
		for k, per := range recipe.Inputs {
			m.Unadjusted.add(k, per*n)
			m.Inputs.add(k, batchInput(per, n, material))
		}
	} else {
		m.estimateInputs(v, n, key, varieties, material)
	}
	if !x.workOffered(t, key) {
		m.Why = "该建筑未向你开放" + serviceSpec(key).Label
	} else if !x.service(key, t.now) {
		m.Why = "对应的建筑服务未上线"
	} else if n > m.Ceiling || m.Units > maxDeposit {
		m.Why = "超过单批生产上限"
	} else if v.Fabrication != nil {
		m.Why = t.p.unmet(v.Fabrication.Skills)
	}
	if v.Dossier != nil {
		m.Dossier = t.selectDossier(x, v.ID, n)
		if m.Why == "" {
			m.Why = m.Dossier.Why
		}
	}
	return m
}

func (m *assemblyPlan) estimateInputs(v *article, n int, key string, varieties int, material float64) {
	ingredients := []int{}
	stored := func(k string) int { return pickArticle("stores", k) }
	prize := func(k string) int { return pickArticle("prize", k) }
	switch key {
	case "invent":
		ingredients = append(ingredients, prize("index"), stored("wafer"), prize("plate"))
	case "serum":
		ingredients = append(ingredients, prize("dust"), prize("vapour"), stored("gel"))
	case "refine":
		ingredients = append(ingredients, stored("moon"), byBranch["raw"][v.ID%15])
	case "polymer":
		ingredients = append(ingredients, prize("vapour"), byBranch["compound"][v.ID%24])
	case "alloy":
		ingredients = append(ingredients, stored("ingot"), stored("ceramic"))
	case "yard", "drydock":
		ingredients = append(ingredients, stored("drive"), stored("ceramic"), stored("ingot"), stored("gel"))
	default:
		if v.Branch == "stores" {
			ingredients = append(ingredients, byBranch["primary"][v.ID%15], byBranch["compound"][v.ID%24])
		} else {
			ingredients = append(ingredients, stored("ingot"), stored("wire"), stored("wafer"))
		}
	}
	if v.Branch == "filament" && v.n("grade") > 1 {
		ingredients = append(ingredients, prize("glass"))
	}
	if v.Group == "base" || v.Group == "module" {
		ingredients = append(ingredients, byBranch["system"][v.ID%8])
	}
	for i := 0; len(ingredients) < min(24, varieties) && i < 45; i++ {
		goods := byBranch["compound"]
		if i%3 == 0 {
			goods = byBranch["advanced"]
		}
		id := goods[(v.ID+i)%len(goods)]
		if id != v.ID && !slices.Contains(ingredients, id) {
			ingredients = append(ingredients, id)
		}
	}
	costBasis := v.Price
	if v.ID == 5348 {
		costBasis -= product(lunarBrace).Price
		m.Unadjusted.add(lunarBrace, m.Units)
		m.Inputs.add(lunarBrace, m.Units)
	}
	for _, k := range ingredients {
		// Form the unmodified bill for one manufacturing run before
		// applying the efficiency once to the whole lot.
		base := max(1, int(math.Ceil(float64(m.Units/n*costBasis)*.58/float64(len(ingredients)*product(k).Price))))
		m.Unadjusted.add(k, base*n)
		m.Inputs.add(k, batchInput(base, n, material))
	}
	if v.n("dies") > 0 {
		sealInputs(m, v, material)
	}
}
func (t *workTx) facilityOperation(x *stead) string {
	p, h, v, q, r, now := t.p, t.h, t.item, t.q, t.req, t.now
	if !x.built(now) || x.Reinforced > now || x.Retirement != 0 {
		return "设施尚未就绪或正在强化、解锚"
	}
	if x.well() && (r.Action == "yardMine" || r.Action == "yardCut" && x.Pump != nil) {
		return "自动月井通过内置服务按小时生产"
	}
	if x.refinery() && (r.Action == "yardMine" || r.Action == "yardCut" || r.Action == "yardAbandon") {
		return x.moonJob(t)
	}
	switch r.Action {
	case "yardBuild":
		if r.Count < 1 || r.Count > batchLimit(v) {
			return fmt.Sprintf("请指定生产批次，最多 %d 批", batchLimit(v))
		}
		m := t.productionSheet(x, v, r.Count)
		if m == nil {
			return "该商品不适用于设施生产"
		}
		if m.Why != "" {
			return m.Why
		}
		if !x.permitted(h, p.ID, m.Service) {
			return "没有使用生产线的权限"
		}
		if len(x.Jobs) >= 128 {
			return "设施生产线已满"
		}
		if m.Reactor == nil {
			own := 0
			for _, j := range x.Jobs {
				if j.User == p.ID && j.escrow() == 0 {
					own++
				}
			}
			if own >= 1+p.subject(93)+p.subject(107) {
				return "个人可用生产线已满"
			}
		}
		total := 0
		for k, n := range m.Inputs {
			if n < 1 || n > rawLineCap(k) {
				return "单批原料过多，请减少生产批次"
			}
			total += n
		}
		if why := t.drawMaterials(x, m); why != "" {
			return why
		}
		q.Production = m.Performance
		q.Charge += m.Fee
		rate := x.workBasis(t, m.Service)
		pay := m.Fee/(200+rate)*rate + m.Fee%(200+rate)*rate/(200+rate)
		if m.Reactor != nil {
			pay = m.Reactor.Tariff
		}
		if why := x.checkIncome(h, pay); why != "" {
			return why
		}
		q.Label = fmt.Sprintf("下达生产任务 · %s × %d", v.Name, m.Units)
		q.Wait = m.Seconds
		q.Warning = fmt.Sprintf("消耗 %d 种合计 %d 件原料，设施离线期间暂停", len(m.Inputs), total)
		if m.Dossier != nil {
			b := m.Dossier.Ticket
			q.Debit = b
			q.Warning += fmt.Sprintf("。锁定制剂蓝图 #%d，交付扣 %d 次，余 %d 次。设施损毁时副本一并损失", b.ID, b.Spent, b.After)
		}
		if v.n("dies") > 0 {
			q.Warning = "消耗密封蓝图匣 1 件和清单原料。单批有效，交付时不退回蓝图。"
		}
		if b := m.Reactor; b != nil {
			q.Warning = fmt.Sprintf("占用配方 1 份，交付时退回。设施离线期间暂停。星系指数 %.2f%% · 工时费 %d CR · 基础费 %d CR · 设施费 %d CR。", float64(b.Index)/100, b.Industry, b.Base, b.Tariff)
			if b.Remote {
				q.Warning += fmt.Sprintf(" 远程 %d 跳，原料和产物均留在当地设施个人仓库。", b.Jumps)
			}
			if v.Branch == "partial" || len(v.Reclaim) > 0 {
				q.Warning += " 成品还需提炼。"
			}
		}
		if m.Hull != 0 {
			q.Label = "下达整舰建造 · " + codex.Hulls[m.Hull].Name
			q.Warning = m.jobWarning() + "。若船台损毁，尚未交付的整舰将随之损失"
		}
		if len(q.Changes) > 0 && t.local < 0 {
			q.Warning += fmt.Sprintf("。从本星系主站个人仓库驳运缺料，运费 %d CR 已计入", q.Charge-m.Fee)
		}
		if x.Profile != 0 && m.Reactor == nil {
			q.Warning += "。服务费率 " + formatTariff(rate) + "，另计基础费用"
		}
		t.apply = func(_ *holding) {
			if m.Reactor != nil {
				h.ReactionLog.add(x.Realm, now, m.Seconds)
			}
			p.consumeFrame(m.Parent)
			j := factoryJob{Private: r.Dispatch == "private", ID: h.next(), User: p.ID, Product: v.ID, Units: m.Units, Service: m.Service, Since: now, Until: now + int64(m.Seconds)}
			if q.Debit != nil {
				t.reserveDossier(&j, q.Debit)
			}
			x.Jobs = append(x.Jobs, j)
			t.payFacility(x, "生产服务费", pay, nil)
		}
	case "yardDeliver":
		i := slices.IndexFunc(x.Jobs, func(j factoryJob) bool { return j.User == p.ID && j.ID == int64(r.Node) })
		if i < 0 {
			return "该生产单不属于当前驾驶员或已交付"
		}
		j := x.Jobs[i]
		if j.Until > now || j.Pause != 0 {
			return "生产未完成或服务暂停"
		}
		if harbors.Keels[j.Product].Hull != 0 {
			if r.Dispatch == "private" {
				return "整舰须在船台交付"
			}
			return t.deliverKeel(x, j, i)
		}
		if why := t.collectOrder(x, j); why != "" {
			return why
		}
		if j.Blueprint != 0 {
			if why := t.releaseDossier(j); why != "" {
				return why
			}
		}
		x.Jobs = slices.Delete(x.Jobs, i, i+1)
		q.Label = fmt.Sprintf("交付 · %s × %d", product(j.Product).Name, j.Units)
	case "yardMine":
		if !x.service("drill", now) && !x.has("extract", now) && !x.has("siphon", now) {
			return "需已供能的月岩钻机、采集枢件或虹吸设施"
		}
		if x.Cultivation > 0 {
			return "已有采集作业"
		}
		days := r.Days
		if days < 6 || days > 56 {
			return "月岩牵引周期在 6 至 56 天之间"
		}
		if x.model().Role == "siphon" {
			x.Cultivation = now + 3600
		} else {
			x.Cultivation = now + int64(days)*refineryDay
		}
		x.Picked = now
		q.Wait = int(x.Cultivation - now)
		q.Label = "启动月岩牵引"
		q.Charge = 600 * days
	case "yardCut":
		if x.Cultivation == 0 || x.Cultivation > now || !x.warm() {
			return "采集周期尚未结束或设施未供能"
		}
		yield := int((x.Cultivation-x.Picked)/3600) * 60
		for _, f := range x.Parts {
			if m := product(f.Item); m.Branch == "yield" && m.Role == "lunar" {
				yield += yield * max(5, min(30, m.n("bonus"))) / 100
			}
		}
		k := pickArticle("stores", "moon")
		if why := t.supplyStead(x, k, yield); why != "" {
			return why
		}
		x.Cultivation = 0
		x.Picked = 0
		q.Label = fmt.Sprintf("收集月壤 · %d 单位", yield)
	case "yardPair":
		y := h.yard(int64(r.Node), now)
		if x.Item == relayItem || y != nil && y.Item == relayItem {
			return "独立跃桥在两端指向彼此并上线后自动连接"
		}
		if y == nil || y.ID == x.ID || y.Realm == x.Realm || x.Realm >= SectorCount || y.Realm >= SectorCount || !x.service("passage", now) || !y.service("passage", now) || !x.management(h, p.ID) || !y.management(h, p.ID) {
			return "两端需要不同星系、已上线且有管理权限的中继跃桥"
		}
		if x.Bridge != 0 || y.Bridge != 0 {
			return "请先断开原有配对"
		}
		x.Bridge = y.ID
		other := y.clone()
		other.Bridge = x.ID
		q.Label = "接通中继 · " + realmName(y.Realm)
		t.apply = func(_ *holding) { h.publishYard(other) }
	case "yardRepair":
		if x.fieldService() {
			return "请在太空中锁定建筑，用远程护盾或装甲维修设备修复"
		}
		if x.Wounds == [3]int{} || x.Recover > now || x.Reinforced > now {
			return "无可维修损伤或当前仍在强化"
		}
		q.Charge = 20 + (x.Wounds[0]+x.Wounds[1]+x.Wounds[2])/100
		x.Wounds = [3]int{}
		q.Label = "检修设施"
	default:
		return "设施不提供该项服务"
	}
	return ""
}
