package sim

import (
	"bytes"
	"encoding/json"
	"fmt"
	"math"
	"testing"
)

func ringPilot(t *testing.T, w *World, a, b int, id, mode string) *pilot {
	t.Helper()
	p := profile{Version: 1, Sector: a, Orbit: gateGrid(a, b), Level: 1, Hull: 150, Energy: 100, Shield: 100, X: -3.12, Y: 4.16}
	if err := w.JoinSession(id, id, a, p.encode(), mode); err != nil {
		t.Fatal(err)
	}
	return w.registry[id]
}

func TestGatePulseReceipt(t *testing.T) {
	w := New()
	// Keep courier traffic fixed during this player-only test.
	w.millis = func() int64 { return 1780000000000 }
	pilot := ringPilot(t, w, 0, 16, "crossing", "")
	west := ringPilot(t, w, 0, 16, "west", "")
	east := ringPilot(t, w, 16, 0, "east", "")
	binary := ringPilot(t, w, 16, 0, "eastStream", "s3")
	other := ringPilot(t, w, 16, 48, "unrelated", "")
	station := join(t, w, "anchorage", 0)
	jump := Command{Op: "jump", Value: 16, Origin: 1, Target: pilot.grid.gate.ID}
	w.Command(pilot.ID, jump)
	steps(w, 7)
	w.Command(pilot.ID, Command{Op: "stop"})
	w.Tick(nil)
	if pilot.grid != west.grid || len(west.grid.pulses)+len(east.grid.pulses) != 0 {
		t.Fatal("abort emitted a pulse")
	}
	saved := w.Leave(pilot.ID)
	steps(w, 4)
	if len(west.grid.pulses)+len(east.grid.pulses) != 0 {
		t.Fatal("disconnect emitted a pulse")
	}
	if err := w.Join(pilot.ID, pilot.ID, 0, saved); err != nil {
		t.Fatal(err)
	}
	pilot = w.registry[pilot.ID]
	w.Command(pilot.ID, jump)
	for n := 0; n < 50 && pilot.sector == 0; n++ {
		w.Tick(nil)
	}
	if pilot.grid != east.grid {
		t.Fatal("did not cross")
	}
	frame := w.frame + 1
	read := func(id string, b []byte) {
		if IsStreamFrame(b) {
			return
		}
		var m Scene
		if json.Unmarshal(b, &m) == nil && m.Type == "scene" && (id == other.ID || id == station.ID) && (len(m.Pulses) > 0 || len(m.Flashes) > 0) {
			t.Fatal("leaked into another grid")
		}
	}
	seen := map[string]bool{}
	for j := 0; j < 5; j++ {
		w.Step(func(id string, b []byte) {
			read(id, b)
			if id == binary.ID && IsStreamFrame(b) && bytes.Contains(b, []byte(`"flashes":[{`)) && !bytes.Contains(b, []byte(`"ship":"crossing"`)) {
				seen[id] = true
				return
			}
			if id != east.ID && id != west.ID {
				return
			}
			var m Scene
			if json.Unmarshal(b, &m) != nil || m.Type != "scene" {
				return
			}
			if id == east.ID {
				if len(m.Pulses) != 0 || len(m.Flashes) != 1 || m.Flashes[0] != (gateFlash{frame, w.sampled, 1}) {
					t.Fatal("gate must signal without an arrival vector", m.Flashes, m.Pulses)
				}
				seen[id] = true
				return
			}
			if len(m.Pulses) != 1 || len(m.Flashes) > 0 {
				t.Fatalf("missing or repeated witness %s %+v", id, m.Pulses)
			}
			pulse := m.Pulses[0]
			radius := gateUseKM
			z := w.registry[id].grid
			km := math.Hypot(z.gate.X-pulse.X, z.gate.Y-pulse.Y) - z.gate.rim()
			if pulse.At != w.sampled || pulse.KM != radius || pulse.Frame != frame || pulse.Ship != pilot.ID || pulse.Packet || pulse.Arriving || math.Abs(km-radius) > .008 {
				t.Fatal(id, pulse, km)
			}
			seen[id] = true
		}, 4)
	}
	if len(seen) != 3 {
		t.Fatal("plain or packed snapshot skipped transit", seen)
	}
	steps(w, gatePulseFrames+1)
	w.Tick(read)
	if len(east.grid.flashes)+len(east.grid.pulses)+len(west.grid.pulses) != 0 {
		t.Fatal("events never expired")
	}
	saved = w.Leave(pilot.ID)
	if err := w.Join(pilot.ID, pilot.ID, 16, saved); err != nil {
		t.Fatal(err)
	}
	w.Tick(read)
	if !w.registry[pilot.ID].receiving() || len(east.grid.pulses)+len(east.grid.flashes) != 0 {
		t.Fatal("offline arrival replayed")
	}
}

