package sim

import (
	"bytes"
	"crypto/sha256"
	"encoding/binary"
	"encoding/json"
	"math"
	"testing"
)

func TestLandingRange(t *testing.T) {
	w := New()
	p := join(t, w, "Morning", 0)
	idx := gateGrid(0, 16)
	goTo := func(to, km int) {
		t.Helper()
		here := p.grid.info.Orbit
		w.Command(p.ID, Command{Op: "arrivalOrbit", RangeKM: km, Value: to, Item: here, Origin: 1, X: 333, Y: 444})
		if p.Action != "spool" || p.OrbitKM != km {
			t.Fatal("range not armed", p.Action, p.OrbitKM)
		}
		steps(w, spoolTicks)
		if p.Action != "cross" || p.OrbitKM != km {
			t.Fatal("lost range when starting transfer")
		}
		if p.Energy != 100-foldCost(0, here, to, p.Class) {
			t.Fatal("cost", p.Energy)
		}
		w.Command(p.ID, Command{Op: "arrivalOrbit", RangeKM: 11, Value: to, Item: here, Origin: 1})
		w.Command(p.ID, Command{Op: "stop"})
		if p.OrbitKM != km || p.grid.info.Orbit != here || p.Action != "cross" {
			t.Fatal("changed underway")
		}
		steps(w, flightTime(0, here, to)-1)
		if p.grid.info.Orbit != here {
			t.Fatal("early arrival")
		}
		w.Tick(nil)
		if p.grid.info.Orbit != to || p.OrbitKM != 0 || p.Action != "idle" || p.Docked || p.receiving() || p.sector != 0 || p.Speed != 100 {
			t.Fatalf("incorrect warp exit: %#v", p.Self)
		}
		hub := &p.grid.port
		if p.grid.gate.Kind == "gate" {
			hub = &p.grid.gate
		}
		if km > 0 && math.Abs(distance(&p.ship, hub)-float64(km)) > 1e-10 {
			t.Fatal("requested vs delivered", km, distance(&p.ship, hub))
		}
		p.Energy = 100
	}
	goTo(idx, 40)
	goTo(18, 1)
	w.Command(p.ID, Command{Op: "dock"})
	w.Tick(nil)
	if p.Docked {
		t.Fatal("accepted residual speed at 1 km")
	}
	requireBerth(t, w, 48, p)
	steps(w, p.PortClock.Hold)
	w.Command(p.ID, Command{Op: "undock"})
	goTo(0, 40)
	old := p.ship
	save := w.Leave(p.ID)
	if err := w.Join(p.ID, p.ID, 0, save); err != nil {
		t.Fatal(err)
	}
	p = w.registry[p.ID]
	if p.ship.X != old.X || p.ship.Y != old.Y || p.OrbitKM != 0 {
		t.Fatal("range changed across reconnect")
	}
	goTo(idx, 2)
	steps(w, 5)
	if p.sector != 0 || p.receiving() {
		t.Fatal("jumped without explicit instruction")
	}
	w.Command(p.ID, Command{Op: "jump", Value: 16, Origin: 1})
	w.Tick(nil)
	if p.sector != 16 || !p.receiving() || math.Abs(distance(&p.ship, &p.grid.gate)-gateArrivalKM) > 1e-10 {
		t.Fatal("incorrect paired gate arrival")
	}
}

func TestLandingValidation(t *testing.T) {
	w := New()
	p := join(t, w, "Test", 0)
	idx := gateGrid(0, 16)
	for _, c := range []Command{
		{Op: "arrivalOrbit", Value: idx, Origin: 1, RangeKM: 1},
		{Op: "arrivalOrbit", Value: idx, Origin: 1, RangeKM: -1},
		{Op: "arrivalOrbit", Value: idx, Origin: 1, RangeKM: 101},
		{Op: "arrivalOrbit", Value: idx, Origin: 1, RangeKM: 0},
		{Op: "arrivalOrbit", Value: idx, Origin: 1, Item: 1, RangeKM: 12},
		{Op: "arrivalOrbit", Value: idx, Origin: 2, RangeKM: 5},
		{Op: "arrivalOrbit", Value: 18, Origin: 1, RangeKM: 0},
		{Op: "arrivalOrbit", Value: 18, Origin: 1, RangeKM: 102},
		{Op: "arrivalOrbit", Value: 0, Origin: 1, RangeKM: 6},
		{Op: "arrivalOrbit", Value: 1, Origin: 1, RangeKM: 6},
		{Op: "arrivalOrbit", Value: -1, Origin: 1, RangeKM: 12},
		{Op: "arrivalOrbit", Value: 500, Origin: 1, RangeKM: 12},
		{Op: "jump", Value: 16, Origin: 1, RangeKM: 2},
		{Op: "transferOrbit", Value: idx, Origin: 1, RangeKM: 2},
	} {
		w.Command(p.ID, c)
		if p.Action != "idle" || p.OrbitKM != 0 || p.Energy != 100 {
			t.Fatal("bad landing accepted", c)
		}
	}
	valid := Command{Op: "arrivalOrbit", Value: idx, Origin: 1, RangeKM: 9}
	p.Energy = foldCost(0, 0, idx, p.Class) - 1
	w.Command(p.ID, valid)
	if p.Action != "idle" || p.Energy != foldCost(0, 0, idx, p.Class)-1 {
		t.Fatal("energy")
	}
	p.Energy = 100
	w.Command(p.ID, valid)
	steps(w, spoolTicks-1)
	w.Command(p.ID, Command{Op: "stop"})
	if p.OrbitKM != 0 || p.Energy != 100 || p.Action != "idle" {
		t.Fatal("spool cancellation")
	}
	transfer(t, w, p, idx)
	if math.Abs(distance(&p.ship, &p.grid.gate)-gateDropKM) > 1e-10 {
		t.Fatal("persisted cancelled range")
	}
}

