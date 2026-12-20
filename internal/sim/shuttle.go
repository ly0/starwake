package sim

// Boarding is committed at the end of the scheduled trip, under the world
// membership lock. Until then both ships remain in their original custody.
// A disconnect or aborted transfer cannot strand the pilot between grids.
type passengerTrip struct {
	OriginQuay int64  `json:"originQuay,omitempty"`
	Hull       int    `json:"hull"`
	Port       int    `json:"port"`
	From       int    `json:"from"`
	Quay       int64  `json:"quay,omitempty"`
	Name       string `json:"name"`
	PodOnly    bool   `json:"podOnly,omitempty"`
	Source     int    `json:"-"` // Active vehicle when the pilot confirmed the itinerary.
	Ticks      int    `json:"ticks"`
	Total      int    `json:"total"`
}

func (p *pilot) passengerClear(t passengerTrip, now int64) (*stead, string) {
	if !p.Docked || t.Source != p.Active || t.From != p.berth() || p.grid.separate() || t.Hull < 0 || t.Hull >= hullCount || p.Active == t.Hull || !p.owns(t.Hull) || t.OriginQuay != p.Citadel || (t.Port == t.From && (t.Quay == t.OriginQuay || t.Quay == 0 || t.OriginQuay == 0)) || !validShipBerth(t.Port+1, t.Quay) || t.Port < 0 || t.Port%SectorCount != p.sector || p.Berths[t.Hull] != t.Port+1 || p.Quays[t.Hull] != t.Quay {
		return nil, "请重新选择同星系的自有舰船，核对出发港和目的港"
	}
	if p.Citadel == 0 && t.Quay == 0 || shelterAddress(t.Port) {
		return nil, "该航线没有城塞客运服务"
	}
	if p.loaded() != 0 || p.Manifest != 0 || p.Sealed != 0 || p.ship.Units != 0 || p.Task.Units != 0 || p.Rescue.Mask != 0 || len(p.Truss) > 0 {
		return nil, "客运只载驾驶员，请先清空货舱、交付托运和任务物品、移交获救人员"
	}
	if p.Law.Weapons > now || p.PendingTrace > now || p.Law.Criminal > now {
		return nil, "交战或追踪期间无法乘坐客运班次"
	}
	if t.Quay == 0 {
		return nil, ""
	}
	h := &p.grid.world.hub
	h.Lock()
	defer h.Unlock()
	x := h.yard(t.Quay, now)
	// The ship stays at its original quay. A passenger can collect a
	// finished ship at a one-way factory berth without flying that ship in.
	vehicle := t.Hull
	if x.factoryLaunch(t.Hull) && capitalEntry(t.Hull, p.sector) == "" {
		vehicle = capsuleClass
	}
	if why := x.admitHull(h, p, vehicle, now); why != "" {
		return nil, why
	}
	if !x.matchesBerth(p.sector, t.Port/SectorCount, now) {
		return nil, "目的城塞已撤离"
	}
	return x, ""
}
func (p *pilot) requestShuttle(c Command, now int64) {
	if c.Op == "shuttle" && c.Mode == "cancel" {
		if p.Shuttle.Total > 0 {
			p.Shuttle = passengerTrip{}
			p.dirty()
			p.notice("已取消行程，你和舰船仍在出发港")
		}
		return
	}
	// Use a distinct command for an explicit arrival choice. A pre-153 server
	// interprets any non-cancel "shuttle" as a request to board the ship.
	// Older clients sent an empty mode for their single "换乘" action.
	if c.Op == "passenger" && (c.Mode != "pod" && c.Mode != "board" || c.Slot != p.Active+1) || c.Op == "shuttle" && c.Mode != "" {
		p.notice("载具或到站选择已变化，请重新核对行程")
		return
	}
	t := passengerTrip{OriginQuay: p.Citadel, Hull: c.Item, Port: c.Value, Quay: c.Ref, From: c.Origin - 1, PodOnly: c.Mode == "pod", Source: p.Active}
	if t.From == t.Port && (c.Op != "passenger" || c.Trade != p.Citadel || c.Trade <= 0) {
		p.notice("请重新核对同航区客运的出发港与到达港")
		return
	}
	x, why := p.passengerClear(t, now)
	if why != "" {
		p.notice(why)
		return
	}
	t.Name = whereShip(t.Port)
	if x != nil {
		t.Name = x.Title
	}
	t.Total = timetableTicks(p.sector, p.grid.info.Orbit, t.Port/SectorCount, 0) + spoolTicks
	if t.Port == t.From {
		t.Total = driveTicks(x.plotCenter().sub(p.position()).length()/kmAU, 0) + spoolTicks
	}
	t.Ticks = t.Total
	p.Shuttle = t
	p.dirty()
	arrival := "到站登上自有舰「" + codex.Hulls[t.Hull].Name + "」"
	if t.PodOnly {
		arrival = "仅到站 · 保持太空舱状态"
	}
	p.notice("已出发 · " + t.Name + " · " + arrival)
}
func (w *World) completeShuttle(p *pilot) bool {
	t := p.Shuttle
	if t.Total == 0 || t.Ticks != 0 {
		return false
	}
	p.Shuttle = passengerTrip{}
	p.dirty()
	x, why := p.passengerClear(t, w.now())
	if why != "" {
		p.notice(why)
		return true
	}
	to := w.sectors[p.sector].arrival(t.Port / SectorCount)
	if x == nil && to.port.Kind != "station" {
		p.notice("客运目的港已变更")
		return true
	}
	// t.Hull identifies a ship already owned at the destination. Never
	// deliver, purchase or move it when the pilot selects passenger only.
	next := t.Hull
	if t.PodOnly {
		next = capsuleClass
		if !p.inCapsule() {
			p.LastShip = p.Active + 1
			p.practice = nil
		}
	}
	if p.inCapsule() != t.PodOnly {
		p.TransferUntil = w.now() + capsuleTransferSeconds
	}
	originName := p.DockName
	p.parkHull(p.Active, next)
	p.Active = next
	if !p.inCapsule() {
		if v, ok := parseEquipment(p.Equipment.Ships[next]); ok {
			p.Fit = v.Core
		}
	}
	// The last departure can retire a sleeping grid. A local passenger
	// must retain membership, the tick source and all checkpoint slots.
	if to != p.grid {
		p.grid.remove(p)
		to.add(p)
	}
	p.setStats()
	to.dock(p)
	if x != nil {
		to.syncPost(x, w.now())
		p.occupyCitadel(x)
		t.Name = x.Title
	}
	to.visibilityChanged, to.fresh = true, true
	p.logPassenger(t, originName, w.sampled)
	if t.PodOnly {
		p.notice("已到达 " + t.Name + " · 当前为太空舱，未登舰")
	} else {
		p.collectBerthCargo(0)
		p.notice("已到达 " + t.Name + " · 已登上本港自有舰「" + codex.Hulls[t.Hull].Name + "」")
	}
	return true
}
func (p *pilot) occupyCitadel(x *stead) {
	p.Citadel, p.DockName = x.ID, x.Title
	p.ship.X, p.ship.Y, p.ship.Z = x.Pad[0], x.Pad[1], x.Pad[2]
}
