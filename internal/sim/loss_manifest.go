package sim

import (
	"fmt"
	"math/rand/v2"
	"slices"
)

// The same numeric namespaces are used at the clearing house and on a
// wreck. A notice is a description of the transaction, never an inventory.
// In particular, neither a licensed fitting nor a serialised print can be
// turned into a market item by a client asking to recover one.
const maxLossLines = 8192

type lossLine struct {
	Piece  *prismPiece `json:"piece,omitempty"`
	Item   int         `json:"item"`
	Count  int         `json:"count"`
	From   string      `json:"from"`
	Status string      `json:"status"`
	Slot   int         `json:"slot,omitempty"` // one-based physical position
}
type itemCard struct {
	Art    int    `json:"art,omitempty"`
	Name   string `json:"name"`
	Type   string `json:"type"`
	Price  int    `json:"price"`
	Litres int    `json:"litres"`
}

func cargoKey(k int) bool {
	return k >= 0 && k < goodsCount || k >= partOffset+1 && k < partOffset+hardwareCount ||
		k >= parcelOffset && k < parcelOffset+parcelCount && isParcel(k-parcelOffset) || product(k) != nil
}
func transferable(k int) bool {
	return cargoKey(k) && (k == ore || marketItem(k))
}
func recoveryCard(k int) itemCard {
	switch {
	case k >= articleStart:
		a := product(k)
		return itemCard{a.Art, a.Name, a.Group, a.Price, a.Volume}
	case k >= parcelOffset:
		a := baseCommodity(k - parcelOffset)
		return itemCard{a.Item, a.Name, a.Kind, a.Dealer, 1000 * a.Volume}
	case k >= partOffset:
		v := codex.Hardware[k-partOffset]
		return itemCard{k - partOffset, v.Name, "part", v.Cost, 1000 * v.Volume}
	default:
		v := codex.Goods[k]
		return itemCard{k, v.Name, "goods", v.Base, 1000}
	}
}
func (g lossLine) valid() bool {
	if g.Piece != nil && (!g.Piece.valid() || g.Piece.Base != g.Item || g.Count != 1 || g.From != "instrument" && g.From != "cargo" || g.Status != "space" && g.Status != "lost") {
		return false
	}
	if !cargoKey(g.Item) || g.Count < 1 || g.Count > maxDeposit || g.Slot < 0 || g.Slot > equipmentSlots {
		return false
	}
	switch g.Status {
	case "vacant":
		return g.From == "maintenance" && g.Slot == 0 && g.Count == 1 && shipItem(g.Item-parcelOffset) > 0
	case "lost", "home", "licence":
	case "space":
		if !transferable(g.Item) || g.From == "implant" || g.From == "rig" || g.From == "dose" {
			return false
		}
	default:
		return false
	}
	switch g.From {
	case "maintenance":
		return g.Status == "lost" && g.Count == 1 && g.Slot == 0 && shipItem(g.Item-parcelOffset) > 0
	case "cargo", "truss", "fuel", "drone", "dose", "mineBay", "plantBay", "fleetBay":
		return g.Slot == 0
	case "module", "instrument", "rig", "implant":
		return g.Slot > 0
	}
	return false
}
func (r *lossLog) line(k, n int, src, outcome string, slot int) {
	if n > 0 {
		r.Goods = append(r.Goods, lossLine{nil, k, n, src, outcome, slot})
	}
}
func (r *lossLog) estimate() int64 {
	total := int64(0)
	if r.Hull < hullCount {
		total = int64(codex.Hulls[r.Hull].Price)
	}
	for _, g := range r.Goods {
		if g.Status == "home" || g.Status == "licence" {
			continue
		}
		v := int64(recoveryCard(g.Item).Price) * int64(g.Count)
		total = min(1<<53-1, total+v)
	}
	return total
}
func (r *lossLog) roll(k, n int, src string, slot int) {
	if n <= 0 {
		return
	}
	status := "lost"
	if r.Mode != "abyss" && transferable(k) && rand.Uint32()&1 == 1 {
		status = "space"
	}
	r.line(k, n, src, status, slot)
}
func (r *lossLog) rollPiece(f prismPiece, src string, slot int) {
	r.roll(f.Base, 1, src, slot)
	r.Goods[len(r.Goods)-1].Piece = &f
}
func (r *lossLog) implants(p *pilot) {
	if p.Institute == nil {
		return
	}
	for i, k := range p.Institute.Implants {
		if k != 0 {
			r.line(k, 1, "implant", "lost", i+1)
		}
	}
	for _, d := range p.Institute.Doses {
		if d.Until > r.At && product(d.Item).n("travels") == 0 {
			r.line(d.Item, 1, "dose", "lost", 0)
		}
	}
}
func (r *lossLog) equipment(k retainedHull, fuel [4]int) {
	if f, ok := parseEquipment(k.Fit); ok {
		paid := k.Paid & f.tangible()
		for j, raw := range f.Slots {
			id := int(raw & 127)
			if id == 0 {
				continue
			}
			key := id + partOffset
			switch {
			case position(j) == rigRack:
				r.line(key, 1, "rig", "lost", j+1)
			case (paid>>j)&1 == 0:
				r.line(key, 1, "module", "licence", j+1)
			case j < firstRig && k.Wear[j] > 0:
				// There is no tradeable second-hand wear state.
				r.line(key, 1, "module", "lost", j+1)
			default:
				r.roll(key, 1, "module", j+1)
			}
		}
	}
	for j, q := range k.Magazines {
		if q.ID == 0 {
			continue
		}
		if q.Wear > 0 {
			r.line(q.ID, q.Units, "instrument", "lost", j+1)
		} else {
			r.roll(q.ID, q.Units, "instrument", j+1)
		}
	}
	for j, c := range k.Cutters {
		if c.ID != 0 {
			if c.Damage > 0 {
				r.line(c.ID, 1, "instrument", "lost", j+1)
			} else {
				r.roll(c.ID, 1, "instrument", j+1)
			}
		}
	}
	for j, v := range k.Instruments {
		if f := k.Prismatic.at(j); f.Serial > 0 {
			r.rollPiece(f, "instrument", j+1)
		} else if v != 0 {
			r.roll(max(v, -v), 1, "instrument", j+1)
		}
	}
	for _, u := range k.Craft {
		if u.Moor != nil || u.Lost > 0 {
			r.line(u.Model, u.Count, "drone", "lost", 0)
		} else {
			r.roll(u.Model, u.Count, "drone", 0)
		}
	}
	for j, n := range fuel {
		r.roll(saltStart+j, n, "fuel", 0)
	}
}

