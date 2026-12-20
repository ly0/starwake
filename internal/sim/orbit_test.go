package sim

import (
	"bytes"
	"encoding/json"
	"fmt"
	"math"
	"slices"
	"sync"
	"testing"
)

func transfer(t testing.TB, w *World, p *pilot, to int) {
	t.Helper()
	from := p.grid.info.Orbit
	w.Command(p.ID, Command{Op: "transferOrbit", Origin: p.sector + 1, Item: from, Value: to})
	if p.Action != "spool" {
		t.Fatalf("refused transfer %d -> %d: %+v", from, to, p.Self)
	}
	n := p.Alignment.Left
	if n < 0 {
		t.Fatal("unexpected runway", p.Self)
	}
	steps(w, max(1, n))
	if !p.crossing() || p.Phase != 0 || p.grid.info.Orbit != from {
		t.Fatal("launch timing", n, p.Self)
	}
	steps(w, flightTime(p.sector, from, to))
	if p.grid.info.Orbit != to || p.Action != "idle" || p.Phase != 0 {
		t.Fatalf("transition not atomic %d -> %d: %+v", from, to, p.Self)
	}
}

func TestOrbitTransitAndIsolation(t *testing.T) {
	w := New()
	p := join(t, w, "solo", 1)
	q := join(t, w, "wing", 1)
	home := q.grid
	// Origin, old grid, and a valid different destination are required.
	c := Command{Op: "transferOrbit", Origin: 2, Value: 2}
	for _, a := range [][3]int{{2, 1, 2}, {1, 0, 2}, {2, 0, 0}, {2, 0, len(geo.Stars[1].Ways)}, {2, 0, -1}} {
		w.Command(p.ID, Command{Op: c.Op, Origin: a[0], Item: a[1], Value: a[2]})
		if p.Action != "idle" {
			t.Fatal(a)
		}
	}
	p.Energy = foldCost(1, 0, c.Value, p.Class) - 1
	w.Command(p.ID, c)
	if p.Action != "idle" {
		t.Fatal("insufficient energy")
	}
	p.Energy = 100
	w.Command(p.ID, c)
	steps(w, spoolTicks-1)
	if p.Action != "spool" || p.Phase <= .8 || p.Phase >= 1 {
		t.Fatal(p.Self)
	}
	w.Command(p.ID, Command{Op: "stop"})
	steps(w, 4)
	if p.Energy != 100 || p.Action != "idle" || p.Phase != 0 {
		t.Fatal("early debit")
	}
	q.ship.X, q.ship.Y, q.ship.Z = p.ship.X, p.ship.Y+1, p.ship.Z
	w.Command(p.ID, c)
	w.Command(q.ID, Command{Op: "orbit", Target: p.ID})
	if p.Alignment == nil || p.Alignment.Left < 1 || p.Alignment.Left > 40 || p.Speed != int(math.Round(1800*(1-math.Exp(-12./9))*math.Exp(-4./9))) {
		t.Fatal("no residual speed after cancelling", p.Speed, p.Action, p.Alignment)
	}
	steps(w, p.Alignment.Left)
	if p.Energy != 100-foldCost(1, 0, c.Value, p.Class) || !p.crossing() || p.Phase != 0 {
		t.Fatal(p.Self)
	}
	if home.hitPilot(p, 999, &q.ship) || p.Hull != p.MaxHull || p.Shield != p.MaxShield || home.canAttack(q, &p.ship) {
		t.Fatal("attack during transfer")
	}
	for _, op := range []string{"stop", "transferOrbit", "dock", "attack", "activate", "mine", "jump", "move", "mission"} {
		w.Command(p.ID, Command{Op: op, Target: "p1", Value: 0})
		if !p.crossing() || p.Target != "way-2" {
			t.Fatal("interrupted", op)
		}
	}
	steps(w, flightTime(1, 0, 2)-1)
	if p.grid != home || !p.crossing() || q.Target != "" {
		t.Fatal("early or stale crossing", q.Self)
	}
	steps(w, 1)
	b := p.grid
	if b == home || b.info.ID != 1 || b.info.Orbit != 2 || home.population != 2 || p.Action != "idle" || p.Target != "" {
		t.Fatal("missed arrival")
	}
	if !slices.Equal(w.Neighbors(p.ID), []string{p.ID}) || !slices.Equal(w.Audience(p.ID, false), []string{q.ID, p.ID}) {
		t.Fatal("proximity / channel split")
	}
	if b.players[q.ID] != nil || home.players[p.ID] != nil || b.objects["a1"] != nil || b.objects["o2-a1"] == nil {
		t.Fatal("grid object leakage")
	}
	w.Command(p.ID, c)
	w.Command(q.ID, Command{Op: "attack", Target: p.ID})
	w.Command(p.ID, Command{Op: "approach", Target: "a1"})
	if p.Action != "idle" || q.Action != "idle" || q.Fire != "" {
		t.Fatal(p.Self, q.Self)
	}
	b.reveal(p)
	home.reveal(q)
	if b.space.finds[0].ID == home.space.finds[0].ID {
		t.Fatal("duplicate signal")
	}
	var scenes sync.Map
	w.Tick(func(id string, buf []byte) {
		var s Scene
		if json.Unmarshal(buf, &s) == nil && s.Type == "scene" {
			scenes.Store(id, s)
		}
	})
	for _, u := range []*pilot{p, q} {
		raw, ok := scenes.Load(u.ID)
		if !ok {
			t.Fatal(u.ID)
		}
		sc := raw.(Scene)
		if sc.Traffic == nil || len(sc.Traffic) != len(geo.Stars[1].Ways) || !slices.Equal(sc.Traffic[:5], []int{1, 0, 1, 0, 0}) || sc.Sector.Orbit != u.grid.info.Orbit {
			t.Fatal(sc.Traffic)
		}
		packedCounts, _ := json.Marshal(sc.Traffic)
		if !bytes.Contains(u.grid.stream.encode(&sc), append([]byte(`"traffic":`), packedCounts...)) {
			t.Fatal("compact presence")
		}
	}
	w.Command(p.ID, Command{Op: "bookmark", Mode: "add", Note: "冰脉"})
	if len(p.Markers) != 1 || p.Markers[0].Orbit != 2 {
		t.Fatal(p.Markers)
	}
	// Test mining in high sec separately; a disabled opponent cannot receive credit.
	home.hitPilot(q, 999, &home.crew[0].Entity)
	b.hitPilot(p, 999, &b.crew[0].Entity)
	steps(w, 1)
	if p.Docked || p.grid != b || home.population != 2 || !p.inCapsule() || !q.inCapsule() || home.traffic() == nil || p.History.Losses != 1 {
		t.Fatal("ship loss must preserve each pilot's own grid", p.Self)
	}
	// Only the second lethal hit can remove the pilot from that grid.
	b.hitPilot(p, 999, &b.crew[0].Entity)
	w.Tick(nil)
	if !p.Docked || p.grid.info.Orbit != 0 || p.berth() != p.homePort() || home.traffic() != nil || p.PodDeaths != 1 {
		t.Fatal("clone relocation", p.Self)
	}
	w.Command(p.ID, c)
	if !p.Docked || p.Action != "docked" {
		t.Fatal("launch while docked")
	}
}

