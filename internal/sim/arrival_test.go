package sim

import (
	"bytes"
	"encoding/json"
	"math"
	"testing"
)

// Use a real paired gate. No test-side flag is necessary.
func freshlyArrived(t *testing.T, w *World, id string) *pilot {
	t.Helper()
	p := join(t, w, id, 0)
	w.Command(p.ID, Command{Op: "jump", Value: 1})
	for n := 0; n < 140 && p.sector != 1; n++ {
		w.Tick(nil)
	}
	if p.sector != 1 || p.entry.Steps != arrivalTicks || math.Abs(distance(&p.ship, p.grid.gateFor(0))-gateArrivalKM) > 1e-8 {
		t.Fatalf("unexpected arrival in %d (%+v)", p.sector, p.entry)
	}
	return p
}

func atExit(t *testing.T, w *World, z *sector, name, format string) *pilot {
	t.Helper()
	data := profile{Version: 1, Sector: z.info.ID, Orbit: z.info.Orbit, Level: 1, Hull: 150, Energy: 100, Shield: 100}
	if err := w.JoinSession(name, name, z.info.ID, data.encode(), format); err != nil {
		t.Fatal(err)
	}
	return w.registry[name]
}
func TestArrivalClockAndPvP(t *testing.T) {
	w := New()
	w.now = func() int64 { return 58000 }
	p := freshlyArrived(t, w, "arriver")
	z := p.grid
	q := atExit(t, w, z, "local", "")
	q.ship.X, q.ship.Y = p.ship.X+1, p.ship.Y+1
	w.Command(q.ID, Command{Op: "attack", Target: p.ID})
	w.Command(q.ID, Command{Op: "cycle", Target: p.ID})
	if q.Fire != "" || q.Action != "idle" || z.canAttack(q, &p.ship) {
		t.Fatal("receiver selected as combat target")
	}
	// The outbound pirate may have hit us en route. A gate must neither
	// heal damage from the previous grid nor admit new damage immediately.
	startShield, startHull := p.Shield, p.Hull
	z.hitPilot(p, 20, &z.crew[0].Entity)
	if p.Shield != startShield || p.Hull != startHull {
		t.Fatal("damage through receiver")
	}
	p.Hull, p.Shield = p.MaxHull, p.MaxShield
	data := []Command{{Op: "stop"}, {Op: "mission"}, {Op: "cease"}, {Op: "scanUnknown"}, {Op: "attack", Target: "absent"}, {Op: "activate", Item: 10}, {Op: "repair"}, {Op: "jump", Value: 4000}, {Op: "move", X: localLimitKM + 1}, {Op: "transferOrbit", Origin: 1, Value: 2}}
	for _, c := range data {
		w.Command(p.ID, c)
		if !p.receiving() {
			t.Fatalf("passive or rejected command %s cancelled arrival", c.Op)
		}
	}
	steps(w, arrivalTicks-1)
	if p.entry.Steps != 1 || p.Shield != p.MaxShield || p.Hull != p.MaxHull {
		t.Fatal("premature exposure", p.entry)
	}
	w.Tick(nil)
	if p.receiving() {
		t.Fatal("receiver outlived tick budget")
	}
	before := p.Shield
	z.hitPilot(p, 40, &z.crew[0].Entity)
	if p.Shield >= before {
		t.Fatal("no damage after timeout")
	}
}
func TestArrivalFlightEndsGrace(t *testing.T) {
	w := New()
	w.now = func() int64 { return 58000 }
	p := freshlyArrived(t, w, "inbound")
	z := p.grid
	q := atExit(t, w, z, "other", "")
	q.ship.X, q.ship.Y = p.ship.X+1, p.ship.Y+1
	pristine := w.Leave(p.ID)
	for _, c := range []Command{{Op: "boost"}, {Op: "activate", Item: 2}, {Op: "scan"}, {Op: "approach", Target: z.gate.ID}, {Op: "move", X: 3}, {Op: "cycle", Target: q.ID}, {Op: "attack", Target: q.ID}, {Op: "lock", Target: q.ID, Item: z.info.Orbit, Origin: z.info.ID + 1}, {Op: "jump", Value: 0}, {Op: "dock"}, {Op: "transferOrbit", Origin: 2, Item: z.info.Orbit, Value: 1}} {
		if err := w.Join(p.ID, p.ID, 0, pristine); err != nil {
			t.Fatal(err)
		}
		p = w.registry[p.ID]
		p.stats.Abilities |= 4
		if !p.receiving() {
			t.Fatal("no grace")
		}
		if c.Op == "lock" {
			bad := c
			bad.Target = "missing"
			w.Command(p.ID, bad)
			w.Command(p.ID, Command{Op: "unlock", Target: q.ID, Item: c.Item, Origin: c.Origin})
			if !p.receiving() || p.contactFor(q.ID) != nil {
				t.Fatal("rejected scan or channel release lifted protection")
			}
		}
		if c.Op == "cycle" || c.Op == "attack" {
			w.Command(p.ID, c)
			if !p.receiving() || p.Sensors.Fire != "" || p.Law != (justice{}) {
				t.Fatal("refused action lifted protection")
			}
			c.Mode, c.Origin, c.Item = "suspect", p.sector+1, z.info.Orbit
			w.Command(p.ID, c)
			if !p.receiving() || p.Sensors.Fire != "" || p.Law != (justice{}) {
				t.Fatal("blocked action lifted protection")
			}
			setSafetyForTest(t, p, safetyPartial)
			if !p.receiving() {
				t.Fatal("changing preference lifted protection")
			}
		}
		w.Command(p.ID, c)
		if p.receiving() || !z.canAttack(q, &p.ship) {
			t.Fatalf("%s kept arrival (%v)", c.Op, p.notices)
		}
		w.Leave(p.ID)
	}
}
func TestArrivalOfflineDeadlineAndStream(t *testing.T) {
	w := New()
	var stamp int64 = 59000
	w.now = func() int64 { return stamp }
	p := freshlyArrived(t, w, "returning")
	steps(w, 34)
	raw := w.Leave(p.ID)
	restore := func() {
		t.Helper()
		if err := w.Join(p.ID, p.ID, 0, raw); err != nil {
			t.Fatal(err)
		}
		p = w.registry[p.ID]
	}
	restore()
	if p.entry.Steps != arrivalTicks-34 {
		t.Fatal("reconnect reset countdown")
	}
	raw = w.Leave(p.ID)
	stamp += arrivalSeconds - 2
	restore()
	if p.entry.Steps != 10 {
		t.Fatal("offline clock was ignored")
	}
	atExit(t, w, p.grid, "viewer", "s3")
	var plain, compact bool
	w.Tick(func(id string, b []byte) {
		if IsStreamFrame(b) && id == "viewer" {
			compact = !bytes.Contains(b, []byte(`"reception"`))
			return
		}
		if id == p.ID {
			var scene Scene
			if json.Unmarshal(b, &scene) == nil && scene.Type == "scene" {
				plain = scene.Reception[p.ID] == 9
			}
		}
	})
	if !plain || !compact {
		t.Fatalf("expected private JSON and filtered S3 observer, got %t %t", plain, compact)
	}
	raw = w.Leave(p.ID)
	stamp += 2
	restore()
	if p.receiving() {
		t.Fatal("offline gate protection renewed")
	}
	w.Leave(p.ID)
	var s profile
	if err := json.Unmarshal(raw, &s); err != nil {
		t.Fatal(err)
	}
	for _, change := range []func(*profile){
		func(v *profile) { v.Entry.Steps = arrivalTicks + 1 },
		func(v *profile) { v.X += 4 },
		func(v *profile) { v.Docked = true },
	} {
		v := s
		change(&v)
		if w.Join(p.ID, p.ID, 0, v.encode()) == nil {
			t.Fatal("invalid entry accepted")
		}
	}
}