// Uncrewed and abyssal losses have no rescue operator. Do not merge a
// stack in a dedicated bay with a different stack in the hold before rolls.
func (r *lossLog) unprotected(d *driftHold) {
	for _, u := range d.Prisms {
		r.rollPiece(u, "cargo", 0)
	}
	r.roll(ore, d.Ore, "cargo", 0)
	for i, n := range d.Goods {
		r.roll(i, n, "cargo", 0)
	}
	for i, n := range d.Parts {
		r.roll(partOffset+i, int(n), "cargo", 0)
	}
	for i, n := range d.Parcels {
		r.roll(parcelOffset+i, int(n), "cargo", 0)
	}
	for i, n := range d.Books {
		r.roll(parcelOffset+bookKey+i, int(n), "cargo", 0)
	}
	for _, i := range d.Kits.ids() {
		r.roll(i, d.Kits[i], "cargo", 0)
	}
	for _, i := range d.Truss.ids() {
		r.roll(i, d.Truss[i], "truss", 0)
	}
	if len(d.Plates) > 0 {
		r.Prints = len(d.Plates)
		r.PrintStatus = "lost"
	}
}

// An index in the destruction report is stable when other cargo is removed.
// It is never a product ID or accepted as one by the exchange.
const wreckPieceKey = 60000

