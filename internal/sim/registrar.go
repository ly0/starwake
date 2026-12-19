package sim

import "slices"

const custodyAge = 21 * 86400
const recordLimit = 768

type bookEntry struct {
	At      int64  `json:"at"`
	Key     string `json:"key"`
	By      string `json:"by"`
	Type    int    `json:"type,omitempty"`
	Qty     int    `json:"qty,omitempty"`
	Balance int    `json:"balance,omitempty"`
	Locked  int    `json:"locked,omitempty"`
	Note    string `json:"note,omitempty"`
}

func (x *stead) kept() bool       { return x.model().Role == "vault" || x.model().Role == "log" }
func (x *stead) documented() bool { return x.model().Role == "log" }
func (x *stead) inRoom(t *workTx) bool {
	return x.Indoor && t.local >= 0 && x.Realm == t.p.sector && x.Way == t.z.info.Orbit
}
func (x *stead) canShare(h *clearingHouse, id string) bool {
	if !x.kept() {
		return false
	}
	return x.allows(h, id)
}
func (x *stead) mayRepack(now int64) bool {
	return !x.Indoor || len(x.Register) == 0 || x.Register[len(x.Register)-1].At+custodyAge <= now
}
func (x *stead) addRecord(now int64, who, key string, k, n int, note string) {
	if !x.documented() {
		return
	}
	row := bookEntry{now, key, who, k, n, x.Locker[k], x.Seals[k], note}
	x.Register = append(x.Register, row)
	if len(x.Register) > recordLimit {
		x.Register = slices.Clone(x.Register[len(x.Register)-recordLimit:])
	}
}
func (x *stead) checkRecord(known map[string]string) bool {
	if x.Indoor && (!x.documented() || !x.model().Placement.Station || x.MaxAge != 0 || !hasStation(x.Realm, x.Way) || x.Corporation != 0 || x.Pad != [3]float64{}) {
		return false
	}
	if len(x.Register) > recordLimit || !x.documented() && len(x.Register) != 0 || !x.kept() && (len(x.Seals) > 0 || x.AutoLock) || !x.Seals.valid(maxDeposit) {
		return false
	}
	for k, n := range x.Seals {
		if n > x.Locker[k] {
			return false
		}
	}
	for _, m := range x.Register {
		if known[m.By] == "" || m.At <= 0 || m.At > 1<<52 || m.Qty < 0 || m.Qty > maxDeposit || m.Balance < 0 || m.Balance > maxDeposit || m.Locked < 0 || m.Locked > m.Balance || len(m.Note) > 88 {
			return false
		}
		switch m.Key {
		case "yardKeep", "yardTake", "yardLock", "yardFree":
			if product(m.Type) == nil || m.Qty == 0 {
				return false
			}
		case "yardDeploy", "yardGuest", "yardPermit", "yardAuto":
			if m.Type != 0 || m.Qty != 0 {
				return false
			}
		default:
			return false
		}
	}
	return true
}
func (t *workTx) lockPlan(x *stead) string {
	if !x.kept() || !x.built(t.now) || (!x.inRoom(t) && !x.inRange(t.z, t.p, 2.5)) {
		return "请在本柜所在站或太空柜 2,500 m 内管理"
	}
	r, now, p := t.req, t.now, t.p
	if r.Action == "yardAuto" {
		if r.Slot != 0 && r.Slot != 1 || x.AutoLock == (r.Slot == 1) {
			return "入库设置无变动"
		}
		x.AutoLock = r.Slot == 1
		t.q.Label = "新入库物资默认可提取"
		if x.AutoLock {
			t.q.Label = "新入库物资自动锁定"
		}
		x.addRecord(now, p.ID, r.Action, 0, 0, t.q.Label)
		return ""
	}
	if t.item == nil || r.Count < 1 {
		return "请选择物资及数量"
	}
	k := t.item.ID
	n := r.Count
	t.q.Label = "锁定物资"
	if r.Action == "yardFree" {
		n = -n
		t.q.Label = "解除锁定"
	}
	if x.Seals[k]+n < 0 || x.Seals[k]+n > x.Locker[k] {
		return "未锁定数量或锁定库存不足"
	}
	x.Seals.add(k, n)
	x.addRecord(now, p.ID, r.Action, k, r.Count, "")
	return ""
}
func (t *workTx) placeCabinet(x *stead) string {
	if t.local < 0 || !t.p.Docked {
		return "此型存证柜仅能在空间站内组装"
	}
	x.Indoor = true
	x.AutoLock = true
	x.Way = t.z.info.Orbit
	x.Planet = 0
	x.Finish = t.now
	x.Policy = "private"
	x.addRecord(t.now, t.p.ID, "yardDeploy", 0, 0, x.Title)
	count := 0
	for _, q := range t.h.Yards {
		if q.Indoor && q.Owner == x.Owner {
			count++
		}
	}
	if count >= 128 {
		return "个人站内存证柜已达 128 件"
	}
	if why := t.supplyStead(x, x.Item, -1); why != "" {
		return why
	}
	t.q.Label = "在本空间站组装 · " + x.Title
	t.q.Warning = "默认仅限本人。新存入的物资会锁定。清空库存且最近一条记录已满 21 天后方可重新包装。"
	t.apply = func(_ *holding) {
		x.ID = t.h.next()
		t.h.publishYard(x)
	}
	return ""
}
