package sim

import (
	"cmp"
	"fmt"
	"maps"
	"slices"
)

// The financial ledger is part of the same save cut as all pilot balances.
// Orders are fully funded up front. Fills never touch another player's ship
// (it may have left the sector, logged out, or filled its last cargo slot).
type locker struct {
	Kits    stockpile   `json:"kits,omitempty"`
	Parcels parcelStack `json:"parcels,omitzero"`
	Parts   moduleStack `json:"parts,omitzero"`
	Items   inventory   `json:"items"`
}
type receipt struct {
	Trade  int64  `json:"trade"`
	At     int64  `json:"at"`
	Sector int    `json:"sector"`
	Item   int    `json:"item"`
	Units  int    `json:"units"`
	Price  int    `json:"price"`
	Side   string `json:"side"`
	Amount int    `json:"amount"`
}
type holding struct {
	Cessions  []changeOfTitle      `json:"cessions,omitempty"`
	Bonds     map[int]*orbitalBond `json:"bonds,omitempty"`
	Transfers []prismReceipt       `json:"transfers,omitempty"`
	Vacated   map[int64]string     `json:"vacated,omitempty"`
	Lands     []*colony            `json:"lands,omitempty"`
	Deals     int64                `json:"deals,omitempty"`
	Deeds     []shipDeed           `json:"deeds,omitempty"`
	Press     *printStore          `json:"press,omitempty"`
	Lot       *merchantLot         `json:"lot,omitempty"`
	epoch     uint64
	Proceeds  int             `json:"proceeds"`
	Vaults    map[int]*locker `json:"vaults"`
	Open      map[int64]int   `json:"open"`
	Tape      []receipt       `json:"tape,omitempty"`
}
type order struct {
	ID      int64  `json:"id"`
	Owner   string `json:"owner"`
	Name    string `json:"name"`
	Side    string `json:"side"`
	Item    int    `json:"item"`
	Price   int    `json:"price"`
	Units   int    `json:"units"`
	Issued  int64  `json:"issued"`
	Expires int64  `json:"expires"`
}
type printTick struct {
	At     int64  `json:"at"`
	Price  int    `json:"price"`
	Volume int    `json:"volume"`
	Source string `json:"source"`
}
type venue struct {
	Hulls        []offerIndex        `json:"hulls,omitempty"`
	Certificates []offerIndex        `json:"certificates,omitempty"`
	PartActivity map[int][]printTick `json:"partActivity,omitempty"`
	Facilities   facilities          `json:"facilities,omitzero"`
	epoch        uint64
	Orders       []*order                `json:"orders,omitempty"`
	Activity     [goodsCount][]printTick `json:"activity"`
	Flow         inventory               `json:"flow"`
	At           int64                   `json:"at"`
}
type quote struct {
	Bid   int `json:"bid"`
	Ask   int `json:"ask"`
	Stock int `json:"stock"`
}
type priceList [goodsCount]quote
type probe struct {
	ID     int       `json:"id"`
	Quotes priceList `json:"quotes"`
}
type markets struct {
	epoch     uint64
	Investors map[string]*holding `json:"investors,omitempty"`
	Venues    map[int]*venue      `json:"venues,omitempty"`
}

const (
	maxOrderSize = 10000
	maxUnitPrice = 1_000_000
	maxListings  = 32
	venueLimit   = 320
	maxDeposit   = 10_000_000
	maxExcess    = 100 * maxBalance
)

