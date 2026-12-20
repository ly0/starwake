package sim

import (
	"fmt"
	"maps"
	"math"
	"slices"
	"sort"
)

// Two physical ends, one mass budget. Never cache the balance in an
// endpoint Entity. A passage takes the world transfer lock and the ledger
// lock; returning from the other side uses exactly the same balance.
type mouth struct {
	Realm int `json:"realm"`
	Way   int `json:"way"`
}
type tunnel struct {
	ID        int64    `json:"id"`
	Lane      int      `json:"lane"`
	Profile   int      `json:"profile"`
	Ends      [2]mouth `json:"ends"`
	Born      int64    `json:"born"`
	Until     int64    `json:"until"`
	Last      int64    `json:"last"`
	Allowance int64    `json:"allowance"`
	Left      int64    `json:"left"`
	Revealed  bool     `json:"revealed,omitempty"`
	Awakened  int64    `json:"awakened,omitempty"`
}
type polarRecord struct {
	ID    int64 `json:"id"`
	Side  int   `json:"side"`
	Until int64 `json:"until"`
}
type tunnelInfo struct {
	ID      int64  `json:"id"`
	Code    string `json:"code"`
	To      string `json:"to"`
	Size    int    `json:"size"`
	CenterM int    `json:"centerM"`
	InRange bool   `json:"inRange"`
	Mass    string `json:"mass"`
	Life    string `json:"life"`
	Lock    int64  `json:"lock"`
	Ship    int    `json:"ship"`
	Return  bool   `json:"return"`
}

func moveBand(n int) []int {
	var out []int
	for i := 0; i < SectorCount; i++ {
		if nightClass(i) == n && !schoolSpace(i) {
			out = append(out, i)
		}
	}
	return out
}
func farPick(class, seed int) int {
	if class <= 6 || class == 12 || class == 13 {
		base := SectorCount
		for _, row := range nightBands {
			if row.class == class {
				return base + seed%row.n
			}
			base += row.n
		}
	}
	band := moveBand(class)
	if len(band) == 0 {
		return 0
	}
	return band[seed%len(band)]
}

