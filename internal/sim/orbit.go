package sim

import (
	"fmt"
	"math"
	"slices"
	"strconv"
)

const (
	orbitCount = 48
	spoolTicks = 2600 / TickMS
)

type transit struct {
	Citadel          int64
	To, Frames, Gate int
	alignSteps       int
	After            string
	Meter            foldMeter
}

// Each grid has one stable identity per system. No duplication per fleet or
// session. Only the world membership lock creates or moves between grids.
func (home *sector) arrival(i int) *sector {
	if i == 0 {
		return home
	}
	if midAddress(i) {
		return home.deepArrival(i)
	}
	if s := home.outer[i-1]; s != nil {
		return s
	}
	s := &sector{world: home.world, info: home.info, basePrice: home.basePrice, neighbors: home.neighbors}
	s.info.Orbit = i
	s.init()
	s.specialize(i)
	s.clearCrew()
	home.outer[i-1] = s
	return s
}
func (home *sector) eachPilot(fn func(*pilot)) {
	for _, p := range home.pilots {
		fn(p)
	}
	if home.population > len(home.pilots) {
		for _, z := range home.deep {
			for _, p := range z.pilots {
				fn(p)
			}
		}
		for _, z := range home.outer {
			if z != nil {
				for _, p := range z.pilots {
					fn(p)
				}
			}
		}
	}
}

func (z *sector) simulate(frame uint64, jumps *[]*pilot, send func(string, []byte), due bool) {
	if len(z.pilots) == 0 {
		if z.ballistic.Load() {
			z.Lock()
			z.advanceOrdnance()
			z.Unlock()
		}
		if frame%5 == 0 && z.border != nil {
			z.Lock()
			z.runBorder()
			z.Unlock()
		}
		return
	}
	z.Lock()
	z.watchTick()
	z.advance(frame, jumps)
	for _, p := range z.pilots {
		if p.Docked && p.Citadel == 0 && (z.port.Kind != "station" || p.hospital != 0) {
			*jumps = append(*jumps, p)
		}
	}
	if send != nil && (due || z.fresh) {
		z.publish(send, due)
	}
	z.Unlock()
}

// Only grid-local manoeuvres use km. Inter-orbit travel uses physical AU,
// independent of logarithmic display scale or satellite callout offsets.
const kmAU = 149597870.7

func orbitPoint(system, i int) (float64, float64, float64) {
	if midAddress(i) {
		v := waySpace(system, i)
		return v.x / kmAU, v.y / kmAU, v.z / kmAU
	}
	w := geo.Stars[system].Ways[i]
	return float64(w[0]) / kmAU, float64(w[1]) / kmAU, float64(w[6]) / kmAU
}
func orbitAU(system, a, b int) float64 {
	x, y, z := orbitPoint(system, a)
	u, v, w := orbitPoint(system, b)
	return math.Hypot(math.Hypot(x-u, y-v), z-w)
}

// A crossing has an acceleration and braking envelope, plus a cruise
// whose duration depends on the actual length of the heliocentric leg.
// Separate the alignment time so it can still be interrupted.
func flightTime(system, a, b int) int {
	return transitTime(system, a, b, 0)
}
func transitTime(system, a, b, hull int) int {
	if a == b {
		return 0
	}
	if f := nominalCourse(system, a, b, hull); f != nil {
		return f.Ticks
	}
	return 0
}

// Freight lines, fare quotes and scheduled passenger services run on a
// published timetable, independent of pilot skills and fittings. Preserve
// the 0.153 clock for those services and the historical deep-space codec.
func timetableTicks(system, a, b, hull int) int {
	if a == b {
		return 0
	}
	return driveTicks(orbitAU(system, a, b), hull)
}

func driveTicks(d float64, hull int) int {
	speed := geo.WarpSpeed[hull]
	return 15 + int(math.Ceil(5*(math.Min(1.8, math.Sqrt(d))+d/speed)))
}

