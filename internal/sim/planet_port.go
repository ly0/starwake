package sim

import (
	"fmt"
	"slices"
)

// A surveyed flat is permanent geography. A landing station is a timed,
// corporation-owned installation with its own title on the same planet.
// Only an orbital customs office or skyhook can receive a construction order.
const landingBuildSeconds = 60

type landingStation struct {
	Former      bool  `json:"former,omitempty"`
	ID          int64 `json:"id"`
	InTrust     bool  `json:"trust,omitempty"`
	Corporation int64 `json:"corp"`
	Anchor      int64 `json:"anchor"`
	Started     int64 `json:"started"`
	Ready       int64 `json:"ready"`
}

type planetDistrict struct {
	Batteries [3]*orbitalBattery `json:"batteries,omitzero"`
	groundTitle
	Annexes  []annexStation     `json:"annexes,omitempty"`
	Estates  []groundEstate     `json:"estates,omitempty"`
	Works    [3]*surfaceWorks   `json:"works"`
	Realm    int                `json:"realm"`
	Planet   int                `json:"planet"`
	Revision int                `json:"revision"`
	Stations [3]*landingStation `json:"stations"`
}

// The planet number is the primary body's index, never a moon address.
func districtKey(realm, planet int) int { return realm*tokenMod + planet }

func stationWorld(realm, planet int) bool {
	if !planetOK(realm, planet) || climate(realm, planet) == 9 || shattered(realm) {
		return false
	}
	body, ok := bodyAt(realm, planet)
	return ok && body.Planet == planet && body.Moon == 0 && body.Terrain >= 0 && body.Terrain != 1 && body.Terrain != 6
}

func (d *planetDistrict) firstOpening() int64 {
	var first int64
	if d != nil {
		for _, station := range d.Stations {
			if station != nil && (first == 0 || first > station.Ready) {
				first = station.Ready
			}
		}
	}
	return first
}

func (l *ledger) district(realm, planet int) *planetDistrict {
	return l.Districts[districtKey(realm, planet)]
}

// Copy on write. Capture may still be encoding any previously published site.
func (h *clearingHouse) publishDistrict(d *planetDistrict) {
	if h.Districts == nil {
		h.Districts = make(map[int]*planetDistrict)
	}
	d.Revision++
	h.Districts[districtKey(d.Realm, d.Planet)] = d
}

func (l *ledger) validateDistricts() error {
	used := make(map[int64]bool)
	for key, d := range l.Districts {
		if d == nil || !stationWorld(d.Realm, d.Planet) || key != districtKey(d.Realm, d.Planet) ||
			d.Revision <= 0 || d.Revision > 1<<30 || d.firstOpening() == 0 || !l.legalDistrict(d, used) || !l.validBatteries(d, used) {
			return fmt.Errorf("无效的行星开拓区 %d", key)
		}
		b, _ := bodyAt(d.Realm, d.Planet)
		chart := airChart(b)
		sites := chart.Sites
		if !d.validMonuments(chart) {
			return fmt.Errorf("行星巨构登记无效 %d", key)
		}
		for i := range d.count() {
			area, s, m := d.lot(i)
			if area < 0 || area >= 3 || i >= 3 && s == nil {
				return fmt.Errorf("登陆分站登记无效 %d", key)
			}
			if m != nil && !m.valid(d.Realm, d.Planet, siteGrid(sites[area]), s) {
				return fmt.Errorf("行星产线无效 %d", key)
			}
			if s == nil {
				continue
			}
			if s.ID <= 0 || s.ID > l.Serial || used[s.ID] || l.Yards[s.ID] != nil || s.InTrust != (s.Corporation == 0) || !s.InTrust && l.Network.Charters[s.Corporation] == nil ||
				s.Anchor <= 0 || s.Anchor >= s.ID || s.Started <= 0 || s.Ready != s.Started+landingBuildSeconds || s.Ready > 1<<52 {
				return fmt.Errorf("行星登陆站登记不完整 %d", key)
			}
			if x := l.Yards[s.Anchor]; x != nil && (x.Realm != d.Realm || x.Planet != d.Planet || x.model().Branch != "orbit") {
				return fmt.Errorf("登陆站与轨道设施不匹配 %d", key)
			}
			used[s.ID] = true
		}
	}
	return nil
}

