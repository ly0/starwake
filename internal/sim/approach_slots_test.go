package sim

import (
	"fmt"
	"math"
	"sync"
	"testing"
)

func TestMultipleWingsShareArrival(t *testing.T) {
	for _, tc := range []struct{ n, to int }{{24, gateGrid(0, 16)}, {SectorLimit, gateGrid(0, 16)}, {SectorLimit, 18}} {
		t.Run(fmt.Sprintf("%d-to-%d", tc.n, tc.to), func(t *testing.T) {
			w := New()
			ships := tc.n
			ids := make([]string, ships)
			to := tc.to
			for i := range ids {
				ids[i] = fmt.Sprintf("pair-%02d", i)
				p := join(t, w, ids[i], 0)
				p.Energy = 100
				if err := w.EnrolWing(ids[i], ConvoyLeg{int64(1 + i/FleetLimit), 0, 0, to}); err != nil {
					t.Fatal(err)
				}
			}
			steps(w, readyTicks)
			landing := make([]axis3, ships)
			for i := 0; i < ships; i += FleetLimit {
				leg := ConvoyLeg{int64(1 + i/FleetLimit), 0, 0, to}
				if _, _, err := w.CheckWing(leg, ids[i:min(i+FleetLimit, ships)], true); err != nil {
					t.Fatal(err)
				}
				for n, key := range ids[i:min(i+FleetLimit, ships)] {
					p := w.registry[key]
					landing[n+i] = p.grid.pilotTrack(p).at(1)
					seat := p.Wing.Seats[n]
					if i == 0 && seat.ShiftM != 0 {
						t.Fatal("first group should keep their course")
					}
					if seat.ShiftM != int(math.Round(1000*seat.point().sub(leg.seat(key, n).point()).length())) {
						t.Fatal("incorrect receipt", seat)
					}
					for j := 0; j < n; j++ {
						initial := leg.seat(key, n).point().sub(leg.seat("", j).point()).length()
						final := seat.point().sub(p.Wing.Seats[j].point()).length()
						if math.Abs(initial-final) > 1e-8 {
							t.Fatal("formation drift")
						}
					}
				}
			}
			if w.sectors[0].outer[to-1] != nil {
				t.Fatal("premature sector creation")
			}
			steps(w, transitTime(0, 0, to, 0))
			nearest := math.Inf(1)
			var overlaps int
			for i, key := range ids {
				p := w.registry[key]
				if p.grid.info.Orbit != to || p.crossing() {
					t.Fatal(p.Self)
				}
				if math.Abs(distance(&p.ship, p.grid.launchHub())-gateDropKM) > 1e-7 {
					t.Fatal(key, p.ship)
				}
				if landing[i].sub(p.grid.chartPosition(&p.ship)).length() > .01 {
					t.Fatal("moved after flight", key)
				}
				for j := 0; j < i; j++ {
					d := distance(&p.ship, &w.registry[ids[j]].ship)
					if d < .001 {
						overlaps++
					}
					nearest = math.Min(nearest, d)
				}
			}
			t.Logf("%d wings, %d ships, nearest %.6f km, %d overlaps", (ships+FleetLimit-1)/FleetLimit, len(ids), nearest, overlaps)
			if nearest < receivingGap {
				t.Fatal("occupied landing seats")
			}
		})
	}
}

