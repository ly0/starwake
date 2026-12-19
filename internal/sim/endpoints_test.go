package sim

import (
	"bufio"
	"encoding/binary"
	"io"
	"math"
	"os"
	"strconv"
	"testing"
)

// Sweep both directions of every home-port leg and all explicit radial
// options. The optional file is consumed by tests/endpoints.mjs, which
// computes the positions independently from the serialized star chart.
func TestPilotArc(t *testing.T) {
	var out io.Writer = io.Discard
	if name := os.Getenv("STARWAKE_PILOT_CHECK"); name != "" {
		dest, err := os.OpenFile(name, os.O_CREATE|os.O_WRONLY|os.O_EXCL, 0600)
		if err != nil {
			t.Fatal(err)
		}
		encoder := bufio.NewWriter(dest)
		defer func() {
			if err := encoder.Flush(); err != nil {
				t.Error(err)
			}
			if err := dest.Close(); err != nil {
				t.Error(err)
			}
		}()
		out = encoder
	}
	var count [7]int
	lastID, lastFrom := -1, -1
	var z sector
	var p pilot
	n := 0
	check := func(id, from, to, mode int) {
		if id != lastID || from != lastFrom {
			z.info.ID, z.info.Orbit = id, from
			z.gate, z.port = Entity{}, Entity{}
			if exitAt(id, from) >= 0 {
				z.gate = radialAnchor(id, from)
				z.gate.Kind = "gate"
			} else {
				z.port = radialAnchor(id, from)
			}
			lastID, lastFrom = id, from
		}
		p.ID = "ship-" + strconv.Itoa(n)
		p.voyage.To = to
		p.OrbitKM, p.Lane, p.Fix = 0, 0, nil
		p.ship.X, p.ship.Y, p.ship.Z = float64((n*7)%41-20)*.5, float64((n*13)%61-30)*.5, float64((n*5)%13-6)*.5
		hub := radialAnchor(id, to)
		if mode == 6 {
			p.Fix = &bookmark{ID: id, Orbit: to, X: 3.75, Y: -4.22, Z: 7.37}
		} else if mode != 0 {
			p.Lane, p.OrbitKM = mode-1, 7
		}
		track := z.pilotTrack(&p)
		a := z.chartPosition(&p.ship)
		end := landingPoint(p.ID, id, from, to, &hub, p.OrbitKM, p.Lane, p.Fix)
		b := waySpace(id, to).add(offsetAtGrid(end, &hub))
		if track.at(0) != a || track.at(1) != b || math.IsNaN(track.at(.5).x) {
			t.Fatal("handover", id, from, to, mode)
		}
		if mode == 0 && exitAt(id, to) < 0 {
			prior := math.Hypot(hub.X-math.Cos(2.399963), hub.Y-math.Sin(2.399963))
			if math.Abs(math.Hypot(end.x-hub.X, end.y-hub.Y)-prior) > 1e-10 {
				t.Fatal("changed pad range", id, from, to)
			}
		}
		km := b.sub(a).length()
		if km < 1000 {
			t.Fatal("invalid leg", id, from, to, km)
		}
		count[mode]++
		var record [8 + 13*24]byte
		binary.LittleEndian.PutUint32(record[:], uint32(id))
		record[4], record[5], record[6] = byte(from), byte(to), byte(mode)
		for j, d := range [...]float64{0, 0.2, 13, 50, 164, 707, km * .5, km - 707, km - 164, km - 50, km - 13, km - .2, km} {
			q := track.at(d / km)
			remain := math.Min(q.sub(a).length(), q.sub(b).length())
			if math.Abs(remain-math.Min(d, km-d)) > .00002 {
				t.Fatal("non-radial", id, from, to, j, d, km, remain)
			}
			for k, x := range [...]float64{q.x, q.y, q.z} {
				binary.LittleEndian.PutUint64(record[8+j*24+k*8:], math.Float64bits(x))
			}
		}
		if _, err := out.Write(record[:]); err != nil {
			t.Fatal(err)
		}
		n++
	}
	for id, s := range geo.Stars {
		for to := 1; to < len(s.Ways); to++ {
			check(id, 0, to, 0)
			check(id, to, 0, 0)
			if exitAt(id, to) >= 0 || hasStation(id, to) {
				for mode := 1; mode <= 6; mode++ {
					check(id, 0, to, mode)
				}
			}
		}
		for _, i := range s.Gates {
			for _, j := range s.Gates {
				if i != j && s.Ways[i][2] != 0 && s.Ways[i][2] == s.Ways[j][2] {
					check(id, i, j, 0)
				}
			}
		}
	}
	t.Log("PILOT-ARC", n, count)
}

func TestArrivalArcUnaffectedByTraffic(t *testing.T) {
	w := New()
	p := join(t, w, "swallow", 0)
	gate := gateGrid(0, 16)
	order := func(to int) {
		p.Energy = 100
		from := p.grid.info.Orbit
		w.Command(p.ID, Command{Op: "transferOrbit", Origin: 1, Item: from, Value: to})
		steps(w, spoolTicks)
		if !p.crossing() {
			t.Fatal("no flight", p.Action)
		}
		path := p.grid.pilotTrack(p)
		if path.at(0) != p.grid.chartPosition(&p.ship) {
			t.Fatal("departure moved")
		}
		// Change the destination population while the pilot is in transit.
		join(t, w, "visitor"+strconv.Itoa(to), 0)
		steps(w, p.voyage.Frames)
		if p.grid.info.Orbit != to || p.grid.chartPosition(&p.ship) != path.at(1) {
			t.Fatal("arrived off course", to, p.grid.chartPosition(&p.ship), path.at(1))
		}
	}
	order(gate)
	order(0)
}
