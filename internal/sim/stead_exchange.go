package sim

import (
	"fmt"
	"slices"
)

type floorOrder struct {
	// One plus the contracted seller rate. Zero identifies a pre-contract order.
	PostedFee int    `json:"postedFee,omitempty"`
	Ref       int64  `json:"ref"`
	Pilot     string `json:"pilot"`
	Name      string `json:"name"`
	Item      int    `json:"item"`
	Count     int    `json:"count"`
	Price     int    `json:"price"`
	Until     int64  `json:"until"`
}

func (x *stead) floorSpace(id string) int {
	n := x.Vault[id].litres()
	for _, sale := range x.Stalls {
		if sale.Pilot == id {
			n += sale.Count * product(sale.Item).Volume
		}
	}
	return (n + 999) / 1000
}
func (x *stead) reserve(id string, item, count int) bool {
	return x.reserveFloor(id, item, count, false)
}
func (x *stead) reserveFloor(id string, item, count int, cancelled bool) bool {
	if x.Vault == nil {
		x.Vault = map[string]stockpile{}
	}
	bin := x.Vault[id]
	if bin[item]+count < 0 || bin[item]+count > maxDeposit {
		return false
	}
	bin.add(item, count)
	if len(bin) == 0 {
		delete(x.Vault, id)
	} else {
		x.Vault[id] = bin
	}
	return x.tenantSize(id, cancelled)
}
func (t *workTx) floorTrade(x *stead) string {
	q, v, p, r, h := t.q, t.item, t.p, t.req, t.h
	if v == nil || r.Count < 1 || r.Count > maxOrderSize || r.Price < 1 || r.Price > tradeCeiling {
		return "交易商品、数量或单价不在许可范围"
	}
	if r.Action != "yardCancel" && (!x.service("exchange", t.now) || x.Retirement != 0 || x.Reinforced > t.now) {
		return "此建筑未开放交易服务"
	}
	if (t.local < 0 || x.Realm != p.sector) && !t.atCitadel(x) && !x.inRange(t.z, p, 5) {
		return "请通过本星系驳船或现场接入建筑市场"
	}
	n := r.Count
	total := r.Price * n
	q.Scale = x.Rev
	switch r.Action {
	case "yardList":
		if len(x.Stalls) >= 128 || !slices.Contains([]int{1, 3, 7, 14, 30, 90}, r.Days) {
			return "委托数量已到上限或时长无效"
		}
		if !x.reserve(p.ID, v.ID, -n) {
			return "请先将货物存入建筑个人仓库"
		}
		q.Charge = max(1, total*(100-p.subject(70)*8)/10000)
		q.Label = fmt.Sprintf("建筑挂牌 · %s × %d", v.Name, n)
		rate := x.workBasis(t, "exchange")
		q.Warning = "挂牌锁定成交费率 " + formatTariff(rate) + "，出售后货款进入市场待结算，撤单可回收剩余货物"
		t.apply = func(_ *holding) {
			x.Stalls = append(x.Stalls, floorOrder{rate + 1, h.next(), p.ID, p.ship.Name, v.ID, n, r.Price, t.now + int64(86400*r.Days)})
		}
	case "yardDeal", "yardCancel":
		i := slices.IndexFunc(x.Stalls, func(a floorOrder) bool { return a.Ref == int64(r.Node) })
		if i < 0 {
			return "委托已结束"
		}
		listing := x.Stalls[i]
		if listing.Count < n || listing.Item != v.ID || listing.Price != r.Price {
			return "委托数量、商品或价格发生变化"
		}
		if listing.Count == n {
			x.Stalls = slices.Delete(x.Stalls, i, i+1)
		} else {
			x.Stalls[i].Count -= n
		}
		if !x.reserveFloor(p.ID, v.ID, n, r.Action == "yardCancel" && listing.Pilot == p.ID) {
			return "个人仓库空间不足"
		}
		if r.Action == "yardCancel" {
			if listing.Pilot != p.ID || n != listing.Count {
				return "只能撤回自己完整的剩余委托"
			}
			q.Label = "撤回挂牌 · " + v.Name
			break
		}
		if listing.Pilot == p.ID || listing.Until <= t.now {
			return "该委托已过期或属于自己"
		}
		rate := listing.PostedFee - 1
		if rate < 0 {
			rate = x.Fee * 100
		}
		commission := serviceLevy(total, rate)
		seller := h.Markets.Investors[listing.Pilot]
		due := total - commission
		if x.Corporation == 0 && x.Owner == listing.Pilot {
			due += commission
		}
		if why := x.checkIncome(h, commission); why != "" {
			return why
		}
		if seller.clearing() > maxExcess-due {
			return "收款方待结算余额已满"
		}
		q.Label = "建筑市场成交 · " + v.Name
		q.Warning = "交付至建筑个人仓库"
		q.Charge = total
		t.apply = func(_ *holding) {
			seller := h.Markets.account(listing.Pilot)
			seller.Proceeds += total - commission
			deal := h.next()
			seller.note(receipt{deal, t.now, x.Realm, v.ID, n, r.Price, "yard-sale", total - commission})
			h.Markets.account(p.ID).note(receipt{deal, t.now, x.Realm, v.ID, n, r.Price, "yard-buy", total})
			if commission > 0 {
				t.payFacility(x, "市场手续费", commission, &receipt{deal, t.now, x.Realm, v.ID, n, 0, "yard-fee", commission})
			}
		}
	default:
		return "请选择建筑市场委托"
	}
	return ""
}

