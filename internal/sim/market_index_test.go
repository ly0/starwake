package sim

import (
	"bytes"
	"encoding/json"
	"testing"
)

func bands(t *testing.T, w *World, p *pilot) map[int]priceBand {
	t.Helper()
	data := w.Details(p.ID, Command{Mode: "parcel", Value: 1, Item: 1})
	var out parcelReport
	if json.Unmarshal(data, &out) != nil || out.Index == nil || bytes.Contains(data, []byte(`"owner"`)) || out.Docked && (out.Retail == nil || out.Retail[ore].Ask != p.grid.price()+12 || out.Retail[starKey].Ask > 0) {
		t.Fatal("invalid regional price index")
	}
	prices := make(map[int]priceBand)
	prev := -1
	for _, b := range *out.Index {
		if b.Item <= prev || !marketItem(b.Item) || b.Stock < 0 || b.Mine < 0 || b.Mine|b.Stock|b.Asking|b.Bidding == 0 {
			t.Fatal("index should be sparse, unique and sorted", b)
		}
		prices[b.Item] = b
		prev = b.Item
	}
	return prices
}

func TestParcelIndex(t *testing.T) {
	w := New()
	now := justiceClock(w)
	a := slotPilot(t, w, "pier1", 0, 0)
	b := slotPilot(t, w, "pier2", 16, 0)
	other := slotPilot(t, w, "unrelated", 1, 0)
	if viewParcel(t, w, a, 1, nil).Index != nil || len(bands(t, w, a)) != 0 {
		t.Fatal("empty index")
	}
	sendParts(t, w, a, partBid(a, "buy", 77, 3))
	order := partBid(a, "ask", 77, 1)
	order.Price = 2222
	sendParts(t, w, a, order)
	tradeParcel(t, w, a, lot("dealer", 14, 6, a.bookPrice(4, false)))
	tradeParcel(t, w, a, lot("use", 14, 2, 0))
	tradeParcel(t, w, a, lot("load", 14, 1, 0))
	tradeParcel(t, w, a, lot("ask", 14, 2, 460))
	tradeParcel(t, w, a, lot("bid", 1, 1, 21000))
	tradeParcel(t, w, b, specific("bid", 1, 1, 22000, 16, 0))
	a.adjust(1, 7)
	w.Command(a.ID, Command{Op: "warehouse", Mode: "deposit", Item: 1, Value: 7})
	w.Command(a.ID, Command{Op: "order", Mode: "sell", Item: 1, Value: 3, Price: 90, Target: "vault", Ref: w.hub.Markets.Investors[a.ID].Deals + 1, Origin: 1})
	pa, pb := bands(t, w, a), bands(t, w, b)
	if len(pa) != 4 || len(pb) != 4 || len(bands(t, w, other)) != 0 {
		t.Fatal("scope", pa, pb)
	}
	if pa[2014].Stock != 3 || pa[2014].Asking != 0 || pa[2014].Mine != 1 || pa[1077].Stock != 2 || pa[1077].Mine != 1 || pa[1].Stock != 4 || pa[1].Mine != 1 {
		t.Fatal("depot and station custody", pa)
	}
	if pb[2014].Asking != 460 || pb[2014].Stock != 0 || pb[1077].Asking != 2222 || pb[1].Asking != 90 || pb[2001].Bidding != 21000 || pa[2001].Bidding != 22000 || pa[2001].To != 16 {
		t.Fatal("regional best", pb)
	}
	*now += 8 * 86400
	pa = bands(t, w, a)
	if pa[2014].Mine != 0 || pa[2014].Stock != 5 || pa[1].Stock != 7 || len(bands(t, w, b)) != 0 {
		t.Fatal("expired", pa, bands(t, w, b))
	}
	checkpointPress(t, w, now)
}

