package sim

import (
	"fmt"
	"slices"
)

func (t *workTx) tradePlan() string {
	q, p, r, a, m := t.q, t.p, t.req, t.a, &t.h.Markets
	if !p.Docked || !validPort(t.local) {
		return "请先停靠空间站"
	}
	if r.Action == "settle" {
		q.Credit = min(maxBalance-p.Credits, a.clearing())
		if q.Credit <= 0 {
			return "暂无可提取的待清算收入，或钱包已满"
		}
		q.Label = fmt.Sprintf("提取待清算款 %d CR", q.Credit)
		t.apply = func(a *holding) { a.Proceeds -= q.Credit }
		return ""
	}
	n, price := r.Count, r.Price
	if n < 1 || n > maxOrderSize || t.item == nil {
		return "请选择有效商品和数量（1–10000）"
	}
	k := t.item.ID
	label := fmt.Sprintf("%s × %d", t.item.Name, n)
	switch r.Action {
	case "dealer":
		if t.view.Vendor == 0 || price != t.view.Vendor {
			return "本港无此现货或供应价已变更"
		}
		q.Label, q.Charge, t.record = "港务采购 · "+label, n*price, "supply"
		q.Changes = stockpile{k: n}
		return ""
	case "redeem":
		if t.view.Reclaim == 0 || price != t.view.Reclaim {
			return "本港无此收购业务或价格已变化"
		}
		q.Label, q.Credit, t.record = "港务收购 · "+label, n*price, "reclaim"
		q.Changes = stockpile{k: -n}
		return ""
	case "load", "store":
		q.Label = "装船 · " + label
		if r.Action == "store" {
			n = -n
			q.Label = "入库 · " + label
		}
		q.Changes, q.Cargo = stockpile{k: -n}, stockpile{k: n}
		return ""
	}
	port := t.local
	if r.Action == "cancel" || r.Action == "takeAsk" || r.Action == "takeBid" {
		port = r.Port
	}
	if !validPort(port) {
		return "交割站编号无效"
	}
	q.Port = port
	book := m.Venues[port]
	if r.Action == "cancel" {
		if book != nil {
			for _, o := range book.Orders {
				if o.ID == r.Ticket && o.Owner == p.ID && o.Expires > t.now && o.Price == price && o.Units == n && o.Item == k {
					if o.Side == "buy" {
						q.Clear = n * price
					} else {
						q.Left = n
					}
					q.Label = "撤回委托 · " + label
					t.apply = func(_ *holding) {
						v := m.exchange(port, t.now)
						for j, out := range v.Orders {
							if out.ID == r.Ticket {
								m.cancel(v, j, port, t.now, "cancel")
								break
							}
						}
					}
					return ""
				}
			}
		}
		return "订单已失效或数量有变"
	}
	if price <= 0 || price > tradeCeiling {
		return "请输入有效的每件价格"
	}
	if !t.z.marketsAt(port) {
		return "仅能在当前星域内进行交易"
	}
	buy := r.Action == "takeAsk" || r.Action == "bid"
	instant := r.Action == "takeAsk" || r.Action == "takeBid"
	if !instant && (!parcelDays(r.Days) && r.Days != 90 || r.Ticket != 0) {
		return "请选择有效的委托期限"
	}
	if !buy && port != t.local {
		return "出售时需在订单所在空间站交割"
	}
	best := m.bestOrders(port, k, p.ID, buy, price, t.now)
	if instant && (len(best) == 0 || best[0].ID != r.Ticket || best[0].Price != price || best[0].Units < n) {
		return "最优报价或可成交数量已变化，请刷新"
	}
	q.Left = n
	changes := map[string]int{}
	for _, o := range best {
		qty := min(q.Left, o.Units)
		maker := m.Investors[o.Owner]
		total := qty * o.Price
		if buy {
			changes[o.Owner] += total
			q.Clear += qty * (price - o.Price)
			if maker.clearing() > maxExcess-changes[o.Owner] || a.kits(port)[k] > warehouseCeiling(k)-(n-q.Left+qty) {
				return "成交款或买方库存超过上限"
			}
		} else {
			changes[o.Owner] += qty
			q.Clear += total
			if maker.kits(port)[k] > warehouseCeiling(k)-changes[o.Owner] || maker.clearing() > maxExcess {
				return "买方库存或待清算余额超过上限"
			}
		}
		q.Fills = append(q.Fills, parcelFill{o.ID, qty, o.Price})
		q.Left -= qty
		if q.Left == 0 {
			break
		}
	}
	if q.Left > 0 && (instant || a != nil && len(a.Open) >= maxListings || book != nil && len(book.Orders) >= venueLimit) {
		return "暂时无法挂出剩余数量"
	}
	if a.clearing() > maxExcess-q.Clear {
		return "请先结算待提取的收入"
	}
	side := "buy"
	if buy {
		q.Label = "委托买入 · " + label
		q.Charge = price * n
		if q.Left == 0 {
			q.Label = "成交买入 · " + label
		}
		if port != t.local {
			q.Warning = "货物将保存在" + whereShip(port) + "，需前往当地提取"
		}
	} else {
		side = "sell"
		q.Label = "委托出售 · " + label
		if q.Left == 0 {
			q.Label = "成交卖出 · " + label
		}
		q.Changes = stockpile{k: -n}
	}
	t.apply = func(_ *holding) {
		v := m.exchange(port, t.now)
		o := &order{t.h.next(), p.ID, p.ship.Name, side, k, price, n, t.now, t.now + int64(max(1, r.Days))*86400}
		m.match(v, port, o, t.now)
		if o.Units != q.Left {
			panic("quote and book diverged")
		}
	}
	return ""
}

// Deep-copy station stacks. Stock returned from escrow may temporarily
// exceed the normal deposit ceiling until withdrawn by its owner.
func (s stockpile) ids() []int {
	ids := make([]int, 0, len(s))
	for k := range s {
		ids = append(ids, k)
	}
	slices.Sort(ids)
	return ids
}
