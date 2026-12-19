package sim

import (
	"encoding/json"
	"math"
	"testing"
)

func leaveAt(p *pilot) Command {
	return Command{Op: "leaveShip", Mode: "hangar", Item: p.Active, Value: p.loaded(), Origin: p.berth() + 1, Ref: p.Citadel}
}
func TestCapsuleTitanReturn(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "harborlight", 1, 0)
	x := openHaven(t, w, p)
	const titan = 192
	p.deliverHull(titan)
	w.Command(p.ID, Command{Op: "board", Item: titan})
	if p.Active != titan {
		t.Fatal(p.notices)
	}
	outfit := p.Equipment
	w.Command(p.ID, Command{Op: "undock"})
	w.Command(p.ID, Command{Op: "dock", Mode: "port", Origin: 2, Item: p.grid.info.Orbit})
	if p.Docked || p.Action != "idle" {
		t.Fatal("station accepted titan")
	}
	orderCitadel(w, p, x)
	untilMoored(t, w, p, x)
	port := p.berth()
	leave := leaveAt(p)
	stale := leave
	stale.Item = 0
	w.Command(p.ID, stale)
	if p.inCapsule() {
		t.Fatal("stale ship")
	}
	stale = leave
	stale.Ref = 0
	w.Command(p.ID, stale)
	if p.inCapsule() {
		t.Fatal("stale citadel")
	}
	p.Cargo = 10
	w.Command(p.ID, leave)
	if p.inCapsule() || p.Cargo != 10 {
		t.Fatal("cargo escaped")
	}
	p.Cargo = 0
	credits := p.Credits
	w.Command(p.ID, leave)
	if !p.inCapsule() || !p.Docked || p.Berths[titan] != port+1 || p.Quays[titan] != x.ID || p.Berths[0] != 2 || p.LastShip != titan+1 || p.Equipment != outfit {
		t.Fatal("parking", p.Active, p.notices)
	}
	w.Command(p.ID, Command{Op: "undock"})
	if !p.Docked {
		t.Fatal("bypassed transfer")
	}
	check := func() {
		t.Helper()
		if !p.inCapsule() || p.ship.Class != capsuleClass || p.Class != capsuleClass || p.MaxSpeed != 150 || p.Capacity != 0 || p.stats.Equipment != nil || p.reachBase != 0 || p.stats.Receiver.Signature != 25 || p.stats.Drive.Mass != 32000 || math.Abs(p.drive().tau-.064) > 1e-7 || p.condition().Max != (healthBands{63, 156, 150}) {
			t.Fatal("capsule", p.Class, p.stats, p.condition())
		}
		if p.Equipment != outfit || p.Credits != credits || p.Berths[0] != 2 || p.Berths[titan] != port+1 || p.Quays[titan] != x.ID {
			t.Fatal("assets moved", p.Active, p.notices)
		}
	}
	check()
	w = checkpointPress(t, w, now)
	p = w.registry[p.ID]
	check()
	*now += 10
	w.Command(p.ID, Command{Op: "undock"})
	if p.Docked {
		t.Fatal("launch", p.notices)
	}
	for i := 0; i < 12; i++ {
		w.Tick(func(string, []byte) {})
	}
	check()
	w = checkpointPress(t, w, now)
	p = w.registry[p.ID]
	check()
	for _, op := range []string{"attack", "lock", "mine", "boost", "repair", "activate", "scanPulse", "cycle", "leaveShip", "battery", "air"} {
		w.Command(p.ID, Command{Op: op, Target: "port"})
		w.Tick(nil)
		if p.Action != "idle" || p.Fire != "" || p.BoostTicks != 0 || p.Energy != 100 || !p.inCapsule() {
			t.Fatal(op, p.Action, p.notices)
		}
	}
	w.Command(p.ID, Command{Op: "dock", Mode: "port", Origin: 2, Item: p.grid.info.Orbit})
	for i := 0; i < 5000 && !p.Docked; i++ {
		w.Tick(nil)
	}
	if !p.Docked || p.Citadel != 0 || p.berth() != 1 {
		t.Fatal("normal station", p.Action, p.notices, p.berth())
	}
	check()
	w.Command(p.ID, Command{Op: "board", Item: titan})
	check()
	w = checkpointPress(t, w, now)
	p = w.registry[p.ID]
	check()
	*now += 11
	w.Command(p.ID, Command{Op: "undock"})
	orderCitadel(w, p, x)
	untilMoored(t, w, p, x)
	check()
	*now += 11
	w.Command(p.ID, Command{Op: "board", Item: titan})
	if !p.Docked || p.Active != titan || p.Citadel != x.ID || p.Berths[titan] != 0 || p.Quays[titan] != 0 || p.LastShip != 0 || p.Equipment != outfit || p.Credits != credits || p.Berths[0] != 2 {
		t.Fatal("receipt", p.Active, p.LastShip, p.notices)
	}
	w = checkpointPress(t, w, now)
	p = w.registry[p.ID]
	if p.Active != titan || p.Equipment != outfit || !p.here(titan) || p.here(0) {
		t.Fatal("final checkpoint")
	}
}

func TestCapsuleStarterAndSave(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "dawn", 0, 0)
	before := p.Equipment
	w.Command(p.ID, leaveAt(p))
	if !p.inCapsule() || p.Berths[0] != 1 || p.LastShip != 1 {
		t.Fatal("starter not parked", p.notices)
	}
	payload := w.Save(p.ID)
	var data struct {
		Career struct{ Equipment struct{ Ships []string } }
	}
	if json.Unmarshal(payload, &data) != nil || len(data.Career.Equipment.Ships) != hullCount {
		t.Fatal("capsule was serialized as a ship")
	}
	*now += 10
	w.Command(p.ID, Command{Op: "board", Item: 0})
	if p.Active != 0 || p.Berths[0] != 0 || p.Equipment != before {
		t.Fatal("cannot recover starter")
	}
}

func TestCapsuleRemoteSweep(t *testing.T) {
	w := New()
	now := justiceClock(w)
	eye := join(t, w, "listener", 0)
	gate := gateGrid(0, 16)
	p := ringPilot(t, w, 0, 16, "lone", "s3")
	q := ringPilot(t, w, 0, 16, "capital", "s3")
	q.deliverHull(192)
	q.parkHull(q.Class, 192)
	q.Active = 192
	q.setStats()
	q.restore()
	unpilot(t, w, p)
	probe := beamAt(0, 0, gate, 3600, 12)
	r := readBeam(t, w, eye, probe)
	if r.Problem != "" || len(r.Crews) != 2 || r.Crews[0] != (sweepCount{Class: 192, Local: 1}) || r.Crews[1] != (sweepCount{Class: capsuleClass, Local: 1}) {
		t.Fatal("two distant pilots, not three", r.Crews, r.Problem)
	}
	*now += 11
	w.Command(p.ID, Command{Op: "lightRun", Mode: "start", Item: gate, Slot: capsuleClass})
	w.Command(p.ID, Command{Op: "joinTrial"})
	if p.practice != nil || p.run != nil {
		t.Fatal("racing a capsule")
	}
}
