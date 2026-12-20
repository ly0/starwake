package sim

import (
	"bufio"
	"encoding/json"
	"math"
	"os"
	"testing"
)

func skySurvey(id int) []skyBody {
	var a []skyBody
	push := func(n int) {
		v, ok := bodyAt(id, n)
		if !ok {
			panic("invalid survey")
		}
		a = append(a, v)
	}
	push(0)
	if id < SectorCount {
		for i := range geo.Stars[id].Bodies {
			push(i + 1)
		}
	} else {
		for i := 1; i <= numWorlds(id); i++ {
			for j := 0; j <= moonCensus(id, i); j++ {
				push(i + j*16)
			}
		}
	}
	return a
}

func TestCelestialVolumes(t *testing.T) {
	var count [2][3]int
	var blocked int
	closestBody, closestTravel := math.Inf(1), math.Inf(1)
	for realm := range SectorCount + reachCount {
		id := hostStar(realm)
		a := skySurvey(realm)
		points := make([]axis3, 0, len(a)+48)
		if realm < SectorCount {
			for i := range geo.Stars[id].Ways {
				points = append(points, waySpace(id, i))
			}
		} else {
			for _, b := range a[1:] {
				points = append(points, orbitalGlass(realm, b.Planet, b.Moon))
			}
		}
		u := 0
		if realm >= SectorCount {
			u = 1
		}
		for _, b := range a {
			k := 0
			if b.Index != 0 {
				k = 1
			}
			if b.Moon > 0 {
				k = 2
			}
			count[u][k]++
			way := b.orbit()
			if !validPosition(id, way) || hasStation(id, way) || exitAt(id, way) >= 0 || farValid(id, way+1) || realmOf(id, way) != realm || b.name() == "" || b.Radius <= 0 {
				t.Fatal(realm, way, b)
			}
			got, ok := bodyOrbit(id, way)
			p := waySpace(id, way)
			if !ok || got != b || p != b.position() || math.IsNaN(p.length()) {
				t.Fatal(realm, b, got, p)
			}
			for _, v := range a {
				altitude := p.sub(v.Center).length() - v.Radius
				closestBody = min(closestBody, altitude)
				if altitude < math.Sqrt(3)*localLimitKM+safeBorder {
					if blocked < 7 {
						t.Log("body", realm, b.Index, v.Index, altitude)
					}
					blocked++
				}
			}
			for i, q := range points {
				d := p.sub(q).length()
				closestTravel = min(closestTravel, d)
				if d < 2*(math.Sqrt(3)*localLimitKM+safeBorder)+slipMinKM {
					if blocked < 7 {
						t.Log("grid", realm, b.Index, i, d)
					}
					blocked++
				}
			}
			points = append(points, p)
		}
	}
	t.Log(count, "min altitude", closestBody, "minimum other grid", closestTravel)
	if blocked != 0 {
		t.Fatal(blocked, "overlapping approaches")
	}
	if count[0] != [3]int{4096, 28685, 55011} || count[1] != [3]int{2599, 21754, 107519} {
		t.Fatal(count)
	}
}
func TestCelestialOrders(t *testing.T) {
	w := New()
	p := join(t, w, "zenith", 0)
	q := join(t, w, "skyglow", 0)
	host := p.sector
	if p.Docked {
		w.Command(p.ID, Command{Op: "undock"})
	}
	if q.Docked {
		w.Command(q.ID, Command{Op: "undock"})
	}
	for _, idx := range []int{1, 0, 3, 9} {
		b, _ := bodyAt(host, idx)
		to := b.orbit()
		from := p.grid.info.Orbit
		for _, cmd := range []Command{
			{Op: "transferOrbit", Value: to, Origin: host + 2, Item: from},
			{Op: "transferOrbit", Value: to + 1, Origin: host + 1, Item: from},
			{Op: "transferOrbit", Value: to | nightBit, Origin: host + 1, Item: from},
			{Op: "transferOrbit", Value: farWay(host, observationOrbit, 64000, 0), Origin: host + 1, Item: from},
			{Op: "arrivalOrbit", Value: to, Origin: host + 1, Item: from, RangeKM: 10, Lane: laneAbove},
			{Op: "arrivalOrbit", Value: to, Origin: host + 1, Item: from, RangeKM: 101},
			{Op: "dock", Mode: "port", Value: to, Origin: host + 1, Item: from},
		} {
			w.Command(p.ID, cmd)
			if p.Action == "spool" || p.Docked {
				t.Fatal(cmd)
			}
		}
		p.Energy = 100
		w.Command(p.ID, Command{Op: "standby", Origin: host + 1, Item: from, Value: to})
		if p.Action != "standby" {
			t.Fatal("align", idx, p.Action)
		}
		w.Command(p.ID, Command{Op: "arrivalOrbit", Origin: host + 1, Item: from, Value: to, RangeKM: 70})
		if p.Action != "spool" {
			t.Fatal("cannot warp", p.notices)
		}
		for i := 0; i < 4000 && p.grid.info.Orbit == from; i++ {
			steps(w, 1)
		}
		if p.grid.info.Orbit != to || p.Docked || math.Abs(math.Sqrt(p.ship.X*p.ship.X+p.ship.Y*p.ship.Y+p.ship.Z*p.ship.Z)-70) > .5 {
			t.Fatal(idx, p.Action, p.grid.info.Orbit, p.ship.X, p.ship.Y, p.ship.Z)
		}
		if idx == 1 {
			q.Energy = 100
			transfer(t, w, q, to)
			if q.grid != p.grid || len(p.grid.players) != 2 {
				t.Fatal("not a shared position")
			}
		}
	}
	p.Energy = 100
	transfer(t, w, p, 0)
	if p.Docked {
		t.Fatal("warp turned into dock")
	}
}

