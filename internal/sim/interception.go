package sim

import (
	"fmt"
	"maps"
	"math"
	"slices"
	"sync/atomic"
)

// Sector commands arrive both under a ledger lock and on independent
// flight workers. Never acquire a destination lock or the ledger to ask
// what fields were live on the instant the pilot pressed warp. A catalog
// revision owns its slices and contains no actor pointers or pilot IDs.
type netIndex struct {
	serial  atomic.Int64
	moving  atomic.Pointer[netMap]
	tick    atomic.Uint64
	next    atomic.Uint64
	current atomic.Pointer[netMap]
}
type netMap map[mouth][]catchField

type catchField struct {
	ProbeEnd    uint64
	Integrity   int
	ID          int64
	Item        int
	Center      axis3
	Radius      float64
	From, Until int64
}

func mobileNet(x *stead) bool {
	return x != nil && !x.Indoor && x.model().Branch == "mobile" && x.model().Role == "snare"
}
func fieldOf(x *stead) catchField {
	until := x.MaxAge
	if x.Retirement > 0 && (until == 0 || x.Retirement < until) {
		until = x.Retirement
	}
	return catchField{ID: x.ID, Item: x.Item, Center: x.plotCenter(), Radius: x.model().Stats["scramble"] * .001, From: x.Finish, Until: until}
}
func (n *netIndex) reset(yards map[int64]*stead) {
	m := netMap{}
	for _, x := range yards {
		if mobileNet(x) {
			k := mouth{x.Realm, x.Way}
			m[k] = append(m[k], fieldOf(x))
		}
	}
	n.current.Store(&m)
}
func (n *netIndex) publish(prev, x *stead) {
	if !mobileNet(prev) && !mobileNet(x) {
		return
	}
	if mobileNet(x) && mobileNet(prev) && prev.Realm == x.Realm && prev.Way == x.Way && fieldOf(prev) == fieldOf(x) {
		return
	}
	m := netMap{}
	if c := n.current.Load(); c != nil {
		m = maps.Clone(*c)
	}
	if mobileNet(prev) {
		k := mouth{prev.Realm, prev.Way}
		list := slices.DeleteFunc(slices.Clone(m[k]), func(q catchField) bool { return q.ID == prev.ID })
		if len(list) == 0 {
			delete(m, k)
		} else {
			m[k] = list
		}
	}
	if mobileNet(x) {
		k := mouth{x.Realm, x.Way}
		m[k] = append(slices.Clip(m[k]), fieldOf(x))
	}
	n.current.Store(&m)
}
func (n *netIndex) fields(realm, way int) []catchField {
	if v := n.current.Load(); v != nil {
		return (*v)[mouth{realm, way}]
	}
	return nil
}
func (q catchField) active(now int64) bool {
	return q.Radius > 0 && q.From <= now && (q.Until == 0 || q.Until > now)
}
func (p *pilot) bypassNet() bool {
	return p.Active >= 0 && p.Active < len(codex.Hulls) && (codex.Hulls[p.Active].BubbleImmune || p.running(nullifierRole) != nil)
}

const dragWindowKM = 500.0

// A slip ends in the same local coordinate frame. A crossing may start
// many AU away. Retain its original direction and the deployment clock
// together so a new field cannot retroactively move an accepted flight.
type netOrder struct {
	book     *netMap
	at       int64
	from     axis3
	screened bool
}

func (p *pilot) trackNets(action string) {
	p.approachNet = netOrder{}
	if action != "spool" && action != "align" || p.grid == nil || p.grid.world == nil {
		return
	}
	p.observeNets(action == "align")
}

func (p *pilot) observeNets(local bool) {
	z := p.grid
	p.approachNet = netOrder{at: z.world.now(), screened: p.running(nullifierRole) != nil}
	if p.bypassNet() {
		return
	}
	m := z.world.hub.nets.routes()
	if m == nil || len(*m) == 0 {
		return
	}
	pt := p.position()
	if !local {
		pt = z.chartPosition(&p.ship)
	}
	p.approachNet = netOrder{book: m, at: z.world.now(), from: pt}
}

