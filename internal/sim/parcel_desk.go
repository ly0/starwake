package sim

import (
	"cmp"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"slices"
)

type parcelRequest struct {
	Action string `json:"action"`
	Key    int    `json:"key"`
	Count  int    `json:"count,omitempty"`
	Price  int    `json:"price,omitempty"`
	Days   int    `json:"days,omitempty"`
	Port   int    `json:"port"`
	Ticket int64  `json:"ticket,omitempty"`
}
type parcelFill struct {
	ID    int64 `json:"id"`
	Units int   `json:"units"`
	Price int   `json:"price"`
}
type parcelQuote struct {
	Blocked   string       `json:"blocked,omitempty"`
	Key       string       `json:"key,omitempty"`
	Port      int          `json:"port"`
	Debit     int          `json:"debit"`
	Clear     int          `json:"clear"`
	Collect   int          `json:"collect"`
	Left      int          `json:"left"`
	Total     int          `json:"total"`
	FromDepot int          `json:"fromDepot"`
	Fit       string       `json:"fit,omitempty"`
	Returned  []int        `json:"returned,omitempty"`
	Lost      []int        `json:"lost,omitempty"`
	Serials   []int64      `json:"serials,omitempty"`
	Fills     []parcelFill `json:"fills,omitempty"`
	seller    string
}

func (q *parcelQuote) block(why string) *parcelQuote {
	if q.Blocked == "" {
		q.Blocked = why
	}
	return q
}

type parcelReport struct {
	Index         *[]priceBand   `json:"index,omitempty"`
	Retail        *priceList     `json:"retail,omitempty"`
	Type          string         `json:"type"`
	Time          int64          `json:"time"`
	Port          int            `json:"port"`
	Docked        bool           `json:"docked"`
	Ref           int64          `json:"ref"`
	Credits       int            `json:"credits"`
	Proceeds      int            `json:"proceeds"`
	OpenCount     int            `json:"openCount"`
	Key           int            `json:"key"`
	Stock         parcelStack    `json:"stock"`
	Cargo         parcelHold     `json:"cargo"`
	Free          int            `json:"free"`
	Sellable      parcelStack    `json:"sellable"`
	Catalog       []parcelSpec   `json:"catalog"`
	Asks          parcelStack    `json:"asks"`
	Bids          parcelStack    `json:"bids"`
	Contracts     parcelStack    `json:"contracts"`
	Book          []partListing  `json:"book,omitempty"`
	Offers        []hullOffer    `json:"offers,omitempty"`
	Deeds         []shipDeed     `json:"deeds,omitempty"`
	Open          []partListing  `json:"open,omitempty"`
	Assets        []remoteParts  `json:"assets,omitempty"`
	Receipts      []receipt      `json:"receipts,omitempty"`
	Tape          []printTick    `json:"tape,omitempty"`
	Ready         string         `json:"ready,omitempty"`
	ContractIssue string         `json:"contractIssue,omitempty"`
	Request       *parcelRequest `json:"request,omitempty"`
	Quote         *parcelQuote   `json:"quote,omitempty"`
	Message       string         `json:"message,omitempty"`
	Done          string         `json:"done,omitempty"`
	Result        int64          `json:"result,omitempty"`
}