func (z *sector) specialize(i int) {
	if dest := exitAt(z.info.ID, i); dest >= 0 {
		z.gateVolume(dest)
		return
	}
	port := [orbitCount]string{"", "远望号天梯", "冰脉转运架", "失联方舟", "聚光环阵"}
	id := z.info.ID
	star := &geo.Stars[id]
	cargo := [orbitCount]string{"", "夜航摆渡船", "银霜采掘驳", "搜寻者", "日冕采能艇"}
	z.objects = make(map[string]*Entity)
	bind := func(e *Entity) {
		e.ID = z.localID(e.ID)
		z.objects[e.ID] = e
	}
	z.port.Kind, z.port.Name, z.port.Variant = "landmark", port[i], i
	if i >= 5 {
		cargo[i] = z.locale().Trader
		if role := z.specialty(); role > 0 {
			z.port.Kind, z.port.Name, z.port.Variant = "station", stationName(id, i), geo.Offices[role].Model
		} else {
			z.port.Name, z.port.Variant = planetName(id, i)+" · 巡天台", 5
		}
	} else if i == 4 && star.Star == 5 {
		z.port.Name = "引力望远阵列"
	}
	z.gate.Kind, z.gate.Name, z.gate.Variant = "ferry", "归港信标", i
	z.gate.X, z.gate.Y = 16, 12
	bind(&z.port)
	bind(&z.gate)
	if i == 4 {
		z.weather = &plasmaWeather{}
		z.cells = &Entity{ID: "array", Kind: "siphon", Name: "星风集能浮标", X: 4.2, Y: 9.5}
		if star.Star == 5 {
			z.cells.Name = "喷流采能浮标"
			cargo[i] = "跃潮采能艇"
		}
		if star.Star == 6 {
			z.cells.Name = "磁极采能浮标"
			cargo[i] = "磁极观测艇"
		}
		bind(z.cells)
	}
	if i == 3 {
		z.scatter(3)
	}
	for j := range z.crew {
		a := &z.crew[j]
		if a.ID == "" {
			continue
		}
		if j < 2 {
			a.MaxHP += 10 * min(i, 4)
			a.HP = a.MaxHP
			a.Shield += 8 * min(i, 4)
			a.X, a.Y = 14+float64(6*j), -16+float64(10*j)
		}
		if j == 3 {
			a.Name = cargo[i]
		}
		bind(&a.Entity)
		a.home = a.Entity
	}
	z.approaches()
	z.prepareField()
	if z.field != nil {
		z.seedField()
	}
}

