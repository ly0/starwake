package sim

import (
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"math"
	"os"
	"testing"
)

func TestDriveThresholds(t *testing.T) {
	for _, test := range []struct{ hull, moon, high, deep int }{{0, 6, 28, 54}, {1, 4, 22, 46}, {2, 10, 37, 63}} {
		for to, want := range map[int]int{18: test.moon, 34: test.high, 35: test.deep} {
			if got := foldCost(0, 0, to, test.hull); got != want {
				t.Fatalf("hull %d to %d draw %d want %d", test.hull, to, got, want)
			}
			if foldCost(0, to, 0, test.hull) != 0 || foldCost(0, to, to, test.hull) != 0 {
				t.Fatal("primary return or local charged")
			}
		}
	}
	for i, d := range FoldDrives() {
		last := 0
		for n := int64(1); n <= 250000; n++ {
			km := int64(math.Round(float64(n) * kmAU / 1000))
			c := d.cost(km)
			if c < last || c < d.Start || c >= 100 {
				t.Fatal(i, d, c, last)
			}
			last = c
		}
	}
}

func TestDriveDebitOnlyAfterAlignment(t *testing.T) {
	w := New()
	p := join(t, w, "threshold", 0)
	to := gateGrid(0, 224)
	cmd := Command{Op: "transferOrbit", Origin: 1, Value: to}
	p.Energy = 53
	w.Command(p.ID, cmd)
	if p.Action != "idle" || p.Energy != 53 {
		t.Fatal("departed below threshold", p.Action, p.Energy)
	}
	p.Energy = 54
	w.Command(p.ID, cmd)
	if p.Action != "spool" || p.Energy != 54 {
		t.Fatal("early debit")
	}
	steps(w, spoolTicks-1)
	p.Energy = 51
	w.Tick(nil)
	if p.Energy != 52 || p.Action != "idle" || p.grid.info.Orbit != 0 {
		t.Fatal("final check", p.Self)
	}
	p.Energy = 54
	w.Command(p.ID, cmd)
	steps(w, spoolTicks)
	if !p.crossing() || p.Energy != spoolTicks {
		t.Fatal("expected one debit", p.Energy, p.Action)
	}
	steps(w, p.voyage.Frames)
	if p.grid.info.Orbit != to {
		t.Fatal("wrong arrival")
	}
	p.Energy = 0
	w.Command(p.ID, Command{Op: "transferOrbit", Origin: 1, Item: to, Value: 0})
	steps(w, spoolTicks)
	if !p.crossing() || p.Energy != spoolTicks {
		t.Fatal("empty return unavailable", p.Self)
	}
}

func TestDriveWingPerHullAndAtomic(t *testing.T) {
	w := New()
	a, b := join(t, w, "swift", 0), join(t, w, "heavy", 0)
	a.Class, a.ship.Class = 1, 1
	b.Class, b.ship.Class = 2, 2
	l := ConvoyLeg{1, 0, 0, 35}
	ids := []string{a.ID, b.ID}
	a.Energy, b.Energy = 46, 62
	if w.EnrolWing(b.ID, l) == nil {
		t.Fatal("borrowed wing leader draw")
	}
	b.Energy = 63
	for _, p := range []*pilot{a, b} {
		if e := w.EnrolWing(p.ID, l); e != nil {
			t.Fatal(e)
		}
	}
	steps(w, readyTicks)
	a.Energy, b.Energy = 46, 62
	if _, _, e := w.CheckWing(l, ids, true); e == nil || a.Energy != 46 || b.Energy != 62 || a.crossing() || b.crossing() {
		t.Fatal("group must check every hull before charging", a.Self, b.Self)
	}
	b.Energy = 63
	if _, pace, e := w.CheckWing(l, ids, true); e != nil || pace != b.Class || a.Energy != 0 || b.Energy != 0 || a.voyage.Frames != b.voyage.Frames || !a.crossing() || !b.crossing() {
		t.Fatal("fleet charges and pace", e, pace, a.Energy, b.Energy)
	}
	steps(w, a.voyage.Frames)
	for crew, cost := range map[*pilot]int{a: 46, b: 63} {
		if crew.Travel == nil || len(crew.Travel.Legs) != 1 || crew.Travel.Legs[0].Meter != (foldMeter{1, cost, 0, crew.Energy}) || !crew.Travel.valid() {
			t.Fatalf("wing receipt %s %+v", crew.ID, crew.Travel)
		}
	}
}

