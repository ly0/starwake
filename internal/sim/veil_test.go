package sim

import (
	"bytes"
	"encoding/json"
	"fmt"
	"math"
	"slices"
	"strings"
	"testing"
)

func arriveTogether(t *testing.T, w *World, formats ...string) []*pilot {
	t.Helper()
	var pilots []*pilot
	for i, format := range formats {
		p := ringPilot(t, w, 0, 16, fmt.Sprintf("masked%d", i), format)
		p.ship.X, p.ship.Y = gateX+1.6, gateY
		pilots = append(pilots, p)
		w.Command(p.ID, gateOrderForTest(0, 16, false))
	}
	w.Tick(nil)
	for _, p := range pilots {
		if p.sector != 16 || !p.receiving() || p.GateWait != handoffTicks {
			t.Fatal(p.ID, p.sector, p.entry, p.GateWait)
		}
	}
	return pilots
}
func unmaskOrder(p *pilot) Command {
	z := p.grid
	return Command{Op: "revealAtGate", Origin: p.sector + 1, Item: z.info.Orbit, Target: z.gate.ID, Ref: int64(z.launchFrame)}
}

// Capture the actual public / private messages, including descriptors.
// A roster is a separate list of names, never a fallback scene object.
func TestGateVeilScope(t *testing.T) {
	w := New()
	w.now = func() int64 { return 947111 }
	w.millis = func() int64 { return 947111925 }
	viewers := []*pilot{}
	for i, format := range []string{"", "s1", "s2", "s3"} {
		viewers = append(viewers, ringPilot(t, w, 16, 0, fmt.Sprintf("observer%d", i), format))
	}
	atHome := join(t, w, "terminal", 16)
	arrivals := arriveTogether(t, w, "", "s1", "s2", "s3")
	seen := map[string]int{}
	lastScope := map[string][]signature{}
	sample := func(flash bool) {
		t.Helper()
		clear(seen)
		w.Tick(func(id string, raw []byte) {
			if IsPackedSelf(raw) {
				return
			}
			if IsStreamFrame(raw) {
				seen[id]++
				if (flash != bytes.Contains(raw, []byte(`"flashes":[`))) || (w.registry[id].receiving() != bytes.Contains(raw, []byte(`"reception":`))) {
					t.Fatal("binary visibility", id)
				}
				for _, p := range arrivals {
					if p.ID != id && p.receiving() && bytes.Contains(raw, []byte(p.ID)) {
						t.Fatal("foreign binary contact", id, p.ID)
					}
				}
				return
			}
			var h struct {
				Type string
				Base []signature
			}
			if json.Unmarshal(raw, &h) != nil || h.Type != "scene" && h.Type != "scope" {
				return
			}
			var r struct{ Local []map[string]any }
			if err := json.Unmarshal(raw, &r); err != nil || len(r.Local) != len(viewers)+len(arrivals)+1 {
				t.Fatal("directory", err, id, len(r.Local))
			}
			for i, row := range r.Local {
				user, ok := row["id"].(string)
				if !ok || len(row) != 2 || row["name"] != w.registry[user].ship.Name || i > 0 && user <= r.Local[i-1]["id"].(string) {
					t.Fatal("unexpected identity", id, row)
				}
			}
			if h.Type == "scope" {
				lastScope[id] = h.Base
				return
			}
			seen[id]++
			var s Scene
			if err := json.Unmarshal(raw, &s); err != nil {
				t.Fatal(err)
			}
			if len(s.Flashes) > 0 != (flash && id != atHome.ID) || len(s.Flashes) > 1 || len(s.Flashes) == 1 && (s.Flashes[0].Count != 4 || s.Flashes[0].Frame != 2) {
				t.Fatal("bad flash", s.Flashes, id)
			}
			for _, signal := range s.Pulses {
				if strings.HasPrefix(signal.Ship, "masked") {
					t.Fatal("position in a pulse", signal)
				}
			}
			h.Base = nil
			for _, e := range s.Entities {
				h.Base = append(h.Base, signatureOf(&e))
			}
			lastScope[id] = h.Base
			if s.Traffic[gateGrid(16, 0)] != len(viewers)+len(arrivals)-slicesHidden(arrivals) {
				t.Fatal("traffic revealed a private fix", s.Traffic)
			}
			if len(s.Reception) > 1 || (len(s.Reception) == 1) != w.registry[id].receiving() || s.Reception[id] != w.registry[id].entry.Steps {
				t.Fatal("wrong timer at", id, s.Reception)
			}
		})
		if len(seen) != 9 {
			t.Fatal("incomplete samples", seen)
		}
		for id, n := range seen {
			if n != 1 || lastScope[id] == nil {
				t.Fatal(id, n)
			}
			for _, p := range arrivals {
				visible := slices.ContainsFunc(lastScope[id], func(e signature) bool { return e.ID == p.ID })
				if visible != (id == p.ID || !p.receiving() && id != atHome.ID) {
					t.Fatal("incorrect body", id, p.ID, p.receiving(), visible)
				}
			}
		}
	}
	sample(true)
	w.Rename(arrivals[1].ID, "归帆")
	sample(true)
	for i, p := range arrivals {
		if i%2 == 0 {
			w.Command(p.ID, unmaskOrder(p))
		} else {
			w.Command(p.ID, Command{Op: "cruise", Origin: 17, Item: p.grid.info.Orbit, Value: 10})
		}
		if p.receiving() || p.offGrid.Load() {
			t.Fatal("did not unmask", i)
		}
		sample(true)
	}
	steps(w, gatePulseFrames)
	sample(false)
}
func slicesHidden(list []*pilot) int {
	n := 0
	for _, p := range list {
		if p.receiving() {
			n++
		}
	}
	return n
}