func (p *pilot) crossing() bool { return p.Action == "cross" }
func (z *sector) transitCommand(p *pilot, c Command) bool {
	here, id := z.info.Orbit, z.info.ID
	if c.Op == "stayOutside" {
		z.cancelArrival(p, c)
		return true
	}
	if c.Op == "jump" {
		if why := capitalEntry(p.Active, c.Value); why != "" {
			p.notice(why)
			return true
		}
	}
	if c.Op == "bookmark" && c.Mode == "pass" {
		z.markInFlight(p, c)
		return true
	}
	if c.Op == "jump" && (p.crossing() || p.Action == "slip") {
		z.queueGate(p, c)
		return true
	}
	if p.crossing() {
		p.notice("折航中，抵达后才能操作舰船")
		return true
	}
	if p.Docked && p.Citadel == 0 && z.port.Kind != "station" {
		return true
	} // pending rescue
	// Only the inter-orbit planner selects a lane. A public local slip
	// may request a distance along its existing approach vector.
	if c.Op != "arrivalOrbit" && (c.Lane != 0 || c.RangeKM != 0 && c.Op != "slip" && c.Op != "returnMark") {
		p.notice("请在选择落点时指定距离和方向")
		return true
	}
	if c.Op == "pilotage" {
		z.pilotageCommand(p, c)
		return true
	}
	if p.Action == "slip" || (c.Op != "standby" && c.Op != "returnMark" && c.Op != "arrivalOrbit" && c.Op != "transferOrbit" && c.Op != "dock" && c.Op != "jump") {
		return false
	}
	if p.Docked {
		p.notice("请先离港")
		return true
	}
	to, after, gate := c.Value, "", 0
	var fix *bookmark
	switch c.Op {
	case "returnMark":
		fix = p.flightMark(c)
		if fix == nil || c.Origin != id+1 || c.Item != here || fix.ID != id || !validPosition(id, fix.Orbit) {
			p.notice("航标未就绪、权限或出发地已变更，请重新选择")
			return true
		}
		to = fix.Orbit
		// Approaching a position under local thrust is distinct from
		// warping to it. The entrance belongs to the same restricted
		// volume as every connected pocket, including at zero range.
		if c.RangeKM < 0 || c.RangeKM > maxArrivalKM || c.RangeKM != 0 && (!sealedWay(to) || here == to) {
			p.notice("请核对死亡空间入口的落距（0–100 km）")
			return true
		}
		if here == to && sealedWay(to) {
			z.command(p, Command{Op: "move", Origin: id + 1, Item: here, X: fix.X, Y: fix.Y, Z: fix.Z})
			return true
		}
		if !z.pathAllowed(p, to) {
			return true
		}
		if sealedWay(to) {
			to = farOrigin(to)
			fix = nil
			p.notice("死亡空间干涉 · 航标已改道至入口")
		}
		if here == to {
			if fix == nil {
				return true
			}
			// Never bypass the local engine by asking for another drop
			// inside the occupied volume. Approach on normal thrust.
			z.command(p, Command{Op: "move", Origin: id + 1, Item: here, X: fix.X, Y: fix.Y, Z: fix.Z})
			return true
		}
	case "standby", "transferOrbit", "arrivalOrbit":
		watch := celestialOrder(id, here, c)
		if (!validOrbit(id, to) && !watch) || to == here || c.Origin != id+1 || c.Item != here {
			p.notice("当前位置或航点已改变，请重新选择")
			return true
		}
		if c.Op == "standby" {
			z.standby(p, to)
			return true
		}
		if c.Op == "arrivalOrbit" {
			switch {
			case watch:
				if c.RangeKM < 1 || c.RangeKM > maxArrivalKM {
					p.notice("请选择距临空航标 1–100 km 的落点")
					return true
				}
			case hasStation(id, to):
				if c.RangeKM < 1 || c.RangeKM > maxArrivalKM {
					p.notice("请选择距停靠信标 1–100 km 的落点")
					return true
				}
			case exitAt(id, to) >= 0:
				if c.RangeKM < 2 || c.RangeKM > maxArrivalKM {
					p.notice("请选择距星门 2–100 km 的落点")
					return true
				}
			default:
				p.notice("只能选择空间站和星门的折航落点")
				return true
			}
			if c.Lane != laneTraffic {
				hub := radialAnchor(id, to)
				if _, ok := radialPoint(p.ID, id, here, to, &hub, float64(c.RangeKM)+hub.rim(), c.Lane); !ok {
					p.notice("落点方向无效或超出本地航区，请重新选择")
					return true
				}
			}
		}
	case "dock":
		if c.Mode == "citadel" || c.Mode == "" && c.Ref == 0 && (supercapital(p.Active) || z.localCitadel()) {
			z.requestCitadel(p, c)
			return true
		}
		if c.Mode != "" && c.Mode != "port" || c.Ref != 0 {
			p.notice("请核对停靠目标")
			return true
		}
		// D docks here whenever possible. The chart can name a more distant
		// station explicitly. A closed or replayed chart cannot choose a port.
		to = here
		if c.Mode == "port" {
			to = c.Value
			if c.Origin != id+1 || c.Item != here || !hasStation(id, to) {
				p.notice("请核对当前星系和停靠地点")
				return true
			}
		} else if !hasStation(id, here) {
			to = 0
		}
		if why := berthRule(p.Active, id+to*SectorCount); why != "" {
			p.notice(why)
			return true
		}
		if to == here {
			return false
		}
		after = "dock"
	case "jump":
		to = gateGrid(id, c.Value)
		if (c.Mode != "" && c.Mode != "auto") || to < 0 || (c.Origin != 0 && c.Origin != id+1) || (c.Target != "" && c.Target != gateID(id, c.Value)) {
			p.notice("请核对星门及直达星系")
			return true
		}
		if to == here {
			return false
		}
		after, gate = "jump", c.Value
	}
	if p.foldHeld() {
		p.notice(p.heldReason())
		return true
	}
	if z.firmament(p, "spool") {
		return true
	}
	if !z.withinWarpRange(p, to, fix) {
		return true
	}
	if cost := z.foldCharge(p, to); p.Energy < cost {
		p.notice(fmt.Sprintf("折航需要 %d 点电容，当前 %d 点", cost, p.Energy))
		return true
	}
	p.holdFire()
	warm := 0
	previous := p.turn
	if p.Action == "standby" && p.voyage.To == to && fix == nil && p.run == nil {
		warm = min(readyTicks, p.slipTicks)
	}
	p.course("spool", wayTarget(to))
	if after == "jump" {
		// Only the server chooses the through-flight range. Explicit
		// stand-offs are a different (stop on this side) order.
		p.GateMode, c.RangeKM = gateFlight(c.Mode)
	}
	p.OrbitKM, p.Lane, p.Fix = c.RangeKM, c.Lane, fix
	if resourceSite(to) {
		z.wakePassage(to)
	}
	p.voyage = transit{To: to, Gate: gate, After: after}
	z.planCrossing(p, nil)
	if warm > 0 && previous.to.valid() {
		p.beginAlignment(previous.to.vector(), warm)
	} else {
		z.aimDeparture(p, 0)
	}
	p.notice("折航校准 · " + wayName(id, to))
	return true
}
func (z *sector) advanceOrbit(p *pilot, jumps *[]*pilot, m envelope) {
	v := p.voyage
	if p.Action == "spool" {
		// Only count steps on the accepted order. Pre-alignment and a
		// cancelled request belong to neither the warp nor the approach.
		p.voyage.alignSteps++
		if z.holdInLab(p, "spool") {
			p.stop()
			return
		}
		if p.lineUp(m) {
			if p.Energy < z.foldCharge(p, v.To) {
				p.stop()
				p.notice("能量不足，折航已取消")
				return
			}
			drop, ok := z.chooseDrop(p)
			if !ok {
				p.stop()
				p.notice(errApproachBusy.Error())
				return
			}
			z.enterFold(p, nil, drop, z.world.frame)
			if drop != nil {
				p.notice("折航 · " + wayName(p.sector, v.To) + drop.notice())
			}
		}
		return
	}
	p.slipTicks++
	p.Phase = float64(p.slipTicks) / float64(v.Frames)
	if p.Relay.Auto {
		p.relayMark(z)
	}
	if p.slipTicks >= v.Frames {
		*jumps = append(*jumps, p)
	}
}