func TestApproachIsolation(t *testing.T) {
	for _, to := range []int{gateGrid(0, 16), 18, 0} {
		w := New()
		ships := make([]*pilot, SectorLimit)
		var origins [orbitCount]bool
		for i := range ships {
			p := join(t, w, receptionName(i), 0)
			ships[i] = p
			p.smallOwner = true
			from := 0
			if i%2 != 0 || to == 0 {
				from = 18
				if to == 18 || to == 0 && i%2 == 0 {
					from = gateGrid(0, 16)
				}
				p.grid.remove(p)
				w.sectors[0].arrival(from).add(p)
				p.ship.X, p.ship.Y, p.ship.Z = 0, 0, 0
			}
			p.Energy = 100
			w.Command(p.ID, Command{Op: "transferOrbit", Origin: 1, Item: from, Value: to})
			if p.Action != "spool" {
				t.Fatal("transfer blocked", i, p.Self)
			}
			origins[from] = true
		}
		var distinct int
		for _, seen := range origins {
			if seen {
				distinct++
			}
		}
		if distinct < 2 {
			t.Fatal("need multiple origins")
		}
		steps(w, spoolTicks)
		var frames, changed int
		predicted := make([]axis3, len(ships))
		hub := radialAnchor(0, to)
		original := landingPoint(ships[0].ID, 0, 0, to, &hub, 0, 0, nil)
		for i, p := range ships {
			if !p.crossing() {
				t.Fatal("missing ship", i, p.notices)
			}
			target := p.destination(0, p.grid.info.Orbit, &hub)
			if p.Drop != nil {
				changed++
				if p.Drop.Pilot != p.ID || p.Wing != nil || p.Drop.ShiftM != int(math.Round(1000*target.sub(original).length())) {
					t.Fatal("bad receipt")
				}
			}
			predicted[i] = p.grid.pilotTrack(p).at(1)
			frames = max(frames, p.voyage.Frames)
		}
		if changed != SectorLimit-1 {
			t.Fatalf("%d reassignments", changed)
		}
		gap := math.Inf(1)
		arrived := make([]bool, len(ships))
		for tick := 0; tick < frames+60; tick++ {
			w.Tick(nil)
			for i, p := range ships {
				if p.grid.info.Orbit != to {
					if tick+1 >= frames || arrived[i] {
						t.Fatal("late or missing ship", i, tick)
					}
					continue
				}
				if p.Action != "idle" || p.Drop != nil {
					t.Fatal(i, p.Self)
				}
				if !arrived[i] {
					arrived[i] = true
					if predicted[i].sub(p.grid.chartPosition(&p.ship)).length() > 1e-4 || p.Speed != 100 {
						t.Fatal("missed landing", i, p.Self)
					}
					if math.Abs(centerDistance(&p.ship, &hub)-original.sub(axis3{hub.X, hub.Y, hub.Z}).length()) > 1e-7 {
						t.Fatal("range")
					}
				}
				for k, q := range ships[:i] {
					if arrived[k] {
						gap = min(gap, distance(&p.ship, &q.ship))
					}
				}
			}
		}
		t.Logf("destination %d: shifted %d of %d identical solo approaches, nearest %.6f km", to, changed, len(ships), gap)
		if gap < receivingGap {
			t.Fatal("double booking")
		}
	}
}

func TestApproachPilotage(t *testing.T) {
	for _, to := range []int{gateGrid(0, 16), 18} {
		w := New()
		var list []*pilot
		var ticks int
		for i := 0; i < SectorLimit; i++ {
			p := join(t, w, fmt.Sprintf("traveler-%03d", i), 0)
			p.Energy = 100
			askLaunch(w, p, "launch", to)
			if p.Pilotage == nil {
				t.Fatal(i, p.notices)
			}
			grp := p.launch.group
			d := launchClearance(p.grid.trackBetween(&p.ship, to, grp.Seats[0].point()), p.grid.trackBetween(&p.launch.rally, to, grp.Seats[1].point()))
			if d < 1.35 {
				t.Fatalf("rally too close at %d: %.6f km", i, d)
			}
			ticks = max(ticks, p.Pilotage.Ticks)
			list = append(list, p)
		}
		steps(w, ticks)
		var points []axis3
		least, gap := math.Inf(1), math.Inf(1)
		for i, p := range list {
			if !p.crossing() || p.Pilotage == nil || p.Wing == nil {
				t.Fatal("missing flight", i, p.notices)
			}
			clearance := launchClearance(p.grid.pilotTrack(p), p.grid.launchTrack(p))
			least = min(least, clearance)
			for _, s := range p.Wing.Seats {
				for _, v := range points {
					gap = min(gap, s.point().sub(v).length())
				}
				points = append(points, s.point())
			}
		}
		t.Logf("destination %d: %d players, %d launches, nearest %.6f km, pilot to guide through flight %.6f km", to, len(list), len(points)-len(list), gap, least)
		if gap < receivingGap || least < 1.35 {
			t.Fatal("insufficient clearance")
		}
		steps(w, list[0].voyage.Frames)
		for i, p := range list {
			if p.grid.info.Orbit != to || p.Pilotage == nil || p.launch == nil || p.Pilotage.Phase != "lead" {
				t.Fatal("lost launch", i)
			}
			for j, e := range []*Entity{&p.ship, &p.launch.Entity} {
				if points[2*i+j].sub(axis3{e.X, e.Y, e.Z}).length() > 1e-6 {
					t.Fatal("arrival drift", i, j)
				}
			}
		}
	}
}

