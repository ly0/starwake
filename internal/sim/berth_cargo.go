package sim

import (
	"errors"
	"fmt"
	"slices"
)

// A capsule has no hold. The port issues a private receipt for a whole
// consignment, including unique drawings. Sealing the consignment here
// also works at an XL berth without exposing an NPC station's market.
// The matching ship loads it on boarding. If a pilot changes fit, sells
// the ship or moves to a different hull, the receipt still belongs to
// the pilot and must be collected in person at the same port.
type berthReceipt struct {
	Ticket int64 `json:"ticket"`
	Port   int   `json:"port"`
	Quay   int64 `json:"quay,omitempty"`
	Hull   int   `json:"hull"`
	Space  int   `json:"space"`
}
type berthParcel struct {
	berthReceipt
	Goods driftHold `json:"goods"`
}

func (b berthReceipt) local(p *pilot) bool {
	return p.Docked && p.berth() == b.Port && p.Citadel == b.Quay
}
func (d *driftHold) volume() int {
	p := pilot{sleeves: d.Shelves}
	return d.Ore + d.ordinarySpace(&p) + len(d.Plates)
}
func (d *driftHold) ordinarySpace(p *pilot) int {
	gear := equipmentStore{Cargo: d.Parts}
	n := d.Prisms.space() + d.Books.total() + gear.cargoSpace() + d.Parcels.space() + p.holdSpace(d.Kits)
	for _, v := range d.Goods {
		n += v
	}
	return n
}
func (l *ledger) checkCargoSheets(d *driftHold, owner string, tickets map[int64]string) error {
	if len(d.Plates) > blueprintLimit {
		return errors.New("invalid parked blueprints")
	}
	for _, b := range d.Plates {
		if b.ID <= 0 || b.ID > l.Serial || tickets[b.ID] != "" || b.Port != printHold || !b.valid() {
			return errors.New("invalid stored blueprint")
		}
		tickets[b.ID] = owner
	}
	return nil
}
func (l *ledger) checkBerthCargo(known map[string]string, tickets map[int64]string) error {
	for owner, boxes := range l.BerthCargo {
		if known[owner] == "" || len(boxes) == 0 || len(boxes) > hullCount {
			return errors.New("invalid berth cargo owner")
		}
		for _, b := range boxes {
			if b.Ticket <= 0 || b.Ticket > l.Serial || tickets[b.Ticket] != "" || b.Hull < 0 || b.Hull >= hullCount || !validShipBerth(b.Port+1, b.Quay) || b.Space <= 0 || b.Space > maxDeposit || b.Goods.Fuel != [4]int{} || len(b.Goods.Truss) > 0 || !b.Goods.valid(b.Hull) || b.Goods.volume() != b.Space {
				return errors.New("invalid berth receipt")
			}
			tickets[b.Ticket] = owner
			if e := l.checkCargoSheets(&b.Goods, owner, tickets); e != nil {
				return e
			}
		}
	}
	return nil
}

