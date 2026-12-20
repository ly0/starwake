package sim

import (
	"errors"
	"fmt"
	"math"
	"slices"
	"strconv"
)

const boardingKM = 6.5

// Only the hull, bay and physical cargo change custody. A pilot's wallet,
// work queue, faction status, licences, jump fatigue and implants never do.
type driftHold struct {
	Prisms  prismPack             `json:"prisms,omitempty"`
	Deck    *shipDeck             `json:"deck,omitempty"`
	Plates  []blueprint           `json:"prints,omitempty"`
	Ore     int                   `json:"ore,omitempty"`
	Goods   inventory             `json:"goods,omitzero"`
	Parts   [hardwareCount]uint16 `json:"parts,omitzero"`
	Kits    stockpile             `json:"kits,omitempty"`
	Shelves compactCases          `json:"shelves,omitzero"`
	Truss   stockpile             `json:"truss,omitempty"`
	Books   shelf                 `json:"books,omitzero"`
	Parcels parcelHold            `json:"parcels,omitzero"`
	Fuel    [4]int                `json:"fuel,omitzero"`
}
type adriftHull struct {
	incoming battleTrace
	Serial   int64        `json:"serial"`
	System   int          `json:"system"`
	Orbit    int          `json:"orbit"`
	Body     Entity       `json:"body"`
	Frame    retainedHull `json:"frame"`
	Hold     driftHold    `json:"hold"`
	Breach   int          `json:"breach,omitempty"`
	Charge   int          `json:"charge,omitempty"`
	Stamp    int64        `json:"stamp"`
	Drift    [3]float64   `json:"drift,omitzero"`
}