func (r *lossLog) fragments() map[int]prismPiece {
	var a map[int]prismPiece
	for i, g := range r.Goods {
		if g.Piece != nil && g.Status == "space" {
			if a == nil {
				a = map[int]prismPiece{}
			}
			a[wreckPieceKey+i] = *g.Piece
		}
	}
	return a
}
func (r *lossLog) remaining() map[int]int {
	var a map[int]int
	for i, g := range r.Goods {
		if g.Status != "space" {
			continue
		}
		if a == nil {
			a = make(map[int]int)
		}
		if g.Piece != nil {
			a[wreckPieceKey+i] = 1
		} else {
			a[g.Item] += g.Count
		}
	}
	return a
}
func (r *lossLog) rescued(k, n, saved int, src string) {
	r.line(k, saved, src, "home", 0)
	status := "lost"
	if transferable(k) {
		status = "space"
	}
	r.line(k, n-saved, src, status, 0)
}

// Cargo pickup works in whole units. Only the aggregate volume of articles
// rounds up to cubic metres. Check the entire transaction on a private
// candidate first, preserving reservations and the legacy probe allowance.
type wreckItem struct {
	itemCard
	Item  int `json:"item"`
	Count int `json:"count"`
	Fits  int `json:"fits"`
}

func (p *pilot) collectable(k, n int) int {
	if n <= 0 || p.inCapsule() || !transferable(k) || p.room() < 0 {
		return 0
	}
	switch {
	case k >= articleStart:
		litres := p.holdLitres(p.Load)
		free := (p.room()+(litres+999)/1000)*1000 - litres
		v := product(k).Volume
		if v > 0 {
			n = min(n, free/v)
		}
		return max(0, min(n, maxDeposit-p.Load[k]))
	case k >= parcelOffset:
		i := k - parcelOffset
		return min(n, 65535-int(p.Crates[i]), p.room()/max(1, parcelVolume(i)))
	case k >= partOffset:
		i := k - partOffset
		return min(n, 65535-int(p.Equipment.Cargo[i]), p.room()/max(1, codex.Hardware[i].Volume))
	default:
		return max(0, min(n, maxDeposit-p.balance(k), p.room()))
	}
}
func (p *pilot) planWreck(items map[int]int, pieces map[int]prismPiece) (driftHold, int, string) {
	if p.inCapsule() || len(items) == 0 {
		return driftHold{}, 0, "太空舱没有货舱，请驾驶舰船回收"
	}
	d := p.looseCargo()
	d.Kits = d.Kits.copy()
	if len(pieces) > 0 {
		d.Prisms = slices.Clone(d.Prisms)
	}
	load := 0
	litres := p.holdLitres(p.Load)
	for k, n := range items {
		if f, ok := pieces[k]; ok {
			if n != 1 || !f.valid() {
				return driftHold{}, 0, "重构序号已变化"
			}
			d.Prisms = append(d.Prisms, f)
			load += f.space()
			continue
		}
		if n < 1 || n > p.collectable(k, n) {
			return driftHold{}, 0, "货舱空间或堆叠上限不足，请分批取走"
		}
		switch {
		case k >= articleStart:
			d.Kits.add(k, n)
		case k >= parcelOffset:
			d.Parcels[k-parcelOffset] += uint16(n)
			load += n * parcelVolume(k-parcelOffset)
		case k >= partOffset:
			d.Parts[k-partOffset] += uint16(n)
			load += n * codex.Hardware[k-partOffset].Volume
		case k == ore:
			d.Ore += n
			load += n
		default:
			d.Goods[k] += n
			load += n
		}
	}
	load += (p.holdLitres(d.Kits)+999)/1000 - (litres+999)/1000
	if load < 0 || load > p.room() {
		return driftHold{}, 0, fmt.Sprintf("请再腾出 %d m³ 货舱，或分批取走", max(1, load-p.room()))
	}

	return d, load, ""
}
func (p *pilot) takeWreck(items map[int]int, pieces map[int]prismPiece) string {
	d, load, why := p.planWreck(items, pieces)
	if why != "" {
		return why
	}
	p.Prisms = d.Prisms
	p.Freight += load - (d.Ore - p.Cargo)
	p.Cargo, p.Items, p.Crates, p.Equipment.Cargo, p.Load = d.Ore, d.Goods, d.Parcels, d.Parts, d.Kits
	p.dirty()
	return ""
}
