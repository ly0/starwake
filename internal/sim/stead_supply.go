package sim

// The selected shelf is explicit, separate from online/offline mode.
// An old client with no shelf keeps its cargo or barge route. Never
// substitute a corporate item for a personal one when stock changes.
type fitTransfer struct {
	Name   string `json:"name"`
	Item   int    `json:"item"`
	Delta  int    `json:"delta"`
	Before int    `json:"before"`
	After  int    `json:"after"`
	Rounds int    `json:"rounds,omitempty"`
	Charge int    `json:"charge,omitempty"`
}

func (t *workTx) fitStores(x *stead) bool {
	return x.fixed() && x.management(t.h, t.p.ID) && (t.atCitadel(x) ||
		t.local >= 0 && t.p.sector == x.Realm || x.inRange(t.z, t.p, 5))
}

func (t *workTx) fitSupply(x *stead, delta int, retired wallMagazine) string {
	id, who, bin := t.item.ID, t.p.ID, t.req.Bin
	row := fitTransfer{Item: id, Delta: delta, Rounds: retired.Units}
	if retired.Units > 0 {
		row.Charge = retired.Charge
	}
	if bin == "" {
		if why := t.supplyStead(x, id, delta); why != "" {
			return why
		}
		// The returned rounds always go to the station magazine locker.
		if row.Rounds != 0 {
			t.q.Fitting = &row
		}
		return ""
	}
	if !t.fitStores(x) {
		return "请在建筑附近、港内或本星系空间站以管理员身份操作"
	}
	switch bin {
	case "private":
		row.Name = "个人保管仓"
		row.Before = x.Vault[who][id]
		if row.Before+delta < 0 {
			return "你的个人保管仓里没有这件设备"
		}
		if !x.reserveFloor(who, id, delta, delta < 0) {
			return "个人保管仓容量不足或已达库存上限"
		}
	case "shared":
		row.Name = "公共储罐"
		row.Before = x.Locker[id]
		if row.Before+delta < x.Seals[id] {
			return "公共储罐里没有可用的同型设备"
		}
		if row.Before+delta > maxDeposit {
			return "公共储罐已达该设备的数量上限"
		}
		x.Locker.add(id, delta)
		if delta > 0 && x.Locker.space() > x.room() {
			return "公共储罐需要更多空间"
		}
	default:
		return "请选择有效的装配仓库"
	}
	row.After = row.Before + delta
	t.q.Fitting = &row
	return ""
}