func emptyShipID(n int64) string { return "vacant-" + strconv.FormatInt(n, 36) }
func (p *pilot) looseCargo() driftHold {
	return driftHold{Prisms: p.Prisms, Ore: p.Cargo, Goods: p.Items, Parts: p.Equipment.Cargo, Kits: p.Load, Shelves: p.sleeves, Books: p.Books.Hold, Parcels: p.Crates}
}
func (p *pilot) clearLooseCargo() {
	p.Prisms = nil
	p.Cargo, p.Freight, p.Items = 0, 0, inventory{}
	clear(p.Equipment.Cargo[:])
	p.Load, p.sleeves, p.Books.Hold, p.Crates = nil, compactCases{}, shelf{}, parcelHold{}
	p.ship.Offer, p.ship.Units = 0, 0
}
func (p *pilot) unloadHull() driftHold {
	d := p.looseCargo()
	d.Deck = p.Decks[p.Active]
	p.setDeck(p.Active, nil)
	d.Fuel = p.Engine.Tanks[p.Active]
	if p.Active == 5 {
		d.Truss, p.Truss = p.Truss, nil
	}
	p.clearLooseCargo()
	return d
}
func (d *driftHold) install(p *pilot) {
	p.Prisms = slices.Clone(d.Prisms)
	p.Cargo, p.Items, p.Equipment.Cargo = d.Ore, d.Goods, d.Parts
	p.Load, p.sleeves, p.Books.Hold, p.Crates = d.Kits.copy(), d.Shelves, d.Books, d.Parcels
	p.Engine.Tanks[p.Active] = d.Fuel
	if p.Active == 5 {
		p.Truss = d.Truss.copy()
	}
	p.Freight = d.ordinarySpace(p)
}
func (d *driftHold) valid(id int) bool {
	if !d.Prisms.valid(map[int64]bool{}) || d.Ore < 0 || d.Ore > maxDeposit || d.Goods[ore] != 0 || !d.Kits.valid(maxDeposit) || d.Kits.space() > maxDeposit || len(d.Truss) != 0 && id != 5 {
		return false
	}
	for _, n := range d.Goods {
		if n < 0 || n > maxDeposit {
			return false
		}
	}
	for i, n := range d.Parts {
		if n > 0 && !tradablePart(i) {
			return false
		}
	}
	for i, n := range d.Parcels {
		if n > 0 && !isParcel(i) {
			return false
		}
	}
	for i, k := range longCases {
		if d.Shelves[i] < 0 || d.Shelves[i] > d.Kits[k] {
			return false
		}
	}
	c := career{Truss: d.Truss}
	c.registerHull(id, true)
	c.Engine.Tanks[id] = d.Fuel
	cap := deckLimit(id, miningStore)
	if cap > 0 {
		cap = adjusted(cap, hullFactor(id, "mineralHold", func(int) int { return 5 }))
	}
	return c.validJumps() && c.validTruss() && d.Deck.fitsDeck(id, cap)
}
func (v *adriftHull) valid(serial int64, names map[string]string) bool {
	if v == nil || v.Serial != serial || serial <= 0 || !validPosition(v.System, v.Orbit) || farKind(v.Orbit) == abyss || v.Stamp < 0 || v.Stamp > 1<<52 {
		return false
	}
	e, k := &v.Body, v.Frame
	if e.Kind != "vacant" || e.ID != emptyShipID(serial) || names[e.Principal] == "" || !fitsChart(v.System, v.Orbit, e.X, e.Y, e.Z) || e.Class < 0 || e.Class >= hullCount || k.Hull != e.Class || e.Docked || e.Immortal || v.Charge < 0 || v.Charge > 100 || len(e.Name) > 120 {
		return false
	}
	h := codex.Hulls[e.Class]
	if e.RimM != (h.RadiusMM+999)/1000 || e.MaxHP != h.Armor || e.HP <= 0 || e.HP > h.Armor || e.Shield < 0 || e.Shield > h.Shield || v.Breach < 0 || v.Breach >= frameCapacity(e.Class, h.Armor) || v.Breach > h.Armor-e.HP || !v.Hold.valid(e.Class) {
		return false
	}
	for _, d := range v.Drift {
		if math.IsNaN(d) || math.Abs(d) > 1000 {
			return false
		}
	}
	return e.Livery == int(k.Paint) && validEmptyFrame(k)
}
func validEmptyFrame(k retainedHull) bool {
	if !k.Prismatic.valid(k.Instruments, map[int64]bool{}) || !k.Magazines.valid(k.Instruments) || k.Fit == "" && k.Magazines != (gunDeck{}) {
		return false
	}
	if !k.Cutters.valid(k.Hull) || k.Fit == "" && k.Cutters != (cuttingTray{}) {
		return false
	}
	if k.Hull < 0 || k.Hull >= hullCount || k.Head < 0 || k.Head >= driveCount || k.Lens < 0 || k.Lens >= len(codex.Lenses) || int(k.Paint) >= len(codex.Paints) || len(k.Craft) > 288 || k.Quay != 0 || k.Port != 0 || k.Serial <= 0 {
		return false
	}
	if k.Fit != "" {
		f, ok := parseEquipment(k.Fit)
		if !ok || f.Hull != k.Hull || k.Legacy != (loadout{}) || k.Paid&^f.tangible() != 0 {
			return false
		}
		for _, n := range k.Instruments {
			if n != 0 && product(max(n, -n)) == nil {
				return false
			}
		}
	} else if k.Paid != 0 || k.Instruments != (meterRack{}) {
		return false
	}
	for _, n := range k.Legacy {
		if n < 0 || n >= moduleCount {
			return false
		}
	}
	probe := career{Bay: craftBay{Units: k.Craft}}
	probe.registerHull(k.Hull, true)
	probe.Equipment.Ships[k.Hull] = k.Fit
	for _, u := range k.Craft {
		if u.Ship != k.Hull {
			return false
		}
		probe.Bay.Sequence = max(probe.Bay.Sequence, u.Serial)
	}
	return probe.Bay.valid(&probe)
}
func (l *ledger) checkAbandoned(known map[string]string, tickets map[int64]string) error {
	counts := map[[2]int]int{}
	for serial, hull := range l.Adrift {
		if serial > l.Serial || tickets[serial] != "" || !hull.valid(serial, known) {
			return fmt.Errorf("invalid abandoned ship %d", serial)
		}
		key := [2]int{hull.System, hull.Orbit}
		counts[key]++
		if counts[key] > maxDrifting {
			return errors.New("too many abandoned ships on one grid")
		}
		tickets[serial] = hull.Body.Principal
		if err := l.checkCargoSheets(&hull.Hold, hull.Body.Principal, tickets); err != nil {
			return err
		}
	}
	return nil
}

const maxDrifting = 96

func (z *sector) attachVacant(v *adriftHull) {
	if z.vacant == nil {
		z.vacant = make(map[string]*adriftHull)
	}
	z.vacant[v.Body.ID] = v
	z.objects[v.Body.ID] = &v.Body
	z.fresh, z.visibilityChanged = true, true
}
func (z *sector) dropVacant(v *adriftHull) {
	h := &z.world.hub
	h.Lock()
	delete(h.Adrift, v.Serial)
	h.Unlock()
	delete(z.vacant, v.Body.ID)
	delete(z.objects, v.Body.ID)
	for _, q := range z.pilots {
		q.cease(v.Body.ID)
	}
	z.fresh, z.visibilityChanged = true, true
}

