package sim

import (
	"fmt"
	"math"
	"slices"
)

const saltStart = 7112

// Bays stay with hulls (including after a remote clone transfer); fatigue
// belongs to the pilot. Deadlines use wall time so the clocks run offline.
type jumpReserve struct {
	Grace    int64             `json:"arrivalUntil,omitempty"`
	TetherAt int64             `json:"tetherAt,omitempty"`
	Tanks    [hullCount][4]int `json:"tanks,omitzero"`
	Cool     int64             `json:"cool,omitempty"`
	Fatigue  int64             `json:"fatigue,omitempty"`
}

func jumpHull(hull int) bool {
	return hull == 5 || hull == 7 || hull >= legacyShips && hull < hullCount && codex.Hulls[hull].Jump > 0
}
func covertJump(hull int) bool {
	return hull == 7 || hull >= legacyShips && hull < hullCount && codex.Hulls[hull].Line == "BO"
}
func jumpDrive(hull, kind int) [4]float64 {
	if !jumpHull(hull) || kind < 0 || kind > 3 {
		return [4]float64{}
	}
	if hull >= legacyShips {
		h := codex.Hulls[hull]
		factor := 1.
		if h.Line == "JF" {
			factor = .1
		} else if covertJump(hull) {
			factor = .25
		}
		return [4]float64{h.Jump, float64(h.JumpCost), float64(h.Fuel), factor}
	}
	if hull == 5 {
		return harbors.Drives[kind+1]
	}
	return harbors.Drives[0]
}
func saltCapacity(hull int) int {
	return int(jumpDrive(hull, 0)[2]) * 1000 / product(saltStart).Volume
}
func saltCount(c [4]int) int { return c[0] + c[1] + c[2] + c[3] }
func (c *career) validJumps() bool {
	if v := &c.Engine; v.Grace < 0 || v.TetherAt < 0 || v.TetherAt > 1<<52 || v.Grace > 0 && v.TetherAt != v.Grace+tetherAfterJump {
		return false
	}
	if c.Engine.Cool < 0 || c.Engine.Cool > 1<<52 || c.Engine.Fatigue < c.Engine.Cool || c.Engine.Fatigue > 1<<52 {
		return false
	}
	for hull, tank := range c.Engine.Tanks {
		if tank == [4]int{} {
			continue
		}
		if !c.owns(hull) || !jumpHull(hull) {
			return false
		}
		cap := saltCapacity(hull)
		for _, n := range tank {
			if n < 0 || n > cap {
				return false
			}
		}
		if saltCount(tank) > cap {
			return false
		}
	}
	return true
}
func jumpClocks(remaining int64, ly float64) (cool, wear int64) {
	scale := 1 + ly
	cool = min(int64(1800), int64(math.Ceil(max(scale*60, float64(remaining)/10))))
	wear = min(int64(18000), int64(math.Ceil(scale*float64(max(600, remaining)))))
	return
}

type signalLink struct {
	ID     int64   `json:"id"`
	Name   string  `json:"name"`
	Sector int     `json:"sector"`
	Place  string  `json:"place"`
	Model  int     `json:"model"`
	Range  float64 `json:"range"`
	Until  int64   `json:"until,omitempty"`
	Reason string  `json:"reason,omitempty"`
	Cost   [4]int  `json:"cost"`
	Delay  int64   `json:"delay"`
	Wear   int64   `json:"wear"`
}
type beaconDesk struct {
	Tank     [4]int       `json:"tank"`
	Capacity int          `json:"capacity"`
	Charge   int          `json:"charge"`
	Group    bool         `json:"group"`
	Rates    [4]int       `json:"rates"`
	Span     float64      `json:"span"`
	Cool     int64        `json:"cool"`
	Fatigue  int64        `json:"fatigue"`
	Routes   []signalLink `json:"routes,omitempty"`
}

