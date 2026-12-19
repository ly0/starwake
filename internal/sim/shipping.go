package sim

import (
	"errors"
	"fmt"
	"slices"
)

// The waybill is the sole durable record of sealed cargo and escrow. The
// carrier's ship only mirrors occupied volume, rebuilt on reconnect. Closing
// a job never touches another character's live wallet or ship across sectors.
type waybill struct {
	ID          int64  `json:"id"`
	Owner       string `json:"owner"`
	Carrier     string `json:"carrier,omitempty"`
	Origin      int    `json:"origin"`
	Destination int    `json:"dest"`
	Item        int    `json:"item"`
	Units       int    `json:"units"`
	Pay         int    `json:"pay"`
	Bond        int    `json:"bond"`
	Guild       int64  `json:"guild,omitempty"`
	Issued      int64  `json:"issued"`
	Taken       int64  `json:"taken,omitempty"`
	Until       int64  `json:"until"`
	Closed      int64  `json:"closed,omitempty"`
	State       string `json:"state"`
}
type cargoSlip struct {
	waybill
	Customer string `json:"customer"`
	Captain  string `json:"captain,omitempty"`
}
type freightBulletin struct {
	Type   string      `json:"type"`
	Time   int64       `json:"time"`
	Sector int         `json:"sector"`
	Local  []cargoSlip `json:"local"`
	Owned  []cargoSlip `json:"owned"`
	Active *cargoSlip  `json:"active,omitempty"`
	Guild  int64       `json:"guild,omitempty"`
}
type freightIndex struct {
	boards map[int][]int64
	owned  map[string][]int64
	active map[string]int64
}

const (
	maxShippers   = 128
	shipmentLimit = 8
	maxPackage    = 250
	listingPeriod = 24 * 3600
	freightPeriod = 3600
)

func newFreightIndex() freightIndex {
	return freightIndex{make(map[int][]int64), make(map[string][]int64), make(map[string]int64)}
}
func securityDeposit(item, count int) int { return max(100, codex.Goods[item].Base*count/5) }
func (r waybill) valid(known map[string]string) bool {
	if !validPort(r.Origin) || !validPort(r.Destination) || r.Origin == r.Destination || known[r.Owner] == "" || r.Carrier == r.Owner || r.Guild < 0 ||
		r.Item < 0 || r.Item >= goodsCount || !codex.Goods[r.Item].Tradable || r.Units < 1 || r.Units > maxPackage ||
		r.Pay < 1 || r.Pay > maxUnitPrice || r.Bond != securityDeposit(r.Item, r.Units) || r.Issued < 1 || r.Issued > 1<<48 {
		return false
	}
	switch r.State {
	case "open", "recalled", "expired":
		if r.Carrier != "" || r.Taken != 0 || r.Until != r.Issued+listingPeriod {
			return false
		}
		if r.State == "open" {
			return r.Closed == 0
		}
		if r.State == "expired" {
			return r.Closed >= r.Until
		}
		return r.Closed >= r.Issued && r.Closed < r.Until
	case "aboard", "arrived", "failed":
		if known[r.Carrier] == "" || r.Taken < r.Issued || r.Taken >= r.Issued+listingPeriod || r.Until != r.Taken+freightPeriod {
			return false
		}
		if r.State == "aboard" {
			return r.Closed == 0
		}
		return r.Closed >= r.Taken && (r.State != "arrived" || r.Closed < r.Until)
	default:
		return false
	}
}

func (l *ledger) shippingIndex(known map[string]string) (freightIndex, error) {
	ix := newFreightIndex()
	for id, r := range l.Packages {
		if id <= 0 || id > l.Serial || r.ID != id || !r.valid(known) {
			return ix, errors.New("invalid bonded freight")
		}
		ix.owned[r.Owner] = append(ix.owned[r.Owner], id)
		if len(ix.owned[r.Owner]) > shipmentLimit {
			return ix, errors.New("too many outstanding shipments")
		}
		if r.State == "open" {
			ix.boards[r.Origin] = append(ix.boards[r.Origin], id)
			if len(ix.boards[r.Origin]) > maxShippers {
				return ix, errors.New("oversize freight board")
			}
		} else if r.State == "aboard" {
			if ix.active[r.Carrier] != 0 {
				return ix, errors.New("carrier has two loads")
			}
			ix.active[r.Carrier] = id
		}
	}
	for _, refs := range ix.boards {
		slices.Sort(refs)
	}
	for _, refs := range ix.owned {
		slices.Sort(refs)
	}
	return ix, nil
}
func without(list []int64, id int64) []int64 {
	if i := slices.Index(list, id); i >= 0 {
		return slices.Delete(list, i, i+1)
	}
	return list
}
func (w *World) closePackage(r waybill, state string, now int64) waybill {
	h := &w.hub
	if r.State == "open" {
		h.routes.boards[r.Origin] = without(h.routes.boards[r.Origin], r.ID)
	}
	if r.State == "aboard" {
		delete(h.routes.active, r.Carrier)
	}
	r.State = state
	r.Closed = max(now, r.Taken, r.Issued)
	h.Packages[r.ID] = r
	w.signal(r.Owner)
	return r
}
func (w *World) freightStatus(id int64, now int64) waybill {
	r := w.hub.Packages[id]
	if r.Until <= now {
		if r.State == "open" {
			return w.closePackage(r, "expired", r.Until)
		}
		if r.State == "aboard" {
			return w.closePackage(r, "failed", r.Until)
		}
	}
	return r
}
func (p *pilot) unloadSeal() {
	p.Freight -= p.Sealed
	p.Sealed, p.Manifest, p.Arrival = 0, 0, 0
	p.dirty()
}
func (p *pilot) loadSeal(r waybill) {
	p.Sealed, p.Manifest, p.Arrival = r.Units, r.ID, r.Until
	p.Freight += r.Units
}
func (w *World) restoreManifest(p *pilot, now int64) bool {
	if id := w.hub.routes.active[p.ID]; id != 0 {
		r := w.freightStatus(id, now)
		if r.State == "aboard" {
			if p.room() < r.Units {
				return false
			}
			p.loadSeal(r)
		} else {
			p.notice("承运超时 · 保证金已转给委托人")
		}
	}
	return true
}