// Static signatures preserve their destination class, never the destination
// system or the time of passage. Known-space entrances can also wander.
func laneDestination(realm, branch, generation int) int {
	salt := int(riftMix(realm, branch))
	roll := int(riftMix(salt, generation))
	if realm < SectorCount {
		if branch == 1 {
			return 7 + roll%3
		}
		if realm == 0 {
			return 1
		}
		if n := roll % 80; n == 0 {
			return 12
		} else if n == 1 {
			return 13
		}
		if nightClass(realm) == 7 {
			return 1 + roll%3
		}
		return 1 + roll%6
	}
	if shattered(realm) && nightClass(realm) != 12 && branch == laneCount(realm)-1 {
		if nightClass(realm) == 13 {
			return 9
		}
		return 7 + salt%3
	}
	switch nightClass(realm) {
	case 1, 3:
		return 7 + salt%3
	case 2, 4:
		return splitDestination(realm, branch)
	case 5, 6:
		return 1 + salt%6
	case 12:
		return 7 + branch%3
	case 13:
		return 1 + salt%6
	}
	return 7
}
func laneCount(realm int) int {
	if realm < SectorCount {
		if schoolSpace(realm) {
			return 0
		}
		if realm%7 == 0 {
			return 2
		}
		return 1
	}
	n := 1
	switch nightClass(realm) {
	case 2, 4, 13:
		n = 2
	case 12:
		// Last realm. The extra lanes extend the key space without moving previously published holes.
		return shelterLanes
	}
	if shattered(realm) {
		n++
	}
	return n
}
func (h *clearingHouse) seedTunnel(realm, branch int, now int64) tunnel {
	id := h.next()
	lane := realm*4 + branch
	class := laneDestination(realm, branch, int(id))
	salt := int(riftMix(lane, int(id)))
	dest := farPick(class, salt)
	if realm == shelterRealm {
		dest = h.uniqueShelterExit(dest, class, lane, now)
	}
	if dest == realm {
		dest = farPick(class, salt+1)
	}
	candidates := make([]int, 0, 20)
	for i, x := range harbors.Passages {
		if x[0] != class || nightClass(realm) == 13 && x[4] > 5000000 || realm == 0 && branch == 0 && x[4] < 62000000 {
			continue
		}
		for range x[5] {
			candidates = append(candidates, i)
		}
	}
	if len(candidates) == 0 {
		panic("missing passage class")
	}
	seed := int(id)
	if realm >= SectorCount {
		seed = lane
	}
	slot := candidates[int(riftMix(seed, 351))%len(candidates)]
	if code := staticCode(realm, branch, class); code != 0 {
		slot = code - 1
	}
	profile := harbors.Passages[slot]
	cap := int64(profile[2]) * int64(9000+riftMix(int(id), 45)%2001) / 10000
	pair := [2]mouth{{realm, farWay(realm, aperture, int(id), 0)}, {dest, farWay(dest, aperture, int(id), 0)}}
	return tunnel{ID: id, Lane: lane, Profile: slot, Ends: pair, Born: now, Last: now, Until: now + int64(profile[1])*60, Allowance: cap, Left: cap}
}
func (x tunnel) valid(key int, serial int64) bool {
	if x.Awakened != 0 && (x.Awakened < x.Born || x.Awakened >= x.Until) {
		return false
	}
	if x.ID <= 0 || x.ID > serial || x.Profile < 0 || x.Profile >= len(harbors.Passages) || x.Born < 1 || x.Last < x.Born || x.Until <= x.Last || x.Last > 1<<52 || x.Left <= 0 || x.Left > x.Allowance || x.Lane != key || key < 0 || x.Ends[0].Realm == x.Ends[1].Realm {
		return false
	}
	for _, e := range x.Ends {
		if !knownRealm(e.Realm) || e.Realm < SectorCount && schoolSpace(e.Realm) || e.Way != farWay(e.Realm, aperture, int(x.ID), 0) {
			return false
		}
	}
	a := harbors.Passages[x.Profile]
	if (nightClass(x.Ends[0].Realm) == 13 || nightClass(x.Ends[1].Realm) == 13) && a[4] > 5000000 {
		return false
	}
	branch := key - x.Ends[0].Realm*4
	return branch >= 0 && branch < laneCount(x.Ends[0].Realm) && nightClass(x.Ends[1].Realm) == a[0] && x.Until == x.Born+int64(a[1])*60 && x.Allowance >= int64(a[2])*9/10 && x.Allowance <= int64(a[2])*11/10
}
func (x tunnel) remaining(now int64) int64 {
	if now >= x.Until || x.Left <= 0 {
		return 0
	}
	v := harbors.Passages[x.Profile]
	return min(x.Allowance, x.Left+int64(v[3])*max(0, now-x.Last)/86400)
}
func (x tunnel) side(realm, way int) int {
	for i, m := range x.Ends {
		if realm == m.Realm && m.Way == way {
			return i
		}
	}
	return -1
}
func (h *clearingHouse) tunnelAt(realm, way int, now int64) (tunnel, int) {
	if farKind(way) != aperture {
		return tunnel{}, -1
	}
	for _, x := range h.Tunnels {
		if side := x.side(realm, way); side >= 0 && x.remaining(now) > 0 && (side == 0 || x.visibleSide(now)) {
			return x, side
		}
	}
	return tunnel{}, -1
}
func (h *clearingHouse) lanes(realm int, now int64) []tunnel {
	if h.Tunnels == nil {
		h.Tunnels = map[int]tunnel{}
	}
	for j := 0; j < laneCount(realm); j++ {
		lane := realm*4 + j
		if t := h.Tunnels[lane]; t.ID == 0 || t.remaining(now) <= 0 {
			h.Tunnels[lane] = h.seedTunnel(realm, j, now)
		}
	}
	var found []tunnel
	for _, x := range h.Tunnels {
		if (x.Ends[0].Realm == realm || x.Ends[1].Realm == realm && x.visibleSide(now)) && x.remaining(now) > 0 {
			found = append(found, x)
		}
	}
	sort.Slice(found, func(i, j int) bool { return found[i].ID < found[j].ID })
	return found
}
func (p *pilot) launchMass() int {
	d := p.flightHandling()
	mass := d.Mass
	if p.poweredTicks() > 0 {
		mass = d.HotMass
	}
	if p.Active == 5 {
		mass += p.Truss.space() * 1000
	}
	return mass
}
func (p *pilot) polarFor(id int64, side int, now int64) int64 {
	for _, e := range p.Polar {
		if e.Until > now && e.ID == id && e.Side == side {
			return e.Until
		}
	}
	return 0
}
func (x tunnel) title(side int) string {
	if side == 1 {
		return "返向口"
	}
	return fmt.Sprintf("H%03d", x.Profile+1)
}

// Only the same thresholds that the ship's sensors report are visible.
// Travel state (exact capacity, clock and destination) stays in the ledger.
func (x tunnel) condition(now int64) (int, int) {
	mass, life := 0, 0
	if x.Until-now <= 4*3600 {
		life = 2
	} else if x.Until-now < 24*3600 {
		life = 1
	}
	if left := x.remaining(now); left*10 < x.Allowance {
		mass = 2
	} else if left*2 < x.Allowance {
		mass = 1
	}
	return mass, life
}
func (x tunnel) observation(p *pilot, side int, now int64) tunnelInfo {
	dest := x.Ends[1-side].Realm
	class := nightClass(dest)
	region := "未知星系"
	if class >= 1 && class <= 3 {
		region = "未知深空 · C1–C3"
	} else if class == 4 || class == 5 {
		region = "危险深空 · C4–C5"
	} else if class == 6 {
		region = "极危深空 · C6"
	} else {
		region = map[int]string{7: "高安航区", 8: "低安航区", 9: "零安航区", 12: "沉舟海", 13: "破碎星群"}[class]
	}
	profile := harbors.Passages[x.Profile]
	code := x.title(side)
	v := tunnelInfo{ID: x.ID, Code: code, To: region, Size: profile[4], Ship: p.launchMass(), Mass: "未显著减弱", Life: "稳定", Lock: p.polarFor(x.ID, side, now), Return: side == 1}
	v.CenterM = exitRadius(v.Ship)
	v.InRange = p.position().length() <= 5.000001
	mass, life := x.condition(now)
	v.Mass = []string{"未显著减弱", "明显减弱 · 不足一半", "临界 · 不足一成"}[mass]
	v.Life = []string{"稳定", "正在衰减", "濒临消失 · 不足 4 小时"}[life]
	return v
}
func passagePad(id string, gap float64) axis3 {
	theta := float64(pilotPhase(id)%8192) * math.Pi / 4096
	return axis3{gap * math.Cos(theta), gap * math.Sin(theta), 0}
}

