package sim

import (
	"fmt"
	"maps"
	"math"
	"slices"
)

func vatSlots(hull int) int {
	if hull < legacyShips || hull >= hullCount {
		return 0
	}
	return harbors.Systems.Cells[hull-legacyShips][11]
}
func (x bodyDouble) validMobile() bool {
	if x.Mobile == "" {
		return x.Vessel == 0
	}
	return x.Site > 0 && len(x.Mobile) <= 160 && vatSlots(x.Vessel) > 0 && x.Port == 0 && x.Implants == ([10]int{})
}
func (c *career) validVats() bool {
	for hull, bay := range c.Vats {
		if len(bay) == 0 || len(bay) > vatSlots(hull) || !c.owns(hull) {
			return false
		}
		for guest, id := range bay {
			if guest == "" || len(guest) > 160 || id < 1 || id >= 1<<52 {
				return false
			}
		}
	}
	return true
}
func (c *career) forgetVat(hull int) {
	c.Vats = maps.Clone(c.Vats)
	delete(c.Vats, hull)
}
func (p *pilot) changeSeat(guest string, id int64) {
	p.assignSeat(p.Active, guest, id)
}
func (p *pilot) assignSeat(hull int, guest string, id int64) {
	bay := maps.Clone(p.Vats[hull])
	if bay == nil {
		bay = map[string]int64{}
	}
	if id == 0 {
		delete(bay, guest)
	} else {
		bay[guest] = id
	}
	p.forgetVat(hull)
	if len(bay) > 0 {
		if p.Vats == nil {
			p.Vats = map[int]map[string]int64{}
		}
		p.Vats[hull] = bay
	}
	p.dirty()
}

// A cabin is identified by a ledger ticket, never by an array index.
// Only a signed retirement runs this. A stale or revoked reservation
// cannot evict a replacement on the same ship. Retire and join take
// World.mu exclusively, then the ledger, as does inter-grid travel.
func (t *workTx) retireMobile(b bodyDouble) {
	if host := t.z.world.registry[b.Mobile]; host != nil {
		if host.Vats[b.Vessel][t.p.ID] == b.Site {
			host.assignSeat(b.Vessel, t.p.ID, 0)
			host.notice("移动克隆席位已释放 · " + t.p.ship.Name)
		}
		return
	}
	if b.Site <= 0 || b.Site > t.h.Serial || t.h.names[b.Mobile] == "" || b.Mobile == t.p.ID {
		return
	}
	box := t.h.Markets.account(b.Mobile)
	if box.Vacated == nil {
		box.Vacated = make(map[int64]string)
	}
	box.Vacated[b.Site] = t.p.ID
}

// A pilot leaving the game saves a personal checkpoint. Deliver any
// subsequent cancellations before publishing their ship on login.
func (h *clearingHouse) collectVacancies(host *pilot) {
	box := h.Markets.Investors[host.ID]
	if box == nil || len(box.Vacated) == 0 {
		return
	}
	for hull, bay := range host.Vats {
		for guest, ticket := range bay {
			if box.Vacated[ticket] == guest {
				host.assignSeat(hull, guest, 0)
			}
		}
	}
	h.Markets.account(host.ID).Vacated = nil
}
func (p *pilot) mobileSeat(guest *pilot) int {
	ticket := p.Vats[p.Active][guest.ID]
	if ticket == 0 || guest.Institute == nil {
		return 0
	}
	for _, k := range guest.Institute.Clones {
		if k.Mobile == p.ID && k.Vessel == p.Active && k.Site == ticket {
			return k.ID
		}
	}
	return 0
}
func (p *pilot) cloneRelease(guest *pilot) (axis3, bool) {
	f := freeFlight{p.grid.solid(), portLibrary().radius[capsuleClass] + hullPadding, p.grid.limitKM()}
	for i := range 96 {
		dz := 1 - 2*(float64(i)+.5)/96
		radius := math.Sqrt(1 - dz*dz)
		angle := float64(i) * 2.399963229728653
		v := axis3{radius * math.Cos(angle), radius * math.Sin(angle), dz}
		at := p.position().add(v.mul(2.5 + guest.ship.rim() + p.ship.rim()))
		if f.holds(at) && !f.body.occupied(at, f.radius) {
			return at, true
		}
	}
	return axis3{}, false
}