// An issuer may have already reclaimed a timed-out order. The carrier's
// cached reservation is released under its own sector lock, exactly once.
func (w *World) checkManifest(p *pilot, now int64) {
	if p.Manifest == 0 || now < p.Arrival {
		return
	}
	w.breakSeal(p, now)
}
func (w *World) breakSeal(p *pilot, now int64) {
	w.hub.Lock()
	if r, ok := w.hub.Packages[p.Manifest]; ok && r.State == "aboard" && r.Carrier == p.ID {
		w.closePackage(r, "failed", now)
	}
	w.hub.Unlock()
	p.unloadSeal()
	p.write(now, "承运中止 · 保证金没收", 0)
	p.notice("承运中止 · 保税货箱由星港回收，保证金赔付委托人")
}
func (w *World) haulBoard(p *pilot, port int, now int64) freightBulletin {
	h := &w.hub
	h.Lock()
	defer h.Unlock()
	list := freightBulletin{Type: "freight", Sector: port, Time: now, Guild: p.guild()}
	slip := func(r waybill) cargoSlip { return cargoSlip{r, h.names[r.Owner], h.names[r.Carrier]} }
	for _, id := range h.routes.owned[p.ID] {
		list.Owned = append(list.Owned, slip(w.freightStatus(id, now)))
	}
	if p.Manifest != 0 {
		if r := w.freightStatus(p.Manifest, now); r.State == "aboard" {
			v := slip(r)
			list.Active = &v
		}
	}
	for _, id := range slices.Clone(h.routes.boards[port]) {
		r := w.freightStatus(id, now)
		if r.State != "open" || r.Owner == p.ID || r.Guild != 0 && r.Guild != p.guild() || h.Network.muted(p.ID, r.Owner) || h.Network.muted(r.Owner, p.ID) {
			continue
		}
		list.Local = append(list.Local, slip(r))
	}
	return list
}

func (z *sector) issuePackage(p *pilot, c Command, now int64) {
	w := z.world
	h := &w.hub
	id := z.berth()
	if !p.Docked || c.Origin != id || c.Ref != p.Serial+1 || !validPort(c.Slot) || c.Slot == id || c.Value <= 0 || c.Value > maxPackage || c.Item < 0 || c.Item >= goodsCount || !codex.Goods[c.Item].Tradable || c.Price <= 0 || c.Price > maxUnitPrice {
		p.notice("请核对所在星港、货运内容与目的地")
		return
	}
	if c.Note != "" && (c.Note != "guild" || p.guild() == 0) {
		p.notice("没有对应军团，请改为公开招募")
		return
	}
	if c.Value > p.available(c.Item) || c.Price > p.Credits {
		p.notice("货品或运费不足，无法托管")
		return
	}
	if len(h.routes.boards[id]) >= maxShippers {
		for _, ref := range slices.Clone(h.routes.boards[id]) {
			w.freightStatus(ref, now)
		}
	}
	if len(h.routes.boards[id]) >= maxShippers || len(h.routes.owned[p.ID]) >= shipmentLimit {
		p.notice("请先结清个人运单或等待本港名额")
		return
	}
	if h.Packages == nil {
		h.Packages = make(map[int64]waybill)
	}
	r := waybill{ID: h.next(), Owner: p.ID, Origin: id, Destination: c.Slot, Item: c.Item, Units: c.Value, Pay: c.Price, Bond: securityDeposit(c.Item, c.Value), Issued: now, Until: now + listingPeriod, State: "open"}
	if c.Note == "guild" {
		r.Guild = p.guild()
	}
	p.adjust(r.Item, -r.Units)
	p.Credits -= r.Pay
	p.Serial++
	p.write(now, "货运托管 · "+codex.Goods[r.Item].Name, -r.Pay)
	h.Packages[r.ID] = r
	h.routes.owned[p.ID] = append(h.routes.owned[p.ID], r.ID)
	h.routes.boards[id] = append(h.routes.boards[id], r.ID)
	p.notice("运单已发布 · 货物和运费由星港托管")
}

