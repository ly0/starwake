package sim

import (
	"fmt"
	"math"
	"math/rand/v2"
	"slices"
)

// One official interval per observed boundary. Within each half the fracture
// crosses the two veins at a constant velocity in Starwake's coordinate system.
const (
	sweepSpan     int64 = 10 * 3600
	crankTime     int64 = 60
	stableTime    int64 = 300
	prismDistance       = 50
)

type prismShelf struct {
	First  int64  `json:"first,omitempty"`
	Veins  [4]int `json:"veins"`
	Stable int64  `json:"stable,omitempty"`
}
type crystalReading struct {
	Held     int    `json:"held"`
	Room     int    `json:"room"`
	First    int64  `json:"first"`
	Stage    int    `json:"stage"`
	Stock    int    `json:"stock"`
	Edge     int64  `json:"edge"`
	Stable   int64  `json:"stable,omitempty"`
	Target   string `json:"target"`
	Provider int64  `json:"provider,omitempty"`
	Linked   int64  `json:"linked,omitempty"`
	Power    int    `json:"power"`
	Charging int64  `json:"charging,omitempty"`
}
type prismLine struct {
	ID       int64   `json:"id"`
	Range    float64 `json:"range"`
	Distance float64 `json:"distance"`
	Charge   int64   `json:"charge"`
	Ready    int64   `json:"ready"`
	Powered  int     `json:"powered"`
	Left     int     `json:"left"`
}
type prismInfo struct {
	crystalReading
	Feed    int         `json:"feed"`
	Lines   []prismLine `json:"lines,omitempty"`
	Visible bool        `json:"visible"`
}

