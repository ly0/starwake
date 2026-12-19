package sim

import "testing"

func TestSurveyPersonalNotebook(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := launchSurvey(t, w, "iris", 0)
	other := launchSurvey(t, w, "lens", 0)
	_ = sounding(t, w, p, Command{}, true)
	x := w.hub.Tunnels[0]
	w.shiftRealm(p, x.Ends[0], 4.2)
	before := sounding(t, w, p, Command{}, true)
	if before.Hole == nil || len(before.Passages) != 0 {
		t.Fatal("passage revealed before travel")
	}
	o := Command{Mode: "through", Ref: x.ID}
	q := sounding(t, w, p, o, true)
	if len(q.Passages) != 1 || q.Passages[0].Names[1] != q.Name || q.Passages[0].Polar[0] <= *now || q.Passages[0].Polar[1] != 0 || q.Passages[0].Trips != 1 {
		t.Fatal(q.Passages)
	}
	if len(sounding(t, w, other, Command{}, true).Passages) != 0 {
		t.Fatal("private route exposed")
	}
	*now += 10
	steps(w, 1)
	w.Command(p.ID, Command{Op: "approach", Target: p.grid.riftBeacon.ID})
	w.Command(p.ID, Command{Op: "stop"})
	standAt(p, 4.1)
	returned := sounding(t, w, p, o, true)
	if len(returned.Passages) != 1 || returned.Passages[0].Trips != 2 || returned.Passages[0].Side != 1 {
		t.Fatal(returned.Passages)
	}
	if !p.validNotebook() {
		t.Fatal("invalid notebook")
	}
	deckReload(t, w)
	fixed := p.Passbook[0]
	*now += 7200
	x.Left = 2
	x.Until = *now + 60
	w.hub.Tunnels[x.Lane] = x
	report := p.routeSurvey(*now)[0]
	if report.soundingNote != fixed || report.Polar != [2]int64{} {
		t.Fatal("remote reading or stale polar lock")
	}
	if m, l := x.condition(*now); m != 2 || l != 2 {
		t.Fatal(m, l)
	}
	p.Passbook = append(p.Passbook, fixed)
	if p.validNotebook() {
		t.Fatal("duplicate passage accepted")
	}
}

func TestSurveyUniqueEntityRows(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := launchSurvey(t, w, "clearfield", 0)
	x := w.hub.lanes(0, *now)[0]
	m := []mouth{x.Ends[0]}
	for _, s := range w.hub.sitesIn(0, p.ID, *now) {
		m = append(m, mouth{0, s.Way})
	}
	for _, end := range m {
		w.shiftRealm(p, end, 4.5)
		steps(w, 6)
		z := p.grid
		z.publish(func(string, []byte) {}, true)
		counts := map[string]int{}
		for _, e := range z.entities {
			counts[e.ID]++
			if counts[e.ID] != 1 {
				t.Fatalf("repeated %s %s on grid %d", e.ID, e.Name, end.Way)
			}
		}
		if z.riftBeacon == nil || counts[z.riftBeacon.ID] != 1 {
			t.Fatalf("missing beacon %d", end.Way)
		}
	}
}