func TestApproachLifetime(t *testing.T) {
	w := New()
	to := gateGrid(0, 16)
	hub := radialAnchor(0, to)
	cmd := Command{Op: "transferOrbit", Origin: 1, Value: to}
	launch := func(i int) *pilot {
		p := join(t, w, receptionName(i), 0)
		w.Command(p.ID, cmd)
		steps(w, spoolTicks)
		if !p.crossing() {
			t.Fatal(p.notices)
		}
		return p
	}
	first := launch(0)
	second := launch(1)
	if first.Drop != nil || second.Drop == nil {
		t.Fatal("a crossing must occupy a pad")
	}
	ticket := *second.Drop
	w.Leave(first.ID)
	replacement := launch(2)
	if replacement.Drop != nil || *second.Drop != ticket {
		t.Fatal("a cancelled flight leaked its pad or moved a committed ship")
	}
	steps(w, replacement.voyage.Frames)
	if second.Drop != nil || replacement.Drop != nil || second.grid.info.Orbit != to {
		t.Fatal("ticket survived arrival")
	}
	third := launch(3)
	if third.Drop == nil || third.Drop.point().sub(ticket.point()).length() < receivingGap {
		t.Fatal("failed to account for occupied destination")
	}
	w.Leave(replacement.ID)
	want := landingPoint(first.ID, 0, 0, to, &hub, 0, 0, nil)
	grid := second.grid
	grid.objects["service"] = &Entity{ID: "service", Kind: "trader", X: want.x, Y: want.y, Z: want.z}
	s := join(t, w, receptionName(4), 0)
	s.voyage = transit{To: to}
	drop, ok := s.grid.chooseDrop(s)
	if !ok || drop == nil || drop.point().sub(want).length() < receivingGap {
		t.Fatal("NPC pad ignored")
	}
	delete(grid.objects, "service")
	if drop, ok = s.grid.chooseDrop(s); !ok || drop != nil {
		t.Fatal("service ship blocked a pad after leaving")
	}
	s.Fix = &bookmark{ID: 0, Orbit: to, X: ticket.X, Y: ticket.Y, Z: ticket.Z}
	if drop, ok = s.grid.chooseDrop(s); !ok || drop != nil || s.destination(0, 0, &hub) != ticket.point() {
		t.Fatal("custom mark moved")
	}
	s.Fix = nil
	s.OrbitKM = 8
	s.Lane = laneAbove
	grid.objects["service"] = &Entity{ID: "service", Kind: "guard", X: hub.X, Y: hub.Y, Z: hub.Z + (8 + hub.rim())}
	target := s.destination(0, 0, &hub)
	if drop, ok = s.grid.chooseDrop(s); !ok || drop != nil || target != (axis3{hub.X, hub.Y, hub.Z + (8 + hub.rim())}) {
		t.Fatal("manual approach moved")
	}
}

func TestApproachSimultaneousCommit(t *testing.T) {
	w := New()
	to := gateGrid(0, 16)
	var fleet [8][FleetLimit]string
	var plan [len(fleet)]ConvoyLeg
	for i := range fleet {
		from := 0
		if i%2 == 1 {
			from = 18
		}
		plan[i] = ConvoyLeg{int64(10 + i), 0, from, to}
		for n := range fleet[i] {
			id := fmt.Sprintf("flight%d-%d", i, n)
			fleet[i][n] = id
			p := join(t, w, id, 0)
			if from != 0 {
				p.grid.remove(p)
				w.sectors[0].arrival(from).add(p)
			}
			if err := w.EnrolWing(id, plan[i]); err != nil {
				t.Fatal(err)
			}
		}
	}
	observer := join(t, w, "signal", 0)
	observer.grid.remove(observer)
	w.sectors[0].arrival(to).add(observer)
	steps(w, readyTicks)
	var work sync.WaitGroup
	start := make(chan struct{})
	for i := range fleet {
		work.Add(1)
		go func() {
			defer work.Done()
			<-start
			if _, _, err := w.CheckWing(plan[i], fleet[i][:], true); err != nil {
				t.Error(err)
			}
		}()
	}
	work.Add(2)
	go func() {
		defer work.Done()
		<-start
		for j := 0; j < 60; j++ {
			w.Command(observer.ID, Command{Op: "stop"})
			w.FormationPosition(fleet[j%len(fleet)][0])
		}
	}()
	go func() { defer work.Done(); <-start; steps(w, 8) }()
	close(start)
	work.Wait()
	steps(w, 100)
	var group []*pilot
	for _, members := range fleet {
		for _, id := range members {
			p := w.registry[id]
			if p.grid.info.Orbit != to || p.crossing() {
				t.Fatal("missing arrival", id)
			}
			for _, other := range group {
				if distance(&p.ship, &other.ship) < receivingGap {
					t.Fatal("double booked", p.ID, other.ID)
				}
			}
			group = append(group, p)
		}
	}
}
