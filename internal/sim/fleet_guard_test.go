package sim

import (
	"encoding/json"
	"slices"
	"sync"
	"testing"
)

func TestWatchLayers(t *testing.T) {
	for _, test := range []struct{ hp, max, percent int }{
		{0, 0, 0}, {0, 50, 0}, {1, 500000, 1}, {499999, 500000, 99}, {500000, 500000, 100},
		{1, 3, 33}, {2, 3, 67}, {1, 8, 13}, {-2, 60, 0}, {110, 100, 100},
	} {
		if n := integrityPercent(test.hp, test.max); int(n) != test.percent {
			t.Fatalf("%d of %d = %d", test.hp, test.max, n)
		}
	}
	w, p, _ := systemHull(t, 180)
	mountSystem(t, w, p, 0, 7621)
	supplyShip(t, p, 7689, 250)
	systemsAway(t, w, p, -10, 60)
	q := systemsMate(t, w, p, "patient", 156, 12)
	ids := []string{p.ID, q.ID, "nobody"}
	r := w.FleetReadings(ids)
	if len(r) != 2 || !r[q.ID].VisibleTo(r[p.ID]) || r[q.ID].VisibleTo(r["nobody"]) || !r[q.ID].CanRequest() {
		t.Fatal("wrong grid", r)
	}
	start := r[p.ID].Flight()
	fireDevice(t, w, p, launchDevice(p, 0))
	q.Shield = 1
	q.Hull = q.MaxHull - 2
	q.Breach = 1
	r = w.FleetReadings(ids)
	if r[p.ID].CanRequest() || r[p.ID].Flight() != start || !r[q.ID].VisibleTo(r[p.ID]) || r[q.ID].Bands != [3]uint8{1, 99, 99} {
		t.Fatal("in triage", r)
	}
	b, _ := json.Marshal(r[q.ID])
	var wire map[string]any
	if json.Unmarshal(b, &wire) != nil || len(wire) != 3 || wire["id"] != q.ID || wire["hull"] != float64(q.Class) || wire["bands"] == nil {
		t.Fatalf("watch discloses private flight data %s", b)
	}
	q.mend(armorBand, 1)
	r = w.FleetReadings(ids)
	if r[q.ID].Bands != [3]uint8{1, 100, 99} || p.contactFor(q.ID) != nil || q.contactFor(p.ID) != nil {
		t.Fatal("repairs or watch created a lock or welded the frame", r)
	}
	q.Tether.Active = true
	r = w.FleetReadings(ids)
	if !r[q.ID].VisibleTo(r[p.ID]) || r[q.ID].CanRequest() {
		t.Fatal("tether changed visibility", r)
	}
	q.Tether.Active = false
	for _, field := range []string{"dock", "slip", "cloak", "dead"} {
		docked, action, device, hull := q.Docked, q.Action, q.Optics.Device, q.Hull
		switch field {
		case "dock":
			q.Docked = true
		case "slip":
			q.Action = "slip"
		case "cloak":
			q.Optics.Device = 1
		case "dead":
			q.Hull = 0
		}
		r = w.FleetReadings(ids)
		if len(r) != 1 || r[q.ID].ID != "" || r[p.ID].VisibleTo(r[q.ID]) || r[q.ID].CanRequest() {
			t.Fatal(field, r)
		}
		q.Docked, q.Action, q.Optics.Device, q.Hull = docked, action, device, hull
	}
}

func TestWatchGrid(t *testing.T) {
	w := New()
	p, q, far := join(t, w, "lookout", 0), join(t, w, "medic", 0), join(t, w, "away", 16)
	ids := []string{"nobody", p.ID, q.ID, far.ID}
	before := w.FleetReadings(ids)
	if !before[p.ID].VisibleTo(before[q.ID]) || before[far.ID].VisibleTo(before[q.ID]) || w.FleetReadings(slices.Repeat(ids, FleetLimit)) != nil {
		t.Fatal(before)
	}
	gate := gateGrid(0, 16)
	w.Command(p.ID, Command{Op: "arrivalOrbit", Origin: 1, Value: gate, Lane: laneAbove, RangeKM: 14})
	steps(w, spoolTicks)
	if r := w.FleetReadings(ids); r[p.ID].ID != "" || r[q.ID].VisibleTo(r[p.ID]) {
		t.Fatal("crossing", r)
	}
	steps(w, flightTime(0, 0, gate))
	if r := w.FleetReadings(ids); r[p.ID].ID == "" || r[q.ID].VisibleTo(r[p.ID]) || r[p.ID].Flight() == before[p.ID].Flight() {
		t.Fatal("at gate", r)
	}
}

func TestWatchConcurrent(t *testing.T) {
	w := New()
	join(t, w, "p", 0)
	join(t, w, "q", 0)
	var wg sync.WaitGroup
	for range 3 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for range 150 {
				r := w.FleetReadings([]string{"p", "q"})
				if len(r) > 2 || r["q"].ID != "q" {
					t.Errorf("readings %v", r)
					return
				}
			}
		}()
	}
	for range 12 {
		w.Command("p", Command{Op: "stop"})
		w.Tick(nil)
		state := w.Leave("p")
		if err := w.Join("p", "p", -1, state); err != nil {
			t.Fatal(err)
		}
	}
	wg.Wait()
}

// Verify the public event, resource accounting and all rejection paths
// using the real ship module. A charge cannot pay out as repaired HP.
func TestWatchChargeTransfer(t *testing.T) {
	w, p, _ := systemHull(t, 180)
	mountSystem(t, w, p, 0, 7642)
	systemsAway(t, w, p, -10, 60)
	q := systemsMate(t, w, p, "receiver", 156, 12)
	z := p.grid
	c := launchDevice(p, 0)
	c.Target = q.ID
	c.Mode = z.assistanceRisk(p, q, w.now())
	sent := func() []Impact {
		var out []Impact
		for _, e := range z.effects {
			if e.Effect == "supply" {
				out = append(out, e)
			}
		}
		return out
	}
	q.Energy = 10
	w.Command(p.ID, c)
	if q.Energy != 10 || len(sent()) != 0 {
		t.Fatal("early transfer")
	}
	targetDevice(t, w, p, &q.ship)
	q.Energy = 100
	w.Command(p.ID, c)
	if len(sent()) != 0 {
		t.Fatal("full capacitor")
	}
	q.Energy = 99
	src, dst := p.Energy, q.condition()
	x := fireDevice(t, w, p, c)
	if len(sent()) != 1 || q.Energy != 100 || q.condition() != dst || p.Energy >= src || p.battle != nil || q.battle != nil {
		t.Fatal("transfer accounting", p.Energy, q.Energy, sent(), p.battle, q.battle)
	}
	fx := sent()[0]
	if fx.Amount != 0 || fx.Parts.sum() != 0 || fx.Source != p.ID || fx.Victim != q.ID || fx.Burst != nil {
		t.Fatal("effect contains nonvisual state", fx)
	}
	if x.Repeat {
		t.Fatal("unexpected repeat")
	}
	steps(w, 6)
	if len(sent()) != 0 {
		t.Fatal("pulse retained")
	}
}
