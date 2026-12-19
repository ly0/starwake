package sim

import (
	"bytes"
	"encoding/json"
	"fmt"
	"sync"
	"testing"
)

func raceFly(t testing.TB, w *World, p *pilot, dest, km int) {
	t.Helper()
	op := "transferOrbit"
	if km > 0 {
		op = "arrivalOrbit"
	}
	here, system := p.grid.info.Orbit, p.sector
	w.Command(p.ID, Command{Op: op, Item: here, Origin: system + 1, Value: dest, RangeKM: km})
	if p.Action != "spool" {
		t.Fatalf("not underway %s %d→%d (%d) %v", p.ID, here, dest, km, p.notices)
	}
	steps(w, spoolTicks+transitTime(system, here, dest, p.Class))
	if p.grid.info.Orbit != dest || p.Action != "idle" {
		t.Fatalf("waypoint %d (%s)", dest, p.Action)
	}
}

func TestRegattaCatalogue(t *testing.T) {
	for i, c := range circuits {
		if len(c.Path) < 2 || len(c.Path) > maxLapMarks+1 || c.Silver < c.Gold || c.Gold < 1 || c.Prize < 1 || !hasStation(c.Path[0].System, c.Path[0].Orbit) {
			t.Fatal(i, c)
		}
		for j, m := range c.Path {
			if !validOrbit(m.System, m.Orbit) || (!hasStation(m.System, m.Orbit) && exitAt(m.System, m.Orbit) < 0) || j > 0 && c.Path[j-1] == m {
				t.Fatal(i, j, m)
			}
		}
	}
}
func TestRegattaMoon(t *testing.T) {
	r := berth(t)
	p := r.p
	for _, id := range []int{-1, 5, 6, 7, 8, 900000} {
		r.do(Command{Op: "joinTrial", Value: id})
		if p.run != nil {
			t.Fatal("signed up far from departure", id)
		}
	}
	r.do(Command{Op: "joinTrial", Value: 2})
	r.do(Command{Op: "joinTrial", Value: 1})
	steps(r.World, 73)
	r.do(Command{Op: "undock"})
	steps(r.World, 9)
	if p.run == nil || p.run.Stage != "waiting" || p.run.Elapsed != 0 || p.run.Course != 2 {
		t.Fatal(p.run)
	}
	before := p.Credits
	for i, c := range circuits[2].Path[1:] {
		raceFly(t, r.World, p, c.Orbit, 2)
		if p.run.Count != i+1 || p.run.Split[i] != p.run.Elapsed {
			t.Fatal(p.run)
		}
		if p.run.Elapsed != int(r.frame-p.run.Start+1) {
			t.Fatal("wall clock leak", p.run)
		}
	}
	rec := *p.run
	if rec.Stage != "finished" || rec.Elapsed != 435 || !rec.valid() || rec.KM <= 0 || rec.Jumps != 0 || rec.Transfers != 4 || rec.MicroLY != 0 || p.Credits-before != circuits[2].Prize {
		t.Fatal(rec)
	}
	r.reload(t, 50)
	if r.p.run != nil || r.p.Times[2] != rec.raceTime {
		t.Fatal("best on reconnect")
	}
	r.do(Command{Op: "joinTrial", Value: 2})
	if r.p.run.Previous != rec.Elapsed {
		t.Fatal("previous")
	}
	for _, c := range circuits[2].Path[1:] {
		raceFly(t, r.World, r.p, c.Orbit, 2)
	}
	if r.p.run.Improved || r.p.run.Earned != 0 || r.p.Credits != before+rec.Earned {
		t.Fatal("paid twice", r.p.run)
	}
	t.Logf("moon circuit %+v", rec)
}
func TestRegattaCrossGate(t *testing.T) {
	w := New()
	short := join(t, w, "a", 0)
	fast := join(t, w, "b", 0)
	for _, p := range []*pilot{short, fast} {
		w.Command(p.ID, Command{Op: "joinTrial", Value: 1})
		if p.run == nil || p.run.Course != 1 {
			t.Fatal("lobby")
		}
	}
	w.Command("a", Command{Op: "jump", Value: 80})
	w.Command("b", Command{Op: "jump", Value: 48})
	for range 360 {
		w.Tick(nil)
		if fast.sector == 48 && fast.Action == "idle" {
			w.Command("b", Command{Op: "jump", Value: 80})
		}
		if short.sector == 80 && short.grid.info.Orbit == gateGrid(80, 0) && short.Action == "idle" {
			if short.run.Stage != "flying" {
				t.Fatal("wrong arrival gate counted")
			}
			w.Command("a", Command{Op: "arrivalOrbit", Value: 32, Item: short.grid.info.Orbit, Origin: 81, RangeKM: 23})
		}
		if short.sector == 80 && short.grid.info.Orbit == 32 {
			break
		}
	}
	if short.run.Stage != "flying" || short.sector != 80 || short.grid.info.Orbit != 32 || short.receiving() {
		t.Fatal(short.run)
	}
	if fast.run.Stage != "finished" || fast.run.Jumps != 2 || fast.run.Transfers != 2 || fast.run.MicroLY <= 0 || !fast.receiving() {
		t.Fatal(fast.run)
	}
	// Manual gate commands exit inside the aperture, saving both powered runs.
	if fast.run.Elapsed != 255 || fast.run.KM < 9800000000 || fast.run.KM > 9900000000 {
		t.Fatal(fast.run)
	}
	w.Command("a", Command{Op: "approach", Target: short.grid.gate.ID})
	steps(w, 80)
	if short.run.Stage != "finished" || short.run.Elapsed <= fast.run.Elapsed || short.run.Jumps != 1 || short.run.Transfers != 2 || short.run.KM < 19000000000 {
		t.Fatal(short.run)
	}
	if !w.hub.Podium.valid(map[string]string{"a": "A", "b": "B"}) || len(w.hub.Podium[1]) != 2 || w.hub.Podium[1][0].Owner != "b" {
		t.Fatal(w.hub.Podium)
	}
	t.Logf("official frames fast %+v, short %+v", fast.run, short.run)
}

