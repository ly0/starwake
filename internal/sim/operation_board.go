package sim

import (
	"encoding/json"
	"fmt"
)

type operationOffer struct {
	Premium int   `json:"premium,omitempty"`
	Through int64 `json:"through,omitempty"`
	operationPlan
	Opponent *enemyDoctrine `json:"opponent"`
	Contact  string         `json:"contact"`
	Office   string         `json:"office"`
	Required int            `json:"required,omitempty"`
	Ref      int64          `json:"ref,omitempty"`
	Way      int            `json:"way,omitempty"`
	Units    int            `json:"units,omitempty"`
	Stage    int            `json:"stage,omitempty"`
	Limit    int64          `json:"limit,omitempty"`
	Home     int            `json:"home,omitempty"`
	At       int            `json:"at,omitempty"`
	Need     string         `json:"need,omitempty"`
	Ally     bool           `json:"ally,omitempty"`
}
type operationCampaign struct {
	ID        int64  `json:"id,omitempty"`
	Group     string `json:"group"`
	Members   []int  `json:"members"`
	Influence int    `json:"influence"`
	Cleared   int    `json:"cleared"`
	Reserve   int    `json:"reserve"`
	Redeem    int    `json:"redeem"`
	Until     int64  `json:"until,omitempty"`
	Complete  int64  `json:"complete,omitempty"`
}
type operationBoard struct {
	Protection operationResponse             `json:"protection"`
	Phases     [driveCount]operationSpectrum `json:"phases"`
	Head       int                           `json:"head"`
	Nearby     *operationVicinity            `json:"nearby,omitempty"`
	Type       string                        `json:"type"`
	Star       int                           `json:"star"`
	Way        int                           `json:"way"`
	Hull       int                           `json:"hull"`
	Now        int64                         `json:"now"`
	Rows       []operationOffer              `json:"rows"`
	Front      operationCampaign             `json:"front"`
	Journal    operationLog                  `json:"journal"`
	Salvage    map[int64]int                 `json:"salvage,omitempty"`
	Charges    int                           `json:"charges"`
	Noise      int64                         `json:"noise"`
	Price      int                           `json:"price"`
	Local      *operationGoal                `json:"local,omitempty"`
	operationAccount
	Message string `json:"message,omitempty"`
	Done    string `json:"done,omitempty"`
}

