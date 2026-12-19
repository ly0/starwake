package sim

import (
	"math"
	"testing"
)

func TestComplexEntranceAndBookmarks(t *testing.T) {
	w := New()
	now := justiceClock(w)
	a := launchSurvey(t, w, "walker", 0)
	b := launchSurvey(t, w, "runner", 0)
	s := w.hub.createSite(0, compound, 1, *now)
	w.hub.setSite(s)
	way := s.Way
	f := pinCommand(t, w, a, "create", locationRequest{Name: "轨道手册", Shared: true}, true).Selected
	set := func() locationRequest { return locationRequest{Folder: f, Revision: w.hub.Folders[f].Rev} }
	r := set()
	r.Owner = b.ID
	r.Level = viewMarks
	pinCommand(t, w, a, "grant", r, true)
	pinCommand(t, w, b, "connect", set(), true)
	w.shiftRealm(a, mouth{0, way + 1}, 124)
	r = set()
	r.Name = "一层"
	entry := pinCommand(t, w, a, "here", r, true).Entries[0]
	cmd := markCmd(b, f, entry)
	cmd.RangeKM = 70
	w.Command(b.ID, cmd)
	if b.Action == "spool" {
		t.Fatal("unpublished")
	}
	*now += 120
	for _, km := range []int{-1, 101} {
		bad := cmd
		bad.RangeKM = km
		w.Command(b.ID, bad)
		if b.Action == "spool" {
			t.Fatal("invalid landing", km)
		}
	}
	w.Command(b.ID, cmd)
	if b.Fix != nil || b.voyage.To != way || b.OrbitKM != 70 {
		t.Fatalf("bad redirected landing %d %d %v %v", b.voyage.To, b.OrbitKM, b.Fix, b.notices)
	}
	finishAtExit(t, w, b, way)
	if d := b.position().length(); math.Abs(d-70) > .02 {
		t.Fatal("redirect did not honor entry distance", d)
	}
	w.Command(b.ID, markCmd(b, f, entry))
	if b.Action != "idle" {
		t.Fatal("entered from gate without clearance", b.Action)
	}
	if b.grid.departSignal(b, way+1, 0) || b.grid.pathAllowed(b, way+1) || a.grid.pathAllowed(a, way) || a.grid.pathAllowed(a, way+2) {
		t.Fatal("in-complex warp")
	}
	outside := w.hub.lanes(0, *now)[0].Ends[0]
	if !a.grid.departSignal(a, outside.Way, 10) {
		t.Fatal("unable to leave")
	}
	finishReach(t, w, a, outside.Way)
	// A mark in the gate grid must target the entrance reference, even
	// if its stored coordinates are hundreds of kilometres off axis.
	m := bookmark{ID: 0, Orbit: way, Name: "轨道背侧", X: -165, Y: 7}
	a.Markers = []bookmark{m}
	order := backToMark(m, 0, outside.Way)
	order.RangeKM = 30
	w.Command(a.ID, order)
	if a.Fix != nil || a.voyage.To != way || a.OrbitKM != 30 {
		t.Fatal("private entrance", a.voyage)
	}
	finishReach(t, w, a, way)
	standAt(a, 160)
	w.Command(a.ID, slipToMark(m, 0, way))
	if a.Action != "idle" {
		t.Fatal("local warp escaped the field", a.Action)
	}
	w.Command(a.ID, backToMark(m, 0, way))
	if a.Action != "move" {
		t.Fatal("ordinary thrust should work", a.Action)
	}
}
func TestComplexProbeAtEntrance(t *testing.T) {
	w := New()
	clock := justiceClock(w)
	a := slotPilot(t, w, "finder", 0, 0)
	provideTrace(t, w, a)
	q := join(t, w, "wanderer", 0)
	f := w.hub.createSite(0, compound, 1, *clock)
	w.hub.setSite(f)
	w.shiftRealm(q, mouth{0, f.Way}, 155)
	rows := overShips(t, w, a, surveyPad(q, 0), clock)
	if len(rows) != 1 || !rows[0].Entrance || !rows[0].Known {
		t.Fatal("misleading trace", rows)
	}
	sounding(t, w, a, Command{Mode: "warp", Target: rows[0].Code, RangeKM: 50}, true)
	if a.Fix != nil || a.voyage.To != f.Way || a.OrbitKM != 50 {
		t.Fatal("trace did not stop at gate")
	}
	finishAtExit(t, w, a, f.Way)
	if d := a.position().length(); math.Abs(d-50) > .02 {
		t.Fatal("stand off", d)
	}
}
