package sim

import (
	"encoding/json"
	"math"
	"os"
	"testing"
)

// Exercise all systems with a fitted and an unfitted drive, in both
// directions. The optional stream is read by tests/courseclock.mjs using
// the same client catalogue as a browser. No edit of the public chart.
func TestDistanceClock(t *testing.T) {
	var report *json.Encoder
	if filename := os.Getenv("SW_DISTANCE_SAMPLES"); filename != "" {
		f, err := os.Create(filename)
		if err != nil {
			t.Fatal(err)
		}
		defer f.Close()
		report = json.NewEncoder(f)
	}
	n, clear, edges := 0, 0, 0
	var maxErr float64
	for id, star := range geo.Stars {
		// Distribute routes across all kinds of published endpoints.
		a, b := id%len(star.Ways), star.Gates[id%len(star.Gates)]
		if a == b {
			a = (a + 1) % len(star.Ways)
		}
		for direction := 0; direction < 2; direction++ {
			a, b = b, a
			au := orbitAU(id, a, b)
			for mode := 0; mode < 2; mode++ {
				h := (id*53 + direction*7 + mode*23) % vehicleCount
				rate, cruise := geo.WarpSpeed[h], nominalSpeed(h)
				if mode != 0 {
					rate *= 1.125
					cruise *= 1.21
				}
				f := inboundCurve(au*kmAU*1000, rate, cruise)
				if f == nil || f.Ticks <= 1 {
					t.Fatal("clock", id, a, b, h)
				}
				tick := nearestFlightSample(f, au, .5)
				p := &pilot{grid: &sector{}, sector: id, voyage: transit{To: b, Frames: f.Ticks}}
				p.grid.info.Orbit = a
				p.Inbound = f
				for off := -1; off <= 1; off++ {
					p.slipTicks = tick + off
					if p.passingHalfway() != (off == 0) {
						t.Fatal("wrong survey sample", id, a, b, tick, off)
					}
				}
				u := p.crossingFraction(tick)
				path := foldTrack{from: gridOrigin(id, a), to: gridOrigin(id, b)}
				point := path.at(u)
				if mode == 1 {
					corner := 1 + id%8
					point = point.add(cellBias(corner).mul(localLimitKM / chordShift))
				}
				key, v, ok := markByDistance(id, a, b, u, point)
				if !ok || !onChord(key) || key*SectorCount+id >= 1<<53 {
					t.Fatal("address", id, a, b, key, u)
				}
				mirror, _, ok := markByDistance(id, b, a, 1-u, point)
				if !ok || key != mirror {
					t.Fatal("direction", id, a, b, key, mirror, u)
				}
				r, ok := readChord(id, key)
				if !ok || r != v {
					t.Fatal("unstable anchor", id, a, b, key, r, v)
				}
				delta := point.sub(r.point)
				if !inVolume(delta.x, delta.y, delta.z) {
					t.Fatal("outside navigation box", id, a, b, key, delta)
				}
				maxErr = max(maxErr, point.sub(r.point.add(delta)).length())
				if v.clear(id) {
					clear++
				}
				if (key-chordBase)/chordSteps%chordCells != 0 {
					edges++
				}
				if report != nil {
					row := []any{id, a, b, h, key, r.point.x, r.point.y, r.point.z, tick, u, f.Ticks, f.speed(float64(tick) / float64(f.Ticks)), rate, cruise}
					if err := report.Encode(row); err != nil {
						t.Fatal(err)
					}
				}
				n++
			}
		}
	}
	if n != SectorCount*4 || edges == 0 || clear < n*9/10 || maxErr > .00001 {
		t.Fatal(n, edges, clear, maxErr)
	}
	t.Logf("%d courses, %d clear, %d off-centre, max reconstruction error %g km", n, clear, edges, maxErr)
}

func TestDistanceBounds(t *testing.T) {
	for _, i := range []int{chordBase - 1, chordBase, chordBase + chordSteps, chordLimit - 1, chordLimit} {
		if _, ok := readChord(0, i); ok {
			t.Fatal("invalid bin", i)
		}
	}
	for _, value := range []float64{math.Inf(1), math.NaN(), -1, 0, 1, 2} {
		if _, _, ok := markByDistance(0, 0, 1, value, axis3{}); ok {
			t.Fatal("invalid part", value)
		}
	}
	for _, point := range []axis3{{math.NaN(), 0, 0}, {0, math.Inf(-1), 0}, {1e12, 1e12, 1e12}} {
		if _, _, ok := markByDistance(0, 0, 1, .5, point); ok {
			t.Fatal("invalid point", point)
		}
	}
}

func TestDistanceCloseBookmarks(t *testing.T) {
	// Use two valid but distinct addresses on the same interplanetary
	// chord. A different key alone must not enable a short transit.
	a, b := 0, gateGrid(0, 16)
	start := (foldTrack{from: gridOrigin(0, a), to: gridOrigin(0, b)}).at(.5)
	key, _, ok := markByDistance(0, a, b, .5, start)
	if !ok || !validPosition(0, key) || !validPosition(0, key+1) {
		t.Fatal(key)
	}
	w := New()
	seed := profile{Version: 1, Sector: 0, Orbit: key, Level: 1, Hull: 150, Shield: 100, Energy: 100}
	if err := w.Join("delta", "delta", 0, seed.encode()); err != nil {
		t.Fatal(err)
	}
	p := w.registry["delta"]
	if p.grid.info.Orbit != key {
		t.Fatal("stale start", p.grid.info.Orbit)
	}
	d := waySpace(0, key+1).sub(waySpace(0, key))
	p.ship.X, p.ship.Y, p.ship.Z = 0, 0, 0
	target := func(km float64) bookmark {
		return bookmark{key + 1, 0, "近距标记", km - d.x, d.y, -d.z}
	}
	for _, km := range []float64{0, 10, 149.999} {
		fix := target(km)
		p.Markers = []bookmark{fix}
		action, energy := p.Action, p.Energy
		w.Command(p.ID, backToMark(fix, 0, key))
		if p.Action != action || p.Energy != energy || p.Inbound != nil || p.voyage.To != 0 {
			t.Fatal("near warp", km, p.Self)
		}
	}
	if p.grid.startSignalLeg(p, key+1, 0) {
		t.Fatal("short signal warp")
	}
	fix := target(150)
	p.Markers = []bookmark{fix}
	w.Command(p.ID, backToMark(fix, 0, key))
	if p.Action != "spool" || p.Inbound == nil || math.Abs(p.Inbound.Metres-150000) > .001 || p.Inbound.Ticks <= 1 {
		t.Fatal("min warp rejected", p.Action, p.Inbound, p.notices)
	}
	for i := 0; i < 400 && p.Action == "spool"; i++ {
		w.Tick(nil)
	}
	if p.Action != "cross" || p.Inbound == nil || p.Inbound.Ticks <= 1 {
		t.Fatal("no physical flight", p.Action, p.notices)
	}
	steps(w, p.Inbound.Ticks)
	if p.grid.info.Orbit != key+1 || p.Action != "idle" {
		t.Fatal(p.grid.info.Orbit, p.Action, p.notices)
	}
}
