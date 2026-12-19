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

func rescueOrder(w *World, p *pilot, mode string, slot int) {
	z := p.grid
	c := Command{Op: "rescue", Mode: mode, Origin: z.info.ID + 1, Slot: z.info.Orbit, Target: z.port.ID, Item: slot}
	if z.rescue != nil && mode != "answer" {
		c.Target = z.rescue.ID
	}
	if mode == "deliver" {
		c.Target = p.Rescue.Incident
		c.Value = int(p.Rescue.Mask)
	}
	w.Command(p.ID, c)
}

func meetWhale(t *testing.T, w *World, p *pilot, i int) int {
	t.Helper()
	z := p.grid
	r := z.rescue
	rescueOrder(w, p, "follow", i)
	for j := 1; j <= 600; j++ {
		w.Tick(nil)
		if p.Action != "hold" || z.rescue != r || r.Finished {
			t.Fatal("follow lost", j, p.Action, p.notices)
		}
		if r.unsafe(p, codex.Rescue.Pods[i]) == "" {
			return j
		}
	}
	t.Fatalf("did not capture %d %v %v %v %v", p.Class, p.position(), r.position(), distance(&p.ship, &r.ship), p.velocity.sub(r.helm.velocity).length())
	return 0
}

func TestRescueAllHulls(t *testing.T) {
	for class, h := range codex.Hulls {
		t.Run(h.Name, func(t *testing.T) {
			w := New()
			p := join(t, w, "ace", 0)
			z := p.grid
			p.Active = class
			p.registerHull(class, true)
			p.setStats()
			z.dock(p)
			rescueOrder(w, p, "answer", 0)
			r := z.rescue
			if r == nil || z.objects[r.ID] != &r.ship || z.movingMark(&r.ship).v.length() < .2 {
				t.Fatal("lost rescue ship")
			}
			w.Command(p.ID, Command{Op: "undock"})
			// At 292–344 m/s the observation ship can outrun a slow hull.
			// Verify rejection out of range and above the relative-speed
			// limit without silently moving a slow responder onto the lane.
			if class >= legacyShips && p.MaxSpeed < 350 {
				rescueOrder(w, p, "follow", 2)
				if p.Action != "hold" || math.Abs(p.arm.length()-p.ship.rim()-3) > .00001 {
					t.Fatal("invalid stand-off", p.arm)
				}
				if r.unsafe(p, codex.Rescue.Pods[2]) == "" {
					t.Fatal("unmatched medical transfer")
				}
				rescueOrder(w, p, "take", 2)
				if r.Pods[2].Owner != "" {
					t.Fatal("unsafe transfer")
				}
				for range 30 {
					w.Tick(nil)
					if p.velocity.length() > p.drive().limit+1e-9 {
						t.Fatal("chase exceeded cruise")
					}
				}
				return
			}
			chase := meetWhale(t, w, p, 2)
			if chase < 5 || p.velocity.length() < .1 {
				t.Fatal("instant capture")
			}
			for i, b := range codex.Rescue.Pods {
				rescueOrder(w, p, "take", i)
				if r.Pods[i].Owner != p.ID {
					t.Fatal("unsafe at pick up", i, p.notices)
				}
				for k := 1; k < b.ticks(); k++ {
					w.Tick(nil)
					q := r.Pods[i]
					if q.Time != k || q.Done || p.Rescue.Mask&(1<<i) != 0 {
						t.Fatal("transfer lost or early", i, k, q, p.notices)
					}
					if k >= rescueHz*codex.Rescue.Link {
						a := axis3{float64(q.Point[0]), float64(q.Point[1]), float64(q.Point[2])}.mul(.0001)
						if a.sub(r.position()).length() > b.Range+.5 || a.sub(p.position()).length() > b.Range+.5+p.ship.rim() {
							t.Fatal("capsule outside corridor", a)
						}
					}
				}
				w.Tick(nil)
				if !r.Pods[i].Done || p.Rescue.Mask&(1<<i) == 0 {
					t.Fatal("boarding missing")
				}
			}
			people, pay := p.Rescue.cargo()
			if !r.Finished || people != 12 || !p.Rescue.valid() {
				t.Fatal("invalid release", r.rescueStatus, p.Rescue)
			}
			before := p.Credits
			rescueOrder(w, p, "deliver", 0)
			if p.Credits != before {
				t.Fatal("delivered in space")
			}
			w.Command(p.ID, Command{Op: "dock"})
			for j := 0; j < 600 && !p.Docked; j++ {
				w.Tick(nil)
			}
			if !p.Docked {
				t.Fatal("dock command failed", p.Action, p.position())
			}
			// A fast ship can dock before the farewell transmission is over.
			steps(w, rescueFarewell)
			if z.rescue != nil || z.objects[r.ID] != nil {
				t.Fatal("return failed", p.Action, p.position(), p.notices)
			}
			data := w.Leave(p.ID)
			if err := w.Join(p.ID, "ace", 0, data); err != nil {
				t.Fatal(err, string(data))
			}
			p = w.registry[p.ID]
			if p.Rescue.Mask != 7 {
				t.Fatal("pending rescue not saved", p.Rescue)
			}
			for range 3 {
				w.Command(p.ID, Command{Op: "rescue", Mode: "deliver", Origin: 1, Target: r.ID, Value: 7})
			}
			if p.Credits-before != pay || p.Rescue.Mask != 0 || p.Rescue.Saved != people || p.Rescue.Ready <= w.now() {
				t.Fatal("bad settlement", p.Rescue, p.Credits-before)
			}
			rescueOrder(w, p, "answer", 0)
			if z.rescue != nil {
				t.Fatal("no rest")
			}
			next := p.Rescue.Ready
			w.now = func() int64 { return next }
			rescueOrder(w, p, "answer", 0)
			if z.rescue == nil || z.rescue.ID == r.ID {
				t.Fatal("no second dispatch")
			}
			t.Logf("%d %s captured in %.1fs, %d rescued, %d credits", class, h.Name, float64(chase)*flightStep, people, pay)
		})
	}
}

