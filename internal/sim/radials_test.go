package sim

import (
	"crypto/sha256"
	"encoding/binary"
	"math"
	"testing"
)

func TestRadialOrders(t *testing.T) {
	w := New()
	p := join(t, w, "Cumulus", 0)
	gate := gateGrid(0, 16)
	for _, c := range []Command{
		{Op: "arrivalOrbit", Value: gate, Lane: -1, Origin: 1, RangeKM: 7},
		{Op: "arrivalOrbit", Value: gate, Lane: 5, Origin: 1, RangeKM: 7},
		{Op: "arrivalOrbit", Value: gate, Lane: 257, Origin: 1, RangeKM: 7},
		{Op: "arrivalOrbit", Value: gate, Lane: laneAbove, Origin: 1, RangeKM: 1},
		{Op: "arrivalOrbit", Value: gate, Lane: laneOrigin, Origin: 1, Item: 2, RangeKM: 7},
		{Op: "arrivalOrbit", Value: gate, Lane: laneOrigin, Origin: 2, RangeKM: 7},
		{Op: "arrivalOrbit", Value: 3, Lane: laneReference, Origin: 1, RangeKM: 10},
		{Op: "arrivalOrbit", Value: 0, Lane: laneOrigin, Origin: 1, RangeKM: 10},
		{Op: "transferOrbit", Value: gate, Lane: laneAbove, Origin: 1},
		{Op: "jump", Value: 16, Lane: laneBelow, Origin: 1},
		{Op: "dock", Value: 18, Lane: laneOrigin, Origin: 1},
	} {
		w.Command(p.ID, c)
		if p.Lane != 0 || p.OrbitKM != 0 || p.Action != "idle" || p.Energy != 100 {
			t.Fatal("accepted invalid bearing", c)
		}
	}
	w.Command(p.ID, Command{Op: "arrivalOrbit", Value: gate, Lane: laneAbove, Origin: 1, RangeKM: 15})
	steps(w, spoolTicks-1)
	w.Command(p.ID, Command{Op: "stop"})
	if p.Lane != 0 || p.Action != "idle" || p.OrbitKM != 0 || p.Energy != 100 || p.grid.outer[gate-1] != nil {
		t.Fatal("cancellation touched destination")
	}
	fly := func(to, km, lane int) axis3 {
		t.Helper()
		from := p.grid.info.Orbit
		p.Energy = 100
		hub := radialAnchor(0, to)
		want, ok := radialPoint(p.ID, 0, from, to, &hub, float64(km)+hub.rim(), lane)
		if !ok {
			t.Fatal("bad test landing", from, to, lane)
		}
		w.Command(p.ID, Command{Op: "arrivalOrbit", Value: to, Origin: 1, Item: from, RangeKM: km, Lane: lane, X: 113, Y: -991, Z: 88})
		if p.Lane != lane || p.Action != "spool" || p.OrbitKM != km {
			t.Fatal("lost plan while aligning", p.Action, p.notices)
		}
		steps(w, max(1, p.Alignment.Left))
		w.Command(p.ID, Command{Op: "stop"})
		w.Command(p.ID, Command{Op: "arrivalOrbit", Value: to, Origin: 1, Item: from, RangeKM: 5, Lane: laneBelow})
		if p.Lane != lane || p.OrbitKM != km || p.Action != "cross" || p.grid.info.Orbit != from {
			t.Fatal("changed in flight")
		}
		steps(w, flightTime(0, from, to))
		if p.Lane != 0 || p.OrbitKM != 0 || p.Action != "idle" || p.Docked || p.grid.info.Orbit != to || p.receiving() || p.Speed != 100 {
			t.Fatal("bad handover", from, to, p.Speed, p.Action, p.Phase)
		}
		got := axis3{p.ship.X, p.ship.Y, p.ship.Z}
		// Keep the chosen radius even for an inbound ray occluded by
		// actual structure. TestSurfaceComparison checks screen parity.
		want = servedPoint(0, to, &hub, want, float64(km)+hub.rim())
		if got != want || math.Abs(distance(&hub, &p.ship)-float64(km)) > 1e-10 || p.grid.solid().occupied(got, p.flightSpace().radius) {
			t.Fatal(got, want)
		}
		return got.sub(axis3{hub.X, hub.Y, hub.Z})
	}
	gateRadius := float64(gateRim(0, 16)) / 1000
	q := fly(gate, 10, laneOrigin)
	if math.Abs(q.z/(10+gateRadius)*10-.57) > .005 {
		t.Fatal("bearing to port", q)
	}
	if q := fly(18, 10, laneReference); math.Abs(q.z+1.49) > .005 {
		t.Fatal("satellite", q)
	}
	if q := fly(gate, 10, laneReference); math.Abs(q.z/(10+gateRadius)*10+4.25) > .005 {
		t.Fatal("counterpart", q)
	}
	if q := fly(0, 40, laneAbove); q != (axis3{z: 40}) {
		t.Fatal("above", q)
	}
	if q := fly(gate, 2, laneBelow); q != (axis3{z: -(2 + gateRadius)}) {
		t.Fatal("below", q)
	}
	if q := fly(0, 10, laneTraffic); q.z != 0 {
		t.Fatal("inherited altitude")
	}
	fly(gate, 40, laneAbove)
	fly(0, 1, laneReference)
	w.Command(p.ID, Command{Op: "dock"})
	w.Tick(nil)
	if p.Docked {
		t.Fatal("no braking at vertical arrival")
	}
	requireBerth(t, w, 48, p)
}