// Hold the clearing house lock while handing over the original print ids.
func (h *clearingHouse) packPrints(p *pilot, cargo *driftHold) {
	if p.printCargo == 0 {
		return
	}
	d := h.Markets.account(p.ID).Press
	for _, b := range d.Blueprints {
		if b.Port == printHold {
			cargo.Plates = append(cargo.Plates, b)
		}
	}
	d.Blueprints = slices.DeleteFunc(d.Blueprints, func(b blueprint) bool { return b.Port == printHold })
	d.Ref = min(d.Ref+1, maxEquipmentOrder)
	p.printCargo = 0
}
func (h *clearingHouse) unpackPrints(p *pilot, cargo *driftHold) string {
	if len(cargo.Plates) == 0 {
		return ""
	}
	d := h.Markets.prints(p.ID)
	if d.occupied()+len(cargo.Plates) > blueprintLimit || d.Ref >= maxEquipmentOrder {
		return "蓝图档案已满，请先整理"
	}
	a := h.Markets.account(p.ID)
	if a.Press == nil {
		a.Press = &printStore{}
	}
	a.Press.Blueprints = append(a.Press.Blueprints, cargo.Plates...)
	a.Press.Ref++
	p.printCargo = len(cargo.Plates)
	return ""
}
func (p *pilot) berthReceipts() []berthReceipt {
	if !p.Docked {
		return nil
	}
	h := &p.grid.world.hub
	h.Lock()
	defer h.Unlock()
	var list []berthReceipt
	for _, b := range h.BerthCargo[p.ID] {
		list = append(list, b.berthReceipt)
	}
	return list
}
func (p *pilot) sealAtBerth() string {
	if p.loaded() == 0 {
		return ""
	}
	h := &p.grid.world.hub
	h.Lock()
	defer h.Unlock()
	list := h.BerthCargo[p.ID]
	if len(list) >= hullCount {
		return "离舰寄存已满，请先取回原有货物"
	}
	for _, b := range list {
		if b.Hull == p.Active && b.local(p) {
			return "本港还有本舰的寄存货物，请先取回"
		}
	}
	// Build a candidate before detaching any actual cargo. Fuel and
	// construction racks remain on their own ship as with a normal refit.
	d := p.looseCargo()
	if !d.valid(p.Active) || d.volume()+p.printCargo != p.loaded() || p.loaded() > maxDeposit {
		return "货物清单已变动，请核对后再离舰"
	}
	b := berthParcel{berthReceipt{h.next(), p.berth(), p.Citadel, p.Active, p.loaded()}, d}
	h.packPrints(p, &b.Goods)
	p.clearLooseCargo()
	if h.BerthCargo == nil {
		h.BerthCargo = make(map[string][]berthParcel)
	}
	h.BerthCargo[p.ID] = append(slices.Clone(list), b)
	p.notice(fmt.Sprintf("已封存 %d m³ 货物，返回原泊位登舰时取回", b.Space))
	return ""
}

// An explicit collection carries a non-reusable receipt. Automatic
// collection is only for the original class on normal boarding.
func (p *pilot) collectBerthCargo(ticket int64) {
	if p.inCapsule() || !p.Docked || ticket < 0 {
		return
	}
	h := &p.grid.world.hub
	h.Lock()
	defer h.Unlock()
	list := h.BerthCargo[p.ID]
	for i, b := range list {
		if !b.local(p) || ticket == 0 && p.Active != b.Hull || ticket != 0 && ticket != b.Ticket {
			continue
		}
		if p.loaded() != 0 || p.Manifest != 0 || p.Sealed != 0 || p.ship.Units != 0 || p.Task.Units != 0 {
			p.notice("寄存货物留在本港，请先清空货舱再领回")
			return
		}
		if b.Space > p.Capacity {
			p.notice(fmt.Sprintf("寄存货物留在本港，需 %d m³ 空余舱位", b.Space))
			return
		}
		q := b.Goods
		if why := h.unpackPrints(p, &q); why != "" {
			p.notice(why)
			return
		}
		q.Fuel = p.Engine.Tanks[p.Active]
		if p.Active == 5 {
			q.Truss = p.Truss
		}
		q.install(p)
		p.Freight += p.printCargo
		if len(list) == 1 {
			delete(h.BerthCargo, p.ID)
		} else {
			h.BerthCargo[p.ID] = slices.Delete(slices.Clone(list), i, i+1)
		}
		p.dirty()
		p.notice(fmt.Sprintf("已取回 %d m³ 离舰寄存货物", b.Space))
		return
	}
	if ticket != 0 {
		p.notice("寄存单已领取或不在此泊位")
	}
}
func (h *clearingHouse) rescueBerthCargo(p *pilot, now int64) bool {
	boxes := h.BerthCargo[p.ID]
	changed := false
	for i, b := range boxes {
		if b.Quay == 0 || h.Yards[b.Quay].matchesBerth(b.Port%SectorCount, b.Port/SectorCount, now) {
			continue
		}
		if !changed {
			boxes = slices.Clone(boxes)
			changed = true
		}
		boxes[i].Quay = 0
		boxes[i].Port = b.Port % SectorCount
	}
	if changed {
		h.BerthCargo[p.ID] = boxes
	}
	return changed
}