func (m *markets) account(id string) *holding {
	if m.Investors == nil {
		m.Investors = make(map[string]*holding)
	}
	if m.Investors[id] == nil {
		m.Investors[id] = &holding{epoch: m.epoch, Vaults: make(map[int]*locker), Open: make(map[int64]int)}
	}
	if old := m.Investors[id]; old.epoch != m.epoch {
		a := *old
		a.epoch = m.epoch
		a.Lands = slices.Clone(old.Lands)
		a.Bonds = maps.Clone(old.Bonds)
		a.Vacated = maps.Clone(old.Vacated)
		a.Press = old.Press.copy()
		a.Deeds = slices.Clone(old.Deeds)
		a.Open = maps.Clone(old.Open)
		a.Vaults = copyMap(old.Vaults)
		for _, b := range a.Vaults {
			b.Kits = b.Kits.copy()
		}
		a.Tape = slices.Clone(old.Tape)
		m.Investors[id] = &a
	}
	return m.Investors[id]
}
func (m *markets) mutableVenue(id int, now int64) *venue {
	if m.Venues == nil {
		m.Venues = make(map[int]*venue)
	}
	if m.Venues[id] == nil {
		m.Venues[id] = &venue{At: now, epoch: m.epoch}
	}
	if old := m.Venues[id]; old.epoch != m.epoch {
		clone := *old
		clone.epoch = m.epoch
		clone.Certificates = slices.Clone(old.Certificates)
		clone.Hulls = slices.Clone(old.Hulls)
		clone.Orders = slices.Clone(old.Orders)
		for j, o := range clone.Orders {
			item := *o
			clone.Orders[j] = &item
		}
		for j, t := range old.Activity {
			clone.Activity[j] = slices.Clone(t)
		}
		clone.PartActivity = maps.Clone(old.PartActivity)
		for part, t := range old.PartActivity {
			clone.PartActivity[part] = slices.Clone(t)
		}
		m.Venues[id] = &clone
	}
	return m.Venues[id]
}
func (m *markets) exchange(id int, now int64) *venue {
	v := m.mutableVenue(id, now)
	v.decay(now)
	for i := len(v.Orders) - 1; i >= 0; i-- {
		if v.Orders[i].Expires <= now {
			m.cancel(v, i, id, now, "expired")
		}
	}
	return v
}
func (a *holding) at(id int) *locker {
	if a.Vaults[id] == nil {
		a.Vaults[id] = &locker{}
	}
	return a.Vaults[id]
}
func (a *holding) note(x receipt) {
	if len(a.Tape) >= 48 {
		a.Tape = slices.Delete(a.Tape, 0, 1)
	}
	a.Tape = append(a.Tape, x)
}
func (v *venue) tick(item int, x printTick) {
	if item >= partOffset {
		if v.PartActivity == nil {
			v.PartActivity = map[int][]printTick{}
		}
		k := item - partOffset
		tape := v.PartActivity[k]
		if len(tape) >= 80 {
			tape = slices.Delete(tape, 0, 1)
		}
		v.PartActivity[k] = append(tape, x)
		return
	}
	tape := v.Activity[item]
	if len(tape) >= 80 {
		tape = slices.Delete(tape, 0, 1)
	}
	v.Activity[item] = append(tape, x)
}

