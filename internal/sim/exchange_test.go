package sim

import (
	"bytes"
	"encoding/json"
	"fmt"
	"math"
	"math/rand/v2"
	"testing"
)

func (r *rig) seller(t testing.TB, name string, item, n int) *pilot {
	t.Helper()
	p := join(t, r.World, name, r.p.sector)
	r.z.dock(p)
	p.adjust(item, n)
	return p
}
func (r *rig) offer(p *pilot, side string, item, qty, price int) {
	r.Command(p.ID, Command{Op: "order", Mode: side, Item: item, Value: qty, Price: price})
}
func TestBookSettlementAfterOwnerDisconnect(t *testing.T) {
	r := berth(t)
	x := r.seller(t, "x", ice, 20)
	y := r.seller(t, "y", ice, 40)
	r.offer(x, "sell", ice, 20, 310)
	r.offer(y, "sell", ice, 30, 305)
	r.offer(y, "sell", ice, 10, 310)
	if x.Freight != 0 || y.Freight != 0 {
		t.Fatal("escrow ignored")
	}
	offline := r.Leave(y.ID)
	r.offer(r.p, "buy", ice, 45, 320)
	a, b, c := r.hub.Markets.account(x.ID), r.hub.Markets.account(y.ID), r.hub.Markets.account(r.p.ID)
	if a.Proceeds != 15*310 || b.Proceeds != 30*305 || c.Proceeds != 15*10+30*15 || c.at(0).Items[ice] != 45 || r.p.Items[ice] != 0 {
		t.Fatal("wrong price priority, quantity or destination", a, b, c)
	}
	if len(r.hub.Markets.Venues[0].Orders) != 2 {
		t.Fatal("resting orders")
	}
	r.do(Command{Op: "cancel", Ref: 1})
	if len(a.Open) != 1 {
		t.Fatal("cross-account cancellation")
	}
	saved, shared := r.Checkpoint()
	w := New()
	w.now = r.World.now
	if err := w.Restore(shared, map[string]string{x.ID: x.ID, y.ID: y.ID, r.p.ID: r.p.ID}); err != nil {
		t.Fatal(err)
	}
	saved[y.ID] = offline
	for id, data := range saved {
		if err := w.Join(id, id, 0, data); err != nil {
			t.Fatal(err)
		}
	}
	w.Command(x.ID, Command{Op: "cancel", Ref: 1})
	w.Command(y.ID, Command{Op: "cancel", Ref: 3})
	for _, id := range []string{x.ID, y.ID, r.p.ID} {
		for range 2 {
			w.Command(id, Command{Op: "warehouse", Mode: "withdraw", Item: ice})
			w.Command(id, Command{Op: "settle"})
		}
	}
	px, py, buyer := w.registry[x.ID], w.registry[y.ID], w.registry[r.p.ID]
	if px.Items[ice] != 5 || py.Items[ice] != 10 || buyer.Items[ice] != 45 ||
		px.Credits+py.Credits+buyer.Credits != 3*28500 || py.Credits != 28500+9150 ||
		buyer.Credits != 28500-30*305-15*310 {
		t.Fatal("inventory or credits lost through restart")
	}
}

func TestBidMatchRefundExpiryAndEscrowBoundary(t *testing.T) {
	r := berth(t)
	s := r.seller(t, "s", titanium, 40)
	r.offer(r.p, "buy", titanium, 30, 300)
	r.offer(s, "sell", titanium, 10, 222)
	r.offer(s, "buy", titanium, 20, 250)
	m := r.hub.Markets
	if m.account(s.ID).Proceeds != 3000 || m.account(r.p.ID).at(0).Items[titanium] != 10 {
		t.Fatal("did not honor resting bid")
	}
	r.offer(s, "sell", titanium, 30, 100)
	if m.account(s.ID).Proceeds != 9000 || len(m.account(s.ID).Open) != 2 {
		t.Fatal("self fill or resting bids", m.account(s.ID))
	}
	r.now += 72*3600 + 1
	r.Details(s.ID, Command{Mode: "exchange"})
	if len(m.account(s.ID).Open) != 0 || m.account(s.ID).at(0).Items[titanium] != 10 || m.account(s.ID).Proceeds != 14000 {
		t.Fatal("expired escrow stranded")
	}
	r.p.Cargo = 25
	r.do(Command{Op: "offer", X: 12, Value: 100})
	r.offer(r.p, "sell", ore, 14, 1)
	r.do(Command{Op: "warehouse", Mode: "unload"})
	if r.p.Cargo != 12 || m.account(r.p.ID).at(0).Items[ore] != 13 {
		t.Fatal("reserved ore escaped")
	}
	before := r.Save(r.p.ID)
	for _, n := range []int{-1, 0, math.MaxInt, 10001} {
		r.offer(r.p, "buy", ice, n, 100)
		r.offer(r.p, "buy", ice, 1, n*1000)
		r.offer(r.p, "sell", ice, n, 3)
		r.do(Command{Op: "vendor", Mode: "buy", Item: ice, Price: 500, Value: n})
	}
	if !bytes.Equal(before, r.Save(r.p.ID)) {
		t.Fatal("invalid order changed pilot")
	}
}