func TestRegattaStorage(t *testing.T) {
	r := berth(t)
	w, p := r.World, r.p
	w.Rename(p.ID, "溪岸")
	q := join(t, w, "reader", 0)
	known := map[string]string{p.ID: "溪岸", q.ID: "岚塔"}
	r.do(Command{Op: "joinTrial", Value: 0})
	if bytes.Contains(w.Details(q.ID, Command{}), []byte(`"trial"`)) || !bytes.Contains(w.Details(p.ID, Command{}), []byte(`"trial"`)) {
		t.Fatal("owner record disclosed")
	}
	r.do(Command{Op: "undock"})
	r.do(Command{Op: "transferOrbit", Origin: 1, Value: 34})
	steps(w, 5)
	r.do(Command{Op: "stop"})
	steps(w, 90)
	before := p.Credits
	raceFly(t, w, p, 34, 2)
	bronze := p.Times[0]
	if p.run.Earned != 800 || p.Credits != before+800 || bronze.Elapsed <= 5*circuits[0].Silver || p.run.Stage != "finished" {
		t.Fatal(p.run)
	}
	cut := w.Capture()
	a := readImage(t, cut)
	if !bytes.Equal(a, cut.ledger.encode()) {
		t.Fatal("stream differs from reference")
	}
	raceFly(t, w, p, 0, 2)
	r.do(Command{Op: "joinTrial", Value: 0})
	raceFly(t, w, p, 34, 2)
	if p.run.Previous != bronze.Elapsed || p.run.Elapsed >= p.run.Previous || p.run.Earned != 800 || p.Credits != before+1600 || len(w.hub.Podium[0]) != 1 {
		t.Fatal("tier difference", p.run)
	}
	if !bytes.Equal(a, readImage(t, cut)) || cut.ledger.Podium[0][0].raceTime != bronze {
		t.Fatal("frozen leaderboard mutated")
	}
	for _, row := range cut.rows {
		if row.id == p.ID && row.data.Career.Times[0] != bronze {
			t.Fatal("frozen pilot mutated")
		}
	}
	r.do(Command{Op: "cancelTrial", Value: 0})
	if p.run != nil {
		t.Fatal("dismiss result")
	}
	r.do(Command{Op: "joinTrial", Value: 0})
	if p.run != nil {
		t.Fatal("started from finish")
	}
	data, raw := w.Checkpoint()
	next := New()
	if err := next.Restore(raw, known); err != nil {
		t.Fatal(err)
	}
	if err := next.Join(q.ID, "岚塔", -1, data[q.ID]); err != nil {
		t.Fatal(err)
	}
	listing := next.Details(q.ID, Command{Mode: "regatta"})
	if !bytes.Contains(listing, []byte("溪岸")) || bytes.Contains(listing, []byte(p.ID)) || bytes.Contains(listing, []byte(`"mine":true`)) {
		t.Fatal("unexpected board", string(listing))
	}
	if err := next.Join(p.ID, "溪岸", -1, data[p.ID]); err != nil {
		t.Fatal(err)
	}
	if next.registry[p.ID].Times[0] != p.Times[0] || !bytes.Contains(next.Details(p.ID, Command{Mode: "regatta"}), []byte(`"mine":true`)) {
		t.Fatal("lost history")
	}
	var corrupt ledger
	if err := json.Unmarshal(raw, &corrupt); err != nil {
		t.Fatal(err)
	}
	corrupt.Podium[0][0].Split[0] = -1
	if New().Restore(corrupt.encode(), known) == nil {
		t.Fatal("accepted invalid times")
	}
	invalid := p.profile()
	invalid.Career.Times[0] = raceTime{Elapsed: 99}
	if New().Join(p.ID, "溪岸", -1, invalid.encode()) == nil {
		t.Fatal("accepted incomplete profile record")
	}
}
func TestRegattaCancellation(t *testing.T) {
	r := berth(t)
	p := r.p
	r.do(Command{Op: "undock"})
	for _, stop := range []string{"leave", "rescue", "cancel", "timeout", "outside"} {
		p = r.p
		p.ship.X, p.ship.Y = p.grid.port.X, p.grid.port.Y
		r.do(Command{Op: "joinTrial"})
		if p.run == nil || p.run.Stage != "waiting" {
			t.Fatal(p.run)
		}
		if stop == "outside" {
			p.ship.X += 12.51
			steps(r.World, 1)
			if p.run.Stage != "retired" {
				t.Fatal(p.run)
			}
			continue
		}
		r.do(Command{Op: "transferOrbit", Origin: 1, Value: 34})
		steps(r.World, 2)
		r.do(Command{Op: "stop"})
		if p.run.Stage != "flying" {
			t.Fatal(p.run)
		}
		switch stop {
		case "leave":
			r.reload(t, 50)
		case "cancel":
			r.do(Command{Op: "cancelTrial"})
		case "rescue":
			p.grid.dock(p)
			r.do(Command{Op: "undock"})
		case "timeout":
			steps(r.World, raceLimit)
		}
		if r.p.racing() || len(r.p.Times) != 0 || len(r.hub.Podium) > 0 {
			t.Fatal(stop, r.p.run)
		}
	}
}
func TestRegattaSharedTable(t *testing.T) {
	w := New()
	known := map[string]string{}
	var flight sync.WaitGroup
	for i := range 15 {
		id := fmt.Sprintf("A%02d", i)
		known[id] = "测绘员" + id
		join(t, w, id, 0)
		w.Rename(id, known[id])
		flight.Add(1)
		go func() {
			defer flight.Done()
			for _, offset := range []int{40, 0, 100} {
				n := 55 + i + offset
				w.postTime(id, raceTime{Course: 1, Elapsed: n, KM: 102000, Transfers: 1, Split: [4]int{n}})
				w.Details(id, Command{Mode: "regatta"})
			}
		}()
	}
	flight.Wait()
	row := w.hub.Podium[1]
	if !w.hub.Podium.valid(known) || len(row) != 10 {
		t.Fatal(row)
	}
	for i, r := range row {
		if r.Elapsed != 55+i {
			t.Fatal("wrong place", row)
		}
	}
}
