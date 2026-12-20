package sim

import (
	"fmt"
	"slices"
)

const wellGas = 7083

// Separated from the normal facility locker: no ordinary deposit or
// direct warehouse transfer can bypass custody during reinforcement.
type lunarPump struct {
	Gas      int       `json:"gas"`
	Bin      stockpile `json:"bin,omitempty"`
	Dust     stockpile `json:"dust,omitempty"` // numerator in ten-thousandths
	Suppress stockpile `json:"suppress,omitempty"`
	Turns    int64     `json:"turns,omitempty"`
}

func (a *lunarPump) copy() *lunarPump {
	if a == nil {
		return nil
	}
	return &lunarPump{a.Gas, a.Bin.copy(), a.Dust.copy(), a.Suppress.copy(), a.Turns}
}
func (x *stead) pump() *lunarPump {
	if x.Pump == nil {
		x.Pump = &lunarPump{}
	}
	return x.Pump
}
func moonOutput(k int) bool { return k == upperAir || k > lunarBrace && k < lunarFeed }

// Physical fractions in basis points. Each industry batch has 100 units.
// 3000 units/hour * 40/100 efficiency / 100 units/batch = 12 batches.
// Do not award regular asteroid minerals from an automatic moon well.
func (x *stead) pumpProducts() stockpile {
	v := x.model()
	mix := stockpile{}
	for _, q := range lunarComposition(x.Realm, x.Planet, x.satellite()) {
		for _, y := range harbors.Lunar[q.Ore-lunarFeed] {
			if moonOutput(y[0]) {
				mix.add(y[0], q.Parts*y[1]*lunarHour*v.n("purity")/10000)
			}
		}
	}
	return mix
}
func (x *stead) pumpRates() stockpile {
	out := x.pumpProducts()
	if x.Pump != nil {
		for id := range x.Pump.Suppress {
			delete(out, id)
		}
	}
	return out
}
func (x *stead) pumpFits(rates stockpile, n int) bool {
	a := x.Pump
	if a == nil || len(rates) == 0 {
		return false
	}
	space := a.Bin.litres()
	for k, rate := range rates {
		units := (n*rate + a.Dust[k]) / 10000
		if units > maxDeposit-a.Bin[k] {
			return false
		}
		space += units * product(k).Volume
	}
	return space <= x.model().n("wellCap")*1000
}

// The starter charge covers the first hour. At the end of a paid hour,
// pay reagent only for actual output and reserve the next hour only when
// it can run. Batched settlement equals repeated hourly settlements.
func (x *stead) pumpStep(now int64) {
	last := x.PaidTo
	if last == 0 || last > now {
		return
	}
	v := x.model()
	a := x.Pump
	sec := int64(v.n("wellCycle"))
	gas, fuel := v.n("gasUse"), v.n("autoFuel")
	rates := x.pumpRates()
	due := 1 + int((now-last)/sec)
	limit := min(due, 1+x.Fuel/fuel, a.Gas/gas)
	if !x.pumpFits(rates, limit) {
		limit = maxFittingCycles(limit, func(n int) bool { return x.pumpFits(rates, n) })
	}
	for k, rate := range rates {
		value := rate*limit + a.Dust[k]
		a.Bin.add(k, value/10000)
		a.Dust.add(k, value%10000-a.Dust[k])
	}
	if len(a.Dust) == 0 {
		a.Dust = nil
	}
	a.Turns += int64(limit)
	a.Gas -= limit * gas
	x.burnBlocks(max(0, limit-1) * fuel)
	if limit < due || x.Fuel < fuel || a.Gas < gas || !x.pumpFits(rates, 1) {
		x.powerOff(last + int64(max(0, limit-1))*sec)
		return
	}
	x.burnBlocks(fuel)
	x.PaidTo = last + int64(limit)*sec
}
func maxFittingCycles(limit int, fits func(int) bool) int {
	lo, hi := 0, limit
	for lo < hi {
		mid := (lo + hi + 1) / 2
		if fits(mid) {
			lo = mid
		} else {
			hi = mid - 1
		}
	}
	return lo
}
func (x *stead) validPump() bool {
	a := x.Pump
	if a == nil {
		return true
	}
	if !x.well() || x.Cultivation != 0 || len(x.Parts) > 0 || x.Kernel != 0 || x.Recover != 0 || x.security() >= .5 || moonWay(x.Realm, x.Planet, x.satellite()) < 0 {
		return false
	}
	if a.Gas < 0 || a.Gas > maxDeposit || a.Turns < 0 || a.Turns > 1<<52 || !a.Bin.valid(maxDeposit) || !a.Dust.valid(9999) || !a.Suppress.valid(1) || a.Bin.litres() > x.model().n("wellCap")*1000 {
		return false
	}
	set := x.pumpProducts()
	for _, pile := range []stockpile{a.Bin, a.Dust, a.Suppress} {
		for id := range pile {
			if set[id] == 0 {
				return false
			}
		}
	}
	if len(a.Suppress) >= len(set) {
		return false
	}
	if x.PaidTo != 0 && (x.PaidTo < x.Finish || a.Gas < x.model().n("gasUse") || x.Reinforced != 0 || x.Retirement != 0) {
		return false
	}
	return true
}