func TestGateVeilOperations(t *testing.T) {
	w := New()
	p := arriveTogether(t, w, "s3")[0]
	q := ringPilot(t, w, 16, 0, "witness", "s3")
	w.Tick(nil)
	if q.grid != p.grid {
		t.Fatal("wrong gate")
	}
	for _, op := range []string{"lock", "approach", "orbit", "hold", "duel", "cycle", "attack", "aidCheck"} {
		w.Command(q.ID, Command{Op: op, Target: p.ID, Origin: 17, Item: p.grid.info.Orbit, Ref: 7})
		if q.Action != "idle" || !p.receiving() || q.contactFor(p.ID) != nil || p.inviter != nil || q.Fire != "" || q.Target == p.ID {
			t.Fatal(op, q.Self)
		}
	}
	if b := w.Details(q.ID, Command{Mode: "inspect", Target: p.ID}); strings.Contains(string(b), p.ID) {
		t.Fatal("ship detail", string(b))
	}
	if id, orbit, moving, leg := w.FormationPosition(p.ID); id != 16 || orbit != -1 || moving || leg != nil {
		t.Fatal(id, orbit, moving, leg)
	}
	if _, orbit := w.Position(p.ID); orbit != -1 {
		t.Fatal("position")
	}
	for _, bad := range []func(*Command){
		func(c *Command) { c.Origin++ }, func(c *Command) { c.Ref = 0 }, func(c *Command) { c.Ref++ }, func(c *Command) { c.Target = "" }, func(c *Command) { c.Item++ },
	} {
		order := unmaskOrder(p)
		bad(&order)
		w.Command(p.ID, order)
		if !p.receiving() {
			t.Fatal("bad release", order)
		}
	}
	stale := unmaskOrder(p)
	steps(w, 11)
	w.Command(p.ID, stale)
	if !p.receiving() {
		t.Fatal("late release accepted")
	}
	w.Command(p.ID, unmaskOrder(p))
	if p.receiving() || p.GateWait == 0 || p.Action != "idle" || p.Speed != 0 {
		t.Fatal("unmask", p.entry, p.GateWait, p.Action)
	}
	w.Command(q.ID, Command{Op: "lock", Target: p.ID, Origin: 17, Item: p.grid.info.Orbit})
	if q.contactFor(p.ID) == nil || q.contactFor(p.ID).Left == 0 {
		t.Fatal("lock should start on a visible contact")
	}
	if id, orbit := w.Position(p.ID); id != 16 || orbit != p.grid.info.Orbit {
		t.Fatal("visibility not restored")
	}
}

func TestGateVeilPassiveSweep(t *testing.T) {
	w := New()
	p := arriveTogether(t, w, "s3")[0]
	root := &w.sectors[16]
	q := atExit(t, w, root.arrival(13), "receiver", "")
	if q.grid == p.grid || orbitAU(16, q.grid.info.Orbit, p.grid.info.Orbit) >= 24 {
		t.Fatal("choose an in-range orbit")
	}
	check := func(hidden bool) {
		t.Helper()
		for _, pilot := range []*pilot{q, p} {
			w.Command(pilot.ID, Command{Op: "sweep", Origin: 17, Item: pilot.grid.info.Orbit, Slot: 3600, RangeKM: sweepMaxKM, Ref: 4, Mode: "axis", X: 1})
		}
		n := 0
		w.Tick(func(id string, b []byte) {
			if !bytes.Contains(b, []byte(`"type":"echoes"`)) {
				return
			}
			n++
			var r sweepReport
			if json.Unmarshal(b, &r) != nil || r.Problem != "" {
				t.Fatal("sweep", r)
			}
			want := 1
			if id == q.ID && hidden {
				want = 0
			}
			if len(r.Crews) != want || want == 1 && (r.Crews[0].Local != 1 || r.Crews[0].Crossing != 0) {
				t.Fatal("sweep", id, want, r.Crews)
			}
		})
		if n != 2 || p.receiving() != hidden || root.population != 2 {
			t.Fatal(n, p.entry)
		}
	}
	check(true)
	steps(w, sweepFrames)
	w.Command(p.ID, unmaskOrder(p))
	check(false)
}