func TestOrbitResearchLoadAndReturn(t *testing.T) {
	w := New()
	p := join(t, w, "solo", 0)
	transfer(t, w, p, 2)
	z := p.grid
	r := &z.rocks[0]
	if r.HP != 2400 || z.rocks[2].Variant == iridium {
		t.Fatal("deposit")
	}
	p.ship.X, p.ship.Y = r.X, r.Y
	w.Command(p.ID, Command{Op: "mine", Target: r.ID})
	steps(w, 1+p.contactFor(r.ID).Total)
	if x := p.stats.Mine; p.balance(r.Variant) != x+max(1, x/2) {
		t.Fatal("ice bonus", p.Items)
	}
	w.Command(p.ID, Command{Op: "stop"})
	saved := w.Snapshot()[p.ID]
	if !bytes.Equal(saved, w.Save(p.ID)) || !bytes.Equal(saved, w.Leave(p.ID)) || w.sectors[0].population != 0 {
		t.Fatal("snapshot mismatch")
	}
	var x profile
	if json.Unmarshal(saved, &x) != nil || x.Orbit != 2 {
		t.Fatal("persistence")
	}
	x.Docked = true
	if w.Join(p.ID, "wrong", 0, x.encode()) == nil {
		t.Fatal("outer dock accepted")
	}
	x.Orbit = len(geo.Stars[x.Sector].Ways)
	x.Docked = false
	if w.Join(p.ID, "wrong", 0, x.encode()) == nil {
		t.Fatal("invalid orbit accepted")
	}
	w = New()
	if err := w.Join(p.ID, p.ID, 0, saved); err != nil {
		t.Fatal(err)
	}
	p = w.registry[p.ID]
	if p.grid.info.Orbit != 2 || p.ship.X != r.X || p.grid.objects[r.ID] == nil || !bytes.Equal(w.Save(p.ID), saved) {
		t.Fatal("load")
	}
	w.Command(p.ID, Command{Op: "transferOrbit", Origin: 1, Item: 2, Value: 3})
	steps(w, spoolTicks+1)
	mid := w.Leave(p.ID)
	if err := w.Join(p.ID, p.ID, 0, mid); err != nil {
		t.Fatal(err)
	}
	p = w.registry[p.ID]
	if p.grid.info.Orbit != 2 || p.Action != "idle" {
		t.Fatal("reconnected in wrong orbit")
	}
	p.Energy = 0
	w.Command(p.ID, Command{Op: "dock"})
	steps(w, spoolTicks+flightTime(0, 2, 0))
	if p.Action != "dock" || p.Target != "port" {
		t.Fatal(p.Self)
	}
	requireBerth(t, w, 75, p)
	if !p.Docked || p.grid.info.Orbit != 0 {
		t.Fatal("stranded")
	}
	steps(w, p.PortClock.Hold)
	w.Command(p.ID, Command{Op: "undock"})
	transfer(t, w, p, 1)
	w.Command(p.ID, Command{Op: "jump", Value: 4000})
	if p.Action != "idle" {
		t.Fatal("not adjacent")
	}
	w.Command(p.ID, Command{Op: "jump", Value: 1})
	steps(w, spoolTicks+flightTime(0, 1, gateGrid(0, 1))+25)
	if p.sector != 1 || w.sectors[0].population != 0 || w.sectors[1].population != 1 {
		t.Fatal("failed onward route", p.sector, p.Self)
	}
}

