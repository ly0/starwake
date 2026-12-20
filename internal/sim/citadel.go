package sim

import (
	"fmt"
	"math"
	"slices"
	"strings"
)

// A hangar and a station market are different services. A dynamic port
// must never validate as the NPC port which hosts its sector.
// Refineries can use a dedicated moon orbit. Reject control tower
// orbits and non-station coordinates even when the port number is valid.
func dockGrid(way int) bool {
	if farKind(way) == mooringArc {
		_, _, tower := arcBody(way)
		return !tower
	}
	return farKind(way) == moored
}

func citadelPort(port int) bool {
	way := port / SectorCount
	return port >= 0 && dockGrid(way) && !uncharted(way) && farStage(way) == 0 && validPosition(port%SectorCount, way)
}
func validShipBerth(where int, key int64) bool {
	if key == 0 {
		return where == 0 || where > 0 && validPort(where-1)
	}
	return key > 0 && key <= 1<<52 && where > 0 && citadelPort(where-1)
}
func (x *stead) citadelSize() int {
	if x == nil || x.Indoor || !validSector(x.Realm) || !citadelPort(x.Realm+x.Way*SectorCount) {
		return 0
	}
	v := x.model()
	if v == nil || !x.fixed() || v.Group != "base" || (v.Role != "haven" && v.Role != "works" && v.Role != "foundry") || (farKind(x.Way) == mooringArc && (!x.refinery() || !x.accurateOrbit())) {
		return 0
	}
	if n := v.n("size"); n >= 2 && n <= 4 {
		return n
	}
	return 0
}
func (x *stead) xlCitadel() bool { return x.citadelSize() == 4 && x.model().Role == "haven" }

func (x *stead) harborName() string {
	if x != nil && x.model() != nil {
		switch x.model().Role {
		case "works":
			return "工程坞"
		case "foundry":
			return "精炼厂"
		case "haven":
			return "城塞"
		}
	}
	return "设施"
}

func capitalIndustry(i int) bool {
	return capital(i) && strings.HasPrefix(codex.Hulls[i].Code, "CI-")
}

// Builders may deliver a hull which is larger than the inbound aperture.
// Only custody of an existing hull at this exact berth can use this rule.
// It never grants tether, inbound clearance, or a shipyard purchase.
func (x *stead) factoryLaunch(hull int) bool {
	n := x.citadelSize()
	return n >= 3 && x.model().Role == "works" && capital(hull) && (n == 4) == supercapital(hull)
}

func (x *stead) hangarRule(hull int) string {
	size := x.citadelSize()
	if size == 0 {
		return "请选择有舰船泊位的设施"
	}
	if why := capitalEntry(hull, x.Realm); why != "" {
		return why
	}
	if !capital(hull) {
		return ""
	}
	if x.xlCitadel() {
		return ""
	}
	if x.factoryLaunch(hull) {
		if supercapital(hull) {
			return "XL 工程坞可交付超级旗舰，出港后只能停靠获准的 XL 城塞"
		}
		return "L 工程坞可交付旗舰，出港后不能返泊"
	}
	if supercapital(hull) {
		return "泰坦和超级航母只能停靠 XL 城塞"
	}
	switch x.model().Role {
	case "foundry":
		if size == 3 && capitalIndustry(hull) {
			return ""
		}
		if size == 3 {
			return "L 精炼厂的旗舰泊位仅接纳工业旗舰"
		}
		return "中型精炼厂没有旗舰泊位"
	case "works":
		if size == 4 {
			return ""
		}
		return "中型工程坞没有旗舰泊位"
	}
	if size < 3 {
		return "中型城塞没有旗舰泊位，请选择 L 或 XL 城塞"
	}
	return ""
}
func (x *stead) matchesBerth(system, way int, now int64) bool {
	return x.citadelSize() != 0 && x.Realm == system && x.Way == way && !x.received(now) && !x.expired(now)
}

// The hangar is integral to the structure. Losing fuel powers down the
// fitted services, and does not revoke the owner's access to stored hulls.
func (x *stead) berthAccess(h *clearingHouse, p *pilot, now int64) string {
	return x.admitHull(h, p, p.Active, now)
}
func (x *stead) admitHull(h *clearingHouse, p *pilot, hull int, now int64) string {
	switch {
	case x.citadelSize() == 0:
		return "请选择有舰船泊位的设施"
	case x.Realm != p.sector:
		return "请先前往" + x.harborName() + "所在星系"
	case !x.allows(h, p.ID):
		return "没有这座" + x.harborName() + "的停靠权限"
	case !x.built(now) || x.Retirement > 0 || x.expired(now):
		return x.harborName() + "暂不接收舰船 · " + x.phase(now)
	}
	return x.hangarRule(hull)
}

