package sim

import (
	"encoding/json"
	"fmt"
	"math"
	"testing"
)

// Two different sequences with identical pilot phases. All of them
// would previously have occupied the exact same point on arrival.
func receptionName(n int) string {
	id := "line"
	for j := 0; j < 8; j++ {
		if n&(1<<j) != 0 {
			id += "Aa"
		} else {
			id += "BB"
		}
	}
	return id
}

func crowdGate(t *testing.T, w *World, n int) []*pilot {
	t.Helper()
	players := make([]*pilot, n)
	for i := range players {
		id := receptionName(i)
		if pilotPhase(id) != pilotPhase(receptionName(0)) {
			t.Fatal("test data")
		}
		v := profile{Version: 1, Sector: 0, Orbit: gateGrid(0, 16), X: gateX + 1.9, Y: gateY, Level: 1, Hull: 100, Energy: 100, Shield: 100}
		if err := w.JoinSession(id, id, 0, v.encode(), "s3"); err != nil {
			t.Fatal(err)
		}
		p := w.registry[id]
		players[i] = p
		w.Command(id, Command{Op: "jump", Value: 16})
	}
	w.Tick(nil)
	for i, p := range players {
		if p.sector != 16 || p.grid.info.Orbit != gateGrid(16, 0) || p.entry.Steps != arrivalTicks {
			t.Fatalf("pilot %d at %d/%d after crossing: %+v", i, p.sector, p.grid.info.Orbit, p.entry)
		}
	}
	return players
}

func checkSurface(t *testing.T, gate *Entity, visitors []*Entity) {
	t.Helper()
	least := math.Inf(1)
	hi, lo := 0., 0.
	for i, e := range visitors {
		if d := distance(e, gate); math.Abs(d-gateArrivalKM) > 1e-8 {
			t.Fatalf("receiver radius %s %g", e.ID, d)
		}
		hi = max(hi, e.Z)
		lo = min(lo, e.Z)
		for _, other := range visitors[:i] {
			least = min(least, distance(e, other))
		}
	}
	if least < receivingGap {
		t.Fatalf("receiver overlap %.9f", least)
	}
	if hi <= 0 || lo >= 0 {
		t.Fatalf("planar %f..%f", lo, hi)
	}
	t.Logf("%d arrivals. closest centres %.6f km, Z %.3f..%.3f km", len(visitors), least, lo, hi)
}

func TestReceiverSimultaneous(t *testing.T) {
	w := New()
	w.now = func() int64 { return 903333 }
	crowd := crowdGate(t, w, SectorLimit)
	z := crowd[0].grid
	var arrivals []*Entity
	pads := make(map[int]bool)
	for _, p := range crowd {
		arrivals = append(arrivals, &p.ship)
		if p.entry.Pad == 0 || pads[p.entry.Pad] || p.entry.RimM != z.gate.RimM {
			t.Fatal("invalid private receiver assignment", p.entry)
		}
		pads[p.entry.Pad] = true
		if p.face.vector().dot(separationVector(&z.gate, &p.ship).direction()) < .99999 {
			t.Fatal("invalid heading", p.ID, p.face)
		}
	}
	if len(pads) != SectorLimit {
		t.Fatal("insufficient capacity", len(pads))
	}
	checkSurface(t, &z.gate, arrivals)
	// Check all 128 saved points and their original deadlines, in reverse order.
	snapshot, _ := w.Checkpoint()
	next := New()
	next.now = func() int64 { return 903334 }
	for i := len(crowd) - 1; i >= 0; i-- {
		old := crowd[i]
		if err := next.Join(old.ID, old.ID, 0, snapshot[old.ID]); err != nil {
			t.Fatal(i, err)
		}
		q := next.registry[old.ID]
		if q.entry.Pad != old.entry.Pad || distance(&q.ship, &old.ship) > 1e-9 || q.entry.Steps != arrivalTicks-5 || q.entry.Until != old.entry.Until {
			t.Fatal("berth lost on restore", i, q.entry, old.entry)
		}
	}
}
func TestReceiverOccupiedRestore(t *testing.T) {
	w := New()
	now := int64(31000)
	w.now = func() int64 { return now }
	p := crowdGate(t, w, 1)[0]
	saved := w.Leave(p.ID)
	now += 3
	other := crowdGate(t, w, 1)[0]
	// Recreate an occupied original even though new passages reroll.
	other.ship.X, other.ship.Y, other.ship.Z = p.ship.X, p.ship.Y, p.ship.Z
	other.entry.Pad = p.entry.Pad
	id := receptionName(7)
	if err := w.Join(id, id, 0, saved); err != nil {
		t.Fatal(err)
	}
	q := w.registry[id]
	if q.entry.Pad <= 0 || q.entry.Pad == p.entry.Pad || q.entry.Until != p.entry.Until || q.entry.Steps != arrivalTicks-15 || distance(&other.ship, &q.ship) < receivingGap {
		t.Fatal("occupied slot", q.entry)
	}
	latest := w.Leave(q.ID)
	var state profile
	if err := json.Unmarshal(latest, &state); err != nil {
		t.Fatal(err)
	}
	for _, change := range []func(*profile){
		func(v *profile) { v.Entry.Pad = 0 },
		func(v *profile) { v.Entry.Pad = -1 },
		func(v *profile) { v.Entry.Pad = len(receivingOffsets) + 1 },
		func(v *profile) { v.Z += .3 },
	} {
		v := state
		change(&v)
		if w.Join(id, id, 0, v.encode()) == nil {
			t.Fatal("invalid saved position", v.Entry)
		}
	}
}

func TestReceiverWithLaunches(t *testing.T) {
	w := New()
	ps := crowdGate(t, w, SectorLimit)
	z := ps[0].grid
	var group []*Entity
	for i, p := range ps {
		b := &pilotBoat{Entity: Entity{ID: fmt.Sprintf("lb%d", i), Kind: "trader", Variant: launchVariant}}
		z.berthLaunch(p, b)
		z.objects[b.ID] = &b.Entity
		group = append(group, &p.ship, &b.Entity)
	}
	checkSurface(t, &z.gate, group)
}
func TestReceiverLattice(t *testing.T) {
	least := math.Inf(1)
	for i, q := range receivingOffsets {
		if math.Abs(q.length()-12) > 1e-9 {
			t.Fatal(i)
		}
		for _, r := range receivingOffsets[:i] {
			d := q.sub(r)
			least = min(least, d.dot(d))
		}
	}
	if math.Sqrt(least) < receivingGap {
		t.Fatal(least)
	}
	t.Log(len(receivingOffsets), "possible points; minimum chord (km)", math.Sqrt(least))
}