func (z *sector) parcelDesk(p *pilot, c Command, now int64) parcelReport {
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	out := z.parcelReport(p, c.Item, c.Parcel, now)
	if c.Value == 1 {
		index := z.marketIndex(p, now)
		out.Index = &index
		if out.Docked {
			retail := h.Markets.Venues[out.Port].forecast(out.Port, p.Ranks[11], now)
			retail[ore] = quote{z.price(), z.price() + 12, p.Capacity}
			out.Retail = &retail
		}
	}
	return out
}
func (z *sector) parcelReport(p *pilot, k int, req *parcelRequest, now int64) parcelReport {
	h := &z.world.hub
	m := &h.Markets
	port := z.berth()
	here := p.Docked && z.port.Kind == "station"
	if req != nil {
		k = req.Key
	}
	if !isParcel(k) {
		k = 1
	}
	m.expireParcels(p.ID, now)
	if here {
		m.clearHullOffers(port, now)
		if req != nil && validPort(req.Port) && z.marketsAt(req.Port) {
			if v := m.Venues[req.Port]; v != nil && slices.ContainsFunc(v.Orders, func(o *order) bool { return o.Expires <= now }) {
				m.exchange(req.Port, now)
			}
		}
	}
	a := m.Investors[p.ID]
	d := m.prints(p.ID)
	out := parcelReport{Type: "parcel", Port: port, Docked: here, Credits: p.Credits, Time: now, Key: k, Stock: a.parcels(port), Cargo: p.Crates, Free: p.room(), Proceeds: a.clearing(), Request: req}
	for key := 1; key < parcelCount; key++ {
		if isParcel(key) {
			out.Catalog = append(out.Catalog, p.commodity(key))
		}
	}
	if hull := shipItem(k); hull > 0 {
		out.Ready = p.hullReady(hull)
		if out.Ready == "" {
			_, out.ContractIssue = p.offeredFit(hull)
		}
	}
	for i := 1; i < hullCount; i++ {
		if p.hullReady(i) == "" {
			out.Sellable[shipKey(i)] = 1
		}
	}
	for i, n := range p.Books.Depots[port] {
		out.Sellable[bookKey+i] = int(n)
	}
	for i, n := range p.Rack.Stock {
		if isParcel(packKey + i) {
			out.Sellable[packKey+i] = n / codex.Emitters[i].Magazine
		}
	}
	for _, b := range d.Blueprints {
		if b.Port == port && b.Sealed && b.Offer == 0 && !d.busy(b.ID) {
			out.Sellable[plateKey+b.Item]++
		}
	}
	if a != nil {
		out.Ref = a.Deals
		out.OpenCount = len(a.Open)
		out.Deeds = slices.Clone(a.Deeds)
		for where, box := range a.Vaults {
			if where == port {
				continue
			}
			for i, n := range box.Parcels {
				if n > 0 {
					out.Assets = append(out.Assets, remoteParts{where, i, n})
				}
			}
		}
		for _, r := range a.Tape {
			if r.Item >= parcelOffset && isParcel(r.Item-parcelOffset) {
				r.Item -= parcelOffset
				out.Receipts = append(out.Receipts, r)
			}
		}
	}
	for where, v := range m.Venues {
		region := z.marketsAt(where)
		if where == port {
			out.Tape = slices.Clone(v.PartActivity[k+parcelOffset-partOffset])
		}
		if !region && (a == nil || len(a.Open) == 0) {
			continue
		}
		for _, o := range v.Orders {
			if o.Item < parcelOffset || o.Item >= articleStart || o.Expires <= now {
				continue
			}
			item := o.Item - parcelOffset
			if o.Owner == p.ID {
				out.Open = append(out.Open, o.parcelListing(where, p.ID))
			}
			if !region {
				continue
			}
			if item == k {
				out.Book = append(out.Book, o.parcelListing(where, p.ID))
			}
			if o.Owner == p.ID {
				continue
			}
			if o.Side == "buy" {
				out.Bids[item] = max(out.Bids[item], o.Price)
			} else if out.Asks[item] == 0 || o.Price < out.Asks[item] {
				out.Asks[item] = o.Price
			}
		}
		if region {
			for _, e := range v.Hulls {
				entry := m.Investors[e.Owner].deed(e.ID)
				if entry.Expires <= now {
					continue
				}
				ship, _ := parseEquipment(entry.Code)
				if e.Owner != p.ID {
					out.Contracts[shipKey(ship.Hull)]++
				}
				if shipKey(ship.Hull) == k {
					out.Offers = append(out.Offers, hullOffer{*entry, h.names[e.Owner], e.Owner == p.ID})
				}
			}
		}
	}
	slices.SortFunc(out.Book, orderPriority)
	slices.SortFunc(out.Offers, func(a, b hullOffer) int {
		if a.Price != b.Price {
			return cmp.Compare(a.Price, b.Price)
		}
		return cmp.Compare(a.ID, b.ID)
	})
	slices.SortFunc(out.Open, func(a, b partListing) int { return cmp.Compare(b.ID, a.ID) })
	slices.SortFunc(out.Assets, func(a, b remoteParts) int {
		if a.Port == b.Port {
			return cmp.Compare(a.Item, b.Item)
		}
		return cmp.Compare(a.Port, b.Port)
	})
	if req != nil {
		q := z.priceParcel(p, &out, d, a, now)
		out.Quote = q
		if q.Blocked == "" {
			// Independently recompute this on commit. Bind serials, exact matching
			// orders, remote station, quantities, and inventories with side effects.
			data, _ := json.Marshal([]any{p.ID, port, out.Ref, *req, q, q.seller, p.Active, p.Equipment.Order, p.Rack.Order, p.Books.Order, d.Ref, out.Stock[k], out.Sellable[k], out.Cargo[k], a.parcelCount(q.Port, k)})
			digest := sha256.Sum256(data)
			q.Key = hex.EncodeToString(digest[:16])
		}
	}
	return out
}