type citadelCard struct {
	Pad        [3]float64 `json:"pad,omitzero"`
	Face       heading    `json:"face,omitzero"`
	Variant    int        `json:"variant"`
	RimM       int        `json:"rimM"`
	Size       int        `json:"size"`
	Restricted bool       `json:"restricted,omitempty"`
	DockIssue  string     `json:"dockIssue,omitempty"`
	Affiliated bool       `json:"affiliated,omitempty"`
	Banner     string     `json:"banner,omitempty"`
	ID         int64      `json:"id"`
	Port       int        `json:"port"`
	Name       string     `json:"name"`
	Status     string     `json:"status"`
	Owner      bool       `json:"owner,omitempty"`
	Reason     string     `json:"reason,omitempty"`
	Supply     bool       `json:"supply,omitempty"`
	Hours      int        `json:"hours,omitempty"`
}

func (z *sector) citadelCards(p *pilot, now int64) (cards []citadelCard) {
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	for _, site := range h.Yards {
		if site.citadelSize() == 0 || site.received(now) || site.expired(now) {
			continue
		}
		owner := site.management(h, p.ID)
		allowed := site.allows(h, p.ID)
		visible := site.Realm == z.realm() && (allowed || site.Way == z.info.Orbit)
		if !owner && !visible && site.ID != p.Citadel && !slices.Contains(p.Quays[:], site.ID) {
			continue
		}
		x := h.yard(site.ID, now)
		// A shuttle carries only the pilot. A parked frigate can be picked up
		// at an M berth even when the launch port holds the pilot's Titan.
		card := citadelCard{Pad: x.Pad, Face: x.installedFace(), ID: x.ID, Variant: x.Item, RimM: int(x.rim() * 1000), Port: x.Realm + x.Way*SectorCount, Name: x.Title, Status: x.phase(now), Owner: owner, Supply: x.has("exchange", now),
			Size: x.citadelSize(), Restricted: !allowed, Reason: x.admitHull(h, p, 0, now), DockIssue: x.hangarRule(p.Active)}
		if g := h.Network.Charters[x.Corporation]; g != nil {
			card.Affiliated = g.Members[p.ID] > 0
			card.Banner = "[" + g.Tag + "] " + g.Name
		}
		if n := x.rate(); owner && n > 0 && x.PaidTo > now {
			card.Hours = x.Fuel/n + int((x.PaidTo-now+3599)/3600)
		}
		cards = append(cards, card)
	}
	slices.SortFunc(cards, func(a, b citadelCard) int { return int(a.ID - b.ID) })
	return
}

func (p *pilot) purchaseBerth(hull int, now int64) string {
	if p.Citadel == 0 {
		return berthRule(hull, p.berth())
	}
	h := &p.grid.world.hub
	h.Lock()
	defer h.Unlock()
	x := h.yard(p.Citadel, now)
	if why := x.berthAccess(h, p, now); why != "" {
		return why
	}
	if x.Way != p.grid.info.Orbit || !x.has("exchange", now) {
		return "设施交易服务离线，暂不供应新舰"
	}
	return x.hangarRule(hull)
}

// Select the current hangar first, then an accessible personal or corporate site.
// A blind shortcut never chooses a stranger's publicly accessible citadel.
func (z *sector) selectCitadel(p *pilot, ref, now int64) (*stead, string) {
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	if ref == 0 {
		ref = h.nearestPort(z, p, now)
		if ref == 0 {
			return nil, "本星系没有可接纳本舰的自有或军团泊位，请在远港设施选择获准的泊位"
		}
	}
	x := h.yard(ref, now)
	if why := x.berthAccess(h, p, now); why != "" {
		return nil, why
	}
	if x.Realm != z.realm() {
		return nil, "当前空间不可抵达该泊位"
	}
	return x, ""
}

