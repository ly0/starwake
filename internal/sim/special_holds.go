package sim

import (
	"fmt"
	"maps"
	"math"
	"math/rand/v2"
	"slices"
)

// Holds travel with the specific hull, even when a pilot switches to a pod.
// A newly published deck is immutable. Every movement takes a fresh copy.
type shipDeck struct {
	Frames []retainedHull `json:"frames,omitempty"`
	Fleet  stockpile      `json:"fleet,omitempty"`
	Plant  stockpile      `json:"plant,omitempty"`
	Mining stockpile      `json:"mining,omitempty"`
	Ore    [4]int         `json:"ore,omitempty"`
}

const (
	fleetStore = 1 + iota
	plantStore
	miningStore
)

var bayNames = [...]string{"舰船维护舱", "舰队机库", "基础设施舱", "矿物舱"}

func (d *shipDeck) copy() *shipDeck {
	if d == nil {
		return &shipDeck{}
	}
	return &shipDeck{Frames: slices.Clone(d.Frames), Fleet: d.Fleet.copy(), Plant: d.Plant.copy(), Mining: d.Mining.copy(), Ore: d.Ore}
}

func (d *shipDeck) empty() bool {
	return d == nil || len(d.Frames) == 0 && len(d.Fleet) == 0 && len(d.Plant) == 0 && len(d.Mining) == 0 && d.Ore == [4]int{}
}
func (c *career) setDeck(i int, d *shipDeck) {
	// A proposed boarding may still be rejected after fitting validation.
	// Never mutate a ledger that is shared with that provisional pilot.
	c.Decks = maps.Clone(c.Decks)
	if d.empty() {
		delete(c.Decks, i)
		return
	}
	if c.Decks == nil {
		c.Decks = map[int]*shipDeck{}
	}
	c.Decks[i] = d
}
func (c *career) storedFrames() []retainedHull {
	frames := slices.Clip(c.Lockers)
	if len(c.Decks) != 0 {
		for h := range hullCount {
			if d := c.Decks[h]; d != nil {
				frames = append(frames, d.Frames...)
			}
		}
	}
	return frames
}
func (d *shipDeck) shipSpace() int {
	sum := 0
	for _, k := range d.Frames {
		if k.Hull <= 0 || k.Hull >= hullCount {
			return 1 << 40
		}
		sum += codex.Hulls[k.Hull].Volume
	}
	return sum
}
func canCarry(h, i int) bool {
	if h < 0 || h >= hullCount || i <= 0 || i >= hullCount || h == i || capital(i) || freighter(i) {
		return false
	}
	a, b := codex.Hulls[h], codex.Hulls[i]
	return a.Hangar > 0 && b.Volume > 0 && b.Volume <= a.Hangar && (!capitalIndustry(h) || b.IndustrialPayload)
}
func storesKit(slot int, v *article) bool {
	if v == nil {
		return false
	}
	switch slot {
	case fleetStore:
		return true
	case plantStore:
		return v.Group == "base" || v.Group == "module" || v.Group == "rig" || v.Group == "planet" ||
			v.Role == "heart" || v.Role == "fuel" || v.Role == "isotope" || v.Role == "lunarSalt" || v.Branch == "system" ||
			v.Branch == "advanced" || v.Branch == "compound" || v.Branch == "primary" || v.Role == "moon" || v.Role == "moonCrystal"
	case miningStore:
		return lunarProduct(v) || v.Branch == "cloudGas" || v.Role == "denseGoods" || v.Role == "airFeed" || v.Role == "vapour" || v.Role == "dust" || v.Role == "frost" || v.Role == "phaseStone" || v.Role == "phaseCake"
	}
	return false
}
func deckLimit(i, slot int) int {
	if i < 0 || i >= hullCount {
		return 0
	}
	v := codex.Hulls[i]
	switch slot {
	case 0:
		return v.Hangar
	case fleetStore:
		return v.CargoAux
	case plantStore:
		return v.Infrastructure
	case miningStore:
		return v.MiningHold
	}
	return 0
}
func (d *shipDeck) stock(slot int) *stockpile {
	switch slot {
	case fleetStore:
		return &d.Fleet
	case plantStore:
		return &d.Plant
	case miningStore:
		return &d.Mining
	}
	return nil
}