// The full range of a local demand move stays below the spread even for a
// level-five broker. A profitable round trip needs distance or real buyers.
func (v *venue) quotes(region, broker int) priceList {
	l := codex.Sectors[region%len(codex.Sectors)]
	var out priceList
	for i, g := range codex.Goods {
		if !g.Tradable {
			continue
		}
		mod := 100 + (region*37+i*13)%15 - 7
		if i == l.Supply {
			mod -= 26
		}
		if i == l.Demand {
			mod += 31
		}
		stock := 600
		if i == 3 || i == 5 || i == 9 || i == 10 || i == 11 || i == 17 {
			stock = 64
		}
		if i == l.Supply {
			stock *= 2
		}
		flow := 0
		if v != nil {
			flow = v.Flow[i]
		}
		pressure := clamp(flow/24, -5, 5)
		mid := g.Base * mod / 100
		bid := max(1, mid*(90+pressure)/100)
		ask := (mid*(113+pressure-broker) + 99) / 100
		// These artifacts only enter circulation through exploration or industry.
		if i == starKey || i == 11 || i == anchor {
			ask = 0
			stock = 0
		}
		out[i] = quote{bid, ask, max(0, stock-flow)}
		if ask == 0 {
			out[i].Stock = 0
		}
	}
	return out
}
func (v *venue) portQuotes(port, broker int) priceList {
	id := port % SectorCount
	list := v.quotes(id, broker)
	switch officeAt(port) {
	case 4:
		for _, item := range []int{ice, 8} {
			list[item].Bid = list[item].Bid * 112 / 100
		}
	case 5:
		for _, item := range []int{cell, 6} {
			list[item].Ask = (list[item].Ask*88 + 99) / 100
		}
	}
	return list
}
func (z *sector) prices(p *pilot, v *venue) priceList {
	list := v.portQuotes(z.berth(), p.Ranks[11])
	list[ore] = quote{z.price(), z.price() + 12, p.Capacity}
	return list
}
func (m *markets) cancel(v *venue, index, sector int, now int64, label string) {
	o := v.Orders[index]
	a := m.account(o.Owner)
	cash := 0
	if o.Side == "sell" {
		a.at(sector).addTraded(o.Item, o.Units)
	} else {
		cash = o.Price * o.Units
		a.Proceeds += cash
	}
	a.note(receipt{o.ID, now, sector, o.Item, o.Units, o.Price, label + "-" + o.Side, cash})
	delete(a.Open, o.ID)
	v.Orders = slices.Delete(v.Orders, index, index+1)
}

// A price-time book; older resting orders set the execution price. Crossing
// one's own order is forbidden. A partial fill leaves the original priority.
func (m *markets) match(v *venue, sector int, active *order, now int64) {
	target := m.account(active.Owner)
	for active.Units > 0 {
		index := -1
		for i, b := range v.Orders {
			if b.Owner == active.Owner || b.Side == active.Side || b.Item != active.Item {
				continue
			}
			if active.Side == "buy" && active.Price < b.Price || active.Side == "sell" && active.Price > b.Price {
				continue
			}
			if index >= 0 {
				best := v.Orders[index]
				if b.Price == best.Price && b.ID >= best.ID || active.Side == "buy" && b.Price > best.Price || active.Side == "sell" && b.Price < best.Price {
					continue
				}
			}
			index = i
		}
		if index < 0 {
			break
		}
		resting := v.Orders[index]
		qty := min(resting.Units, active.Units)
		amount := qty * resting.Price
		maker := m.account(resting.Owner)
		buyer, seller := target, maker
		buyID, sellID := active.ID, resting.ID
		refund := qty * (active.Price - resting.Price)
		if active.Side == "sell" {
			buyer, seller = maker, target
			buyID, sellID = resting.ID, active.ID
			refund = 0
		}
		if seller.Proceeds > maxExcess-amount || buyer.Proceeds > maxExcess-refund || buyer.at(sector).traded(active.Item) > maxDeposit-qty {
			// Stop at the best price; do not skip priority or destroy escrow.
			break
		}
		seller.Proceeds += amount
		buyer.Proceeds += refund
		buyer.at(sector).addTraded(active.Item, qty)
		seller.note(receipt{sellID, now, sector, active.Item, qty, resting.Price, "sell", amount})
		buyer.note(receipt{buyID, now, sector, active.Item, qty, resting.Price, "buy", refund})
		v.tick(active.Item, printTick{now, resting.Price, qty, "cross"})
		active.Units -= qty
		resting.Units -= qty
		if resting.Units == 0 {
			delete(maker.Open, resting.ID)
			v.Orders = slices.Delete(v.Orders, index, index+1)
		}
	}
	if active.Units > 0 {
		v.Orders = append(v.Orders, active)
		target.Open[active.ID] = sector
	}
}

