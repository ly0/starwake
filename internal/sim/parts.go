package sim

import (
	"cmp"
	"fmt"
	"slices"
)

// Item numbers below partOffset are reserved for fungible commodities. No
// equipment item is ever accepted as an index into the commodity inventory.
const (
	partOffset = 1000
	maxLoyalty = 1_000_000_000
)

type moduleStack [hardwareCount]int

func tradablePart(k int) bool { return k > 0 && k < hardwareCount && !freeFitting(k) }
func marketItem(item int) bool {
	return product(item) != nil || item >= 0 && item < goodsCount && codex.Goods[item].Tradable || item > partOffset && tradablePart(item-partOffset) || item > parcelOffset && isParcel(item-parcelOffset)
}
func (b *locker) traded(k int) int {
	if k >= articleStart {
		return b.Kits[k]
	}
	if k >= parcelOffset {
		return b.Parcels[k-parcelOffset]
	}
	if k >= partOffset {
		return b.Parts[k-partOffset]
	}
	return b.Items[k]
}
func (b *locker) addTraded(k, n int) {
	if k >= articleStart {
		b.Kits.add(k, n)
		return
	}
	if k >= parcelOffset {
		b.Parcels[k-parcelOffset] += n
		return
	}
	if k >= partOffset {
		b.Parts[k-partOffset] += n
		return
	}
	b.Items[k] += n
}
func (m *markets) atPort(pilot string, id int) moduleStack {
	if a := m.Investors[pilot]; a != nil {
		if box := a.Vaults[id]; box != nil {
			return box.Parts
		}
	}
	return moduleStack{}
}
func (p *pilot) localParts() moduleStack {
	if p.grid == nil || !p.Docked {
		return moduleStack{}
	}
	h := &p.grid.world.hub
	h.Lock()
	defer h.Unlock()
	return h.Markets.atPort(p.ID, p.berth())
}
func (s *equipmentStore) cargoSpace() int {
	space := 0
	for k, n := range s.Cargo {
		space += int(n) * codex.Hardware[k].Volume
	}
	return space
}

// LP cannot be transferred between corporations. Only settlement of an
// accepted assignment or a completed story chapter grants points.
func (p *pilot) earnLoyalty(agent, points int) string {
	if agent < 0 || agent >= len(codex.Agents) {
		return ""
	}
	for i, w := range codex.Workshops {
		if w.Name == codex.Agents[agent].Network {
			award := min(maxLoyalty-p.Equipment.Loyalty[i], points)
			p.Equipment.Loyalty[i] += award
			return fmt.Sprintf(" · %s +%d LP", w.Name, award)
		}
	}
	return ""
}
func (h *clearingHouse) recordParts(a *holding, port int, qty moduleStack, now int64, source string) {
	v := h.Markets.exchange(port, now)
	for id, n := range qty {
		if n <= 0 {
			continue
		}
		price := codex.Hardware[id].Cost
		if source == "craft" {
			price = 0
		}
		amount := -price * n
		if source == "dealer-bid" {
			price = price * 45 / 100
			amount = price * n
		}
		a.note(receipt{h.next(), now, port, partOffset + id, n, price, source, amount})
		if source != "redeem" && source != "craft" {
			v.tick(partOffset+id, printTick{now, price, n, source})
		}
	}
}

// Receive the actual manufactured units in the station where the job was
// placed. Old jobs and licenses retain the terms under which they were paid.
func (p *pilot) deliverParts(id, n int, now int64) bool {
	if !tradablePart(id) || n <= 0 || p.Equipment.Order >= maxEquipmentOrder {
		return false
	}
	h := &p.grid.world.hub
	h.Lock()
	defer h.Unlock()
	port := p.berth()
	a := h.Markets.account(p.ID)
	b := a.at(port)
	if b.Parts[id] > maxDeposit-n {
		return false
	}
	b.Parts[id] += n
	var qty moduleStack
	qty[id] = n
	h.recordParts(a, port, qty, now, "craft")
	p.Equipment.Order++
	return true
}

