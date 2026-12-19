package sim

import (
	"cmp"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"slices"
)

// Every station prices the same remaining needs. Already fitted equipment,
// compatible rigs, inherited rights and the source hangar are counted first.
// An alternate site may have a stash of its own, but never borrows goods
// from a third port or assumes the pilot will transport them for free.
type stationComparison struct {
	Plan   string        `json:"plan"`
	Quotes []supplyQuote `json:"quotes"`
}
type supplyLine struct {
	Item   int `json:"item"`
	Need   int `json:"need"`
	Stored int `json:"stored"`
	Local  int `json:"local"` // regular vendor units
	Peer   int `json:"peer"`
	Amount int `json:"amount"`
	Min    int `json:"min"`
	Max    int `json:"max"`
}
type supplyQuote struct {
	Port    int          `json:"port"`
	Rows    []supplyLine `json:"rows"`
	Key     string       `json:"key"`
	Total   int          `json:"total"`
	Count   int          `json:"count"`
	Peer    int          `json:"peer"`
	Missing int          `json:"missing"`
	Stored  int          `json:"stored"`
	Blocked string       `json:"blocked,omitempty"`
	// Individual counterparties are private. Only counts, ranges and costs
	// are public. These fills never leave the hub lock.
	fills []supplyFill
}
type supplyFill struct {
	id                 int64
	item, price, units int
}

func (m *markets) basketNeed(p *pilot, origin int, plan string) (moduleStack, bool) {
	v, ok := parseEquipment(plan)
	if !ok {
		return moduleStack{}, false
	}
	bill, _, reason := p.reserveFitting(v, m.atPort(p.ID, origin))
	return bill.bought, reason == ""
}

func (m *markets) compareStations(p *pilot, origin int, plan string, now int64) *stationComparison {
	need, ok := m.basketNeed(p, origin, plan)
	if !ok {
		return nil
	}
	r := stationComparison{Plan: plan}
	compare := func(where int) {
		q := m.stationPrice(p.ID, origin, where, need, now)
		q.fills = nil
		r.Quotes = append(r.Quotes, q)
	}
	compare(origin)
	for _, where := range portPeers(origin) {
		if where != origin {
			compare(where)
		}
	}
	return &r
}

// A quote is a short-lived description, never a reservation. Take valid
// sell orders in price-time order, then fill standard items from the port
// supplier. Neither LP offers nor manufacturing jobs are cash substitutes.
func (m *markets) stationPrice(customer string, origin, where int, need moduleStack, now int64) supplyQuote {
	q := supplyQuote{Port: where}
	stock := m.atPort(customer, where)
	hash := sha256.New()
	fmt.Fprintf(hash, "%d/%d/", origin, where)
	var asks [hardwareCount][]*order
	if v := m.Venues[where]; v != nil {
		for _, o := range v.Orders {
			id := o.Item - partOffset
			if o.Owner == customer || o.Side != "sell" || o.Expires <= now || !tradablePart(id) || need[id] == 0 {
				continue
			}
			asks[id] = append(asks[id], o)
		}
	}
	paid := make(map[string]int)
	for id, n := range need {
		if n <= 0 {
			continue
		}
		row := supplyLine{Item: id, Need: n}
		g := codex.Hardware[id]
		retail := g.Corp == 0 && g.Cost > 0
		if where != origin {
			row.Stored = min(n, stock[id])
			q.Stored += row.Stored
		}
		missing := n - row.Stored
		fmt.Fprintf(hash, "i%d:%d:%d/", id, n, row.Stored)
		fill := func(ticket int64, qty, price int) {
			if row.Min == 0 {
				row.Min = price
			}
			row.Max = price
			row.Amount += qty * price
			missing -= qty
			q.fills = append(q.fills, supplyFill{ticket, id, price, qty})
			fmt.Fprintf(hash, "%d:%d:%d/", ticket, qty, price)
		}
		offers := asks[id]
		slices.SortFunc(offers, func(a, b *order) int {
			if a.Price == b.Price {
				return cmp.Compare(a.ID, b.ID)
			}
			return cmp.Compare(a.Price, b.Price)
		})
		for _, offer := range offers {
			if missing == 0 || retail && offer.Price > g.Cost {
				break
			}
			qty := min(offer.Units, missing)
			paid[offer.Owner] += qty * offer.Price
			if a := m.Investors[offer.Owner]; a == nil || a.Proceeds > maxExcess-paid[offer.Owner] {
				q.Blocked = "卖方待清算款已达上限"
			}
			row.Peer += qty
			fill(offer.ID, qty, offer.Price)
		}
		if retail && missing > 0 {
			row.Local = missing
			fill(0, missing, g.Cost)
		}
		if qty := row.Peer + row.Local; qty > 0 && stock[id] > maxDeposit-qty {
			q.Blocked = "交割站装备机库已满"
		}
		q.Total += row.Amount
		q.Peer += row.Peer
		q.Count += row.Peer + row.Local
		q.Missing += missing
		q.Rows = append(q.Rows, row)
	}
	q.Key = hex.EncodeToString(hash.Sum(nil))
	return q
}

