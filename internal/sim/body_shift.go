package sim

import (
	"fmt"
	"slices"
)

// A clone transfer changes grid membership. The committing command holds
// World.mu exclusively before it enters the ordinary signed workshop path.
// A vessel always has a berth. The jump never carries the departing ship,
// a sealed manifest, parked craft, rig, or hold across a region.
func (t *workTx) remoteClone(a *faculty, i int) string {
	p, q, r := t.p, t.q, t.req
	target := a.Clones[i].Port
	if a.Cooldown > t.now {
		return fmt.Sprintf("远程转存仍需等待 %d 秒", a.Cooldown-t.now)
	}
	if target == t.local || !validPort(target) {
		return "请重新选择远端克隆"
	}
	if p.loaded() != 0 || p.Manifest != 0 || p.Sealed != 0 {
		return "跨站转存前请清空随船货舱并交付托运物品"
	}
	if p.Law.Weapons > t.now || p.PendingTrace > t.now || p.Law.Criminal > t.now {
		return "请先等待交战和追踪计时结束"
	}
	root := &t.z.world.sectors[target%SectorCount]
	if target%SectorCount != p.sector && root.population >= SectorLimit {
		return "目的地星系繁忙"
	}
	change := -1
	for j := 0; j < hullCount; j++ {
		if p.owns(j) && p.Active != j && p.Berths[j] == target+1 {
			change = j
			break
		}
	}
	purchase := false
	if change < 0 {
		if r.Mode != "purchase" {
			return "目的港没有已停泊的自有舰，可另付 CR 购舰"
		}
		if r.Slot == 7 && shelterAddress(target) {
			return "沉舟海不接纳旗舰"
		}
		if r.Slot <= 0 || r.Slot >= hullCount || p.owns(r.Slot) || p.building("ship", r.Slot) {
			return "请购买尚未持有且不在建的舰船"
		}
		if why := berthRule(r.Slot, target); why != "" {
			return why
		}
		change = r.Slot
		purchase = true
		q.Charge = codex.Hulls[change].Price
	}
	a.Implants, a.Clones[i].Implants = a.Clones[i].Implants, a.Implants
	a.Clones[i].Port = t.local
	a.Doses = slices.DeleteFunc(a.Doses, func(d activeDose) bool { return product(d.Item).n("travels") == 0 })
	if why := p.checkBrains(a); why != "" {
		return why
	}
	q.Wait = (24 - p.subject(66)) * 3600
	a.Cooldown = t.now + int64(q.Wait)
	q.Label = "转存至 " + whereShip(target)
	q.Warning = "舰船留在原站，临时增效结束，学习加速剂随意识转移。到达后换乘 " + codex.Hulls[change].Name
	if purchase {
		q.Warning += "（含新舰采购）"
	}
	q.Scale = target
	t.apply = func(_ *holding) {
		if purchase {
			p.deliverHull(change)
			p.progress("commission", 1)
		}
		p.parkHull(p.Active, change)
		p.Active = change
		if v, ok := parseEquipment(p.Equipment.Ships[change]); ok {
			p.Fit = v.Core
		}
		if root.objects == nil {
			root.init()
		}
		to := root.arrival(target / SectorCount)
		p.grid.remove(p)
		p.survey = nil
		to.add(p)
		p.installFaculty(a)
		to.dock(p)
		p.beginHandover("clone")
		p.dirty()
	}
	return ""
}
func (w *World) takeBridge(p *pilot, h *clearingHouse, c Command, now int64) string {
	id := c.Ref
	x := h.yard(id, now)
	if x != nil && x.Item == relayItem {
		return w.takeRelay(p, h, x, c, now)
	}
	if x == nil || !x.service("passage", now) || !x.inRange(p.grid, p, 2.5) || !x.permitted(h, p.ID, "passage") {
		return "请接近已获准使用的中继跃桥至 2,500 m"
	}
	y := h.yard(x.Bridge, now)
	if y == nil || !y.starbase() || y.Bridge != id || !y.service("passage", now) || !y.permitted(h, p.ID, "passage") {
		return "对侧跃桥不可用"
	}
	if p.grid.held(p, "jump", now) || w.sectors[hostStar(y.Realm)].population >= SectorLimit {
		return "暂时不能进入对侧航区"
	}
	cost := max(1, (p.launchMass()+9999999)/10000000)
	if x.Fuel < cost {
		return "跃桥的储备燃料不足"
	}
	copy := x.clone()
	copy.burnBlocks(cost)
	h.publishYard(copy)
	w.shiftRealm(p, mouth{y.Realm, y.Way}, 3)
	p.beginHandover("bridge")
	p.notice("中继完成 · " + realmName(y.Realm))
	return ""
}
