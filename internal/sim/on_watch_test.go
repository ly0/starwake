package sim

import (
	"bytes"
	"encoding/json"
	"fmt"
	"math"
	"testing"
)

// Drive the original flight loop, including the rescue step, not the watch
// constructor. Check the two independent public observations: a pilot on the
// grid sees the officer, while a member elsewhere sees no local entity or ID.
func TestPoliceWatchExpiryAndResponse(t *testing.T) {
	for _, band := range []struct {
		tier                    int
		ordinary, local, remote int64
	}{{5, 19, 9, 24}, {6, 14, 8, 19}, {7, 10, 6, 15}, {8, 7, 4, 12}, {9, 6, 2, 11}} {
		t.Run(fmt.Sprintf("security-0.%d", band.tier), func(t *testing.T) {
			system := -1
			for i, v := range geo.Stars {
				if int(math.Round(v.Security*10)) == band.tier && len(v.Ways) > 1 {
					system = i
					break
				}
			}
			if system < 0 {
				t.Fatal("no jurisdiction")
			}
			w := New()
			ms := int64(1928880000157)
			w.millis = func() int64 { return ms }
			w.now = func() int64 { return ms / 1000 }
			first := onSurvey(t, w, "first", system, 0)
			next := onSurvey(t, w, "next", system, 0)
			witness := onSurvey(t, w, "witness", system, 0)
			other := onSurvey(t, w, "other", system, 1)
			z, far, home := first.grid, other.grid, &w.sectors[system]
			if z == far || z.responseSeconds() != band.ordinary {
				t.Fatal("initial presence", system)
			}
			var here, there Scene
			observe := func(id string, raw []byte) {
				if id != witness.ID && id != other.ID || !bytes.Contains(raw, []byte(`"type":"scene"`)) {
					return
				}
				var scene Scene
				if err := json.Unmarshal(raw, &scene); err != nil {
					t.Fatal(err)
				}
				if id == witness.ID {
					here = scene
				} else {
					there = scene
				}
			}
			first.Hull, first.Shield = 1, 0
			first.Law = justice{Criminal: w.now() + 900, Intercept: ms + 1000, Response: w.now()}
			w.Tick(nil)
			pursuing := first.escortGuard
			if pursuing == nil || pursuing.Target != first.ID || pursuing.Flag != "police" {
				t.Fatal("initial case")
			}
			for range 5 {
				ms += TickMS
				w.Tick(observe)
			}
			post := z.watch
			if post == nil || post.hull != pursuing || post.ID != pursuing.ID || post.Until != ms+120_000 || post.Delay != band.local {
				t.Fatal("unexpected officer change or duration", post)
			}
			if first.Docked || !first.inCapsule() || first.Law.Intercept != 0 || first.Law.Response != 0 || first.Law.tag(w.now()) != criminal ||
				first.escortGuard != nil || z.policeHere != 0 || home.policeActive.Load() != 0 || post.hull.Action != "idle" ||
				post.hull.Immortal || post.hull.Shield != officerShield || post.hull.Target != "" || post.hull.Fire != "" || post.hull.Flare || post.hull.Barrier ||
				z.objects[post.ID] != &pursuing.Entity {
				t.Fatal("case did not settle", first.Law, pursuing.Entity)
			}
			if here.Watch == nil || *here.Watch != post.watchReading || there.Watch != nil || there.Type != "scene" {
				t.Fatal("missing or leaked watch", here.Watch, there.Watch)
			}
			count := 0
			for _, e := range here.Entities {
				if e.ID == post.ID {
					count++
					if e.Flag != "police" || e.Immortal || e.Shield != officerShield || e.Target != "" || e.Action != "idle" {
						t.Fatal("incorrect public posture", e)
					}
				}
			}
			if count != 1 {
				t.Fatal("expected exactly one watch", count)
			}
			for _, e := range there.Entities {
				if e.ID == post.ID {
					t.Fatal("remote officer leaked")
				}
			}
			if z.responseSeconds() != band.local || far.responseSeconds() != band.remote {
				t.Fatal("wrong response", z.responseSeconds(), far.responseSeconds())
			}
			speed := pursuing.helm.velocity.length()
			ms += TickMS
			w.Tick(nil)
			if speed <= 0 || pursuing.helm.velocity.length() >= speed {
				t.Fatal("officer should coast down", speed, pursuing.helm.velocity.length())
			}
			end := post.Until
			// A second case has a distinct, active officer. The first stays visible
			// and unassigned; settlement renews it instead of stacking idle NPCs.
			next.Hull, next.Shield = 1, 0
			next.Law.Criminal = w.now() + 900
			z.scheduleResponse(next)
			due := ms + 1000*band.local
			if next.Law.Intercept != due {
				t.Fatal("incorrect deadline")
			}
			for ms < due-1000 {
				ms += TickMS
				w.Tick(nil)
				if next.Law.Intercept != due || (next.escortGuard != nil) != (ms >= due-1000) {
					t.Fatal("dispatch or deadline drift", ms, due)
				}
			}
			second := next.escortGuard
			if second == pursuing || second.Target != next.ID || pursuing.Target != "" || z.watch != post || z.policeHere != 1 {
				t.Fatal("overlapped duties")
			}
			for ms < due {
				ms += TickMS
				w.Tick(observe)
			}
			if next.Docked || !next.inCapsule() || z.watch != post || z.objects[second.ID] != nil || post.Until != ms+120_000 || post.Until <= end ||
				here.Watch == nil || here.Watch.Until != post.Until || home.watchExpires.Load() != post.Until ||
				z.policeHere != 0 || home.policeActive.Load() != 0 {
				t.Fatal("post renewal failed", here.Watch, post, ms, end)
			}
			ms = post.Until - 1
			w.Tick(nil)
			if z.responseSeconds() != band.local || far.responseSeconds() != band.remote {
				t.Fatal("watch retired early")
			}
			// An incident accepted before the end keeps its deadline.
			witness.Law.Criminal = w.now() + 900
			z.scheduleResponse(witness)
			due = ms + band.local*1000
			ms++
			w.Tick(observe)
			if here.Watch != nil || z.watch != nil || z.objects[post.ID] != nil || z.responseSeconds() != band.ordinary ||
				far.responseSeconds() != band.ordinary || witness.Law.Intercept != due {
				t.Fatal("expiry or retiming", here.Watch, z.responseSeconds(), far.responseSeconds())
			}
			for _, e := range here.Entities {
				if e.ID == post.ID {
					t.Fatal("ghost after expiry")
				}
			}
		})
	}
}