// A local counter order adds exactly n units. It never reuses a unit
// already in the hangar or spends the issuer's loyalty points.
func (m *markets) counter(customer string, port, item, n int, now int64) *supplyQuote {
	if n < 1 || n > maxOrderSize || !tradablePart(item) || !validPort(port) {
		return nil
	}
	var need moduleStack
	need[item] = n
	q := m.stationPrice(customer, port, port, need, now)
	if q.Missing > 0 && q.Blocked == "" {
		q.Blocked = "本港成品不足，无法整批购入"
	}
	return &q
}

// Re-price the entire plan under the market lock. No debits, order edits,
// sequence numbers or receipts until every fill has been checked. A change
// in the ticket sequence invalidates the quote even at the same total.
func (h *clearingHouse) purchaseBasket(p *pilot, origin int, c Command, now int64) (string, bool) {
	if c.Slot <= 0 || !validPort(c.Slot-1) || !samePortSystem(c.Slot-1, origin) || c.Price <= 0 || len(c.Note) != 64 || len(c.Parts) != 0 {
		return "请核对采购清单和交割站", false
	}
	where := c.Slot - 1
	m := &h.Markets
	var q supplyQuote
	if c.Mode == "counter" {
		if where != origin || c.Target != "" {
			return "请在本港重新确认", false
		}
		batch := m.counter(p.ID, origin, c.Item, c.Value, now)
		if batch == nil || batch.Count != c.Value || batch.Missing != 0 {
			return "本港无法按所选数量交割", false
		}
		q = *batch
	} else {
		need, ok := m.basketNeed(p, origin, c.Target)
		if !ok {
			return "装配清单已改变", false
		}
		q = m.stationPrice(p.ID, origin, where, need, now)
	}
	if q.Key != c.Note || q.Total != c.Price || q.Count == 0 {
		return "库存或卖单已变化，请刷新清单后重新确认", false
	}
	if q.Blocked != "" {
		return q.Blocked, false
	}
	if p.Credits < q.Total {
		return "余额不足", false
	}

	v := m.mutableVenue(where, now)
	buyer := m.account(p.ID)
	bin := buyer.at(where)
	indexed := make(map[int64]*order)
	if q.Peer > 0 {
		for _, o := range v.Orders {
			indexed[o.ID] = o
		}
	}
	for _, f := range q.fills {
		cash := f.price * f.units
		bin.Parts[f.item] += f.units
		kind, amount, source := "dealer-ask", -cash, "dealer-ask"
		if f.id != 0 {
			o := indexed[f.id]
			seller := m.account(o.Owner)
			seller.Proceeds += cash
			seller.note(receipt{o.ID, now, where, o.Item, f.units, f.price, "sell", cash})
			o.Units -= f.units
			if o.Units == 0 {
				delete(seller.Open, o.ID)
			}
			kind, amount, source = "buy", 0, "cross"
		}
		buyer.note(receipt{h.next(), now, where, f.item + partOffset, f.units, f.price, kind, amount})
		v.tick(f.item+partOffset, printTick{now, f.price, f.units, source})
	}
	if q.Peer > 0 {
		v.Orders = slices.DeleteFunc(v.Orders, func(o *order) bool { return o.Units == 0 })
	}
	name := stationName(where%SectorCount, where/SectorCount)
	p.Credits -= q.Total
	desc := fmt.Sprintf("装配采购 · %s ×%d", name, q.Count)
	if c.Mode == "counter" {
		desc = fmt.Sprintf("成品采购 · %s ×%d", codex.Hardware[c.Item].Name, q.Count)
	}
	p.write(now, desc, -q.Total)
	return fmt.Sprintf("购入 %d 件 · 已存入%s · %d CR", q.Count, name, q.Total), true
}
