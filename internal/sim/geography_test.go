package sim

import (
	"encoding/json"
	"math"
	"slices"
	"testing"
)

func TestGeographyIntegrity(t *testing.T) {
	if len(geo.Regions) != 16 || len(geo.Groups) != 448 {
		t.Fatal("hierarchy")
	}
	seen := map[string]bool{}
	var count, high, planets, moons, stations, edges, cross, holes int
	for i, r := range geo.Regions {
		if len(r.Groups) != 28 || geo.Stars[r.Capital].Region != i || geo.Stars[r.Capital].Security < .5 {
			t.Fatal("regional hub", r.Name)
		}
		for _, g := range r.Groups {
			group := geo.Groups[g]
			if group.Region != i || len(group.Members) < 6 || len(group.Members) > 12 {
				t.Fatal("constellation", g)
			}
			for _, id := range group.Members {
				s := geo.Stars[id]
				if s.Region != i || s.Group != g || s.Name == "" || seen[s.Name] {
					t.Fatal("system", id)
				}
				seen[s.Name] = true
				count++
				if s.Security >= .5 {
					high++
				}
				if s.Star == 5 {
					holes++
				}
				if s.Planets < 4 || s.Planets > 10 || len(s.Ways) <= 5+s.Planets {
					t.Fatal("empty system", id)
				}
				planets += s.Planets
				moons += len(s.Bodies) - s.Planets
				sites := 0
				last := 0.
				for k, e := range s.Ways {
					if e[5] > 0 {
						sites++
						stations++
						if !validPort(id + SectorCount*k) {
							t.Fatal("berth", id, k)
						}
					}
					if k < 5 || k >= s.Gates[0] {
						continue
					}
					if e[2] < 1 || e[2] > s.Planets || e[4] < 0 || e[4] > 7 {
						t.Fatal("celestial", id, k)
					}
					if k < 5+s.Planets {
						d := math.Hypot(float64(e[0]), float64(e[1]))
						if d <= last || e[2] != k-4 || e[3] != 0 {
							t.Fatal("planet ordering", id, k)
						}
						last = d
					} else {
						parent := s.Ways[4+e[2]]
						if e[3] < 1 || math.Hypot(float64(e[0]-parent[0]), float64(e[1]-parent[1])) > 2200000 {
							t.Fatal("unbound moon", id, k)
						}
					}
				}
				if sites < 2 || sites > 6 {
					t.Fatal("port mix", id, sites)
				}
				for k, j := range s.Links {
					if slices.Index(s.Links, j) != k || gateGrid(j, id) < 0 || hasStation(id, gateGrid(id, j)) || exitAt(id, gateGrid(id, j)) != j {
						t.Fatal(id, j)
					}
					if id < j {
						edges++
						if geo.Stars[j].Region != s.Region {
							cross++
						}
					}
				}
			}
		}
	}
	bfs := func(safe bool) int {
		visited := [SectorCount]bool{true}
		q := []int{0}
		for i := 0; i < len(q); i++ {
			for _, j := range geo.Stars[q[i]].Links {
				if !visited[j] && (!safe || geo.Stars[j].Security >= .5) {
					visited[j] = true
					q = append(q, j)
				}
			}
		}
		return len(q)
	}
	if count != SectorCount || bfs(false) != count || bfs(true) != high || cross < 32 {
		t.Fatal("unreachable")
	}
	t.Logf("%d systems, %d high, %d pairs (%d cross-region), %d planets, %d moons, %d ports, %d black holes", count, high, edges, cross, planets, moons, stations, holes)
}

func TestGeographyPhysicalGates(t *testing.T) {
	w := New()
	n := 0
	for i, s := range geo.Stars {
		z := &w.sectors[i]
		z.init()
		for _, d := range s.Links {
			g := z.arrival(gateGrid(i, d))
			e := g.gateFor(d)
			if e == nil || e.Variant != d+1 || e.Kind != "gate" || g.objects[e.ID] != e || g.port.Kind != "" {
				t.Fatal("missing gate", i, d)
			}
			if e != &g.gate || g.info.Orbit == 0 || z.gateFor(d) != nil {
				t.Fatal("wrong primary")
			}
			n++
		}
	}
	if n != 11088 {
		t.Fatal(n)
	}
}

