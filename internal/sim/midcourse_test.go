package sim

import (
	"encoding/json"
	"math"
	"os"
	"testing"
)

func TestMidcourseSharedDrop(t *testing.T) {
	w := New()
	one := join(t, w, "north", 0)
	two := join(t, w, "south", 0)
	gate := gateGrid(0, 16)
	depart := Command{Op: "transferOrbit", Origin: 1, Value: gate}
	pair := []*pilot{one, two}
	for _, p := range pair {
		w.Command(p.ID, depart)
	}
	frames := flightTime(0, 0, gate)
	tick := frames * 2 / 5
	if tick < 1 {
		t.Fatal(frames)
	}
	steps(w, spoolTicks+tick)
	at := one.grid.pilotTrack(one).at(one.crossingFraction(tick))
	mark := Command{Op: "bookmark", Mode: "pass", Origin: 1, Value: gate, Note: "环带前方", X: 48, Z: -48}
	stale := mark
	stale.Value++
	w.Command(one.ID, stale)
	if len(one.Markers) != 0 {
		t.Fatal("stale leg")
	}
	for _, p := range pair {
		before := p.Self
		w.Command(p.ID, mark)
		w.Command(p.ID, mark)
		if p.Action != "cross" || p.Phase != before.Phase || p.Energy != before.Energy || p.slipTicks != tick || len(p.Markers) != 1 {
			t.Fatal(p.Self, p.Markers, p.notices)
		}
	}
	m := one.Markers[0]
	if m.Orbit != two.Markers[0].Orbit || m == two.Markers[0] {
		t.Fatal("anchors and local offsets", m, two.Markers)
	}
	if validOrbit(0, m.Orbit) || hasStation(0, m.Orbit) || exitAt(0, m.Orbit) != -1 || !validPosition(0, m.Orbit) {
		t.Fatal("charted vs private", m)
	}
	if math.Abs(orbitAU(0, 0, m.Orbit)/orbitAU(0, 0, gate)-one.Phase) < .01 {
		t.Fatal("duration must not substitute for distance")
	}
	steps(w, frames-tick)
	stale = Command{Op: "transferOrbit", Origin: 1, Item: gate, Value: m.Orbit}
	w.Command(one.ID, stale)
	if one.Action != "idle" {
		t.Fatal("raw address accepted")
	}
	for _, p := range pair {
		w.Command(p.ID, backToMark(p.Markers[0], 0, gate))
		if p.Action != "spool" {
			t.Fatal("no approach", p.Self, p.notices)
		}
	}
	for i := 0; i < 50+flightTime(0, gate, m.Orbit) && one.grid.info.Orbit == gate; i++ {
		w.Tick(nil)
	}
	z := one.grid
	if z != two.grid || z.info.Orbit != m.Orbit || len(z.pilots) != 2 || len(w.sectors[0].deep) != 1 {
		t.Fatal("split location", z.info)
	}
	if z.port.Kind != "" || z.gate.Kind != "" || len(z.objects) != 2 || len(z.rocks) != 0 {
		t.Fatal("static site at deep mark")
	}

	actual := func(p *pilot) axis3 {
		return waySpace(p.sector, p.grid.info.Orbit).add(axis3{p.ship.X, -p.ship.Y, p.ship.Z})
	}
	delta := actual(one).sub(at).length()
	if seen := z.chartPosition(&one.ship).sub(at).length(); seen > .009 {
		t.Fatal("public location", seen)
	}
	t.Logf("from Dawn III to gate, tick %d/%d. offset %.3f m, distance %.9f AU, remaining %.9f AU", tick, frames, delta*1000, orbitAU(0, 0, m.Orbit), orbitAU(0, m.Orbit, gate))
	if delta > .000005 {
		t.Fatal("bad return", delta)
	}
	if one.Speed != 100 || two.Speed != 100 {
		t.Fatal("loss of exit momentum")
	}
	for range 3 {
		w.Tick(func(id string, b []byte) {})
	}
	if len(z.entities) != 2 {
		t.Fatal(z.entities)
	}
	want := .1 * 1.8 * (1 - math.Exp(-.6/1.8))
	if math.Abs(actual(one).sub(at).length()-want) > .000005 {
		t.Fatal("post-return coast", actual(one).sub(at).length(), want)
	}
	counts := z.traffic()
	if len(counts) != len(geo.Stars[0].Ways)+1 || counts[len(counts)-1] != 2 {
		t.Fatal("deep traffic", counts)
	}
	if z.specialty() != 0 || !one.Travel.valid() {
		t.Fatal("career")
	}
	if id, way := w.Position(one.ID); id != 0 || way != -1 || w.identify(one.ID, one.ID).Orbit != -1 {
		t.Fatal("private coordinate in roster", id, way)
	}
	observer := join(t, w, "watch", 0)
	if id, way := w.Position(observer.ID); id != 0 || way != 0 {
		t.Fatal("public position", id, way)
	}
	r := readBeam(t, w, observer, beamAt(0, 0, gate, 3600, 12))
	if r.Problem != "" || len(r.Crews) != 1 || r.Crews[0].Local != 2 || r.Crews[0].Crossing != 0 {
		t.Fatal("missing traffic at anchor", r)
	}
	for _, i := range r.Beacons {
		if !validOrbit(0, i) {
			t.Fatal("private anchor in public beacons", i)
		}
	}
	r = readBeam(t, w, one, beamAt(0, m.Orbit, 0, 3600, 12))
	if r.Problem != "" || r.Way != m.Orbit || len(r.Crews) != 1 || r.Crews[0].Local != 1 {
		t.Fatal("sweep from anchor", r)
	}
	w.Leave(observer.ID)
	beforeLeave := actual(one)
	save1, save2 := w.Leave(one.ID), w.Leave(two.ID)
	if len(w.sectors[0].deep) != 0 {
		t.Fatal("empty volume leaked")
	}
	w = New()
	for k, b := range [][]byte{save1, save2} {
		if err := w.JoinSession(pair[k].ID, pair[k].ID, -1, b, "s3"); err != nil {
			t.Fatal(err)
		}
		pair[k] = w.registry[pair[k].ID]
	}
	one, two = pair[0], pair[1]
	if one.grid != two.grid || one.Markers[0] != m || actual(one).sub(beforeLeave).length() > .000005 {
		t.Fatal("reconnect", one.grid == two.grid, one.Markers[0], m, actual(one).sub(beforeLeave).length())
	}
	w.Command(one.ID, Command{Op: "bookmark", Mode: "add", Note: "停船点"})
	if len(one.Markers) != 2 || one.Markers[1].Orbit != m.Orbit {
		t.Fatal("local mark")
	}
	transfer(t, w, one, 0)
	w.Command(two.ID, Command{Op: "dock"})
	steps(w, spoolTicks+flightTime(0, m.Orbit, 0)+60)
	if !two.Docked || two.grid != one.grid || len(w.sectors[0].deep) != 0 || !two.Travel.valid() {
		t.Fatal("home", two.Self, two.Travel)
	}
}