func (z *sector) requestCitadel(p *pilot, c Command) {
	if c.Mode == "citadel" && (c.Ref < 1 || c.Origin != z.info.ID+1 || c.Item != z.info.Orbit) {
		p.notice("航区或目标城塞已变更，请重新选择")
		return
	}
	now := z.world.now()
	x, why := z.selectCitadel(p, c.Ref, now)
	if why != "" {
		p.notice(why)
		return
	}
	if x.Way == z.info.Orbit {
		if x.distance(z, p) >= slipMinKM {
			a := z.syncPost(x, now)
			z.slipAndDock(p, &a.Entity, x.ID, now)
			return
		}
		z.beginCitadel(p, x.ID, now)
		return
	}
	if !z.routeSignal(p, x.Way, 0) {
		return
	}
	z.citadelInbound(p, x, true)
	p.voyage.After, p.voyage.Citadel = "citadel", x.ID
	z.aimDeparture(p, 0)
	p.notice("折航并停靠 · " + x.Title + " · 出跃迁后按实际落点接近泊位")
}
func (z *sector) beginCitadel(p *pilot, id, now int64) {
	if id <= 0 || z.held(p, "dock", now) {
		return
	}
	if z.insideNet(p, now) {
		p.notice("牵滞场内无法停靠军团建筑")
		return
	}
	x, why := z.selectCitadel(p, id, now)
	if why != "" {
		p.notice(why)
		return
	}
	if x.Way != z.info.Orbit {
		p.notice("城塞已迁离当前航区")
		return
	}
	e := z.syncPost(x, now)
	p.unmoor()
	p.holdFire()
	z.requestBerth(p, &e.Entity)
}

// The docking ring is measured surface to surface in kilometres.
// Recheck during flight, too: a denied approach must stop steering now,
// not once the pilot has finished flying up to a hostile structure.
const citadelCaptureKM = 1.

func insideCitadelRing(km float64) bool { return km <= citadelCaptureKM+1e-8 }

func (z *sector) controlTower(p *pilot, e *Entity) *stead {
	a := z.postFor(e.ID)
	if a == nil {
		p.stop()
		p.notice("城塞泊位已撤离")
		return nil
	}
	x, why := z.selectCitadel(p, a.id, z.world.now())
	if why != "" || x.Way != z.info.Orbit {
		if why == "" {
			why = "城塞位置已变更"
		}
		p.stop()
		p.notice(why)
		return nil
	}
	return x
}
func (z *sector) captureCitadel(p *pilot, e *Entity) {
	if distance(&p.ship, e) > citadelCaptureKM+1e-7 {
		p.stop()
		p.notice("未到达城塞泊位")
		return
	}
	// Admission is decided again at capture. The owner may have withdrawn
	// an invitation during an alignment, a crossing or the final approach.
	x := z.controlTower(p, e)
	if x == nil {
		return
	}
	z.berthShip(p, e)
	p.occupyCitadel(x)
	p.progress("dock", 1)
	p.dirty()
	p.notice("已停靠 " + x.Title + " · " + [5]string{"", "", "M", "L", "XL"}[x.citadelSize()] + " " + x.harborName())
}
func (z *sector) postFor(key string) *yardActor {
	if !strings.HasPrefix(key, "yard-") {
		return nil
	}
	for _, a := range z.posts {
		if a.ID == key {
			return a
		}
	}
	return nil
}

func (x *stead) apronMark(p *pilot) *bookmark {
	pt := x.apronPoint(p, nil)
	return &bookmark{x.Way, p.sector, x.Title, pt.x, pt.y, pt.z}
}

// Start with the same radial offset as arrival. As ships undock into an
// occupied approach, search a series of shells in deterministic order.
func (x *stead) apronPoint(p *pilot, z *sector) axis3 {
	if exit, ok := releasePier(z, p, x.Item, x.installedFace(), x.plotCenter(), x.rim(), x.Way); ok {
		return exit.spot
	}
	return x.spareApron(p, z)
}

// Last-resort clearance for a saturated or retired installation.
func (x *stead) spareApron(p *pilot, z *sector) axis3 {
	center := axis3{x.Pad[0], x.Pad[1], x.Pad[2]}
	radius := x.rim() + approachRadius(&p.ship) + .54
	seed := int(pilotPhase(p.ID)) % len(mooringDirections)
	for k := 0; k < 16; k++ {
	trial:
		for i := range mooringDirections {
			dir := mooringDirections[(seed+i)%len(mooringDirections)]
			pt := center.add(dir.mul(radius))
			if !fitsChart(p.sector, x.Way, pt.x, pt.y, pt.z) {
				continue
			}
			if z != nil {
				for _, q := range z.pilots {
					if q != p && !q.Docked && !q.crossing() && q.position().sub(pt).length() < clearance(&p.ship, &q.ship, .12) {
						continue trial
					}
				}
			}
			return pt
		}
		radius += max(1., 2*approachRadius(&p.ship)+.35)
	}
	return center.add(axis3{radius, 0, 0})
}

