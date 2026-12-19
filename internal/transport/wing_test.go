package transport

import (
	"bytes"
	"encoding/json"
	"testing"
	"time"

	"starwake/internal/sim"
)

func TestWingProtocol(t *testing.T) {
	s := &Server{world: sim.New()}
	f := &s.fleets
	const code = "群星"
	connect := func(id string, sector int) *peer {
		if err := s.world.Join(id, id, sector, nil); err != nil {
			t.Fatal(err)
		}
		p := &peer{server: s, pilot: &account{profile: profile{ID: id, Name: id}}, queue: make(chan packet, 1024), stale: make(chan struct{})}
		f.change(p, code)
		return p
	}
	a, b, c, z := connect("one", 0), connect("two", 0), connect("stay", 0), connect("far", 1)
	now := time.Now()
	send := func(p *peer, mode string) {
		q := sim.Command{Op: "wing", Mode: mode, Note: code, Origin: 1, Value: 34}
		if d := f.flights[code]; d != nil && mode != "offer" {
			q.Slot = d.Edition
			q.Ref = d.Ref
		}
		f.sail(p, q, now)
	}
	steps := func(n int) {
		for i := 0; i < n; i++ {
			s.world.Tick(nil)
			now = now.Add(200 * time.Millisecond)
			f.departures(now)
		}
	}
	still := func() {
		for _, id := range []string{"one", "two", "stay"} {
			if _, o, m, _ := s.world.FormationPosition(id); o != 0 || m {
				t.Fatal("moved", id, o)
			}
		}
	}
	send(a, "offer")
	d := f.flights[code]
	if d == nil || d.Ref <= 0 || d.To != 34 || len(d.Members) != 1 {
		t.Fatal("offer")
	}
	send(a, "join")
	send(b, "offer")
	send(z, "join")
	f.sail(b, sim.Command{Mode: "join", Ref: d.Ref, Note: code, Origin: 1, Value: 35}, now)
	f.sail(b, sim.Command{Mode: "join", Ref: d.Ref, Note: "other", Origin: 1, Value: 34}, now)
	if d != f.flights[code] || len(d.Members) != 1 {
		t.Fatal("stale / wrong grid")
	}
	send(b, "join")
	send(a, "fire")
	if !d.release.IsZero() {
		t.Fatal("cold start")
	}
	steps(13)
	send(b, "fire")
	prior := d.Edition
	send(b, "leave")
	send(c, "join")
	steps(13)
	f.sail(a, sim.Command{Mode: "fire", Note: code, Ref: d.Ref, Origin: 1, Value: 34, Slot: prior}, now)
	if !d.release.IsZero() {
		t.Fatal("manifest changed")
	}
	send(a, "fire")
	if d.release.IsZero() || d.Countdown != 3 {
		t.Fatal("missing countdown")
	}
	send(b, "join")
	if len(d.pilots) != 2 {
		t.Fatal("late arrival")
	}
	steps(14)
	still()
	send(c, "leave")
	steps(1)
	still()
	if f.flights[code] != nil {
		t.Fatal("aborted count survived")
	}
	send(a, "offer")
	send(b, "join")
	steps(13)
	send(a, "fire")
	steps(14)
	f.leave(b)
	if f.flights[code] != nil {
		t.Fatal("disconnect did not abort")
	}
	f.change(b, code)
	steps(1)
	still()
	f.sail(b, sim.Command{Mode: "join", Note: code, Ref: d.Ref, Origin: 1, Value: 34}, now)
	send(a, "offer")
	now = now.Add(briefingTime)
	f.departures(now)
	if f.flights[code] != nil {
		t.Fatal("forgot to time out")
	}
	send(a, "offer")
	send(b, "join")
	steps(13)
	send(a, "fire")
	steps(14)
	s.world.Command("one", sim.Command{Op: "stop"})
	steps(1)
	still()
	if f.flights[code] != nil {
		t.Fatal("ignored stop")
	}
	send(a, "offer")
	send(b, "join")
	steps(13)
	send(a, "fire")
	steps(14)
	still()
	steps(1)
	if f.flights[code] != nil {
		t.Fatal("booking still live")
	}
	for _, p := range []*peer{a, b, c, z} {
		in := p == a || p == b
		if _, _, moving, _ := s.world.FormationPosition(p.pilot.ID); moving != in {
			t.Fatal("wrong crew")
		}
		var launched bool
		for len(p.queue) > 0 {
			data := (<-p.queue).data
			if bytes.Contains(data, []byte("\"seats\"")) || bytes.Contains(data, []byte("\"x\"")) {
				t.Fatal("private positions shared")
			}
			var m struct {
				Type     string
				Launched bool
			}
			if json.Unmarshal(data, &m) != nil {
				t.Fatal("bad data")
			}
			launched = launched || (m.Type == "wingEnd" && m.Launched)
		}
		if launched != in {
			t.Fatal("wrong signal", p.pilot.ID)
		}
	}
	_, _, flying, leg := s.world.FormationPosition(a.pilot.ID)
	if !flying || leg == nil || leg.Clock == nil || leg.Frames <= leg.Elapsed {
		t.Fatal("missing flight clock", leg)
	}
	steps(leg.Frames - leg.Elapsed)
	for _, p := range []*peer{a, b} {
		if sys, way, moving, _ := s.world.FormationPosition(p.pilot.ID); sys != 0 || way != 34 || moving {
			t.Fatal("unrequested jump", sys, way)
		}
	}
}
