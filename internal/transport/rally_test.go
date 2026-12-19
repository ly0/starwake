package transport

import (
	"bytes"
	"encoding/json"
	"fmt"
	"sync"
	"testing"
	"time"

	"starwake/internal/sim"
)

func rallyPeer(t *testing.T, s *Server, number, star int) *peer {
	t.Helper()
	id := fmt.Sprintf("rally-pilot-%d", number)
	label := fmt.Sprintf("引航%d", number)
	if err := s.world.Join(id, label, star, nil); err != nil {
		t.Fatal(err)
	}
	return &peer{server: s, pilot: &account{profile: profile{ID: id, Name: label}}, queue: make(chan packet, 256), stale: make(chan struct{})}
}
func watchRally(t *testing.T, p *peer, c sim.Command, at time.Time, ok bool) rallyView {
	t.Helper()
	p.server.fleets.rallyOrder(p, c, at)
	for len(p.queue) > 0 {
		frame := (<-p.queue).data
		var x rallyView
		if err := json.Unmarshal(frame, &x); err != nil {
			t.Fatal(err)
		}
		if x.Type != "rally" {
			continue
		}
		if (x.Done == c.Mode) != ok || (x.Message == "") != ok {
			t.Fatalf("rally action %v: %+v", c, x)
		}
		if bytes.Contains(frame, []byte("rally-pilot")) || bytes.Contains(frame, []byte("orbit")) || bytes.Contains(frame, []byte("code")) || bytes.Contains(frame, []byte("members")) {
			t.Fatal("private data on bulletin board")
		}
		return x
	}
	t.Fatal("no rally response")
	return rallyView{}
}

func TestRallyScopeAndExpiry(t *testing.T) {
	s := &Server{world: sim.New()}
	f := &s.fleets
	x, y := rallyPeer(t, s, 0, 1), rallyPeer(t, s, 1, 1)
	at := time.Now()
	post := sim.Command{Mode: "post", Origin: 2, Value: 12, Slot: 1, Lane: 2}
	list := sim.Command{Mode: "list"}
	for _, k := range []int{-1, 0, 4, 7, 11, 24, 26, 27, 500} {
		bad := post
		bad.Value = k
		watchRally(t, x, bad, at, false)
		if x.team != "" {
			t.Fatal("created squad from rejected ad", k)
		}
	}
	mine := watchRally(t, x, post, at, true)
	if len(mine.Records) != 1 || !mine.Records[0].Mine || mine.Records[0].Count != 1 || !validName(x.team) {
		t.Fatal("ad not posted", mine)
	}
	ad := mine.Records[0]
	join := sim.Command{Mode: "join", Origin: 2, Item: 1, Value: 12, Ref: ad.ID, Slot: 2}
	mal := join
	mal.Value = 13
	watchRally(t, y, mal, at, false)
	mal = join
	mal.Slot = 0
	watchRally(t, y, mal, at, false)
	s.world.Command(x.pilot.ID, sim.Command{Op: "contact", Mode: "mute", Target: y.pilot.ID})
	if len(watchRally(t, y, list, at, true).Records) != 0 {
		t.Fatal("muted pilot")
	}
	watchRally(t, y, join, at, false)
	s.world.Command(x.pilot.ID, sim.Command{Op: "contact", Mode: "unmute", Target: y.pilot.ID})
	area := s.world.RallyScope(x.pilot.ID, 0)
	far := 0
	for {
		if _, near := area.Gates[far]; !near {
			break
		}
		far++
	}
	z := rallyPeer(t, s, 2, far)
	if len(watchRally(t, z, list, at, true).Records) != 0 {
		t.Fatal("distant ad")
	}
	mal = join
	mal.Origin = far + 1
	watchRally(t, z, mal, at, false)
	if a := watchRally(t, y, list, at, true).Records; len(a) != 1 || a[0].Aboard || a[0].Name != "引航0" || a[0].Need != 2 || a[0].Jumps != 0 {
		t.Fatal("local", a)
	}
	a := watchRally(t, y, join, at, true).Records[0]
	if !a.Aboard || a.Mine || a.Role != 2 || a.Count != 2 || a.Roles[1] != 1 || x.team != y.team || y.seat == x.seat {
		t.Fatal("invalid membership", a)
	}
	watchRally(t, y, join, at, false)
	cancel := sim.Command{Mode: "close", Ref: a.ID}
	watchRally(t, y, cancel, at, false)
	role := sim.Command{Mode: "role", Ref: a.ID, Slot: 4}
	a = watchRally(t, y, role, at, true).Records[0]
	if a.Role != 4 || a.Roles[1] != 0 || a.Roles[3] != 1 {
		t.Fatal("role not changed", a)
	}
	watchRally(t, x, cancel, at, true)
	watchRally(t, y, post, at, false)
	if len(f.teams[x.team]) != 2 || len(watchRally(t, y, list, at, true).Records) != 0 {
		t.Fatal("withdrawal disbanded friends")
	}
	f.leave(y)
	second := watchRally(t, x, post, at, true)
	if second.Records[0].ID == ad.ID {
		t.Fatal("ad replay")
	}
	watchRally(t, y, join, at, false)
	join.Ref = second.Records[0].ID
	watchRally(t, y, join, at.Add(rallySpan), false)
	if len(f.rallies.byTeam) != 0 || len(f.rallies.byStar) != 0 {
		t.Fatal("expired listing")
	}
	watchRally(t, x, post, at.Add(rallySpan), true)
	f.leave(x)
	if len(f.rallies.byTeam) != 0 || len(f.rallies.byStar) != 0 {
		t.Fatal("orphaned listing")
	}
}

func TestRallyConcurrentSeats(t *testing.T) {
	s := &Server{world: sim.New()}
	at := time.Now()
	leader := rallyPeer(t, s, 0, 1)
	ad := watchRally(t, leader, sim.Command{Mode: "post", Origin: 2, Value: 12, Slot: 1, Lane: 2}, at, true).Records[0]
	join := sim.Command{Mode: "join", Origin: 2, Item: 1, Value: 12, Ref: ad.ID, Slot: 2}
	peers := []*peer{leader}
	for i := 1; i < sim.FleetLimit+9; i++ {
		peers = append(peers, rallyPeer(t, s, i, 1))
	}
	for _, p := range peers[1 : sim.FleetLimit-1] {
		watchRally(t, p, join, at, true)
	}
	var group sync.WaitGroup
	for _, p := range peers[sim.FleetLimit-1:] {
		group.Add(1)
		go func() { defer group.Done(); s.fleets.rallyOrder(p, join, at) }()
	}
	group.Wait()
	repeat := map[int]bool{}
	for _, p := range peers {
		if p.team == "" {
			continue
		}
		if p.team != leader.team || repeat[p.seat] {
			t.Fatal("duplicate seat", p.seat)
		}
		repeat[p.seat] = true
	}
	b := watchRally(t, leader, sim.Command{Mode: "list"}, at, true).Records[0]
	if len(repeat) != sim.FleetLimit || b.Count != sim.FleetLimit || b.Roles[1] != sim.FleetLimit-1 {
		t.Fatal("open seat leaked", b)
	}
	t.Log("10 simultaneous requests for one remaining seat, final roster", b.Count)
}
