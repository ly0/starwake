package sim

import (
	"encoding/json"
	"math"
	"os"
	"strconv"
	"testing"
)

// Feed an independent renderer a complete snapshot plus the expected
// chart-coordinate centres sampled by the world. No test-only commands.
func TestWingCoordinates(t *testing.T) {
	path := os.Getenv("STARWAKE_WING_CHECK")
	if path == "" {
		t.Skip("export for tests/lineup.mjs")
	}
	dest, err := os.OpenFile(path, os.O_CREATE|os.O_WRONLY|os.O_EXCL, 0600)
	if err != nil {
		t.Fatal(err)
	}
	defer dest.Close()
	enc := json.NewEncoder(dest)
	for id, s := range geo.Stars {
		var exits []int
		for i := range s.Ways {
			if exitAt(id, i) >= 0 || hasStation(id, i) {
				exits = append(exits, i)
			}
		}
		if len(exits) < 2 {
			continue
		}
		origin := id % len(exits)
		from, to := exits[origin], exits[(origin+1+id/len(exits)%(len(exits)-1))%len(exits)]
		l := ConvoyLeg{1, id, from, to}
		var z sector
		z.info.ID, z.info.Orbit = id, from
		hub := radialAnchor(id, from)
		if exitAt(id, from) >= 0 {
			z.gate = hub
			z.gate.Kind = "gate"
		} else {
			z.port = hub
			z.port.Kind = "station"
			z.port.Variant = codex.Sectors[id%len(codex.Sectors)].PortClass
		}
		size := 2 + id%11
		wing := &Wing{Seats: make([]WingSeat, size), Pace: id % 8}
		e := make([]Entity, size)
		paths := make([]foldTrack, size)
		for i := range e {
			name := "r" + strconv.Itoa(i)
			wing.Seats[i] = l.seat(name, i)
			// Heading-independent coordinates, already rounded to the network's
			// precision. Include vertical offsets, all hulls and non-hub starts.
			r := 2.3 * math.Sqrt(float64(i))
			az := float64(id+i) * 2.39996323
			rnd := func(x float64) float64 { return math.Round(x*100) / 100 }
			e[i] = Entity{ID: name, Kind: "player", Action: "cross", Target: wayTarget(to), Class: (i + id) % 8, X: rnd(hub.X + 1 + r*math.Cos(az)), Y: rnd(hub.Y - 1 + r*math.Sin(az)), Z: rnd(r * .35 * math.Sin(2*az))}
			if geo.WarpSpeed[e[i].Class] < geo.WarpSpeed[wing.Pace] {
				wing.Pace = e[i].Class
			}
			p := pilot{Self: Self{ID: name, Wing: wing}, ship: e[i], sector: id, voyage: transit{To: to}}
			paths[i] = z.pilotTrack(&p)
		}
		flight := nominalCourse(id, from, to, wing.Pace)
		if flight == nil {
			t.Fatal("no wing course", id, from, to)
		}
		frames := flight.Ticks
		head := (id / 2) % size
		if err := enc.Encode([]any{id, from, to, head, frames, wing, e}); err != nil {
			t.Fatal(err)
		}
		positions := make([][3]float64, size)
		for _, n := range []int{0, 1, 3, 5, frames / 3, frames / 2, frames - 5, frames - 3, frames - 1, frames} {
			f := flight.fraction(float64(n)/float64(frames), orbitAU(id, from, to)*kmAU*1000)
			own := paths[head].at(f)
			for j, track := range paths {
				d := track.at(f).sub(own)
				positions[j] = [3]float64{d.x, d.z, d.y}
			}
			if err := enc.Encode([]any{n, f, positions}); err != nil {
				t.Fatal(err)
			}
		}
	}
}