func (t *workTx) jumpToBay(c Command) string {
	z, p, now := t.z, t.p, t.now
	q := z.world.registry[c.Target]
	if c.Mode == "release" {
		if p.Vats[p.Active][c.Target] == 0 || p.liveDevice("cloneLine") == nil || p.liveDevice("cloneLine").Key != c.RunID {
			return "当前克隆席位已变化"
		}
		p.changeSeat(c.Target, 0)
		p.notice("移动克隆席位已关闭")
		if q != nil {
			q.notice("移动克隆席位已关闭，可在克隆中心注销空白躯体")
		}
		return ""
	}
	if !p.permitsRide(q, t.party) || q.systems == nil || q.Docked || q.crossing() || q.veiled() || q.grid.separate() {
		return "需要同舰队在线并启动移动克隆舱"
	}
	r := q.liveDevice("cloneLine")
	if r == nil || r.Key != c.RunID || c.Slot != r.Slot || q.systemAt(c.Slot) != product(r.ID) {
		return "请刷新移动克隆舱的轮次"
	}
	if p.TransferUntil > now {
		return fmt.Sprintf("换乘冷却剩余 %d 秒", p.TransferUntil-now)
	}
	if p.Law.Weapons > now || p.Law.Criminal > now || p.PendingTrace > now || p.foldHeld() || p.dockLocked() {
		return "请先结束战斗、追缉或跃迁限制"
	}
	a := p.academyCopy(now)
	switch c.Mode {
	case "install":
		if p.Docked || p.grid != q.grid || p.crossing() || p.Action == "slip" || p.Action == "spool" || p.masked() || distance(&p.ship, &q.ship) > 5 {
			return "请在同一航区靠近克隆母舰至 5 km 内"
		}
		if p.subject(65) == 0 || len(a.Clones) >= p.subject(65)+p.subject(103) || a.Serial >= 1<<30 {
			return "意识转存技能或备用克隆上限不足"
		}
		if q.mobileSeat(p) > 0 {
			return "此舰上已有你的克隆"
		}
		bay := q.Vats[q.Active]
		if len(bay) >= q.cell(11) && bay[p.ID] == 0 {
			return "克隆母舰没有空余席位"
		}
		if t.h.Serial >= 1<<52-1 {
			return "无法分配席位号"
		}
		a.Serial++
		ticket := t.h.next()
		a.Clones = append(a.Clones, bodyDouble{ID: a.Serial, Mobile: q.ID, Vessel: q.Active, Site: ticket})
		q.changeSeat(p.ID, ticket)
		p.installFaculty(a)
		p.dirty()
		q.notice(p.ship.Name + " 已在本舰登记空白克隆")
		p.notice("备用克隆已登记 · " + q.ship.Name)
		return ""
	case "transfer":
		if !p.Docked || !p.inCapsule() || p.Citadel != 0 || !validPort(p.berth()) || p.loaded() != 0 || p.Sealed != 0 || p.Manifest != 0 || p.PodDeadline != 0 {
			return "请先停靠空间站、安全离舰并结清托运"
		}
		if a.Cooldown > now {
			return fmt.Sprintf("转存冷却还需 %d 秒", a.Cooldown-now)
		}
		id := q.mobileSeat(p)
		if id <= 0 || c.Pulse != id {
			return "转存席位已变更或随舰体损失，请核对克隆中心"
		}
		if q.sector != p.sector && z.world.sectors[q.sector].population >= SectorLimit {
			return "目的地繁忙"
		}
		at, ok := q.cloneRelease(p)
		if !ok {
			return "母舰附近没有安全的太空舱投放位"
		}
		index := slices.IndexFunc(a.Clones, func(b bodyDouble) bool { return b.ID == id })
		a.Clones[index] = bodyDouble{ID: id, Port: p.berth(), Implants: a.Implants}
		a.Implants = [10]int{}
		a.Doses = slices.DeleteFunc(a.Doses, func(d activeDose) bool { return product(d.Item).n("travels") == 0 })
		if why := p.checkBrains(a); why != "" {
			return why
		}
		a.Cooldown = now + int64(24-p.subject(66))*3600
		q.changeSeat(p.ID, 0)
		p.installFaculty(a)
		p.Docked = false
		p.DockName = ""
		p.Citadel = 0
		p.TransferUntil = now + capsuleTransferSeconds
		z.world.placeInRealm(p, mouth{q.grid.realm(), q.grid.info.Orbit}, at)
		p.clearSavedFix()
		p.guardJump(now)
		p.notice("转存完成 · 原躯体和植入体保留在空间站")
		q.notice(p.ship.Name + " 的太空舱已抵达")
		return ""
	}
	return "请选择登记或转存"
}
