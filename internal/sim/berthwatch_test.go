package sim

import (
	"bytes"
	"encoding/json"
	"fmt"
	"strings"
	"testing"
)

func berthwatchPair(t *testing.T, w *World) (*pilot, *pilot) {
	t.Helper()
	trialID := func(seat int) string { return fmt.Sprintf("u%016x", 23300+seat) }
	p := slotPilot(t, w, trialID(1), 1, 0)
	q := onSurvey(t, w, trialID(2), 1, 0)
	p.ship.Name = "白鹿试航"
	q.ship.Name = "灯塔观察员"
	p.deliverHull(1)
	z := p.grid
	e := flightCenter(&z.port).add(z.solid().outbound().mul(8))
	q.ship.X, q.ship.Y, q.ship.Z = e.x, e.y, e.z
	q.rest()
	return p, q
}
func guidedDeparture(p *pilot) Command {
	return Command{Op: "castoff", Origin: p.sector + 1, Item: p.grid.info.Orbit, Target: p.grid.port.ID}
}
func TestBerthwatchDeparture(t *testing.T) {
	for _, guided := range []bool{true, false} {
		w := New()
		justiceClock(w)
		p, q := berthwatchPair(t, w)
		z := p.grid
		launch := Command{Op: "undock"}
		if guided {
			launch = guidedDeparture(p)
		}
		w.Command(p.ID, launch)
		if p.Docked || p.PortClock != (portClock{Guard: 150, Hold: 50}) || p.receiving() || p.offGrid.Load() || p.veiled() || p.masked() {
			t.Fatal("departure", guided, p.PortClock, p.notices)
		}
		loss := func(want bool) {
			t.Helper()
			sum := p.Shield + p.Hull
			z.hitPilot(p, 19, &q.ship)
			if (p.Shield+p.Hull < sum) != want {
				t.Fatal("damage", want, p.PortClock)
			}
		}
		w.Command(p.ID, Command{Op: "stop"})
		w.Command(p.ID, Command{Op: "lock", Origin: 2, Target: "missing"})
		w.Command(q.ID, Command{Op: "lock", Origin: 2, Target: p.ID})
		if !p.sheltered() || q.contactFor(p.ID) != nil || !strings.Contains(strings.Join(q.notices, ""), "离港保护") {
			t.Fatal("sheltered lock", p.PortClock, q.notices)
		}
		loss(false)
		steps(w, 49)
		w.Command(p.ID, Command{Op: "eject"})
		if p.inCapsule() || p.PortClock != (portClock{Guard: 101, Hold: 1}) {
			t.Fatal("boundary", p.PortClock)
		}
		steps(w, 1)
		if p.PortClock != (portClock{Guard: 100}) || !p.sheltered() {
			t.Fatal("different clocks", p.PortClock)
		}
		steps(w, 99)
		loss(false)
		steps(w, 1)
		if p.sheltered() || p.PortClock != (portClock{}) || p.portUntil != 0 {
			t.Fatal("stale guard", p.PortClock)
		}
		loss(true)
		w.Command(q.ID, Command{Op: "lock", Origin: 2, Target: p.ID})
		if c := q.contactFor(p.ID); c == nil || c.Left == 0 || c.Total != c.Left {
			t.Fatal("missing new acquisition", q.notices)
		}
	}
}

func TestBerthwatchInterrupt(t *testing.T) {
	for _, op := range []string{"approach", "orbit", "lock", "boost", "move"} {
		t.Run(op, func(t *testing.T) {
			w := New()
			justiceClock(w)
			p, q := berthwatchPair(t, w)
			w.Command(p.ID, Command{Op: "undock"})
			cmd := Command{Op: op, Target: q.ID, Origin: 2}
			if op == "boost" {
				cmd = Command{Op: "boost"}
			}
			if op == "move" {
				cmd = Command{Op: op, X: 12, Y: 13, Z: 14}
			}
			w.Command(p.ID, cmd)
			if p.sheltered() || p.PortClock != (portClock{Hold: 50}) {
				t.Fatal(op, p.Action, p.PortClock, p.notices)
			}
			w.Command(p.ID, Command{Op: "stop"})
			if p.sheltered() {
				t.Fatal("revived by braking")
			}
		})
	}
	w, p, _ := systemHull(t, 23)
	mountSystem(t, w, p, 0, 8117)
	w.Command(p.ID, Command{Op: "undock"})
	fireDevice(t, w, p, launchDevice(p, 0))
	steps(w, 5)
	if p.PortClock != (portClock{Guard: 145, Hold: 45}) {
		t.Fatal("nullification caused exposure", p.PortClock)
	}
}

