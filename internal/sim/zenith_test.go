package sim

import (
	"encoding/json"
	"math"
	"testing"
)

// The two readings can straddle either survey. The independent client
// reduction of these four pairs differs by as little as one milliarcsecond.
func TestZenithPortDuringExposure(t *testing.T) {
	const id, star = 10, 266
	harbour := fieldFix{1, 100, 0, -300}
	gate := fieldFix{33, 0, 0, 120}
	first := plate{System: id, Star: star, A: harbour, B: gate}
	for n, want := range []int{35813, 35808, 35812, 35807} {
		f := first
		f.Revised = n&1 != 0
		f.CurrentHub = n&2 != 0
		if !f.valid(true) || f.angle() != want {
			t.Fatalf("two surveys %d got %d, want %d (%+v)", n, f.angle(), want, f)
		}
		raw, err := json.Marshal(f)
		if err != nil {
			t.Fatal(err)
		}
		if n == 0 && string(raw) != `{"system":10,"star":266,"a":[1,100,0,-300],"b":[33,0,0,120]}` {
			t.Fatal("archived record changed", string(raw))
		}
		var decoded plate
		if err = json.Unmarshal(raw, &decoded); err != nil || decoded != f {
			t.Fatal("survey tags lost", err)
		}
	}
	for _, fromPort := range []bool{true, false} {
		a, b, want := harbour, gate, 35808
		if !fromPort {
			a, b, want = gate, harbour, 35812
		}
		start := openPlate{Ref: 1, plate: plate{System: id, Star: star, A: a}}
		if !start.valid(false) || checkPoint(start, id, star, b) != "" {
			t.Fatal("cannot continue exposure", start)
		}
		at := start.sight(a)
		start.record(b)
		if start.sight(a) != at || start.CurrentHub == fromPort || start.Revised != fromPort || !start.valid(true) || start.angle() != want {
			t.Fatal("first fix changed after receiving second observation", start, start.angle())
		}
		live := plate{System: id, Star: star}
		live.record(a)
		live.record(b)
		if !live.valid(true) || live.angle() != 35807 || !live.CurrentHub || !live.Revised {
			t.Fatal("new session lost epoch", live)
		}
	}
	invalid := openPlate{Ref: 1, plate: plate{System: id, Star: star, A: gate, CurrentHub: true}}
	if invalid.valid(false) {
		t.Fatal("port epoch on a gate-only reading")
	}
}

// The half-quantum rounding boundary changes the actual charge.
func TestZenithDebitBoundary(t *testing.T) {
	const id, way, hull = 150, 19, 2
	if foldCost(id, 0, way, hull) != 19 {
		t.Fatal("live debit")
	}
	to := id + SectorCount*way
	for k, km := range []int64{485501898, 485480407} {
		d := originalHubDistance(id, way)
		if k == 1 {
			d = orbitAU(id, 0, way)
		}
		if int64(math.Round(d*kmAU)) != km || driveSpec(hull).cost(km) != 20-k {
			t.Fatal("reference drift", d)
		}
		v := travelLeg{From: id, To: to, At: 1200, Hull: hull, AU: d, CurrentHub: k == 1, Meter: foldMeter{Version: 1, Spent: 20 - k, Reserve: 72, Arrival: 81}}
		book := travelBook{AU: d, LongFold: &v, Seen: []uint16{id}}
		if !book.validLeg(v) {
			t.Fatal("correct charge refused", v)
		}
		forged := v
		forged.Meter.Spent = 19 + k
		if book.validLeg(forged) {
			t.Fatal("charge from other epoch")
		}
		forged.CurrentHub = !v.CurrentHub
		if book.validLeg(forged) {
			t.Fatal("range from other epoch")
		}
		v.From, v.To = v.To, v.From
		v.Meter.Spent = 0
		if !book.validLeg(v) {
			t.Fatal("free return mischarged", v)
		}
	}
	bad := travelLeg{From: 0, To: 34 * SectorCount, At: 1200, AU: orbitAU(0, 0, 34), CurrentHub: true}
	book := travelBook{AU: bad.AU, LongFold: &bad, Seen: []uint16{0}}
	if book.validLeg(bad) {
		t.Fatal("epoch tag at an unchanged port")
	}
	bad.CurrentHub = false
	if !book.validLeg(bad) {
		t.Fatal("unchanged port no longer accepted")
	}
}

func TestZenithCourseOrigin(t *testing.T) {
	const id, b = 2505, 17
	prev := encodeMidpoint(0, b, 1, 12, 24)
	live := flightMark(id, 0, b, 1, 12, 24)
	if live == prev || live != flightMark(id, b, 0, 3, 50, 100) {
		t.Fatal("noncanonical halfway marks")
	}
	a, ok := readMidpoint(id, prev)
	c, current := readMidpoint(id, live)
	if !ok || !current || a.u != .5 || a.u != c.u || !a.clear(id) || !c.clear(id) || a.point == c.point {
		t.Fatal("bad course control", a, c)
	}
	hub := radialAnchor(id, 0)
	old := originalHub(id).add(offsetAtGrid(axis3{}, &hub))
	delta := gridOrigin(id, 0).sub(old)
	if err := c.point.sub(a.point).sub(axis3{delta.x / 2, delta.y / 2, delta.z / 2}).length(); err > 1e-5 {
		t.Fatalf("halfway grid shifted by %f km", err)
	}
	for _, bad := range []int{live, live + 1024, midBase + currentHubCode*64*8192, midLimit - 1} {
		if _, ok := readMidpoint(0, bad); ok {
			t.Fatal("reserved address accepted at unchanged hub", bad)
		}
		if bad != live {
			if _, ok := readMidpoint(id, bad); ok {
				t.Fatal("noncanonical address", bad)
			}
		}
	}
	if flightMark(id, 1, b, 0, 27, 72) != encodeMidpoint(1, b, 0, 27, 72) ||
		flightMark(0, 0, 34, 0, 27, 72) != encodeMidpoint(0, 34, 0, 27, 72) {
		t.Fatal("unrelated routes shifted")
	}
}