func (h *clearingHouse) planetAnchor(realm, planet int) *stead {
	for _, x := range h.Yards {
		if x.Realm == realm && x.Planet == planet && x.model().Branch == "orbit" {
			return x
		}
	}
	return nil
}

func groundLink(x *stead, now int64) bool {
	return x != nil && !x.InTrust && x.Corporation > 0 && !x.expired(now) && x.built(now) && x.Retirement == 0 && x.Reinforced <= now
}

type districtRead struct {
	Survey  monumentPlan     `json:"survey"`
	Ring    ringReport       `json:"ring"`
	Title   districtReport   `json:"title"`
	Pads    []int            `json:"pads"`
	Bond    *orbitalBond     `json:"bond,omitempty"`
	Works   []worksRead      `json:"works"`
	Costs   [bayCount]int    `json:"costs"`
	Watts   [bayCount]int    `json:"watts"`
	Names   [bayCount]string `json:"names"`
	Step    int64            `json:"step"`
	Terrain int              `json:"terrain"`
	Areas   [3]fieldPoint    `json:"areas"`

	Allowed     bool              `json:"allowed"`
	Label       string            `json:"label,omitempty"`
	Reason      string            `json:"reason,omitempty"`
	Orbit       int64             `json:"orbit,omitempty"`
	Route       int               `json:"route,omitempty"`
	Operator    string            `json:"operator,omitempty"`
	Corporation int64             `json:"corp,omitempty"`
	Above       bool              `json:"above,omitempty"`
	Overhead    bool              `json:"overhead,omitempty"`
	Opened      int64             `json:"opened,omitempty"`
	Revision    int               `json:"revision,omitempty"`
	Stations    []*landingStation `json:"stations"`
	Banners     []string          `json:"banners"`
	Wait        int               `json:"wait"`
}

func (t *workTx) landingPermit(x *stead, realm, planet int) string {
	if t.h.SurveySchool {
		return "演习港由教官维护"
	}
	if !stationWorld(realm, planet) {
		return "这颗行星没有可建设的固体地表"
	}
	if schoolSpace(realm) {
		return "归航学区不开放军团建站"
	}
	g := t.h.Network.member(t.p.ID)
	d := t.h.district(realm, planet)
	switch {
	case x == nil:
		return "先在这颗行星部署轨道海关或吊港"
	case !groundLink(x, t.now):
		return "等待轨道设施建成并恢复运行"
	case g == nil:
		return "须由军团部署登陆站"
	case t.h.otherSovereign(g, realm):
		return "该星系由其他阵营持有主权"
	case g.ID != x.Corporation && (d == nil || d.Owner == 0 || d.Owner != x.Corporation):
		return "须由控制本行星轨道设施的军团部署"
	case g.ID != x.Corporation && !t.h.canSettle(d, g):
		return "行星所有军团未向本军团开放建站"
	case g.Members[t.p.ID] < 2:
		return "请由团长或执行官核对建站"
	case g.Founded+anchorWeek > t.now:
		return "军团成立满七天后可部署登陆站"
	}
	return ""
}

func (t *workTx) districtRead(realm, planet, raw int) *districtRead {
	if !stationWorld(realm, planet) || t.h.SurveySchool {
		return nil
	}
	x := t.h.planetAnchor(realm, planet)
	d := t.h.district(realm, planet)
	note := t.landingPermit(x, realm, planet)
	r := &districtRead{Allowed: note == "", Reason: note, Opened: d.firstOpening(), Wait: landingBuildSeconds}
	b, _ := bodyAt(realm, planet)
	chart := airChart(b)
	r.Terrain, r.Areas = b.Terrain, chart.Sites
	r.Survey = d.monumentSurvey(chart)
	r.Overhead = t.overPlanet(realm, planet)
	if x != nil {
		r.Orbit, r.Route, r.Label, r.Above = x.ID, x.Way, x.Title, groundLink(x, t.now)
		if g := t.h.Network.Charters[x.Corporation]; g != nil && !x.InTrust {
			r.Operator, r.Corporation = g.Name, g.ID
		}
	}
	r.Title = t.titleRead(d, x, realm, planet)
	n := d.count()
	r.Stations = make([]*landingStation, n)
	r.Banners = make([]string, n)
	r.Works = make([]worksRead, n)
	r.Pads = make([]int, n)
	for i := range n {
		r.Pads[i], r.Stations[i], _ = d.lot(i)
	}
	if d != nil {
		r.Revision = d.Revision
		for i, s := range r.Stations {
			if s != nil {
				if g := t.h.Network.Charters[s.Corporation]; g != nil {
					r.Banners[i] = g.Name
				} else {
					r.Banners[i] = "中立托管"
				}
			}
		}
	}
	r.Ring = t.ringReading(d, x, r, realm)
	t.worksRead(r, d, x, realm, planet, raw)
	return r
}