func TestVenueSpreadAndPriceChecks(t *testing.T) {
	r := berth(t)
	for i := range SectorCount {
		var cheap, costly venue
		for k := range goodsCount {
			cheap.Flow[k] = -240
			costly.Flow[k] = 240
		}
		asks, bids := cheap.quotes(i, 5), costly.quotes(i, 0)
		for item, q := range asks {
			if q.Ask > 0 && q.Ask <= bids[item].Bid {
				t.Fatal("profitable zero-distance cycle")
			}
		}
	}
	q := r.z.prices(r.p, nil)[titanium]
	r.do(Command{Op: "vendor", Mode: "buy", Item: titanium, Price: q.Ask - 1, Value: 10})
	if r.p.Items[titanium] != 0 {
		t.Fatal("paid above limit")
	}
	r.do(Command{Op: "vendor", Mode: "buy", Item: titanium, Price: q.Ask, Value: 10})
	if r.p.Items[titanium] != 10 {
		t.Fatal("purchase")
	}
	r.do(Command{Op: "vendor", Mode: "sell", Item: titanium, Price: q.Bid, Value: 10})
	if r.p.Items[titanium] != 0 || r.p.Credits != 28500-10*(q.Ask-q.Bid) {
		t.Fatal("regional settlement")
	}
	v := r.Details(r.p.ID, Command{Mode: "exchange", Item: titanium})
	if !bytes.Contains(v, []byte(`"source":"ask"`)) || !bytes.Contains(v, []byte(`"source":"bid"`)) {
		t.Fatal("real price history missing")
	}
}

func TestOrderBookRandomizedConservation(t *testing.T) {
	r := berth(t)
	var pilots []*pilot
	for i := range 16 {
		pilots = append(pilots, r.seller(t, fmt.Sprintf("bidder%d", i), ice, 50))
	}
	rng := rand.New(rand.NewPCG(117, 925))
	for i := range 2500 {
		p := pilots[rng.IntN(len(pilots))]
		switch rng.IntN(7) {
		case 0:
			r.Command(p.ID, Command{Op: "warehouse", Mode: "withdraw", Item: ice})
		case 1:
			r.Command(p.ID, Command{Op: "settle"})
		case 2:
			if a := r.hub.Markets.Investors[p.ID]; a != nil {
				var ref int64
				for k := range a.Open {
					ref = max(ref, k)
				}
				r.Command(p.ID, Command{Op: "cancel", Ref: ref})
			}
		case 3, 4:
			r.offer(p, "buy", ice, 1+rng.IntN(12), 180+rng.IntN(70))
		default:
			r.offer(p, "sell", ice, 1+rng.IntN(11), 130+rng.IntN(150))
		}
		r.now += 220
		cash, items := 0, 0
		m := &r.hub.Markets
		for _, u := range pilots {
			a := m.account(u.ID)
			cash += u.Credits + a.Proceeds
			items += u.Items[ice] + a.at(0).Items[ice]
			if u.Credits < 0 || u.loaded() > u.Capacity || u.Freight != u.Items[ice] {
				t.Fatal("ship invariant")
			}
		}
		if v := m.Venues[0]; v != nil {
			for _, o := range v.Orders {
				if o.Side == "buy" {
					cash += o.Units * o.Price
				} else {
					items += o.Units
				}
			}
		}
		if cash != len(pilots)*28500 || items != len(pilots)*50 {
			t.Fatalf("step %d cash=%d goods=%d", i, cash, items)
		}
	}
	_, b := r.Checkpoint()
	if !json.Valid(b) || New().Restore(b, map[string]string{}) == nil {
		t.Fatal("accepted unknown owners")
	}
}
