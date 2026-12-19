package sim

import (
	"encoding/json"
	"testing"
)

// Nothing in the comparison is a purchase or a reservation. The region
// list of the current item must be independent from the station summary.
func TestPartsComparison(t *testing.T) {
	w := New()
	justiceClock(w)
	a := slotPilot(t, w, "sellers-first", 256, 37)
	b := slotPilot(t, w, "sellers-later", 256, 37)
	c := slotPilot(t, w, "owner", 256, 37)
	far := slotPilot(t, w, "another-station", 256, 20)
	pull := func(p *pilot, v int) partLedger {
		t.Helper()
		msg := w.Details(p.ID, Command{Mode: "parts", Item: 77, Value: v})
		var result partLedger
		if err := json.Unmarshal(msg, &result); err != nil {
			t.Fatal(err)
		}
		return result
	}
	if pull(c, 0).Asks != nil || pull(c, -1).Asks != nil || pull(c, 2).Asks != nil {
		t.Fatal("legacy packet enlarged")
	}
	if d := pull(c, 1); d.Asks == nil || *d.Asks != (moduleStack{}) {
		t.Fatal("empty venue")
	}
	postEquipment(t, w, c, 17, 1, 90)
	postEquipment(t, w, a, 17, 1, 2300)
	postEquipment(t, w, b, 17, 1, 1870)
	postEquipment(t, w, far, 17, 2, 760)
	a.Equipment.Loyalty[0] = 160
	sendParts(t, w, a, partBid(a, "redeem", 81, 1))
	postEquipment(t, w, a, 81, 1, 27000)
	postEquipment(t, w, b, 77, 1, 1310)
	before, equipment, wallet := c.localParts(), c.Equipment.Order, c.Credits
	d := pull(c, 1)
	want := moduleStack{17: 1870, 77: 1310, 81: 27000}
	if d.Asks == nil || *d.Asks != want || len(d.Book) != 1 || d.Book[0].Item != 77 || d.Book[0].Price != 1310 {
		t.Fatalf("asks %v, book %+v", d.Asks, d.Book)
	}
	if d := pull(a, 1); d.Asks[17] != 90 || d.Asks[81] != 0 {
		t.Fatal("self prices", d.Asks)
	}
	if d := pull(far, 1); d.Asks == nil || *d.Asks != (moduleStack{}) {
		t.Fatal("wrong station", d.Asks)
	}
	if c.localParts() != before || c.Equipment.Order != equipment || wallet != c.Credits {
		t.Fatal("comparison changed the buyer")
	}
	// This order is someone else's. It must be filtered before the lazy
	// market clean-up or any background settlement occurs.
	for _, o := range w.hub.Markets.Venues[c.berth()].Orders {
		if o.Owner == b.ID && o.Item == partOffset+17 {
			o.Expires = w.now()
		}
	}
	if d := pull(c, 1); d.Asks[17] != 2300 {
		t.Fatal("expired order was compared", d.Asks)
	}
	c.Docked = false
	if pull(c, 1).Asks != nil {
		t.Fatal("in flight")
	}
}

func TestPartsComparisonLoyaltyBids(t *testing.T) {
	w := New()
	justiceClock(w)
	a := slotPilot(t, w, "first-buyer", 256, 37)
	b := slotPilot(t, w, "second-buyer", 256, 37)
	c := slotPilot(t, w, "issuer", 256, 37)
	d := slotPilot(t, w, "other-dock", 256, 20)
	post := func(p *pilot, id, price int) {
		p.Credits += price
		o := partBid(p, "bid", id, 1)
		o.Price = price
		sendParts(t, w, p, o)
	}
	pull := func(p *pilot, n int) partLedger {
		t.Helper()
		var got partLedger
		if err := json.Unmarshal(w.Details(p.ID, Command{Mode: "parts", Item: 77, Value: n}), &got); err != nil {
			t.Fatal(err)
		}
		return got
	}
	post(a, 81, 19600)
	post(b, 81, 17600)
	post(a, 82, 11000)
	post(d, 81, 39000)
	post(c, 81, 25000)
	for _, v := range []int{-1, 0, 2} {
		if pull(c, v).Bids != nil {
			t.Fatal("unrequested bids")
		}
	}
	c.Equipment.Loyalty[0] = 320
	sendParts(t, w, c, partBid(c, "redeem", 81, 1))
	oldCash, oldRef := c.Credits, c.Equipment.Order
	view := pull(c, 1)
	if view.Bids == nil || *view.Bids != (moduleStack{81: 19600, 82: 11000}) || *view.Asks != (moduleStack{}) || len(view.Book) != 0 {
		t.Fatal("bad loyalty comparison", view.Bids)
	}
	if c.Credits != oldCash || c.Equipment.Order != oldRef || c.Equipment.Loyalty[0] != 160 || c.localParts()[81] != 1 {
		t.Fatal("reading the quote changed the wallet")
	}
	if pull(d, 1).Bids[81] != 0 || pull(a, 1).Bids[81] != 25000 || pull(a, 1).Bids[82] != 0 {
		t.Fatal("owner or station crossed")
	}
	for _, o := range w.hub.Markets.Venues[c.berth()].Orders {
		if o.Owner == a.ID && o.Item == partOffset+81 {
			o.Expires = w.now()
		}
	}
	if pull(c, 1).Bids[81] != 17600 || view.Bids[81] != 19600 {
		t.Fatal("expired buy order or aliased old quote")
	}
	c.Docked = false
	if pull(c, 1).Bids != nil {
		t.Fatal("in-flight bids")
	}
}