func TestGeographyOrbitGateAndArrival(t *testing.T) {
	w := New()
	p := join(t, w, "runner", 0)
	id := geo.Stars[0].Links[3]
	pos := gateGrid(0, id)
	if pos == 0 {
		t.Fatal("missing planetary exit")
	}
	cmd := Command{Op: "jump", Origin: 1, Target: gateID(0, id), Value: id}
	wrong := cmd
	wrong.Target = "gate"
	w.Command(p.ID, wrong)
	wrong = cmd
	wrong.Origin = 3
	w.Command(p.ID, wrong)
	if p.Action != "idle" {
		t.Fatal("wrong gate")
	}
	w.Command(p.ID, cmd)
	if p.Action != "spool" {
		t.Fatal(p.Self)
	}
	steps(w, spoolTicks+flightTime(0, 0, pos))
	if p.sector != 0 || p.grid.info.Orbit != pos || p.Action != "jump" || p.Target != cmd.Target {
		t.Fatal("warp leg", p.Self)
	}
	for i := 0; p.sector == 0 && i < 100; i++ {
		steps(w, 1)
	}
	home := p.grid.gateFor(0)
	if p.sector != id || home == nil || math.Abs(distance(&p.ship, home)-gateArrivalKM) > 1e-6 || p.grid.info.Orbit != gateGrid(id, 0) {
		t.Fatal("return gate", p.Self)
	}
	w.Command(p.ID, Command{Op: "jump", Value: 0, Origin: id + 1, Target: home.ID})
	steps(w, 4)
	if p.sector != id {
		t.Fatal("instant return at 12 km")
	}
	for i := 0; i < 50 && p.sector != 0; i++ {
		w.Tick(nil)
	}
	if p.sector != 0 || p.grid.info.Orbit != pos || w.sectors[0].population != 1 || w.sectors[id].population != 0 {
		t.Fatal("reciprocal jump", p.sector)
	}
}

func dockAt(t testing.TB, w *World, p *pilot, orbit int) {
	t.Helper()
	if p.Docked {
		steps(w, p.PortClock.Hold)
		w.Command(p.ID, Command{Op: "undock"})
	}
	w.Command(p.ID, Command{Op: "dock", Mode: "port", Origin: p.sector + 1, Item: p.grid.info.Orbit, Value: orbit})
	for i := 0; !p.Docked && i < 260; i++ {
		steps(w, 1)
	}
	if !p.Docked || p.grid.info.Orbit != orbit || p.grid.port.Kind != "station" {
		t.Fatal("failed docking", orbit, p.Self)
	}
}
func roleIndex(id, role int) int {
	for j, e := range geo.Stars[id].Ways {
		if e[5] == role {
			return j
		}
	}
	return -1
}
func TestGeographyIndependentPorts(t *testing.T) {
	r := berth(t)
	p := r.p
	gl := roleIndex(0, 2)
	dockAt(t, r.World, p, gl)
	p.adjust(ice, 8)
	r.do(Command{Op: "warehouse", Mode: "deposit", Item: ice, Value: 5})
	r.offer(p, "sell", ice, 3, 240)
	p.adjust(ore, 20)
	p.produce(0, 1, r.now, false, 0)
	if len(p.Jobs) != 1 || p.Jobs[0].Dock != gl*SectorCount || p.Jobs[0].End-r.now != 9 || p.Items[ice] != 0 {
		t.Fatal(p.Jobs)
	}
	saved, h := r.Checkpoint()
	w := New()
	w.now = func() int64 { return r.now + 90 }
	if err := w.Restore(h, map[string]string{p.ID: "test"}); err != nil {
		t.Fatal(err)
	}
	if err := w.Join(p.ID, "test", -1, saved[p.ID]); err != nil {
		t.Fatal(err)
	}
	p = w.registry[p.ID]
	if !p.Docked || p.berth() != gl*SectorCount {
		t.Fatal("wrong berth")
	}
	var view struct {
		Sector int
		Book   []order
		Vault  inventory
	}
	read := func() {
		view.Book = nil
		view.Vault = inventory{}
		if err := json.Unmarshal(w.Details(p.ID, Command{Mode: "exchange", Item: ice}), &view); err != nil {
			t.Fatal(err)
		}
	}
	read()
	if len(view.Book) != 1 || view.Vault[ice] != 5 || view.Sector != p.berth() {
		t.Fatal(view)
	}
	ref := view.Book[0].ID
	dockAt(t, w, p, 0)
	w.Command(p.ID, Command{Op: "warehouse", Mode: "withdraw", Item: ice})
	p.collect(p.Jobs[0].ID, w.now())
	read()
	if len(p.Jobs) != 1 || p.Items[ice] != 0 || len(view.Book) != 0 || view.Vault[ice] != 0 || view.Sector != 0 {
		t.Fatal("goods moved automatically")
	}
	w.Command(p.ID, Command{Op: "cancel", Ref: ref})
	dockAt(t, w, p, gl)
	w.Command(p.ID, Command{Op: "warehouse", Mode: "withdraw", Item: ice})
	p.collect(p.Jobs[0].ID, w.now())
	if p.Items[ice] != 8 || p.Items[6] != 5 || len(p.Jobs) != 0 {
		t.Fatal("collection", p.Items)
	}
	dockAt(t, w, p, roleIndex(0, 6))
	old := p.Credits
	p.train(0, w.now())
	if p.Credits != old {
		t.Fatal("starter training charge")
	}
	p.bookOrder(bookBid(p, 8, "buy"), w.now())
	if old-p.Credits != codex.Skills[8].Price*85/100 || p.Books.Depots[p.berth()][8] != 1 {
		t.Fatal("academy book discount")
	}
}
