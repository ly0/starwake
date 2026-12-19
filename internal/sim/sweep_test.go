package sim

import (
	"bufio"
	"bytes"
	"crypto/sha256"
	"encoding/binary"
	"encoding/json"
	"math"
	"os"
	"slices"
	"sync"
	"testing"
)

func beamAt(id, from, to int, angle int, au float64) Command {
	return Command{Op: "sweep", Origin: id + 1, Item: from, Mode: "way", Value: to, Slot: angle, RangeKM: int(math.Round(au * kmAU)), Ref: 17}
}

func readBeam(t testing.TB, w *World, p *pilot, cmd Command) sweepReport {
	t.Helper()
	w.Command(p.ID, cmd)
	var got sweepReport
	n := 0
	w.Step(func(id string, payload []byte) {
		if !bytes.HasPrefix(payload, []byte(`{"type":"echoes"`)) {
			return
		}
		n++
		if id != p.ID || json.Unmarshal(payload, &got) != nil {
			t.Fatal("unrequested report", id)
		}
		if bytes.Contains(payload, []byte("PrivatePilot")) {
			t.Fatal("pilot identity in report")
		}
	}, 10)
	if got.Type != "echoes" || got.Ref != cmd.Ref || n != 1 || got.Frame != w.frame || got.Sampled != w.sampled {
		t.Fatal("no matching sample", n, got)
	}
	return got
}

func TestChannelSweep(t *testing.T) {
	w := New()
	eye := join(t, w, "listener", 0)
	scout := ringPilot(t, w, 0, 16, "PrivatePilot", "s3")
	ringPilot(t, w, 16, 0, "PrivatePilotNext", "")
	join(t, w, "PrivatePilotLocal", 0)
	gate := gateGrid(0, 16)
	cmd := beamAt(0, 0, gate, 3600, 12)
	r := readBeam(t, w, eye, cmd)
	if r.Problem != "" || r.Wait != 1400 || r.Way != 0 || len(r.Beacons) != 26 || !slices.Contains(r.Beacons, gate) || slices.Contains(r.Beacons, 33) || !slices.Equal(r.Crews, []sweepCount{{Class: 0, Local: 1}}) {
		t.Fatal(r)
	}
	if eye.Energy != 100 || eye.Action != "idle" || eye.ScanTotal != 0 {
		t.Fatal("changed helm")
	}
	if m := readBeam(t, w, eye, cmd); m.Problem == "" || m.Wait != 1200 || m.Crews != nil {
		t.Fatal("cooldown", m)
	}
	steps(w, 5)
	cmd.Slot = 10
	cmd.RangeKM = int(math.Floor(orbitAU(0, 0, gate)*kmAU)) - 60
	if m := readBeam(t, w, eye, cmd); m.Problem != "" || len(m.Crews) > 0 || slices.Contains(m.Beacons, gate) {
		t.Fatal("too short", m)
	}
	cmd.RangeKM += 120
	steps(w, 6)
	m := readBeam(t, w, eye, cmd)
	if m.Problem != "" || len(m.Crews) != 1 || !slices.Contains(m.Beacons, gate) {
		t.Fatal("outbound", m)
	}
	steps(w, 6)
	reverse := cmd
	reverse.Mode = "axis"
	reverse.X, reverse.Y, reverse.Z = -m.Axis[0], -m.Axis[1], -m.Axis[2]
	if m = readBeam(t, w, eye, reverse); m.Problem != "" || len(m.Crews) != 0 || slices.Contains(m.Beacons, gate) {
		t.Fatal("reverse", m)
	}
	w.Command(scout.ID, Command{Op: "transferOrbit", Origin: 1, Item: gate, Value: 0})
	steps(w, spoolTicks+flightTime(0, gate, 0)/2-1)
	cmd.RangeKM = int(math.Round(6 * kmAU))
	if m = readBeam(t, w, eye, cmd); !slices.Equal(m.Crews, []sweepCount{{Class: 0, Crossing: 1}}) || slices.Contains(m.Beacons, gate) {
		t.Fatal("not halfway", m, scout.Phase)
	}
	steps(w, flightTime(0, gate, 0))
	if m = readBeam(t, w, eye, cmd); len(m.Crews) != 0 || scout.grid != eye.grid {
		t.Fatal("already in local overview", m)
	}
}