func TestRescuePhysicalPorts(t *testing.T) {
	w := New()
	for k, z := range physicalExamples(t, w) {
		p := join(t, w, fmt.Sprint("pilot", k), z.info.ID)
		if p.grid != z {
			p.grid.remove(p)
			z.add(p)
		}
		rescueOrder(w, p, "answer", 0)
		if k >= gateModelStart {
			if z.rescue != nil {
				t.Fatal("gate dispatched")
			}
			continue
		}
		r := z.rescue
		if r == nil {
			t.Fatal("port did not dispatch", k)
		}
		for j := 0; j < codex.Rescue.Seconds*rescueHz; j++ {
			z.runRescue()
			if math.Abs(distance(&z.port, &r.ship)-rescueRadius) > .35 || r.helm.lights&glanced != 0 || math.Abs(r.position().sub(axis3{z.port.X, z.port.Y, z.port.Z}).dot(r.normal)) > .01 {
				t.Fatal("unexpected drift", k, j, r.position(), distance(&z.port, &r.ship))
			}
			if !r.ship.Face.valid() || r.helm.velocity.length() > .371 || r.helm.velocity.length() < .24 {
				t.Fatal("bad guidance", r.helm)
			}
		}
		if !r.Finished || r.Pods[0].Done {
			t.Fatal(r.rescueStatus)
		}
		for range rescueFarewell {
			z.runRescue()
		}
		if z.rescue != nil || z.objects[r.ID] != nil {
			t.Fatal("stale distress")
		}
		w.Leave(p.ID)
	}
}