// Personal command training affects only the mining compartment.
// A hull in space retains its manifest across ejection, but a prospective
// pilot must have enough hold capacity before ownership can transfer.
func (c *career) deckCapacity(i, slot int) int {
	base := deckLimit(i, slot)
	if base <= 0 || slot != miningStore || i != 150 && i != 151 {
		return base
	}
	level := func(k int) int {
		if c.Institute == nil {
			return harbors.Courses[k].Initial
		}
		return courseLevel(k, c.Institute.Points[k])
	}
	return adjusted(base, hullFactor(i, "mineralHold", level))
}
func (d *shipDeck) within(i int) bool {
	return d.fitsDeck(i, deckLimit(i, miningStore))
}
func (c *career) acceptsDeck(i int, d *shipDeck) bool {
	return d.fitsDeck(i, c.deckCapacity(i, miningStore))
}
func (d *shipDeck) fitsDeck(i, oreCapacity int) bool {
	if d == nil {
		return true
	}
	if i <= 0 || i >= hullCount || len(d.Frames) > maxDrifting || d.shipSpace() > deckLimit(i, 0) {
		return false
	}
	n := 0
	for slot := fleetStore; slot <= miningStore; slot++ {
		b := *d.stock(slot)
		n += len(b)
		if !b.valid(maxDeposit) {
			return false
		}
		used := b.litres()
		if slot == miningStore {
			used = d.miningLitres()
		}
		capacity := deckLimit(i, slot)
		if slot == miningStore {
			capacity = oreCapacity
		}
		if used > capacity*1000 {
			return false
		}
		for k := range b {
			if !storesKit(slot, product(k)) {
				return false
			}
		}
	}
	// Leave room in the loss manifest for equipment, cargo and carried hulls.
	if n > articleStart/2 {
		return false
	}
	for _, v := range d.Frames {
		if !canCarry(i, v.Hull) || v.Port != 0 || v.Quay != 0 || !validEmptyFrame(v) {
			return false
		}
	}
	return true
}
func (c *career) validDecks() bool {
	for i, d := range c.Decks {
		if i < 1 || i >= hullCount || !c.owns(i) || d.empty() || !c.acceptsDeck(i, d) {
			return false
		}
	}
	return true
}

type bayManifest struct {
	Hull       int            `json:"hull"`
	Capacities [4]int         `json:"capacities"`
	Frames     []securedBerth `json:"frames,omitempty"`
	Candidates []int          `json:"candidates,omitempty"`
	Taken      int            `json:"taken"`
	Fleet      stockpile      `json:"fleet,omitempty"`
	Plant      stockpile      `json:"plant,omitempty"`
	Mining     stockpile      `json:"mining,omitempty"`
	Ore        [4]int         `json:"ore,omitempty"`
	Loose      [4]int         `json:"loose"`
	PortOre    [4]int         `json:"portOre"`
	Until      int64          `json:"until,omitempty"`
	Slots      map[int]uint8  `json:"slots,omitempty"`
	Vault      stockpile      `json:"vault,omitempty"`
	Site       int64          `json:"site,omitempty"`
}

