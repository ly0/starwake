package transport

import (
	"encoding/json"
	"fmt"
	"slices"
	"sync"
	"testing"
	"time"

	"starwake/internal/sim"
)

func (f *detailFleet) point(p *peer, mode, target string, ref int64) {
	f.s.fleets.callOrder(p, sim.Command{Op: "fleetCall", Note: "北辰", Mode: mode, Target: target, Ref: ref, Origin: 1}, f.now)
}

func (f *detailFleet) signal(p *peer, ref int64, end string, crew ...string) callEvent {
	f.t.Helper()
	packets := f.read(p, "fleetCall")
	var m callEvent
	if ref == 0 && len(packets) == 0 {
		return m
	}
	if len(packets) != 1 || json.Unmarshal(packets[0], &m) != nil || m.Ref != ref || m.End != end || m.Code != "北辰" || !slices.Equal(m.Crew, crew) {
		f.t.Fatalf("pilot %s expected ref %d end %q crew %v, got %s", p.pilot.ID, ref, end, crew, packets)
	}
	return m
}

func TestFleetCallScope(t *testing.T) {
	f := detailFleet{t, &Server{world: sim.New()}, time.Now()}
	a, b, c := f.join("lead", 0, "北辰"), f.join("mate", 0, "北辰"), f.join("other", 0, "北辰")
	x, far, quiet := f.join("object", 0, "无名"), f.join("away", 16, "北辰"), f.join("quiet", 0, "北辰")
	w, l := f.s.world, &f.s.fleets
	w.Tick(func(string, []byte) {})
	w.Command("lead", sim.Command{Op: "contact", Mode: "mute", Target: "quiet"})
	w.Command("other", sim.Command{Op: "contact", Mode: "mute", Target: "mate"})
	l.callOrder(a, sim.Command{Mode: "post", Target: "object", Origin: 1, Note: "过时"}, f.now)
	f.point(a, "post", "object", 0)
	m := f.signal(a, 1, "")
	if m.Name != "object" || m.Target != "object" || m.ID != "lead" || m.Slot != 1 || m.Origin != 1 || m.Kind != "player" || m.Left != 60000 {
		t.Fatal(m)
	}
	f.signal(b, 1, "")
	f.signal(c, 1, "")
	for _, p := range []*peer{x, far, quiet} {
		f.signal(p, 0, "")
		f.point(p, "ack", "object", 1)
	}
	w.Command("lead", sim.Command{Op: "contact", Mode: "unmute", Target: "quiet"})
	f.point(a, "ack", "object", 1)
	f.point(b, "clear", "object", 1)
	f.point(b, "ack", "other", 1)
	f.point(b, "ack", "object", 1)
	f.point(b, "release", "object", 1)
	l.transmitCalls(f.now)
	f.signal(a, 0, "")
	f.point(b, "ack", "object", 1)
	f.point(b, "ack", "object", 1)
	f.point(c, "ack", "object", 1)
	f.now = f.now.Add(time.Second)
	l.transmitCalls(f.now)
	if r := f.signal(a, 1, "", "mate", "other"); r.Left != 59000 {
		t.Fatal("receipt extended expiry")
	}
	f.signal(b, 1, "", "mate")
	f.signal(c, 1, "", "other")
	f.signal(quiet, 0, "")
	l.transmitCalls(f.now)
	f.signal(a, 0, "")
	f.point(c, "release", "object", 1)
	l.transmitCalls(f.now)
	f.signal(a, 1, "", "mate")
	f.signal(c, 1, "")
	w.Command("mate", sim.Command{Op: "contact", Mode: "mute", Target: "lead"})
	l.transmitCalls(f.now)
	f.signal(a, 1, "")
	f.signal(b, 1, "lost")
	f.point(a, "clear", "object", 1)
	f.signal(c, 1, "clear")
	f.signal(b, 0, "")
	f.signal(a, 1, "clear")
	l.transmitCalls(f.now)
	if len(l.calls) != 0 {
		t.Fatal("leaked empty board")
	}
}

