package sim

import (
	"encoding/json"
	"fmt"
	"math/rand/v2"
	"slices"
)

// The caller holds the pilot's sector. No world lock is released between
// re-pricing, testing custody, debiting inputs and receiving the new ticket.
func (z *sector) pressOrder(p *pilot, c Command, now int64) []byte {
	h := &z.world.hub
	h.Lock()
	m := z.pressReport(p, c.Press, now)
	reason := "报价已变，请核对后再确认"
	if c.Press == nil || m.Quote == nil {
		reason = "请选择蓝图作业"
	} else if m.Quote.Blocked != "" {
		reason = m.Quote.Blocked
	} else if c.Ref == m.Ledger.Ref+1 && c.Origin == m.Port+1 && m.Quote.Key != "" && c.Target == m.Quote.Key {
		id, label := z.signPress(p, &m, now)
		m = z.pressReport(p, nil, now)
		m.Done, m.Result, m.Message = c.Press.Action, id, label
		reason = ""
	}
	h.Unlock()
	if reason != "" {
		m.Message = reason
	}
	p.notice(m.Message)
	b, _ := json.Marshal(m)
	return b
}
func (b *blueprint) unlist() { b.Offer, b.Until, b.Ask = 0, 0, 0 }
func (v *venue) forgetSheet(id int64) {
	v.Certificates = slices.DeleteFunc(v.Certificates, func(e offerIndex) bool { return e.ID == id })
}
func (d *printStore) remove(id int64) {
	d.Blueprints = slices.DeleteFunc(d.Blueprints, func(b blueprint) bool { return b.ID == id })
}
func (d *printStore) add(id int64, port, item, runs, me, te int) {
	d.Blueprints = append(d.Blueprints, blueprint{ID: id, Port: port, Item: item, Runs: runs, ME: me, TE: te})
}
func (d *printStore) use(b *blueprint, n int) {
	if b.Runs == 0 {
		return
	}
	b.Runs -= n
	if b.Runs == 0 {
		d.remove(b.ID)
	}
}
func (h *clearingHouse) listPrint(owner string, b *blueprint, price int, now int64) {
	v := h.Markets.mutableVenue(b.Port, now)
	// Expired offers are invisible without writing on reads. Reclaim index
	// slots only when publishing a new contract or when explicitly recalled.
	v.Certificates = slices.DeleteFunc(v.Certificates, func(e offerIndex) bool {
		stamp := h.Markets.prints(e.Owner).sheet(e.ID)
		if stamp.Until > now {
			return false
		}
		desk := h.Markets.account(e.Owner).Press
		desk.sheet(e.ID).unlist()
		return true
	})
	b.Offer, b.Until, b.Ask = h.next(), now+7*86400, price
	v.Certificates = append(v.Certificates, offerIndex{owner, b.ID})
}
func (z *sector) signPress(p *pilot, m *pressReport, now int64) (int64, string) {
	req, q, port := m.Request, m.Quote, m.Port
	h := &z.world.hub
	a := h.Markets.account(p.ID)
	if a.Press == nil {
		a.Press = &printStore{}
	}
	d := a.Press
	d.Ref++
	b := d.sheet(req.Plate)
	id, count, action := req.Plate, req.Count, req.Action
	g := codex.Hardware[req.Item]
	if q.Equipment != 0 {
		p.Equipment.Order = q.Equipment
	}
	p.Credits -= q.Cost
	label := jobName(action) + " · " + g.Name
	switch action {
	case "buy", "redeem":
		if q.LP > 0 {
			p.Equipment.Loyalty[g.Corp-1] -= q.LP
			label += fmt.Sprintf(" · −%d LP", q.LP)
		}
		id = h.next()
		d.add(id, port, req.Item, q.Runs, 0, 0)
		d.sheet(id).Sealed = action == "buy" && q.Runs == 0
		count = q.Runs
	case "list":
		h.listPrint(p.ID, b, req.Price, now)
		count = b.Runs
	case "cancel":
		h.Markets.mutableVenue(port, now).forgetSheet(b.ID)
		b.unlist()
		count = b.Runs
	case "acquire":
		seller := h.Markets.account(q.seller)
		seller.Proceeds += q.Cost
		seller.Press.Ref++
		seal := seller.Press.sheet(id).Sealed
		seller.Press.remove(id)
		seller.Press.note(printEvent{now, "sold", req.Item, port, id, q.Runs, q.Cost})
		h.Markets.mutableVenue(port, now).forgetSheet(id)
		d.add(id, port, req.Item, q.Runs, q.ME, q.TE)
		d.sheet(id).Sealed = seal
		count = q.Runs
	case "pack":
		b.Port = printHold
		count = b.Runs
	case "store":
		b.Port = port
		count = b.Runs
	case "retire":
		count = b.Runs
		d.remove(id)
	case "deliver":
		j := *d.job(req.Job)
		d.Jobs = slices.DeleteFunc(d.Jobs, func(t printJob) bool { return t.ID == j.ID })
		count = j.Count
		switch j.Mode {
		case "make":
			a.at(port).Parts[j.Item] += j.Count
			var out moduleStack
			out[j.Item] = j.Count
			h.recordParts(a, port, out, now, "craft")
			p.Equipment.Order++
			p.progress("forge", j.Count)
			d.use(b, j.Count)
			label += fmt.Sprintf(" × %d 已存入装备机库", j.Count)
		case "me":
			b.ME += j.Count
			label += fmt.Sprintf(" · 材料效率 %d%%", b.ME)
		case "te":
			b.TE += 2 * j.Count
			label += fmt.Sprintf(" · 时间效率 %d%%", b.TE)
		case "copy":
			id = h.next()
			d.add(id, port, j.Item, j.Count, b.ME, b.TE)
			label += fmt.Sprintf(" · 副本 %d 次", j.Count)
		case "invent", "adapt":
			d.use(b, 1)
			if j.Mode == "invent" && !j.Won {
				action = "lost"
				label = g.Name + " · 发明未成功，已消耗 1 次副本和研究材料"
			} else {
				me, te := 0, 0
				if j.Mode == "invent" {
					me, te = 2, 4
				}
				count = productionPlan(j.Item).Runs
				id = h.next()
				d.add(id, port, j.Item, count, me, te)
				label += fmt.Sprintf(" · 获得 %d 次副本", count)
			}
		}
	default:
		b.Sealed = false
		z.applyPressInputs(p, q, a, now)
		j := printJob{ID: h.next(), Plate: req.Plate, Item: req.Item, Port: port, Mode: req.Action, Count: req.Count, Start: now, End: now + int64(q.Seconds), Chance: q.Chance, Fee: q.Fee, Paid: q.Cost, Inputs: slices.Clone(q.Lines)}
		// Roll once before the job becomes visible. No outcome can be changed
		// by reconnecting, waiting longer, or submitting another delivery.
		if req.Action == "invent" {
			j.Won = rand.IntN(100) < q.Chance
		}
		d.Jobs = append(d.Jobs, j)
		label += fmt.Sprintf(" · %d 秒", q.Seconds)
	}
	d.note(printEvent{now, action, req.Item, port, id, count, -q.Cost})
	d.sync(p, now)
	p.write(now, label, -q.Cost)
	return id, label
}
