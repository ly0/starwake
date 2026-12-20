package sim

import (
	"fmt"
	"math"
	"slices"
)

// Absolute metres in one named flight volume. A reference is a public
// fixture, never a person, temporary deployable or client-supplied position.
// Ref 0 addresses an unoccupied orbital slot allocated by placeStead.
type sitePlan struct {
	Ref     int64 `json:"ref"`
	Way     int   `json:"way"`
	East    int   `json:"east"`
	North   int   `json:"north"`
	Up      int   `json:"up"`
	Bearing int   `json:"bearing"`
}

const (
	// Keep room for a protected relay arrival, a large ship jumping
	// onto a beacon and the stand-off selected on the facility desk.
	plotFence  = 1150
	castingMin = 50
	castingMax = 75
)

type plotMarker struct {
	Face   heading `json:"face,omitzero"`
	Ref    int64   `json:"ref"`
	Way    int     `json:"way"`
	Title  string  `json:"title"`
	Item   int     `json:"item"`
	Center [3]int  `json:"center"`
	Rim    int     `json:"rim"`
	Limit  int     `json:"limit"`
}

type plotClearance struct {
	Name string `json:"name"`
	Gap  int64  `json:"gap"`  // signed metres
	Need int    `json:"need"` // km
}

type plotSurvey struct {
	Doors    [][6]float64   `json:"doors,omitempty"`
	Face     heading        `json:"face,omitzero"`
	Item     int            `json:"item"`
	Seed     int            `json:"seed"`
	Fence    int            `json:"fence"`
	Rim      int            `json:"rim"`
	Gate     int            `json:"gate"`
	Limit    int            `json:"limit"`
	Vessel   [2]int         `json:"vessel"`
	Here     int            `json:"here"`
	Boat     *[3]int        `json:"boat,omitempty"`
	Contract bool           `json:"contract,omitempty"`
	Marks    []plotMarker   `json:"marks"`
	Course   *sitePlan      `json:"course,omitempty"`
	Nearest  *plotClearance `json:"nearest,omitempty"`
	Site     string         `json:"site,omitempty"`
	Arrival  *[3]int        `json:"arrival,omitempty"`
	Range    *int           `json:"range,omitempty"`
}

// The twelve free-orbit harbors have rotating external approaches. Moon
// refineries, control towers and extraction wells keep dedicated sockets.
func (x *stead) portPlot() bool  { return x.Item >= 5332 && x.Item <= 5343 }
func (x *stead) plotType() bool  { return x.portPlot() || x.signalTower() || x.Item == relayItem }
func (x *stead) rotatable() bool { return x.portPlot() || x.signalTower() }
func (x *stead) plotFence() int {
	if !x.portPlot() {
		return plotFence
	}
	// Leave the complete stand-off shell inside the harbor volume, even
	// when a supercapital approaches a rotated XL berth from outwards.
	return min(plotFence, int(harborLimitKM)-int(math.Ceil(x.rim()))-maxArrivalKM-25)
}
func (x *stead) plotSystem() bool {
	if !validSector(x.Realm) || !planetOK(x.Realm, x.Planet) || climate(x.Realm, x.Planet) == 9 || shattered(x.Realm) {
		return false
	}
	return x.portPlot() || x.security() == 0
}
func (x *stead) plotGap() int {
	if x.portPlot() {
		return 1000
	}
	if x.Item == beaconItem {
		return 200
	}
	return 500
}
func (x *stead) plotGate() int {
	if x.Item == relayItem {
		return 100000
	}
	return 1000
}
func (x *stead) needsGap(other *stead) int {
	if other.starbase() {
		return 1000
	}
	return x.plotGap()
}
func siteMetres(a axis3) [3]int {
	return [3]int{int(math.Round(a.x * 1000)), int(math.Round(a.y * 1000)), int(math.Round(a.z * 1000))}
}
func metrePoint(a [3]int) axis3 {
	return axis3{float64(a[0]) / 1000, float64(a[1]) / 1000, float64(a[2]) / 1000}
}
func (x *stead) plotCenter() axis3 { return axis3{x.Pad[0], x.Pad[1], x.Pad[2]} }
func (x *stead) plotReference(f *stead, now int64) bool {
	return f != nil && x.Realm == f.Realm && x.Planet == f.Planet && !f.Indoor && !f.mobile() && !f.expired(now) && !f.received(now) &&
		(farKind(f.Way) == moored || !x.portPlot() && farKind(f.Way) == mooringArc)
}