// Caller has checked energy and alignment for every participant.
func (z *sector) enterFold(p *pilot, wing *Wing, drop *WingSeat, frame uint64) {
	z.wakePassage(p.voyage.To)
	drop, contact := z.catchLanding(p, wing, drop)
	// Re-evaluate the fitted drive once at release, then freeze its curve.
	if p.Inbound == nil || p.Inbound.Kind != "citadel" {
		z.planCrossing(p, wing)
	}
	if p.Inbound == nil || p.voyage.Frames <= 1 {
		p.stop()
		p.notice("航程过短，折航已取消")
		return
	}
	z.describeArrival(p, wing, drop)
	if p.approachNet.screened && !p.Inbound.Screened {
		copy := *p.Inbound
		copy.Screened = true
		p.Inbound = &copy
	}
	if contact != nil {
		p.Inbound.Intercept = contact
		p.notice(contact.message())
	}
	spent := z.foldCharge(p, p.voyage.To)
	p.Energy -= spent
	p.voyage.Meter = foldMeter{Version: 1 + p.subject(108), Spent: spent, Reserve: p.Energy}
	p.endCombat()
	km, lane, fix, inbound := p.OrbitKM, p.Lane, p.Fix, p.Inbound
	p.rest()
	p.course("cross", wayTarget(p.voyage.To))
	p.OrbitKM, p.Lane, p.Fix, p.Wing, p.Drop, p.Inbound = km, lane, fix, wing, drop, inbound
	z.traceFold(p, frame, false)
	z.fresh, p.fresh = true, true
}

