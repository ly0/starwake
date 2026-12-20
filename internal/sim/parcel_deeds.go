package sim

import (
	"errors"
	"slices"
)

// A fitted contract escrows one complete, identified assembly. A purchased
// assembly can stay in storage while its new owner trains or flies another
// ship of the same type. The index never owns a second copy of the fit.
const (
	deedLimit      = 64
	hullOfferLimit = 96
)

type shipDeed struct {
	ID      int64  `json:"id"`
	Port    int    `json:"port"`
	Code    string `json:"code"`
	Price   int    `json:"price"`
	Expires int64  `json:"expires"`
}
type hullOffer struct {
	shipDeed
	Name string `json:"name"`
	Mine bool   `json:"mine,omitempty"`
}

func (a *holding) deed(id int64) *shipDeed {
	if a != nil {
		for i := range a.Deeds {
			if a.Deeds[i].ID == id {
				return &a.Deeds[i]
			}
		}
	}
	return nil
}
func (a *holding) takeDeed(id int64) shipDeed {
	for i, d := range a.Deeds {
		if d.ID == id {
			a.Deeds = slices.Delete(a.Deeds, i, i+1)
			return d
		}
	}
	panic("unconfirmed ship deed")
}
func (v *venue) removeDeed(id int64) {
	v.Hulls = slices.DeleteFunc(v.Hulls, func(e offerIndex) bool { return e.ID == id })
}
func (m *markets) deedSeller(port int, id int64) string {
	if v := m.Venues[port]; v != nil {
		for _, e := range v.Hulls {
			if e.ID == id {
				return e.Owner
			}
		}
	}
	return ""
}