func TestGateVeilDeadlines(t *testing.T) {
	w := New()
	now := int64(460002999)
	w.now = func() int64 { return now / 1000 }
	w.millis = func() int64 { return now }
	p := arriveTogether(t, w, "s1")[0]
	entered := now
	reload := func(advance int64, want, wait int) {
		t.Helper()
		row := w.Leave(p.ID)
		now = entered + advance
		if err := w.JoinSession(p.ID, p.ID, 16, row, "s3"); err != nil {
			t.Fatal(err)
		}
		p = w.registry[p.ID]
		if p.entry.Steps != want || p.GateWait != wait || p.offGrid.Load() != (want > 0) {
			t.Fatal(advance, p.entry, p.GateWait)
		}
	}
	reload(1, 300, 50)
	reload(9801, 251, 1)
	reload(10000, 250, 0)
	reload(59999, 1, 0)
	reload(60000, 0, 0)
	if n := p.grid.traffic(); n[p.grid.info.Orbit] != 1 {
		t.Fatal(n)
	}
}
func TestGateVeilHandoff(t *testing.T) {
	w := New()
	w.now = func() int64 { return 55727 }
	p := arriveTogether(t, w, "s3")[0]
	original := p.grid
	w.Command(p.ID, gateOrderForTest(16, 0, false))
	if p.receiving() || p.GateWait != 50 || p.Action != "jump" {
		t.Fatal("gate wait interfered with approach")
	}
	var closeFor int
	for n := 1; n <= 50; n++ {
		w.Tick(nil)
		if n == 10 {
			row := w.Leave(p.ID)
			if err := w.Join(p.ID, p.ID, 16, row); err != nil {
				t.Fatal(err)
			}
			p = w.registry[p.ID]
			if p.GateWait != 40 || p.receiving() {
				t.Fatal("clock lost on reconnect", p.GateWait)
			}
			w.Command(p.ID, gateOrderForTest(16, 0, false))
		}
		if n < 50 {
			if p.grid != original || p.GateWait != 50-n {
				t.Fatal("early return", n)
			}
			if distance(&p.ship, &original.gate) <= gateUseKM {
				closeFor++
			}
		}
	}
	for n := 0; n < 50 && p.grid == original; n++ {
		w.Tick(nil)
	}
	if p.sector != 0 || !p.receiving() || math.Abs(distance(&p.ship, &p.grid.gate)-12) > 1e-8 {
		t.Fatal("return lost", p.sector, p.Action, p.GateWait)
	}
	t.Log("ticks spent within transit radius before reopening", closeFor)
}

func TestGateVeilFullGrid(t *testing.T) {
	w := New()
	players := crowdGate(t, w, SectorLimit)
	counter := 0
	w.Step(func(id string, b []byte) {
		if !IsStreamFrame(b) {
			return
		}
		p := w.registry[id]
		if p.privateScope == nil {
			t.Fatal("private scope missing")
		}
		count := 0
		for _, e := range p.privateScope.base {
			if e.Kind == "player" {
				count++
				if e.ID != id {
					t.Fatal("foreign body", id, e.ID)
				}
			}
		}
		if count != 1 || len(p.privateScope.descriptor) == 0 || !bytes.Contains(b, []byte(`"count":128`)) {
			t.Fatal(id, count)
		}
		counter++
	}, 5)
	if counter != SectorLimit {
		t.Fatal(counter)
	}
	for i, p := range players {
		if i%2 == 0 {
			w.Command(p.ID, unmaskOrder(p))
		}
	}
	counter = 0
	w.Step(func(id string, b []byte) {
		if !IsStreamFrame(b) {
			return
		}
		p := w.registry[id]
		s := &p.grid.stream
		if p.receiving() {
			s = p.privateScope
		}
		count := 0
		for _, e := range s.base {
			if e.Kind == "player" {
				count++
				if e.ID != id && w.registry[e.ID].receiving() {
					t.Fatal("other protected hull", e.ID)
				}
			}
		}
		if count != SectorLimit/2+btoiForVeil(p.receiving()) {
			t.Fatal("simultaneous release", id, count)
		}
		counter++
	}, 5)
	if counter != SectorLimit {
		t.Fatal("missing change between ordinary broadcasts", counter)
	}
}
func btoiForVeil(q bool) int {
	if q {
		return 1
	}
	return 0
}