func (s *surveySite) populateVein() {
	s.Ore = 6 * 600 * (s.Tier + 1)
	for i := range s.Hearts {
		s.Hearts[i] = s.Ore / 6
	}
	for i, v := range [...]int{1480, 2140, 4370, 6880} {
		s.Frontier.Veins[i] = v + int(riftMix(s.Realm+i, int(s.ID))%401)
	}
}
func (s surveySite) validFrontier() bool {
	a := s.Frontier
	if farKind(s.Way) != prismField {
		return a == (prismShelf{})
	}
	if !validSector(s.Realm) || nightClass(s.Realm) < 8 || s.Rooms != 1 || s.Owner != "" || s.ArrayID != 0 || s.Empty != 0 || s.Log != nil {
		return false
	}
	if a.First == 0 {
		if a.Stable != 0 || s.Until != s.Born+72*3600 {
			return false
		}
	} else if a.First < s.Born || a.First >= s.Born+72*3600 || s.Until != a.First+sweepSpan*4 || a.Stable > 0 && (a.Stable <= a.First || a.Stable > s.Until) || a.Stable < 0 {
		return false
	}
	var original = surveySite{ID: s.ID, Realm: s.Realm, Tier: s.Tier}
	original.populateVein()
	for i, n := range a.Veins {
		if n < 0 || n > original.Frontier.Veins[i] || a.First == 0 && n != original.Frontier.Veins[i] {
			return false
		}
	}
	return true
}
func hasOre(way int) bool {
	k := farKind(way)
	return k == outcrop || k == frostField || k == prismField
}
func (s *surveySite) discover(now int64) {
	if farKind(s.Way) != prismField || s.Frontier.First > 0 || !s.live(now) || now < s.Born {
		return
	}
	s.Frontier.First = now
	s.Until = now + sweepSpan*4
}
func (s surveySite) revealed(now int64) bool {
	return s.live(now) && s.Frontier.First != 0 && now >= s.Frontier.First+sweepSpan*2
}
func (s surveySite) edgeIndex(now int64) int {
	if farKind(s.Way) != prismField || s.Frontier.First <= 0 || now < s.Frontier.First || !s.live(now) {
		return -1
	}
	return min(3, int((now-s.Frontier.First)/sweepSpan))
}
func coreAt(n int) axis3 {
	return [...]axis3{{-18, 4, -2}, {-6, -4, 3}, {6, 5, 1}, {18, -6, -3}}[n]
}
func (z *sector) coreID(i int) string { return z.localID(fmt.Sprintf("prism-%d", i+1)) }
func (z *sector) crystal(e *Entity) bool {
	return farKind(z.info.Orbit) == prismField && e != nil && e.Kind == "asteroid" && e.Livery >= 1 && e.Livery <= 4
}
func (p *pilot) phaseFeed() int {
	switch p.Active {
	case 2:
		return 35
	case 5:
		return 50
	case 7:
		return 100
	}
	return 0
}
func (t *workTx) pinPrism(x *stead) string {
	s := t.h.stage(x.Realm, x.Way)
	i := s.edgeIndex(t.now)
	if i < 0 || s.Frontier.Veins[i] == 0 {
		return "相位锚需要已探明且有储量的相位矿场"
	}
	if coreAt(i).sub(axis3{x.Pad[0], x.Pad[1], x.Pad[2]}).length() > prismDistance {
		return "请在当前矿体 50 km 内投放相位锚"
	}
	if t.now+t.item.Placement.Wait+crankTime >= s.Until {
		return "矿场剩余时间不足以启动相位锚"
	}
	x.Policy = "public"
	x.MaxAge = min(x.MaxAge, s.Until)
	return ""
}
func (x *stead) servicesVein(s surveySite, i int, now int64) bool {
	return x != nil && i >= 0 && s.Frontier.Veins[i] > 0 && x.Item == 5033 && x.Realm == s.Realm && x.Way == s.Way && x.Uses < 10 && x.built(now) && coreAt(i).sub(axis3{x.Pad[0], x.Pad[1], x.Pad[2]}).length() <= prismDistance
}
func (z *sector) connectPrism(p *pilot, h *clearingHouse, c Command, now int64) string {
	if p.linkedPrism > 0 && c.Ref == p.linkedPrism && c.Value == 0 {
		p.linkedPrism = 0
		z.refreshFeed(h, h.stage(z.realm(), z.info.Orbit), now)
		return ""
	}
	if c.Value != 1 || p.phaseFeed() == 0 {
		return "只有凿岩鲸、远岫和焚星可提供相位能量"
	}
	if p.linkedPrism != 0 {
		return "请先断开原有相位锚连接"
	}
	s := h.stage(z.realm(), z.info.Orbit)
	i := s.edgeIndex(now)
	x := h.Yards[c.Ref]
	if !x.servicesVein(s, i, now) {
		return "相位锚尚未就绪、距离矿体超过 50 km 或可用次数已耗尽"
	}
	if !x.inRange(z, p, 5) {
		return "请接近相位锚至 5 km 并保持连接"
	}
	p.linkedPrism = x.ID
	z.refreshFeed(h, s, now)
	return ""
}
func (z *sector) forceOf(x *stead) int {
	a := 0
	for _, p := range z.pilots {
		if p.linkedPrism == x.ID && x.inRange(z, p, 5) {
			a += p.phaseFeed()
		}
	}
	return a
}
func (z *sector) refreshFeed(h *clearingHouse, s surveySite, now int64) {
	i := s.edgeIndex(now)
	if z.lode.Stage != i+1 {
		z.charging = nil
	}
	for _, p := range z.pilots {
		if p.linkedPrism == 0 {
			continue
		}
		x := h.Yards[p.linkedPrism]
		if !x.servicesVein(s, i, now) || p.phaseFeed() == 0 || !x.inRange(z, p, 5) {
			p.linkedPrism = 0
			p.notice("相位锚连接已中断")
		}
	}
	if i < 0 {
		z.lode = crystalReading{}
		z.charging = nil
		return
	}
	edge := s.Frontier.First + int64(i+1)*sweepSpan
	q := crystalReading{First: s.Frontier.First, Stage: i + 1, Stock: s.Frontier.Veins[i], Target: z.coreID(i), Stable: s.Frontier.Stable, Edge: edge}
	if q.Stable <= now {
		q.Stable = 0
	}
	// One source at a time, highest input first then oldest link.
	for _, p := range z.pilots {
		x := h.Yards[p.linkedPrism]
		if x == nil {
			continue
		}
		power := z.forceOf(x)
		if power > q.Power || power == q.Power && x.ID < q.Provider {
			q.Provider = x.ID
			q.Power = power
		}
	}
	for id := range z.charging {
		if id != q.Provider || q.Power < 100 || q.Stable > 0 {
			delete(z.charging, id)
		}
	}
	if q.Power >= 100 && q.Stable == 0 {
		if z.charging == nil {
			z.charging = map[int64]int64{}
		}
		if z.charging[q.Provider] == 0 {
			z.charging[q.Provider] = now + crankTime
		}
		q.Charging = z.charging[q.Provider]
		if q.Charging <= now {
			x := h.Yards[q.Provider].clone()
			x.Uses++
			h.publishYard(x)
			s.Frontier.Stable = min(now+stableTime, edge)
			h.setSite(s)
			z.charging = nil
			q.Charging = 0
			q.Stable = s.Frontier.Stable
			z.announce(fmt.Sprintf("虹析岩 %d · 相位稳定，采收效率 100%%", i+1))
		}
	}
	z.lode = q
}
func (z *sector) veinReport(h *clearingHouse, p *pilot, s surveySite, now int64) *prismInfo {
	report := &prismInfo{crystalReading: z.lode, Feed: p.phaseFeed(), Visible: s.revealed(now)}
	report.Linked = p.linkedPrism
	i := s.edgeIndex(now)
	if i < 0 {
		return report
	}
	for _, x := range h.Yards {
		if x.Item != 5033 || x.Realm != s.Realm || x.Way != s.Way || x.expired(now) {
			continue
		}
		target := coreAt(i).sub(axis3{x.Pad[0], x.Pad[1], x.Pad[2]}).length()
		report.Lines = append(report.Lines, prismLine{x.ID, x.distance(z, p), target, z.charging[x.ID], x.Finish, z.forceOf(x), 10 - x.Uses})
	}
	slices.SortFunc(report.Lines, func(a, b prismLine) int { return int(a.ID - b.ID) })
	return report
}
func (z *sector) updateVein(h *clearingHouse, s surveySite, now int64) {
	if s.Frontier.First == 0 {
		s.discover(now)
		h.setSite(s)
	}
	i := s.edgeIndex(now)
	if i < 0 {
		return
	}
	if len(z.rocks) == 0 {
		z.rocks = make([]deposit, 10)
		for j, n := range s.Hearts {
			angle := float64(j) * math.Pi / 3
			k := s.oreAt(j, z.info.Security)
			e := &z.rocks[j].Entity
			*e = Entity{ID: z.localID(fmt.Sprintf("reef-%d", j)), Name: codex.Goods[k].Name + " · 极富集", Kind: "asteroid", Variant: k, HP: n, MaxHP: 600 * (s.Tier + 1), X: 28 * math.Cos(angle), Y: 17 * math.Sin(angle), Z: 4 * math.Sin(2*angle)}
			z.objects[e.ID] = e
		}
	}
	for j := range 4 {
		e := &z.rocks[6+j].Entity
		if i != j || s.Frontier.Veins[i] == 0 {
			if e.ID != "" {
				delete(z.objects, e.ID)
				*e = Entity{}
				z.fresh = true
			}
			continue
		}
		if e.ID != "" {
			continue
		}
		at := coreAt(i)
		*e = Entity{ID: z.coreID(i), Name: fmt.Sprintf("虹析岩 · %d", i+1), Kind: "asteroid", Variant: iridium, Livery: i + 1, HP: s.Frontier.Veins[i], MaxHP: [...]int{1880, 2540, 4770, 7280}[i], X: at.x, Y: at.y, Z: at.z}
		z.objects[e.ID] = e
		z.fresh = true
	}
	z.syncBeacon("quarry", "虹析裂隙", 12+i)
	z.refreshFeed(h, s, now)
}