func TestPoliceWatchVacancyAndOtherDuties(t *testing.T) {
	w := New()
	ms := int64(1928880000157)
	w.millis = func() int64 { return ms }
	w.now = func() int64 { return ms / 1000 }
	makePost := func(name string, way int) (*pilot, *localWatch) {
		t.Helper()
		p := onSurvey(t, w, name, 0, way)
		z := p.grid
		p.Hull, p.Shield = 1, 0
		p.Law = justice{Criminal: w.now() + 900, Intercept: ms, Response: w.now() - 1}
		w.Tick(nil)
		if p.Docked || !p.inCapsule() || z.watch == nil {
			t.Fatal("no watch", way, p.Law)
		}
		return p, z.watch
	}
	first, post := makePost("first", 0)
	w.Leave(first.ID)
	ms += 30_000
	other, longer := makePost("second", 1)
	w.Leave(other.ID)
	ms = post.Until - 1
	early := onSurvey(t, w, "early", 0, 0)
	if early.grid.watch == nil || early.grid.watch.ID != post.ID || early.grid.responseSeconds() != 2 {
		t.Fatal("watch lost during vacancy")
	}
	w.Leave(early.ID)
	ms = post.Until
	back := onSurvey(t, w, "back", 0, 0)
	if back.grid.watch != nil || back.grid.objects[post.ID] != nil || back.grid.responseSeconds() != 11 {
		t.Fatal("stale vacancy or lost remote watch")
	}
	ms = longer.Until
	if back.grid.responseSeconds() != 6 {
		t.Fatal("empty grid slowed a new case")
	}
	back2 := onSurvey(t, w, "back2", 0, 1)
	if back2.grid.watch != nil || back2.grid.objects[longer.ID] != nil {
		t.Fatal("stale post on return")
	}
	for _, kind := range []string{"marshal", "sentry", "patrol", ""} {
		back.grid.leaveWatch(&npc{Entity: Entity{ID: "another", Flag: kind}})
		if back.grid.watch != nil || back.grid.objects["another"] != nil {
			t.Fatal("other duty counted as a post", kind)
		}
	}
	low := -1
	for i, v := range geo.Stars {
		if v.Security < .5 {
			low = i
			break
		}
	}
	if low < 0 {
		t.Fatal("missing low security fixture")
	}
	z := onSurvey(t, w, "low", low, 0).grid
	z.leaveWatch(post.hull)
	if z.watch != nil || z.objects[post.ID] != nil {
		t.Fatal("watch outside its jurisdiction")
	}
}
