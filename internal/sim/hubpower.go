package sim

import (
	"fmt"
	"slices"
	"strings"
)

// Power is local. An installed module can be cold, suspended by external
// supply loss, or working. The reason survives a save independently of On.
// Historical duplicate modules remain on their old owners' racks, but only
// one per family can draw resources. New conflicting installations fail.
func (q hardpoint) suspended() bool {
	switch q.Cut {
	case "power", "people", "family":
		return true
	}
	return false
}
func (q hardpoint) enabled() bool { return q.On || q.suspended() }
func (q hardpoint) validSupply(x *stead) bool {
	if q.Cut == "" {
		return !q.Arrears
	}
	if q.On || x.model().Role != "hub" || q.Arrears && (!q.suspended() || product(q.Item).n("reagent") == 0) {
		return false
	}
	return q.suspended() || q.Cut == "dry" || q.Cut == "priority"
}
func (x *stead) upgradeConflict(v *article) string {
	if x.model().Role != "hub" {
		return ""
	}
	family := v.n("exclusive")
	for _, m := range x.Parts {
		other := product(m.Item)
		if m.Item == v.ID || family != 0 && other.n("exclusive") == family {
			return "已安装同系列升级 · " + other.Name + "。离线仍占用系列，替换前须自毁原件"
		}
	}
	return ""
}

type hubBudget struct {
	Incoming  int            `json:"incoming"`
	Outgoing  int            `json:"outgoing"`
	Fields    []detectorPlan `json:"fields,omitempty"`
	Power     int            `json:"power"`
	Labor     int            `json:"labor"`
	Drain     int            `json:"drain"`
	Jobs      int            `json:"jobs"`
	Excluded  []int          `json:"excluded,omitempty"`
	Burn      stockpile      `json:"burn,omitempty"`
	Solar     int            `json:"solar"`
	Planetary int            `json:"planetary"`
	Local     int            `json:"local"`
	Potential int            `json:"potential"`
	Installed int            `json:"installed"`
	Lost      int            `json:"lost"`
	Active    int            `json:"active"`
	Idle      int            `json:"idle"`
	Next      int64          `json:"next,omitempty"`
	// The dispatch result is applied only to a private working copy. Debt for
	// the current period is charged once on restoration, never as a startup.
	reason    map[int]string
	invoice   stockpile
	paidCycle bool
	changed   bool
	metered   bool
}

func (u *hubBudget) boundary(now, at int64) {
	if at > now && (u.Next == 0 || at < u.Next) {
		u.Next = at
	}
}
func (h *clearingHouse) localSources(x *stead, now int64) *hubBudget {
	v := &hubBudget{Solar: planetFlux(x.Realm, 0).Power}
	v.Potential = v.Solar
	for i := 1; i <= numWorlds(x.Realm); i++ {
		v.Potential += planetFlux(x.Realm, i).Power
	}
	for _, m := range h.Yards {
		// A commissioned orbital feeds its own star. The owner controls
		// customs and reagent collection, not the local utility connection.
		if m.Realm != x.Realm || m.model().Role != "anchor" {
			continue
		}
		for _, at := range []int64{m.Finish, m.Ready, m.Retirement, m.MaxAge} {
			v.boundary(now, at)
		}
		if !m.built(now) {
			continue
		}
		f := planetFlux(m.Realm, m.Planet)
		v.Planetary += f.Power
		if f.People == 0 {
			continue
		}
		people, _ := h.headcount(m, now)
		v.Local += people
		v.Lost += f.People - people
		for _, d := range h.Yards {
			if d.Den.Host != m.ID || !d.managedDen() || d.Den.Detached {
				continue
			}
			v.boundary(now, d.Finish)
			if !d.built(now) {
				continue
			}
			s := d.Den
			s.progress(now)
			for _, level := range []int{40, 70, 100} {
				if s.Disorder < level {
					v.boundary(now, s.Tick+int64(level-s.Disorder-1)*growthPeriod)
					break
				}
			}
		}
	}
	v.Power = v.Solar + v.Planetary
	v.Labor = v.Local
	return v
}

