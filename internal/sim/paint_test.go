package sim

import (
	"encoding/json"
	"testing"
)

func TestPaintLicensesAndScope(t *testing.T) {
	r := berth(t)
	p := r.p
	visitor := join(t, r.World, "visitor", 0)
	apply := func(id, n int, ref int64) { r.do(Command{Op: "enamel", Item: id, Value: n, Ref: ref}) }
	initial := p.Credits
	for _, id := range []int{-1, hullCount, 1} {
		apply(id, 2, 0)
	}
	for _, n := range []int{-1, len(codex.Paints), 3, 7, 12} {
		apply(0, n, 0)
	}
	apply(0, 1, 1)
	if p.Paints != ([hullCount]uint8{}) {
		t.Fatal("illicit finish")
	}
	old := signatureOf(&p.ship)
	apply(0, 2, 0)
	apply(0, 1, 2)
	if p.Paints[0] != 2 || p.ship.Livery != 2 || signatureOf(&p.ship) == old || p.Credits != initial {
		t.Fatal("signature or cooldown")
	}
	r.now++
	r.z.dock(visitor)
	var b struct {
		Livery int `json:"livery"`
	}
	if json.Unmarshal(r.Details(visitor.ID, Command{Mode: "inspect", Target: p.ID}), &b) != nil || b.Livery != 2 {
		t.Fatal("livery not visible to peers")
	}
	r.do(Command{Op: "undock"})
	apply(0, 0, 2)
	if p.ship.Livery != 2 {
		t.Fatal("applied in flight")
	}
	r.z.dock(p)
	r.order("purchase", 1, 0)
	p.progress("mine", 400)
	apply(1, 3, 0)
	if p.ship.Livery != 2 || p.Paints[1] != 3 {
		t.Fatal("standby hull")
	}
	r.order("board", 1, 0)
	if p.ship.Livery != 3 {
		t.Fatal("board")
	}
	r.reload(t, 1)
	if r.p.ship.Livery != 3 || r.p.Paints[0] != 2 {
		t.Fatal("did not persist")
	}
	apply(1, 0, 3)
	if r.p.ship.Livery != 0 {
		t.Fatal("revert")
	}
	for _, n := range []int{0, 1, 2, 3} {
		if !r.p.canPaint(n) {
			t.Fatal("earned finish missing", n)
		}
	}
	for _, bad := range [][hullCount]uint8{{255}, {0, 0, 1}, {7}} {
		c := r.p.career
		c.Paints = bad
		if c.valid() {
			t.Fatal("invalid livery in saved state")
		}
	}
}
func TestAccordPaintIsBoundToOutcome(t *testing.T) {
	r := berth(t)
	r.p.Chapter = 3
	r.p.Accord = accord{Path: [9]uint8{2, 2, 1, 1, 2, 1, 3, 3, 3}, Version: 18}
	for _, v := range []int{10, 11, 12} {
		r.order("enamel", 0, v)
	}
	if r.p.ship.Livery != 12 {
		t.Fatal(r.p.Paints)
	}
	r.reload(t, 1)
	if r.p.ship.Livery != 12 {
		t.Fatal("ending lost after restart")
	}
}

func TestCareerLaurels(t *testing.T) {
	r := berth(t)
	p := r.p
	p.Chapter = 15
	p.Accord = accord{Path: [9]uint8{2, 2, 1, 1, 2, 1, 3, 3, 3}, Version: 18}
	p.History = record{Mined: 400, Defeats: 12, Jumps: 15, Produced: 12, Battles: 1, Assists: 12, Couriers: 5, Convoys: 5, Shipments: 2, Harvested: 119, Salvages: 11}
	for _, n := range []int{15, 16, 17} {
		if p.canPaint(n) {
			t.Fatal("licensed before goal", n)
		}
	}
	p.History.Shipments++
	p.History.Harvested++
	p.History.Salvages++
	const allExceptTwo = 0xffff &^ ((1 << 10) | (1 << 11))
	if p.ribbons() != allExceptTwo {
		t.Fatalf("got %b", p.ribbons())
	}
	for n := range codex.Paints {
		eligible := n != 10 && n != 11
		if p.canPaint(n) != eligible {
			t.Fatal("grant mismatch", n)
		}
	}
	r.order("identity", 1, 15)
	r.order("enamel", 0, 17)
	r.reload(t, 5)
	if r.p.Title != 15 || r.p.ship.Livery != 17 || r.p.ribbons() != allExceptTwo {
		t.Fatal("title and paint lost")
	}
}