func (l *ledger) validateDeeds(tickets map[int64]string, known map[string]string) error {
	m := &l.Markets
	indexed := map[int64]bool{}
	for port, v := range m.Venues {
		if len(v.Hulls) > hullOfferLimit {
			return errors.New("too many ship contracts")
		}
		for _, e := range v.Hulls {
			d := m.Investors[e.Owner].deed(e.ID)
			if d == nil || d.Port != port || d.Price == 0 || indexed[e.ID] || known[e.Owner] == "" {
				return errors.New("invalid ship contract index")
			}
			indexed[e.ID] = true
		}
	}
	var ranks [skillCount]int
	for i := range ranks {
		ranks[i] = skillCap
	}
	for id, a := range m.Investors {
		if len(a.Deeds) > deedLimit {
			return errors.New("too many fitted hulls")
		}
		for _, d := range a.Deeds {
			v, ok := parseEquipment(d.Code)
			if !ok || v.Hull == 0 || d.ID <= 0 || d.ID > l.Serial || tickets[d.ID] != "" || !validPort(d.Port) || d.Price < 0 || d.Price > parcelCeiling(shipKey(v.Hull)) || d.Expires < 0 || d.Expires > 1<<52 || indexed[d.ID] != (d.Price != 0) || (d.Price == 0) != (d.Expires == 0) {
				return errors.New("invalid fitted hull")
			}
			if _, why := v.inspect(ranks); why != "" {
				return errors.New("invalid contract fit")
			}
			tickets[d.ID] = id
		}
	}
	return nil
}
func (m *markets) clearHullOffers(port int, now int64) {
	v := m.Venues[port]
	if v == nil {
		return
	}
	for _, e := range v.Hulls {
		if d := m.Investors[e.Owner].deed(e.ID); d.Expires <= now {
			v = m.mutableVenue(port, now)
			v.Hulls = slices.DeleteFunc(v.Hulls, func(row offerIndex) bool {
				if m.Investors[row.Owner].deed(row.ID).Expires > now {
					return false
				}
				d := m.account(row.Owner).deed(row.ID)
				d.Expires, d.Price = 0, 0
				return true
			})
			return
		}
	}
}
func (p *pilot) offeredFit(i int) (fittedShip, string) {
	v, ok := parseEquipment(p.Equipment.Ships[i])
	if !ok {
		return v, "请先在装配窗口将旧式授权改为实物装配"
	}
	for n, raw := range v.Slots {
		k := int(raw & 127)
		if k != 0 && !freeFitting(k) && position(n) != rigRack && p.Equipment.Paid[i]&(1<<n) == 0 {
			return v, "请先卸下旧版授权件 · " + codex.Hardware[k].Name
		}
	}
	return v, ""
}
func (p *pilot) hullReady(i int) string {
	switch {
	case i <= 0 || i >= hullCount || !p.owns(i):
		return "本港没有已组装的同型舰船"
	case !p.Decks[i].empty():
		return "请先清空维护舱和专用货舱"
	case saltCount(p.Engine.Tanks[i]) > 0:
		return "请先清空跳跃燃料舱"
	case i == 5 && len(p.Truss) > 0:
		return "请先卸下建筑货架上的物资"
	case p.Magazines[i] != (gunDeck{}):
		return "请先在舰载系统中清空武器弹仓"
	case p.Equipment.Instruments[i] != (meterRack{}):
		return "请先卸下舰载系统和勘探设备"
	case p.bayUsage(i) != (yardTally{}):
		return "请先取出无人机舱和舰载机库内的机体"
	case i == p.Active:
		return "正在驾驶，请先在机库换乘其他舰船"
	case !p.here(i):
		return "请前往" + whereShip(p.Berths[i]-1) + "办理"
	case p.Cutters[i] != (cuttingTray{}):
		return "请先卸下采矿晶体"
	case p.Equipment.Wear[i] != (wearMap{}):
		return "装备尚有损伤，请先换乘并维修"
	case p.Equipment.Order >= maxEquipmentOrder || p.Rack.Order >= maxEquipmentOrder:
		return "整备流水已满"
	}
	return ""
}
func (p *pilot) removeHull(i int) {
	old, _ := parseEquipment(p.Equipment.Ships[i])
	p.Rack.restow(old, fittedShip{Hull: i})
	p.Rack.Groups[i] = links{}
	p.Rack.Order++
	p.Equipment.Ships[i] = ""
	p.Equipment.Instruments[i] = meterRack{}
	p.Equipment.Prismatic[i] = nil
	p.Equipment.Wear[i] = wearMap{}
	p.Equipment.Paid[i] = 0
	p.Equipment.Order++
	p.Paints[i] = 0
	p.Installed[i] = loadout{}
	p.Berths[i], p.Quays[i] = 0, 0
	p.registerHull(i, false)
}
func (v fittedShip) tangible() uint32 {
	var mask uint32
	for j, x := range v.Slots {
		if position(j) != rigRack && tradablePart(int(x&127)) {
			mask |= 1 << j
		}
	}
	return mask
}
func (p *pilot) installDeed(v fittedShip) {
	i := v.Hull
	p.registerHull(i, true)
	p.Berths[i] = p.berth() + 1
	p.Equipment.Paid[i] = v.tangible()
	for _, x := range v.Slots {
		if h := headNumber(int(x & 127)); h >= 0 && !p.Rack.has(h) {
			p.Rack.Owned |= 1 << h
			p.Equipment.RetailHeads |= 1 << h
		}
	}
	p.Rack.Head[i], p.Rack.Lens[i] = max(0, v.primaryHead()), v.Lens
	p.Rack.Order++
	p.setEquipment(v)
}
func (q *parcelQuote) strip(v fittedShip, mask uint32, stock moduleStack) {
	var counts moduleStack
	for j, raw := range v.Slots {
		k := int(raw & 127)
		if k == 0 {
			continue
		}
		if position(j) == rigRack {
			q.Lost = append(q.Lost, k)
		} else if mask&(1<<j) != 0 {
			counts[k]++
			if stock[k] > maxDeposit-counts[k] {
				q.block("请先腾出装备机库空间")
				return
			}
			q.Returned = append(q.Returned, k)
		}
	}
}
func (h *clearingHouse) publishHull(a *holding, owner, code string, port, price, days int, now int64) int64 {
	id := h.next()
	a.Deeds = append(a.Deeds, shipDeed{id, port, code, price, now + int64(days)*86400})
	v := h.Markets.mutableVenue(port, now)
	v.Hulls = append(v.Hulls, offerIndex{owner, id})
	return id
}