// Only the receiving pilot learns the changed exit. No pilot name,
// hidden grid state or inventory is sent to the requesting client.
type netContact struct {
	Item   int `json:"item"`
	Shift  int `json:"shift"` // signed metres, positive beyond planned stop
	Radius int `json:"radius"`
}

func (n *netContact) message() string {
	if n == nil {
		return ""
	}
	label := "提前截停"
	if n.Shift > 0 {
		label = "越点牵引"
	}
	return fmt.Sprintf("牵滞场 · %s %.3f km · 已取消后续指令", label, math.Abs(float64(n.Shift))/1000)
}

// Minimize the *entry* coordinate, not distance to the generator or
// the absolute shift. Use km relative to the requested point, keeping
// metre resolution when the departure lies billions of km upstream.
func (o netOrder) crossing(key mouth, end, dir axis3, length float64) (axis3, *netContact) {
	if o.book == nil || length <= 0 || dir == (axis3{}) {
		return end, nil
	}
	best := math.Inf(1)
	var winner catchField
	for _, f := range (*o.book)[key] {
		if !f.active(o.at) {
			continue
		}
		center := f.Center.sub(end)
		parallel := center.dot(dir)
		if math.Abs(parallel) > dragWindowKM+f.Radius+1e-8 {
			continue
		}
		perp := center.cross(dir)
		h := f.Radius*f.Radius - perp.dot(perp)
		if h < -1e-9 {
			continue
		}
		entry := parallel - math.Sqrt(max(0, h))
		if entry <= -length || math.Abs(entry) > dragWindowKM+1e-8 {
			continue
		}
		if entry < best || entry == best && f.ID < winner.ID {
			best, winner = entry, f
		}
	}
	if winner.ID == 0 {
		return end, nil
	}
	at := end.add(dir.mul(best))
	// A field may straddle the outer edge of a flight grid. The path to
	// the requested stop is inside the grid. Clip along that same path,
	// never independently on three axes, and only if still in the sphere.
	if !fitsChart(hostStar(key.Realm), key.Way, at.x, at.y, at.z) {
		lo, hi := 0., 1.
		for i := 0; i < 48; i++ {
			mid := (lo + hi) / 2
			p := end.add(dir.mul(mid * best))
			if fitsChart(hostStar(key.Realm), key.Way, p.x, p.y, p.z) {
				lo = mid
			} else {
				hi = mid
			}
		}
		best *= lo
		at = end.add(dir.mul(best))
		if at.sub(winner.Center).length() > winner.Radius+1e-8 {
			return end, nil
		}
	}
	return at, &netContact{winner.Item, int(math.Round(best * 1000)), int(math.Round(winner.Radius * 1000))}
}

func (z *sector) insideNet(p *pilot, now int64) bool {
	if z == nil || z.world == nil || p.Docked || p.bypassNet() {
		return false
	}
	return z.netContains(p.position(), now)
}
func (z *sector) netContains(point axis3, now int64) bool {
	for _, f := range z.world.hub.nets.volumes(mouth{z.realm(), z.info.Orbit}) {
		if f.active(now) && point.sub(f.Center).length() <= f.Radius+1e-9 {
			return true
		}
	}
	return false
}
func (z *sector) firmament(p *pilot, op string) bool {
	switch op {
	case "slip", "slipMark", "returnMark", "arrivalOrbit", "transferOrbit", "spool":
	default:
		return false
	}
	if !z.insideNet(p, z.world.now()) {
		return false
	}
	p.notice("牵滞场内无法起跳，请先驶出场界")
	return true
}