func TestLandingVolumes(t *testing.T) {
	w := New()
	ports, gates := 0, 0
	digest := sha256.New()
	var point [8]byte
	n := 0
	for id, a := range geo.Stars {
		for i := range a.Ways {
			if !hasStation(id, i) && exitAt(id, i) < 0 {
				continue
			}
			var z sector
			z.info.ID, z.info.Orbit = id, i
			z.port.X, z.port.Y = -7, 5
			z.world = w
			hub := &z.port
			minKM := 1
			if dest := exitAt(id, i); dest >= 0 {
				z.gateVolume(dest)
				hub = &z.gate
				minKM = 2
				gates++
			} else {
				z.approaches()
				ports++
			}
			for _, key := range []string{"North", "方舟", "Gate-2"} {
				for km := minKM; km <= maxArrivalKM; km++ {
					r := float64(km) + hub.rim()
					// Both sides compare the planned traffic lane before any
					// station collision correction. Gate lanes always clear the rim.
					q, valid := radialPoint(key, id, 0, i, hub, r, laneTraffic)
					if !valid {
						t.Fatal("traffic outside the volume", id, i)
					}
					x, y := q.x, q.y
					// The client-side test checks all predicted points against
					// server plans, rounding coordinates to metres.
					binary.LittleEndian.PutUint32(point[:4], uint32(int32(math.Round(x*1000))))
					binary.LittleEndian.PutUint32(point[4:], uint32(int32(math.Round(y*1000))))
					digest.Write(point[:])
					n++
					if math.Abs(x) > localLimitKM || math.Abs(y) > localLimitKM || math.Abs(math.Hypot(x-hub.X, y-hub.Y)-r) > 1e-10 {
						t.Fatal("invalid point", id, i, x, y)
					}
				}
			}
		}
	}
	if gates != 11088 || ports != 15206 {
		t.Fatal("coverage", gates, ports)
	}
	t.Log(ports, "station and", gates, "gate beacons")
	t.Logf("Landing points %d %x", n, digest.Sum(nil))
}

// The first published ship is already braking. Its position must not
// overwrite the actual endpoint, or leak the private course to a bystander.
func TestEmergenceReceipt(t *testing.T) {
	w := New()
	p := join(t, w, "Traverse", 0)
	other := join(t, w, "Neighbour", 0)
	idx := gateGrid(0, 16)
	w.Command(p.ID, Command{Op: "arrivalOrbit", Value: idx, Item: 0, Origin: 1, RangeKM: 12, Lane: 2})
	if p.Action != "spool" {
		t.Fatal(p.Action)
	}
	steps(w, spoolTicks+flightTime(0, 0, idx))
	if p.Emergence == nil {
		t.Fatal("missing transfer")
	}
	got := *p.Emergence
	if got.Frame != w.frame || got.Hub != p.grid.gate.ID || got.System != 0 || got.From != 0 || got.To != idx || got.KM != 12 || got.Lane != 2 {
		t.Fatal(got)
	}
	for i, k := range []float64{p.ship.X, p.ship.Y, p.ship.Z} {
		if math.Abs(float64(got.Point[i])/1e6-k) > .000000501 {
			t.Fatal(k, got.Point[i])
		}
	}
	var sent int
	witness := func(id string, b []byte) {
		if !bytes.Contains(b, []byte(`"emergence"`)) {
			return
		}
		if id == other.ID || id != p.ID || IsPackedSelf(b) {
			t.Fatal("receipt not private")
		}
		var owner Self
		if err := json.Unmarshal(b, &owner); err != nil || owner.Emergence == nil || *owner.Emergence != got || owner.ID != p.ID {
			t.Fatal("bad receipt", err)
		}
		sent++
	}
	w.Tick(witness)
	if sent != 1 || p.Speed >= 100 || distance(&p.ship, &p.grid.gate) >= 12 {
		t.Fatal("braking", sent, p.Speed)
	}
	if IsPackedSelf(p.Self.packet(true)) || bytes.Contains(w.Snapshot()[p.ID], []byte("emergence")) {
		t.Fatal("transient receipt needs owner packet only")
	}
	steps(w, 14)
	w.Tick(witness)
	if sent != 2 || p.Emergence == nil || *p.Emergence != got {
		t.Fatal("unstable receipt", sent)
	}
	w.Tick(witness)
	if p.Emergence != nil || sent != 2 {
		t.Fatal("stale receipt", sent)
	}
}
