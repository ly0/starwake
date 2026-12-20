package transport

import (
	"bytes"
	"encoding/json"
	"sync"
	"testing"
	"time"

	"starwake/internal/sim"
)

func settleSeat(w *sim.World) {
	for range 10000 / sim.TickMS {
		w.Tick(nil)
	}
}

func TestSeatReservation(t *testing.T) {
	s := &Server{world: sim.New()}
	f := &s.fleets
	a, b := rallyPeer(t, s, 1, 0), rallyPeer(t, s, 2, 0)
	const code = "星间护卫队"
	f.change(a, code)
	f.change(b, code)
	if a.seat != 1 || b.seat != 2 {
		t.Fatal(a.seat, b.seat)
	}
	move := func(p *peer, old, slot int, team string) {
		f.moveSeat(p, sim.Command{Op: "fleetSeat", Note: team, Value: old, Slot: slot}, time.Now())
	}
	move(a, 1, 3, code)
	if a.seat != 1 {
		t.Fatal("join delay bypassed")
	}
	settleSeat(s.world)
	move(a, 1, 3, "other")
	move(a, 1, 2, code)
	move(a, 1, 0, code)
	move(a, 1, 13, code)
	move(a, 2, 3, code)
	if a.seat != 1 {
		t.Fatal("mutated by invalid order")
	}
	var both sync.WaitGroup
	both.Add(2)
	for i, p := range []*peer{a, b} {
		go func() { defer both.Done(); move(p, i+1, 7, code) }()
	}
	both.Wait()
	if a.seat == b.seat || a.seat != 7 && b.seat != 7 {
		t.Fatal("race for empty seat", a.seat, b.seat)
	}
	winner := a
	if b.seat == 7 {
		winner = b
	}
	f.change(winner, "")
	if winner.team != code || winner.seat != 7 {
		t.Fatal("bypass departure")
	}
	for range 10000/sim.TickMS - 1 {
		s.world.Tick(nil)
	}
	f.change(winner, code)
	f.refresh(winner, false)
	move(winner, 7, 7, code)
	f.change(winner, "")
	if winner.team != code {
		t.Fatal("early change")
	}
	var got bool
	for len(winner.queue) > 0 {
		b := (<-winner.queue).data
		var m struct {
			Type    string
			Members []struct {
				ID   string
				Seat int
			}
		}
		if json.Unmarshal(b, &m) != nil || m.Type != "fleet" {
			continue
		}
		if bytes.Contains(b, []byte("change")) || bytes.Contains(b, []byte("left")) {
			t.Fatal("roster disclosed timer")
		}
		for _, e := range m.Members {
			if e.Seat == 7 && e.ID == winner.pilot.ID {
				got = true
			}
		}
	}
	if !got {
		t.Fatal("no seat")
	}
	s.world.Tick(nil)
	f.change(winner, "")
	if winner.team != "" || winner.seat != 0 {
		t.Fatal("refreshed timer")
	}
	f.change(winner, code)
	if winner.team != "" {
		t.Fatal("rejoin delay")
	}
	settleSeat(s.world)
	f.change(winner, code)
	if winner.team != code || winner.seat == 7 {
		t.Fatal("failed to reuse lower seat")
	}
}

func TestSeatPublicArrival(t *testing.T) {
	s := &Server{world: sim.New()}
	f := &s.fleets
	a, b := rallyPeer(t, s, 0, 1), rallyPeer(t, s, 1, 1)
	at := time.Now()
	post := sim.Command{Mode: "post", Origin: 2, Value: 12, Slot: 1, Lane: 2}
	view := watchRally(t, a, post, at, true)
	ad := f.rallies.byTeam[a.team]
	if why := s.world.ChangeFleet(b.pilot.ID, "leave"); why != "" {
		t.Fatal(why)
	}
	join := sim.Command{Mode: "join", Origin: 2, Item: 1, Value: 12, Ref: view.Records[0].ID, Slot: 2}
	watchRally(t, b, post, at, false)
	watchRally(t, b, join, at, false)
	if b.team != "" || b.seat != 0 || len(f.teams) != 1 || len(ad.roles) != 1 || len(f.rallies.byTeam) != 1 {
		t.Fatal("partial assignment")
	}
	settleSeat(s.world)
	watchRally(t, b, join, at, true)
	f.change(b, "雪峡")
	if b.team != a.team || ad.roles[b] != 2 || b.seat != 2 {
		t.Fatal("premature private departure")
	}
}

func TestSeatMeetReservation(t *testing.T) {
	s := &Server{world: sim.New()}
	f := &s.fleets
	a, b := rallyPeer(t, s, 0, 0), rallyPeer(t, s, 1, 0)
	id := a.pilot.ID
	const orbit = 33832974
	const title = "双航线"
	s.world.Command(id, sim.Command{Op: "bookmark", Mode: "add", Note: title})
	var profile map[string]json.RawMessage
	var career map[string]json.RawMessage
	if json.Unmarshal(s.world.Leave(id), &profile) != nil || json.Unmarshal(profile["Career"], &career) != nil {
		t.Fatal("fixture")
	}
	career["markers"] = encode([]map[string]any{{"id": 0, "name": title, "orbit": orbit, "x": 1, "y": -1, "z": 0}})
	profile["Career"] = encode(career)
	if err := s.world.Join(id, a.pilot.Name, 0, encode(profile)); err != nil {
		t.Fatal(err)
	}
	f.change(a, "采风")
	f.change(b, a.team)
	settleSeat(s.world)
	at := time.Now()
	offer := sim.Command{Op: "meet", Mode: "offer", Target: b.pilot.ID, Origin: 1, Slot: orbit, Note: title, X: 1, Y: -1}
	move := sim.Command{Op: "fleetSeat", Note: a.team, Value: 2, Slot: 7}
	f.meet(a, offer, at)
	if inv := f.pending(b, at); len(inv) != 1 || inv[0].Wing != 2 {
		t.Fatal("preview", inv)
	}
	f.moveSeat(b, move, at)
	if b.seat != 2 || f.pending(b, at)[0].Wing != 2 {
		t.Fatal("changed offered position")
	}
	f.meet(b, sim.Command{Op: "meet", Mode: "wing", Target: id, Ref: a.invitations[b].id}, at)
	old := s.world.Save(b.pilot.ID)
	if !bytes.Contains(old, []byte("编队 02")) {
		t.Fatal("wrong position")
	}
	f.moveSeat(b, move, at)
	if b.seat != 7 || !bytes.Contains(s.world.Save(b.pilot.ID), []byte("编队 02")) {
		t.Fatal("moved saved pin")
	}
	settleSeat(s.world)
	f.meet(a, offer, at)
	if inv := f.pending(b, at); len(inv) != 1 || inv[0].Wing != 7 {
		t.Fatal("stale seat", inv)
	}
	move.Value, move.Slot = 7, 3
	f.moveSeat(b, move, at.Add(inviteDuration))
	if b.seat != 3 || len(a.invitations) != 0 {
		t.Fatal("expired invitation")
	}
}