func (t *workTx) bayLedger() *bayManifest {
	p := t.p
	m := &bayManifest{Hull: p.Active, Site: p.Citadel, Until: p.TransferUntil}
	for k := range m.Loose {
		m.Loose[k] = p.available(k)
	}
	if t.local >= 0 && t.a != nil {
		if b := t.a.Vaults[t.local]; b != nil {
			copy(m.PortOre[:], b.Items[:])
		}
	}
	for i := range m.Capacities {
		m.Capacities[i] = p.deckCapacity(p.Active, i)
	}
	if d := p.Decks[p.Active]; d != nil {
		m.Fleet, m.Plant, m.Mining, m.Ore = d.Fleet, d.Plant, d.Mining, d.Ore
		m.Taken = d.shipSpace()
		for _, k := range d.Frames {
			m.Frames = append(m.Frames, k.summary())
		}
	}
	if p.Citadel != 0 {
		if x := t.h.yard(p.Citadel, t.now); t.atCitadel(x) {
			m.Vault = x.Vault[p.ID]
		}
	}
	if p.Docked && m.Capacities[0] > 0 {
		for i := 1; i < hullCount; i++ {
			if p.owns(i) && p.here(i) && canCarry(p.Active, i) {
				m.Candidates = append(m.Candidates, i)
			}
		}
	}
	// Never offer a transfer from the UI that the cargo class cannot accept.
	for _, source := range []stockpile{t.view.Cargo, t.view.Stock, m.Vault, m.Fleet, m.Plant, m.Mining} {
		for k := range source {
			for slot := 1; slot <= miningStore; slot++ {
				if m.Capacities[slot] > 0 && storesKit(slot, product(k)) {
					if m.Slots == nil {
						m.Slots = map[int]uint8{}
					}
					m.Slots[k] |= 1 << slot
				}
			}
		}
	}
	return m
}

