package sim

import "testing"

func TestAbyssalWindZones(t *testing.T) {
	w := New()
	justiceClock(w)
	p := launchSurvey(t, w, "ripple", 0)
	toPlanet(t, w, p)
	sounding(t, w, p, openLine(t, w, p, 0, 0), true)
	steps(w, 5)
	z := p.grid
	d := z.shelf
	if d == nil || len(d.fields) != 3 {
		t.Fatal("missing local weather")
	}
	q := sounding(t, w, p, Command{}, true)
	if len(q.Room.Local) != 3 {
		t.Fatal("no published field positions")
	}
	// Probe each type, both sides of the shell and repeated heartbeats.
	e := d.fields[0]
	d.fields = []*Entity{e}
	e.X, e.Y, e.Z = 0, 0, 0
	e.Livery = 10
	pos := func(k int, x float64) { e.Variant = k; standAt(p, x); z.atmosphere(1) }
	pos(mistSilver, 10.001)
	before := p.drive()
	normal := z.signature(&p.ship)
	pos(mistSilver, 10)
	pos(mistSilver, 5)
	if hot := p.drive(); hot.limit != 4*before.limit || hot.tau*2 != before.tau {
		t.Fatal("velocity area", before, hot)
	}
	pos(mistCyan, 3)
	if n := z.signature(&p.ship); n != 4*normal || p.drive() != before {
		t.Fatal("signature area", normal, n)
	}
	pos(mistAmber, 1)
	if ticks, n := reducedCycle(10, 40, p.weatherBand); ticks != 6 || n != 24 {
		t.Fatal("shield area")
	}
	e.Livery = 15
	pos(towerTrack, 14.98)
	if z.trackingFactor(&p.ship) != 1.8 {
		t.Fatal("narrow range")
	}
	e.Livery = 40
	pos(towerTrack, 39.9)
	if z.trackingFactor(&p.ship) != 1.6 {
		t.Fatal("wide range")
	}
	pos(towerMute, 34)
	if z.localWind(&p.ship).pulse != 12 {
		t.Fatal("distant pulse")
	}
	pos(towerMute, 40.1)
	if z.localWind(&p.ship).pulse != 0 {
		t.Fatal("outside range")
	}
}

func TestAbyssalAutonomousSuppression(t *testing.T) {
	w := New()
	justiceClock(w)
	p := launchSurvey(t, w, "resonant", 0)
	toPlanet(t, w, p)
	sounding(t, w, p, openLine(t, w, p, 0, 0), true)
	steps(w, 6)
	z := p.grid
	z.shelf.fields = []*Entity{{ID: "tower", Kind: "pylon", Livery: 40, Variant: towerMute}}
	p.rest()
	for i := 0; i < 40 && z.space.raid.Wave < 2; i++ {
		steps(w, 1)
	}
	r := z.space.raid
	if len(r.credit) != 0 || r.Remaining == 2 && r.Wave == 1 || len(z.space.finds) != 0 {
		t.Fatal("automatic field did not suppress nearby drones", r)
	}
}
