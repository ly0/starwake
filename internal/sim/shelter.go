package sim

import "math"

// The scheduling root is deliberately not a station address. A berth in
// the sea uses the existing 12-bit root and a full far-grid address. The
// composite key fits exactly in a JavaScript safe integer. Never truncate
// the address to an orbital number or a 32-bit word at the wire boundary.
const shelterRealm = SectorCount + reachCount - 1

type shelterSite struct {
	Name   string
	World  int
	Office int
	Hull   int
	Offset axis3
}

// Distinct physical approaches with their own docking beacon and mesh.
var shelterSites = [...]shelterSite{
	{"弦月标局", 2, 6, 6, axis3{.25, -.85, .42}},
	{"灰帆交易栈", 4, 1, 11, axis3{-.68, .41, .31}},
	{"落钟船台", 5, 3, 9, axis3{-.79, -.62, .15}},
	{"无昼观测所", 14, 2, 12, axis3{-.25, .96, .13}},
}

func shelterWay(n int) int  { return farWay(shelterRealm, shelterDock, n+1, 0) }
func shelterPort(n int) int { return hostStar(shelterRealm) + SectorCount*shelterWay(n) }
func shelterIndex(root, way int) int {
	if farKind(way) != shelterDock || !uncharted(way) || root != hostStar(shelterRealm) {
		return -1
	}
	n := ((way >> 8) & (tokenMod - 1)) - 1
	if n < 0 || n >= len(shelterSites) || way != shelterWay(n) {
		return -1
	}
	return n
}
func shelterAddress(port int) bool {
	return port >= 0 && shelterIndex(port%SectorCount, port/SectorCount) >= 0
}
func (o shelterSite) label() string { return outerName(shelterRealm, o.World) + " · " + o.Name }

// Mirror the body centre used by the sky renderer. orbitalGlass marks
// the public planet arrival point, never the centre of the planet.
func (o shelterSite) body() axis3 {
	a := orbitalGlass(shelterRealm, o.World, 0)
	seed := riftMix(shelterRealm, mainLane(shelterRealm, o.World))
	sn, cs := math.Sincos(float64(seed) / 4294967296 * 2 * math.Pi)
	r := float64(outerRadius(shelterRealm, o.World))
	span := r * (1.72 + float64(seed%71)*.01)
	return a.add(axis3{span * cs, span * sn, -r * 1.45})
}
func (o shelterSite) point() axis3 {
	return o.body().add(o.Offset.direction().mul(float64(outerRadius(shelterRealm, o.World)) + 12300))
}
func (o shelterSite) beacon() Entity {
	return Entity{ID: "port", Name: o.label(), Kind: "station", X: firstPierX, Y: firstPierY, Variant: geo.Offices[o.Office].Model}
}
func (z *sector) openShelter(n int) {
	z.port = shelterSites[n].beacon()
	z.port.ID = z.localID("port")
	z.objects[z.port.ID] = &z.port
}
func (z *sector) seaHarbour() bool {
	return z.realm() == shelterRealm && farKind(z.info.Orbit) != abyss
}
func (z *sector) callShelter(p *pilot, c Command) string {
	if !z.seaHarbour() || c.Slot < 0 || c.Slot >= len(shelterSites) || c.Value < 0 || c.Value > 1 || c.RangeKM < 0 || c.RangeKM > 100 || p.Docked {
		return "请在沉舟海选择可用港口"
	}
	to := shelterWay(c.Slot)
	if to == z.info.Orbit {
		if c.Value == 0 {
			return "已在该空间站附近"
		}
		if p.crossing() || p.Action == "slip" || z.held(p, "dock", z.world.now()) {
			return "当前不能停靠"
		}
		z.command(p, Command{Op: "dock"})
		return ""
	}
	if !z.pathAllowed(p, to) || !z.departSignal(p, to, c.RangeKM) {
		return "无法跃迁至该站，请检查航程和电容"
	}
	if c.Value == 1 {
		p.voyage.After = "dock"
	}
	return ""
}

func (z *sector) marketsAt(port int) bool {
	if !validPort(port) {
		return false
	}
	if z.separate() {
		return z.seaHarbour() && shelterAddress(port)
	}
	return !shelterAddress(port) && geo.Stars[port%SectorCount].Region == geo.Stars[z.info.ID].Region
}
func samePortSystem(a, b int) bool {
	return validPort(a) && validPort(b) && a%SectorCount == b%SectorCount && shelterAddress(a) == shelterAddress(b)
}
func portPeers(port int) []int {
	if shelterAddress(port) {
		out := make([]int, 0, len(shelterSites))
		for i := range shelterSites {
			out = append(out, shelterPort(i))
		}
		return out
	}
	if !validPort(port) {
		return nil
	}
	id := port % SectorCount
	out := []int{}
	for way, w := range geo.Stars[id].Ways {
		if w[5] != 0 {
			out = append(out, id+SectorCount*way)
		}
	}
	return out
}
func officeAt(port int) int {
	if !validPort(port) {
		return 0
	}
	if j := shelterIndex(port%SectorCount, port/SectorCount); j >= 0 {
		return shelterSites[j].Office
	}
	return geo.Stars[port%SectorCount].Ways[port/SectorCount][5]
}

// Twelve known-space exits, plus separately discovered inbound routes.
// Use ordinary keys for the original three and retain all live links.
// The extension relies on shelterRealm being the final root.
const shelterLanes = 12

func (h *clearingHouse) uniqueShelterExit(dest, class, lane int, now int64) int {
	taken := map[int]bool{}
	for i := range shelterLanes {
		key := shelterRealm*4 + i
		if x := h.Tunnels[key]; key != lane && x.ID != 0 && x.remaining(now) > 0 {
			taken[x.Ends[1].Realm] = true
		}
	}
	if !taken[dest] {
		return dest
	}
	for i := 1; i < SectorCount; i++ {
		n := (i + dest) % SectorCount
		if nightClass(n) == class && !schoolSpace(n) && !taken[n] {
			return n
		}
	}
	return dest
}