func TestRescueThreePilots(t *testing.T) {
	w := New()
	ps := []*pilot{join(t, w, "east", 0), join(t, w, "west", 0), join(t, w, "zenith", 0)}
	z := ps[0].grid
	rescueOrder(w, ps[0], "answer", 0)
	r := z.rescue
	for i, p := range ps {
		rescueOrder(w, p, "follow", i)
		for _, other := range ps[:i] {
			if p.arm.sub(other.arm).length() < 1.79 {
				t.Fatal("collocated slots", p.arm, other.arm)
			}
		}
	}
	steps(w, 210)
	var g sync.WaitGroup
	for _, p := range ps {
		if reason := r.unsafe(p, codex.Rescue.Pods[2]); reason != "" {
			t.Fatal(reason)
		}
		g.Add(1)
		go func() { defer g.Done(); rescueOrder(w, p, "take", 2) }()
	}
	g.Wait()
	if r.Pods[2].Owner == "" {
		t.Fatal("no winner")
	}
	slices.SortFunc(ps, func(a, b *pilot) int {
		if a == b {
			return 0
		}
		if a.ID == r.Pods[2].Owner {
			return 1
		}
		if b.ID == r.Pods[2].Owner {
			return -1
		}
		return 0
	})
	rescueOrder(w, ps[2], "take", 0)
	rescueOrder(w, ps[1], "release", 2)
	if r.Pods[0].Owner != "" || r.Pods[2].Owner != ps[2].ID {
		t.Fatal("conflicting reservation")
	}
	for i, p := range ps[:2] {
		rescueOrder(w, p, "take", i)
	}
	steps(w, 17)
	view := z.rescueView()
	// A plain and an S1 peer see the same shared transfer, with no ledger.
	scene := Scene{Rescue: view}
	plain, _ := json.Marshal(&scene)
	var stream sectorStream
	packed := stream.encode(&scene)
	raw, _ := json.Marshal(view)
	if !bytes.Contains(plain, raw) || !bytes.Contains(packed, raw) || bytes.Contains(plain, []byte("mask")) {
		t.Fatal("rescue missing or private fields published")
	}
	steps(w, 33)
	if !r.Finished || view.Finished || view.Pods[0].Done {
		t.Fatal("snapshot alias or failed collection")
	}
	for i, p := range ps {
		b := codex.Rescue.Pods[i]
		if p.Rescue.Mask != 1<<i || r.Pods[i].Owner != p.ID || !r.Pods[i].Done || !p.Rescue.valid() {
			t.Fatal("wrong owner", i, p.ID, p.Rescue, r.Pods)
		}
		z.dock(p)
		before := p.Credits
		rescueOrder(w, p, "deliver", 0)
		if p.Credits-before != b.Pay || p.Rescue.Saved != b.People {
			t.Fatal("shared yield", i, p.Rescue)
		}
	}
}
func TestRescueBadLedger(t *testing.T) {
	if !(rescueLog{}).valid() {
		t.Fatal("legacy data")
	}
	for _, a := range []rescueLog{{Incident: "rx-0-a-1"}, {Port: 1}, {Mask: 7}, {Mask: 1, Incident: "x"}, {Mask: 1, Incident: "rx-0-*-1"}, {Mask: 8, Incident: "rx-0-a-1"}, {Mask: 1, Incident: "rx-1-a-1"}, {Saved: -1}, {Ready: -1}, {Mask: 1, Incident: "rx-0-0-1", Port: -1}} {
		if a.valid() {
			t.Fatal("invalid saved incident accepted", a)
		}
	}
}

func TestRescueInterrupted(t *testing.T) {
	for _, mode := range []string{"release", "disconnect", "speed", "range", "hull", "dock", "depart", "below"} {
		t.Run(mode, func(t *testing.T) {
			w := New()
			a := join(t, w, "A", 0)
			b := join(t, w, "B", 0)
			z := a.grid
			rescueOrder(w, a, "answer", 0)
			r := z.rescue
			rescueOrder(w, b, "follow", 0)
			meetWhale(t, w, a, 2)
			steps(w, 100)
			rescueOrder(w, a, "take", 1)
			steps(w, 27)
			q := &r.Pods[1]
			if q.Point == ([3]int32{}) || q.Done || q.Owner != a.ID {
				t.Fatal(q)
			}
			original := q.Point
			var saved []byte
			switch mode {
			case "release":
				rescueOrder(w, a, "release", 1)
			case "disconnect":
				saved = w.Leave(a.ID)
			case "speed":
				a.velocity = r.helm.velocity.add(axis3{0, 0, .51})
			case "range":
				a.ship.Z += 14
			case "hull":
				z.hitPilot(a, 100000, &z.crew[0].Entity)
			case "dock":
				w.Command(a.ID, Command{Op: "dock"})
			case "depart":
				w.Command(a.ID, Command{Op: "transferOrbit", Origin: 1, Value: 1})
			case "below":
				a.ship.X, a.ship.Y, a.ship.Z = r.ship.X, r.ship.Y, r.ship.Z
			}
			w.Tick(nil)
			if q.Back < rescueReturn-1 || q.Owner != "" || q.Done {
				t.Fatal("missing recall", a.Action, q)
			}
			for j := range original {
				if math.Abs(float64(q.Point[j]-original[j])) > 1800 {
					t.Fatal("teleported during abort", original, q.Point)
				}
			}
			rescueOrder(w, b, "take", 1)
			if q.Owner != "" {
				t.Fatal("stole a returning pod")
			}
			if saved != nil {
				if err := w.Join(a.ID, a.ID, 0, saved); err != nil {
					t.Fatal(err)
				}
				a = w.registry[a.ID]
			}
			steps(w, rescueReturn)
			if *q != (rescueLink{}) || a.Rescue.Mask != 0 {
				t.Fatal("incomplete recall", q, a.Rescue)
			}
			rescueOrder(w, b, "take", 1)
			steps(w, codex.Rescue.Pods[1].ticks())
			if !q.Done || q.Owner != b.ID || b.Rescue.Mask != 2 || a.Rescue.Mask != 0 {
				t.Fatal("retry failed", q, a.Rescue, b.Rescue)
			}
		})
	}
}