func (h *clearingHouse) frontAt(star int, now int64) *operationFront {
	if v := h.Fronts[geo.Stars[star].Group]; v != nil && (v.active(now) || v.Complete != 0 && now < v.Complete+3600) {
		return v
	}
	return nil
}
func (p *pilot) operationRestriction(a *operationPlan, v *operationRecord, f *operationFront, noise, now int64) string {
	z := p.grid
	if z.separate() {
		return "返回普通星系后可参加"
	}
	if schoolSpace(p.sector) && a.ID != opPatrol && !a.solo() {
		return "请先离开归航学区"
	}
	if v != nil && !v.live(now) {
		return "正在撤场，稍后再试"
	}
	if a.siege() {
		if f != nil && f.Complete != 0 {
			return "母舰已撤离，星座正在休整"
		}
		wanted := opAdvance
		if f != nil {
			wanted += f.Cleared
		}
		if a.ID != wanted {
			if a.ID < wanted {
				return "防区已收复"
			}
			return "先完成" + operationPlans[wanted].Name
		}
		if v != nil && v.Star != p.sector {
			return "作战舰队在" + geo.Stars[v.Star].Name + "，请先前往"
		}
	}
	if a.solo() {
		t := p.ServiceLog.Ticket
		if t.ID != 0 {
			if t.Plan != a.ID {
				return "已有安保委托"
			}
			if t.Home != p.sector {
				return "请返回" + geo.Stars[t.Home].Name
			}
			if t.Complete != 0 {
				return "请入港交付"
			}
			if t.Failed != 0 {
				return "委托失败，请结束委托"
			}
			if v == nil || v.ID != t.ID {
				return "现场已关闭"
			}
		} else if v == nil && a.requirement() > 0 && p.ServiceLog.Trust < a.requirement() {
			return fmt.Sprintf("需要 %.2f 点守备队声望", float64(a.requirement())/100)
		}
		if a.ID == opSiegeContract && (z.info.Security >= .5 || z.info.Security <= 0) {
			return "V 级只在低安受理"
		}
	}
	if a.ID == opDuel && !duelPilot(p.Active) {
		return "限护卫舰级"
	}
	if a.coastal() && z.info.Security < .5 {
		return "请前往高安星系"
	}
	if a.ID == opStronghold && z.info.Security >= .5 {
		return "在低安或零安搜索"
	}
	if a.combatLink() && v == nil {
		if z.info.Security >= .5 {
			return "仅低安和零安允许部署"
		}
		if !beaconPilot(p.Active) {
			return "请使用无畏舰、航母、超级航母或泰坦"
		}
		if p.operationCharges(now) < 1 {
			return "个人连接次数恢复中"
		}
		if noise > now {
			return "本星系存在信号干扰"
		}
		if p.Credits < p.leaseAnalyzer() {
			return "部署预算不足"
		}
	}
	if p.inCapsule() {
		return "请先登舰"
	}
	return ""
}
func (h *clearingHouse) operationSheet(p *pilot, party []string, now int64) operationBoard {
	star, z := p.sector, p.grid
	group := geo.Stars[star].Group
	f := h.frontAt(star, now)
	q := operationBoard{Type: "operations", Star: star, Way: z.info.Orbit, Hull: p.Active, Now: now, Journal: p.ServiceLog, Charges: p.operationCharges(now), Noise: h.interference(star), Price: p.leaseAnalyzer(),
		Front: operationCampaign{Group: geo.Groups[group].Name, Members: geo.Groups[group].Members, Influence: f.influence(), Redeem: h.Awards[p.ID]}}
	if !p.inCapsule() {
		q.Protection = p.operationProtection()
	}
	q.Phases = operationEmitters
	q.Head = p.head()
	if f != nil {
		q.Front.ID = f.ID
		q.Front.Cleared = f.Cleared
		q.Front.Reserve = f.Escrow[p.ID]
		q.Front.Until = f.Until
		q.Front.Complete = f.Complete
	}
	if b := z.battle; b != nil {
		q.Local = b.goal(p, now)
		q.operationAccount = b.account(z, p)
	}
	// Publish only the pilot's own saved sites. Results can occur twice
	// for the same ID, once in the field and again at agent hand-in.
	for _, r := range p.ServiceLog.History {
		if r.ID == 0 {
			continue
		}
		way := operationWay(r.Star, r.Plan, r.ID)
		for _, m := range p.Markers {
			if m.ID == r.Star && m.Orbit == way {
				if q.Salvage == nil {
					q.Salvage = make(map[int64]int)
				}
				q.Salvage[r.ID] = way
				break
			}
		}
	}
	// Do not allocate sites when someone merely opens or refreshes the board.
	for i := 1; i < len(operationPlans); i++ {
		a := &operationPlans[i]
		v := h.operationAt(p, a, party, now)
		x := operationOffer{operationPlan: *a, Contact: codex.Agents[a.Agent].Name, Office: codex.Agents[a.Agent].Network, Required: a.requirement(), At: star}
		if v != nil {
			x.Ref, x.Way, x.Stage, x.Limit, x.Units, x.At = v.ID, v.way(), v.Wave, v.Limit, len(v.Forces), v.Star
			x.Ally = a.solo() && v.Originator != p.ID
		}
		x.Opponent = a.doctrine(x.At)
		x.Premium = a.premium(star, now, v)
		if x.Premium > 0 && v == nil {
			x.Through = (now/3600 + 1) * 3600
		}
		x.Need = p.operationRestriction(a, v, f, q.Noise, now)
		q.Rows = append(q.Rows, x)
	}
	return q
}
func (h *clearingHouse) newBattle(p *pilot, a *operationPlan, now int64) *operationRecord {
	if h.Battles == nil {
		h.Battles = make(map[areaID]*operationRecord)
	}
	// Recycle only expired records. Never let a long-lived beacon, a stale
	// UI command or a wrapped way token overwrite an occupied grid.
	h.indexOperations()
	if now >= h.opPrune {
		for k, b := range h.Battles {
			if b.canReopen(now) {
				h.delOperation(k)
			}
		}
		h.opPrune = now + 30
	}
	// Sites may turn over between sweeps. Remove only an expired predecessor.
	if key, ok := h.opSlots[a.place(p.sector, p.ID)]; ok {
		if old := h.Battles[key]; old != nil && old.canReopen(now) {
			h.delOperation(key)
		}
	}
	v := &operationRecord{Star: p.sector, Plan: a.ID, Born: now, Originator: p.ID, Limit: now + 900}
	if a.solo() {
		v.Limit = now + 86400
	}
	for range len(h.Battles) + 1 {
		v.ID = h.next()
		if h.Battles[v.key()] == nil {
			return v
		}
	}
	return nil
}
func (h *clearingHouse) commission(p *pilot, v *operationRecord, now int64) {
	a := v.plan()
	if a.siege() {
		group := geo.Stars[v.Star].Group
		f := h.frontAt(v.Star, now)
		if f == nil {
			if h.Fronts == nil {
				h.Fronts = map[int]*operationFront{}
			}
			f = &operationFront{ID: h.next(), Began: now, Until: now + 86400}
			h.Fronts[group] = f
		}
		v.Front = f.ID
		v.Limit = min(v.Limit, f.Until)
	}
	if a.combatLink() {
		price := p.leaseAnalyzer()
		if price == 0 {
			space := p.holdSpace(p.Load)
			p.Load = p.Load.copy()
			p.Load.add(5000, -1)
			p.Freight += p.holdSpace(p.Load) - space
			p.notice("已部署货舱内的一座白沙远场分析台")
		} else {
			p.Credits -= price
		}
		p.write(now, "极光信标 · 部署", -price)
	}
	h.indexOperations()
	h.Battles[v.key()] = v
	h.opSlots[v.place()] = v.key()
	h.addArea(v.key(), v.Star)
}
func (h *clearingHouse) updateTicket(p *pilot, now int64) {
	t := &p.ServiceLog.Ticket
	if t.ID == 0 {
		return
	}
	if now >= t.Due {
		if t.Failed > 0 {
			*t = operationTicket{}
			p.dirty()
			return
		}
		p.ServiceLog.Trust = moveAffinity(p.ServiceLog.Trust, -100)
		p.ServiceLog.Lost = min(maxBalance, p.ServiceLog.Lost+1)
		p.ServiceLog.remember(operationResult{ID: t.ID, Plan: t.Plan, Star: t.Home, When: now, Status: "交付逾期"})
		*t = operationTicket{}
		p.dirty()
		return
	}
	if t.Complete > 0 || t.Failed > 0 {
		return
	}
	v := h.Battles[reachKey(t.Home, operationWay(t.Home, t.Plan, t.ID))]
	if v == nil || v.ID != t.ID || v.Originator != p.ID || !v.live(now) {
		p.failTicket(now, "行动已过期")
	}
}
func (h *clearingHouse) agentOrder(p *pilot, c Command, now int64) string {
	t := &p.ServiceLog.Ticket
	if t.ID < 1 || c.Ref != t.ID || c.Value != t.Plan {
		return "委托记录已更新"
	}
	a := planFor(t.Plan)
	if c.Mode == "cancel" {
		if t.Complete != 0 {
			return "委托已完成，请返港交付"
		}
		if c.Price != 1 {
			return "请先确认结束委托"
		}
		key := reachKey(t.Home, operationWay(t.Home, t.Plan, t.ID))
		if v := h.Battles[key]; v != nil && v.ID == t.ID && v.Originator == p.ID {
			h.delOperation(key)
		}
		if t.Failed == 0 {
			p.ServiceLog.Trust = moveAffinity(p.ServiceLog.Trust, -100)
			p.ServiceLog.Lost = min(maxBalance, p.ServiceLog.Lost+1)
		}
		p.ServiceLog.remember(operationResult{ID: t.ID, Plan: t.Plan, Star: t.Home, When: now, Status: "结束委托"})
		*t = operationTicket{}
		p.dirty()
		return ""
	}
	if t.Complete == 0 {
		return "现场目标尚未达成"
	}
	if !p.Docked || p.sector != t.Home {
		return "请先停靠受理星系内的空间站或城塞"
	}
	pay := a.Pay
	if now <= t.Bonus {
		pay += pay / 4
	}
	if p.Credits > maxBalance-pay {
		return "钱包余额接近上限"
	}
	p.ServiceLog.Trust = moveAffinity(p.ServiceLog.Trust, 550+90*a.Grade)
	p.operationPayment(now, a, t.ID, pay, a.LP, 0, "安保交付")
	*t = operationTicket{}
	return ""
}
func (h *clearingHouse) operationOrder(p *pilot, c Command, now int64) string {
	z := p.grid
	if c.Origin != p.sector+1 || c.Item != z.info.Orbit || c.Slot != p.Active {
		return "位置或载具已变，请刷新行动列表"
	}
	if p.hospital != 0 || p.Shuttle.Total != 0 || p.SlingMS > 0 {
		return "转场期间不能操作"
	}
	switch c.Mode {
	case "mark":
		g := z.battle
		if g == nil || g.record.ID != c.Ref || g.record.Finish == 0 || now >= g.record.Finish+60 || p.Docked || p.crossing() || p.Action == "slip" || p.Action == "spool" {
			return "战场已变更，请在现场保存航标"
		}
		for _, m := range p.Markers {
			if m.ID == p.sector && m.Orbit == z.info.Orbit {
				return "该现场已有航标"
			}
		}
		if len(p.Markers) >= bookmarkLimit {
			return "快捷航标已满，请先整理航标"
		}
		p.bookmark(Command{Mode: "add", Note: "回收 · " + g.record.plan().Name})
		return ""
	case "return", "cancel":
		return h.agentOrder(p, c, now)
	case "cash":
		n := h.Awards[p.ID]
		if n <= 0 || c.Ref != int64(n) {
			return "可领取忠诚点已变化"
		}
		if p.Equipment.Loyalty[0] > maxLoyalty-n {
			return "领航局忠诚点已达上限"
		}
		delete(h.Awards, p.ID)
		p.notice("入侵战役结算" + p.earnLoyalty(0, n))
		p.write(now, fmt.Sprintf("入侵胜利 · %d LP", n), 0)
		return ""
	}
	if p.inCapsule() {
		return "太空舱无法参加作战"
	}
	if c.Mode != "accept" && c.Mode != "launch" && c.Mode != "deploy" {
		return z.operationAction(h, p, c, now)
	}
	a := planFor(c.Value)
	if a == nil {
		return "未知行动"
	}
	v := h.operationAt(p, a, c.Party, now)
	if v == nil && c.Ref != 0 || v != nil && c.Ref != v.ID {
		return "现场已更新，请重新确认"
	}
	f := h.frontAt(p.sector, now)
	if why := p.operationRestriction(a, v, f, h.interference(p.sector), now); why != "" {
		return why
	}
	if c.Mode == "accept" {
		if !p.Docked || !a.solo() || p.ServiceLog.Ticket.ID != 0 || v != nil {
			return "请在港内选择一份新的安保委托"
		}
		v = h.newBattle(p, a, now)
		if v == nil {
			return "当前航区繁忙"
		}
		h.commission(p, v, now)
		p.ServiceLog.Ticket = operationTicket{ID: v.ID, Plan: v.Plan, Home: v.Star, Due: v.Limit, Bonus: now + int64(a.Minutes)*90}
		p.dirty()
		p.notice("已接受" + a.Name + " · 出港后前往作战地点")
		return ""
	}
	if p.Docked || p.crossing() || p.Action == "jump" || p.Action == "slip" || p.Action == "spool" || p.masked() || p.fastening(now) {
		return "请先出港、解除隐形并结束当前航程"
	}
	if a.solo() && v == nil {
		return "请在空间站接受安保委托"
	}
	if c.RangeKM != 0 && c.RangeKM != 10 && c.RangeKM != 30 {
		return "请选择标记的落点"
	}
	if (c.Mode == "deploy") != (a.combatLink() && v == nil) || c.Mode == "deploy" && c.Price != p.leaseAnalyzer() {
		return "请重新核对部署费用"
	}
	if a.siege() && (f == nil && c.RunID != 0 || f != nil && c.RunID != f.ID) {
		return "战役状态已变化"
	}
	fresh := v == nil
	if fresh {
		v = h.newBattle(p, a, now)
	}
	if v == nil || !z.departSignal(p, v.way(), c.RangeKM) {
		return "无法前往该现场，请检查电容与跃迁状态"
	}
	if fresh {
		h.commission(p, v, now)
	} else if a.solo() && p.ID != v.Originator {
		// The server roster, plus a successful departure, admits one
		// escort assignment. A probe bookmark alone does not authorise pay.
		p.ServiceLog.Escort = v.ID
		p.dirty()
	}
	p.notice("行动航向 · " + a.Name)
	return ""
}

