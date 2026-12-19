package sim

import "slices"

// One sparse index for the regional catalogue. Only executable prices
// from other pilots count. Inventory covers the current station, never
// a distant warehouse, the pilot's cargo or an item already in escrow.
type priceBand struct {
	Item               int `json:"item"`
	Stock              int `json:"stock,omitempty"`
	Asking             int `json:"ask,omitempty"`
	Bidding            int `json:"bid,omitempty"`
	From               int `json:"from"`
	To                 int `json:"to"`
	Mine               int `json:"mine,omitempty"`
	firstAsk, firstBid int64
}

func (z *sector) marketIndex(p *pilot, now int64) []priceBand {
	m := &z.world.hub.Markets
	out := make(map[int]*priceBand)
	port := z.berth()
	row := func(i int) *priceBand {
		if out[i] == nil {
			out[i] = &priceBand{Item: i, From: port, To: port}
		}
		return out[i]
	}
	if a := m.Investors[p.ID]; a != nil {
		if box := a.Vaults[port]; box != nil {
			for i, n := range box.Items {
				if n > 0 && marketItem(i) {
					row(i).Stock = n
				}
			}
			for i, n := range box.Parts {
				if n > 0 {
					row(i + partOffset).Stock = n
				}
			}
			for i, n := range box.Kits {
				if n > 0 {
					row(i).Stock = n
				}
			}
			for i, n := range box.Parcels {
				if n > 0 {
					row(i + parcelOffset).Stock = n
				}
			}
		}
	}
	for i, n := range p.Books.Depots[port] {
		if n > 0 {
			row(parcelOffset + bookKey + i).Stock += int(n)
		}
	}
	for where, v := range m.Venues {
		if !z.marketsAt(where) {
			continue
		}
		for _, o := range v.Orders {
			if o.Expires <= now {
				continue
			}
			b := row(o.Item)
			if o.Owner == p.ID {
				b.Mine++
				continue
			}
			if o.Side == "sell" {
				if b.Asking == 0 || o.Price < b.Asking || o.Price == b.Asking && o.ID < b.firstAsk {
					b.Asking, b.From, b.firstAsk = o.Price, where, o.ID
				}
			} else if b.Bidding == 0 || o.Price > b.Bidding || o.Price == b.Bidding && o.ID < b.firstBid {
				b.Bidding, b.To, b.firstBid = o.Price, where, o.ID
			}
		}
	}
	bands := make([]priceBand, 0, len(out))
	for _, b := range out {
		bands = append(bands, *b)
	}
	slices.SortFunc(bands, func(a, b priceBand) int { return a.Item - b.Item })
	return bands
}