func TestDriveCatalogue(t *testing.T) {
	if os.Getenv("STARWAKE_DRIVE_CHECK") != "1" {
		t.Skip("run npm run test:drives")
	}
	drives := FoldDrives()
	raw, _ := json.Marshal(drives)
	fmt.Println("Curves", string(raw))
	h := sha256.New()
	var count, lo, hi int
	lo = 100
	buf := make([]byte, 0, 32768)
	for id, a := range geo.Stars {
		buf = buf[:0]
		for from := range a.Ways {
			for to := range a.Ways {
				for hull := range drives {
					cost := foldCost(id, from, to, hull)
					if to == 0 || from == to {
						if cost != 0 {
							t.Fatal("local", id, from, to, cost)
						}
					} else {
						if cost <= 0 || cost >= 100 {
							t.Fatal("bounds", id, from, to, cost)
						}
						lo, hi = min(lo, cost), max(hi, cost)
					}
					count++
					buf = append(buf, byte(cost))
				}
			}
		}
		h.Write(buf)
	}
	fmt.Printf("Catalogue %d %d %d %x\n", count, lo, hi, h.Sum(nil))
	for _, way := range []int{34, 35} {
		frames := timetableTicks(0, 0, way, 0)
		for _, step := range []int{frames / 3, frames / 2, frames * 2 / 3} {
			slot := encodeMidpoint(0, way, 0, step, frames)
			if _, ok := readMidpoint(0, slot); !ok {
				t.Fatal("bad deep fix", slot)
			}
			fmt.Printf("Bookmark %d %d %d %d\n", slot, way, foldCost(0, 0, slot, 0), foldCost(0, slot, way, 0))
		}
	}
}

func TestDriveWaitWithTickReceipt(t *testing.T) {
	w := New()
	p := join(t, w, "timing", 0)
	p.Energy = 8
	steps(w, 45)
	if p.Energy != 53 {
		t.Fatal("before", p.Energy)
	}
	w.Tick(nil)
	if p.Energy != 54 {
		t.Fatal("waiting", p.Energy)
	}
	w.Command(p.ID, Command{Op: "transferOrbit", Origin: 1, Value: 35})
	steps(w, spoolTicks)
	if p.Energy != 13 || !p.crossing() || p.voyage.Frames != 120 {
		t.Fatal("power at departure", p.Energy, p.voyage)
	}
	steps(w, 86)
	if p.Energy != 99 || !p.crossing() {
		t.Fatal("recharge rate", p.Energy)
	}
	steps(w, 33)
	if !p.crossing() || p.Energy != 100 || p.grid.info.Orbit != 0 {
		t.Fatal("last crossing frame", p.Energy, p.Action)
	}
	w.Tick(nil)
	if p.Energy != 100 || p.grid.info.Orbit != 35 || p.Action != "idle" {
		t.Fatal("arrival frame", p.Energy, p.Action)
	}
	w.Tick(nil)
	if p.Energy != 100 {
		t.Fatal("next frame", p.Energy)
	}
	if p.Travel == nil || len(p.Travel.Legs) != 1 || p.Travel.Legs[0].Meter != (foldMeter{1, 54, 13, 100}) {
		t.Fatalf("receipt drift %+v", p.Travel)
	}
}

func TestDriveReceiptReload(t *testing.T) {
	w := New()
	p := join(t, w, "watt", 0)
	flight := func(i, j, energy int) {
		p.Energy = energy
		w.Command(p.ID, Command{Op: "transferOrbit", Origin: 1, Item: i, Value: j})
		steps(w, spoolTicks)
		if !p.crossing() {
			t.Fatalf("not in transit %+v", p.Self)
		}
		steps(w, p.voyage.Frames)
	}
	flight(0, 35, 54)
	first := p.Travel
	out, back := foldMeter{1, 54, 13, 100}, foldMeter{1, 0, 13, 100}
	if first == nil || !first.valid() || first.LongFold.Meter != out {
		t.Fatalf("bad outbound receipt %+v", first)
	}
	flight(35, 0, 0)
	saved := w.Leave(p.ID)
	if err := w.Join(p.ID, p.ID, 0, saved); err != nil {
		t.Fatal(err)
	}
	c := w.registry[p.ID].Travel
	if len(first.Legs) != 1 || first.Legs[0].Meter != out || c == nil || len(c.Legs) != 2 || c.Legs[1].Meter != out || c.Legs[0].Meter != back || !c.valid() {
		t.Fatalf("receipt lost across save %+v", c)
	}
	for _, bad := range []foldMeter{{2, 54, 13, 76}, {0, 54, 13, 76}, {1, 55, 13, 76}, {1, 54, -1, 76}, {1, 54, 13, 101}, {1, 54, 13, 12}, {1, 54, 47, 100}} {
		c.Legs[1].Meter = bad
		if c.valid() {
			t.Fatalf("accepted invalid receipt %+v", bad)
		}
	}
	c.Legs[1].Meter = foldMeter{}
	if !c.valid() {
		t.Fatal("mixed legacy log rejected")
	}
	raw, err := json.Marshal(c.Legs[1])
	if err != nil {
		t.Fatal(err)
	}
	var fields map[string]json.RawMessage
	if json.Unmarshal(raw, &fields) != nil || fields["charge"] != nil {
		t.Fatal("unmetered leg billed", string(raw))
	}
}