// All mutations share the same sector / hub lock order as a checkpoint.
// Ref, Origin and the exact quote bind a purchase to one hangar and prevent
// a reconnect or a double click from repeating a settled bill.
func (z *sector) tradePart(p *pilot, c Command, now int64) {
	port := z.berth()
	if !p.Docked || z.port.Kind != "station" || c.Origin != port+1 || c.Ref != p.Equipment.Order+1 || p.Equipment.Order >= maxEquipmentOrder {
		p.notice("请在当前空间站重新确认装备订单")
		return
	}
	h := &z.world.hub
	m := &h.Markets
	if c.Mode == "source" || c.Mode == "counter" {
		message, ok := h.purchaseBasket(p, port, c, now)
		if ok {
			p.Equipment.Order++
			p.dirty()
		}
		p.notice(message)
		return
	}
	id, n := c.Item, c.Value
	if c.Mode != "bulk" && (!tradablePart(id) || n < 1 || n > maxOrderSize) {
		p.notice("装备或数量无效")
		return
	}
	stock := m.atPort(p.ID, port)
	var qty moduleStack
	var message string
	switch c.Mode {
	case "bulk", "buy", "redeem":
		if c.Mode == "bulk" {
			if len(c.Parts) < 1 || len(c.Parts) > equipmentSlots {
				p.notice("购物清单无效")
				return
			}
			for _, line := range c.Parts {
				k, u := line[0], line[1]
				if !tradablePart(k) || u < 1 || u > maxOrderSize || qty[k] != 0 {
					p.notice("请核对清单数量和型号")
					return
				}
				qty[k] = u
			}
		} else {
			qty[id] = n
		}
		total, units := 0, 0
		for k, u := range qty {
			if u == 0 {
				continue
			}
			g := codex.Hardware[k]
			if g.Cost <= 0 || (c.Mode == "redeem") != (g.Corp > 0) {
				p.notice("该型号需通过制造、兑换或玩家订单取得")
				return
			}
			if stock[k] > maxDeposit-u {
				p.notice("本港机库空间不足")
				return
			}
			stock[k] += u
			total += u * g.Cost
			units += u
		}
		if total != c.Price || p.Credits < total {
			p.notice("请核对总价和账户余额")
			return
		}
		kind, title := "dealer-ask", "装备市场"
		if c.Mode == "redeem" {
			g := codex.Hardware[id]
			index, lp := g.Corp-1, g.LP*n
			if c.Slot != lp || p.Equipment.Loyalty[index] < lp {
				p.notice("请核对所属机构和忠诚点余额")
				return
			}
			p.Equipment.Loyalty[index] -= lp
			kind, title = "redeem", codex.Workshops[index].Name+fmt.Sprintf(" −%d LP", lp)
		}
		a := m.account(p.ID)
		a.at(port).Parts = stock
		h.recordParts(a, port, qty, now, kind)
		p.Credits -= total
		p.write(now, title+fmt.Sprintf(" · %d 件", units), -total)
		message = fmt.Sprintf("%d 件装备已送入本港机库 · 支付 %d CR", units, total)
	case "sell":
		g := codex.Hardware[id]
		amount := n * (g.Cost * 45 / 100)
		if g.Corp > 0 || amount <= 0 || c.Price != amount || amount > maxBalance-p.Credits || stock[id] < n {
			p.notice("请核对本港库存和回收报价")
			return
		}
		a := m.account(p.ID)
		a.at(port).Parts[id] -= n
		qty[id] = n
		h.recordParts(a, port, qty, now, "dealer-bid")
		p.Credits += amount
		p.write(now, "装备回收 · "+g.Name, amount)
		message = fmt.Sprintf("%s × %d · 收入 %d CR", g.Name, n, amount)
	case "pack", "unpack":
		g := codex.Hardware[id]
		space := n * g.Volume
		aboard := int(p.Equipment.Cargo[id])
		if c.Mode == "pack" {
			if space > p.room() || stock[id] < n || aboard+n > 65535 {
				p.notice("请核对本港库存和货舱剩余体积")
				return
			}
			message = fmt.Sprintf("%s × %d 已装船 · 占用 %d m³", g.Name, n, space)
		} else {
			if aboard < n || stock[id] > maxDeposit-n {
				p.notice("请核对随船装备数量和机库容量")
				return
			}
			message = fmt.Sprintf("%s × %d 已存入本港机库", g.Name, n)
			n = -n
			space = -space
		}
		p.Freight += space
		p.Equipment.Cargo[id] = uint16(aboard + n)
		m.account(p.ID).at(port).Parts[id] -= n
	case "bid", "ask", "takeAsk", "takeBid", "cancel":
		var done bool
		message, done = z.partOrder(p, c, now)
		if !done {
			p.notice(message)
			return
		}
	default:
		p.notice("请选择装备交易方式")
		return
	}
	p.Equipment.Order++
	p.dirty()
	p.notice(message)
}

