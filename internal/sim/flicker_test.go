package sim

import "testing"

func TestBlackoutClock(t *testing.T) {
	w, p, q, s, now := archiveHands(t, blackout)
	z := p.grid
	v := w.hub.stage(0, s.Way)
	r := sounding(t, w, p, Command{}, true).Room
	if r.Flare == nil || r.Flare.Deadline != 0 || len(r.Vaults) != 4 || v.Watch == 0 || v.Watch-*now <= responseWindow {
		t.Fatalf("premature alert %+v", r)
	}
	standAt(p, 0)
	standAt(q, 36)
	*now = v.Watch - responseWindow - 1
	steps(w, 5)
	if z.space.raid != nil {
		t.Fatal("early response")
	}
	*now++
	steps(w, 5)
	row := sounding(t, w, p, Command{}, true).Room
	if row.Flare.Deadline != v.Watch || row.Flare.Pin == "" || !z.held(p, "transferOrbit", *now) || z.held(q, "transferOrbit", *now) || z.space.raid == nil || !z.space.raid.transient {
		t.Fatalf("navigation masks %+v", row.Flare)
	}
	w = deckReload(t, w)
	p, q = w.registry[p.ID], w.registry[q.ID]
	z = p.grid
	steps(w, 5)
	if z.space.raid == nil || w.hub.stage(0, s.Way).Watch != v.Watch {
		t.Fatal("restarted clock")
	}
	*now = v.Watch - 1
	steps(w, 5)
	if len(sounding(t, w, p, Command{}, true).Room.Vaults) != 4 {
		t.Fatal("shortened grace")
	}
	e := z.crate(1)
	p.ship.X, p.ship.Y, p.ship.Z = e.X, e.Y, e.Z
	before, remote := p.Hull+p.Shield, q.Hull+q.Shield
	*now++
	sounding(t, w, p, Command{Mode: "decode", Slot: 1, Ref: s.ID}, false)
	steps(w, 5)
	r = sounding(t, w, p, Command{}, true).Room
	if r == nil || r.Flare.Lost != 4 || len(r.Vaults) != 0 || r.Caches != 0 || z.crate(0) != nil || z.riftBeacon != nil || p.Hull+p.Shield >= before || q.Hull+q.Shield < remote {
		t.Fatal("blast radius", r, p.Hull+p.Shield, before, q.Hull+q.Shield, remote)
	}
	*now += retreatDelay
	steps(w, 5)
	if z.space.raid != nil || z.held(p, "transferOrbit", *now) {
		t.Fatal("guards remained")
	}
	deckReload(t, w)
}
func TestBlackoutLocalFailure(t *testing.T) {
	w, p, q, s, now := archiveHands(t, blackout)
	z := p.grid
	e := z.crate(0)
	p.ship.X, p.ship.Y, p.ship.Z = e.X, e.Y, e.Z
	q.ship.X, q.ship.Y, q.ship.Z = e.X+10, e.Y, e.Z
	lockSurvey(t, w, p)
	sounding(t, w, p, Command{Mode: "decode", Ref: s.ID}, true)
	before, remote := p.Shield+p.Hull, q.Shield+q.Hull
	r := sounding(t, w, p, Command{Mode: "abort", Ref: s.ID}, true).Room
	if r.Flare.Lost != 1 || r.Caches != 14 || len(r.Vaults) != 3 || z.crate(0) != nil {
		t.Fatal("single container failure", r)
	}
	steps(w, 1)
	if p.Shield+p.Hull >= before || q.Hull+q.Shield != remote {
		t.Fatal("local hazard", p.Shield+p.Hull, before, q.Hull+q.Shield, remote)
	}
	deadline := w.hub.stage(0, s.Way).Watch
	*now = deadline - responseWindow
	steps(w, 5)
	credit := p.Credits
	for _, x := range z.space.raid.units {
		z.hitInvader(p, &x.Entity, 10000)
	}
	if z.space.raid != nil || p.Credits != credit || z.held(p, "transferOrbit", *now) {
		t.Fatal("retreat")
	}
	steps(w, 5)
	if z.space.raid != nil {
		t.Fatal("single response")
	}
	*now = deadline
	standAt(p, 0)
	standAt(q, 0)
	steps(w, 5)
	if w.hub.stage(0, s.Way).Caches != 0 {
		t.Fatal("deadline canceled by elimination")
	}
}
