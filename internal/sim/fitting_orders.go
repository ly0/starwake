package sim

import "fmt"

// Paid tracks physical units by slot, including offline equipment and drones.
// Copies is the grandfathered, non-tradable spare pool from earlier saves.
// Rigs are expended on fitting and cannot enter inventory via removal.
// RetailHeads distinguishes permission to restock a magazine from a legacy
// entitlement to fit one emitter for free on each hull.
type equipmentStore struct {
	Prismatic   mountTable[*prismRack] `json:"prismatic,omitzero"`
	Instruments mountTable[meterRack]  `json:"instruments,omitzero"`
	Paid        mountTable[uint32]     `json:"paid,omitzero"`
	RetailHeads int                    `json:"retailHeads,omitempty"`
	Cargo       [hardwareCount]uint16  `json:"cargo,omitzero"`
	Loyalty     [workshopCount]int     `json:"loyalty,omitzero"`
	Wear        mountTable[wearMap]    `json:"wear,omitzero"`
	Order       int64                  `json:"order"`
	Ships       mountTable[string]     `json:"ships"`
	Copies      [hardwareCount]uint8   `json:"copies,omitzero"`
}
type fittingBid struct {
	Current     string `json:"current"`
	Destination string `json:"destination"`
	Battery     int64  `json:"battery"`
	Destroy     int    `json:"destroy"`
}

func (p *pilot) equipped(i int) bool { return p.Equipment.Ships[i] != "" }
func (p *pilot) installedKey(i int) string {
	if i == capsuleClass {
		return ""
	}
	if code := p.Equipment.Ships[i]; code != "" {
		return code
	}
	return drawing(i, p.Fit, p.Installed[i])
}
func (p *pilot) setEquipment(v fittedShip) {
	p.Equipment.Ships[v.Hull] = v.encode()
	p.Installed[v.Hull] = loadout{}
	p.Equipment.Order++
}
func civilianFitting(hull, core int) fittedShip {
	if hull >= legacyShips {
		f := codex.Frames[hull]
		v := fittedShip{Hull: hull, Core: core}
		// Default equipment must also be legal for a fresh pilot with no
		// engineering training. Fit a spare miner only after flight systems.
		cpu, grid := f.CPU, codex.Hulls[hull].Power
		add := func(slot, id int) bool {
			g := codex.Hardware[id]
			if g.CPU > cpu || g.PG > grid {
				return false
			}
			cpu -= g.CPU
			grid -= g.PG
			v.Slots[slot] = uint8(id)
			return true
		}
		if f.Turrets >= 1 && add(0, 21) {
			v.Primary = 1
		}
		if !freighter(hull) {
			if f.Slots[1] > 0 {
				add(8, 32)
			}
			if f.Slots[2] > 0 {
				add(16, 33)
			}
			if f.Turrets >= 2 {
				add(1, 27)
			}
		}
		return v
	}
	return fittedShip{Hull: hull, Core: core, Primary: 1, Slots: [equipmentSlots]uint8{0: 21, 1: 27, 8: 32, 16: 33}}
}

// On a slot-aware account only newly commissioned hulls receive the
// civilian fit. Existing legacy hulls transition one at a time in dock.
func (p *pilot) deliverHull(i int) {
	if !p.owns(i) && p.Equipment.Order > 0 && p.Equipment.Order < maxEquipmentOrder {
		p.setEquipment(civilianFitting(i, p.Fit))
	}
	if i != p.Active {
		p.Berths[i], p.Quays[i] = p.berth()+1, p.Citadel
	}
	p.registerHull(i, true)
}
func freeFitting(id int) bool { return id == 21 || id == 27 || id == 32 || id == 33 }
func (p *pilot) entitled(id int) bool {
	if freeFitting(id) {
		return true
	}
	if head := headNumber(id); head >= 0 {
		return p.Rack.has(head) && p.Equipment.RetailHeads&(1<<head) == 0
	}
	return id > 0 && id < moduleCount && p.has(id)
}

// Account for only the spare licenses tied up on the other hulls. Exclude
// physical slots, a hull's free first copy and consumed modifications.
func (p *pilot) borrowed(v fittedShip) moduleStack {
	return p.borrowedMask(v, p.Equipment.Paid[v.Hull])
}
func (p *pilot) borrowedMask(v fittedShip, paid uint32) (used moduleStack) {
	for i, raw := range v.Slots {
		id := int(raw & 127)
		if id == 0 || position(i) == rigRack || freeFitting(id) || paid&(1<<i) != 0 {
			continue
		}
		used[id]++
	}
	for id, n := range used {
		if n > 0 && p.entitled(id) {
			used[id]--
		}
	}
	return
}