// The last velocity is integrated with the bare ship's mass and inertia.
// The same contact solver prevents a drifting ship from crossing a pier.
func (z *sector) coastVacant() {
	if len(z.vacant) == 0 {
		return
	}
	ms := z.world.gateTime()
	for _, v := range z.vacant {
		if v.Drift == [3]float64{} {
			continue
		}
		dt := flightStep
		if ms-v.Stamp > 1500 {
			dt = min(3600., float64(ms-v.Stamp)*.001)
		}
		v.Stamp = ms
		e := &v.Body
		hull := codex.Hulls[e.Class]
		space := freeFlight{z.solid(), portLibrary().radius[e.Class] + hullPadding, z.limitKM()}
		m := envelope{float64(hull.Speed) * .001, float64(hull.Drive.Mass) * hull.Drive.Inertia * 1e-6}
		path := passageStep{pos: axis3{e.X, e.Y, e.Z}, v: axis3{v.Drift[0], v.Drift[1], v.Drift[2]}}
		space.integrate(&path, m, axis3{}, dt)
		e.X, e.Y, e.Z = path.pos.x, path.pos.y, path.pos.z
		v.Drift = [3]float64{path.v.x, path.v.y, path.v.z}
		if path.v.length() < .0001 {
			v.Drift = [3]float64{}
		}
	}
}
func (z *sector) shipOrder(p *pilot, c Command, now int64) string {
	if p.Docked || c.Mode != "space" || c.Origin != p.sector+1 || c.Value != z.info.Orbit {
		return "航区已变化，请在太空中重新选择"
	}
	if p.receiving() || p.veiled() || p.crossing() || p.Action == "slip" || p.Action == "jump" || p.Action == "spool" || p.PendingTrace > now || farKind(z.info.Orbit) == abyss {
		return "当前航行状态不能切换载具"
	}
	if p.Law.Weapons > now || p.Law.Intercept > 0 || p.escortGuard != nil && p.escortGuard.Flag == "police" || p.Law.Criminal > now && z.info.Security >= .5 {
		return "交战计时或执法追缉期间不能切换载具"
	}
	if p.Equipment.Order >= maxEquipmentOrder-1 || p.Rack.Order >= maxEquipmentOrder-1 {
		return "整备流水已满"
	}
	switch c.Op {
	case "eject":
		if p.inCapsule() || c.Item != p.Active {
			return "舰船已变化，请重新确认弹射"
		}
		if p.Manifest != 0 || p.Sealed != 0 || p.Task.Units != 0 || p.Rescue.Mask != 0 || p.ship.Units != 0 {
			return "请先结清托运、交易及救援任务"
		}
		if len(p.air) > 0 || p.winglets != nil || p.launch != nil {
			return "请先收回在外作业的机体和接驳艇"
		}
		if len(z.vacant) >= maxDrifting {
			return "本航区无人舰位已满"
		}
		if p.MaxHull-p.Hull >= codex.Hulls[p.Class].Armor && c.Note != "abandonDamaged" {
			return "损伤已变化，弹射将摧毁舰船，请重新确认"
		}
		if p.MaxHull-p.Hull < codex.Hulls[p.Class].Armor && c.Note != "" {
			return "舰体情况已变化，请重新确认"
		}
		return z.eject(p, now)
	case "boardEmpty":
		v := z.vacant[c.Target]
		if !p.inCapsule() || v == nil || v.Body.HP <= 0 || v.Body.Class != c.Item {
			return "请驾驶太空舱重新选择无人舰船"
		}
		if distance(&p.ship, &v.Body) > boardingKM+1e-8 {
			return "请接近至舰体表面 6,500 m 以内再登舰"
		}
		if v.Body.Principal != p.ID {
			for _, other := range z.pilots {
				if other != p && z.hasFix(other, &v.Body) {
					return "舰船正被其他人锁定，只有原驾驶员可登舰"
				}
			}
		}
		return z.takeVacant(p, v, now)
	}
	return "未知换乘方式"
}
func (z *sector) eject(p *pilot, now int64) string {
	id := p.Active
	h := codex.Hulls[id]
	e := Entity{Kind: "vacant", Principal: p.ID, Name: h.Name + " · 无人", Class: id, Livery: int(p.Paints[id]), RimM: (h.RadiusMM + 999) / 1000, X: p.ship.X, Y: p.ship.Y, Z: p.ship.Z, Face: p.face, HP: h.Armor - (p.MaxHull - p.Hull), MaxHP: h.Armor, Shield: max(0, h.Shield-(p.MaxShield-p.Shield))}
	if e.HP <= 0 {
		z.impact(&p.ship, &p.ship, "shatter", 0)
		z.loseShip(p, &Entity{Name: "失去驾驶加成"}, now)
		return "弹射完成 · 舰体伤势过重，原舰已解体"
	}
	v := &adriftHull{System: p.sector, Orbit: z.info.Orbit, Stamp: z.world.gateTime(), Body: e, Drift: [3]float64{p.velocity.x, p.velocity.y, p.velocity.z}, Charge: p.Energy, Breach: p.Breach}
	v.Hold = p.unloadHull()
	z.clearVehicle(p)
	v.Frame = p.detachVehicle()
	hq := &z.world.hub
	hq.Lock()
	hq.packPrints(p, &v.Hold)
	if hq.Adrift == nil {
		hq.Adrift = make(map[int64]*adriftHull)
	}
	v.Serial = hq.next()
	v.Body.ID = emptyShipID(v.Serial)
	hq.Adrift[v.Serial] = v
	hq.Unlock()
	z.attachVacant(v)
	p.separateCapsule(e.RimM)
	p.vehicleHandover("pod", now)
	p.Escape = &escapeReport{At: now, Mode: "eject", Home: p.homePort(), Hull: id, HullRef: v.Body.ID}
	p.write(now, "站外弹射 · "+h.Name, 0)
	return "已弹射 · " + h.Name + " 留在太空，其他驾驶员可以登舰"
}
func (z *sector) strikeVacant(p *pilot, e *Entity, damage int, label string, source *Entity) {
	v := z.vacant[e.ID]
	if v == nil || &v.Body != e {
		return
	}
	now := z.world.now()
	attacker := &p.ship
	if source.Kind == "habitat" && z.salvo.fromBattery() {
		attacker = source
	}
	v.incoming.record(z.attackerStamp(attacker, label), min(e.HP+e.Shield, damage), now)
	z.impact(source, e, label, min(e.HP+e.Shield, damage))
	if !absorb(&e.Shield, &e.HP, damage) {
		v.Breach = max(v.Breach, frameCapacity(e.Class, e.MaxHP)-e.HP)
		return
	}
	z.impact(source, e, "shatter", 0)
	h := &z.world.hub
	h.Lock()
	name := h.names[e.Principal]
	h.Unlock()
	r := z.newLoss(e.Principal, name, "vacant", e.Class, &v.incoming, attacker, now)
	z.breakDeck(r, &v.Body, v.Hold.Deck)
	r.unprotected(&v.Hold)
	r.equipment(v.Frame, v.Hold.Fuel)
	z.dropVacant(v)
	z.archiveLoss(r, axis3{e.X, e.Y, e.Z}, e.Face)
	p.notice(e.Name + " 已被击毁")
}