func TestMidcourseAllSystems(t *testing.T) {
	var report *json.Encoder
	if filename := os.Getenv("SW_MIDPOINT_DATA"); filename != "" {
		f, err := os.Create(filename)
		if err != nil {
			t.Fatal(err)
		}
		defer f.Close()
		report = json.NewEncoder(f)
	}
	tested, fast, close := 0, 0, 0
	maxError := 0.
	for id, s := range geo.Stars {
		for hull, code := range markSpeed {
			// One full sweep per drive, including all historical hulls.
			if hull >= legacyShips && fleetSample[code] != hull {
				continue
			}
			a, b := 0, s.Gates[(hull+id)%len(s.Gates)]
			switch hull % 4 {
			case 1:
				a = 2
			case 2:
				a = (hull*7 + id) % len(s.Ways)
			case 3:
				a = s.Gates[0]
				b = s.Gates[len(s.Gates)-1]
			}
			if a == b {
				b = 0
			}
			if a == b {
				b = 1
			}
			n := timetableTicks(id, a, b, hull)
			if n >= 1024 {
				t.Fatal("longest flight exceeds address space", id, hull, n)
			}
			k := max(1, int(math.Round(float64(n)*[]float64{.5, .34, .56, .43, .48, .46, .6, .39}[hull%8])))
			i := flightMark(id, a, b, hull, k, n)
			if flightMark(id, b, a, hull, n-k, n) != i {
				t.Fatal("opposite bearings disagree")
			}
			m, ok := readMidpoint(id, i)
			if !ok {
				t.Fatal(id, a, b, n, hull, k, i)
			}
			if !m.clear(id) {
				close++
				continue
			}
			z := sector{}
			z.info.ID, z.info.Orbit = id, a
			if exitAt(id, a) >= 0 {
				z.gate = radialAnchor(id, a)
				z.gate.Kind = "gate"
			} else {
				z.port = radialAnchor(id, a)
			}
			p := &pilot{grid: &z, sector: id, ship: Entity{X: -48, Y: 48, Z: -48}, voyage: transit{To: b, Frames: n}, slipTicks: k}
			p.ID, p.Class, p.Action, p.Phase = "sail", hull, "cross", float64(k)/float64(n)
			p.Fix = &bookmark{Orbit: b, ID: id, Name: "edge", X: 48, Y: -48, Z: 48}
			z.markInFlight(p, Command{Op: "bookmark", Origin: id + 1, Value: b, Item: a, Mode: "pass", X: 3, Y: 4, Z: 5})
			if len(p.Markers) != 1 || p.Markers[0].Orbit != i {
				t.Fatal(id, i, p.Markers, p.notices)
			}
			q := p.Markers[0]
			v := m.point.add(axis3{q.X, -q.Y, q.Z})
			f := transitFraction(id, a, b, hull, n, p.Phase)
			d := z.pilotTrack(p).at(f).sub(v).length()
			maxError = max(maxError, d)
			if d > .000005 {
				t.Fatal("projection outside 1 cm", d)
			}
			if report != nil {
				if err := report.Encode([]any{id, i, m.a, m.b, m.u, m.point.x, m.point.y, m.point.z, orbitAU(id, 0, i), transitTime(id, i, 0, hull), hull}); err != nil {
					t.Fatal(err)
				}
			}
			if n > 250 {
				fast++
			}
			tested++
		}
	}
	if tested < 29800 {
		t.Fatal("too few usable bearings", tested)
	}
	t.Logf("accepted %d, excluded near celestial or static fix %d, over 250 ticks %d, worst roundtrip %.4f m", tested, close, fast, maxError*1000)
}