func (p *pilot) validEquipment() bool {
	for h, v := range p.Magazines {
		if h < 0 || h >= hullCount || v == (gunDeck{}) || !p.owns(h) || p.Equipment.Ships[h] == "" || !v.valid(p.Equipment.Instruments[h]) {
			return false
		}
	}
	for hull, v := range p.Cutters {
		if !v.valid(hull) || v == (cuttingTray{}) || !p.owns(hull) || p.Equipment.Ships[hull] == "" {
			return false
		}
	}
	store := &p.Equipment
	if !p.equipmentCondition() || store.Order < 0 || store.Order > maxEquipmentOrder || store.RetailHeads < 0 || store.RetailHeads&^p.Rack.Owned != 0 {
		return false
	}
	for _, n := range store.Loyalty {
		if n < 0 || n > maxLoyalty {
			return false
		}
	}
	for k, n := range store.Cargo {
		if n > 0 && (!tradablePart(k) || store.Order == 0) {
			return false
		}
	}
	total := p.keptLicences()
	for i, k := range store.Ships {
		if k == "" {
			if store.Instruments[i] != (meterRack{}) || store.Paid[i] != 0 || store.RetailHeads&(1<<p.Rack.Head[i]) != 0 {
				return false
			}
			continue
		}
		v, ok := parseEquipment(k)
		if !ok || store.Order == 0 || v.Hull != i || !p.owns(i) || p.Installed[i] != (loadout{}) || p.Blueprints&(1<<v.Core) == 0 || i == p.Active && v.Core != p.Fit || v.Lens != p.Rack.Lens[i] || max(0, v.primaryHead()) != p.Rack.Head[i] || store.Paid[i]>>equipmentSlots != 0 {
			return false
		}
		if _, reason := p.inspectShip(v, p.mind); reason != "" {
			return false
		}
		for slot, raw := range v.Slots {
			id := int(raw & 127)
			if head := headNumber(id); head >= 0 && !p.Rack.has(head) {
				return false
			}
			if store.Paid[i]&(1<<slot) != 0 {
				if !tradablePart(id) || position(slot) == rigRack {
					return false
				}
			} else if id > 0 && (id < moduleCount || headNumber(id) >= 0) && !p.entitled(id) {
				return false
			}
		}
		for id, n := range p.borrowed(v) {
			total[id] += n
		}
	}
	for id, n := range store.Copies {
		if int(n) < total[id] || n > 0 && (store.Order == 0 || !tradablePart(id) || codex.Hardware[id].Position == rigRack || codex.Hardware[id].Cost == 0 || id >= 77 || int(n) > hullCount*8) {
			return false
		}
	}
	return true
}

type fitInvoice struct {
	store         equipmentStore
	rack          battery
	stock, bought moduleStack
	cost, destroy int
}

func (p *pilot) priceFitting(v fittedShip) (fitInvoice, string) {
	return p.priceLocalFitting(v, p.localParts())
}

// Allocate available items on copies only. A shopping list may be made
// before training finishes, while applying a fit still requires every skill.
func (p *pilot) reserveFitting(v fittedShip, stock moduleStack) (fitInvoice, fittedShip, string) {
	bill := fitInvoice{store: p.Equipment, rack: p.Rack, stock: stock}
	var spares moduleStack
	held := p.keptLicences()
	for id, n := range bill.store.Copies {
		spares[id] = int(n) - held[id]
		if p.entitled(id) {
			spares[id]++
		}
	}
	var previous fittedShip
	for i, key := range bill.store.Ships {
		if key == "" {
			continue
		}
		from, ok := parseEquipment(key)
		if !ok {
			return bill, previous, "机库信息已改变"
		}
		if i == v.Hull {
			previous = from
			for slot, raw := range from.Slots {
				if bill.store.Paid[i]&(1<<slot) != 0 {
					bill.stock[raw&127]++
				}
			}
			continue
		}
		for id, n := range p.borrowed(from) {
			spares[id] -= n
		}
	}
	bill.store.Paid[v.Hull] = 0
	rigs := previous.Slots
	for slot, raw := range v.Slots {
		id := int(raw & 127)
		if id == 0 || freeFitting(id) {
			continue
		}
		g := codex.Hardware[id]
		if position(slot) == rigRack {
			found := false
			for j := firstRig; j < droneSlot; j++ {
				if int(rigs[j]) == id {
					rigs[j] = 0
					found = true
					break
				}
			}
			if found {
				continue
			}
		} else {
			if spares[id] > 0 {
				spares[id]--
				continue
			}
			bill.store.Paid[v.Hull] |= 1 << slot
		}
		if bill.stock[id] > 0 {
			bill.stock[id]--
		} else {
			bill.bought[id]++
			bill.cost += g.Cost
		}
		if head := headNumber(id); head >= 0 && !bill.rack.has(head) {
			bill.rack.Owned |= 1 << head
			bill.store.RetailHeads |= 1 << head
			bill.rack.Stock[head] += codex.Emitters[head].Magazine * 2
		}
	}
	for i, id := range rigs[firstRig:droneSlot] {
		if id != 0 {
			bill.destroy |= 1 << i
		}
	}

	return bill, previous, ""
}

