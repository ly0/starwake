package sim

import (
	"bytes"
	"encoding/json"
	"math"
	"testing"
)

func TestDockEntryStation(t *testing.T) {
	w := New()
	p := join(t, w, "berth-receipt", 0)
	port := &p.grid.port
	p.ship.X, p.ship.Y, p.ship.Z = port.X+3.48, port.Y, port.Z
	w.Command(p.ID, Command{Op: "dock"})
	steps(w, 3)
	if p.landing.target == "" || p.DockEntry != nil {
		t.Fatal("premature")
	}
	w.Command(p.ID, Command{Op: "stop"})
	if p.landing.target != "" || p.DockEntry != nil {
		t.Fatal("cancelled flight retained")
	}
	begin := w.frame
	gap, speed := int(math.Round(1000*distance(&p.ship, port))), p.Speed
	w.Command(p.ID, Command{Op: "dock"})
	steps(w, 4)
	w.Command(p.ID, Command{Op: "dock"})
	requireBerth(t, w, 350, p)
	got := p.DockEntry
	if got == nil || got.Frame != w.frame || got.Ticks != w.frame-begin || got.Automatic || got.Citadel || got.Gap != gap || got.Speed != speed || got.Final != 0 {
		t.Fatalf("station order %d m at %d m/s, %+v, %d to %d", gap, speed, got, begin, w.frame)
	}
	for _, packed := range []bool{false, true} {
		var self Self
		if err := json.Unmarshal(p.Self.packet(packed), &self); err != nil || self.DockEntry == nil || *self.DockEntry != *got {
			t.Fatal("lost owner receipt", packed, err)
		}
	}
	for _, v := range []any{p.profile(), p.ship} {
		raw, err := json.Marshal(v)
		if err != nil || bytes.Contains(raw, []byte("dockEntry")) {
			t.Fatal("disclosed private entry", err)
		}
	}
	steps(w, 4)
	if p.DockEntry != got {
		t.Fatal("short delivery horizon")
	}
	w.Tick(nil)
	if p.DockEntry != nil {
		t.Fatal("expired")
	}
	p.grid.dock(p)
	if p.DockEntry != nil {
		t.Fatal("rescue cannot create an arrival")
	}
}

func TestDockEntryOwnerEncoding(t *testing.T) {
	self := Self{Type: "self", ID: "p", Docked: true, Safety: safetyFull, Action: "docked"}
	if self.packet(true)[0] != 'P' {
		t.Fatal("expected P3")
	}
	self.DockEntry = &dockEntry{Frame: 31, Ticks: 1, Gap: 667, Speed: 100, Final: 667, Citadel: true, Automatic: true}
	if !json.Valid(self.packet(true)) {
		t.Fatal("private extension missing")
	}
	p := pilot{Self: self}
	p.course("castoff", "")
	if p.DockEntry != nil || p.landing.target != "" {
		t.Fatal("previous docking replayed")
	}
}

// Run with -race. Socket commands run under the grid lock while the
// universe clock can be starting its next cycle on another goroutine.
func TestDockEntryOrdersDuringSimulation(t *testing.T) {
	w := New()
	justiceClock(w)
	p := slotPilot(t, w, "parallel-mooring", 1, 0)
	x := openHaven(t, w, p)
	id := p.ID
	w.Command(id, Command{Op: "undock"})
	dock := Command{Op: "dock", Mode: "citadel", Origin: p.sector + 1, Item: p.grid.info.Orbit, Ref: x.ID}
	done := make(chan struct{})
	go func() {
		defer close(done)
		for i := 0; i < 160; i++ {
			w.Command(id, dock)
			w.Command(id, Command{Op: "stop"})
		}
	}()
	steps(w, 80)
	<-done
	if p.Action == "cross" {
		// A committed flight is allowed to finish. Its receipt must still
		// measure only the sublight part of the approach.
		arriveAtMooring(t, w, p, x)
	} else {
		w.Command(id, dock)
		arriveAtMooring(t, w, p, x)
	}
	if p.DockEntry == nil || !p.DockEntry.Citadel || p.DockEntry.Ticks == 0 || p.DockEntry.Frame != w.frame {
		t.Fatal("missing receipt after concurrent requests", p.Action, p.DockEntry)
	}
}
