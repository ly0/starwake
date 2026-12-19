package sim

import (
	"math"
	"testing"
)

func TestAbyssalInterior(t *testing.T) {
	low, high := 70., 35.
	for j := 0; j < 3000; j++ {
		k := farWay(481, abyss, j, j%3)
		for _, id := range []string{"a", "b", "cc", "echo"} {
			v := driftIn(id, k)
			d := v.length()
			if d < 35-1e-5 || d > 70+1e-5 || v.sub(centreOf(k)).length() > 35.5 || math.IsNaN(d) {
				t.Fatal("impossible ingress", k, id, d)
			}
			low = min(low, d)
			high = max(high, d)
		}
	}
	if low > 35.01 || high < 69.99 {
		t.Fatal("too little variation")
	}
}
func TestAbyssalCoffers(t *testing.T) {
	w := New()
	justiceClock(w)
	p := launchSurvey(t, w, "orelight", 0)
	toPlanet(t, w, p)
	a := sounding(t, w, p, openLine(t, w, p, 3, 0), true)
	steps(w, 6)
	e := p.grid.shelf.boxes[0]
	if e == nil || e.MaxHP != 300 || e.HP != 300 || p.grid.liability(p, e, w.now()) != "" || p.grid.shelf.boxes[1] != nil {
		t.Fatal("missing or untargetable cache", e)
	}
	r := a.Room
	loot := Command{Mode: "loot", Ref: r.ID, Target: e.ID}
	sounding(t, w, p, loot, false)
	p.grid.breachCase(p, &p.ship, e, 137, "pulse")
	if e.HP != 163 {
		t.Fatal("no structural damage")
	}
	w = deckReload(t, w)
	p = w.registry["orelight"]
	steps(w, 6)
	z := p.grid
	e = z.shelf.boxes[0]
	if e.HP != 163 {
		t.Fatal("structural damage lost", e)
	}
	z.breachCase(p, &p.ship, e, 163, "pulse")
	remnant := z.shelf.boxes[0]
	if remnant.Kind != "remnant" || z.objects[e.ID] != nil || remnant.HP != 0 {
		t.Fatal("cache remnant", remnant)
	}
	loot.Target = remnant.ID
	sounding(t, w, p, loot, false)
	p.ship.X, p.ship.Y, p.ship.Z = remnant.X, remnant.Y, remnant.Z
	q := sounding(t, w, p, loot, true)
	if len(q.Room.Boxes) != 1 || !q.Room.Boxes[0].Taken {
		t.Fatal("not marked")
	}
	sounding(t, w, p, loot, false)
	loot.Mode = "reclaim"
	sounding(t, w, p, loot, true)
	if z.shelf.boxes[0] != nil || z.objects[remnant.ID] != nil || p.Load[pickArticle("prize", "alpha")] != 1 {
		t.Fatal("remnant cleanup")
	}
	w = deckReload(t, w)
	p = w.registry["orelight"]
	steps(w, 6)
	sounding(t, w, p, loot, false)
}
