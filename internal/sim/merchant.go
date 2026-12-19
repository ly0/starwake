package sim

import "slices"

// Merchant goods are regular cargo. A journal matches one purchase to
// one sale of equivalent goods, never promises a payout, holds inventory
// in escrow or reserves a price. Published journals are immutable, as
// they can also belong to the checkpoint writer or a pending brief.
type merchantLot struct {
	No     int64  `json:"no"`
	From   int    `json:"from"`
	To     int    `json:"to"`
	Item   int    `json:"item"`
	Units  int    `json:"units"`
	Paid   int    `json:"paid"`
	Bid    int    `json:"bid"`
	Loaded int64  `json:"loaded"`
	State  string `json:"state"`
	Sold   int    `json:"sold,omitempty"`
	Closed int64  `json:"closed,omitempty"`
}

func (l *merchantLot) next() int64 {
	if l == nil {
		return 1
	}
	return l.No + 1
}

func (l *merchantLot) valid() bool {
	if l == nil {
		return true
	}
	if l.No <= 0 || l.No >= 1<<52 || !marketReach(l.From, l.To) || l.Units < 1 || l.Units > maxOrderSize ||
		l.Item <= ore || l.Item >= goodsCount || !codex.Goods[l.Item].Tradable ||
		l.Paid <= 0 || l.Paid > maxUnitPrice || l.Bid <= 0 || l.Bid > maxUnitPrice ||
		l.Loaded <= 0 || l.Loaded >= 1<<52 || l.Closed >= 1<<52 {
		return false
	}
	switch l.State {
	case "open":
		return l.Sold == 0 && l.Closed == 0
	case "done":
		return l.Sold > 0 && l.Sold <= maxUnitPrice && l.Closed >= l.Loaded
	case "void":
		return l.Sold == 0 && l.Closed >= l.Loaded
	}
	return false
}

func (l *merchantLot) close(now int64, bid int) *merchantLot {
	x := *l
	x.Sold = bid
	x.Closed = max(now, l.Loaded)
	x.State = "done"
	if bid == 0 {
		x.State = "void"
	}
	return &x
}

// A two-gate radio horizon includes every port behind either gate.
// This is quote availability, not a restriction on the actual flight.
func marketReach(from, to int) bool {
	if from == to || !validPort(from) || !validPort(to) {
		return false
	}
	if shelterAddress(from) || shelterAddress(to) {
		return samePortSystem(from, to)
	}
	a, b := from%SectorCount, to%SectorCount
	if a == b {
		return true
	}
	for _, j := range geo.Stars[a].Links {
		if j == b || slices.Contains(geo.Stars[j].Links, b) {
			return true
		}
	}
	return false
}

// The other sector may be asleep. Read the order pressure under the hub
// lock, projecting the same decay that a real vendor would apply now.
// A read must not wake that sector, mutate prices or create empty venues.
func (v *venue) forecast(port, rank int, now int64) priceList {
	var snapshot venue
	if v != nil {
		snapshot.Flow, snapshot.At = v.Flow, v.At
		snapshot.decay(now)
	}
	return snapshot.portQuotes(port, rank)
}

func (v *venue) decay(now int64) {
	if now-v.At >= 20 {
		steps := int(min(320, (now-v.At)/20)) * 5
		for i, n := range v.Flow {
			v.Flow[i] = n - clamp(n, -steps, steps)
		}
		v.At = now
	}
}

type marketBid struct {
	Port int       `json:"port"`
	Bids inventory `json:"bids"`
}

func (m *markets) marketSurvey(from int, now int64) []marketBid {
	if shelterAddress(from) {
		out := []marketBid{}
		for _, port := range portPeers(from) {
			if port == from {
				continue
			}
			b := marketBid{Port: port}
			prices := m.Venues[port].forecast(port, 0, now)
			for i := 1; i < len(prices); i++ {
				b.Bids[i] = prices[i].Bid
			}
			out = append(out, b)
		}
		return out
	}
	var visited [SectorCount]bool
	out := make([]marketBid, 0, 40)
	visit := func(id int) {
		if visited[id] {
			return
		}
		visited[id] = true
		for i, w := range geo.Stars[id].Ways {
			port := id + SectorCount*i
			if w[5] == 0 || port == from {
				continue
			}
			b := marketBid{Port: port}
			prices := m.Venues[port].forecast(port, 0, now)
			// Ore depends on NPCs in the destination grid and is not
			// covered by inter-port price broadcasts.
			for item := 1; item < len(prices); item++ {
				b.Bids[item] = prices[item].Bid
			}
			out = append(out, b)
		}
	}
	home := from % SectorCount
	visit(home)
	for _, other := range geo.Stars[home].Links {
		visit(other)
	}
	for _, other := range geo.Stars[home].Links {
		for _, far := range geo.Stars[other].Links {
			visit(far)
		}
	}
	return out
}

func (m *markets) prepareLot(a *holding, port, ask int, c Command, now int64) *merchantLot {
	if c.Origin != port+1 || a.Lot != nil && a.Lot.State == "open" || c.Ref != a.Lot.next() || c.Ref >= 1<<52 ||
		!marketReach(port, c.Slot) || c.Y < 1 || c.Y > maxUnitPrice || c.Y != float64(int(c.Y)) {
		return nil
	}
	bid := m.Venues[c.Slot].forecast(c.Slot, 0, now)[c.Item].Bid
	if bid < int(c.Y) {
		return nil
	}
	return &merchantLot{No: c.Ref, From: port, To: c.Slot, Item: c.Item, Units: c.Value, Paid: ask, Bid: bid, Loaded: now, State: "open"}
}