func (z *sector) tradeCommand(p *pilot, c Command, now int64) bool {
	switch c.Op {
	case "vendor", "order", "cancel", "warehouse", "settle", "partTrade":
	default:
		return false
	}
	if !p.Docked {
		p.notice("请先停靠星港")
		return true
	}
	hub := &z.world.hub
	hub.Lock()
	defer hub.Unlock()
	m := &hub.Markets
	id := z.berth()
	if c.Op == "partTrade" {
		z.tradePart(p, c, now)
		return true
	}
	v := m.exchange(id, now)
	a := m.account(p.ID)
	item, n := c.Item, c.Value
	if item < 0 || item >= goodsCount || n < 0 {
		p.notice("货品或数量无效")
		return true
	}
	g := codex.Goods[item]
	switch c.Op {
	case "vendor":
		if c.Mode == "forget" {
			if a.Lot == nil || a.Lot.State != "open" || c.Ref != a.Lot.No || c.Origin != id+1 {
				p.notice("商路记录已变动")
				return true
			}
			a.Lot = a.Lot.close(now, 0)
			p.notice("商路记录已终止，货物仍由你处置")
			return true
		}
		if item == ore || !g.Tradable || n < 1 || n > maxOrderSize {
			p.notice("请选择可交易商品和正整数数量")
			return true
		}
		q := z.prices(p, v)[item]
		if c.Mode == "buy" || c.Mode == "load" {
			if q.Ask <= 0 || c.Price < q.Ask || n > q.Stock {
				p.notice("报价已变动或当地库存不足")
				return true
			}
			if n > p.room() || n*q.Ask > p.Credits {
				p.notice("舱位或余额不足")
				return true
			}

			if c.Mode == "load" {
				lot := m.prepareLot(a, id, q.Ask, c, now)
				if lot == nil {
					p.notice("商路、报价或批次已变化，请刷新后确认")
					return true
				}
				a.Lot = lot
			}
			p.Credits -= n * q.Ask
			p.adjust(item, n)
			v.Flow[item] += n
			v.tick(item, printTick{now, q.Ask, n, "ask"})
			p.write(now, "星港采购 · "+g.Name, -n*q.Ask)
		} else if c.Mode == "sell" || c.Mode == "deliver" {
			if q.Bid < c.Price || c.Price <= 0 {
				p.notice("收购价已变化，请确认价格")
				return true
			}
			if n > p.available(item) || n*q.Bid > maxBalance-p.Credits {
				p.notice("货品数量不足或余额已满")
				return true
			}

			if c.Mode == "deliver" {
				lot := a.Lot
				if lot == nil || lot.State != "open" || c.Ref != lot.No || c.Origin != id+1 || lot.To != id || lot.Units != n || lot.Item != item {
					p.notice("请在指定港口按原批次出售")
					return true
				}
				a.Lot = lot.close(now, q.Bid)
			}
			p.Credits += n * q.Bid
			p.adjust(item, -n)
			v.Flow[item] = max(-600, v.Flow[item]-n)
			v.tick(item, printTick{now, q.Bid, n, "bid"})
			p.progress("sell", n)
			p.write(now, "星港销售 · "+g.Name, n*q.Bid)
		} else {
			p.notice("请选择交易方向")
			return true
		}
		p.notice(fmt.Sprintf("%s × %d 成交", g.Name, n))
	case "order":
		if !g.Tradable || n < 1 || n > maxOrderSize || c.Price <= 0 || c.Price > maxUnitPrice || c.Mode != "buy" && c.Mode != "sell" && c.Mode != "takeAsk" {
			p.notice("限价单参数无效")
			return true
		}
		if c.Mode == "takeAsk" {
			p.notice(z.purchaseGoods(p, c, now, a))
			p.dirty()
			return true
		}
		if c.Origin != 0 && c.Origin != id+1 || c.Target != "" && (c.Target != "vault" || c.Mode != "sell") {
			p.notice("交割站或来源已改变")
			return true
		}
		if len(a.Open) >= maxListings || len(v.Orders) >= venueLimit {
			p.notice("挂单已达上限")
			return true
		}
		if c.Mode == "buy" {
			amount := n * c.Price
			if amount > p.Credits {
				p.notice("资金不足以托管全款")
				return true
			}
			p.Credits -= amount
			p.write(now, "买单托管 · "+g.Name, -amount)
		} else if c.Target == "vault" {
			box := a.Vaults[id]
			if c.Origin != id+1 || c.Ref != a.Deals+1 || a.Deals >= maxEquipmentOrder || box == nil || box.Items[item] < n {
				p.notice("本港仓库库存不足或已变更")
				return true
			}
			a.Deals++
			box.Items[item] -= n
			p.write(now, "仓库卖单托管 · "+g.Name, 0)
		} else {
			if n > p.available(item) {
				p.notice("可用库存不足")
				return true
			}
			p.adjust(item, -n)
			p.write(now, "卖单托管 · "+g.Name, 0)
		}
		o := &order{hub.next(), p.ID, p.ship.Name, c.Mode, item, c.Price, n, now, now + 72*3600}
		m.match(v, id, o, now)
		p.notice(fmt.Sprintf("已成交 %d，挂单 %d · 货物与余额请到仓库提取", n-o.Units, o.Units))
	case "cancel":
		loc, ok := a.Open[c.Ref]
		if !ok {
			p.notice("订单不存在或已成交")
			return true
		}
		local := m.exchange(loc, now)
		for i, o := range local.Orders {
			if o.ID == c.Ref && o.Owner == p.ID && o.Item < partOffset {
				m.cancel(local, i, loc, now, "cancel")
				p.dirty()
				p.notice("已撤单 · 货物退回原港仓库，余额可在任意星港提取")
				return true
			}
		}
		p.notice("订单已到期")
	case "warehouse":
		box := a.at(id)
		if c.Mode == "deposit" {
			if n == 0 {
				n = p.available(item)
			}
			if n < 1 || n > p.available(item) || box.Items[item] > maxDeposit-n {
				p.notice("库存不足或仓库已满")
				return true
			}
			p.adjust(item, -n)
			box.Items[item] += n
			p.notice(fmt.Sprintf("%s × %d 已存入本港", g.Name, n))
		} else if c.Mode == "withdraw" {
			if n == 0 {
				n = min(p.room(), box.Items[item])
			}
			if n < 1 || n > box.Items[item] || n > p.room() {
				p.notice("确认仓库库存和飞船舱位")
				return true
			}
			p.adjust(item, n)
			box.Items[item] -= n
			p.notice(fmt.Sprintf("%s × %d 已装船", g.Name, n))
		} else if c.Mode == "unload" {
			for i := range goodsCount {
				if box.Items[i] > maxDeposit-p.available(i) {
					p.notice("请先腾出仓库容量")
					return true
				}
			}
			for i := range goodsCount {
				qty := p.available(i)
				if qty > 0 {
					p.adjust(i, -qty)
					box.Items[i] += qty
				}
			}
			p.notice("所有可用货品已存入本地仓库")
		}
	case "settle":
		n = min(maxBalance-p.Credits, a.Proceeds)
		if n <= 0 {
			p.notice("暂无可提取资金或账户已满")
			return true
		}
		a.Proceeds -= n
		p.Credits += n
		p.write(now, "交易所清算", n)
		p.notice(fmt.Sprintf("已提取 %d CR", n))
	}
	return true
}