func (t *workTx) expeditionFit(x *stead) string {
	if !x.offersFitting(t.h, t.z, t.p, t.now) {
		return "请靠近已部署的移动补给坞或有整备能力的设施至 2,500 m"
	}
	return t.mobileFit()
}
func (t *workTx) mobileFit() string {
	p, q, r := t.p, t.q, t.req
	if why := p.fittingProblem(t.now); why != "" {
		return why
	}
	v, ok := parseEquipment(r.Aim)
	if !ok || v.Hull != p.Active || v.Core != p.Fit || !p.equipped(p.Active) || v.encode() == p.Equipment.Ships[p.Active] || p.Rack.Order >= maxEquipmentOrder || p.Equipment.Order >= maxEquipmentOrder {
		return "请选择当前舰体与核心的其他装配方案"
	}
	if p.Equipment.Wear[p.Active] != (wearMap{}) {
		return "受损装备需先返港检修"
	}
	var available moduleStack
	for id, n := range p.Equipment.Cargo {
		available[id] = int(n)
	}
	bill, why := p.priceLocalFitting(v, available)
	if why != "" {
		return why
	}
	if bill.bought != (moduleStack{}) || bill.cost > 0 {
		return "现场无法代购，请先备齐所需装备并装入货舱"
	}
	for i, n := range bill.stock {
		if n < 0 || n > 65535 {
			return "设备数量超过随船库存上限"
		}
		bill.store.Cargo[i] = uint16(n)
	}
	diff := bill.store.cargoSpace() - p.Equipment.cargoSpace()
	if p.fittedNumbers(v).hold < p.loaded()+diff {
		return "变更后货舱空间不足"
	}
	q.Label = "现场装配 · " + codex.Hulls[v.Hull].Name
	q.Scale = int(p.Equipment.Order)
	if bill.destroy != 0 {
		q.Warning = "已拆除的改装件将永久损毁"
	}
	t.apply = func(_ *holding) {
		p.Freight += diff
		p.Equipment, p.Rack = bill.store, bill.rack
		p.Rack.Order++
		p.endCombat()
		p.setEquipment(v)
		p.setStats()
		p.Hull = min(p.Hull, p.MaxHull)
		p.Shield = min(p.Shield, p.MaxShield)
		p.dirty()
	}
	return ""
}

// The goods behind a listing still occupy the seller's deposit quota and
// rented volume. Keeping that reservation makes every expiry reversible.
func (x *stead) tenantFits(id string) bool { return x.tenantSize(id, false) }
func (x *stead) tenantSize(id string, allowOld bool) bool {
	used := x.Vault[id].copy()
	room := x.room() - x.PrismLoads[id]
	names := map[string]struct{}{}
	for user := range x.PrismLoads {
		names[user] = struct{}{}
	}
	for user := range x.Vault {
		names[user] = struct{}{}
	}
	for _, sale := range x.Stalls {
		names[sale.Pilot] = struct{}{}
		if sale.Pilot == id {
			used.add(sale.Item, sale.Count)
		}
	}
	return len(names) <= 256 && used.valid(maxDeposit) && (used.space() <= room || allowOld && used.fitsSavedRoom(room))
}
func (x *stead) settleFloor(now int64) *stead {
	if !slices.ContainsFunc(x.Stalls, func(o floorOrder) bool { return o.Until <= now }) {
		return x
	}
	y := x.clone()
	y.Stalls = slices.DeleteFunc(y.Stalls, func(o floorOrder) bool {
		if o.Until > now {
			return false
		}
		if y.Vault == nil {
			y.Vault = map[string]stockpile{}
		}
		b := y.Vault[o.Pilot]
		b.add(o.Item, o.Count)
		y.Vault[o.Pilot] = b
		return true
	})
	return y
}
func (x *stead) hasCustody(id string) bool {
	return x.Vault[id] != nil || slices.ContainsFunc(x.Stalls, func(o floorOrder) bool { return o.Pilot == id }) || slices.ContainsFunc(x.Jobs, func(j factoryJob) bool { return j.User == id })
}
