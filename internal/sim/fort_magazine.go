package sim

import (
	"fmt"
	"math"
)

const (
	gunneryAccess = "gunnery"
	siegeCourse   = 287
	siegeFirst    = 8324
	siegeLast     = 8330
)

func wallRack(a *article) bool {
	return rippleMount(a) || signalMount(a) || arcGun(a) || engineeringGun(a) || a != nil && a.Branch == "guard" && a.ID >= 5393 && a.ID <= 5398
}
func wallStock(a *article) bool {
	return wallCode(a) || a != nil && (a.ID == flakID || a.Branch == "siegeStock" && a.ID >= siegeFirst && a.ID <= siegeLast)
}
func wallCapacity(rack, round *article) int {
	if !wallRack(rack) || !wallStock(round) || rack.n("family") == 0 || rack.n("family") != round.n("family") {
		return 0
	}
	return rack.n("storage") * 1000 / round.Volume
}

// Loading transfers custody to the magazine immediately. Only its ready
// time can be shortened by elapsed civil time, never the bill. Timeouts
// survive leaving the chair, changing operators, going offline and saving.
type wallMagazine struct {
	Charge int   `json:"charge,omitempty"`
	Units  int   `json:"units,omitempty"`
	Stamp  int   `json:"stamp,omitempty"`
	Reload int64 `json:"reload,omitempty"`
	Cycle  int64 `json:"cycle,omitempty"`
}

func (part hardpoint) magazineOK() bool {
	m := part.Clip
	if m == (wallMagazine{}) {
		return true
	}
	a := product(part.Item)
	if !wallRack(a) || m.Stamp < 1 || m.Stamp > 1<<50 || m.Units < 0 || m.Reload < 0 || m.Reload > 1<<52 || m.Cycle < 0 || m.Cycle > 1<<52 {
		return false
	}
	if m.Charge == 0 {
		return m.Units == 0 && m.Reload == 0
	}
	capacity := wallCapacity(a, product(m.Charge))
	return (!signalMount(a) || m.Units == 1) && capacity > 0 && m.Units <= capacity && m.Units >= 0
}

func (x *stead) gunner(h *clearingHouse, id string) bool {
	// A legacy 'public' berth has never conferred permission to consume
	// military stock, even if it allows access to every industrial service.
	return x.management(h, id) || x.Profile != 0 && x.permitted(h, id, gunneryAccess)
}

func (x *stead) wallRestriction(a *article) string {
	if !wallRack(a) || !x.fixed() || x.model().n("radarRes") == 0 {
		return "此设备不属于驻港武器"
	}
	if rippleMount(a) {
		if x.security() >= .5 {
			return "高安航区禁止上线涟波投射器"
		}
		if a.n("secMax") == 0 && x.security() > 0 {
			return "跃迁封锁只能在零安或虫洞上线"
		}
	}
	if arcGun(a) {
		if !x.xlCitadel() {
			return "天弧需要超大型驻港城塞"
		}
		if x.security() >= .5 {
			return "高安航区禁止上线天弧"
		}
	}
	if flakGun(a) {
		if x.model().n("size") < 3 {
			return "点防御炮需要大型或超大型建筑"
		}
		if x.security() >= .5 {
			return "高安航区禁止上线点防御炮"
		}
	}
	if a.Role == "picket" {
		if x.model().n("size") < 3 {
			return "制导炸弹发射器需要大型或超大型建筑"
		}
		if x.security() >= .5 {
			return "高安航区禁止上线制导炸弹发射器"
		}
	}
	return ""
}

func (x *stead) secureMagazine(i int, nowMS int64) string {
	q := x.Parts[i].Clip
	if q.Cycle > nowMS || q.Reload > nowMS {
		return "发射或装弹尚未结束"
	}
	if q.Units > 0 {
		if x.Locker[q.Charge] > maxDeposit-q.Units {
			return "公共储罐的该项库存已满"
		}
		x.Locker.add(q.Charge, q.Units)
		if x.Locker.space() > x.room() {
			return "退弹需要腾出公共储罐空间"
		}
	}
	x.Parts[i].Clip = wallMagazine{}
	return ""
}

func (x *stead) stowRounds(i, id int, ms int64) string {
	if i < 0 || i >= len(x.Parts) {
		return "机架内容已变化"
	}
	part := &x.Parts[i]
	a := product(part.Item)
	if !wallRack(a) {
		return "需要城防发射器"
	}
	if part.Clip.Reload > ms || part.Clip.Cycle > ms {
		return "发射或装弹尚未结束"
	}
	if id == 0 {
		if part.Clip.Charge == 0 {
			return "弹仓已空"
		}
		return x.secureMagazine(i, ms)
	}
	if why := x.wallRestriction(a); why != "" {
		return why
	}
	if !part.On || part.Done > ms/1000 {
		return "设备尚未上线"
	}
	cap := wallCapacity(a, product(id))
	if cap == 0 {
		return "弹种和发射器不匹配"
	}
	got := part.Clip.Units
	if part.Clip.Charge != id {
		got = 0
	}
	if cap == got {
		return "弹仓已满"
	}
	n := min(cap-got, x.Locker[id])
	if n < 1 {
		return "公共储罐中没有这种弹药"
	}
	x.Locker.add(id, -n)
	if part.Clip.Charge != id {
		if why := x.secureMagazine(i, ms); why != "" {
			return why
		}
	}
	part.Clip = wallMagazine{Charge: id, Units: got + n, Stamp: x.Rev + 1, Reload: ms + int64(max(1, a.n("reloadMS")))}
	return ""
}

