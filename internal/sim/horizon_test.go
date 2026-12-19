package sim

import (
	"encoding/json"
	"testing"
)

func TestDisruptionResume(t *testing.T) {
	w := New()
	justiceClock(w)
	p := onSurvey(t, w, "june", 0, 0)
	for i := range harbors.Articles {
		a := &harbors.Articles[i]
		if a.Stats["jam"] <= 0 || a.Group != "drone" {
			continue
		}
		p.Combat.Jam = 0
		for j := 1; j <= 2048 && p.Combat.Jam == 0; j++ {
			p.grid.effectCraft(a, &p.ship, "jam", 1, uint64(j), 1)
		}
		if n := p.Combat.Jam; n != 25 || n > longestJam() {
			t.Fatal(a.ID, n, longestJam())
		}
	}
	for i := 25; i >= 0; i-- {
		if p.Combat.Jam != i {
			t.Fatal("expected countdown", i, p.Combat.Jam)
		}
		w = deckReload(t, w)
		p = w.registry[p.ID]
		if p.Combat.Jam != i {
			t.Fatal("restored countdown", i, p.Combat.Jam)
		}
		steps(w, 1)
	}
	states, _ := w.Checkpoint()
	for _, n := range []int{-1, longestJam() + 1} {
		var bad profile
		if err := json.Unmarshal(states[p.ID], &bad); err != nil {
			t.Fatal(err)
		}
		bad.Jam = n
		b, err := json.Marshal(bad)
		if err != nil {
			t.Fatal(err)
		}
		if New().Join(p.ID, "june", 0, b) == nil {
			t.Fatal("restored invalid timer", n)
		}
	}
}
