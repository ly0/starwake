package sim

import (
	"encoding/json"
	"math"
	"slices"
	"strings"
	"testing"
)

func TestOldGateReceptionRestores(t *testing.T) {
	w := New()
	stamp := int64(8000)
	w.now = func() int64 { return stamp }
	// Published pre-separation starmap. The former local Perch, Ember and
	// Zephyr lanes, plus four real remote berths in the same system.
	for k, pad := range []struct {
		old  int
		x, y float64
		to   int
	}{
		{0, -11.1, 21.45, 1}, {0, -7.1, 26.1, 64}, {0, -18.85, 20.30, 16},
		{18, -7.1, 26.1, 224}, {12, -7.1, 26.1, 128}, {20, -7.1, 26.1, 80}, {5, -7.1, 26.1, 48},
	} {
		old := profile{Version: 1, Sector: 0, Orbit: pad.old, X: pad.x + 1.92, Y: pad.y - .56, Level: 1, Hull: 95, Cargo: 11, Credits: 17033, Entry: reception{Steps: 42, Until: stamp + 7}}
		if err := w.Join("archived", "旧航线", 0, old.encode()); err != nil {
			t.Fatal(k, err)
		}
		p := w.registry["archived"]
		if p.Credits != 17033 || p.Cargo != 11 || p.Hull != 95 || p.entry.Steps != 35 || p.entry.Until != old.Entry.Until || p.grid.gateFor(pad.to) == nil || p.entry.RimM != 0 || math.Abs(centerDistance(&p.ship, &p.grid.gate)-12) > 1e-6 {
			t.Fatal(k, p.grid.info, p.entry)
		}
		saved := w.Leave(p.ID)
		stamp += 3
		if err := w.Join(p.ID, "旧航线", 0, saved); err != nil {
			t.Fatal(err)
		}
		p = w.registry[p.ID]
		if p.entry.Steps != 20 || p.grid.info.Orbit != gateGrid(0, pad.to) {
			t.Fatal("protection renewed")
		}
		w.Leave(p.ID)
		old.Y += .2
		if w.Join("bad", "错位", 0, old.encode()) == nil {
			t.Fatal("forged reception")
		}
	}
}
func TestDistinctGridScale(t *testing.T) {
	var d, gg []float64
	planetary := 0
	for _, a := range geo.Stars {
		for i, w := range a.Ways {
			for j := 0; j < i; j++ {
				km := kmAU * orbitAU(a.ID, i, j)
				if km <= 150 {
					t.Fatal("overlap", a.ID, i, j, km)
				}
			}
			if dest := exitAt(a.ID, i); dest >= 0 {
				if validPort(a.ID+i*SectorCount) || w[5] != 0 || w[3] != 0 {
					t.Fatal("invalid gate")
				}
				if w[2] > 0 {
					planetary++
				}
				for j, v := range a.Ways {
					if v[5] > 0 {
						if w[2] > 0 && w[2] == v[2] {
							t.Fatal("gate and harbour share a host", a.ID, i, j)
						}
						d = append(d, orbitAU(a.ID, i, j))
					}
					if j < i && slices.Contains(a.Gates, j) {
						dgg := orbitAU(a.ID, i, j)
						// Only two gates in high orbit of the same uninhabited
						// planet may have a sub-AU interchange.
						if dgg < 0.5 && (w[2] == 0 || w[2] != v[2]) {
							t.Fatalf("unrelated gates %d/%d/%d: %g AU", a.ID, i, j, dgg)
						}
						gg = append(gg, dgg)
					}
				}
			} else if i >= 5 {
				// The new address is not a new planet or moon. Resolve its
				// shared parent independently of its position after the gates.
				bodySlot := i - 5
				if pair := a.Companion; pair != nil && i == pair[1] {
					if w[3] != 0 {
						bodySlot = pair[0] - 5
					} else {
						bodySlot = w[2] - 1
					}
				}
				body := a.Bodies[bodySlot]
				r := math.Hypot(math.Hypot(float64(w[0]-body[0]), float64(w[1]-body[1])), float64(w[6]-body[2]))
				if r <= float64(body[3]) {
					t.Fatal("site below surface", a.ID, i, r, body)
				}
			}
		}
	}
	slices.Sort(d)
	slices.Sort(gg)
	if len(d) != 42990 || d[0] < 1.26 || len(gg) != 11004 || gg[0]*kmAU < 12000 || gg[0] >= 0.01 || planetary != 8214 {
		t.Fatal("gate distribution", d[0], gg[0], planetary)
	}
	t.Logf("%d gate/station pairs: %.6f / %.6f / %.6f AU; %d gate pairs: %.6f / %.6f / %.6f AU. %d planetary and %d deep", len(d), d[0], d[len(d)/2], d[len(d)-1], len(gg), gg[0], (gg[(len(gg)-1)/2]+gg[len(gg)/2])/2, gg[len(gg)-1], planetary, 11088-planetary)
}
func TestSeparateGateWarpAndActivation(t *testing.T) {
	w := New()
	p := join(t, w, "ship", 0)
	destination := 16
	idx := gateGrid(0, destination)
	z := p.grid
	var portScene, gateScene Scene
	read := func(v *Scene) func(string, []byte) {
		return func(_ string, b []byte) {
			var s Scene
			if json.Unmarshal(b, &s) == nil && s.Type == "scene" {
				*v = s
			}
		}
	}
	w.Tick(read(&portScene))
	for _, e := range portScene.Entities {
		if e.Kind == "gate" {
			t.Fatal("gate at station")
		}
	}
	remote := gateID(0, destination)
	for _, op := range []string{"slip", "approach", "orbit"} {
		w.Command(p.ID, Command{Op: op, Target: remote})
		if p.Action != "idle" {
			t.Fatal("local control reached gate", op)
		}
	}
	w.Command(p.ID, Command{Op: "transferOrbit", Origin: 1, Value: idx})
	steps(w, spoolTicks+flightTime(0, 0, idx)-1)
	if p.grid != z || p.Action != "cross" {
		t.Fatal("skipped warp")
	}
	w.Tick(nil)
	w.Tick(read(&gateScene))
	if p.grid == z || p.Action != "idle" || p.sector != 0 || gateScene.Sector.Orbit != idx || math.Abs(distance(&p.ship, &p.grid.gate)-(gateDropKM-.18*(1-math.Exp(-.2/1.8)))) > .0001 {
		t.Fatal("manual warp moved through gate")
	}
	n := 0
	for _, e := range gateScene.Entities {
		if e.Kind == "station" || e.Kind == "asteroid" {
			t.Fatal("leaked from harbour", e.ID)
		}
		if e.Kind == "gate" {
			n++
			if e.ID != remote {
				t.Fatal("wrong gate")
			}
		}
	}
	if n != 1 {
		t.Fatal("missing gate")
	}
	w.Command(p.ID, Command{Op: "jump", Origin: 1, Value: destination, Target: remote})
	w.Tick(nil)
	if p.sector != 0 || p.Action != "jump" {
		t.Fatal("long range gate use")
	}
	steps(w, 26)
	if p.sector != destination || p.grid.gateFor(0) == nil || !p.receiving() {
		t.Fatal("arrival")
	}
	if transitTime(0, 0, idx, 1) >= transitTime(0, 0, idx, 2) {
		t.Fatal("ship mass ignored")
	}
}

