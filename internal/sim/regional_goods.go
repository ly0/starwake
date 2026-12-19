package sim

import (
	"fmt"
	"slices"
)

// A public listing deliberately omits the pilot's account ID. A local goods
// book uses the original shape for backwards compatibility.
func (o *order) publicListing(port int, viewer string) partListing {
	v := o.listing(port, viewer)
	v.Item = o.Item
	return v
}
func (z *sector) regionalGoods(viewer string, item int, now int64) []partListing {
	var out []partListing
	for where, v := range z.world.hub.Markets.Venues {
		if where == z.berth() || !z.marketsAt(where) {
			continue
		}
		// Keep the top executable price on each side in each station.
		var best [2]partListing
		for _, o := range v.Orders {
			if o.Item != item || o.Owner == viewer || o.Expires <= now {
				continue
			}
			b := 0
			if o.Side == "buy" {
				b = 1
			}
			row := o.publicListing(where, viewer)
			if best[b].ID == 0 || orderPriority(row, best[b]) < 0 {
				best[b] = row
			}
		}
		for _, row := range best {
			if row.ID > 0 {
				out = append(out, row)
			}
		}
	}
	slices.SortFunc(out, orderPriority)
	return out
}

// The pilot and hub are locked. A remote fill is restricted to an exact
// resting offer. It can never become an accidental standing order.
func (z *sector) purchaseGoods(p *pilot, c Command, now int64, a *holding) string {
	m := &z.world.hub.Markets
	port := c.Slot - 1
	if c.Origin != z.berth()+1 || c.Ref != a.Deals+1 || a.Deals >= maxEquipmentOrder || c.Trade <= 0 || c.Slot <= 0 || !validPort(port) || !z.marketsAt(port) {
		return "报价或交割站已变更，请刷新"
	}
	n, price, item := c.Value, c.Price, c.Item
	amount := n * price
	if p.Credits < amount {
		return "可用余额不足"
	}
	v := m.exchange(port, now)
	best := m.bestOrders(port, item, p.ID, true, price, now)
	if len(best) == 0 || best[0].ID != c.Trade || best[0].Price != price || best[0].Units < n {
		return "最优卖单或余量已变化，请刷新"
	}
	seller := m.Investors[best[0].Owner]
	if seller == nil || seller.Proceeds > maxExcess-amount || a.Vaults[port] != nil && a.Vaults[port].Items[item] > maxDeposit-n {
		return "请先腾出仓库或等待卖家清算"
	}
	a.Deals++
	p.Credits -= amount
	p.write(now, "异地买入 · "+codex.Goods[item].Name, -amount)
	o := &order{z.world.hub.next(), p.ID, p.ship.Name, "buy", item, price, n, now, now + 72*3600}
	m.match(v, port, o, now)
	return fmt.Sprintf("成交 %d 件 · 请在%s提货", n, whereShip(port))
}