func (z *sector) localCitadel() bool {
	if !dockGrid(z.info.Orbit) {
		return false
	}
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	for _, x := range h.Yards {
		if x.matchesBerth(z.info.ID, z.info.Orbit, z.world.now()) {
			return true
		}
	}
	return false
}
func (z *sector) launchCitadel(p *pilot) {
	z.leaveDeck(p)
	h := &z.world.hub
	h.Lock()
	x := h.Yards[p.Citadel]
	h.Unlock()
	p.Citadel, p.DockName = 0, ""
	if x != nil && x.matchesBerth(p.sector, z.info.Orbit, z.world.now()) {
		exit, ok := releasePier(z, p, x.Item, x.installedFace(), x.plotCenter(), x.rim(), x.Way)
		pt := exit.spot
		if ok {
			p.face = exit.reading.Out
			p.notice(fmt.Sprintf("已离开 %s · %02d 号港道 · 方位 %03d°", x.Title, exit.reading.Berth, int(math.Round(float64(exit.reading.Out[0])/100))%360))
		} else {
			pt = x.spareApron(p, z)
			p.face = p.face.turned(pt.sub(x.plotCenter()).direction())
			p.notice("已离开 " + x.Title + " · 备用外泊位")
		}
		p.ship.X, p.ship.Y, p.ship.Z = pt.x, pt.y, pt.z
	} else {
		p.notice("城塞已撤离，已进入外部航区")
	}
	p.dirty()
}

// Decommissioning or destruction triggers the same local asset custody
// whether the pilot was in space, docked, or logged off. Do not treat
// temporary loss of power or a change in access as destruction.
func (p *pilot) secureQuays(h *clearingHouse, now int64) {
	moved := h.rescueBerthCargo(p, now)
	for i, key := range p.Quays {
		if key == 0 {
			continue
		}
		port := p.Berths[i] - 1
		if !h.Yards[key].matchesBerth(port%SectorCount, port/SectorCount, now) {
			p.Berths[i], p.Quays[i] = port%SectorCount+1, 0
			moved = true
		}
	}
	for i, k := range p.Lockers {
		if k.Quay != 0 && !h.Yards[k.Quay].matchesBerth(k.Port%SectorCount, k.Port/SectorCount, now) {
			p.Lockers[i].Port, p.Lockers[i].Quay = k.Port%SectorCount, 0
			moved = true
		}
	}
	if moved {
		p.dirty()
		p.notice("原城塞已撤离，留存舰船由当地主站临时托管")
	}
}
func (w *World) restoreCitadels(p *pilot, s *profile) {
	h := &w.hub
	h.Lock()
	defer h.Unlock()
	now := w.now()
	p.secureQuays(h, now)
	if s.Citadel == 0 {
		return
	}
	x := h.Yards[s.Citadel]
	if x.matchesBerth(s.Sector, s.Orbit, now) {
		p.Citadel, p.DockName = x.ID, x.Title
		return
	}
	s.Citadel, s.Orbit, s.Z = 0, 0, 0
	p.notice("原城塞已撤离，舰船转入当地主站临时托管")
}
func (z *sector) resumeCitadel(p *pilot) {
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	x := h.yard(p.Citadel, z.world.now())
	z.syncPost(x, z.world.now())
	p.ship.X, p.ship.Y, p.ship.Z = x.Pad[0], x.Pad[1], x.Pad[2]
}
func (z *sector) inspectCitadelBerths(h *clearingHouse, now int64) {
	for _, p := range z.pilots {
		if p.Docked {
			p.secureQuays(h, now)
		}
		if p.Citadel == 0 {
			continue
		}
		x := h.Yards[p.Citadel]
		if !x.matchesBerth(p.sector, z.info.Orbit, now) {
			// The normal rescue-queue handoff commits at the end of this tick.
			p.Citadel, p.DockName, p.ship.Z, p.Shuttle = 0, "", 0, passengerTrip{}
			p.dirty()
			p.notice("原城塞已撤离，舰船转入当地主站临时托管")
		} else if p.DockName != x.Title {
			p.DockName = x.Title
			p.dirty()
		}
	}
}
func (p *pilot) citadelBlock(c Command) bool {
	if p.Citadel == 0 {
		return false
	}
	switch c.Op {
	case "undock", "board", "purchase", "enamel", "identity", "insurance", "switchgear", "design", "study", "train", "untrain", "air", "bookmark", "chapter", "stop":
		return false
	case "contact", "access":
		return false
	case "workshop":
		// Quotes and commits share workTx.plan's berth check.
		return false
	case "guild":
		// A new headquarters requires a permanent station port.
		if c.Mode != "create" {
			return false
		}
	}
	p.notice("当前停靠在城塞，该项服务请到普通空间站办理")
	return true
}
