package sim

import (
	"encoding/json"
	"testing"
)

func TestParcelHangarAccess(t *testing.T) {
	w := New()
	clock := justiceClock(w)
	p := slotPilot(t, w, "manufacturer", 0, 0)
	q := slotPilot(t, w, "buyer", 16, 0)
	summary := func(p *pilot) hullDelivery {
		var b brief
		if e := json.Unmarshal(w.Details(p.ID, Command{}), &b); e != nil {
			t.Fatal(e)
		}
		return b.Deliveries[1]
	}
	tradeParcel(t, w, p, lot("dealer", 1, 2, 23800))
	if summary(p).Here != 2 || summary(q) != (hullDelivery{}) {
		t.Fatal("stock disclosure")
	}
	order := tradeParcel(t, w, p, lot("ask", 1, 1, 18000))
	if x := summary(p); x.Here != 1 {
		t.Fatal("escrow", x)
	}
	tradeParcel(t, w, q, specific("takeAsk", 1, 1, 18000, 0, order.Result))
	if d := summary(q); d != (hullDelivery{Away: 1, First: 0}) {
		t.Fatal("remote at port zero", d)
	}
	tradeParcel(t, w, p, lot("use", 1, 1, 0))
	if d := summary(p); d != (hullDelivery{}) {
		t.Fatal("assembly still pending", d)
	}
	tradeParcel(t, w, p, lot("offer", 1, 1, 27500))
	if d := summary(p); d != (hullDelivery{}) {
		t.Fatal("active listing in hangar", d)
	}
	*clock += 3 * 86400
	d := summary(p)
	if d.Contract <= 0 || d.Fitted != 1 {
		t.Fatal("expired listing not boardable", d)
	}
	tradeParcel(t, w, p, specific("launch", 1, 1, 0, 0, d.Contract))
	if d := summary(p); d != (hullDelivery{}) {
		t.Fatal("repeated deed", d)
	}
	tradeParcel(t, w, p, lot("pack", 1, 1, 0))
	tradeParcel(t, w, p, lot("load", 1, 1, 0))
	if d := summary(p); d != (hullDelivery{Hold: 1}) {
		t.Fatal("hold", d)
	}
	p.grid.command(p, Command{Op: "undock"})
	if d := summary(p); d != (hullDelivery{}) {
		t.Fatal("outside hangar", d)
	}
}