// Build an isolated candidate, including the licence and spare checks from
// normal fitting. There must be no failed branch after custody is removed.
func (p *pilot) arrivalFit(v *adriftHull) (*pilot, string) {
	k := v.Frame
	i := k.Hull
	if p.building("ship", i) {
		return nil, "同舰型仍在建，请先办理交付"
	}
	if why := capitalEntry(i, p.sector); why != "" && v.Body.Principal != p.ID {
		return nil, why
	}
	if p.loaded() != 0 || p.Manifest != 0 || p.Sealed != 0 || p.Task.Units != 0 || i == 5 && len(p.Truss) > 0 {
		return nil, "请先移交当前托运"
	}
	q := &pilot{career: p.career, grid: p.grid, sector: p.sector, mind: p.mind}
	q.Level, q.Fit, q.Blueprints, q.Rack = p.Level, p.Fit, p.Blueprints, p.Rack
	q.Rack.Switches = switchState{}
	q.Lockers = slices.Clone(p.Lockers)
	q.Bay.Units = slices.Clone(p.Bay.Units)
	if q.owns(i) {
		if q.Berths[i] < 1 {
			return nil, "该舰型的另一艘船缺少泊位，请先停靠并确认"
		}
		if !q.Decks[i].empty() {
			return nil, "请先卸下同型舰的专用舱物资"
		}
		if q.Engine.Tanks[i] != [4]int{} || i == 5 && len(q.Truss) > 0 {
			return nil, "请先卸下机库同型舰的燃料和货架"
		}
		saved := q.reserveHull(q.Berths[i]-1, i)
		q.Lockers = append(q.Lockers, saved)
	}
	if len(k.Craft)+len(q.Bay.Units) > 288 || q.Bay.Sequence > 1<<30-len(k.Craft) {
		return nil, "机队名册容量不足"
	}
	q.adoptFrame(&k)
	if d := v.Hold.Deck; d != nil {
		if !q.acceptsDeck(i, d) {
			return nil, "当前工业指挥舰技能不足以承载原舰采矿舱货物"
		}
		if q.Equipment.Order >= maxEquipmentOrder-1-int64(len(d.Frames)) {
			return nil, "整备流水已满"
		}
		store := d.copy()
		for j := range store.Frames {
			f := &store.Frames[j]
			if q.Bay.Sequence > 1<<30-len(f.Craft) {
				return nil, "机群编号已满"
			}
			q.adoptFrame(f)
			q.Equipment.Order++
			f.Serial = q.Equipment.Order
		}
		q.setDeck(i, store)
	}
	q.Active, q.LastShip = i, 0
	q.restoreHull(k)
	q.checkPower(i)
	v.Hold.install(q)
	q.Freight += len(v.Hold.Plates)
	if !q.career.valid() || !q.Rack.valid(q) || !q.validEquipment() || !q.validLockers() {
		return nil, "这艘船的装配需要额外技能或个人授权"
	}
	if q.loaded() > q.capacityFor(q.Fit) {
		return nil, "当前技能不足以承载原舰货物"
	}
	return q, ""
}
func (z *sector) takeVacant(p *pilot, v *adriftHull, now int64) string {
	q, why := p.arrivalFit(v)
	if why != "" {
		return why
	}
	old := len(p.Lockers)
	if len(v.Hold.Plates) > 0 {
		h := &z.world.hub
		h.Lock()
		why := h.unpackPrints(p, &v.Hold)
		h.Unlock()
		if why != "" {
			return why
		}
	}
	z.clearVehicle(p)
	z.dropVacant(v)
	return z.embark(p, q, v, now, old)
}
func (z *sector) embark(p, q *pilot, v *adriftHull, now int64, old int) string {
	// Account for the separation just completed. Never reinstate the old
	// tether timer, combat session, or stale workshop quotes.
	q.Engine.Grace, q.Engine.TetherAt = p.Engine.Grace, p.Engine.TetherAt
	p.career, p.Rack, p.Fit = q.career, q.Rack, q.Fit
	p.Cargo, p.Freight, p.sleeves = q.Cargo, q.Freight, q.sleeves
	e := v.Body
	p.ship.X, p.ship.Y, p.ship.Z = e.X, e.Y, e.Z
	p.face = e.Face
	p.setStats()
	p.restore()
	p.Shield = min(p.MaxShield, e.Shield)
	p.Hull = max(1, p.MaxHull-(e.MaxHP-e.HP))
	p.Breach = v.Breach
	p.normalizeBreach()
	p.Energy = v.Charge
	p.velocityAt(axis3{v.Drift[0], v.Drift[1], v.Drift[2]})
	p.vehicleHandover("board", now)
	p.write(now, "太空登舰 · "+codex.Hulls[e.Class].Name, 0)
	if len(p.Lockers) > old {
		p.notice("同型舰已原地封存，可在医疗母港页查看")
	}
	p.dirty()
	return "已登舰 · " + codex.Hulls[e.Class].Name
}

func (q *pilot) adoptFrame(k *retainedHull) {
	k.Craft = slices.Clone(k.Craft)
	for j := range k.Craft {
		q.Bay.Sequence++
		k.Craft[j].Serial = q.Bay.Sequence
	}
	if !q.canPaint(int(k.Paint)) {
		k.Paint = 0
	}
	if f, ok := parseEquipment(k.Fit); ok {
		// Personal hull licences and presets stay with their holder. The
		// installed components themselves travel with the frame.
		if q.Blueprints&(1<<f.Core) == 0 {
			f.Core = q.Fit
		}
		for j, raw := range f.Slots {
			if raw == 0 {
				continue
			}
			id := int(raw & 127)
			if head := headNumber(id); head >= 0 && !q.Rack.has(head) && k.Paid&(1<<j) != 0 {
				q.Rack.Owned |= 1 << head
				q.Equipment.RetailHeads |= 1 << head
			}
			if j < firstRig {
				if n := codex.Hardware[id].Requires; q.Ranks[n[0]] < n[1] {
					f.Slots[j] |= offline
				}
			}
		}
		f.chooseHead()
		k.Head, k.Lens = max(0, f.primaryHead()), f.Lens
		k.Groups.tidy(f)
		k.Fit = f.encode()
	}
}