func (w *World) transferOrbit(p *pilot) bool {
	from := p.grid
	rescue := p.Docked && p.Citadel == 0 && (from.port.Kind != "station" || p.hospital != 0)
	if !rescue && (!p.crossing() || p.slipTicks < p.voyage.Frames) {
		return false
	}
	withdrawn := p.Inbound != nil && p.withdrawn == p.Inbound
	v, rangeKM, lane, fix, wing, inbound := p.voyage, p.OrbitKM, p.Lane, p.Fix, p.Wing, p.Inbound
	mode := p.GateMode
	if rescue {
		v = transit{}
	}
	if !rescue {
		p.face = p.face.turned(foldDirection(from.pilotTrack(p), true))
	}
	root := &w.sectors[p.sector]
	if rescue && (from.separate() || p.hospital != 0) {
		ward := p.hospital - 1
		if !validPort(ward) {
			ward = 0
			if p.Registry != nil {
				ward = p.Registry.Landing
			}
		}
		if p.hospital > 0 && validPort(ward) && ward%SectorCount != p.sector && w.sectors[ward%SectorCount].population >= SectorLimit {
			// Remain in the existing rescue queue. A checkpoint in this window
			// already points at the medical ward and cannot carry its ship away.
			return true
		}
		if validPort(ward) && (ward%SectorCount == p.sector || w.sectors[ward%SectorCount].population < SectorLimit) {
			root = &w.sectors[ward%SectorCount]
			if root.objects == nil {
				root.init()
			}
			v.To = ward / SectorCount
		}
		p.hospital = 0
	}
	to := root.arrival(v.To)
	hub := &to.port
	if to.gate.Kind == "gate" {
		hub = &to.gate
	}
	var pt axis3
	if !rescue {
		pt = p.destination(from.info.ID, from.info.Orbit, hub)
	}
	from.remove(p)
	to.add(p)
	if farAddress(v.To) || farAddress(from.info.Orbit) {
		// The destination may have no residents yet. Its first heartbeat
		// must not be needed to recover the shared expedition conditions.
		if !rescue && farKind(v.To) == abyss && (v.To&^7) == (from.info.Orbit&^7) {
			to.surge = from.surge
		}
		p.changeSky()
	}
	p.endCombat()
	p.stop()
	p.voyage = transit{}
	p.Emergence = nil
	if rescue {
		to.dock(p)
		return true
	}
	// Use the same landing point the transponder followed in flight.
	p.ship.X, p.ship.Y, p.ship.Z = pt.x, pt.y, pt.z
	if rangeKM > 0 && fix == nil && wing == nil && (hub.Kind == "gate" || hub.Kind == "station") {
		p.Emergence = &emergenceFix{
			Frame: w.frame, System: from.info.ID, From: from.info.Orbit, To: v.To,
			KM: rangeKM, Lane: lane, Hub: hub.ID, Point: millimetres(pt),
		}
	}
	if inbound != nil {
		// Retain the nonzero closing velocity for the ordinary sublight
		// controller. A warp-only order must never initiate docking.
		// Public approaches have an exact radial tangent. The optical
		// path is rounded for the chart and can differ by a few metres.
		if inbound.Kind == "gate" || inbound.Kind == "station" {
			p.face = p.face.turned(axis3{hub.X, hub.Y, hub.Z}.sub(pt))
		}
		p.velocityAt(p.face.vector().mul(inbound.Exit / 1000))
	}
	p.clearSavedFix()
	// Transfers commit after both grids' publications. Stamp the first
	// snapshot in which a witness can actually see this hull.
	to.traceFold(p, w.frame+1, true)
	if p.launch != nil && p.launch.group == wing && p.Pilotage.Phase == "cross" {
		to.landLaunch(p, w.frame+1)
	}
	note := "已抵达 " + wayName(p.sector, v.To)
	if inbound != nil && inbound.Intercept != nil {
		note += " · " + inbound.Intercept.message()
	} else if inbound != nil && inbound.Kind == "citadel" && fix != nil {
		order := "仅折航 · 留在站外"
		if inbound.Dock {
			order = "申请停靠"
		}
		note = fmt.Sprintf("已抵达 %s · 距外缘 %d m · %s", fix.Name, inbound.Gap, order)
	} else if fix != nil && fix.ID == p.sector && fix.Orbit == v.To {
		if slices.Contains(p.Markers, *fix) {
			note += " · 个人航标 " + fix.Name
		} else {
			// Temporary arrival fixes also carry facility and mission names.
			// They do not consume, or create, a personal bookmark.
			note += " · " + fix.Name
		}
	} else if wing != nil {
		note += fmt.Sprintf(" · 同行结束，距航标 %.1f km", distance(&p.ship, hub))
	} else if rangeKM > 0 {
		note += fmt.Sprintf(" · 距航标 %.2f km", distance(&p.ship, hub))
	}
	if v.Meter.Version != 0 {
		v.Meter.Arrival = p.Energy
	}
	p.recordMeteredPassage(from, to, w.sampled, v.Meter)
	to.trialArrival(p, from)
	p.notice(note)
	p.dirty()
	if v.After == "jump" && to.gateFor(v.Gate) != nil {
		// The approach uses the actual landing position, including
		// explicit stand-offs if a jump was queued during flight.
		to.continueGate(p, &to.gate, mode, v.Gate)
	} else if v.After == "citadel" {
		to.beginCitadel(p, v.Citadel, w.now())
	} else if v.After == "dock" {
		to.command(p, Command{Op: "dock"})
	}
	if (v.After == "citadel" || v.After == "dock") && p.Action == "dock" && p.landing.target != "" {
		p.landing.automatic = true
		if inbound != nil && v.After == "citadel" {
			p.landing.pier = inbound.Pier
		}
		if inbound != nil && v.Frames > 0 && inbound.Ticks == v.Frames && v.alignSteps > 0 {
			p.landing.align, p.landing.warp = v.alignSteps, v.Frames
		}
	}
	p.logPortExit(from.info.Orbit, v, inbound, fix, w.sampled, withdrawn)
	return true
}