func (t *workTx) siteMap(x *stead, plan *sitePlan) *plotSurvey {
	result := &plotSurvey{Item: x.Item, Fence: x.plotFence(), Rim: int(math.Round(x.rim() * 1000)), Gate: x.plotGate(), Limit: x.plotGap(), Vessel: [2]int{castingMin, castingMax}, Here: t.z.info.Orbit, Contract: t.local >= 0, Course: plan}
	if x.portPlot() {
		result.Doors = installedDoors[x.Item-5332]
	}
	if !t.p.Docked {
		at := siteMetres(t.p.position())
		result.Boat = &at
	}
	if !x.plotSystem() {
		return result
	}
	if x.Item == relayItem && t.req.Node > 0 && t.req.Node <= SectorCount && relayHeading(x.Realm, t.req.Node-1) {
		result.Face = siteHeading(x.Realm, t.req.Node-1)
	}
	for _, f := range t.h.Yards {
		if x.plotReference(f, t.now) {
			result.Marks = append(result.Marks, plotMarker{Face: f.installedFace(), Ref: f.ID, Way: f.Way, Title: f.Title, Item: f.Item, Center: siteMetres(f.plotCenter()), Rim: int(math.Round(f.rim() * 1000)), Limit: x.needsGap(f)})
		}
	}
	slices.SortFunc(result.Marks, func(a, b plotMarker) int {
		if (a.Way == result.Here) != (b.Way == result.Here) {
			if a.Way == result.Here {
				return -1
			}
			return 1
		}
		return int(a.Ref - b.Ref)
	})
	seed := *x
	if t.h.placeStead(&seed, t.now) {
		result.Seed = seed.Way
	}
	if plan != nil {
		candidate := *x
		result.Site = t.h.plot(&candidate, plan, t.now, result)
		if result.Site == "" {
			at := siteMetres(candidate.castPoint(t.p))
			result.Arrival = &at
			if result.Boat != nil && result.Here == candidate.Way {
				gap := int(math.Round(candidate.castDistance(t.p) * 1000))
				result.Range = &gap
			}
		}
	}
	return result
}

func (q *plotClearance) consider(title string, gap float64, limit int) {
	// Resolve millimetre-level floating point cancellation around exact
	// metre boundaries. Never use the rounded position in the scene stream.
	metres := int64(math.Floor(gap*1000 + 1e-6))
	margin := metres - int64(limit)*1000
	d := q.Gap - int64(q.Need)*1000
	if q.Need == 0 || margin < d || margin == d && title < q.Name {
		*q = plotClearance{title, metres, limit}
	}
}
func (x *stead) plotDot() axis3 {
	// The public chart quantizes its offsets to 10 m. Installation checks
	// retain exact positions in metres, including the north/south reflection.
	star := hostStar(x.Realm)
	origin := radialAnchor(star, x.Way)
	return waySpace(star, x.Way).add(axis3{x.Pad[0] - origin.X, origin.Y - x.Pad[1], x.Pad[2] - origin.Z})
}

func (h *clearingHouse) plot(x *stead, plan *sitePlan, now int64, report *plotSurvey) string {
	if !x.plotType() || !x.plotSystem() || plan == nil || plan.Ref < 0 || plan.Ref > 1<<52 {
		if x.portPlot() {
			return "请选择可部署港口的本地行星"
		}
		return "请在零安星系选择可用的航路设施锚地"
	}
	if plan.Bearing < 0 || plan.Bearing >= 360 || x.Item == relayItem && plan.Bearing != 0 {
		return "请检查方位角，跃桥朝向由对侧星系决定"
	}
	fence := x.plotFence()
	for _, v := range []int{plan.East, plan.North, plan.Up} {
		if v < -fence*1000 || v > fence*1000 {
			return fmt.Sprintf("请将每轴坐标设在 ±%d km 以内，保留抵达净空", fence)
		}
	}
	if plan.Ref == 0 {
		if !h.placeStead(x, now) || x.Way != plan.Way {
			return "独立轨位已变化，请重新选址"
		}
	} else {
		f := h.Yards[plan.Ref]
		if !x.plotReference(f, now) || f.Way != plan.Way {
			return "参照设施已变化，请重新选择本行星的固定设施"
		}
		x.Way = f.Way
	}
	p := metrePoint([3]int{plan.East, plan.North, plan.Up})
	x.Pad = [3]float64{p.x, p.y, p.z}
	if x.rotatable() {
		x.Azimuth = (plan.Bearing+359)%360 + 1
	}
	current := x.plotDot()
	closest := plotClearance{}
	for way := range geo.Stars[x.Realm].Ways {
		gate := exitAt(x.Realm, way) >= 0
		if !gate && !hasStation(x.Realm, way) {
			continue
		}
		kind, need := "空间站", 1000
		if gate {
			kind, need = "星门", x.plotGate()
		}
		target := radialAnchor(x.Realm, way)
		gap := current.sub(waySpace(x.Realm, way)).length() - target.rim() - x.rim()
		closest.consider(kind, gap, need)
	}
	if x.portPlot() {
		// Belt anchors are fixed and enumerable even while their simulation
		// grids are asleep. The service volume is larger than the beacon.
		for _, b := range geo.Stars[x.Realm].Belts {
			gap := current.sub(waySpace(x.Realm, b[0])).length() - x.rim() - chartLimit(x.Realm, b[0])
			closest.consider("小行星带", gap, 1000)
		}
	}
	for _, f := range h.Yards {
		if f.Indoor || x.Realm != f.Realm || f.expired(now) || f.received(now) || f.mobile() {
			continue
		}
		var gap float64
		if f.Way == x.Way {
			gap = p.sub(f.plotCenter()).length()
		} else {
			gap = current.sub(f.plotDot()).length()
		}
		closest.consider(f.Title, gap-x.rim()-f.rim(), x.needsGap(f))
	}
	if report != nil && closest.Need != 0 {
		report.Nearest = &closest
	}
	if closest.Gap < int64(closest.Need)*1000 {
		return fmt.Sprintf("距%s外缘 %.3f km，至少需要 %d km", closest.Name, float64(max(0, closest.Gap))/1000, closest.Need)
	}
	return ""
}