func (z *sector) catchLanding(p *pilot, wing *Wing, drop *WingSeat) (*WingSeat, *netContact) {
	if p.approachNet.at == 0 {
		// A fleet launches atomically at the commander's commit, not when a
		// member turns to face the destination.
		p.observeNets(false)
	}
	order := p.approachNet
	if order.book == nil {
		return drop, nil
	}
	id, to := z.info.ID, p.voyage.To
	key := mouth{realmOf(id, to), to}
	if len((*order.book)[key]) == 0 {
		return drop, nil
	}
	anchor := radialAnchor(id, to)
	if farAddress(to) && shelterIndex(id, to) < 0 {
		anchor = Entity{}
	}
	var end axis3
	if drop != nil {
		end = drop.point()
	} else if wing != nil {
		for _, v := range wing.Seats {
			if v.Pilot == p.ID {
				end = v.point()
				break
			}
		}
	} else {
		end = p.destination(id, z.info.Orbit, &anchor)
	}
	goal := waySpace(id, to).add(axis3{end.x - anchor.X, anchor.Y - end.y, end.z - anchor.Z})
	point, contact := order.crossing(key, end, chartDirection(order.from, goal), goal.sub(order.from).length())
	if contact == nil {
		return drop, nil
	}
	// Strip queued docking and gate transit. The selected endpoint is a
	// private position, never a port clearance or a gate permit.
	p.GateMode, p.OrbitKM, p.Lane = "", 0, 0
	p.voyage.After, p.voyage.Gate, p.voyage.Citadel = "", 0, 0
	p.Inbound = nil
	p.Fix = &bookmark{Orbit: to, ID: id, Name: "牵滞场边界", X: point.x, Y: point.y, Z: point.z}
	if wing != nil {
		return &WingSeat{Pilot: p.ID, X: point.x, Y: point.y, Z: point.z}, contact
	}
	return nil, contact
}

// Choose an ordinary thrust order on the server. Intersect the ray with
// every live volume, including those only partly overlapping the one
// containing the ship. Leave room for the helm to brake beyond the last
// connected interval. A route through a station or out of bounds is invalid.
func (z *sector) leaveField(p *pilot, now int64) (axis3, bool) {
	for _, e := range z.nodes {
		if e == &p.ship {
			p.notice("拦截场随本舰移动，请先停止发生器")
			return axis3{}, false
		}
	}
	if !z.insideNet(p, now) {
		p.notice("本舰已脱离牵滞，不更改当前航向")
		return axis3{}, false
	}
	all := z.world.hub.nets.volumes(mouth{z.realm(), z.info.Orbit})
	pos, space := p.position(), p.flightSpace()
	type segment struct{ start, stop float64 }
	intervals := make([]segment, 0, len(all))
	best := math.Inf(1)
	var course axis3
	check := func(dir axis3) {
		if dir == (axis3{}) {
			return
		}
		intervals = intervals[:0]
		for _, f := range all {
			if !f.active(now) {
				continue
			}
			d := f.Center.sub(pos)
			r := f.Radius + .25
			line := d.dot(dir)
			if line-r > best || line+r <= 0 {
				continue
			}
			across := d.cross(dir)
			h := r*r - across.dot(across)
			if h < 0 {
				continue
			}
			reach := math.Sqrt(h)
			if line+reach <= 0 {
				continue
			}
			intervals = append(intervals, segment{line - reach, line + reach})
		}
		slices.SortFunc(intervals, func(a, b segment) int {
			if a.start < b.start {
				return -1
			}
			if a.start > b.start {
				return 1
			}
			return 0
		})
		step := 0.
		for _, s := range intervals {
			if s.start > step {
				break
			}
			step = max(step, s.stop)
		}
		if step <= 0 || step >= best-1e-8 {
			return
		}
		delta := dir.mul(step)
		point := pos.add(delta)
		if !space.holds(point) || space.body.cast(pos, delta, space.radius).hit() {
			return
		}
		best, course = step, point
	}
	// Exact radial exits for isolated spheres, and the closest point of
	// each intersection circle for overlapping spheres. Include stationary
	// cases and alternate headings for a nearby wall or volume boundary.
	for i, a := range all {
		if !a.active(now) {
			continue
		}
		delta := pos.sub(a.Center)
		r := a.Radius + .25
		if delta.length() > r {
			continue
		}
		check(delta.direction())
		for _, b := range all {
			if b.ID == a.ID || !b.active(now) {
				continue
			}
			v := b.Center.sub(a.Center)
			d, s := v.length(), b.Radius+.25
			if d <= math.Abs(r-s) || d >= r+s {
				continue
			}
			u := v.direction()
			along := (d*d + r*r - s*s) / (2 * d)
			perp := delta.sub(u.mul(delta.dot(u)))
			if perp.length() < 1e-8 {
				perp = u.cross(axis3{z: 1})
				if perp.length() < 1e-8 {
					perp = u.cross(axis3{x: 1})
				}
			}
			point := a.Center.add(u.mul(along)).add(perp.direction().mul(math.Sqrt(max(0., r*r-along*along))))
			check(point.sub(pos).direction())
		}
		if i == 0 && len(all) == 1 && !math.IsInf(best, 1) {
			return course, true
		}
	}
	for _, dir := range []axis3{{x: 1}, {x: -1}, {y: 1}, {y: -1}, {z: 1}, {z: -1}} {
		check(dir)
	}
	for i := range 96 {
		c := (float64(i)+.5)/48 - 1
		ca := math.Sqrt(1 - c*c)
		sn, cs := math.Sincos(float64(i) * 2.3999632297)
		check(axis3{cs * ca, sn * ca, c})
	}
	if math.IsInf(best, 1) {
		p.notice("场界附近没有净空直航路线，请手动操舵")
		return axis3{}, false
	}
	return course, true
}