func (t *workTx) holdPlan() string {
	r, p, q := t.req, t.p, t.q
	i := p.Active
	if p.inCapsule() || r.Link != i || i >= hullCount || p.Citadel != r.Ticket {
		return "舰船或泊位已变更"
	}
	if p.receiving() || p.crossing() || p.Action == "slip" || p.Action == "spool" || p.TransferUntil > t.now {
		return "请先结束当前航程或换乘"
	}
	d := p.Decks[i].copy()
	if p.Equipment.Order >= maxEquipmentOrder-1 || p.Rack.Order >= maxEquipmentOrder-1 {
		return "整备记录已满"
	}
	q.Scale = int(p.Equipment.Order)
	switch r.Action {
	case "yardLaunchShip":
		if p.Docked || p.Law.Weapons > t.now || p.Law.Criminal > t.now || p.PendingTrace > t.now || p.Action == "jump" || p.grid.separate() {
			return "请离港并结束跃迁和交战后释放舰船"
		}
		at := slices.IndexFunc(d.Frames, func(k retainedHull) bool { return k.Serial == int64(r.Node) })
		if at < 0 {
			return "维护舱已变更"
		}
		k := d.Frames[at]
		v := t.z.emptyLaunch(p.ID, &p.ship, k)
		if v == nil {
			return "附近没有足够的无人舰停放空间"
		}
		d.Frames = slices.Delete(d.Frames, at, at+1)
		q.Label = "释放无人舰 · " + codex.Hulls[k.Hull].Name
		q.Warning = "整舰和所装设备将离开维护舱。其他符合条件的太空舱驾驶员也能将它开走"
		t.apply = func(_ *holding) { p.setDeck(i, d); t.z.publishEmpty(t.h, v) }
		return ""
	case "yardShipIn", "yardShipOut":
		if !p.Docked || p.grid.separate() || t.local < 0 && p.Citadel == 0 {
			return "请停靠后移交已装配舰船"
		}
		if r.Action == "yardShipIn" {
			h := r.Node
			if !canCarry(i, h) {
				if capitalIndustry(i) {
					return "工业旗舰维护舱只可运输符合规格的采掘舰和工业舰"
				}
				return "该舰型或组装体积不适合当前维护舱"
			}
			if !p.owns(h) || !p.here(h) {
				return "本港没有该组装舰船"
			}
			if !p.Decks[h].empty() || saltCount(p.Engine.Tanks[h]) > 0 || h == 5 && len(p.Truss) > 0 {
				return "请先清空待装舰的专用舱与燃料舱"
			}
			if len(d.Frames) >= maxDrifting || d.shipSpace()+codex.Hulls[h].Volume > deckLimit(i, 0) {
				return "维护舱剩余体积不足"
			}
			q.Label = "装入维护舱 · " + codex.Hulls[h].Name
			q.Warning = "保持舰体装配、涂装和自带机群。载舰损毁时整舰可能损失，弹射后随载舰留在太空"
			t.apply = func(_ *holding) {
				v := p.reserveHull(0, h)
				v.Quay = 0
				d.Frames = append(d.Frames, v)
				p.setDeck(i, d)
			}
			return ""
		}
		at := slices.IndexFunc(d.Frames, func(k retainedHull) bool { return k.Serial == int64(r.Node) })
		if at < 0 {
			return "该舰已不在维护舱"
		}
		v := d.Frames[at]
		if p.owns(v.Hull) {
			return "机库已有同型组装舰，请先打包或转移原舰"
		}
		if len(v.Craft)+len(p.Bay.Units) > 288 {
			return "本地机群登记已满"
		}
		if p.Citadel != 0 {
			x := t.h.yard(p.Citadel, t.now)
			if !t.atCitadel(x) || !x.allows(t.h, p.ID) || x.hangarRule(v.Hull) != "" {
				return "当前泊位不接受该舰"
			}
		} else if why := berthRule(v.Hull, t.local); why != "" {
			return why
		}
		v.Port, v.Quay = p.berth(), p.Citadel
		d.Frames = slices.Delete(d.Frames, at, at+1)
		q.Label = "卸入机库 · " + codex.Hulls[v.Hull].Name
		t.apply = func(_ *holding) { p.setDeck(i, d); p.restoreHull(v) }
		return ""
	case "yardOreIn", "yardOreOut":
		k, n := r.Node, r.Count
		if k < 0 || k >= len(d.Ore) || n <= 0 || deckLimit(i, miningStore) == 0 {
			return "请选择有效的矿物舱和矿石数量"
		}
		if r.Action == "yardOreOut" {
			n = -n
		}
		from := "随舰货舱"
		switch r.Mode {
		case "hold":
			if n > p.available(k) || -n > p.room() {
				return "货舱矿石或空间不足"
			}
		case "station":
			if t.local < 0 {
				return "请停靠常规空间站"
			}
			stock := 0
			if t.a != nil && t.a.Vaults[t.local] != nil {
				stock = t.a.Vaults[t.local].Items[k]
			}
			if stock < n || stock > maxDeposit+n {
				return "本站矿石或空间不足"
			}
			from = "本站仓库"
		default:
			return "请选择矿石来源"
		}
		d.Ore[k] += n
		if d.Ore[k] < 0 || !p.acceptsDeck(i, d) {
			return "矿物舱库存或空间不足"
		}
		to := "矿物舱"
		if n < 0 {
			to, from = from, to
		}
		q.Label = fmt.Sprintf("%s → %s · %s × %d", from, to, codex.Goods[k].Name, r.Count)
		t.apply = func(a *holding) {
			p.setDeck(i, d)
			if r.Mode == "station" {
				a.at(t.local).addTraded(k, -n)
			} else {
				p.adjust(k, -n)
			}
		}
		return ""
	case "yardKitIn", "yardKitOut":
		slot := r.Slot
		if r.Count <= 0 || slot < 1 || slot > miningStore || deckLimit(i, slot) == 0 || !storesKit(slot, t.item) {
			return "该舱位不接收这类物资"
		}
		k, n := t.item.ID, r.Count
		if r.Action == "yardKitOut" {
			n = -n
		}
		bin := d.stock(slot)
		if (*bin)[k] < -n || (*bin)[k] > maxDeposit-n {
			return "专用舱库存不足或超过单项上限"
		}
		bin.add(k, n)
		if !p.acceptsDeck(i, d) {
			return "专用舱空间不足或堆叠已满"
		}
		var x *stead
		from := "随舰货舱"
		switch r.Mode {
		case "hold":
			q.Cargo.add(k, -n)
		case "station":
			if t.local < 0 {
				return "请停靠常规空间站"
			}
			q.Changes.add(k, -n)
			from = "本站仓库"
		case "vault":
			site := t.h.yard(p.Citadel, t.now)
			if !t.atCitadel(site) || !site.built(t.now) || !site.permitted(t.h, p.ID, "store") {
				return "当前没有使用泊位私仓的权限"
			}
			x = site.clone()
			b := x.Vault[p.ID]
			if b[k] < n || b[k] > maxDeposit+n {
				return "个人仓库库存不足或超过单项上限"
			}
			b.add(k, -n)
			if x.Vault == nil {
				x.Vault = map[string]stockpile{}
			}
			if len(b) == 0 {
				delete(x.Vault, p.ID)
			} else {
				x.Vault[p.ID] = b
			}
			if !x.tenantSize(p.ID, n > 0) || len(x.Vault) > 256 {
				return "仓库面积或席位不足"
			}
			q.Vault.add(k, -n)
			from = "设施私仓"
		default:
			return "请选择物资来源"
		}
		q.Label = fmt.Sprintf("%s → %s · %s × %d", from, bayNames[slot], t.item.Name, n)
		if n < 0 {
			q.Label = fmt.Sprintf("%s → %s · %s × %d", bayNames[slot], from, t.item.Name, -n)
		}
		t.apply = func(_ *holding) {
			p.setDeck(i, d)
			if x != nil {
				t.h.publishYard(x)
			}
		}
		return ""
	}
	return "未知专用舱操作"
}

