package sim

import (
	"bytes"
	"encoding/json"
	"math"
	"testing"
)

func TestDockEntryRoundoff(t *testing.T) {
	for _, q := range []struct {
		m               float64
		gap             int
		outside, inside bool
	}{
		{999.49, 999, false, true}, {999.51, 1000, false, true}, {1000, 1000, false, true},
		{1000.01, 1000, true, false}, {1000.47, 1000, true, false}, {1000.51, 1001, false, false},
	} {
		km := q.m / 1000
		m, edge := landingGap(km, true)
		if m != q.gap || edge != q.outside || insideCitadelRing(km) != q.inside {
			t.Fatal("boundary", q, m, edge)
		}
		if _, edge = landingGap(km, false); edge {
			t.Fatal("station marked as citadel")
		}
	}
	w := New()
	justiceClock(w)
	p := slotPilot(t, w, "ring-roundoff", 1, 0)
	x := openHaven(t, w, p)
	if !x.xlCitadel() {
		t.Fatal("mooring")
	}
	for i := 0; i < 50000; i++ {
		p.grid.launchFrame++
		f, b := p.grid.citadelAim(p, x, true, 0)
		if f == nil || b == nil {
			t.Fatal("route")
		}
		gap := axis3{b.X - x.Pad[0], b.Y - x.Pad[1], b.Z - x.Pad[2]}.length() - x.rim() - p.ship.rim()
		if insideCitadelRing(gap) != (f.Gap <= 1000 && !f.EdgeOutside) {
			t.Fatal("plan", f.Gap, gap)
		}
		if f.EdgeOutside {
			raw, _ := json.Marshal(f)
			if !bytes.Contains(raw, []byte(`"edgeOutside":true`)) || f.Gap != 1000 || math.Abs(gap-1) > .0005 {
				t.Fatal("wire", gap)
			}
			return
		}
	}
	t.Fatal("no edge sample")
}
func TestDockEntryElapsedOrder(t *testing.T) {
	for _, hull := range []int{0, 152, 192} {
		w := New()
		justiceClock(w)
		p := slotPilot(t, w, "elapsed", 1, 0)
		x := openHaven(t, w, p)
		if hull != p.Active {
			p.deliverHull(hull)
			w.Command(p.ID, Command{Op: "board", Item: hull})
		}
		w.Command(p.ID, Command{Op: "undock"})
		if p.Docked || p.Active != hull {
			t.Fatal("setup", hull)
		}
		orderCitadel(w, p, x)
		w.Tick(nil)
		w.Command(p.ID, Command{Op: "stop"})
		if p.Action != "idle" {
			t.Fatal("cancel")
		}
		steps(w, 9)
		first := w.frame
		orderCitadel(w, p, x)
		for j := 0; j < 2500 && !p.crossing(); j++ {
			w.Tick(nil)
		}
		release := w.frame
		if !p.crossing() || p.Inbound == nil || !p.Inbound.Dock {
			t.Fatal("no release", hull)
		}
		leg := p.Inbound.Ticks
		steps(w, leg)
		arrival := w.frame
		if p.Docked || p.Action != "dock" {
			t.Fatal("skipped approach", p.Action)
		}
		arriveAtMooring(t, w, p, x)
		q := p.DockEntry
		if q == nil || !q.Automatic || q.AlignTicks != int(release-first) || q.WarpTicks != leg || q.Ticks != w.frame-arrival || q.Ticks+uint64(q.AlignTicks+q.WarpTicks) != w.frame-first {
			t.Fatal("bad phase clock", hull, first, release, arrival, w.frame, q)
		}
		for _, packed := range []bool{false, true} {
			var view Self
			if err := json.Unmarshal(p.Self.packet(packed), &view); err != nil || view.DockEntry == nil || *view.DockEntry != *q {
				t.Fatal("lost phase clock")
			}
		}
		for _, v := range []any{p.ship, p.profile()} {
			b, _ := json.Marshal(v)
			if bytes.Contains(b, []byte("alignTicks")) || bytes.Contains(b, []byte("warpTicks")) {
				t.Fatal("non-private receipt")
			}
		}
		t.Logf("class %d, align %.1f s, crossing %.1f s, sublight %.1f s, total %.1f s", hull, float64(q.AlignTicks)/5, float64(q.WarpTicks)/5, float64(q.Ticks)/5, float64(w.frame-first)/5)
	}
}
