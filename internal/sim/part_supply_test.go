package sim

import (
	"encoding/json"
	"slices"
	"testing"
)

func compareAt(t *testing.T, w *World, p *pilot, v fittedShip, port int) supplyQuote {
	t.Helper()
	data := w.Details(p.ID, Command{Mode: "parts", Item: 17, Target: v.encode()})
	var r partLedger
	if err := json.Unmarshal(data, &r); err != nil || r.Basket == nil || r.Basket.Plan != v.encode() || len(r.Basket.Quotes) < 1 || r.Basket.Quotes[0].Port != p.berth() {
		t.Fatal("basket response", err, string(data))
	}
	for _, q := range r.Basket.Quotes {
		if q.Port == port {
			return q
		}
	}
	t.Fatalf("no quote for %d", port)
	return supplyQuote{}
}
func sourceBid(p *pilot, v fittedShip, q supplyQuote) Command {
	c := partBid(p, "source", 0, 0)
	c.Slot = q.Port + 1
	c.Note = q.Key
	c.Price = q.Total
	c.Target = v.encode()
	return c
}
func postEquipment(t *testing.T, w *World, p *pilot, id, n, price int) {
	t.Helper()
	if p.localParts()[id] < n {
		sendParts(t, w, p, partBid(p, "buy", id, n))
	}
	ask := partBid(p, "ask", id, n)
	ask.Price = price
	sendParts(t, w, p, ask)
}
func TestPartsSourceMixedStationOrders(t *testing.T) {
	w := New()
	justiceClock(w)
	a := slotPilot(t, w, "one", 256, 37)
	b := slotPilot(t, w, "two", 256, 37)
	buyer := slotPilot(t, w, "basket", 256, 37)
	other := slotPilot(t, w, "distant", 256, 20)
	home := a.berth()
	postEquipment(t, w, buyer, 17, 1, 20) // cannot buy one's own listing
	postEquipment(t, w, a, 17, 1, 2100)
	postEquipment(t, w, b, 17, 1, 2300)
	postEquipment(t, w, b, 17, 1, 4500) // not above vendor
	postEquipment(t, w, other, 17, 5, 1000)
	a.Equipment.Loyalty[0] = 160
	sendParts(t, w, a, partBid(a, "redeem", 81, 1))
	postEquipment(t, w, a, 81, 1, 21310)
	v := stockFit()
	v.Slots[16], v.Slots[17], v.Slots[18] = 17, 17, 17
	v.Slots[8], v.Slots[2] = 81, 100
	q := compareAt(t, w, buyer, v, home)
	if q.Total != 29310 || q.Peer != 3 || q.Count != 4 || q.Missing != 1 || q.Rows[0] != (supplyLine{Item: 17, Need: 3, Peer: 2, Local: 1, Amount: 8000, Min: 2100, Max: 3600}) {
		t.Fatalf("mixed quote: %+v", q)
	}
	remote := compareAt(t, w, buyer, v, other.berth())
	if remote.Total != 3000 || remote.Peer != 3 || remote.Missing != 2 {
		t.Fatal(remote)
	}
	request := sourceBid(buyer, v, q)
	for _, fn := range []func(*Command){
		func(x *Command) { x.Price-- }, func(x *Command) { x.Note = "old" },
		func(x *Command) { x.Slot = other.berth() + 1 }, func(x *Command) { x.Slot = 1 },
		func(x *Command) { x.Target = stockFit().encode() }, func(x *Command) { x.Origin = 0 },
		func(x *Command) { x.Parts = [][2]int{{17, 100}} },
	} {
		c := request
		fn(&c)
		rejectParts(t, w, buyer, c)
	}
	before := buyer.Credits
	buyer.Credits = q.Total - 1
	rejectParts(t, w, buyer, request)
	buyer.Credits = before
	// Stale whole basket, including a same-price replacement ticket.
	ask := seeParts(t, w, a, 17)
	pos := slices.IndexFunc(ask.Open, func(r partListing) bool { return r.Item == 17 })
	c := partBid(a, "cancel", 17, 1)
	c.Trade, c.Price = ask.Open[pos].ID, 2100
	sendParts(t, w, a, c)
	postEquipment(t, w, a, 17, 1, 2100)
	rejectParts(t, w, buyer, request)
	q2 := compareAt(t, w, buyer, v, home)
	if q2.Total != q.Total || q.Key == q2.Key {
		t.Fatal("order reference not bound")
	}
	frozen := w.Freeze()
	request = sourceBid(buyer, v, q2)
	sendParts(t, w, buyer, request)
	rejectParts(t, w, buyer, request)
	if buyer.localParts()[17] != 3 || buyer.localParts()[81] != 1 || buyer.localParts()[100] != 0 || buyer.Credits != before-29310 || buyer.Equipment.Loyalty[0] != 0 {
		t.Fatal("unexpected delivery")
	}
	if seeParts(t, w, a, 17).Clearing != 23410 || seeParts(t, w, b, 17).Clearing != 2300 || len(seeParts(t, w, buyer, 17).Book) != 3 {
		t.Fatal("wrong order, wrong issuer or double fill")
	}
	after := compareAt(t, w, buyer, v, home)
	if after.Total != 0 || after.Missing != 1 || after.Count != 0 {
		t.Fatal("rebought a part")
	}
	prior, ledger := frozen()
	old := New()
	justiceClock(old)
	names := map[string]string{"one": "one", "two": "two", "basket": "basket", "distant": "distant"}
	if err := old.Restore(ledger, names); err != nil {
		t.Fatal(err)
	}
	for id, name := range names {
		if err := old.Join(id, name, 0, prior[id]); err != nil {
			t.Fatal(err)
		}
	}
	if got := compareAt(t, old, old.registry[buyer.ID], v, home); got.Key != q2.Key {
		t.Fatal("frozen basket changed", got)
	}
	state, book := w.Checkpoint()
	latest := New()
	justiceClock(latest)
	if err := latest.Restore(book, names); err != nil {
		t.Fatal(err)
	}
	for id, name := range names {
		if err := latest.Join(id, name, 0, state[id]); err != nil {
			t.Fatal(err)
		}
	}
	if n := latest.registry[buyer.ID].localParts()[17]; n != 3 {
		t.Fatal("lost after reload", n)
	}
}
func TestPartsSourceRemoteCustodyAndExpiry(t *testing.T) {
	w := New()
	clock := justiceClock(w)
	a := slotPilot(t, w, "alice", 256, 20)
	b := slotPilot(t, w, "bob", 256, 37)
	postEquipment(t, w, a, 17, 5, 1300)
	v := stockFit()
	v.Slots[17], v.Slots[18] = 17, 17
	v.Slots[8] = 79 // training can follow purchase
	q := compareAt(t, w, b, v, a.berth())
	if q.Total != 2600+codex.Hardware[79].Cost || q.Count != 3 {
		t.Fatal(q)
	}
	packet := sourceBid(b, v, q)
	sendParts(t, w, b, packet)
	if b.localParts()[17] != 0 || b.localParts()[79] != 0 || w.hub.Markets.atPort(b.ID, a.berth())[17] != 2 || seeParts(t, w, a, 17).Open[0].Units != 3 {
		t.Fatal("delivery moved to wrong port")
	}
	next := compareAt(t, w, b, v, a.berth())
	if next.Total != 0 || next.Stored != 3 || next.Count != 0 {
		t.Fatal(next)
	}
	v.Slots[16] = 17
	more := compareAt(t, w, b, v, a.berth())
	if more.Stored != 3 || more.Count != 1 || more.Total != 1300 {
		t.Fatal(more)
	}
	*clock += 72 * 3600
	rejectParts(t, w, b, sourceBid(b, v, more))
	if n := compareAt(t, w, b, v, a.berth()); n.Total != 3600 || n.Peer != 0 {
		t.Fatal("expired offer", n)
	}
	if n := seeParts(t, w, a, 17); n.Stock[17] != 3 || n.Clearing != 2600 || len(n.Open) > 0 {
		t.Fatal(n)
	}
}
func TestPartsSourceReusesRigsAndEntitlements(t *testing.T) {
	w, p := fittingDock(t)
	p.Devices |= 1 << 17
	v := stockFit()
	v.Slots[24] = 47
	v.Slots[17] = 17
	fitNow(t, w, p, v)
	v.Slots[24] = 0
	v.Slots[25] = 47
	v.Slots[18] = 17
	q := compareAt(t, w, p, v, p.berth())
	if q.Count != 1 || q.Total != 3600 || len(q.Rows) != 1 || q.Rows[0].Item != 17 {
		t.Fatal(q)
	}
	sendParts(t, w, p, sourceBid(p, v, q))
	if b := purchaseCommand(p, v); b.Price != 0 || b.Fitting.Destroy != 0 {
		t.Fatal("double charge or rig lost", b)
	}
	fitNow(t, w, p, v)
	if q := compareAt(t, w, p, v, p.berth()); q.Count != 0 || q.Missing != 0 {
		t.Fatal("freshly fitted item charged twice", q)
	}
}
