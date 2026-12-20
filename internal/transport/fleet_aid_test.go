package transport

import (
	"bytes"
	"encoding/json"
	"fmt"
	"slices"
	"sync"
	"testing"
	"time"

	"starwake/internal/sim"
)

type detailFleet struct {
	t   *testing.T
	s   *Server
	now time.Time
}

func (f *detailFleet) join(id string, system int, code string) *peer {
	f.t.Helper()
	if err := f.s.world.Join(id, id, system, nil); err != nil {
		f.t.Fatal(err)
	}
	p := &peer{server: f.s, pilot: &account{profile: profile{ID: id, Name: id}}, queue: make(chan packet, 1024), stale: make(chan struct{})}
	f.s.fleets.change(p, code)
	return p
}

func (f *detailFleet) action(p *peer, mode, target string, ref int64) {
	f.s.fleets.supportOrder(p, sim.Command{Op: "fleetAid", Note: p.team, Mode: mode, Target: target, Ref: ref}, f.now)
}
func (f *detailFleet) step(d time.Duration) {
	f.now = f.now.Add(d)
	f.s.fleets.transmitSupport(f.now)
}
func (f *detailFleet) read(p *peer, kind string) [][]byte {
	f.t.Helper()
	var result [][]byte
	for len(p.queue) > 0 {
		b := (<-p.queue).data
		var h struct{ Type string }
		if err := json.Unmarshal(b, &h); err != nil {
			f.t.Fatal(err)
		}
		if h.Type == kind {
			result = append(result, b)
		}
	}
	return result
}
func (f *detailFleet) watch(p *peer, ids ...string) {
	f.t.Helper()
	b := f.read(p, "fleetVitals")
	var r formationHealth
	if len(b) != 1 || json.Unmarshal(b[0], &r) != nil || r.Code != p.team || len(r.Ships) != len(ids) {
		f.t.Fatalf("watch %s expected %v, got %s", p.pilot.ID, ids, b)
	}
	for i, v := range r.Ships {
		if v.ID != ids[i] || v.Bands != [3]uint8{100, 100, 100} {
			f.t.Fatalf("telemetry %s", b[0])
		}
	}
	for _, key := range []string{"energy", "sector", "orbit", "position", "fitting", "max", "capacity", "sensors", "flight", "stock"} {
		if bytes.Contains(b[0], []byte(key)) {
			f.t.Fatal("private data", string(b[0]))
		}
	}
}
func (f *detailFleet) event(p *peer, ref int64, end string, helpers ...string) {
	f.t.Helper()
	b := f.read(p, "aidCall")
	var event aidEvent
	if len(b) != 1 || json.Unmarshal(b[0], &event) != nil || event.Ref != ref || event.End != end || event.Code != p.team || !slices.Equal(event.Crew, helpers) || (event.Left > 0) != (end == "") {
		f.t.Fatalf("%s expected signal %d %s %v, got %s", p.pilot.ID, ref, end, helpers, b)
	}
}

func TestSupportScopes(t *testing.T) {
	f := detailFleet{t, &Server{world: sim.New()}, time.Now()}
	a, b, c, d := f.join("one", 0, "晨星"), f.join("two", 0, "晨星"), f.join("far", 16, "晨星"), f.join("outside", 0, "晚星")
	f.action(b, "watch", "", 0)
	f.action(c, "watch", "", 0)
	f.action(d, "watch", "", 0)
	f.step(0)
	f.watch(b, "one")
	f.watch(c)
	f.watch(d)
	if len(f.read(a, "fleetVitals")) != 0 {
		t.Fatal("unsubscribed")
	}
	f.step(time.Second)
	if len(f.read(b, "fleetVitals")) != 0 {
		t.Fatal("quiet refresh")
	}
	f.step(time.Second)
	f.watch(b, "one")
	f.s.world.Command("two", sim.Command{Op: "contact", Mode: "mute", Target: "one"})
	f.step(400 * time.Millisecond)
	f.watch(b)
	f.action(a, "shield", "", 0)
	if len(f.read(b, "aidCall")) != 0 || len(f.read(d, "aidCall")) != 0 {
		t.Fatal("mute or other squad")
	}
	f.event(c, 1, "")
	f.action(c, "answer", "one", 1)
	if len(a.support.call.answers) != 0 {
		t.Fatal("off grid response")
	}
	f.s.world.Command("two", sim.Command{Op: "contact", Mode: "unmute", Target: "one"})
	f.step(time.Second)
	f.watch(b, "one")
	f.action(b, "answer", "one", 1)
	if len(a.support.call.answers) != 0 {
		t.Fatal("muted when sent")
	}
	f.action(b, "hide", "", 0)
	f.step(3 * time.Second)
	if len(f.read(b, "fleetVitals")) != 0 {
		t.Fatal("hidden window")
	}
	f.step(distressWindow)
	f.event(c, 1, "expired")
	if a.support.call != nil || a.support.on {
		t.Fatal("stale request")
	}
	for _, p := range []*peer{a, b, c, d} {
		f.s.fleets.leave(p)
	}
	if len(f.s.fleets.monitoring) != 0 {
		t.Fatal("lingering monitor")
	}
}

