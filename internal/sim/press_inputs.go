package sim

import (
	"cmp"
	"slices"
)

// A production order neither withdraws finished parts from an active fit
// nor consumes materials pledged to another player. Draw from unreserved
// station stock, optional carried goods, then the local book in price/time
// order. Station supply is a ceiling only while real stock lasts.
func (z *sector) pressInputs(p *pilot, q *pressQuote, v *venue, req pressRequest, now int64, useStock bool) {
	m := &z.world.hub.Markets
	port := z.berth()
	var stock *locker
	if a := m.Investors[p.ID]; useStock && a != nil {
		stock = a.Vaults[port]
	}
	var shadow venue
	if v != nil {
		shadow.Flow, shadow.At = v.Flow, v.At
	}
	shadow.decay(now)
	prices := z.prices(p, &shadow)
	paid := map[string]int{}
	for i := range q.Lines {
		row := &q.Lines[i]
		item, n := row.Item, row.Need
		if stock != nil {
			row.Stored = min(stock.traded(item), n)
			n -= row.Stored
		}
		if useStock && req.Cargo && item < partOffset {
			row.Held = min(n, p.available(item))
			n -= row.Held
		}
		if n == 0 {
			continue
		}
		if !req.Purchase {
			row.Missing = n
			q.block("备料不足，可在报价中选择补购")
			continue
		}
		var orders []*order
		if v != nil {
			for _, o := range v.Orders {
				if o.Item == item && o.Side == "sell" && o.Expires > now && o.Owner != p.ID {
					orders = append(orders, o)
				}
			}
			slices.SortFunc(orders, func(a, b *order) int {
				if a.Price == b.Price {
					return cmp.Compare(a.ID, b.ID)
				}
				return cmp.Compare(a.Price, b.Price)
			})
		}
		var price, have int
		if item >= partOffset {
			part := codex.Hardware[item-partOffset]
			if part.Corp == 0 && part.Cost > 0 {
				price, have = part.Cost, n
			}
		} else {
			price, have = prices[item].Ask, prices[item].Stock
		}
		local := func() {
			if n == 0 || price == 0 || have == 0 {
				return
			}
			qty := min(have, n)
			q.fills = append(q.fills, pressFill{0, item, price, qty})
			row.Local += qty
			row.Cost += qty * price
			have -= qty
			n -= qty
		}
		for _, o := range orders {
			if o.Price > price {
				local()
			}
			if n == 0 {
				break
			}
			qty := min(n, o.Units)
			paid[o.Owner] += qty * o.Price
			if a := m.Investors[o.Owner]; a == nil || a.Proceeds > maxExcess-paid[o.Owner] {
				q.block("卖方待结算款已到上限")
			}
			q.fills = append(q.fills, pressFill{o.ID, item, o.Price, qty})
			row.Peer += qty
			row.Cost += qty * o.Price
			n -= qty
		}
		local()
		row.Missing = n
		if n > 0 {
			q.block("本港货源不足，请补齐缺料")
		}
		q.Cost += row.Cost
	}
}

// Called only with a fresh complete quote and the locks still held. The
// input units go directly from escrow / station supply into the job.
// Do not call exchange here: an expired-order refund would change the
// seller's settlement limit between the last check and the actual debit.
func (z *sector) applyPressInputs(p *pilot, q *pressQuote, a *holding, now int64) {
	port := z.berth()
	h := &z.world.hub
	for _, r := range q.Lines {
		if r.Stored > 0 {
			a.at(port).addTraded(r.Item, -r.Stored)
		}
		if r.Held > 0 {
			p.adjust(r.Item, -r.Held)
		}
	}
	if len(q.fills) == 0 {
		return
	}
	v := h.Markets.mutableVenue(port, now)
	v.decay(now)
	for _, f := range q.fills {
		cost := f.Price * f.Units
		side, kind := "ask", "ask"
		amount := -cost
		if f.ID != 0 {
			for _, o := range v.Orders {
				if o.ID != f.ID {
					continue
				}
				seller := h.Markets.account(o.Owner)
				seller.Proceeds += cost
				seller.note(receipt{o.ID, now, port, o.Item, f.Units, f.Price, "sell", cost})
				o.Units -= f.Units
				if o.Units == 0 {
					delete(seller.Open, o.ID)
				}
				break
			}
			side, kind, amount = "buy", "cross", 0
		} else if f.Item >= partOffset {
			side, kind = "dealer-ask", "dealer-ask"
		} else if f.Item == ore {
			z.demand = min(200, z.demand+f.Units)
		} else {
			v.Flow[f.Item] += f.Units
		}
		a.note(receipt{h.next(), now, port, f.Item, f.Units, f.Price, side, amount})
		v.tick(f.Item, printTick{now, f.Price, f.Units, kind})
	}
	v.Orders = slices.DeleteFunc(v.Orders, func(o *order) bool { return o.Units == 0 })
}

// Use the same rounding and minimum units at quotation and on restore.
// A ticket owns its receipt, even if the pilot later empties the warehouse
// or the underlying order is completely filled and disappears.
func (q *pressQuote) requirements(mode string, plan *pressPlan, n, me int, stabilizer bool) {
	switch mode {
	case "make":
		for _, r := range plan.Lines {
			q.input(r[0], r[1], n, me)
		}
		if plan.Base > 0 {
			q.input(partOffset+plan.Base, 1, n, 0)
		}
	case "adapt":
		q.input(salvage, 2, 1, 0)
	case "invent":
		q.input(9, 1, 1, 0)
		if stabilizer {
			q.input(starKey, 1, 1, 0)
		}
	}
}

func (j *printJob) validReceipt(b *blueprint, r *pressPlan) bool {
	var expected pressQuote
	expected.requirements(j.Mode, r, j.Count, b.ME, len(j.Inputs) == 2)
	if len(j.Inputs) != len(expected.Lines) {
		return false
	}
	if j.Mode == "invent" && (len(j.Inputs) == 1 && j.Chance > 87 || len(j.Inputs) == 2 && j.Chance < 83) {
		return false
	}
	if j.Mode == "make" && j.Fee != j.Count*r.Fee {
		return false
	}
	paid := j.Fee
	for i, row := range j.Inputs {
		want := expected.Lines[i]
		if row.Item != want.Item || row.Need != want.Need || row.Full != want.Full || row.Missing != 0 ||
			row.Held < 0 || row.Stored < 0 || row.Local < 0 || row.Peer < 0 ||
			row.Held > row.Need || row.Stored > row.Need || row.Local > row.Need || row.Peer > row.Need ||
			row.Item >= partOffset && row.Held != 0 {
			return false
		}
		bought := row.Local + row.Peer
		if row.Held+row.Stored+bought != row.Need || row.Cost < bought || row.Cost > bought*maxUnitPrice {
			return false
		}
		paid += row.Cost
	}
	return paid == j.Paid
}