func TestRescueLimitsAndReplay(t *testing.T) {
	w := New()
	p := join(t, w, "rescue", 0)
	z := p.grid
	for _, c := range []Command{
		{Op: "rescue", Mode: "answer", Origin: 1, Slot: 1, Target: "port"},
		{Op: "rescue", Mode: "answer", Origin: 2, Target: "port"},
		{Op: "rescue", Mode: "answer", Origin: 1, Target: "wrong"},
	} {
		w.Command(p.ID, c)
		if z.rescue != nil {
			t.Fatal("wrong origin")
		}
	}
	rescueOrder(w, p, "answer", 0)
	r := z.rescue
	rescueOrder(w, p, "answer", 0)
	if z.rescue != r {
		t.Fatal("replaced active call")
	}
	rescueOrder(w, p, "take", 0)
	if r.Pods[0].Owner != "" {
		t.Fatal("remote boarding")
	}
	meetWhale(t, w, p, 2)
	steps(w, 65)
	for _, c := range []Command{
		{Op: "rescue", Mode: "take", Origin: 1, Target: r.ID, Item: -1},
		{Op: "rescue", Mode: "take", Origin: 1, Target: r.ID, Item: 3},
		{Op: "rescue", Mode: "take", Origin: 1, Target: "rx-0-1-1"},
		{Op: "rescue", Mode: "take", Origin: 1, Slot: 1, Target: r.ID},
		{Op: "rescue", Mode: "take", Origin: 2, Target: r.ID},
		{Op: "rescue", Mode: "take", Origin: 1, Target: r.ID, RangeKM: 3},
	} {
		w.Command(p.ID, c)
		if r.Pods != ([rescuePods]rescueLink{}) {
			t.Fatal("bad data allowed", c)
		}
	}
	b := codex.Rescue.Pods[0]
	r.Left = b.ticks() - 1
	rescueOrder(w, p, "take", 0)
	if r.Pods[0].Owner != "" {
		t.Fatal("overran window")
	}
	r.Left = b.ticks()
	rescueOrder(w, p, "take", 0)
	steps(w, b.ticks())
	if p.Rescue.Mask != 1 || !r.Finished {
		t.Fatal("last instant", p.Rescue, r.rescueStatus)
	}
	w.Command(p.ID, Command{Op: "dock"})
	steps(w, 220)
	if !p.Docked {
		t.Fatal("did not dock")
	}
	old := p.Rescue
	p.Credits = maxBalance
	rescueOrder(w, p, "deliver", 0)
	if old != p.Rescue || p.Credits != maxBalance {
		t.Fatal("overflow")
	}
	p.Credits = 0
	for _, c := range []Command{
		{Op: "rescue", Mode: "deliver", Origin: 1, Target: r.ID, Value: 7},
		{Op: "rescue", Mode: "deliver", Origin: 1, Target: r.ID, Value: 0},
		{Op: "rescue", Mode: "deliver", Origin: 1, Target: "rx-0-0-1", Value: 1},
		{Op: "rescue", Mode: "deliver", Origin: 1, Slot: 1, Target: r.ID, Value: 1},
	} {
		w.Command(p.ID, c)
		if p.Credits != 0 || old != p.Rescue {
			t.Fatal("stale delivery")
		}
	}
	data := w.Leave(p.ID)
	if z.rescue != nil {
		t.Fatal("abandoned incident")
	}
	if err := w.Join(p.ID, p.ID, 0, data); err != nil {
		t.Fatal(err)
	}
	p = w.registry[p.ID]
	backup := p.profile()
	rescueOrder(w, p, "deliver", 0)
	if p.Rescue.Saved != b.People || p.Credits != b.Pay || backup.Career.Rescue != old {
		t.Fatal("private record not durable")
	}
}