func (h *clearingHouse) energyAccount(x *stead, now int64) *hubBudget {
	return h.planPower(x, now, false)
}
func (h *clearingHouse) planPower(x *stead, now int64, bill bool) *hubBudget {
	v := h.networkSources(x, now)
	v.paidCycle = bill
	families := [32]bool{}
	for i, m := range x.Parts {
		it := product(m.Item)
		kind := it.n("exclusive")
		watts, hands := it.n("powerUse"), it.n("workerUse")
		v.Installed += watts
		if !m.enabled() {
			continue
		}
		if m.Done > now {
			v.boundary(now, m.Done)
			continue
		}
		k, n := it.n("reagent"), it.n("upkeep")
		due := k != 0 && (bill || m.Arrears)
		why := ""
		switch {
		case kind != 0 && families[kind]:
			why = "family"
		case v.Drain+watts > v.Power:
			why = "power"
		case v.Jobs+hands > v.Labor:
			why = "people"
		case due && x.Locker[k]-v.invoice[k] < n:
			why = "dry"
		}
		if why != "dry" && k != 0 {
			v.metered = true
		}
		if why != "" {
			if v.reason == nil {
				v.reason = map[int]string{}
			}
			v.reason[i] = why
			v.Excluded = append(v.Excluded, i)
			if why != "dry" {
				v.Idle++
			}
			v.changed = v.changed || m.On || m.Cut != why || due && !m.Arrears
			continue
		}
		v.Active++
		v.changed = v.changed || !m.On
		families[kind] = true
		v.Drain += watts
		v.Jobs += hands
		v.Power += it.n("powerYield")
		v.Labor += it.n("workerYield")
		if k != 0 {
			v.Burn.add(k, n)
		}
		if due {
			v.invoice.add(k, n)
		}
	}
	return v
}

func (v *hubBudget) applyPlan(y *stead, at int64, manual bool) []string {
	var cuts []string
	for k, n := range v.invoice {
		y.Locker.add(k, -n)
	}
	for i := range y.Parts {
		q := &y.Parts[i]
		if !q.enabled() || q.Done > at {
			continue
		}
		why := v.reason[i]
		if why != "" && q.On && manual {
			cuts = append(cuts, product(q.Item).Name)
			why = "priority"
		}
		q.Cut = why
		q.On = why == ""
		q.Arrears = q.suspended() && product(q.Item).n("reagent") != 0 && (v.paidCycle || q.Arrears)
	}
	if !v.metered {
		y.Turn = 0
	} else if y.Turn == 0 {
		y.Turn = at + 3600
	}
	return cuts
}

// Before a supply source is removed or its historical disorder progression
// overwritten, charge every elapsed interval using the old topology. Settle
// the new topology at the same timestamp to suspend affected plants now.
func (h *clearingHouse) meterGrid(system int, now int64) {
	for id, x := range h.Yards {
		if x.Realm == system && x.model().Role == "hub" {
			h.yard(id, now)
			if x.workforceMode() == "export" {
				h.yard(x.Transport.Peers[0], now)
			}
		}
	}
}

func (h *clearingHouse) dispatchAt(y *stead, at int64, bill bool, outage *int64) *hubBudget {
	v := h.planPower(y, at, bill)
	heavy := y.heavyGrid()
	transport := y.logistics()
	prev := y.circuits()
	v.applyPlan(y, at, false)
	if outage != nil {
		h.dropRadios(y.Realm, at, prev&^y.circuits())
	}
	if outage != nil && transport && !y.logistics() {
		h.cutRelays(y.Realm, at)
	}
	if outage != nil && heavy && !y.heavyGrid() {
		*outage = min(*outage, at)
	}
	return v
}