func (t *workTx) buildLanding() string {
	r, h, p, q := t.req, t.h, t.p, t.q
	realm, planet := r.Sector, r.Planet
	if !stationWorld(realm, planet) || r.Slot < 0 || r.Slot >= 3 {
		return "请在可建设的行星选择勘察区"
	}
	x := h.planetAnchor(realm, planet)
	if why := t.landingPermit(x, realm, planet); why != "" {
		return why
	}
	if r.Ticket != x.ID {
		return "轨道设施已变更，请重新核对"
	}
	if t.z.realm() != realm || farKind(t.z.info.Orbit) == abyss {
		return "请先到达该行星所在星系"
	}
	old := h.district(realm, planet)
	d := planetDistrict{Realm: realm, Planet: planet}
	if old != nil {
		d = *old
	}
	if d.Revision >= 1<<30 {
		return "该行星的设施登记已满"
	}
	g := h.Network.member(p.ID)
	annex := r.Mode == "annex"
	if d.Stations[r.Slot] != nil {
		if !annex || !d.sharedStrip(x, g) {
			return "该选址已有登陆站或正在施工"
		}
	} else if r.Mode != "" {
		return "请选择空置勘察区部署登陆站"
	}
	id := matchCenter(climate(realm, planet))
	if id <= 0 || t.item == nil || t.item.ID != id {
		return "需要与行星环境匹配的指挥中心"
	}
	switch {
	case p.Docked && t.local >= 0:
		q.Changes = stockpile{id: -1}
		q.Charge = 250
	case !p.Docked && !p.crossing() && p.Action == "idle" && (t.overPlanet(realm, planet) || x.inRange(t.z, p, 5)):
		if p.Active == 5 && p.Truss[id] > 0 {
			q.Bulk = stockpile{id: -1}
		} else {
			q.Cargo = stockpile{id: -1}
		}
	default:
		return "请停靠本星系空间站，或携带指挥中心抵达行星轨道或设施 5 km 内"
	}
	q.Label = fmt.Sprintf("部署军团登陆站 · %s · %c-%02d", outerName(realm, planet), 'A'+r.Slot, r.Slot+1)
	q.Warning = fmt.Sprintf("消耗 %s × 1。%d 秒后接通地面港，归%s所有。建站不会自动取得整颗行星。", product(id).Name, landingBuildSeconds, g.Name)
	q.Scale, q.Wait = d.Revision, landingBuildSeconds
	q.Service = g.ID
	if annex {
		q.Label = fmt.Sprintf("增设登陆分站 · %s · %c-0%d", outerName(realm, planet), 'A'+r.Slot, r.Slot+1)
		q.Warning += " 分站共用跑道，独立出资和生产，不接管原有设施。"
	}
	q.Warning += " 其他军团一旦申领成功，地表设施和库存将转归占领方。"
	t.apply = func(_ *holding) {
		s := &landingStation{ID: h.next(), Corporation: g.ID, Anchor: x.ID, Started: t.now, Ready: t.now + landingBuildSeconds}
		if annex {
			d.Annexes = append(slices.Clone(d.Annexes), annexStation{r.Slot, s, nil})
		} else {
			d.Stations[r.Slot] = s
		}
		h.publishDistrict(&d)
		g.note(t.now, p.sector, p.ship.Name+" · "+q.Label, 0)
	}
	return ""
}
func (t *workTx) overPlanet(realm, planet int) bool {
	return !t.p.Docked && t.z.realm() == realm && (t.z.info.Orbit == mainLane(realm, planet) || stationWorld(realm, planet) && t.z.info.Orbit == bodyWay(realm, planet))
}