func (z *sector) localID(id string) string {
	if z.info.Orbit == 0 {
		return id
	}
	return "o" + strconv.Itoa(z.info.Orbit) + "-" + id
}

// Caller holds w.mu for reading. No need to touch another grid's mutex.
func (z *sector) traffic() []int {
	home := &z.world.sectors[z.info.ID]
	if home.population == len(home.pilots) {
		return nil
	}
	a := make([]int, len(geo.Stars[z.info.ID].Ways))
	a[0] = len(home.pilots)
	// Whole-system headcount includes deep-space and hidden pilots.
	// Do not publish which grid a cloaked receiver occupies.
	extra := 0
	for i, s := range home.outer {
		if s != nil {
			masked := 0
			if s.gate.Kind == "gate" {
				for _, p := range s.pilots {
					if p.offGrid.Load() {
						masked++
					}
				}
			}
			a[i+1] = len(s.pilots) - masked
			extra += masked
		}
	}
	for _, spot := range home.deep {
		if !spot.separate() {
			extra += len(spot.pilots)
		}
	}
	if extra > 0 {
		a = append(a, extra)
	}
	return a
}

// Public location reports may name a system, but never disclose the
// encoded location of a private midcourse stop to remote receivers.
func (p *pilot) reportedOrbit() int {
	if p.offGrid.Load() {
		return -1
	}
	return publicOrbit(p.grid.info.Orbit)
}

func publicOrbit(i int) int {
	if midAddress(i) {
		return -1
	}
	return i
}

// Position returns both membership coordinates under the same read lock
// so a fleet broadcast cannot combine grids on opposite sides of a jump.
func (w *World) Position(id string) (sector, orbit int) {
	w.mu.RLock()
	defer w.mu.RUnlock()
	if p := w.registry[id]; p != nil {
		return p.sector, p.reportedOrbit()
	}
	return -1, 0
}