// Standing orders share escrow, expiry and price-time priority with goods.
// A direct take is all-or-nothing and binds to the displayed best listing.
// Remote purchases stay at the selling station in the current region.
func (z *sector) partOrder(p *pilot, c Command, now int64) (string, bool) {
	h := &z.world.hub
	m := &h.Markets
	port := z.berth()
	id, n, price := c.Item, c.Value, c.Price
	g := codex.Hardware[id]
	if price < 1 || price > maxUnitPrice {
		return "请核对单价", false
	}
	a := m.Investors[p.ID]
	if c.Mode == "cancel" {
		if a == nil {
			return "订单已成交或已到期", false
		}
		loc, ok := a.Open[c.Trade]
		if !ok {
			return "订单已成交或已到期", false
		}
		target := m.exchange(loc, now)
		for i, o := range target.Orders {
			if o.ID == c.Trade && o.Item == partOffset+id && o.Owner == p.ID && o.Units == n && o.Price == price {
				m.cancel(target, i, loc, now, "cancel")
				return "已撤单 · 余货退回原港，托管款可在任意站领取", true
			}
		}
		return "委托数量已改变，请重新确认", false
	}
	instant := c.Mode == "takeAsk" || c.Mode == "takeBid"
	buy := c.Mode == "takeAsk" || c.Mode == "bid"
	side := "sell"
	if buy {
		side = "buy"
	}
	v := m.Venues[port]
	if instant {
		if c.Slot <= 0 || !validPort(c.Slot-1) {
			return "请重新核对交割站", false
		}
		dest := c.Slot - 1
		if dest != port {
			if !buy || !z.marketsAt(dest) {
				return "请前往交割站操作", false
			}
			port = dest
			v = m.Venues[port]
		}
		if v == nil {
			return "订单已撤回", false
		}
		// Return expired escrow before checking capacity. A direct purchase
		// must never turn into a standing bid at the next line of the book.
		v = m.exchange(port, now)
		a = m.Investors[p.ID]
		var best *order
		for _, o := range v.Orders {
			if o.Expires <= now || o.Owner == p.ID || o.Item != partOffset+id || o.Side == side {
				continue
			}
			if best == nil || buy && o.Price < best.Price || !buy && o.Price > best.Price || o.Price == best.Price && o.ID < best.ID {
				best = o
			}
		}
		if best == nil || best.Price != price || best.Units < n || best.ID != c.Trade {
			return "最优报价或数量已改变，请刷新市场", false
		}
		buyer, seller := a, m.Investors[best.Owner]
		if !buy {
			buyer, seller = seller, buyer
		}
		if seller != nil && seller.Proceeds > maxExcess-n*price || buyer != nil && buyer.Vaults[port] != nil && buyer.Vaults[port].Parts[id] > maxDeposit-n {
			return "交割库存或待清算金额已达上限", false
		}
	} else if a != nil && len(a.Open) >= maxListings || v != nil && len(v.Orders) >= venueLimit {
		return "挂单已达上限", false
	}
	if buy {
		if n*price > p.Credits {
			return "资金不足以托管全款", false
		}
		p.Credits -= n * price
		title := "装备买单托管"
		if instant {
			title = "成交买入"
		}
		p.write(now, title+" · "+g.Name, -n*price)
	} else {
		if m.atPort(p.ID, port)[id] < n {
			return "本港机库存货不足", false
		}
		m.account(p.ID).at(port).Parts[id] -= n
		title := "装备卖单托管"
		if instant {
			title = "成交卖出"
		}
		p.write(now, title+" · "+g.Name, 0)
	}
	v = m.exchange(port, now)
	o := &order{h.next(), p.ID, p.ship.Name, side, partOffset + id, price, n, now, now + 72*3600}
	m.match(v, port, o, now)
	if instant && buy {
		return fmt.Sprintf("成交 %d 件 · 已存入%s", n, stationName(port%SectorCount, port/SectorCount)), true
	}
	return fmt.Sprintf("成交 %d 件 · 挂单 %d 件 · 货款在市场清算", n-o.Units, o.Units), true
}

type partListing struct {
	ID      int64  `json:"id"`
	Name    string `json:"name"`
	Side    string `json:"side"`
	Item    int    `json:"item"`
	Price   int    `json:"price"`
	Units   int    `json:"units"`
	Sector  int    `json:"sector"`
	Mine    bool   `json:"mine,omitempty"`
	Expires int64  `json:"expires"`
}

func (o *order) listing(port int, owner string) partListing {
	return partListing{o.ID, o.Name, o.Side, o.Item - partOffset, o.Price, o.Units, port, o.Owner == owner, o.Expires}
}