func TestGatePulsePacket(t *testing.T) {
	w := New()
	a := ringPilot(t, w, 0, 16, "departure", "")
	b := ringPilot(t, w, 16, 0, "reception", "")
	l := findLine(0, 16)
	start := l.next(0, 1780000000000/TickMS)
	hit := start + int64(l.Span[castOff]+l.Span[outboundLeg]+l.Span[enterGate])
	if l.phase(hit).stage != leaveGate {
		t.Fatal("service phase")
	}
	stamp := hit - 1
	w.millis = func() int64 { return stamp * TickMS }
	w.Tick(nil)
	for _, z := range []*sector{a.grid, b.grid} {
		if len(z.pulses) != 0 {
			t.Fatal("premature", z.pulses)
		}
	}
	stamp += 3 // skipped over the transition
	w.Tick(nil)
	frame := w.frame
	steps(w, 2)
	for i, z := range []*sector{a.grid, b.grid} {
		if len(z.pulses) != 1 {
			t.Fatal(i, z.pulses)
		}
		f := z.pulses[0]
		var e Entity
		l.project(z, l.phase(hit-1+int64(i)), &e)
		if f.At != hit*TickMS || f.KM != []float64{gateUseKM, gateArrivalKM}[i] || !f.Packet || f.Ship != l.ship || f.Hull != carrierHull || f.Arriving != (i == 1) || f.Frame != frame || math.Hypot(math.Hypot(f.X-e.X, f.Y-e.Y), f.Z-e.Z) > math.Sqrt(3)*.005 {
			t.Fatal(i, f, e)
		}
	}
	stamp += int64(l.Duration)
	w.Tick(nil)
	if len(a.grid.pulses) != 1 || len(b.grid.pulses) != 1 {
		t.Fatal("played a stale arrival")
	}
	for i := 0; i < gatePulseLimit*3; i++ {
		a.grid.lightGate(frame, w.sampled, fmt.Sprint(i), 1, 2, 0, 0, false, false)
	}
	if len(a.grid.pulses) != gatePulseLimit || a.grid.pulses[0].Ship != fmt.Sprint(gatePulseLimit*2) {
		t.Fatal("capacity")
	}
	if len(a.grid.recentPulses(frame+gatePulseFrames)) != 0 {
		t.Fatal("expiry")
	}
}

func TestGatePulseRounding(t *testing.T) {
	z := sector{gate: Entity{Kind: "gate", X: -7.8, Y: 10.4}, pilots: []*pilot{{}}}
	rounded := 0
	for _, r := range []float64{1.87, gateUseKM, gateArrivalKM} {
		for i := 0; i < 3600; i++ {
			x, y := math.Sincos(float64(i) * math.Pi / 1800)
			z.lightGate(11, 1234, "spectre", z.gate.X+r*x, z.gate.Y+r*y, 0, 0, r == gateArrivalKM, false)
			v := z.pulses[len(z.pulses)-1]
			if v.KM != r {
				t.Fatal("range", v, i)
			}
			if math.Round(math.Hypot(v.X-z.gate.X, v.Y-z.gate.Y)*100)/100 != r {
				rounded++
			}
		}
	}
	if rounded == 0 {
		t.Fatal("fixture failed to exercise transponder quantisation")
	}
	t.Logf("%d / 10800 coordinate pairs would have differed", rounded)
}
