package sim

import (
	"cmp"
	"fmt"
	"slices"
)

// A parcel is a fungible unit already in custody. Never put a serialised
// ship, an injected skill, a licence or a used original on this book.
const (
	parcelOffset = 2000
	bookKey      = 10
	packKey      = 40
	plateKey     = 100
	parcelCount  = newShipKey + hullCount - legacyShips
)

type parcelStack [parcelCount]int
type parcelHold [parcelCount]uint16
type parcelSpec struct {
	Key    int    `json:"key"`
	Kind   string `json:"kind"`
	Item   int    `json:"item"`
	Name   string `json:"name"`
	Dealer int    `json:"dealer"`
	Volume int    `json:"volume"`
	Units  int    `json:"units"`
}

func isParcel(id int) bool {
	switch {
	case shipItem(id) > 0, id >= bookKey && id < bookKey+skillCount:
		return true
	case id >= packKey && id < packKey+driveCount:
		e := codex.Emitters[id-packKey]
		return e.Magazine > 0 && e.Pack > 0
	case id > plateKey && id < plateKey+hardwareCount:
		t := productionPlan(id - plateKey)
		return t != nil && t.Source == "original"
	}
	return false
}
func parcelVolume(k int) int {
	if h := shipItem(k); h > 0 {
		if h >= legacyShips {
			return codex.Hulls[h].Pack
		}
		// Cradles follow the original fleet's hold economy, in cubic metres.
		return [legacyShips]int{0, 80, 220, 160, 200, 620, 320, 460}[k]
	}
	if k >= packKey && k < packKey+driveCount {
		return 2
	}
	return 1
}
func (p *pilot) commodity(k int) parcelSpec {
	s := baseCommodity(k)
	if s.Kind == "book" {
		s.Dealer = p.bookPrice(s.Item, false)
	}
	return s
}
func baseCommodity(k int) parcelSpec {
	if !isParcel(k) {
		return parcelSpec{}
	}
	s := parcelSpec{Key: k, Volume: parcelVolume(k), Units: 1}
	switch {
	case shipItem(k) > 0:
		id := shipItem(k)
		s.Item, s.Kind, s.Name = id, "hull", codex.Hulls[id].Name
		if id != 7 {
			s.Dealer = codex.Hulls[id].Price
		}
	case k < packKey:
		i := k - bookKey
		s.Item, s.Kind, s.Name, s.Dealer = i, "book", codex.Skills[i].Name+" · 技能书", codex.Skills[i].Price
	case k < plateKey:
		i := k - packKey
		e := codex.Emitters[i]
		s.Item, s.Kind, s.Name, s.Dealer, s.Units = i, "pack", e.Name+" · 补给包", e.Pack, e.Magazine
	default:
		i := k - plateKey
		s.Item, s.Kind, s.Name, s.Dealer = i, "plate", codex.Hardware[i].Name+" · 蓝图原件", productionPlan(i).Price
	}
	return s
}
func (c *career) validParcels() bool {
	for i, where := range c.Berths {
		if !validShipBerth(where, c.Quays[i]) || where != 0 && (i == c.Active || !c.owns(i)) {
			return false
		}
	}
	for k, n := range c.Crates {
		if n > 0 && !isParcel(k) {
			return false
		}
	}
	return true
}
func (h *parcelHold) space() int {
	total := 0
	for k, n := range h {
		if n != 0 {
			total += int(n) * parcelVolume(k)
		}
	}
	return total
}
func (p *pilot) here(i int) bool {
	return i >= 0 && i < hullCount && (p.Berths[i] == 0 || p.Berths[i] == p.berth()+1 && p.Quays[i] == p.Citadel)
}
func (p *pilot) parkHull(old, next int) {
	if old != next {
		if old != capsuleClass {
			p.Berths[old], p.Quays[old] = p.berth()+1, p.Citadel
		} else {
			p.LastShip = 0
		}
		if next != capsuleClass {
			p.Berths[next], p.Quays[next] = 0, 0
		}
	}
}
func whereShip(port int) string {
	if citadelPort(port) {
		return geo.Stars[port%SectorCount].Name + " · 城塞"
	}
	return stationName(port%SectorCount, port/SectorCount)
}
func (p *pilot) deliverHullStock(id, n int, now int64) bool {
	if id <= 0 || id >= hullCount || n <= 0 || n > maxOrderSize {
		return false
	}
	h := &p.grid.world.hub
	h.Lock()
	defer h.Unlock()
	port := p.berth()
	a := h.Markets.account(p.ID)
	box := a.at(port)
	if box.Parcels[shipKey(id)] > maxDeposit-n || a.Deals >= maxEquipmentOrder {
		return false
	}
	box.Parcels[shipKey(id)] += n
	a.Deals++
	a.note(receipt{h.next(), now, port, parcelOffset + shipKey(id), n, 0, "craft", 0})
	return true
}
func (a *holding) parcels(port int) parcelStack {
	if a != nil && a.Vaults[port] != nil {
		return a.Vaults[port].Parcels
	}
	return parcelStack{}
}
func (a *holding) parcelCount(port, k int) int {
	if a != nil && a.Vaults[port] != nil {
		return a.Vaults[port].Parcels[k]
	}
	return 0
}
func (a *holding) clearing() int {
	if a == nil {
		return 0
	}
	return a.Proceeds
}
func (o *order) parcelListing(port int, id string) partListing {
	v := o.listing(port, id)
	v.Item = o.Item - parcelOffset
	return v
}
func orderPriority(a, b partListing) int {
	if a.Side != b.Side {
		return cmp.Compare(a.Side, b.Side)
	}
	if a.Price == b.Price {
		return cmp.Compare(a.ID, b.ID)
	}
	if a.Side == "buy" {
		return cmp.Compare(b.Price, a.Price)
	}
	return cmp.Compare(a.Price, b.Price)
}
func (m *markets) expireParcels(id string, now int64) {
	a := m.Investors[id]
	if a == nil {
		return
	}
	visited := map[int]bool{}
	for _, port := range a.Open {
		if visited[port] {
			continue
		}
		visited[port] = true
		if v := m.Venues[port]; v != nil && slices.ContainsFunc(v.Orders, func(o *order) bool { return o.Owner == id && o.Expires <= now }) {
			m.exchange(port, now)
		}
	}
}
func (m *markets) bestOrders(port, item int, owner string, buy bool, price int, now int64) []*order {
	var list []*order
	v := m.Venues[port]
	if v == nil {
		return nil
	}
	for _, o := range v.Orders {
		if o.Item != item || o.Owner == owner || o.Expires <= now {
			continue
		}
		if buy && o.Side == "sell" && o.Price <= price || !buy && o.Side == "buy" && o.Price >= price {
			list = append(list, o)
		}
	}
	slices.SortFunc(list, func(a, b *order) int {
		return orderPriority(a.publicListing(port, owner), b.publicListing(port, owner))
	})
	return list
}
func parcelName(s parcelSpec, n int) string { return fmt.Sprintf("%s × %d", s.Name, n) }