// Freight and player currency change within the same world checkpoint.
// A finished shipment retains settled goods and any refund until the
// customer can fit them in a locker and wallet. No balance saturation.
func (z *sector) haulCommand(p *pilot, c Command, now int64) bool {
	if c.Op != "haul" {
		return false
	}
	w := z.world
	h := &w.hub
	h.Lock()
	defer h.Unlock()
	if c.Mode == "issue" {
		z.issuePackage(p, c, now)
		return true
	}
	r := w.freightStatus(c.Ref, now)
	stale := func() bool { p.notice("运单状态变更或无权执行此操作"); return true }
	if r.ID == 0 {
		return stale()
	}
	switch c.Mode {
	case "accept":
		if r.State != "open" || r.Owner == p.ID || r.Guild != 0 && r.Guild != p.guild() || h.Network.muted(r.Owner, p.ID) || h.Network.muted(p.ID, r.Owner) {
			return stale()
		}
		if p.Manifest != 0 || h.routes.active[p.ID] != 0 || !p.Docked || p.berth() != r.Origin {
			p.notice("请在始发港承接，每次限一箱")
			return true
		}
		if p.Credits < r.Bond || p.room() < r.Units {
			p.notice("舱位或保证金不足")
			return true
		}
		r.State = "aboard"
		r.Carrier = p.ID
		r.Taken = max(r.Issued, now)
		r.Until = r.Taken + freightPeriod
		h.routes.boards[r.Origin] = without(h.routes.boards[r.Origin], r.ID)
		h.routes.active[p.ID] = r.ID
		h.Packages[r.ID] = r
		p.loadSeal(r)
		p.Credits -= r.Bond
		p.write(now, "承运保证金", -r.Bond)
		w.signal(r.Owner)
		p.notice("保税货箱已装船 · 请在一小时内交付")
	case "deliver":
		if r.State != "aboard" || p.ID != r.Carrier || p.Manifest != r.ID {
			return stale()
		}
		if !p.Docked || p.berth() != r.Destination {
			p.notice("请先在运单目的港停靠")
			return true
		}
		earned := r.Bond + r.Pay
		if p.Credits > maxBalance-earned {
			p.notice("账户余额已达限额")
			return true
		}
		w.closePackage(r, "arrived", now)
		p.unloadSeal()
		p.History.Shipments++
		p.Credits += earned
		p.write(now, "交付运单 · 运费与保证金", earned)
		p.notice(fmt.Sprintf("交付完成 · 运费 %d CR，退回 %d CR", r.Pay, r.Bond))
	case "forfeit":
		if r.State != "aboard" || p.ID != r.Carrier || p.Manifest != r.ID {
			return stale()
		}
		w.closePackage(r, "failed", now)
		p.unloadSeal()
		p.write(now, "放弃承运", 0)
		p.notice("货物退回始发地，保证金已赔付")
	case "recall":
		if p.ID != r.Owner || r.State != "open" {
			return stale()
		}
		w.closePackage(r, "recalled", now)
		p.notice("已撤回运单，请在任意港口办理结清")
	case "claim":
		if p.ID != r.Owner || r.State == "open" || r.State == "aboard" {
			return stale()
		}
		if !p.Docked {
			p.notice("请在任意星港办理结清")
			return true
		}
		port, refund := r.Origin, r.Pay
		if r.State == "arrived" {
			port, refund = r.Destination, 0
		}
		if r.State == "failed" {
			refund += r.Bond
		}
		stock := h.Markets.account(p.ID).at(port)
		if stock.Items[r.Item] > maxDeposit-r.Units || p.Credits > maxBalance-refund {
			p.notice("请先腾出仓库空间或账户额度")
			return true
		}
		stock.Items[r.Item] += r.Units
		p.Credits += refund
		name := stationName(port%SectorCount, port/SectorCount)
		p.write(now, "运单结清 · "+name, refund)
		h.routes.owned[p.ID] = without(h.routes.owned[p.ID], r.ID)
		if len(h.routes.owned[p.ID]) == 0 {
			delete(h.routes.owned, p.ID)
		}
		delete(h.Packages, r.ID)
		p.notice(fmt.Sprintf("已入库至 %s · 返还与赔付合计 %d CR", name, refund))
	default:
		return stale()
	}
	return true
}