// Membership -> grid -> ledger. Party is injected by transport; the wire
// cannot choose another pilot, assign mission ownership or set a reward.
func (w *World) operations(id string, c Command) []byte {
	data := w.readOperations(id, c)
	if data == nil {
		return nil
	}
	// All fields have value semantics or own a fresh slice. No encoding
	// work runs under the world, sector, or accounts locks.
	if sheet, ok := data.(*operationBoard); ok && sheet.Nearby != nil {
		sheet.Nearby.sorted()
	}
	buf, err := json.Marshal(data)
	if err != nil {
		panic(fmt.Sprintf("operations: %v", err))
	}
	return buf
}
func (w *World) readOperations(id string, c Command) any {
	w.mu.RLock()
	defer w.mu.RUnlock()
	p := w.registry[id]
	if p == nil {
		return nil
	}
	z := p.grid
	z.Lock()
	defer z.Unlock()
	if p.nearFlight != nil && c.Mode != "" && c.Mode != "list" && c.Mode != "region" && c.Mode != "status" {
		p.flightHeld()
		z.fresh = true
		return nil
	}
	if c.Mode == "status" {
		g := z.battle
		if g == nil || g.record.ID != c.Ref {
			return nil
		}
		v := g.record
		return struct {
			Type    string `json:"type"`
			ID      int64  `json:"id"`
			Now     int64  `json:"now"`
			Creator bool   `json:"creator,omitempty"`
			operationAccount
		}{"operationStatus", v.ID, w.now(), p.ID == v.Originator, g.account(z, p)}
	}
	var paths []operationPath
	if c.Mode == "region" && !z.separate() {
		paths = operationPaths(p.sector, p.Active)
	}
	h := &w.hub
	h.Lock()
	defer h.Unlock()
	now := w.now()
	h.updateTicket(p, now)
	var msg string
	if c.Mode != "" && c.Mode != "list" && c.Mode != "region" {
		msg = h.operationOrder(p, c, now)
		if msg != "" {
			p.notice(msg)
		}
		p.fresh, z.fresh = true, true
	}
	out := h.operationSheet(p, c.Party, now)
	if c.Mode == "region" {
		out.Nearby = h.vicinity(p, c.Party, now, paths)
	}
	if msg != "" {
		out.Message = msg
	} else {
		out.Done = c.Mode
	}
	return &out
}