func bodyWay(realm, planet int) int {
	b, ok := bodyAt(realm, planet)
	if !ok {
		return -1
	}
	return b.orbit()
}

// A zero mask denotes untouched terrain. Nil is the standard exercise
// chart used by the flight trainer and by terrain-only rendering tools.
type landingPermit struct {
	projects       monumentStates
	SurfaceVersion uint64    `json:"surfaceVersion,omitempty"`
	Guns           uint8     `json:"guns,omitempty"`
	Risky          bool      `json:"risky,omitempty"`
	Mills          [3]uint16 `json:"mills"`
	Built          uint8     `json:"built"`
	Open           uint8     `json:"open"`
	Operators      [3]string `json:"operators"`
}

func (c *descentChart) station(i int) bool {
	return i >= 0 && i < 3 && (c.Ports == nil || c.Ports.Built&(1<<i) != 0)
}
func (c *descentChart) authorized(i int) bool {
	return c.Ports == nil || i >= 0 && i < 3 && c.Ports.Open&(1<<i) != 0
}
func (h *clearingHouse) permits(c *descentChart, id string, now int64) landingPermit {
	var v landingPermit
	if !c.solid() || c.Moon {
		return v
	}
	if h.SurveySchool {
		v.Built, v.Open = 7, 7
		return v
	}
	if d := h.district(c.Realm, c.Body); d != nil {
		open := h.canBerth(d, h.Network.member(id))
		for k := range d.count() {
			i, s, m := d.lot(k)
			if s == nil || s.Ready > now {
				continue
			}
			v.Built |= 1 << i
			if open {
				v.Open |= 1 << i
			}
			if m != nil {
				skyline := m.skyline(c, i, now)
				powered := skyline&millPowered != 0
				v.projects.add(i, m, powered && !s.InTrust, now)
				if v.Mills[i] == 0 || powered {
					v.Mills[i] = skyline
				}
			}
			if v.Operators[i] != "" {
				continue
			}
			if g := h.Network.Charters[s.Corporation]; g != nil {
				v.Operators[i] = g.Name
			} else {
				v.Operators[i] = "中立托管"
			}
		}
	}
	return v
}
func (z *sector) approachChart(c *descentChart, id string, now int64) *descentChart {
	if !c.solid() {
		return c
	}
	h := &z.world.hub
	h.Lock()
	if h.SurveySchool {
		h.Unlock()
		if len(c.Monuments) == 0 {
			school := *c
			school.Monuments = c.monuments(monumentStates{}, true)
			return &school
		}
		return c
	}
	v := h.permits(c, id, now)
	if d := h.district(c.Realm, c.Body); d != nil && !c.Moon && d.poweredBy(h.planetAnchor(c.Realm, c.Body), now) {
		for i, x := range d.Batteries {
			if x.active(now) {
				v.Guns |= 1 << i
				if p := z.players[id]; p != nil && h.foreignShip(d, x, p, now) {
					v.Risky = true
				}
			}
		}
	}

	blocks, requests := z.groundLots(h, c, now)
	var corp int64
	if g := h.Network.member(id); g != nil {
		corp = g.ID
	}
	h.Unlock()
	if blocks != nil && blocks != z.parcels {
		blocks.place(c, requests)
	}
	z.parcels = blocks
	var flight *nearFlight
	if p := z.players[id]; p != nil {
		flight = p.nearFlight
	}
	sites := blocks.visible(c, id, corp, flight)
	if c.Ports != nil {
		v.SurfaceVersion = c.Ports.SurfaceVersion
	}
	changed := c.Ports == nil || v.projects != c.Ports.projects
	if changed && (c.Ports != nil || v.projects != (monumentStates{})) || !slices.Equal(c.Buildings, sites) {
		v.SurfaceVersion++
	}
	if c.Ports != nil && *c.Ports == v && blocks == c.parcels {
		return c
	}
	chart := *c
	chart.Ports = &v
	chart.Buildings = sites
	if changed {
		chart.Monuments = c.monuments(v.projects, false)
	}
	chart.parcels = blocks
	return &chart
}