func TestSupportSession(t *testing.T) {
	f := detailFleet{t, &Server{world: sim.New()}, time.Now()}
	a, b, c := f.join("patient", 0, "甲"), f.join("b", 0, "甲"), f.join("c", 0, "甲")
	f.action(a, "shield", "b", 0)
	f.action(a, "not-a-kind", "", 0)
	f.s.fleets.supportOrder(a, sim.Command{Op: "fleetAid", Mode: "hull", Note: "过期"}, f.now)
	if a.support.call != nil {
		t.Fatal("forged sender, kind or membership")
	}
	f.action(a, "hull", "", 0)
	f.action(a, "shield", "", 0)
	f.action(a, "answer", "patient", 1)
	f.action(b, "answer", "patient", 2)
	if a.support.call == nil || a.support.call.kind != "hull" || len(a.support.call.answers) > 0 {
		t.Fatal("rate limit, self or stale action")
	}
	f.event(a, 1, "")
	f.step(450 * time.Millisecond)
	f.action(b, "answer", "patient", 1)
	f.event(a, 1, "", "b")
	f.action(c, "answer", "patient", 1)
	f.event(a, 1, "", "b", "c")
	f.step(time.Second)
	f.action(c, "release", "patient", 1)
	f.event(a, 1, "", "b")
	settleSeat(f.s.world)
	f.s.fleets.change(b, "乙")
	f.event(a, 1, "")
	settleSeat(f.s.world)
	f.s.fleets.change(b, "甲")
	if b.team != "甲" {
		t.Fatal("pilot did not rejoin")
	}
	f.step(time.Second)
	f.action(b, "answer", "patient", 1)
	if len(a.support.call.answers) != 0 || len(f.read(a, "aidCall")) != 0 {
		t.Fatal("reused seat")
	}
	f.action(a, "power", "", 0)
	f.action(a, "clear", "", 1)
	if a.support.call == nil || a.support.call.ref != 2 {
		t.Fatal("old cancellation")
	}
	f.read(a, "aidCall")
	f.step(time.Second)
	f.action(b, "answer", "patient", 2)
	f.event(a, 2, "", "b")
	f.action(a, "clear", "", 2)
	f.event(a, 2, "clear", "b")
	if len(f.s.fleets.monitoring) != 0 {
		t.Fatal("no open window or call")
	}
	f.step(time.Second)
	f.action(a, "armor", "", 0)
	f.read(b, "aidCall")
	f.s.fleets.leave(a)
	f.event(b, 3, "left")
	if len(f.s.fleets.monitoring) != 0 {
		t.Fatal("leave leakage")
	}
}

func TestSupportFormation(t *testing.T) {
	f := detailFleet{t, &Server{world: sim.New()}, time.Now()}
	var pilots []*peer
	for i := 0; i < sim.FleetLimit; i++ {
		pilots = append(pilots, f.join(fmt.Sprintf("p%02d", i), 0, "星海"))
	}
	for _, p := range pilots {
		f.action(p, "watch", "", 0)
		f.action(p, "shield", "", 0)
	}
	f.step(0)
	for _, p := range pilots {
		if calls := f.read(p, "aidCall"); len(calls) != sim.FleetLimit {
			t.Fatal("lost call", p.pilot.ID, len(calls))
		}
	}
	var wg sync.WaitGroup
	for i, p := range pilots {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for j := 0; j < 8; j++ {
				f.s.fleets.supportOrder(p, sim.Command{Mode: "answer", Target: pilots[(i+j+1)%len(pilots)].pilot.ID, Note: "星海", Ref: int64((i+j+1)%len(pilots) + 1)}, f.now.Add(time.Duration(j)*time.Second))
				f.s.fleets.refresh(p, false)
			}
			f.s.fleets.leave(p)
		}()
	}
	for j := 0; j < 10; j++ {
		f.s.world.Tick(nil)
		f.s.fleets.transmitSupport(f.now.Add(time.Duration(j) * time.Second))
	}
	wg.Wait()
	if f.s.slow.Load() != 0 || len(f.s.fleets.monitoring) != 0 {
		t.Fatal("slow consumer or monitor leakage")
	}
}