func TestSweepValidation(t *testing.T) {
	w := New()
	p := join(t, w, "listener", 0)
	base := beamAt(0, 0, 34, 300, 12)
	for _, change := range []func(*Command){
		func(c *Command) { c.Mode = "free" },
		func(c *Command) { c.Mode = "axis"; c.Y = math.Inf(1) },
		func(c *Command) { c.Mode = "axis"; c.Z = math.NaN() },
		func(c *Command) { c.Mode = "axis" },
		func(c *Command) { c.RangeKM = 999 },
		func(c *Command) { c.RangeKM = sweepMaxKM + 1 },
		func(c *Command) { c.Value = 0 },
		func(c *Command) { c.Value = 99 },
		func(c *Command) { c.Origin = 2 },
		func(c *Command) { c.Item = 1 },
		func(c *Command) { c.Slot = 9 },
		func(c *Command) { c.Slot = 1801 },
		func(c *Command) { c.Slot = 3601 },
	} {
		c := base
		change(&c)
		if m := readBeam(t, w, p, c); m.Problem == "" || m.Wait != 0 || m.Crews != nil || m.Beacons != nil {
			t.Fatal(c, m)
		}
	}
	if !containsSignal(axis3{0, 0, -6}, axis3{0, 0, 1}, 6, -1) || containsSignal(axis3{0, 0, -6}, axis3{0, 0, 1}, 6, 0) {
		t.Fatal("full vs hemisphere")
	}
	if !containsSignal(axis3{3, 4, 0}, axis3{1, 0, 0}, 5, .6) || containsSignal(axis3{3, 4, 0}, axis3{1, 0, 0}, 5, .601) {
		t.Fatal("cone edge")
	}
	w.Command(p.ID, base)
	profile := w.Leave(p.ID)
	if err := w.Join("listener", "Listener", 0, profile); err != nil {
		t.Fatal(err)
	}
	w.Tick(func(id string, b []byte) {
		if bytes.HasPrefix(b, []byte(`{"type":"echoes"`)) {
			t.Fatal("old sample reached reconnected pilot")
		}
	})
	p = w.registry["listener"]
	p.grid.dock(p)
	if m := readBeam(t, w, p, base); m.Problem == "" {
		t.Fatal("docked array")
	}
}

func TestRadioSweepTraffic(t *testing.T) {
	// Sample every crossing shape in each direction, including the phase
	// before and after a gate handover. Keep calculations in kilometre space.
	var reference *bufio.Writer
	if name := os.Getenv("STARWAKE_POSITION_CHECK"); name != "" {
		f, err := os.OpenFile(name, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
		if err != nil {
			t.Fatal(err)
		}
		reference = bufio.NewWriter(f)
		defer func() {
			if err := reference.Flush(); err != nil {
				t.Error(err)
			}
			if err := f.Close(); err != nil {
				t.Error(err)
			}
		}()
	}
	h := sha256.New()
	var buf [16]byte
	n, transfer, local := 0, 0, 0
	for id, groups := range sailings() {
		for _, l := range groups {
			if l.A%SectorCount != id {
				continue
			}
			n++
			other := l.B % SectorCount
			for j := 0; j < l.Duration*2; j++ {
				tick := int64(l.Epoch + j)
				q := l.phase(tick)
				if q.ticks != 0 && q.ticks != q.total-1 && q.ticks != q.total/2 && q.ticks != q.total/3 {
					continue
				}
				p, way, ok := l.response(id, tick)
				sys := id
				if other != id {
					far, remote, here := l.response(other, tick)
					if ok == here {
						t.Fatal("appeared on both sides or neither", l.Code, tick)
					}
					if here {
						p, way, sys = far, remote, other
					}
				} else if !ok {
					t.Fatal("missing local line", l.Code)
				}
				if way < 0 {
					transfer++
				} else {
					local++
				}
				binary.LittleEndian.PutUint32(buf[0:4], uint32(sys))
				for i, x := range [...]float64{p.x, p.y, p.z} {
					// 100 km cells: far smaller than the narrowest sensor range.
					binary.LittleEndian.PutUint32(buf[4+4*i:], uint32(int32(math.Round(x/100))))
				}
				if reference != nil {
					var data [32]byte
					binary.LittleEndian.PutUint32(data[0:], uint32(sys))
					binary.LittleEndian.PutUint32(data[4:], uint32(way))
					for i, x := range [...]float64{p.x, p.y, p.z} {
						binary.LittleEndian.PutUint64(data[8+8*i:], math.Float64bits(x))
					}
					if _, err := reference.Write(data[:]); err != nil {
						t.Fatal(err)
					}
				}
				h.Write(buf[:])
			}
		}
	}
	t.Logf("PULSE-CHECK %x lines=%d transit=%d local=%d", h.Sum(nil), n, transfer, local)
}

func TestConcurrentSweeps(t *testing.T) {
	w := New()
	p := join(t, w, "sky", 0)
	q := ringPilot(t, w, 0, 16, "green", "s3")
	ringPilot(t, w, 16, 0, "orange", "s3")
	a, b := beamAt(0, 0, 34, 250, 24), beamAt(0, 34, 0, 270, 24)
	var wg sync.WaitGroup
	for i := 0; i < 3; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for j := 0; j < 100; j++ {
				w.Command(p.ID, a)
				w.Command(q.ID, b)
				w.Command("orange", beamAt(16, gateGrid(16, 0), 0, 800, 18))
			}
		}()
	}
	for i := 0; i < 100; i++ {
		w.Step(func(_ string, _ []byte) {}, 2)
	}
	wg.Wait()
}