func TestFleetCallLife(t *testing.T) {
	f := detailFleet{t, &Server{world: sim.New()}, time.Now()}
	a, b := f.join("lead", 0, "北辰"), f.join("wing", 0, "北辰")
	f.join("object", 0, "晚星")
	l := &f.s.fleets
	f.s.world.Tick(func(string, []byte) {})
	f.point(a, "post", "object", 0)
	f.point(a, "post", "wing", 0)
	f.signal(b, 1, "")
	l.leave(b)
	l.assign(b, "北辰")
	f.point(b, "ack", "object", 1)
	l.transmitCalls(f.now)
	f.signal(a, 1, "")
	f.signal(b, 0, "")
	f.now = f.now.Add(callDuration)
	l.transmitCalls(f.now)
	f.signal(a, 1, "expired")
	f.signal(b, 0, "")
	f.point(a, "post", "object", 0)
	if m := f.signal(a, 2, ""); m.Slot != 1 {
		t.Fatal("slot should recycle")
	}
	f.signal(b, 2, "")
	f.point(b, "ack", "object", 1)
	f.point(a, "clear", "object", 1)
	l.transmitCalls(f.now)
	f.signal(a, 0, "")
	f.point(b, "ack", "object", 2)
	l.transmitCalls(f.now)
	f.signal(a, 2, "", "wing")
	f.signal(b, 2, "", "wing")
	f.s.world.Leave("object")
	l.transmitCalls(f.now)
	f.signal(a, 2, "lost")
	f.signal(b, 2, "lost")
	f.now = f.now.Add(time.Second)
	f.point(a, "post", "wing", 0)
	f.signal(b, 3, "")
	l.leave(a)
	f.signal(b, 3, "left")
	if len(l.calls) != 0 {
		t.Fatal("left orphaned marks")
	}
}

func TestFleetCallFullSquad(t *testing.T) {
	f := detailFleet{t, &Server{world: sim.New()}, time.Now()}
	var crew []*peer
	for i := range sim.FleetLimit {
		crew = append(crew, f.join(fmt.Sprintf("seat%d", i), 0, "北辰"))
	}
	f.join("object", 0, "异队")
	f.s.world.Tick(func(string, []byte) {})
	l := &f.s.fleets
	f.point(crew[0], "post", "object", 0)
	for _, p := range crew {
		f.signal(p, 1, "")
	}
	var wait sync.WaitGroup
	for _, p := range crew[1:] {
		wait.Add(1)
		go func() { defer wait.Done(); f.point(p, "ack", "object", 1) }()
	}
	wait.Wait()
	l.transmitCalls(f.now)
	var names []string
	for _, p := range crew[1:] {
		names = append(names, p.pilot.ID)
	}
	for _, p := range crew {
		f.signal(p, 1, "", names...)
	}
	for _, target := range []string{"object", "seat1", "seat2", "seat3"} {
		f.now = f.now.Add(time.Second)
		f.point(crew[0], "post", target, 0)
	}
	if len(f.read(crew[0], "fleetCall")) != 2 {
		t.Fatal("duplicate or fourth mark")
	}
	for _, p := range crew {
		wait.Add(1)
		go func() { defer wait.Done(); l.leave(p) }()
	}
	for range 5 {
		l.transmitCalls(f.now)
	}
	wait.Wait()
	if len(l.calls) > 0 || f.s.slow.Load() != 0 {
		t.Fatal("departures leaked calls or flooded transport")
	}
}

func TestFleetCallSocket(t *testing.T) {
	h := start(t, t.TempDir())
	defer h.stop(t)
	a, b := h.dial(t, "", "金星"), h.dial(t, "", "海风")
	aa, bb := read(t, a, "welcome"), read(t, b, "welcome")
	read(t, a, "scene")
	read(t, b, "scene")
	send(t, a, map[string]string{"op": "fleet", "text": "北辰"})
	read(t, a, "fleet")
	send(t, b, map[string]string{"op": "fleet", "text": "北辰"})
	read(t, b, "fleet")
	roster := read(t, a, "fleet")
	if len(roster.Members) != 2 || roster.Members[0].Sector != roster.Members[1].Sector {
		t.Fatal("separate sectors")
	}
	post := map[string]any{"op": "fleetCall", "mode": "post", "note": "北辰", "target": bb.ID, "origin": roster.Members[0].Sector + 1, "party": []string{"fabricated"}, "name": "伪造目标"}
	send(t, a, post)
	m := read(t, b, "fleetCall")
	if m.ID != aa.ID || m.Name != "海风" || m.Target != bb.ID {
		t.Fatal(m)
	}
	send(t, b, map[string]any{"op": "fleetCall", "mode": "ack", "note": "北辰", "target": bb.ID, "ref": 1})
	read(t, a, "fleetCall")
	read(t, a, "fleetCall")
	b.Close()
	read(t, a, "fleetCall")
	a.Close()
}
