package sim

import (
	"encoding/json"
	"fmt"
)

// The sector lock already owns all of this pilot's state. The hub covers
// shared custody, order priority and proceeds, including offline sellers.
// Neither the client nor a persisted preview is a source of stock.
func (z *sector) parcelOrder(p *pilot, c Command, now int64) []byte {
	h := &z.world.hub
	h.Lock()
	r := z.parcelReport(p, c.Item, c.Parcel, now)
	switch {
	case c.Parcel == nil || r.Quote == nil:
		r.Message = "请选择交易操作"
	case r.Quote.Blocked != "":
		r.Message = r.Quote.Blocked
	case c.Origin != r.Port+1 || c.Ref != r.Ref+1 || r.Quote.Key == "" || c.Target != r.Quote.Key:
		r.Message = "报价、交割站或库存已变化，请重新核对"
	default:
		id, msg := z.signParcel(p, r.Request, r.Quote, now)
		r = z.parcelReport(p, r.Key, nil, now)
		r.Result, r.Done, r.Message = id, c.Parcel.Action, msg
	}
	h.Unlock()
	p.notice(r.Message)
	data, _ := json.Marshal(r)
	return data
}
func (p *pilot) shelfMove(port, i, delta int) {
	b := &p.Books
	local := b.Depots[port]
	local[i] = uint8(int(local[i]) + delta)
	if local == (shelf{}) {
		delete(b.Depots, port)
	} else {
		if b.Depots == nil {
			b.Depots = make(map[int]shelf)
		}
		b.Depots[port] = local
	}
	b.Order++
}
func (p *pilot) moveStandard(a *holding, h *clearingHouse, port int, s parcelSpec, q *parcelQuote, n int, pack bool, now int64) string {
	box := a.at(port)
	delta, action := n, "拆包"
	if pack {
		delta, action = -n, "打包"
	}
	box.Parcels[s.Key] -= delta
	i := s.Item
	switch s.Kind {
	case "book":
		p.shelfMove(port, i, delta)
		if !pack {
			return "存入技能书库"
		}
	case "pack":
		p.Rack.Stock[i] += s.Units * delta
		p.Rack.Order++
		if !pack {
			return "补给入备舱"
		}
	case "hull":
		if pack {
			p.removeHull(i)
			for _, id := range q.Returned {
				box.Parts[id]++
			}
			return "舰船重新包装"
		}
		// A newly unpacked ship always uses physical slots, even if the active
		// legacy ship still has its old per-pilot licence loadout.
		p.deliverHull(i)
		if !p.equipped(i) {
			p.setEquipment(civilianFitting(i, p.Fit))
		}
		p.progress("commission", 1)
		return "组装入机库"
	case "plate":
		if a.Press == nil {
			a.Press = &printStore{}
		}
		d := a.Press
		d.Ref++
		if pack {
			for _, id := range q.Serials {
				d.remove(id)
				d.note(printEvent{now, "seal", i, port, id, 0, 0})
			}
		} else {
			for range n {
				id := h.next()
				d.add(id, port, i, 0, 0, 0)
				d.sheet(id).Sealed = true
				d.note(printEvent{now, "register", i, port, id, 0, 0})
			}
			return "登记原封蓝图"
		}
	}
	return action
}
func (z *sector) signParcel(p *pilot, req *parcelRequest, q *parcelQuote, now int64) (int64, string) {
	h := &z.world.hub
	m := &h.Markets
	a := m.account(p.ID)
	a.Deals++
	p.Credits += q.Collect - q.Debit
	k, n, price, port, ref := req.Key, req.Count, req.Price, q.Port, req.Ticket
	s := p.commodity(k)
	label := parcelName(s, n)
	id := int64(0)
	action, tail := "", ""
	switch req.Action {
	case "settle":
		a.Proceeds -= q.Collect
		p.write(now, "交易所清算", q.Collect)
		return id, fmt.Sprintf("已提取 %d CR", q.Collect)
	case "dealer":
		a.at(port).Parcels[k] += n
		id = h.next()
		a.note(receipt{id, now, port, parcelOffset + k, n, price, "dealer", -q.Debit})
		action = "现货采购"
		tail = "，已入" + whereShip(port) + "标准品仓库"
	case "use", "pack":
		action = p.moveStandard(a, h, port, s, q, n, req.Action == "pack", now)
	case "load", "store":
		sign := 1
		action = "装船"
		if req.Action == "store" {
			sign = -1
			action = "卸至本港"
		}
		a.at(port).Parcels[k] -= sign * n
		p.Crates[k] = uint16(int(p.Crates[k]) + sign*n)
		p.Freight += sign * n * s.Volume
	case "cancel":
		action = "撤单"
		v := m.exchange(port, now)
		for j, o := range v.Orders {
			if o.ID == ref {
				m.cancel(v, j, port, now, "cancel")
				break
			}
		}
		if q.Clear != 0 {
			tail = "，托管款已转入待清算"
		} else {
			tail = "，余货已退回" + whereShip(port)
		}
	case "bid", "ask", "takeAsk", "takeBid":
		side := "buy"
		action = "委托买入"
		if req.Action == "ask" || req.Action == "takeBid" {
			side, action = "sell", "委托卖出"
			if q.FromDepot != 0 {
				p.shelfMove(port, s.Item, -q.FromDepot)
			}
			a.at(port).Parcels[k] -= n - q.FromDepot
		}
		id = h.next()
		v := m.exchange(port, now)
		o := &order{id, p.ID, p.ship.Name, side, parcelOffset + k, price, n, now, now + int64(max(1, req.Days))*86400}
		m.match(v, port, o, now)
		if o.Units == 0 {
			if side == "buy" {
				action = "成交买入"
				tail = "，请在" + whereShip(port) + "提货"
			} else {
				action = "成交卖出"
				tail = "，货款已转入待清算"
			}
		} else {
			tail = fmt.Sprintf("，成交 %d，挂单 %d", n-o.Units, o.Units)
		}
	case "offer", "relist":
		action = "发布整装合同"
		if req.Action == "offer" {
			p.removeHull(s.Item)
		} else {
			a.takeDeed(ref)
		}
		id = h.publishHull(a, p.ID, q.Fit, port, price, req.Days, now)
	case "recall":
		v := m.mutableVenue(port, now)
		v.removeDeed(ref)
		b := a.deed(ref)
		b.Price, b.Expires = 0, 0
		action = "撤回整装合同"
		tail = "，原装配已保留在本港寄存处"
	case "accept":
		seller := m.account(q.seller)
		seller.Proceeds += price
		seller.Deals++
		b := seller.takeDeed(ref)
		m.mutableVenue(port, now).removeDeed(ref)
		b.Price, b.Expires = 0, 0
		a.Deeds = append(a.Deeds, b)
		seller.note(receipt{ref, now, port, parcelOffset + k, 1, price, "contract-sale", price})
		a.note(receipt{ref, now, port, parcelOffset + k, 1, price, "contract-buy", -price})
		action, tail, id = "受让整装舰船", "，已寄存在"+whereShip(port), ref
	case "launch":
		a.takeDeed(ref)
		fit, _ := parseEquipment(q.Fit)
		p.installDeed(fit)
		p.progress("commission", 1)
		action = "整装入机库"
	case "strip":
		a.takeDeed(ref)
		box := a.at(port)
		box.Parcels[k]++
		for _, part := range q.Returned {
			box.Parts[part]++
		}
		p.Equipment.Order++
		action = "整装舰船重新包装"
	}
	p.write(now, action+" · "+label, -q.Debit)
	return id, action + " · " + label + tail
}