type wellWindow struct {
	Mix    stockpile `json:"mix,omitempty"`
	Select stockpile `json:"select,omitempty"`
	Bin    stockpile `json:"bin,omitempty"`
	Turns  int64     `json:"turns,omitempty"`
	Gas    int       `json:"gas,omitempty"`
	Cycles int       `json:"cycles,omitempty"`
	Used   int       `json:"used"`
	Limit  int       `json:"limit"`
	Legacy bool      `json:"legacy,omitempty"`
}

func (x *stead) wellInfo(t *workTx, manager bool) *wellWindow {
	o := &wellWindow{Limit: x.model().n("wellCap") * 1000}
	if !x.permitted(t.h, t.p.ID, "lunar") && !manager || !x.built(t.now) || x.Reinforced > t.now {
		return o
	}
	if x.Pump == nil {
		o.Legacy = len(x.Parts) > 0 || x.Cultivation > 0
		if o.Legacy || x.security() >= .5 {
			return o
		}
		x = x.clone()
		x.pump()
	}
	a := x.Pump
	o.Mix = x.pumpProducts()
	o.Bin = a.Bin
	o.Used = a.Bin.litres()
	if manager {
		o.Select = a.Suppress
		o.Gas = a.Gas
		o.Turns = a.Turns
		v := x.model()
		fuel := x.Fuel
		if x.PaidTo == 0 {
			fuel -= v.n("primeBlocks")
		}
		if fuel >= 0 && x.Reinforced == 0 && x.Retirement == 0 {
			capacity := min(1+fuel/v.n("autoFuel"), a.Gas/v.n("gasUse"))
			rates := x.pumpRates()
			o.Cycles = maxFittingCycles(capacity, func(n int) bool { return x.pumpFits(rates, n) })
		}
	}
	return o
}

func (t *workTx) automaticMoon(x *stead) string {
	r, q, v, now := t.req, t.q, t.item, t.now
	if !x.well() || !x.built(now) || x.Retirement != 0 || x.Reinforced > now {
		return "月井不可用，锚定、解锚或强化时锁闭作业舱"
	}
	if x.security() >= .5 {
		return "高安月井已停用，请拆卸旧设备后回收"
	}
	if len(x.Parts) > 0 || x.Cultivation > 0 {
		return "请先收回旧开采任务并拆下外接设备"
	}
	a := x.pump()
	base := x.model()
	switch r.Action {
	case "yardGas", "yardVent":
		if v == nil || v.ID != wellGas || r.Count < 1 || r.Count > maxDeposit {
			return "请选择熔核气和数量"
		}
		amount := r.Count
		q.Label = fmt.Sprintf("装入熔核气 × %d", amount)
		if r.Action == "yardVent" {
			q.Label = fmt.Sprintf("取回熔核气 × %d", amount)
			amount = -amount
		}
		if a.Gas+amount < 0 || a.Gas+amount > maxDeposit {
			return "熔核气余量或仓储空间不足"
		}
		if x.PaidTo > 0 && a.Gas+amount < base.n("gasUse") {
			return "需保留当期熔核气"
		}
		if why := t.supplyStead(x, v.ID, -amount); why != "" {
			return why
		}
		a.Gas += amount
	case "yardStartWell":
		if x.PaidTo != 0 {
			return "月井已上线"
		}
		if x.Reinforced != 0 {
			return "请在现场用舰船修满护盾或装甲"
		}
		charge := base.n("primeBlocks")
		if x.Fuel < charge || a.Gas < base.n("gasUse") {
			return fmt.Sprintf("启用需要 %d 块燃料和至少 %d 份熔核气", charge, base.n("gasUse"))
		}
		if !x.pumpFits(x.pumpRates(), 1) {
			return "月井产物舱没有足够空间"
		}
		x.burnBlocks(charge)
		x.PaidTo = now + int64(base.n("wellCycle"))
		x.Cold = 0
		q.Label = "启动内置月井"
		q.Warning = fmt.Sprintf("立即使用 %d 块燃料。每小时消耗 %d 份熔核气，续期消耗 %d 块燃料。", charge, base.n("gasUse"), base.n("autoFuel"))
	case "yardStopWell":
		if x.PaidTo == 0 {
			return "月井未上线"
		}
		x.powerOff(now)
		q.Label = "停止自动开采"
		q.Warning = "未完成的周期作废。再次启动需重新支付上线燃料。"
	case "yardSalt":
		if v == nil || !moonOutput(v.ID) || r.Count < 1 || a.Bin[v.ID] < r.Count {
			return "请核对产物舱现有数量"
		}
		if why := t.supplyStead(x, v.ID, r.Count); why != "" {
			return why
		}
		a.Bin.add(v.ID, -r.Count)
		q.Label = fmt.Sprintf("取回 · %s × %d", v.Name, r.Count)
	case "yardSetSalt":
		if v == nil || x.pumpProducts()[v.ID] == 0 || !slices.Contains([]string{"skip", "include"}, r.Mode) {
			return "仅能筛选该卫星实际产出的月矿原料"
		}
		if (a.Suppress[v.ID] > 0) == (r.Mode == "skip") {
			return "筛选状态已变更"
		}
		q.Label = "恢复回收 · " + v.Name
		if r.Mode == "skip" {
			if len(x.pumpRates()) == 1 {
				return "请至少保留一种回收物质"
			}
			a.Suppress.add(v.ID, 1)
			q.Label = "停止回收 · " + v.Name
		} else {
			delete(a.Suppress, v.ID)
		}
		q.Warning = "自下一次结算起生效。停收物质不会提高其他产物的比例。"
	default:
		return "未知的月井操作"
	}
	return ""
}