// Navigation platforms are surveyed to their anchor. A port may be
// wider than a complete delivery radius, so measure between hulls.
func (x *stead) castAllowance(p *pilot) float64 {
	if !x.portPlot() {
		return 0
	}
	return x.rim() + approachRadius(&p.ship)
}
func (x *stead) castDistance(p *pilot) float64 {
	return x.plotCenter().sub(p.position()).length() - x.castAllowance(p)
}
func (x *stead) castPoint(pilot *pilot) axis3 {
	p := x.plotCenter()
	v := axis3{-1, 0, 0}
	if p.length() > 0 {
		v = p.direction().mul(-1)
	}
	return p.add(v.mul(float64(castingMin+castingMax)/2 + x.castAllowance(pilot)))
}
func (t *workTx) castingRange(x *stead) string {
	if t.local >= 0 {
		return ""
	}
	if t.p.Docked || t.z.info.Orbit != x.Way {
		return "请携带设施离港，前往投放位"
	}
	gap := x.castDistance(t.p)
	if gap < castingMin-1e-9 || gap > castingMax+1e-9 {
		if x.portPlot() {
			return fmt.Sprintf("本舰距预定外缘 %.3f km，请前往 %d 至 %d km 的投放区", max(0., gap), castingMin, castingMax)
		}
		return fmt.Sprintf("本舰距锚点 %.3f km，请前往 %d 至 %d km 的投放区", gap, castingMin, castingMax)
	}
	return ""
}

// A plotted course is a flight order only. No allocation is reserved and
// no material is charged until the captain confirms a fresh signed quote.
func (z *sector) flyToCast(p *pilot, c Command, now int64) string {
	r := c.Work
	if r == nil || r.Site == nil {
		return "请先确认锚点"
	}
	x := &stead{Realm: z.realm(), Item: c.Value, Planet: r.Planet, Owner: p.ID}
	if !x.plotType() {
		return "该型号不支持精确选址"
	}
	if p.Docked || p.crossing() || p.Action == "slip" || p.Action == "jump" || p.receiving() {
		return "请先离港并结束当前航程"
	}
	if why := z.world.hub.plot(x, r.Site, now, nil); why != "" {
		return why
	}
	dst := x.castPoint(p)
	at := &bookmark{x.Way, p.sector, "锚定投放位", dst.x, dst.y, dst.z}
	if x.Way != z.info.Orbit {
		if z.crossingKM(p, x.Way, at) < slipMinKM || !z.routeSignal(p, x.Way, 0) {
			return "当前无法前往投放位"
		}
		p.Fix = at
		z.aimDeparture(p, 0)
	} else {
		gap := p.position().sub(x.plotCenter()).length()
		if gap >= castingMin && gap <= castingMax {
			return "已在投放区内"
		}
		move := Command{Op: "move", Item: x.Way, Origin: p.sector + 1, X: dst.x, Y: dst.y, Z: dst.z}
		end := Entity{ID: localFix, Kind: "bookmark", Name: at.Name, X: dst.x, Y: dst.y, Z: dst.z}
		if distance(&p.ship, &end) >= slipMinKM {
			move.Op = "slipMark"
		}
		if z.veilBlock(p, move) || z.restricted(p, move) || z.held(p, move.Op, now) {
			return "本舰当前无法前往投放位"
		}
		if move.Op == "move" {
			z.command(p, move)
		} else {
			if p.Energy < slipCost {
				return "滑跃需要 35 点能量"
			}
			p.slipToMark(end)
		}
	}
	p.notice("前往锚定投放位 · 抵达后请核对锚点并确认部署")
	return ""
}

// Survey and production use the same clockwise-from-north bearing.
func siteHeading(from, to int) heading {
	direction := heliocentric(from, to)
	direction.y = -direction.y
	return initialHeading.turned(direction)
}
func (x *stead) installedFace() heading {
	if x.rotatable() && x.Azimuth != 0 {
		return heading{100 * x.Azimuth, 0}
	}
	if x.Item == relayItem && x.Drive.Bearing > 0 {
		return siteHeading(x.Realm, x.Drive.Bearing-1)
	}
	return heading{}
}