// Exercise the ordinary order path for every listed good across all three
// inventories. Seed a single standard unit when the source is not a vendor.
func TestParcelEveryProduct(t *testing.T) {
	w := New()
	now := justiceClock(w)
	a := slotPilot(t, w, "maker", 0, 0)
	b := slotPilot(t, w, "collector", 0, 0)
	total := 0
	for sku := 0; sku < parcelOffset+parcelCount; sku++ {
		if !marketItem(sku) {
			continue
		}
		const price = 1700
		seller := w.hub.Markets.account(a.ID)
		seller.at(0).addTraded(sku, 1)
		switch {
		case sku >= parcelOffset:
			k := sku - parcelOffset
			tradeParcel(t, w, a, lot("ask", k, 1, price))
			tradeParcel(t, w, b, lot("bid", k, 1, price))
		case sku >= partOffset:
			for _, p := range []*pilot{a, b} {
				mode := "ask"
				if p == b {
					mode = "bid"
				}
				c := partBid(p, mode, sku-partOffset, 1)
				c.Price = price
				sendParts(t, w, p, c)
			}
		default:
			w.Command(a.ID, Command{Op: "order", Item: sku, Mode: "sell", Target: "vault", Origin: 1, Price: price, Ref: seller.Deals + 1, Value: 1})
			w.Command(b.ID, Command{Op: "order", Item: sku, Mode: "buy", Price: price, Value: 1})
		}
		total++
		ac, bc := w.hub.Markets.Investors[a.ID], w.hub.Markets.Investors[b.ID]
		if len(ac.Open) != 0 || len(bc.Open) != 0 || ac.Proceeds != total*price || bc.Proceeds != 0 || ac.at(0).traded(sku) != 0 || bc.at(0).traded(sku) != 1 || b.Credits != 2000000-total*price {
			t.Fatalf("sku %d did not clear, seller %v, buyer %v", sku, a.notices, b.notices)
		}
	}
	w = checkpointPress(t, w, now)
	a, b = w.registry[a.ID], w.registry[b.ID]
	if total != 457 || len(bands(t, w, b)) != total || len(bands(t, w, a)) != 0 {
		t.Fatal("all products", total)
	}
}

func TestParcelGoodsEscrowAndRemote(t *testing.T) {
	w := New()
	now := justiceClock(w)
	a := slotPilot(t, w, "wholesale", 0, 0)
	b := slotPilot(t, w, "trader", 16, 0)
	c := slotPilot(t, w, "other-region", 1, 0)
	a.adjust(1, 17)
	w.Command(a.ID, Command{Op: "warehouse", Item: 1, Value: 13, Mode: "deposit"})
	sell := Command{Op: "order", Item: 1, Value: 9, Price: 140, Mode: "sell", Origin: 1, Target: "vault", Ref: 1}
	w.Command(a.ID, sell)
	w.Command(a.ID, sell)
	ac := w.hub.Markets.Investors[a.ID]
	if ac.at(0).Items[1] != 4 || a.available(1) != 4 || ac.Deals != 1 || len(ac.Open) != 1 {
		t.Fatal("duplicate or cargo used", a.notices)
	}
	q := Command{Mode: "exchange", Item: 1, Note: "regional"}
	data := w.Details(b.ID, q)
	var snapshot struct {
		Regional []partListing `json:"regional"`
		Ref      int64         `json:"dealRef"`
	}
	if err := json.Unmarshal(data, &snapshot); err != nil || len(snapshot.Regional) != 1 || snapshot.Ref != 0 || snapshot.Regional[0].Item != 1 || snapshot.Regional[0].Price != 140 {
		t.Fatal("regional goods", err, snapshot)
	}
	take := Command{Op: "order", Item: 1, Value: 3, Price: 140, Mode: "takeAsk", Origin: 17, Slot: 1, Trade: snapshot.Regional[0].ID, Ref: 1}
	changes := []func(*Command){
		func(x *Command) { x.Origin = 1 }, func(x *Command) { x.Slot = 0 }, func(x *Command) { x.Slot = 2 },
		func(x *Command) { x.Price++ }, func(x *Command) { x.Value = 10 }, func(x *Command) { x.Trade++ }, func(x *Command) { x.Ref++ },
	}
	for _, change := range changes {
		bad := take
		change(&bad)
		w.Command(b.ID, bad)
	}
	bad := take
	bad.Origin = 2
	w.Command(c.ID, bad)
	if b.Credits != 2000000 || c.Credits != 2000000 || len(bands(t, w, c)) > 0 || len(bands(t, w, b)) != 1 || ac.Proceeds != 0 {
		t.Fatal("stale or remote failure")
	}
	w.Command(b.ID, take)
	w.Command(b.ID, take)
	buyer := w.hub.Markets.Investors[b.ID]
	if b.Credits != 2000000-420 || buyer.at(0).Items[1] != 3 || buyer.at(16).Items[1] != 0 || a.available(1) != 4 || b.available(1) != 0 || ac.Proceeds != 420 || buyer.Deals != 1 {
		t.Fatal("wrong destination or duplicate")
	}
	*now += 72 * 3600
	take.Ref++
	w.Command(b.ID, take)
	if b.Credits != 2000000-420 || ac.at(0).Items[1] != 10 || len(ac.Open) != 0 {
		t.Fatal("expired order")
	}
	checkpointPress(t, w, now)
}