type wallSpec struct {
	Electronic  int     `json:"electronic"`
	ArcStudy    int     `json:"arcStudy"`
	ArcCount    int     `json:"arcCount"`
	ArcRetain   float64 `json:"arcRetain"`
	ArcRig      int     `json:"arcRig,omitempty"`
	FlakReach   float64 `json:"flakReach"`
	FlakCost    float64 `json:"flakCost"`
	Engineering int     `json:"engineering"`
	Energy      int     `json:"energy"`
	Capacity    int     `json:"capacity"`
	Refill      int     `json:"refillMS"`
	Peak        float64 `json:"peak"`
	Flow        float64 `json:"flow"`
	Resolution  int     `json:"resolution"`
	Locks       int     `json:"locks"`
	Distance    int     `json:"distance"`
	Bonus       int     `json:"bonus"`
	Study       int     `json:"study"`
	Gain        float64 `json:"gain"`
	Period      float64 `json:"period"`
}

// Penalise the strongest and weakest effects in each attribute family
// independently. The skill and the base installation role are not modules.
func (x *stead) wallParameters(p *pilot, now int64) wallSpec {
	b := x.model()
	v := wallSpec{Engineering: p.subject(engineeringCourse), Resolution: b.n("radarRes"), Distance: b.n("reach"), Locks: b.n("locks"), Bonus: b.n("fieldBonus"), Study: p.subject(siegeCourse)}
	gun := product(arcUnit)
	v.Electronic = p.subject(signalCourse)
	v.ArcStudy = p.subject(arcCourse)
	v.ArcCount, v.ArcRetain = gun.n("jumpCount"), gun.Stats["retain"]
	v.FlakReach, v.FlakCost = 1, 1
	scanRig, reachRig := 1., 1.
	var damage, fire, locking, reach []float64
	for _, part := range x.Parts {
		if !part.On || part.Done > now {
			continue
		}
		a := product(part.Item)
		if a.Branch == "guard" && a.Role == "amp" && a.Stats["amp"] > 1 && a.Stats["speed"] > 0 {
			damage = append(damage, a.Stats["amp"]-1)
			fire = append(fire, 1-a.Stats["speed"])
		}
		if arcRig(a) {
			// Security scales percentages only. Additional arcs and sensor
			// channels are integer additions and have no security multiplier.
			g := x.regionBonus(a)
			v.ArcRig = a.ID
			v.ArcCount += a.n("jumpExtra")
			v.ArcRetain += a.Stats["retainExtra"] * g
			v.Locks += a.n("lockExtra")
			scanRig += a.Stats["resolutionPct"] * g / 100
			reachRig += a.Stats["lockReachPct"] * g / 100
			v.FlakReach += a.Stats["flakReachPct"] * g / 100
			v.FlakCost += a.Stats["flakCostPct"] * g / 100
		}
		if a.Branch == "sensors" && a.Role == "radar" {
			locking = append(locking, a.Stats["lock"]/100)
			reach = append(reach, a.Stats["target"]/100)
			v.Locks += a.n("extra")
		}
	}
	v.Gain = stacking(damage, 1) * (1 + .02*float64(v.Study))
	v.Period = stacking(fire, -1)
	v.Resolution = int(math.Round(float64(v.Resolution) * scanRig * stacking(locking, 1)))
	v.Distance = int(math.Round(float64(v.Distance) * reachRig * stacking(reach, 1)))
	return v
}
func (v wallSpec) cycle(a *article) int {
	if rippleMount(a) {
		return a.n("cycleMS")
	}
	if signalMount(a) {
		return a.n("cycleMS") + a.n("recastMS")
	}
	if arcGun(a) {
		return a.n("cycleMS") * (100 - 2*v.ArcStudy) / 100
	}
	if engineeringGun(a) {
		return a.n("cycleMS")
	}
	k := v.Period
	if a.Role == "picket" {
		k *= 1 - float64(v.Bonus)/100
	}
	return max(TickMS, int(math.Round(float64(a.n("cycleMS"))*k)))
}
func (v wallSpec) power(b *article) int {
	if !wallStock(b) {
		return 0
	}
	return int(math.Round(4 * v.Gain * b.Stats["band"]))
}
func (x *stead) spendShell(i int, now int64, v wallSpec) string {
	part := &x.Parts[i]
	a := product(part.Item)
	m := &part.Clip
	if !part.On || part.Done > now/1000 {
		return "发射器离线"
	}
	if why := x.wallRestriction(a); why != "" {
		return why
	}
	if m.Cycle > now || m.Reload > now {
		return "发射或装弹尚未结束"
	}
	units := wallCount(a)
	if units > 0 {
		if wallCapacity(a, product(m.Charge)) == 0 || m.Units <= 0 {
			return "弹仓已空"
		}
		if m.Units < units {
			return fmt.Sprintf("本轮需要 %d 发，弹仓仅有 %d 发", units, m.Units)
		}
	}
	cost := v.cost(a)
	if !x.drawStationCell(now, cost) {
		return fmt.Sprintf("建筑电容不足 · 需要 %d GJ", cost)
	}
	m.Units -= units
	m.Cycle = now + int64(v.cycle(a))
	m.Stamp = x.Rev + 1
	return ""
}
func clipChanged(x *stead, c Command) string {
	if c.Slot < 0 || c.Slot >= len(x.Parts) {
		return "机架内容已变化"
	}
	part := x.Parts[c.Slot]
	if c.Item != part.Item || !wallRack(product(c.Item)) || part.Clip.Stamp != c.Price || part.Clip.Units != c.Value || part.Clip.Charge != c.Charge {
		return fmt.Sprintf("第 %d 位弹仓已变化，请重新确认", c.Slot+1)
	}
	return ""
}
