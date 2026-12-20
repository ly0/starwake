package sim

import (
	"fmt"
	"math"
	"sync"
)

// Each uncharted system has a different address space and visitor list.
// A root performs its step and persistence work. It is not a gate neighbour
// or an exit. The host index only selects the scheduler worker.
const (
	farBase    = 1 << 27
	nightBit   = 1 << 26
	tokenMod   = 1 << 18
	reachCount = 2599
)
const (
	outcrop = 1 + iota
	skirmish
	compound
	recess
	dataVault
	artifact
	nebula
	derelict
	aperture
	expeditionTrail
	abyss
	moored
	trace
	driftStop
	outerPlanet
	frostField
	blackout
	prismField
	dispatchSite
	mooringArc
	shelterDock
	consulateDesk
	operationField
	controlSite
	outerMooring   // new berths for planets IX and X, with their own orbit tokens
	stellarMooring // primary observation orbit, encoded clockwise longitude
	chemicalLab
	digitalLab
	observationOrbit
)

var reachNames = [...]string{"", "散落矿群", "前哨异常", "封锁区", "失联工区", "资料站", "遗迹", "云气", "漂流秘库", "虫洞", "追踪信标", "深渊", "远港", "深渊余迹", "临时坐标", "行星", "碎冰带", "静默实验场", "虹析裂隙", "边卫委托", "卫星锚地", "深空港", "云海交换所", "作战行动", "指挥节点", chemicalLab: "蒸馏工坊", digitalLab: "镜库", observationOrbit: "临空轨道"}
var nightBands = [...]struct{ class, n int }{{1, 358}, {2, 537}, {3, 506}, {4, 523}, {5, 531}, {6, 118}, {13, 25}, {12, 1}}
var nightRoots = sync.OnceValue(func() *[reachCount]int {
	var roots [reachCount]int
	k := 0
	for i := 0; k < reachCount; i++ {
		next := (i*1217 + 169) % SectorCount
		if !schoolSpace(next) {
			roots[k] = next
			k++
		}
	}
	return &roots
})
var nightIndex = sync.OnceValue(func() *[SectorCount]int {
	var out [SectorCount]int
	for j, x := range nightRoots() {
		out[x] = SectorCount + j
	}
	return &out
})

func uncharted(way int) bool  { return farAddress(way) && way&nightBit != 0 }
func farAddress(way int) bool { return way >= farBase && way < 2*farBase }
func farKind(way int) int {
	if !farAddress(way) {
		return 0
	}
	k := (way >> 3) & 31
	if k == outerMooring || k == stellarMooring {
		return moored
	}
	return k
}
func farStage(way int) int {
	if !farAddress(way) {
		return 0
	}
	return way & 7
}
func farOrigin(way int) int { return way &^ 7 }
func farWay(realm, tag, token, level int) int {
	w := farBase + (token%tokenMod)*256 + tag*8 + level
	if realm >= SectorCount {
		w += nightBit
	}
	return w
}
func farValid(id, way int) bool {
	if farKind(way) == observationOrbit {
		_, ok := bodyOrbit(id, way)
		return ok
	}
	k, s := farKind(way), farStage(way)
	if stellarWay(way) {
		return s == 0 && !uncharted(way) && validSector(id) && geo.Stars[id].Security == 0 && stellarAngle(way) >= 1 && stellarAngle(way) <= 359
	}
	if k == moored && (way>>3)&31 == outerMooring {
		return s == 0 && !uncharted(way) && validSector(id) && planetOK(id, moorBody(way))
	}
	if laboratory(k) {
		return s == 0 && !uncharted(way) && labDistrict(id, k)
	}
	if k == operationField || k == controlSite {
		return validSector(id) && !uncharted(way) && s == 0
	}
	if k == consulateDesk {
		return kioskAt(id, way) >= 0
	}
	if k == shelterDock {
		return shelterIndex(id, way) >= 0
	}
	if k == mooringArc {
		return validArc(id, way)
	}
	if k == outerPlanet {
		if !validSector(id) || !uncharted(way) || s != 0 {
			return false
		}
		realm := nightIndex()[id]
		no, moon := outerNumber(way)
		return realm >= SectorCount && planetOK(realm, no) && moon <= moonCensus(realm, no)
	}
	return validSector(id) && k > 0 && k < len(reachNames) && (!uncharted(way) || nightIndex()[id] >= SectorCount) &&
		(s == 0 || sealedWay(way) && (k != dispatchSite || s == 1) || k == abyss && s <= 2)
}
func sealedWay(way int) bool {
	switch farKind(way) {
	case compound, recess, expeditionTrail, dispatchSite:
		return true
	}
	return false
}
func knownRealm(n int) bool { return n >= 0 && n < SectorCount+reachCount }
func hostStar(n int) int {
	if n >= SectorCount {
		return nightRoots()[n-SectorCount]
	}
	return n
}
func realmOf(id, way int) int {
	if uncharted(way) {
		return nightIndex()[id]
	}
	return id
}
func (z *sector) realm() int { return realmOf(z.info.ID, z.info.Orbit) }
func nightClass(realm int) int {
	if realm < SectorCount {
		sec := geo.Stars[realm].Security
		if sec >= .5 {
			return 7
		}
		if sec > 0 {
			return 8
		}
		return 9
	}
	j := realm - SectorCount
	for _, row := range nightBands {
		if j < row.n {
			return row.class
		}
		j -= row.n
	}
	return 0
}
func realmName(realm int) string {
	if realm < SectorCount {
		return geo.Stars[realm].Name
	}
	if nightClass(realm) == 12 {
		return "沉舟海"
	}
	return fmt.Sprintf("渊海 %06d", 100000+(realm-SectorCount)*3491%900000)
}
func riftMix(a, b int) uint32 {
	x := uint32(a)*0x9e3779b9 + uint32(b)*0x68e31da4 + 0x6659fd93
	x = (x ^ (x >> 16)) * 0x7feb352d
	x = (x ^ (x >> 15)) * 0x846ca68b
	return x ^ (x >> 16)
}
func reachPoint(id, way int) axis3 {
	if v, ok := bodyOrbit(id, way); ok {
		return v.position()
	}
	if n := shelterIndex(id, way); n >= 0 {
		return shelterSites[n].point()
	}
	if farKind(way) == mooringArc {
		return arcPosition(id, way)
	}
	if farKind(way) == outerPlanet {
		no, moon := outerNumber(way)
		return orbitalGlass(realmOf(id, way), no, moon)
	}
	if stellarWay(way) {
		return stellarPosition(id, stellarAngle(way))
	}
	if farKind(way) == moored && uncharted(way) {
		return nightAnchorage(realmOf(id, way), way)
	}
	if farKind(way) == moored && !uncharted(way) {
		return anchorageAt(id, way)
	}
	// Generated sites live around actual planetary orbits. The anonymous
	// addressing space does not disclose the IDs of any occupied sites.
	b := farOrigin(way)
	center, _ := surveyParent(id, b)
	u := func(m int) float64 { return float64(riftMix(b, id*31+m)) / 4294967296 }
	var p axis3
	for j := 0; j < 24; j++ {
		az := 2 * math.Pi * u(7*j+1)
		r := (.46 + 3.51*math.Sqrt(u(7*j+2))) * kmAU
		d := .23 + .55*u(7*j+3)
		if u(7*j+4) > .5 {
			d = -d
		}
		rxy := r * math.Sqrt(1-d*d)
		p = center.add(axis3{rxy * math.Cos(az), rxy * math.Sin(az), r * d})
		if surveyClear(id, b, p) {
			break
		}
	}
	p.z += float64(farStage(way)) * 50000
	return p
}