// Scene coordinates are compressed into ten-metre cells. Near a rim,
// rounding two positions independently can invert a UI decision. Report
// exact containment separately, and do not replicate other ships' status.
type netReading struct {
	Screened bool   `json:"screened,omitempty"`
	Source   string `json:"source"`
	Margin   int    `json:"margin"`
	Depth    int    `json:"depth"`
	Immune   bool   `json:"immune,omitempty"`
}

func (z *sector) readNet(p *pilot, now int64) netReading {
	v := netReading{Screened: p.approachNet.screened && (p.Action == "align" || p.Action == "spool")}
	if p.Docked || p.crossing() || p.Action == "slip" || len(z.posts)+len(z.probeActors)+len(z.nodes) == 0 {
		return v
	}
	low := math.Inf(1)
	var winner int64
	for _, f := range z.world.hub.nets.volumes(mouth{z.realm(), z.info.Orbit}) {
		actor := z.beaconFor(f)
		if actor == nil || !f.active(now) {
			continue
		}
		margin := p.position().sub(f.Center).length() - f.Radius
		if margin <= 1e-9 {
			v.Depth++
		}
		if margin < low || margin == low && f.ID < winner {
			low, winner, v.Source = margin, f.ID, actor.ID
		}
	}
	if winner != 0 {
		v.Margin = int(math.Round(1000 * low))
		v.Immune = p.bypassNet()
	}
	return v
}

// A guide boat travels in its own lane. The passenger's passive immunity
// does not extend to the escort and vice versa.
func (z *sector) launchNet(p *pilot, b *pilotBoat) {
	book, now := z.world.hub.nets.routes(), z.world.now()
	p.approachNet = netOrder{at: now, screened: p.running(nullifierRole) != nil}
	if book == nil || len(*book) == 0 {
		return
	}
	if !p.bypassNet() {
		p.approachNet = netOrder{book: book, at: now, from: z.chartPosition(&p.ship)}
	}
	if codex.Hulls[launchClass].BubbleImmune {
		return
	}
	id, to := z.info.ID, p.voyage.To
	home := radialAnchor(id, to)
	o := netOrder{book: book, at: now, from: z.chartPosition(&b.Entity)}
	seat := &b.group.Seats[1]
	end := seat.point()
	goal := waySpace(id, to).add(offsetAtGrid(end, &home))
	pt, contact := o.crossing(mouth{id, to}, end, chartDirection(o.from, goal), goal.sub(o.from).length())
	if contact != nil {
		seat.X, seat.Y, seat.Z, seat.ShiftM = pt.x, pt.y, pt.z, 0
		b.diverted = true
	}
}