// Exhaust each distinct direction. Zenith, nadir and the reference ray
// do not vary with the origin. The inbound bearing varies for every pair.
func TestRadialVolumes(t *testing.T) {
	if testing.Short() {
		t.Skip("all origin and destination combinations")
	}
	hash := sha256.New()
	buf := make([]byte, 0, 12288)
	n, bad, axes, ports, gates, limited := 0, 0, 0, 0, 0, 0
	first := true
	for id, a := range geo.Stars {
		for to := range a.Ways {
			minKM := 1
			if exitAt(id, to) >= 0 {
				minKM = 2
				gates++
			} else if hasStation(id, to) {
				ports++
			} else {
				continue
			}
			hub := radialAnchor(id, to)
			base := axis3{hub.X, hub.Y, hub.Z}
			for lane := laneOrigin; lane <= laneReference; lane++ {
				for from := range a.Ways {
					if to == from {
						continue
					}
					axes++
					out := false
					for km := minKM; km <= maxArrivalKM; km++ {
						p, ok := radialPoint("Star", id, from, to, &hub, float64(km)+hub.rim(), lane)
						if math.Abs(p.sub(base).length()-hub.rim()-float64(km)) > 1e-10 {
							t.Fatal("range", id, from, to, lane, p)
						}
						inside := math.Abs(p.x) <= localLimitKM && math.Abs(p.y) <= localLimitKM && math.Abs(p.z) <= localLimitKM
						if ok != inside || !inside && km <= 20 || out && inside {
							t.Fatal("local volume", id, from, to, lane, km, p)
						}
						if !ok {
							if !out {
								limited++
							}
							out = true
							bad++
							if first {
								t.Logf("outside %d %d %d lane=%d km=%d", id, from, to, lane, km)
								first = false
							}
							continue
						}
						for _, x := range [...]float64{p.x, p.y, p.z} {
							buf = binary.LittleEndian.AppendUint32(buf, uint32(int32(math.Round(x*1000))))
						}
						if len(buf) == cap(buf) {
							hash.Write(buf)
							buf = buf[:0]
						}
						n++
					}
					if lane != laneOrigin {
						break
					}
				}
			}
		}
	}
	hash.Write(buf)
	if gates != 11088 || ports != 15206 || limited != 0 || bad != 0 || n != 79657428 {
		t.Fatal(gates, ports, limited, bad)
	}
	t.Logf("RADIAL-CHECK %x directions=%d points=%d limited=%d rejected=%d", hash.Sum(nil), axes, n, limited, bad)
}

func TestRadialLocalLimit(t *testing.T) {
	w := New()
	p := join(t, w, "Lacerta", 0)
	transfer(t, w, p, 38)
	p.Energy = 100
	c := Command{Op: "arrivalOrbit", Value: 5, Item: 38, Origin: 1, RangeKM: 101, Lane: laneOrigin}
	w.Command(p.ID, c)
	if p.Action != "idle" || p.Lane != 0 || p.OrbitKM != 0 || p.Energy != 100 {
		t.Fatal("accepted a radius beyond the selectable maximum")
	}
	c.RangeKM = 100
	w.Command(p.ID, c)
	if p.Action != "spool" || p.OrbitKM != 100 || p.Lane != laneOrigin {
		t.Fatal("last whole kilometre is in the volume")
	}
	steps(w, spoolTicks+flightTime(0, 38, 5))
	if p.grid.info.Orbit != 5 || math.Abs(distance(&p.ship, &p.grid.port)-100) > 1e-10 {
		t.Fatal("altered inbound range")
	}
}