func surveyParent(id, base int) (axis3, int) {
	realm := realmOf(id, base)
	n := numWorlds(realm)
	// Keep first approaches accessible to a single broad system sweep.
	// Resource signatures and deep vaults may also flank the outer planets.
	j := int(riftMix(base, id*31+5)) % n
	k := farKind(base)
	frontier := laboratory(k) || k == nebula || k == derelict || k == artifact || k == frostField || k == blackout || k == outcrop || k == prismField
	for j >= 0 {
		var p axis3
		if realm >= SectorCount {
			p = orbitalGlass(realm, j+1, 0)
		} else {
			d := geo.Stars[id].Bodies[j]
			p = axis3{float64(d[0]), float64(d[1]), float64(d[2])}
		}
		if j == 0 || frontier || p.length() <= 14*kmAU {
			return p, j + 1
		}
		j--
	}
	panic("invalid planetary catalog")
}
func surveyClear(id, base int, p axis3) bool {
	if p.length() < .23*kmAU {
		return false
	}
	if uncharted(base) {
		realm := realmOf(id, base)
		for j := 1; j <= numWorlds(realm); j++ {
			if orbitalGlass(realm, j, 0).sub(p).length() < .26*kmAU {
				return false
			}
		}
		return true
	}
	for _, w := range geo.Stars[id].Ways {
		offset := axis3{float64(w[0]), float64(w[1]), float64(w[6])}
		if offset.sub(p).length() < .22*kmAU {
			return false
		}
	}
	return true
}