// The browser test compares every computed arrival vector, including the
// translated deep-space ephemerides. No extra sky data in the play client.
func projectLimbAtlas(t *testing.T, path string) {
	f, err := os.Create(path)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	out := bufio.NewWriter(f)
	enc := json.NewEncoder(out)
	out.WriteString("[")
	for realm := range SectorCount + reachCount {
		if realm > 0 {
			out.WriteString(",")
		}
		var family [][3]int
		if realm >= SectorCount {
			family = outerSystem(realm)
		}
		var rows [][5]float64
		for _, b := range skySurvey(realm) {
			p := b.position()
			rows = append(rows, [5]float64{float64(b.orbit()), p.x, p.y, p.z, b.Radius})
		}
		if err = enc.Encode([]any{hostStar(realm), family, rows}); err != nil {
			t.Fatal(err)
		}
	}
	out.WriteString("]")
	if err = out.Flush(); err != nil {
		t.Fatal(err)
	}
}

func TestCelestialRecovery(t *testing.T) {
	w := New()
	p := join(t, w, "dusk", 0)
	if p.Docked {
		w.Command(p.ID, Command{Op: "undock"})
	}
	b, _ := bodyAt(0, 3)
	transfer(t, w, p, b.orbit())
	w.Command(p.ID, Command{Op: "bookmark", Mode: "add", Note: "暮色"})
	if len(p.Markers) != 1 {
		t.Fatal("save", p.notices)
	}
	w = deckReload(t, w)
	p = w.registry[p.ID]
	if p.grid.info.Orbit != b.orbit() || len(p.Markers) != 1 || p.Markers[0].Orbit != b.orbit() || p.Docked {
		t.Fatal("restore", p.grid.info.Orbit, p.Markers)
	}
	p.Energy = 100
	transfer(t, w, p, 0)
	p.Energy = 100
	w.Command(p.ID, backToMark(p.Markers[0], 0, 0))
	finishReach(t, w, p, b.orbit())
}

func TestCelestialPassage(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := launchSurvey(t, w, "waters", 0)
	sounding(t, w, p, Command{}, true)
	x := w.hub.Tunnels[0]
	code := tagFor(x.ID, 0)
	tuneSurvey(t, w, p, now, code)
	sounding(t, w, p, Command{Mode: "warp", Target: code}, true)
	finishReach(t, w, p, x.Ends[0].Way)
	p.ship.X, p.ship.Y, p.ship.Z = 4.9, 0, 0
	a := sounding(t, w, p, Command{Mode: "through", Ref: x.ID}, true)
	b, ok := bodyAt(a.Realm, 1)
	if !ok || a.Realm < SectorCount {
		t.Fatal("expected uncharted")
	}
	for _, v := range []int{0, b.orbit() &^ nightBit, b.orbit() + 1} {
		w.Command(p.ID, Command{Op: "transferOrbit", Origin: p.sector + 1, Item: p.grid.info.Orbit, Value: v})
		if p.Action == "spool" {
			t.Fatal("left the deep realm", v)
		}
	}
	p.Energy = 100
	transfer(t, w, p, b.orbit())
	if p.grid.info.Security != -1 || realmOf(p.sector, p.grid.info.Orbit) != a.Realm {
		t.Fatal("lost the local realm")
	}
	p.Energy = 100
	sun, _ := bodyAt(a.Realm, 0)
	transfer(t, w, p, sun.orbit())
}