func TestMidcourseBoundary(t *testing.T) {
	w := New()
	p := join(t, w, "limit", 0)
	gate := gateGrid(0, 16)
	cmd := Command{Op: "bookmark", Mode: "pass", Origin: 1, Value: gate}
	w.Command(p.ID, cmd)
	w.Command(p.ID, Command{Op: "transferOrbit", Origin: 1, Value: gate})
	w.Command(p.ID, cmd)
	steps(w, spoolTicks+1)
	w.Command(p.ID, cmd)
	if len(p.Markers) != 0 {
		t.Fatal("created within approach", p.Markers)
	}
	n := p.voyage.Frames
	steps(w, n/2-1)
	w.Command(p.ID, cmd)
	if len(p.Markers) != 1 {
		t.Fatal(p.notices)
	}
	i := p.Markers[0].Orbit
	for _, way := range []int{-1, 48, midBase - 1, midBase, midBase + 1023, midLimit - 1, midLimit, 1 << 35, encodeMidpoint(0, gate, 0, 1, n), encodeMidpoint(0, gate, 0, n+3, n), encodeMidpoint(0, gate, 0, n, n)} {
		if validPosition(0, way) {
			t.Fatal("unreachable mark accepted", way)
		}
	}
	steps(w, n-n/2)
	w.Command(p.ID, cmd)
	if len(p.Markers) != 1 {
		t.Fatal("late request after arrival")
	}
	f := backToMark(p.Markers[0], 0, gate)
	f.X++
	w.Command(p.ID, f)
	if p.Action != "idle" {
		t.Fatal("forged mark")
	}
	w.Command(p.ID, backToMark(p.Markers[0], 0, gate))
	steps(w, spoolTicks+flightTime(0, gate, i)/2)
	w.Command(p.ID, Command{Op: "bookmark", Mode: "pass", Origin: 1, Value: i, Item: gate})
	if len(p.Markers) != 1 {
		t.Fatal("recursive address")
	}
}