func farLabel(id, way int) string {
	if v, ok := bodyOrbit(id, way); ok {
		return v.name() + " · 临空轨道"
	}
	if i := kioskAt(id, way); i >= 0 {
		return exchanges[i].Name
	}
	if n := shelterIndex(id, way); n >= 0 {
		return shelterSites[n].label()
	}
	if stellarWay(way) && farValid(id, way) {
		return fmt.Sprintf("%s · 主星锚地 %03d°", realmName(id), stellarAngle(way))
	}
	if farKind(way) == outerPlanet && farValid(id, way) {
		no, m := outerNumber(way)
		name := outerName(realmOf(id, way), no)
		if m > 0 {
			return fmt.Sprintf("%s-%d", name, m)
		}
		return name
	}
	name := realmName(realmOf(id, way))
	if farKind(way) > 0 && farKind(way) < len(reachNames) {
		name += " · " + reachNames[farKind(way)]
		if farStage(way) > 0 {
			name += fmt.Sprintf(" %d", farStage(way))
		}
	}
	return name
}
func (z *sector) prepareReach() {
	way, realm := z.info.Orbit, z.realm()
	if !farAddress(way) {
		return
	}
	if i := kioskAt(z.info.ID, way); i >= 0 {
		z.syncBeacon("beacon", exchanges[i].Name, sealFirst+i)
	}
	if uncharted(way) {
		z.info.Name = realmName(realm)
		z.info.Family = &families()[realm-SectorCount]
		if n := shelterIndex(z.info.ID, way); n >= 0 {
			z.openShelter(n)
		}
		z.info.Security = -1
		z.neighbors = nil
	}
	if farKind(way) == abyss {
		z.info.Name = "深渊空间"
		z.info.Security = -1
		z.neighbors = nil
	}
}
func (z *sector) separate() bool { return uncharted(z.info.Orbit) || farKind(z.info.Orbit) == abyss }
func (z *sector) connected(q *sector) bool {
	if z.info.ID != q.info.ID {
		return false
	}
	if farKind(z.info.Orbit) == abyss || farKind(q.info.Orbit) == abyss {
		return z == q
	}
	return z.realm() == q.realm()
}
func (z *sector) restricted(p *pilot, c Command) bool {
	if !farAddress(z.info.Orbit) {
		return false
	}
	here := z.info.Orbit
	switch c.Op {
	case "slip", "slipMark":
		if sealedWay(here) || farKind(here) == abyss {
			p.notice("局域干涉 · 请使用加速轨道或向外跃迁")
			return true
		}
	case "bookmark":
		if farKind(here) == abyss {
			p.notice("深渊坐标不能保存")
			return true
		}
	case "scan":
		p.notice("此处请使用深空探针检索相邻信号")
		return true
	case "pilotage", "jump", "transferOrbit", "arrivalOrbit", "standby", "dock", "packet", "call":
		if c.Op == "dock" && shelterIndex(z.info.ID, here) >= 0 && (c.Mode == "" || c.Mode == "port" && c.Value == here) {
			return false
		}
		if z.separate() && !celestialOrder(z.info.ID, here, c) {
			p.notice("没有常规航道 · 请寻找虫洞或返航信标")
			return true
		}
	}
	return false
}
func (z *sector) pathAllowed(p *pilot, to int) bool {
	if farKind(to) == operationField && to&(nightBit>>1) != 0 && !duelPilot(p.Active) && !p.inCapsule() {
		p.notice("逆向截击 · 此处仅限护卫舰级")
		return false
	}
	here := z.info.Orbit
	if uncharted(here) != uncharted(to) || farKind(here) == abyss || farKind(to) == abyss {
		p.notice("该坐标不在当前可跃迁空间")
		return false
	}
	if sealedWay(here) && farOrigin(here) == farOrigin(to) {
		p.notice("自然干涉使同一死亡空间内的直接跃迁失效")
		return false
	}
	return true
}

// Public signal flights never enter an inner pocket, even when the
// caller obtained a fix on a moving hull. A rail is authorized separately
// by roomOrder after clearance, access and hull checks.
func (z *sector) departSignal(p *pilot, to, km int) bool {
	if !z.routeSignal(p, to, km) {
		return false
	}
	p.notice("校准航向 · " + wayName(p.sector, to))
	return true
}

// Named facilities provide their own destination and arrival intent.
// Publish just that order instead of a second, generic grid label.
func (z *sector) routeSignal(p *pilot, to, km int) bool {
	if !z.pathAllowed(p, to) || sealedWay(to) && farStage(to) > 0 {
		return false
	}
	if !z.startSignalLeg(p, to, km) {
		return false
	}
	// The accepted warp request activates a shared resource site, even
	// if the pilot then cancels alignment. The survey holds the ledger.
	if resourceSite(to) {
		z.world.hub.alertSite(z.realm(), to, z.world.now())
	}
	return true
}
func (z *sector) rideRail(p *pilot, km int) bool {
	here := z.info.Orbit
	if (!sealedWay(here) && farKind(here) != abyss) || farStage(here) == 7 {
		return false
	}
	if !z.startSignalLeg(p, here+1, km) {
		return false
	}
	p.notice("校准航向 · " + wayName(p.sector, here+1))
	return true
}
func (z *sector) startSignalLeg(p *pilot, to, km int) bool {
	if !validPosition(p.sector, to) || km < 0 || km > 100 || p.Docked || p.crossing() || p.Action == "slip" || p.Action == "jump" {
		p.notice("请先出港并结束当前航程")
		return false
	}
	if z.held(p, "transferOrbit", z.world.now()) {
		return false
	}
	if z.info.Orbit == to {
		p.notice("已在目标航区，请使用接近")
		return false
	}
	if !z.withinWarpRange(p, to, nil) {
		return false
	}
	if p.Energy < z.foldCharge(p, to) {
		p.notice("折航电容不足")
		return false
	}
	p.unmoor()
	p.holdFire()
	p.course("spool", wayTarget(to))
	p.OrbitKM = km
	p.voyage = transit{To: to}
	z.planCrossing(p, nil)
	z.aimDeparture(p, 0)
	return true
}
