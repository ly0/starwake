package sim

import "testing"

func testWingClass(t *testing.T, w *World, p *pilot, course string) {
	t.Helper()
	x := w.hub.Yards[p.Citadel]
	if !p.Docked || x == nil || x.Hangar == nil || x.Hangar.Flying != 0 || !x.checkHangar() || len(p.grid.patrols) != 0 {
		t.Fatal("restored patrol")
	}
	w.Command(p.ID, deckWatch(p))
	v := chair(t, w, p)
	if v.Hangar == nil || v.Hangar.Scores != [5]int{} || v.Sail == nil || v.Sail.Reason != "" {
		t.Fatal("inventory", v.Hangar, v.Sail)
	}
	for i, id := range schoolManifest(course) {
		u := v.Hangar.Tubes[i]
		if u.Model != id || u.Count != product(id).n("count") || u.Live != "" || u.Rest != 0 {
			t.Fatal(u)
		}
	}
	if course == "sortie" {
		if v.Hangar.Reserve[6758] != 9 || v.Hangar.Reserve[6721] != 6 || v.Hangar.Reserve[6791] != 3 || v.Hangar.Tubes[3].Count != 0 {
			t.Fatal(v.Hangar)
		}
		runTeam(t, w, p, flightTeam(t, w, p, "tubeLaunch", "", 0, 2), true)
		if len(p.grid.patrols) != 2 || w.hub.Yards[p.Citadel].Hangar.Flying != 5 {
			t.Fatal("selection")
		}
		return
	}
	if v.Spec.Resolution <= 100 || v.Hangar.Reserve[6751] != 12 || v.Hangar.Reserve[6754] != 12 {
		t.Fatal(v.Spec, v.Hangar)
	}
	runTeam(t, w, p, flightTeam(t, w, p, "tubeLaunch", "", 0, 1, 2, 3, 4), true)
	if len(p.grid.patrols) != 5 {
		t.Fatal("assembly")
	}
}
