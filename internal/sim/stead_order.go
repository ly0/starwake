package sim

import (
	"fmt"
	"math"
	"slices"
	"strings"
)

const towLimit = 1_100_000

func isBulk(v *article) bool {
	return v != nil && (v.Role == "archiveKey" || v.Group == "planet" || v.Branch == "system" || v.Group == "base" || v.Group == "module" || v.Group == "rig" || v.Branch == "stores")
}
func (c *career) validTruss() bool {
	if len(c.Truss) == 0 {
		return true
	}
	if !c.owns(5) || !c.Truss.valid(maxDeposit) || c.Truss.space() > towLimit {
		return false
	}
	for k := range c.Truss {
		if !isBulk(product(k)) {
			return false
		}
	}
	return true
}
func (t *workTx) atCitadel(x *stead) bool {
	p := t.p
	return x != nil && x.ID > 0 && p.Docked && p.Citadel == x.ID &&
		x.matchesBerth(p.sector, t.z.info.Orbit, t.now)
}

func (t *workTx) supplyStead(x *stead, k, n int) string {
	v := product(k)
	if n == 0 || v == nil {
		return "没有可交割的物资"
	}
	if x.Indoor {
		if !x.inRoom(t) {
			return "请停靠在本柜所在的空间站"
		}
		t.q.Changes.add(k, n)
		return ""
	}
	if t.local >= 0 {
		if t.p.sector != x.Realm || x.mobile() {
			return "请驾驶舰船前往该设施"
		}
		t.q.Changes.add(k, n)
		t.q.Charge += max(15, int(math.Ceil(math.Abs(float64(n))*float64(v.Volume)/4000)))
		return ""
	}
	if x.ID > 0 && !t.atCitadel(x) && !x.inRange(t.z, t.p, 5) {
		return "靠近设施至 5 km 内，或委托星系内空间站驳运"
	}
	if t.p.Active == 5 && isBulk(v) && (n > 0 || t.p.Truss[k] >= -n) {
		t.q.Bulk.add(k, n)
	} else {
		t.q.Cargo.add(k, n)
	}
	return ""
}
func (t *workTx) yardPlan() string {
	p, h, z, q, v, r, now := t.p, t.h, t.z, t.q, t.item, t.req, t.now
	if t.local < 0 && (p.receiving() || p.crossing() || p.Action == "slip" || p.Action == "spool" || p.Docked && (p.Citadel == 0 || p.Citadel != r.Ticket)) {
		return "请先结束当前航程"
	}
	switch r.Action {
	case "yardLoad", "yardLand":
		if t.local < 0 || p.Active != 5 || !isBulk(v) || r.Count <= 0 {
			return "请驾驶远岫在港内装卸建筑货架"
		}
		n := r.Count
		q.Label = "装入建筑货架"
		if r.Action == "yardLand" {
			n = -n
			q.Label = "卸下建筑物资"
		}
		q.Changes = stockpile{v.ID: -n}
		q.Bulk = stockpile{v.ID: n}
		return ""
	case "yardDeploy":
		return t.anchorPlan()
	case "yardRelease":
		return t.releaseLot()
	}
	original := h.yard(r.Ticket, now)
	if original == nil || original.expired(now) {
		return "建筑已失效"
	}
	if r.Action == "yardLink" || r.Action == "yardSample" {
		q.Scale = original.Rev
		return t.planBroadcast(original)
	}
	if r.Action == "yardLeap" {
		return t.startSling(original)
	}
	x := original.clone()
	if x.managedDen() {
		if why := x.handleDen(t); why != "" {
			return why
		}
	}
	direct := x.inRange(z, p, 5) || t.atCitadel(x)
	local := t.local >= 0 && p.sector == x.Realm && !x.mobile()
	manager := x.management(h, p.ID)
	allowed := x.allows(h, p.ID)
	if !manager && !allowed && r.Action != "yardTake" && r.Action != "yardCancel" && r.Action != "yardDeliver" {
		return "没有此设施的访问权限"
	}
	if !manager && !slices.Contains([]string{"yardTake", "yardKeep", "yardBuild", "yardDeliver", "yardList", "yardDeal", "yardCancel", "yardRefit", "yardSalt"}, r.Action) {
		return "需要所有者或军团管理权限"
	}
	q.Scale = x.Rev
	var extra func(*holding)
	switch r.Action {
	case "yardGas", "yardVent", "yardStartWell", "yardStopWell", "yardSalt", "yardSetSalt":
		if !local && !direct {
			return "请到建筑所在星系办理"
		}
		if why := t.automaticMoon(x); why != "" {
			return why
		}
	case "yardComplete", "yardGather", "yardPrioritize":
		if !direct && !local {
			return "需要在本地空间站或建筑附近办理"
		}
		if reason := t.orbitalPlan(x); reason != "" {
			return reason
		}
	case "yardList", "yardDeal", "yardCancel":
		if why := t.floorTrade(x); why != "" {
			return why
		}
		extra = t.apply
	case "yardRefit":
		if why := t.expeditionFit(x); why != "" {
			return why
		}
		extra = t.apply
	case "yardLock", "yardFree", "yardAuto":
		if why := t.lockPlan(x); why != "" {
			return why
		}
	case "yardRename":
		if x.citadelSize() == 0 {
			return "请选择可更名的城塞"
		}
		name := clean(r.Aim, 24)
		if name == "" || strings.ContainsAny(name, "\u2028\u2029") {
			return "请输入 1 至 24 个字符的单行城塞名称"
		}
		if name == x.Title {
			return "城塞名称没有变化"
		}
		// Sign the existing identity and revision as well as the proposed
		// title. The berth, flight target and leases stay keyed by ID.
		old := x.Title
		q.Label = "城塞更名 · " + name
		q.Warning = fmt.Sprintf("将「%s」更名为「%s」。停靠权限、舰船和仓库保持不变。", old, name)
		x.Title = name
		if g := h.Network.Charters[x.Corporation]; g != nil {
			extra = func(_ *holding) {
				g.note(now, x.Realm, fmt.Sprintf("%s 将城塞「%s」更名为「%s」", p.ship.Name, old, name), 0)
				z.world.bulletin(g)
			}
		}
	case "yardPermit":
		if !slices.Contains([]string{"public", "private", "corp"}, r.Mode) || r.Price > 100 || r.Slot < 0 || r.Slot > 23 {
			return "请检查访问策略、税率与防护时区"
		}
		x.Policy = r.Mode
		x.Fee = r.Price
		x.Timer = r.Slot
		x.addRecord(now, p.ID, r.Action, 0, 0, r.Mode)
		q.Label = "保存访问策略"
	case "yardGuest":
		id := r.Aim
		if h.names[id] == "" || x.management(h, id) || r.Slot < -1 || r.Slot > 1 {
			return "请选择已登记驾驶员和访问等级"
		}
		if x.Guests == nil {
			x.Guests = map[string]int{}
		}
		if r.Slot == 0 {
			delete(x.Guests, id)
		} else {
			x.Guests[id] = r.Slot
		}
		if len(x.Guests) > 64 {
			return "访问名单已满"
		}
		x.addRecord(now, p.ID, r.Action, 0, 0, []string{"拒绝 ", "移除 ", "允许 "}[r.Slot+1]+id)
		q.Label = "更新驾驶员访问权限"
	case "yardCore":
		if !x.fixed() || now < x.Finish || x.Retirement > 0 || x.Kernel != 0 || x.Reinforced > now {
			return "尚未完成锚定、强化中或已安装核心"
		}
		if v == nil || v.Role != "heart" || v.n("key") != x.coreType() {
			return "核心规格与建筑不匹配"
		}
		if why := t.supplyStead(x, v.ID, -1); why != "" {
			return why
		}
		x.Kernel = v.ID
		x.Ready = now + 900
		x.Cold = x.Ready
		q.Label = "锁入核心 · 15 分钟后启动"
		q.Warning = "核心将随建筑绑定，解锚时退回"
	case "yardFuel", "yardDrain":
		if x.well() && x.Reinforced > now {
			return "强化期间燃料舱锁闭"
		}
		if v == nil || v.Branch != "stores" || v.Role != "fuel" || r.Count < 1 || !x.fixed() && !x.starbase() && !x.regional() {
			return "请选择封装燃料块和数量"
		}
		n := r.Count
		q.Label = fmt.Sprintf("燃料舱入库 · %d 块", n)
		if r.Action == "yardDrain" {
			q.Label = "取出备用燃料"
			n = -n
		}
		if x.Fuel+n < 0 || x.Fuel+n > maxDeposit {
			return "燃料舱库存不足或超过容量"
		}
		if why := t.supplyStead(x, v.ID, -n); why != "" {
			return why
		}
		x.Fuel += n
	case "yardIgnite":
		if !x.starbase() || !x.built(now) || x.PaidTo > 0 || x.Retirement != 0 {
			return "需要已锚定且尚未供能的控制塔"
		}
		if n := x.rate(); n < 1 || x.Fuel < n {
			return "燃料不足一小时"
		} else {
			x.Fuel -= n
		}
		x.PaidTo = now + 3600
		x.Cold = 0
		x.pauseJobs(now)
		q.Label = "启动控制塔供能"
	case "yardFit", "yardRemove", "yardEnable", "yardDisable":
		if !local && !direct {
			return "请到建筑所在星系或靠近设施"
		}
		if why := t.adjustPlant(x); why != "" {
			return why
		}
	case "yardKeep", "yardTake":
		if r.Count < 1 || v == nil || !x.built(now) || !x.warm() && r.Action == "yardKeep" {
			return "仓储不可用或未指定物资"
		}
		if !x.mobile() && !local && !direct {
			return "请靠近设施或通过本地驳船交割"
		}
		n := r.Count
		q.Label = "存入设施保管仓"
		if r.Action == "yardTake" {
			n = -n
			q.Label = "从保管仓提取"
		}
		shared := x.mobile() || r.Mode == "shared"
		if shared && !manager && !x.canShare(h, p.ID) {
			return "只有管理员可以操作公共储罐"
		}
		if !shared && x.room() == 0 {
			return "本设施不提供个人仓储"
		}
		bin := x.Locker
		if !shared {
			bin = x.Vault[p.ID]
		}
		if bin[v.ID]+n < 0 || bin[v.ID]+n > maxDeposit {
			return "设施仓库库存不足或已达单项上限"
		}
		if x.kept() {
			if !x.inRoom(t) && !x.inRange(z, p, 2.5) {
				return "请在本柜所在港或接近至 2,500 m"
			}
			if n < 0 && bin[v.ID]+n < x.Seals[v.ID] {
				return "物资已锁定，请先解除锁定"
			}
		}
		bin.add(v.ID, n)
		if n > 0 && bin.space() > x.room() {
			return "储物舱容积不足"
		}
		if shared {
			x.Locker = bin
			if x.AutoLock && n > 0 {
				x.Seals.add(v.ID, n)
			}
			x.addRecord(now, p.ID, r.Action, v.ID, r.Count, "")
		} else {
			if x.Vault == nil {
				x.Vault = map[string]stockpile{}
			}
			if len(bin) == 0 {
				delete(x.Vault, p.ID)
			} else {
				x.Vault[p.ID] = bin
			}
			if !x.tenantSize(p.ID, n < 0) {
				return "包含挂牌库存后空间不足"
			}
			if len(x.Vault) > 256 {
				return "本设施已满员"
			}
		}
		if m := t.supplyStead(x, v.ID, -n); m != "" {
			return m
		}
	case "yardRemoveAll":
		if x.Pump != nil && (x.PaidTo != 0 || len(x.Pump.Bin) != 0 || x.Pump.Gas != 0 || x.Reinforced != 0) {
			return "请先停机、提取月井存货并完成检修"
		}
		if x.mobile() || now < x.Finish || x.Reinforced > now || x.Recover > now || x.Retirement > 0 {
			return "当前无法解除锚定"
		}
		if len(x.Stalls) > 0 || len(x.Jobs) > 0 || len(x.Locker) != 0 || len(x.Vault) > 0 || x.Cultivation != 0 {
			return "请先清空仓库，交付在制项目"
		}
		if len(x.Parts) > 0 {
			for _, m := range x.Parts {
				if product(m.Item).Slot != 5 {
					return "请先卸下所有可拆卸组件"
				}
			}
		}
		interval := int64(anchorWeek)
		if x.starbase() {
			interval = int64(max(1, x.model().n("unanchor")/1000))
		}
		if x.model().Branch == "orbit" && x.built(now) {
			return "运营中的海关和轨道吊港不能解锚"
		}
		if x.model().Branch == "frontier" {
			interval = 86400
		}
		x.Retirement = now + interval
		q.Label = "开始解除锚定"
		q.Wait = int(interval)
		q.Warning = "回收时所有改装件将销毁，核心和未用燃料会退回"
	case "yardAbort":
		if x.Retirement <= now {
			return "当前没有可取消的解锚流程"
		}
		x.Retirement = 0
		q.Label = "中止解锚 · 重新计时需从头开始"
	case "yardScoop":
		if x.mobile() && x.model().Placement.Spent {
			return "一次性设施不能回收"
		}
		if !x.mayRepack(now) {
			return "最近一条存证未满 21 天，无法重新包装"
		}
		if !x.mobile() && !x.received(now) || x.mobile() && !x.inRoom(t) && !x.inRange(z, p, 2.5) {
			return "需等待解锚完成，移动设施请接近至 2,500 m"
		}
		if len(x.Locker) > 0 || len(x.Jobs) > 0 || len(x.Vault) > 0 {
			return "设施仍有存货或订单"
		}
		if why := t.supplyStead(x, x.Item, 1); why != "" {
			return why
		}
		if x.Kernel != 0 {
			if why := t.supplyStead(x, x.Kernel, 1); why != "" {
				return why
			}
		}
		if x.Fuel > 0 {
			if why := t.supplyStead(x, pickArticle("stores", "fuel"), x.Fuel); why != "" {
				return why
			}
		}
		q.Label = "回收 · " + x.Title
		if x.Indoor {
			q.Label = "重新包装 · " + x.Title
		}
		t.apply = func(_ *holding) { h.dismissPost(x); z.removePost(x.ID) }
		return ""
	case "yardChair":
		if !x.inRange(z, p, 30) || !x.built(now) || !x.warm() || x.model().n("tubes") <= 0 {
			return "请驾驶舰船靠近已供能的城防设施至 30 km"
		}
		if z.operator != "" && z.operator != p.ID {
			return "已有其他驾驶员接管"
		}
		if z.operator == p.ID {
			q.Label = "交还城防控制权"
			extra = func(_ *holding) { z.operator = ""; z.commandPost = 0; z.defenseSlots = [4]int{} }
		} else {
			q.Label = "接管城防中队"
			extra = func(_ *holding) {
				z.operator = p.ID
				z.commandPost = x.ID
				z.defenseSlots = x.wingSlots()
				z.syncPost(x, now)
			}
		}
	case "yardUnpair":
		if x.Bridge == 0 {
			return "当前没有中继连接"
		}
		if dst := h.Yards[x.Bridge]; dst != nil {
			other := dst.clone()
			other.Bridge = 0
			extra = func(_ *holding) { h.publishYard(other) }
		}
		x.Bridge = 0
		q.Label = "断开中继"
	case "yardBuild", "yardDeliver", "yardCut", "yardMine", "yardAbandon", "yardRepair", "yardPair":
		if !local && !direct {
			return "请到建筑所在星系操作"
		}
		if why := t.facilityOperation(x); why != "" {
			return why
		}
		extra = t.apply
	default:
		return "未知建筑业务"
	}
	if x.mobile() && x.model().Role == "depot" {
		x.MaxAge = now + 30*86400
	}
	if x.received(now) && r.Action != "yardAbort" {
		return "建筑已经解锚，请办理回收"
	}
	t.apply = func(a *holding) {
		if extra != nil {
			extra(a)
		}
		if original.heavyGrid() && (!x.heavyGrid() || x.Retirement != 0) {
			h.stopDrydocks(x.Realm, now)
		}
		h.publishYard(x)
		z.fresh = true
	}
	return ""
}

