package sim

import (
	"fmt"
)

// A hull's portable fighters and a station's reserve are different property.
// A launched station squad remains charged against its own tube and volume.
// Published depots are immutable, even while the grid moves the sortie.
type stationHangar struct {
	Reserve stockpile  `json:"reserve,omitempty"`
	Tubes   [5]airUnit `json:"tubes"`
	Flying  int        `json:"flying,omitempty"`
}

func stationCraft(a *article) bool {
	return a != nil && a.Branch == "fighter" && a.n("bay") == 1
}
func (b *stationHangar) clone() *stationHangar {
	if b == nil {
		return nil
	}
	next := *b
	next.Reserve = b.Reserve.copy()
	return &next
}
func (b *stationHangar) abroad(i int) bool { return b != nil && b.Flying&(1<<i) != 0 }
func (b *stationHangar) empty() bool {
	if b == nil {
		return true
	}
	return len(b.Reserve) == 0 && b.Tubes == [5]airUnit{} && b.Flying == 0
}
func (b *stationHangar) usage() (int, [4]int) {
	if b == nil {
		return 0, [4]int{}
	}
	litres := b.Reserve.litres()
	var tally yardTally
	for _, u := range b.Tubes {
		if u.Model == 0 {
			continue
		}
		v := product(u.Model)
		litres += v.Volume * u.Count
		tally.useTube(v)
	}
	return (litres + 999) / 1000, tally.Posts
}
func (x *stead) checkHangar() bool {
	b := x.Hangar
	if b == nil {
		return true
	}
	m := x.model()
	limit := x.wingSlots()
	if m.n("airStore") <= 0 || limit[0] <= 0 || b.Flying < 0 || b.Flying >= 1<<limit[0] || !b.Reserve.valid(maxDeposit) {
		return false
	}
	for id := range b.Reserve {
		if !stationCraft(product(id)) {
			return false
		}
	}
	for i, u := range b.Tubes {
		if u.Model == 0 {
			if u != (airUnit{}) || b.abroad(i) {
				return false
			}
			continue
		}
		v := product(u.Model)
		if i >= limit[0] || !stationCraft(v) || u.Serial != i+1 || u.Wing != 0 || u.Ship != 0 || u.Moor != nil ||
			u.Count <= 0 || u.Count > v.n("count") || u.Lost < 0 || u.Lost >= u.hitpoints() || !(u.Wear >= 0 && u.Wear < 1) ||
			u.Shield < 0 || u.Shield > u.shieldMax() || u.Spent < 0 || u.Spent > ratesOf(u.Model).stock ||
			(b.abroad(i) && u.Rest != 0) {
			return false
		}
		for _, stamp := range []int64{u.Rest, u.Engine, u.Relay} {
			if stamp < 0 || stamp > 1<<52 {
				return false
			}
		}
	}
	space, counts := b.usage()
	for i, n := range counts {
		if n > limit[i] {
			return false
		}
	}
	return space <= m.n("airStore")
}
func (x *stead) serviceBay() *stationHangar {
	if x.Hangar == nil {
		x.Hangar = &stationHangar{}
	}
	return x.Hangar
}
func (x *stead) trimHangar() {
	if x.Hangar.empty() {
		x.Hangar = nil
	}
}
func (b *stationHangar) landed(i int, now int64) {
	u := &b.Tubes[i]
	b.Flying &^= 1 << i
	if u.Count > 0 {
		u.refuel(now)
	}
}

// Session locks and thrust are not credentials across a server restart.
// The saved survivors return to their exact tubes, with losses, spent
// ordnance and the full turnaround. A second restart cannot restart the clock.
func (l *ledger) berthWings(now int64) {
	for _, x := range l.Yards {
		if b := x.Hangar; b != nil && b.Flying != 0 {
			for i := range b.Tubes {
				if b.abroad(i) {
					b.landed(i, now)
				}
			}
		}
	}
}
func readyWing(u airUnit, now int64) airUnit {
	if u.Model == 0 {
		return u
	}
	if u.Rest > 0 && u.Rest <= now {
		u.Rest = 0
		u.Spent = 0
		u.Lost = 0
		u.Wear = 0
		u.Shield = u.shieldMax()
	}
	if u.Engine <= now {
		u.Engine = 0
	}
	if u.Relay <= now {
		u.Relay = 0
	}
	return u
}

// Only packaged craft and squadrons still in the building enter asset
// safety. A destroyed host cannot recover a flight stranded outside.
func (b *stationHangar) rescue() stockpile {
	if b == nil {
		return nil
	}
	q := b.Reserve.copy()
	for i, u := range b.Tubes {
		if u.Model != 0 && !b.abroad(i) {
			q.add(u.Model, u.Count)
		}
	}
	return q
}