func TestBerthwatchStation(t *testing.T) {
	w := New()
	clock := justiceClock(w)
	p, _ := berthwatchPair(t, w)
	w.Command(p.ID, guidedDeparture(p))
	w.Command(p.ID, Command{Op: "stop"})
	w.Command(p.ID, Command{Op: "dock"})
	if p.Action != "idle" || p.Docked || !p.sheltered() {
		t.Fatal("instant redock", p.PortClock, p.position(), p.notices)
	}
	steps(w, handoffTicks)
	w.Command(p.ID, Command{Op: "dock"})
	if p.sheltered() {
		t.Fatal("return leg")
	}
	requireBerth(t, w, 310, p)
	if !p.Docked || p.PortClock != (portClock{Arrival: true, Hold: 50}) {
		t.Fatal("receipt", p.PortClock)
	}
	id := p.ID
	w = screenReload(t, w, clock, 9)
	p = w.registry[id]
	if p.PortClock != (portClock{Arrival: true, Hold: 5}) {
		t.Fatal("restore hold", p.PortClock)
	}
	for _, c := range []Command{{Op: "leaveShip"}, {Op: "board", Item: 1}, {Op: "pilotage", Mode: "undock", Origin: 2, Value: 1}, {Op: "undock"}, guidedDeparture(p)} {
		w.Command(id, c)
		if p.Active != 0 || !p.Docked || p.inCapsule() || p.launch != nil {
			t.Fatal("premature cmd", c, p.PortClock)
		}
	}
	steps(w, 5)
	w.Command(id, guidedDeparture(p))
	if p.Action != "castoff" || p.Docked || !p.sheltered() {
		t.Fatal("held", p.notices)
	}
}

func TestBerthwatchCheckpoint(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p, _ := berthwatchPair(t, w)
	id := p.ID
	w.Command(id, Command{Op: "undock"})
	steps(w, 17)
	w = screenReload(t, w, now, 1)
	p = w.registry[id]
	if p.PortClock != (portClock{Guard: 133, Hold: 33}) {
		t.Fatal("time was replenished", p.PortClock)
	}
	w = screenReload(t, w, now, 14)
	p = w.registry[id]
	if p.PortClock != (portClock{Guard: 75}) {
		t.Fatal("elapsed while offline", p.PortClock)
	}
	w = screenReload(t, w, now, 15)
	p = w.registry[id]
	if p.PortClock != (portClock{}) || p.sheltered() || p.portUntil != 0 {
		t.Fatal("stale deadline", p.PortClock)
	}
	expiry := w.gateTime() + 10000
	for _, v := range []portClock{{Guard: 151, Hold: 50}, {Hold: 51}, {Guard: 145, Hold: 49}, {Arrival: true, Hold: 1}, {Guard: -1}, {Hold: -1}, {}} {
		if p.resumePortClock(portRecord{v, expiry}, w.gateTime()) {
			t.Fatal("restored malformed clock", v)
		}
	}
}

func TestBerthwatchScene(t *testing.T) {
	w := New()
	justiceClock(w)
	p, q := berthwatchPair(t, w)
	w.Tick(nil)
	p.compact = false
	q.compact = true
	w.Command(p.ID, Command{Op: "undock"})
	emit := func(on bool) {
		t.Helper()
		raw, packed := false, false
		p.grid.fresh = true
		w.Tick(func(id string, b []byte) {
			if id == q.ID && IsStreamFrame(b) {
				packed = true
				if bytes.Contains(b, []byte(`"departure":true`)) != on || bytes.Contains(b, []byte("portClock")) {
					t.Error("stream")
				}
			}
			if id != p.ID || !bytes.HasPrefix(b, []byte("{")) {
				return
			}
			var m Scene
			if json.Unmarshal(b, &m) == nil && m.Type == "scene" {
				for _, e := range m.Entities {
					if e.ID == p.ID && !e.Docked {
						raw = true
					}
				}
				if m.Tethers[p.ID].Departure != on || bytes.Contains(b, []byte("portClock")) {
					t.Error("public scene", m.Tethers)
				}
			}
		})
		packet := p.Self.packet(true)
		if !raw || !packed || IsPackedSelf(packet) || !bytes.Contains(packet, []byte("portClock")) {
			t.Fatal("wire formats", raw, packed, p.PortClock)
		}
	}
	emit(true)
	w.Command(p.ID, Command{Op: "lock", Origin: 2, Target: q.ID})
	emit(false)
}