type remoteParts struct {
	Port  int `json:"port"`
	Item  int `json:"item"`
	Units int `json:"units"`
}
type partLedger struct {
	Counter  *supplyQuote       `json:"counter,omitempty"`
	Asks     *moduleStack       `json:"asks,omitempty"`
	Bids     *moduleStack       `json:"bids,omitempty"`
	Basket   *stationComparison `json:"basket,omitempty"`
	Type     string             `json:"type"`
	Time     int64              `json:"time"`
	Sector   int                `json:"sector"`
	Order    int64              `json:"order"`
	Item     int                `json:"item"`
	Clearing int                `json:"clearing"`
	Stock    moduleStack        `json:"stock"`
	Assets   []remoteParts      `json:"assets"`
	Open     []partListing      `json:"open"`
	Book     []partListing      `json:"book"`
	Receipts []receipt          `json:"receipts"`
	Tape     []printTick        `json:"tape"`
}

func (z *sector) partDetails(p *pilot, c Command, now int64) any {
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	m := &h.Markets
	port := z.berth()
	id := clamp(c.Item, 1, hardwareCount-1)
	// Inspecting equipment should not create a venue, decay a commodity
	// quote or clone large stacks from a frozen checkpoint. Resolve expired
	// escrow only at stations where this customer has open orders.
	out := partLedger{Type: "parts", Time: now, Item: id, Sector: port, Order: p.Equipment.Order}
	if v := m.Venues[port]; v != nil {
		out.Tape = slices.Clone(v.PartActivity[id])
	}
	if a := m.Investors[p.ID]; a != nil {
		visited := make(map[int]bool)
		for _, where := range a.Open {
			if visited[where] {
				continue
			}
			visited[where] = true
			u := m.Venues[where]
			if u == nil {
				continue
			}
			if slices.ContainsFunc(u.Orders, func(o *order) bool { return o.Owner == p.ID && o.Expires <= now }) {
				u = m.exchange(where, now)
			}
			for _, o := range u.Orders {
				if o.Owner == p.ID && tradablePart(o.Item-partOffset) {
					out.Open = append(out.Open, o.listing(where, p.ID))
				}
			}
		}
		a = m.Investors[p.ID] // expiration can advance the copy-on-write epoch
		out.Clearing = a.Proceeds
		out.Stock = m.atPort(p.ID, port)
		for where, box := range a.Vaults {
			if where == port {
				continue
			}
			for k, n := range box.Parts {
				if n > 0 {
					out.Assets = append(out.Assets, remoteParts{where, k, n})
				}
			}
		}
		for _, r := range a.Tape {
			if tradablePart(r.Item - partOffset) {
				r.Item -= partOffset
				out.Receipts = append(out.Receipts, r)
			}
		}
	}
	if c.Slot > 0 && c.Item == id && p.Docked && z.port.Kind == "station" {
		out.Counter = m.counter(p.ID, port, id, c.Slot, now)
	}
	if c.Target != "" && p.Docked {
		out.Basket = m.compareStations(p, port, c.Target, now)
	}
	// Comparison is dock-only, opt-in, and independent of the selected
	// order book. Send the best public price on each side. No sellers, volumes,
	// private orders, LP balances or duplicate regional books.
	if c.Value == 1 && p.Docked && z.port.Kind == "station" {
		out.Asks, out.Bids = new(moduleStack), new(moduleStack)
		if desk := m.Venues[port]; desk != nil {
			for _, o := range desk.Orders {
				k := o.Item - partOffset
				if o.Expires <= now || o.Owner == p.ID || o.Units <= 0 || !tradablePart(k) {
					continue
				}
				if o.Side == "buy" && o.Price > out.Bids[k] {
					out.Bids[k] = o.Price
				} else if o.Side == "sell" && (out.Asks[k] == 0 || o.Price < out.Asks[k]) {
					out.Asks[k] = o.Price
				}
			}
		}
	}
	// Only give the detailed regional order book for the selected item.
	for where, venue := range m.Venues {
		if !z.marketsAt(where) {
			continue
		}
		for _, o := range venue.Orders {
			if o.Item == partOffset+id && o.Expires > now {
				out.Book = append(out.Book, o.listing(where, p.ID))
			}
		}
	}
	slices.SortFunc(out.Book, func(a, b partListing) int {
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
	})
	slices.SortFunc(out.Open, func(a, b partListing) int { return cmp.Compare(b.ID, a.ID) })
	slices.SortFunc(out.Assets, func(a, b remoteParts) int {
		if a.Port == b.Port {
			return cmp.Compare(a.Item, b.Item)
		}
		return cmp.Compare(a.Port, b.Port)
	})
	return out
}