// The workshop signs inventory changes, destination, haulage fee and
// station revision together. Only management can move assets out of the bay.
func (t *workTx) shiftWingStore(x *stead, local, direct bool) string {
	a, r := t.item, t.req
	if !stationCraft(a) {
		return "城防机库只接收城防型舰载机"
	}
	if !x.built(t.now) || x.Retirement != 0 || x.model().n("airStore") == 0 {
		return "本设施没有可用的城防机库"
	}
	if !direct && !local {
		return "请在本星系停靠或靠近建筑至 5 km 内"
	}
	n := r.Count
	if n < 1 || n > maxDeposit {
		return "请选择要调拨的机体数量"
	}
	b := x.serviceBay()
	label := "调入城防机库"
	if r.Action == "yardWingOut" {
		n = -n
		label = "从城防机库提取"
	}
	if b.Reserve[a.ID]+n < 0 || b.Reserve[a.ID]+n > maxDeposit {
		return "未装管的同型号备机不足或超出库存上限"
	}
	b.Reserve.add(a.ID, n)
	if space, _ := b.usage(); space > x.model().n("airStore") {
		return "超出城防机库容量，已装管和出动中的机体也占用容积"
	}
	switch r.Mode {
	case "shared":
		if x.Locker[a.ID]-n < 0 || x.Locker[a.ID]-n > maxDeposit {
			return "公共储罐库存不足或超过单项上限"
		}
		x.Locker.add(a.ID, -n)
		if n < 0 && x.Locker.space() > x.room() {
			return "公共储罐容积不足"
		}
		label += " · 公共储罐"
	case "":
		if why := t.supplyStead(x, a.ID, -n); why != "" {
			return why
		}
	default:
		return "未知的机库交割方式"
	}
	x.trimHangar()
	t.q.Label = fmt.Sprintf("%s · %s × %d", label, a.Name, r.Count)
	if n > 0 {
		t.q.Warning = "机体归建筑管理，获授权的驻港操作员均可调度。出击有损失风险。"
	}
	return ""
}

func tubeLimit(v *article, counts, limit [4]int) string {
	var extra yardTally
	extra.useTube(v)
	for i, n := range extra.Posts {
		if counts[i]+n > limit[i] {
			return []string{"没有空闲发射管", "轻型管位已满", "支援管位已满", "重型管位已满"}[i]
		}
	}
	return ""
}
func (x *stead) crewTube(i, id, n int, load bool, now int64) string {
	limits := x.wingSlots()
	v := product(id)
	if i < 0 || i >= limits[0] || !stationCraft(v) {
		return "请选择城防机型和有效发射管"
	}
	b := x.serviceBay()
	if b.abroad(i) {
		return "中队仍在太空，请先召回"
	}
	u := readyWing(b.Tubes[i], now)
	if u.Model != 0 && u.Model != id {
		return "管内机型已变化，请核对"
	}
	if u.Rest > now {
		return "管内机体正在整备"
	}
	if load {
		if n < 1 || n > v.n("count")-u.Count || b.Reserve[id] < n {
			return "备机不足或超过中队满编数"
		}
		if u.Count == 0 {
			_, counts := b.usage()
			if why := tubeLimit(v, counts, limits); why != "" {
				return why
			}
			u = airUnit{Model: id, Serial: i + 1}
		}
		b.Reserve.add(id, -n)
		u.Count += n
		u.Shield += n * v.n("shield")
	} else {
		if u.Model == 0 || u.Count != n {
			return "管内数量已变更，请核对"
		}
		if max(u.Engine, u.Relay) > now {
			return "驱动或特殊装置尚在冷却"
		}
		b.Reserve.add(id, n)
		u = airUnit{}
	}
	b.Tubes[i] = u
	return ""
}

type stationStock struct {
	Capacity int       `json:"capacity"`
	Used     int       `json:"used"`
	Limit    [4]int    `json:"limit"`
	Occupied [4]int    `json:"occupied"`
	Reserve  stockpile `json:"reserve,omitempty"`
}

func (x *stead) stationStock() *stationStock {
	if x.model().n("airStore") == 0 {
		return nil
	}
	m := &stationStock{Capacity: x.model().n("airStore"), Limit: x.wingSlots()}
	m.Used, m.Occupied = x.Hangar.usage()
	if x.Hangar != nil {
		m.Reserve = x.Hangar.Reserve
	}
	return m
}