// The target is a physical object tied to a specific site and epoch. Volume
// is converted to whole 40 m³ units only once. A fractional cycle can produce
// zero; it still costs the entire cycle and cannot be replayed.
func (p *pilot) crystalRoom() int {
	return p.mineralRoom(rainbowStone)
}
func (z *sector) prismCut(e *Entity, volume, limit int, spoil bool) int {
	if limit <= 0 || !z.crystal(e) || e.HP <= 0 || z.objects[e.ID] != e {
		return 0
	}
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	now := z.world.now()
	s := h.stage(z.realm(), z.info.Orbit)
	i := s.edgeIndex(now)
	if i < 0 || e.Livery != i+1 || s.ID != z.pocketID || s.Frontier.Veins[i] != e.HP {
		return 0
	}
	units := limit
	if !spoil {
		litres := volume * 1000
		if s.Frontier.Stable <= now {
			litres /= 10
		}
		rate := product(rainbowStone).Volume
		units = litres / rate
		if rand.IntN(rate) < litres%rate {
			units++
		}
	}
	n := min(e.HP, units, limit)
	if n == 0 {
		return 0
	}
	s.Frontier.Veins[i] -= n
	e.HP -= n
	z.lode.Stock = e.HP
	h.setSite(s)
	z.fresh = true
	return n
}
func (z *sector) heldStock(p *pilot, e *Entity) (int, int) {
	if z.crystal(e) {
		return p.minedUnits(rainbowStone), p.crystalRoom()
	}
	if k := moonLot(e); k != 0 {
		return p.minedUnits(k), p.mineralRoom(k)
	}
	return p.minedUnits(e.Variant), p.miningRoom(e.Variant)
}
func (m miningCycle) title() string {
	if m.Lunar != 0 {
		return product(m.Lunar).Name
	}
	if m.Stone {
		return product(rainbowStone).Name
	}
	return codex.Goods[m.Item].Name
}

// Global intelligence contains no private signature data. Rebuild once per
// second across active grids and map requests, not once per connected pilot.
type beaconNotice struct {
	Code   string `json:"code"`
	Closes int64  `json:"closes"`
	Stage  int    `json:"stage"`
}
type fieldIndex struct {
	stamp int64
	shown map[int]beaconNotice
}

func (h *clearingHouse) surveyLights(now int64) map[int]beaconNotice {
	if h.promoted.stamp != now || h.promoted.shown == nil {
		index := map[int]beaconNotice{}
		for _, site := range h.Sites {
			if farKind(site.Way) == prismField && site.revealed(now) {
				index[site.Realm] = beaconNotice{tagFor(site.ID, site.Realm), site.Until, site.edgeIndex(now) + 1}
			}
		}
		h.promoted = fieldIndex{now, index}
	}
	return h.promoted.shown
}
