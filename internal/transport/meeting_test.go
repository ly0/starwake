package transport

import (
	"bytes"
	"encoding/json"
	"fmt"
	"testing"
	"time"

	"starwake/internal/sim"
)

func TestMeetPairOnly(t *testing.T) {
	s := &Server{world: sim.New()}
	f := &s.fleets
	connect := func(id string, sector int) *peer {
		if err := s.world.Join(id, id, sector, nil); err != nil {
			t.Fatal(err)
		}
		p := &peer{server: s, pilot: &account{profile: profile{ID: id, Name: id}}, queue: make(chan packet, 256), stale: make(chan struct{})}
		f.change(p, "光舟")
		return p
	}
	a, b, c := connect("one", 0), connect("two", 16), connect("three", 16)
	const name = "冰川西北 3"
	s.world.Command("one", sim.Command{Op: "bookmark", Mode: "add", Note: name})
	var initial struct {
		Career struct {
			Markers []struct {
				ID, Orbit int
				Name      string
				X, Y, Z   float64
			}
		}
	}
	if err := json.Unmarshal(s.world.Save("one"), &initial); err != nil || len(initial.Career.Markers) != 1 {
		t.Fatal("mark", err)
	}
	m := initial.Career.Markers[0]
	offer := sim.Command{Op: "meet", Mode: "offer", Target: "two", Origin: m.ID + 1, Slot: m.Orbit, Note: m.Name, X: m.X, Y: m.Y, Z: m.Z}
	now := time.Now()
	f.meet(a, offer, now)
	q := a.invitations[b]
	if q.id < 1 || len(f.pending(a, now)) != 1 || len(f.pending(b, now)) != 1 || len(f.pending(c, now)) != 0 {
		t.Fatal(q)
	}
	f.roster(a.team, nil)
	for _, p := range []*peer{a, b, c} {
		count := 0
		for len(p.queue) > 0 {
			payload := (<-p.queue).data
			if bytes.Contains(payload, []byte(name)) {
				count++
				if p == c || bytes.Contains(payload, []byte(`"x":`)) || bytes.Contains(payload, []byte(`"y":`)) {
					t.Fatal("unintended detail", string(payload))
				}
			}
		}
		if (count > 0) != (p != c) {
			t.Fatal("wrong preview count", count)
		}
	}
	accept := sim.Command{Op: "meet", Mode: "accept", Target: "one", Ref: q.id}
	wing := accept
	wing.Mode = "wing"
	f.meet(b, wing, now)
	if len(a.invitations) != 1 || f.pending(b, now)[0].Wing != 0 {
		t.Fatal("invalid wing")
	}
	f.meet(c, accept, now)
	f.meet(a, accept, now)
	for _, p := range []*peer{b, c} {
		if bytes.Contains(s.world.Save(p.pilot.ID), []byte(name)) {
			t.Fatal("coordinate before acceptance")
		}
	}
	f.meet(b, accept, q.until)
	if len(a.invitations) > 0 || bytes.Contains(s.world.Save("two"), []byte(name)) {
		t.Fatal("expired")
	}
	f.meet(a, offer, now)
	f.meet(b, accept, now)
	if len(a.invitations) != 1 || bytes.Contains(s.world.Save("two"), []byte(name)) {
		t.Fatal("late command consumed new invitation")
	}
	accept.Ref = a.invitations[b].id
	f.meet(a, sim.Command{Op: "meet", Mode: "cancel", Target: "two", Ref: accept.Ref}, now)
	if len(a.invitations) != 0 {
		t.Fatal("withdraw")
	}
	f.meet(a, offer, now)
	accept.Ref = a.invitations[b].id
	decline := accept
	decline.Mode = "decline"
	f.meet(b, decline, now)
	if len(a.invitations) != 0 {
		t.Fatal("decline")
	}
	f.meet(a, offer, now)
	accept.Ref = a.invitations[b].id
	settleSeat(s.world)
	f.change(b, "白鹭")
	if b.team != "白鹭" {
		t.Fatal("did not change fleet")
	}
	settleSeat(s.world)
	f.change(b, "光舟")
	if b.team != "光舟" {
		t.Fatal("did not return")
	}
	f.meet(b, accept, now)
	if len(a.invitations) > 0 || bytes.Contains(s.world.Save("two"), []byte(name)) {
		t.Fatal("resurrected after membership change")
	}
	f.meet(a, offer, now)
	accept.Ref = a.invitations[b].id
	f.meet(b, accept, now)
	f.meet(b, accept, now)
	if bytes.Count(s.world.Save("two"), []byte(name)) != 1 || len(a.invitations) != 0 {
		t.Fatal("accept")
	}
	f.meet(a, offer, now)
	f.leave(a)
	if len(a.invitations) != 0 || len(f.pending(b, now)) != 0 {
		t.Fatal("leave")
	}
}

func TestMeetSlots(t *testing.T) {
	s := &Server{world: sim.New()}
	var crew []*peer
	for i := 0; i <= sim.FleetLimit; i++ {
		id := fmt.Sprintf("ship%02d", i)
		if err := s.world.Join(id, id, 0, nil); err != nil {
			t.Fatal(err)
		}
		p := &peer{server: s, pilot: &account{profile: profile{ID: id, Name: id}}, queue: make(chan packet, 256), stale: make(chan struct{})}
		crew = append(crew, p)
		s.fleets.change(p, "南港")
		if i < sim.FleetLimit && p.seat != i+1 {
			t.Fatal(i, p.seat)
		}
	}
	extra := crew[sim.FleetLimit]
	if extra.seat != 0 || extra.team != "" {
		t.Fatal("overbooked")
	}
	s.fleets.leave(crew[3])
	s.fleets.change(extra, "南港")
	if extra.seat != 4 || crew[3].seat != 0 || crew[4].seat != 5 {
		t.Fatal("wrong berth")
	}
}