// Split catch-up at actual resource transitions and tank depletion. With
// constant supply we charge an arbitrary number of whole hours in one step.
// A year in standby also skips in one step. Never deduct from a published
// stockpile, including when an access query happens to wake a dormant system.
func (h *clearingHouse) settleHub(x *stead, now int64, outage *int64) *stead {
	if len(x.Parts) == 0 {
		return x
	}
	if x.Turn == 0 || x.Turn > now {
		v := h.planPower(x, now, false)
		if !v.changed && v.metered == (x.Turn != 0) {
			return x
		}
		y := x.clone()
		v.applyPlan(y, now, false)
		return y
	}
	y := x.clone()
	// A hook can come online between two hourly invoices. Replay the
	// resource transition before issuing the next invoice, including when
	// the previous call stopped in standby just before this transition.
	var edge int64
	if slices.ContainsFunc(y.Parts, func(q hardpoint) bool { return q.Arrears }) {
		edge = h.planPower(y, y.Turn-3600, false).Next
	}
	for y.Turn != 0 && y.Turn <= now {
		for edge != 0 && edge < y.Turn {
			edge = h.dispatchAt(y, edge, false, outage).Next
		}
		if y.Turn == 0 {
			break
		}
		at := y.Turn
		v := h.dispatchAt(y, at, true, outage)
		edge = v.Next
		if !v.metered {
			break
		}
		end := now
		if v.Next != 0 {
			end = min(end, v.Next-1)
		}
		more := int((end - at) / 3600)
		for k, n := range v.Burn {
			more = min(more, y.Locker[k]/n)
		}
		if more > 0 {
			for k, n := range v.Burn {
				y.Locker.add(k, -more*n)
			}
		}
		y.Turn = at + int64(1+more)*3600
	}
	for edge != 0 && edge <= now && y.Turn != 0 {
		edge = h.dispatchAt(y, edge, false, outage).Next
	}
	h.dispatchAt(y, now, false, outage)
	return y
}

func (t *workTx) manualGrid(x *stead, requested int) string {
	bill := t.h.planPower(x, t.now, false)
	if requested >= 0 {
		switch bill.reason[requested] {
		case "power":
			return "当前供电不足，请调整优先级或接入更多电力"
		case "people":
			return "当前人力不足，请调整优先级或增加供给"
		case "family":
			return "更高优先级的同类升级已经在线"
		}
	}
	cuts := bill.applyPlan(x, t.now, true)
	if len(cuts) > 0 {
		t.q.Warning += " 以下升级会完全离线，下次须重新启动 · " + strings.Join(cuts, "、")
	}
	// A priority cut cannot preserve a request for future fuel.
	if !slices.ContainsFunc(x.Parts, func(q hardpoint) bool { return q.enabled() && product(q.Item).n("reagent") != 0 }) {
		x.Turn = 0
	}
	return ""
}
func (t *workTx) powerUpgrade(x *stead, v *article) string {
	if x.model().Role != "hub" {
		return ""
	}
	requested := -1
	if t.req.Action == "yardEnable" {
		requested = t.req.Node
		k, n := v.n("reagent"), v.n("firstFill")
		if k != 0 {
			if x.Locker[k] < n {
				return fmt.Sprintf("请存入公共储罐 · %s 还差 %d", product(k).Name, n-x.Locker[k])
			}
			x.Locker.add(k, -n)
			t.q.Warning = fmt.Sprintf("启动取用 %s × %d，之后每小时消耗 %d。", product(k).Name, n, v.n("upkeep"))
		}
	}
	return t.manualGrid(x, requested)
}
func (t *workTx) reorderUpgrade(x *stead) string {
	r := t.req
	if x.model().Role != "hub" || r.Node < 0 || r.Node >= len(x.Parts) || x.Retirement != 0 || !x.built(t.now) || x.Reinforced > t.now || x.Recover > t.now {
		return "当前无法调整升级优先级"
	}
	to := r.Link
	if to == r.Node || to < 0 || to >= len(x.Parts) || t.item == nil || t.item.ID != x.Parts[r.Node].Item {
		return "请选择有效升级和不同的目标顺序"
	}
	move := x.Parts[r.Node]
	x.Parts = slices.Insert(slices.Delete(x.Parts, r.Node, r.Node+1), to, move)
	t.q.Label = fmt.Sprintf("供能顺序 · %s 移到第 %d 位", t.item.Name, to+1)
	return t.manualGrid(x, -1)
}