func (p *pilot) priceLocalFitting(v fittedShip, stock moduleStack) (fitInvoice, string) {
	bill := fitInvoice{store: p.Equipment, rack: p.Rack, stock: stock}
	if !v.wellFormed() {
		return bill, "请核对装备位置和舰型"
	}
	if _, issue := p.inspectShip(v, p.mind); issue != "" {
		return bill, issue
	}
	if !p.bayUsage(v.Hull).fits(hangarAt(v.Hull, v.encode())) {
		return bill, "机库已装载其他机体，请先在无人机舱卸下"
	}
	bill, previous, warning := p.reserveFitting(v, stock)
	if warning != "" {
		return bill, warning
	}
	for _, raw := range v.Slots {
		id := int(raw & 127)
		if bill.bought[id] != 0 {
			g := codex.Hardware[id]
			if g.Corp != 0 {
				return bill, g.Name + " 需先在忠诚商店兑换或向玩家购买"
			}
			if g.Cost == 0 {
				return bill, "请先制造或向玩家购买 " + g.Name
			}

		}
	}
	for id, n := range bill.stock {
		if n > maxDeposit && n > stock[id] {
			return bill, "本港机库已满"
		}
	}
	bill.cost += p.serviceFee(v.Hull)
	bill.store.Wear[v.Hull] = wearMap{}
	bill.rack.restow(previous, v)
	if !bill.rack.validPlan(p, &v) {
		return bill, "请核对主回路备舱容量"
	}
	return bill, ""
}

func (z *sector) refitEquipment(p *pilot, c Command, now int64) {
	if !p.Docked || z.port.Kind != "station" || c.Origin != z.berth()+1 {
		p.notice("请在当前停靠的空间站重新确认装配")
		return
	}
	v, ok := parseEquipment(c.Target)
	b := c.Fitting
	if !ok || b == nil || b.Current != p.installedKey(p.Active) || b.Destination != p.installedKey(v.Hull) || c.Ref != p.Equipment.Order ||
		b.Battery != p.Rack.Order || c.Ref >= maxEquipmentOrder || b.Battery >= maxEquipmentOrder {
		p.notice("装配或库存已改变，请重新核对")
		return
	}
	if c.Target == b.Current {
		p.notice("已是当前装配")
		return
	}
	if !p.owns(v.Hull) || p.Blueprints&(1<<v.Core) == 0 {
		p.notice("尚未拥有舰船或核心阵列")
		return
	}
	if !p.here(v.Hull) {
		p.notice("目标舰船停在" + whereShip(p.Berths[v.Hull]-1) + "，请前往换装")
		return
	}
	hub := &z.world.hub
	hub.Lock()
	defer hub.Unlock()
	port := z.berth()
	available := hub.Markets.atPort(p.ID, port)
	invoice, reason := p.priceLocalFitting(v, available)
	if reason != "" {
		p.notice(reason)
		return
	}
	if b.Destroy != invoice.destroy {
		p.notice("拆除将摧毁改装件，请重新确认")
		return
	}
	if c.Price != invoice.cost || p.Credits < invoice.cost {
		p.notice("余额不足或装备报价已改变")
		return
	}
	if p.fittedNumbers(v).hold < p.loaded() {
		p.notice("目标货舱不足，请先卸货")
		return
	}
	// No changes (including ammunition, ledger and rigs) before this point.
	if invoice.stock != available || invoice.bought != (moduleStack{}) {
		a := hub.Markets.account(p.ID)
		a.at(port).Parts = invoice.stock
		if invoice.bought != (moduleStack{}) {
			hub.recordParts(a, port, invoice.bought, now, "fit")
		}
	}
	p.Equipment, p.Rack = invoice.store, invoice.rack
	p.Rack.Order++
	p.parkHull(p.Active, v.Hull)
	p.Active, p.Fit = v.Hull, v.Core
	p.setEquipment(v)
	p.Credits -= invoice.cost
	p.Combat = monitor{}
	p.setStats()
	p.restore()
	name := codex.Hulls[v.Hull].Name
	if invoice.cost > 0 {
		p.write(now, "整舰装配 · "+name, -invoice.cost)
	} else {
		p.dirty()
	}
	p.notice(fmt.Sprintf("%s · 装配完成", name))
}

func validPlan(code string) bool {
	if _, _, _, ok := readDrawing(code); ok {
		return true
	}
	_, ok := parseEquipment(code)
	return ok
}