func (p *pilot) signalOptions(group bool) beaconDesk {
	ship := p.Active
	if p.inCapsule() {
		return beaconDesk{Group: group, Cool: p.Engine.Cool, Fatigue: p.Engine.Fatigue}
	}
	c := beaconDesk{Tank: p.Engine.Tanks[ship], Capacity: saltCapacity(ship), Group: group, Cool: p.Engine.Cool, Fatigue: p.Engine.Fatigue}
	if !jumpHull(ship) {
		return c
	}
	c.Span = jumpDrive(ship, 0)[0] * float64(5+p.subject(111)) / 5
	c.Charge = (95*(20-p.subject(109)) + 19) / 20
	for i := range c.Rates {
		c.Rates[i] = int(jumpDrive(ship, i)[1]) * (10 - p.subject(110)) / 10
	}
	return c
}
func (t *workTx) mayLocate(x *stead) bool {
	if x == nil || x.Realm >= SectorCount || x.security() >= .5 || x.received(t.now) || x.expired(t.now) {
		return false
	}
	switch x.model().Role {
	case "flare":
		return x.built(t.now) && slices.Contains(t.party, x.Owner) && slices.Contains(t.party, t.p.ID) && !t.h.Network.muted(t.p.ID, x.Owner) && !t.h.Network.muted(x.Owner, t.p.ID)
	case "beacon":
		return x.permitted(t.h, t.p.ID, "beacon") && t.h.yard(x.ID, t.now).service("beacon", t.now)
	}
	return false
}
func (t *workTx) signalRoute(x *stead, b beaconDesk) signalLink {
	p, z, now := t.p, t.z, t.now
	d := signalLink{ID: x.ID, Name: x.Title, Place: realmName(x.Realm), Sector: x.Realm, Model: x.Item, Until: x.MaxAge}
	if z.separate() {
		d.Reason = "隔离星域无法接入引光信标"
		return d
	}
	d.Range = heliocentric(p.sector, x.Realm).length() / lightYearKM
	for i, v := range b.Rates {
		d.Cost[i] = max(1, int(math.Ceil(d.Range*float64(v))))
	}
	d.Delay, d.Wear = jumpClocks(b.Fatigue-now, d.Range*jumpDrive(p.Active, 0)[3])
	switch {
	case !jumpHull(p.Active):
		d.Reason = "需要装有跳跃引擎的舰船"
	case x.Item == 5012 && !covertJump(p.Active):
		d.Reason = "隐蔽信标仅供特勤战列舰和焚星接入"
	case p.subject(109) == 0:
		d.Reason = "需要跳跃引擎操作 I"
	case p.sector == x.Realm:
		d.Reason = "目的地位于当前星系"
	case d.Range > b.Span:
		d.Reason = "超出跳跃范围"
	case p.Docked:
		d.Reason = "请先离港"
	case p.crossing() || p.receiving() || p.Action == "slip" || p.Action == "spool" || p.SlingMS != 0 || p.GateWait > 0 || sealedWay(z.info.Orbit):
		d.Reason = "请先脱离当前航程或死亡空间"
	case p.practice != nil || p.run != nil || p.launch != nil || p.Manifest != 0 || p.Sealed > 0:
		d.Reason = "合约或计时航程中不能跳跃"
	case p.foldHeld() || p.dockLocked() || p.Law.Weapons > now || p.Law.pending(now):
		d.Reason = "当前交战、追缉或牵制限制跳跃"
	case b.Cool > now:
		d.Reason = "跳跃引擎冷却中"
	case p.Energy < b.Charge:
		d.Reason = "电容不足"
	case len(p.air) > 0 || p.winglets != nil:
		d.Reason = "请召回无人机与舰载机"
	case z.world.sectors[x.Realm].population >= SectorLimit:
		d.Reason = "目的地繁忙"
	}
	if d.Reason == "" {
		for _, f := range z.posts {
			if f.protect > 0 && distance(&p.ship, &f.Entity) <= f.protect {
				d.Reason = "牵滞场内无法跳跃"
				break
			}
		}
	}
	return d
}
func (t *workTx) listBeacons() beaconDesk {
	b := t.p.signalOptions(slices.Contains(t.party, t.p.ID))
	if t.z.separate() {
		return b
	}
	for _, x := range t.h.Yards {
		if t.mayLocate(x) {
			b.Routes = append(b.Routes, t.signalRoute(x, b))
		}
	}
	slices.SortFunc(b.Routes, func(x, y signalLink) int {
		if a := x.Range - y.Range; a < 0 {
			return -1
		} else if a > 0 {
			return 1
		}
		return int(x.ID - y.ID)
	})
	return b
}
func (t *workTx) signalPlan() string {
	p, r, v, q := t.p, t.req, t.item, t.q
	if !jumpHull(p.Active) {
		return "请换乘具备跳跃引擎的舰船"
	}
	if v == nil || v.Role != "isotope" || v.ID < saltStart || v.ID >= saltStart+4 {
		return "请选择跳跃燃料"
	}
	i := v.ID - saltStart
	bay := &p.Engine.Tanks[p.Active]
	b := p.signalOptions(true)
	if r.Action != "yardSignal" {
		if t.local < 0 || r.Count <= 0 {
			return "请在空间站内选择装卸数量"
		}
		n := r.Count
		operation := "注入"
		if r.Action == "yardEmpty" {
			n = -n
			operation = "卸下"
		}
		if n < 0 && bay[i] < -n || n > 0 && saltCount(*bay) > b.Capacity-n {
			return "剩余燃料或舱容不足"
		}
		q.Changes = stockpile{v.ID: -n}
		q.Label = fmt.Sprintf("跳跃燃料舱 · %s%s × %d", operation, v.Name, r.Count)
		t.apply = func(_ *holding) { bay[i] += n; p.dirty() }
		return ""
	}
	x := t.h.Yards[r.Ticket]
	if !t.mayLocate(x) {
		return "信标已失效，或与投放者不在同一舰队"
	}
	d := t.signalRoute(x, b)
	if d.Reason != "" {
		return d.Reason
	}
	units := d.Cost[i]
	if bay[i] < units {
		return fmt.Sprintf("燃料舱还缺 %s × %d", v.Name, units-bay[i])
	}
	q.Scale = x.Rev
	q.Label = "引擎跳跃 · " + d.Place
	q.Warning = fmt.Sprintf("距离 %.3f 光年，消耗 %s × %d 与 %d 点电容。抵达后将产生冷却和疲劳。跳跃保护解除后 30 秒内无法系留，不影响停靠。", d.Range, v.Name, units, b.Charge)
	t.apply = func(_ *holding) {
		bay[i] -= units
		p.Energy -= b.Charge
		p.Engine.Cool = t.now + d.Delay
		p.Engine.Fatigue = t.now + d.Wear
		t.z.world.atBeacon(p, x, t.now)
		p.notice(fmt.Sprintf("引擎跃迁完成 · 冷却 %d 秒", d.Delay))
	}
	return ""
}

// Both a self-powered jump and a fleet portal use this landing geometry.
// Preserve the mobile light's point target and the existing 5 km gap.
func (w *World) atBeacon(p *pilot, x *stead, now int64) {
	radius := 5.
	if x.Item == beaconItem {
		radius += x.rim() + p.ship.rim()
	}
	pad := axis3{x.Pad[0], x.Pad[1], x.Pad[2]}
	w.shiftRealm(p, mouth{x.Realm, x.Way}, radius)
	end := pad.add(p.position())
	if !p.grid.inside(end.x, end.y, end.z) {
		end = pad.add(pad.direction().mul(-radius))
	}
	p.ship.X, p.ship.Y, p.ship.Z = end.x, end.y, end.z
	p.clearSavedFix()
	p.grid.syncPost(x, now)
	p.guardJump(now)
}
