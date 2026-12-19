package sim

import (
	"bytes"
	"encoding/json"
	"fmt"
	"testing"
)

// Simultaneous outer observers and same-station guests must each receive
// one internally consistent roster, including when the sender changes the
// audience faster than its ordinary snapshot interval.
func TestConcourseAudiences(t *testing.T) {
	for _, way := range []int{0, 18} {
		t.Run(fmt.Sprintf("way-%d", way), func(t *testing.T) {
			w := New()
			justiceClock(w)
			var seats []*pilot
			for _, docked := range []bool{false, true} {
				for _, mode := range []string{"", "s1", "s2", "s3"} {
					id := fmt.Sprintf("person-%d", len(seats))
					saved := profile{Version: 1, Active: true, Sector: 0, Orbit: way, Docked: docked, Level: 1, Shield: 100, Hull: 100, Energy: 100, Credits: 28500}
					if err := w.JoinSession(id, id, -1, saved.encode(), mode); err != nil {
						t.Fatal(err)
					}
					seats = append(seats, w.registry[id])
				}
			}
			z := seats[0].grid
			if z.port.Kind != "station" || z.info.Orbit != way {
				t.Fatal("not a station", way)
			}
			watcher, visitor := seats[1], seats[7]
			visitor.Law.Suspect = w.now() + 60
			// Keep a consumer-side signature list through each transition.
			var modes = map[string][]signature{}
			sample := func(every int) {
				t.Helper()
				seen := map[string]int{}
				w.Step(func(id string, raw []byte) {
					if IsPackedSelf(raw) {
						return
					}
					p := w.registry[id]
					if IsStreamFrame(raw) {
						if modes[id] == nil {
							t.Fatal("binary frame before scope", id)
						}
						seen[id]++
						return
					}
					var data struct {
						Type     string
						Base     []signature
						Entities []Entity
						Local    []localPilot
					}
					if err := json.Unmarshal(raw, &data); err != nil {
						t.Fatal(err)
					}
					if data.Type != "scope" && data.Type != "scene" {
						return
					}
					if len(data.Local) != len(seats) {
						t.Fatal("missing names", id, len(data.Local))
					}
					public := false
					for _, m := range data.Local {
						if m.ID == visitor.ID && m.Flag == suspect {
							public = true
						}
					}
					if !public {
						t.Fatal("temporary flag omitted", id)
					}
					if data.Type == "scope" {
						modes[id] = data.Base
					} else {
						seen[id]++
						modes[id] = nil
						for i, e := range data.Entities {
							modes[id] = append(modes[id], signatureOf(&data.Entities[i]))
							if e.Kind == "player" && e.Docked != w.registry[e.ID].Docked {
								t.Fatal("stale berth state", id, e.ID)
							}
						}
					}
					if !p.Docked && visitor.Docked && bytes.Contains(raw, []byte(`"target":"`+visitor.ID+`"`)) {
						t.Fatal("stale target", id)
					}
				}, every)
				for _, p := range seats {
					if seen[p.ID] != 1 {
						t.Fatal("expected one fresh frame", p.ID, seen)
					}
					have := make(map[string]int)
					for _, entry := range modes[p.ID] {
						if entry.Kind == "player" {
							have[entry.ID]++
						}
					}
					for _, q := range seats {
						want := 0
						if p.Docked || !q.Docked {
							want = 1
						}
						if have[q.ID] != want {
							t.Fatal("wrong audience", p.ID, p.Docked, q.ID, q.Docked, have)
						}
					}
				}
			}
			sample(1)
			inspect := func(p, q *pilot) bool {
				return bytes.Contains(w.Details(p.ID, Command{Mode: "inspect", Target: q.ID}), []byte(`"type":"inspect"`))
			}
			if inspect(watcher, visitor) || !inspect(seats[5], visitor) || !inspect(visitor, watcher) {
				t.Fatal("incorrect inspection rights")
			}
			// Force the two numerical versions to coincide, as happens naturally
			// with two caches. Matching version alone must never skip a descriptor.
			visitor.dictionary = z.stream.version + 1
			w.Command(visitor.ID, Command{Op: "undock"})
			if visitor.Docked {
				t.Fatal("unexpected hold")
			}
			sample(80)
			if !inspect(watcher, visitor) {
				t.Fatal("not visible on departure")
			}
			visitor.dictionary = z.concourse.version + 1
			z.dock(visitor)
			sample(80)
			if inspect(watcher, visitor) {
				t.Fatal("stale contact on return")
			}
			for _, p := range seats {
				if p.Docked {
					w.Command(p.ID, Command{Op: "undock"})
				}
			}
			sample(80)
			if z.concourse != nil {
				t.Fatal("empty station retained private scope")
			}
			z.dock(visitor)
			sample(80)
		})
	}
}