// Rescue is committed after the grid worker returns. Neither the rescued
// client nor its witnesses may ever see a false dock in a gate volume.
func TestGateMedicalClonePublishesOnlyInHarbour(t *testing.T) {
	w := New()
	p := join(t, w, "casualty", 0)
	observer := join(t, w, "witness", 0)
	index := gateGrid(0, 16)
	for _, q := range []*pilot{p, observer} {
		w.Command(q.ID, Command{Op: "transferOrbit", Origin: 1, Value: index})
	}
	steps(w, spoolTicks+flightTime(0, 0, index))
	z := p.grid
	if z != observer.grid || z.info.Orbit != index {
		t.Fatal("missed gate")
	}
	if !z.hitPilot(p, p.MaxHull+p.Shield+10, &z.crew[2].Entity) {
		t.Fatal("no rescue")
	}
	if !p.inCapsule() || p.Docked || p.grid != z || p.History.Losses != 1 {
		t.Fatal("ship must leave a live capsule at the gate")
	}
	if !z.hitPilot(p, p.MaxHull+p.Shield+10, &observer.ship) || p.PodDeaths != 1 {
		t.Fatal("no medical recovery")
	}
	w.Command(p.ID, Command{Op: "undock"})
	var dock, notice, witness bool
	read := func(id string, b []byte) {
		var m struct {
			Type     string
			Sector   struct{ Orbit int }
			Entities []Entity
			Text     string
			Docked   bool
		}
		if err := json.Unmarshal(b, &m); err != nil {
			t.Fatal(err)
		}
		if m.Type == "scene" && m.Sector.Orbit == index {
			if id == p.ID {
				t.Fatal("scene before rescue completed")
			}
			witness = id == observer.ID
			for _, e := range m.Entities {
				if e.ID == p.ID {
					t.Fatal("phantom ship", e)
				}
			}
		}
		if id != p.ID {
			return
		}
		if m.Type == "scene" && m.Sector.Orbit == 0 {
			for _, e := range m.Entities {
				if e.ID == p.ID && e.Docked {
					dock = true
				}
			}
		}
		if m.Type == "self" && m.Docked && !dock {
			t.Fatal("no berth before dock")
		}
		if m.Type == "notice" && strings.Contains(m.Text, "复苏") {
			notice = true
		}
	}
	w.Tick(read)
	w.Tick(read)
	if !dock || !notice || !witness || !p.Docked || p.grid.info.Orbit != 0 || p.grid.port.Kind != "station" {
		t.Fatalf("dock=%t log=%t observer=%t orbit=%d", dock, notice, witness, p.grid.info.Orbit)
	}
}