func (z *sector) tradeDetails(p *pilot, c Command, now int64) any {
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	m := &h.Markets
	id := z.berth()
	item := clamp(c.Item, 0, goodsCount-1)
	v := m.exchange(id, now)
	a := m.Investors[p.ID]
	funds := 0
	var vault inventory
	type openOrder struct {
		order
		Sector int `json:"sector"`
	}
	var mine []openOrder
	var more []partListing
	var book []order
	var history []receipt
	type location struct {
		ID      int            `json:"id"`
		Items   inventory      `json:"items"`
		Parts   moduleStack    `json:"parts,omitzero"`
		Parcels []storedParcel `json:"parcels,omitempty"`
	}
	var assets []location
	if a != nil {
		// Expiring a remote order below can mutate this account.
		a = m.account(p.ID)
		visited := make(map[int]bool)
		for _, where := range a.Open {
			if visited[where] {
				continue
			}
			visited[where] = true
			u := m.exchange(where, now)
			for _, o := range u.Orders {
				if o.Owner == p.ID && o.Item < partOffset {
					mine = append(mine, openOrder{*o, where})
				} else if o.Owner == p.ID {
					row := o.listing(where, p.ID)
					row.Item = o.Item
					more = append(more, row)
				}
			}
		}
		funds = a.Proceeds
		if box := a.Vaults[id]; box != nil {
			vault = box.Items
		}
		for loc, box := range a.Vaults {
			if box.Items != (inventory{}) || box.Parts != (moduleStack{}) || box.Parcels != (parcelStack{}) {
				row := location{ID: loc, Items: box.Items, Parts: box.Parts}
				for i, n := range box.Parcels {
					if n > 0 {
						row.Parcels = append(row.Parcels, storedParcel{p.commodity(i), 0, n})
					}
				}
				assets = append(assets, row)
			}
		}
		for _, r := range a.Tape {
			if r.Item < partOffset {
				history = append(history, r)
			}
		}
	}
	for _, o := range v.Orders {
		if o.Item == item {
			book = append(book, *o)
		}
	}
	slices.SortFunc(book, func(x, y order) int {
		if x.Side != y.Side {
			return cmp.Compare(x.Side, y.Side)
		}
		if x.Price == y.Price {
			return cmp.Compare(x.ID, y.ID)
		}
		if x.Side == "buy" {
			return cmp.Compare(y.Price, x.Price)
		}
		return cmp.Compare(x.Price, y.Price)
	})
	slices.SortFunc(mine, func(x, y openOrder) int { return cmp.Compare(y.ID, x.ID) })
	slices.SortFunc(assets, func(x, y location) int { return cmp.Compare(x.ID, y.ID) })
	route := make([]probe, 0, len(z.neighbors)+6)
	for _, port := range portPeers(id) {
		if port == id || !z.marketsAt(port) {
			continue
		}
		prices := m.Venues[port].forecast(port, p.Ranks[11], now)
		prices[ore] = quote{z.basePrice, z.basePrice + 12, p.Capacity}
		route = append(route, probe{port, prices})
	}
	for _, n := range z.neighbors {
		prices := m.Venues[n.ID].forecast(n.ID, p.Ranks[11], now)
		// A neighbor's ore price moves with NPCs under another lock. Give
		// the advertised base instead of a racing read or a second lock.
		price := z.world.sectors[n.ID].basePrice
		prices[0] = quote{price, price + 12, p.Capacity}
		route = append(route, probe{n.ID, prices})
	}
	reply := map[string]any{
		"type": "exchange", "time": now, "sector": id, "item": item, "book": book, "open": mine, "clearing": funds,
		"vault": vault, "assets": assets, "quotes": z.prices(p, v), "route": route, "tape": slices.Clone(v.Activity[item]), "receipts": history,
	}
	if len(more) > 0 {
		slices.SortFunc(more, func(x, y partListing) int { return cmp.Compare(y.ID, x.ID) })
		reply["otherOrders"] = more
	}
	if a != nil && a.Lot != nil {
		reply["lot"] = a.Lot
	}
	if c.Note == "regional" && codex.Goods[item].Tradable {
		seq := int64(0)
		if a != nil {
			seq = a.Deals
		}
		reply["dealRef"] = seq
		reply["regional"] = z.regionalGoods(p.ID, item, now)
	}
	if c.Note == "routes" {
		reply["markets"] = m.marketSurvey(id, now)
		reply["rev"] = p.Revision
		if a != nil && a.Lot != nil && a.Lot.State == "open" {
			reply["aboard"] = p.available(a.Lot.Item)
		}
	}
	return reply
}
func (z *sector) recordOre(mode string, price, qty int) {
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	now := z.world.now()
	h.Markets.exchange(z.berth(), now).tick(0, printTick{now, price, qty, mode})
}