func TestOrbitCapacityRaceAndChart(t *testing.T) {
	for i := 0; i < SectorCount; i++ {
		for a := range geo.Stars[i].Ways {
			for b := 0; b < a; b++ {
				d := flightTime(i, a, b)
				if d != flightTime(i, b, a) || d < 32 || d > 262 {
					t.Fatal(i, a, b, d)
				}
			}
		}
	}
	w := New()
	p := join(t, w, "solo", 0)
	transfer(t, w, p, 3)
	for i := 1; i < SectorLimit; i++ {
		join(t, w, fmt.Sprintf("u%d", i), 0)
	}
	if w.Join("extra", "extra", 0, nil) == nil {
		t.Fatal("overbooked")
	}
	var done sync.WaitGroup
	done.Add(3)
	go func() {
		defer done.Done()
		for range 160 {
			w.Tick(func(string, []byte) {})
		}
	}()
	go func() {
		defer done.Done()
		for range 20 {
			if len(w.Snapshot()) != SectorLimit {
				t.Error("lost pilot")
			}
		}
	}()
	go func() {
		defer done.Done()
		for i := range 160 {
			w.Command("solo", Command{Op: "transferOrbit", Origin: 1, Item: i % 5, Value: (i + 1) % 5})
			w.Details("solo", Command{Mode: "atlas"})
			w.Save("solo")
			w.Audience("solo", false)
		}
	}()
	done.Wait()
	if w.sectors[0].population != SectorLimit || math.IsNaN(p.ship.X) {
		t.Fatal("corrupted membership")
	}
}
func TestOrbitElevatorCargo(t *testing.T) {
	r := surfaceTest(t, 0)
	p := r.p
	p.Outposts[0].Bins[0] = 4
	r.do(Command{Op: "undock"})
	transfer(t, r.World, p, 1)
	r.planet("collect", 0, 0)
	if p.History.Harvested != 0 {
		t.Fatal("remote pull")
	}
	r.do(Command{Op: "approach", Target: "o1-port"})
	steps(r.World, 25)
	r.planet("collect", 0, 0)
	if p.History.Harvested != 4 {
		t.Fatal("elevator pull", p.notices)
	}
	r.planet("dismantle", 0, 0)
	if len(p.Outposts) != 1 {
		t.Fatal("remote dismantle")
	}
}