func (w *World) shiftRealm(p *pilot, m mouth, gap float64) {
	w.placeInRealm(p, m, passagePad(p.ID, gap))
}
func (w *World) placeInRealm(p *pilot, m mouth, pad axis3) {
	from := p.grid
	dest := &w.sectors[hostStar(m.Realm)]
	if dest.objects == nil {
		dest.init()
	}
	to := dest.arrival(m.Way)
	tunnel := farKind(m.Way) == aperture
	if !tunnel && !p.masked() {
		from.traceFold(p, w.frame+1, false)
	}
	p.uncover()
	p.unmoor()
	from.remove(p)
	p.endCombat()
	p.rest()
	p.stop()
	p.entry = reception{}
	p.voyage = transit{}
	p.SectorScan = 0
	p.ScanTotal = 0
	p.survey = nil
	p.ship.X, p.ship.Y, p.ship.Z = pad.x, pad.y, pad.z
	if farKind(m.Way) == abyss {
		// The expedition is already committed by openAbyss under the ledger lock.
		to.setSurge(w.hub.stage(m.Realm, m.Way))
	}
	to.add(p)
	p.changeSky()
	if !tunnel {
		to.traceFold(p, w.frame+1, true)
	}
	p.dirty()
	to.fresh = true
}
func (w *World) takeTunnel(p *pilot, h *clearingHouse, ticket int64, now int64) string {
	z := p.grid
	x, side := h.tunnelAt(z.realm(), z.info.Orbit, now)
	if side < 0 || x.ID != ticket {
		return "此通道已经消失"
	}
	if ticksBefore(p.GateWait, p.handoffUntil, w.gateTime()) > 0 {
		return "通道交接中，完成后才能返跳"
	}
	if p.polarFor(x.ID, side, now) > 0 {
		return "极化尚未消散，同一方向需间隔 5 分钟"
	}
	// A physical aperture does not engage a warp drive. Keep local
	// operating locks, but points, ship fields and a mass coil all permit
	// crossing. Sample the live departure mass before changing grids.
	if p.transitFixed() || p.theftBlock("transferOrbit") || p.fixedBlocks("transferOrbit", now) || p.SlingMS > 0 {
		return "舰体当前被固定，暂不可穿越虫洞"
	}
	if p.Docked || p.crossing() || p.Action == "slip" || p.Action == "spool" || p.position().length() > 5.000001 {
		return "请靠近虫洞至 5 km 以内再穿越"
	}
	mass := p.launchMass()
	if mass <= 0 || mass > harbors.Passages[x.Profile][4] {
		return "当前整舰质量超过单次通行限额"
	}
	arrival := x.Ends[1-side]
	if why := capitalEntry(p.Active, arrival.Realm); why != "" {
		return why
	}
	if arrival.Realm == shelterRealm && (p.Active == 7 || capital(p.Active)) {
		return "沉舟海不接纳旗舰"
	}
	home := &w.sectors[hostStar(arrival.Realm)]
	if home.population >= SectorLimit && home.info.ID != p.sector {
		return "对侧航区繁忙"
	}
	p.Polar = slices.DeleteFunc(p.Polar, func(r polarRecord) bool { return r.Until <= now })
	if len(p.Polar) >= 128 {
		return "极化记录已满，请稍后再试"
	}
	p.Polar = append(p.Polar, polarRecord{x.ID, side, now + 300})
	x.Left = x.remaining(now) - int64(mass)
	x.Last = max(now, x.Last)
	x.Revealed = true
	if x.Left <= 0 {
		delete(h.Tunnels, x.Lane)
	} else {
		h.Tunnels[x.Lane] = x
	}
	p.annotate(x, side, now)
	r := x.receiver(mass)
	w.placeInRealm(p, arrival, r.arrivalPad(p.ID))
	p.grid.shelterArrival(p, r)
	// The public cue belongs to the aperture. No identity, class, pose,
	// private exit bearing or subsequent destination is transmitted.
	z.apertureUntil = w.frame + 10
	p.grid.apertureUntil = w.frame + 10
	z.fresh, p.grid.fresh = true, true
	p.notice("穿越成功 · " + realmName(arrival.Realm) + " · 建议立即保存返程航标")
	if x.Left <= 0 {
		p.notice("本次通过耗尽质量额度，虫洞已在身后坍缩")
	}
	return ""
}
func cloneTunnels(s map[int]tunnel) map[int]tunnel { return maps.Clone(s) }
