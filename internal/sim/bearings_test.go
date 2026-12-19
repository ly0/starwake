package sim

import (
	"math"
	"slices"
	"testing"
)

func coneAt(p *pilot, angle int) Command {
	return Command{Op: "sweep", Origin: p.sector + 1, Item: p.grid.info.Orbit, Mode: "cone", X: 1, Slot: angle, RangeKM: contactRange, Ref: 820}
}
func signals(r sweepReport, kind string) int {
	count := 0
	for _, g := range r.Groups {
		if g.Kind == kind {
			count += g.Count
		}
	}
	return count
}
func TestBearingLocal(t *testing.T) {
	w := New()
	justiceClock(w)
	p := join(t, w, "lens", 0)
	u := join(t, w, "PrivatePilot", 0)
	p.ship.X, p.ship.Y, p.ship.Z = 0, 0, 0
	standAt(u, 12)
	cmd := coneAt(p, 50)
	cmd.RangeKM = 12
	r := readBeam(t, w, p, cmd)
	if !r.Cone || r.Wait != 2000 || r.Problem != "" || signals(r, "ship") != 1 || len(r.Crews) != 0 || len(r.Beacons) != 0 || len(r.Traffic) != 0 {
		t.Fatalf("%+v", r)
	}
	if got := readBeam(t, w, p, cmd); got.Wait != 1800 || got.Problem == "" || len(got.Groups) != 0 {
		t.Fatal(got)
	}
	steps(w, 8)
	cmd.X = -1
	if got := readBeam(t, w, p, cmd); got.Problem != "" || len(got.Groups) != 0 {
		t.Fatal("wrong side", got)
	}
	steps(w, 9)
	cmd.Slot = 3600
	cmd.RangeKM = 10
	if got := readBeam(t, w, p, cmd); got.Problem != "" || len(got.Groups) != 0 {
		t.Fatal("out of range", got)
	}
	steps(w, 9)
	for _, k := range []int{-1, 0, 1, 45, 60, 301, 1801, 3601, math.MaxInt} {
		cmd.Slot = k
		if r := readBeam(t, w, p, cmd); r.Problem == "" || len(r.Groups) != 0 {
			t.Fatal(k, r)
		}
	}
	cmd.Slot, cmd.RangeKM = 3600, contactRange+1
	if got := readBeam(t, w, p, cmd); got.Problem == "" {
		t.Fatal("over maximum")
	}
	cmd.RangeKM = contactRange
	u.grid.dock(u)
	if got := readBeam(t, w, p, cmd); got.Problem != "" || signals(got, "ship") != 0 || signals(got, "gate") == 0 {
		t.Fatal(got)
	}

}
func TestBearingRealm(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := launchSurvey(t, w, "lens", 0)
	q := launchSurvey(t, w, "PrivatePilot", 0)
	dest := w.hub.lanes(0, *now)[0].Ends[1]
	if dest.Realm < SectorCount {
		t.Fatal("not in night")
	}
	w.shiftRealm(p, dest, 4)
	w.shiftRealm(q, dest, 7)
	join(t, w, "PrivatePilotHome", p.sector)
	standAt(p, 2)
	standAt(q, 3)
	cmd := coneAt(p, 3600)
	x := echoPosition(dest.Realm, dest.Way)
	pulse := Command{Mode: "pulse", Work: &workRequest{Slot: 2, Mode: "focus", X: x[0], Y: x[1], Z: x[2]}}
	sounding(t, w, q, pulse, true)
	sounding(t, w, p, pulse, true)
	got := readBeam(t, w, p, cmd)
	if got.Problem != "" || signals(got, "ship") != 1 || signals(got, "gate") != 0 || signals(got, "probe") != 8 || len(got.Groups) != 2 {
		t.Fatalf("wrong realm, %+v", got)
	}
	steps(w, 9)
	sounding(t, w, q, Command{Mode: "recall"}, true)
	r := readBeam(t, w, p, cmd)
	if !slices.Equal(r.Groups, []signalGroup{{"ship", codex.Hulls[q.Active].Name, 1}}) {
		t.Fatal("recall", r)
	}
	*now += int64(product(7065).n("flightMs") / 1000)
	if m := sounding(t, w, p, Command{}, true); m.Expires != 0 || p.survey != nil {
		t.Fatal("expiry")
	}
}