func validPolicy(key string) bool { return key == "private" || key == "corp" || key == "public" }
func (t *workTx) anchorPlan() string {
	v, p, r, z, q, h, now := t.item, t.p, t.req, t.z, t.q, t.h, t.now
	if !v.deployable() {
		return "这是附属设备，需要装到对应的中枢、卫星基地或建筑上"
	}
	if schoolSpace(p.sector) && (v.Placement == nil || !v.Placement.Station) {
		return "归航学区不开放设施部署"
	}
	if farKind(z.info.Orbit) == abyss {
		return "深渊内无法部署固定设施"
	}
	if m := p.unmet(v.Need); m != "" {
		return m
	}
	if r.Planet < 0 || r.Planet > numWorlds(z.realm()) || r.Slot < 0 || r.Slot >= 24 || r.Price > 100 {
		return "请核对地点、管理时区和费率"
	}
	if !validPolicy(r.Mode) {
		return "请选择访问策略"
	}
	name := clean(strings.TrimSpace(r.Aim), 24)
	if name == "" {
		name = v.Name
	}
	x := &stead{Title: name, Owner: p.ID, Realm: z.realm(), Item: v.ID, Planet: r.Planet, Policy: r.Mode, Fee: r.Price, Born: now, Timer: r.Slot}
	if v.Placement != nil && v.Placement.Station {
		return t.placeCabinet(x)
	}
	delay := int64(60)
	if x.mobile() {
		if why := t.setMooring(x); why != "" {
			return why
		}
		delay = v.Placement.Wait
	} else {
		g := h.Network.member(p.ID)
		if g == nil || g.Members[p.ID] < 2 {
			return "需要军团执行官权限"
		}
		if g.Founded+anchorWeek > now {
			return fmt.Sprintf("军团成立满 7 天后方可部署，还需 %d 小时", (g.Founded+anchorWeek-now+3599)/3600)
		}
		x.Corporation = g.ID
		if shattered(z.realm()) {
			return "破碎星系不允许锚定永久设施"
		}
		if !planetOK(z.realm(), x.Planet) || climate(z.realm(), x.Planet) == 9 {
			return "请选择本星系的实际行星"
		}
		if x.fixed() {
			// This check is for new anchors. Legacy sites remain valid on load.
			if x.security() >= .5 && v.n("size") == 4 && (v.Branch == "haven" || v.Branch == "works") {
				return "高安星系不能新锚定 XL 城塞或 XL 造船坞，请选择低安或零安星系"
			}
			delay = 900 + 86400
		}
		if x.starbase() {
			delay = int64(max(5, v.n("anchor")/1000))
		}
		if v.Branch == "orbit" {
			if v.Role == "customs" {
				if z.info.Security == 0 {
					return "零安主权区使用轨道吊港"
				}
				delay = int64(max(1, v.n("anchor")/1000))
			} else {
				if z.info.Security != 0 || z.realm() >= SectorCount || h.Network.Frontier[p.sector] == nil || h.Network.Frontier[p.sector].Owner != g.ID {
					return "轨道吊港需要本军团控制的零安主权星系"
				}
				delay = 3600
			}
		}
		if x.regional() || v.Branch == "frontier" {
			delay = 3600
			if v.Role != "derrick" {
				if z.info.Security != 0 || z.realm() >= SectorCount {
					return "需要零安主权星系"
				}
				f := h.Network.Frontier[p.sector]
				if f == nil || f.Owner != g.ID {
					return "本军团尚未掌握该星系的主权"
				}
			}

			if x.well() {
				if x.security() >= .5 {
					return "自动月井只可建在低安、零安或渊海"
				}
				delay = 45 * 60
				if x.security() == 0 && x.Realm < SectorCount {
					if f := h.Network.Frontier[x.Realm]; f == nil || f.Owner != x.Corporation {
						delay *= 6
					}
				}
				x.pump()
			}
		}
		if x.model().Branch == "foundry" || x.starbase() || v.Role == "derrick" {
			if !hasSublunar(z.realm(), x.Planet) {
				return "该行星没有卫星采集锚点"
			}
		}
		// Permanent grids are placed relative to a named planet or moon.
		if x.lunarSeat() {
			if r.Moon < 0 || !h.placeMoon(x, max(1, r.Moon), now) {
				return "请选择有空位的卫星，一颗卫星限一座精炼环厂或自动月井"
			}
		} else if !h.placeStead(x, now) {
			return "此行星没有足够的锚地间隔，请更换位置"
		}
	}
	x.Finish = now + delay
	if x.starbase() || x.regional() {
		x.Cold = x.Finish
	}
	if why := h.newSiteCheck(x, now); why != "" {
		return why
	}
	if why := t.supplyStead(x, x.Item, -1); why != "" {
		return why
	}
	q.Label = "部署 · " + x.Title
	q.Wait = int(delay)
	q.Scale = x.Way
	if x.mobile() {
		q.Warning = v.Placement.Text
		if v.Placement.Spent {
			q.Warning += " 该设施为一次性，投放后不可回收。"
		}
	} else {
		q.Warning = "资产登记到军团名下，委托同星系驳运时包含运输费"
	}
	t.apply = func(_ *holding) {
		x.ID = h.next()
		if x.faction() >= 0 {
			x.Field = monitorSite{Linked: x.Finish, Last: x.Finish}
		}
		h.publishYard(x)
		if x.mobile() {
			z.syncPost(x, now)
		}
	}
	return ""
}
