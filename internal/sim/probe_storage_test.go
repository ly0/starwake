package sim

import (
	"slices"
	"testing"
)

func TestOldSurveyHold(t *testing.T) {
	old := New()
	justiceClock(old)
	a := slotPilot(t, old, "carrier", 0, 0)
	if a.Capacity < 8 {
		t.Fatal(a.Capacity)
	}
	a.Load = stockpile{7066: 8, 7107: 2}
	a.Freight = 2
	a.Cargo = a.Capacity - 2
	legacy := a.profile()
	legacy.HoldEdition = 0
	// This was exactly full under the previous rules.
	w := New()
	justiceClock(w)
	restore := func(id string, s profile) error { return w.JoinClient(id, id, 0, s.encode(), "s3", 146) }
	if err := restore("carrier", legacy); err != nil {
		t.Fatal(err)
	}
	p := w.registry["carrier"]
	if p.room() != 0 || p.Load[7066] != 8 || p.Load[7107] != 2 || p.sleeves.stowed(p.Load) != 10 || p.rewardCargo(7065, 1) {
		t.Fatal("migration", p.sleeves, p.room(), p.Load)
	}
	over := legacy
	over.Cargo++
	if restore("over", over) == nil {
		t.Fatal("overfull legacy hold accepted")
	}
	over = legacy
	over.HoldEdition = 1
	if restore("new", over) == nil {
		t.Fatal("new shipment inherited old price")
	}
	for i, bad := range []compactCases{{-1, 0, 0, 0}, {9, 0, 0, 0}, {0, 0, 0, 4}} {
		over.Sleeves = bad
		if restore("cases", over) == nil {
			t.Fatal(i, bad)
		}
	}
	doDeck(t, w, p, 7066, workRequest{Action: "store", Count: 5})
	if p.room() != 1 || p.sleeves.stowed(p.Load) != 5 {
		t.Fatal(p.room(), p.sleeves)
	}
	denyDeck(t, w, p, 7066, workRequest{Action: "load", Count: 2})
	doDeck(t, w, p, 7066, workRequest{Action: "load", Count: 1})
	if p.room() != 0 || p.sleeves[0] != 3 {
		t.Fatal("reused a legacy pack", p.room(), p.sleeves)
	}
	w = deckReload(t, w)
	p = w.registry["carrier"]
	if p.room() != 0 || p.holdLitres(p.Load) != 2000 || p.Freight != 2 {
		t.Fatal("load drift", p.Freight, p.Load)
	}
	doDeck(t, w, p, 7066, workRequest{Action: "store", Count: 4})
	doDeck(t, w, p, 7107, workRequest{Action: "store", Count: 2})
	if p.room() != 2 || p.sleeves != (compactCases{}) {
		t.Fatal(p.sleeves, p.Freight)
	}
}
func TestSurveyStowage(t *testing.T) {
	for i := 0; i < 10; i++ {
		s := stockpile{7107: 10, 7065: i}
		if !s.fitsSavedRoom(3) || s.fitsSavedRoom(1) {
			t.Fatal(s)
		}
	}
	k := slices.IndexFunc(harbors.Articles, func(a article) bool { return a.Branch == "mobile" && a.n("storage") > 2 && a.n("storage") < 100000 })
	if k < 0 {
		t.Fatal("need a locker")
	}
	x := &stead{Item: k + articleStart}
	cap := x.room()
	x.Vault = map[string]stockpile{"x": {7066: cap}}
	x.Stalls = []floorOrder{{Pilot: "x", Item: 7066, Count: 2}}
	if !x.tenantSize("x", true) || x.tenantFits("x") {
		t.Fatal(cap, x.floorSpace("x"))
	}
	// Returning a sale keeps the balance unchanged, buying more cannot use the old allowance.
	x.Stalls = nil
	if !x.reserveFloor("x", 7066, 2, true) || x.clone().reserve("x", 7066, 1) {
		t.Fatal("wrong allowance")
	}
	if !x.reserve("x", 7066, -2) || x.reserve("x", 7066, 1) {
		t.Fatal("wrong bounds")
	}
}