// Refresh a pilot's small, private clearance record. The chart, geology
// and animals are shared, but access to an apron need not be. Never spawn
// a newly finished building inside a parked or low-flying vessel.
func (z *sector) syncStations(p *pilot, e *nearFlight, now int64) {
	c := e.world
	if c == nil || c.Ports == nil || !c.solid() {
		return
	}
	updated := z.approachChart(c, p.ID, now)
	e.construction = false
	if updated == c {
		return
	}
	e.construction = updated.pendingRoof(c, e)
	if updated.terminalHit(e.At, e.Height-32, e.At, e.Height+92) && !c.terminalHit(e.At, e.Height-32, e.At, e.Height+92) {
		e.construction = true
	}
	for i, b := range c.Sites {
		if !c.industrial(i) && updated.industrial(i) && e.Height < b.H+26 {
			for _, roof := range worksRoofs {
				spot := b.At.offsetMeters(roof[0], roof[1], c.Radius)
				if gap, _ := e.At.fix(spot, c.Radius); gap < roof[3]+flightSpan+2 {
					e.construction = true
					break
				}
			}
		}
		if !c.station(i) && updated.station(i) && e.Height < b.H+100 {
			d, _ := e.At.fix(b.At, c.Radius)
			if d < 160 {
				e.construction = true
				break
			}
		}
	}
	if !e.construction {
		e.world = updated
	} else if c.Ports.Open&^updated.Ports.Open != 0 {
		// A delayed model swap must never extend a revoked clearance.
		temp, copyPorts := *c, *c.Ports
		copyPorts.Open &= updated.Ports.Open
		temp.Ports = &copyPorts
		e.world = &temp
	}
	if e.Phase == "settle" && (e.construction || e.Surface.Site >= 0 && !updated.authorized(e.Surface.Site)) {
		e.armBrake()
		e.say("着陆区状态变化 · 自动复飞")
		e.liftOff()
	}
}

func (l *ledger) landOpen(realm, planet int, now int64) bool {
	if l.SurveySchool || !stationWorld(realm, planet) {
		return true
	}
	ready := l.district(realm, planet).firstOpening()
	return ready > 0 && ready <= now
}

func orbitalPickup(action string) bool { return action == "piReceive" || action == "piCollect" }

// Pre-station saves keep their pins, material, routes and remaining cycle.
// Dormant time cannot be cashed out as a backlog on opening day. Orbital
// launches still expire on wall time, and belong to the original shipper.
func (l *ledger) freezeLegacyLand(now int64) {
	for _, a := range l.Markets.Investors {
		for _, c := range a.farms() {
			if c.Suspended == 0 && !l.landOpen(c.Sector, c.Planet, now) {
				c.Suspended = now
				for _, f := range c.Pins {
					if f.Next != 0 {
						c.Suspended = min(c.Suspended, f.Next)
					}
				}
			}
		}
	}
}
func (l *ledger) settleLand(c *colony, now int64) *colony {
	if !l.landOpen(c.Sector, c.Planet, now) {
		if !slices.ContainsFunc(c.Launches, func(l containerOrbit) bool { return l.Until <= now }) {
			return c
		}
		d := c.copy()
		d.Launches = slices.DeleteFunc(d.Launches, func(l containerOrbit) bool { return l.Until <= now })
		return d
	}
	d := c.copy()
	if d.Suspended != 0 {
		delay := max(0, l.district(d.Sector, d.Planet).firstOpening()-d.Suspended)
		for i := range d.Pins {
			f := &d.Pins[i]
			if f.Next == 0 {
				continue
			}
			f.Started += delay
			f.Next += delay
			if f.End > 0 {
				f.End += delay
			}
		}
		d.Suspended = 0
	}
	d.advance(now)
	return d
}

// A disbanded charter has already given up its orbital infrastructure.
// Leave the pads in public trust. Removing them would strand other pilots
// and delete the only logistics route for unrelated surface colonies.
func (h *clearingHouse) releaseLandings(corp int64) {
	for _, previous := range h.Districts {
		d := *previous
		changed := false
		if d.Owner == corp {
			d.groundTitle = groundTitle{}
			d.safeBatteries()
			changed = true
		}
		for k := range d.count() {
			_, station, m := d.lot(k)
			if station == nil || station.Corporation != corp {
				continue
			}
			s := *station
			s.Corporation = 0
			s.InTrust = true
			s.Former = true
			d.modify(k, &s, m)
			changed = true
		}
		if changed {
			h.publishDistrict(&d)
		}
	}
}