// Release one complete fitted hull. A surviving craft is a physical
// object, never a second parcel in the wreck's loot manifest.
func (z *sector) emptyLaunch(owner string, e *Entity, k retainedHull) *adriftHull {
	if e == nil || len(z.vacant) >= maxDrifting || farKind(z.info.Orbit) == abyss {
		return nil
	}
	h := codex.Hulls[k.Hull]
	v := &adriftHull{System: z.info.ID, Orbit: z.info.Orbit, Stamp: z.world.gateTime(), Frame: k, Charge: 100}
	f := &v.Body
	*f = Entity{Kind: "vacant", Principal: owner, Name: h.Name + " · 无人", Class: k.Hull, Livery: int(k.Paint), RimM: (h.RadiusMM + 999) / 1000,
		Face: e.Face, HP: h.Armor, MaxHP: h.Armor, Shield: h.Shield}
	// A spherical pattern keeps the apertures clear of stations, other
	// releases and the transport itself, including ships with large radii.
trials:
	for j := range 96 {
		u := float64(j) * 2.39996323
		y := float64(j%24)/12 - 23./24
		r := e.rim() + f.rim() + 1.5 + float64(j/24)*1.4
		d := math.Sqrt(1 - y*y)
		f.X = e.X + r*d*math.Cos(u)
		f.Y = e.Y + r*y
		f.Z = e.Z + r*d*math.Sin(u)
		if !z.inside(f.X, f.Y, f.Z) {
			continue
		}
		for _, obj := range z.objects {
			if obj == nil || obj == e || obj.Docked {
				continue
			}
			if distance(f, obj) < .18 {
				continue trials
			}
		}
		return v
	}
	return nil
}
func (z *sector) publishEmpty(h *clearingHouse, v *adriftHull) {
	if h.Adrift == nil {
		h.Adrift = map[int64]*adriftHull{}
	}
	v.Serial = h.next()
	v.Body.ID = emptyShipID(v.Serial)
	h.Adrift[v.Serial] = v
	z.attachVacant(v)
}

func (z *sector) breakDeck(r *lossLog, e *Entity, d *shipDeck) {
	if d == nil {
		return
	}
	for i, n := range d.Ore {
		r.roll(i, n, "mineBay", 0)
	}
	for slot, src := range []string{"", "fleetBay", "plantBay", "mineBay"} {
		if slot == 0 {
			continue
		}
		cargo := *d.stock(slot)
		for _, k := range cargo.ids() {
			r.roll(k, cargo[k], src, 0)
		}
	}
	for _, f := range d.Frames {
		status := "lost"
		if r.Mode != "abyss" && rand.Uint32()&1 == 1 {
			if v := z.emptyLaunch(r.Owner, e, f); v != nil {
				h := &z.world.hub
				h.Lock()
				z.publishEmpty(h, v)
				h.Unlock()
				status = "vacant"
			}
		}
		r.line(parcelOffset+shipKey(f.Hull), 1, "maintenance", status, 0)
	}
}
