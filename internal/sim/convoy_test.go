package sim

import (
	"bytes"
	"encoding/json"
	"math"
	"testing"
)

func startConvoy(t *testing.T, r *rig, level int) *escortRoute {
	t.Helper()
	r.do(Command{Op: "convoy", Mode: "call", Item: level, Origin: 0})
	c := r.z.convoy
	if c == nil || c.Level != level || c.Pilots != 1 {
		t.Fatalf("no flight %v", r.p.notices)
	}
	return c
}
func watchCmd(c *escortRoute, mode string) Command {
	return Command{Op: "convoy", Mode: mode, Target: c.ID}
}
func TestConvoySoloFromStarterHull(t *testing.T) {
	r := berth(t)
	p := r.p
	before := p.Credits
	c := startConvoy(t, r, 1)
	r.do(Command{Op: "undock"})
	r.do(watchCmd(c, "join"))
	r.do(Command{Op: "attack", Target: c.ID})
	if p.Action != "escort" || p.Fire != "" {
		t.Fatal("carrier targeted by pilot")
	}
	for i := 0; i < 1505 && !c.ended(); i++ {
		if p.Fire == "" {
			for _, enemy := range c.foes {
				if enemy.HP > 0 {
					r.do(Command{Op: "cycle", Target: enemy.ID})
					break
				}
			}
		}
		steps(r.World, 1)
		if i%5 == 0 {
			r.now++
		}
	}
	if c.Phase != "safe" || p.Credits != before+codex.Convoys[0].Reward || p.History.Convoys != 1 || p.History.Defeats != 4 || p.Action != "idle" || p.Fire != "" {
		t.Fatalf("arrival %s leg %d health %d earnings %d defeats %d points %d pilot (%s %s %f %f) escort (%f %f)", c.Phase, c.Leg, c.vessel.HP, p.Credits-before, p.History.Defeats, c.records[p.ID].Points, p.Action, p.Fire, p.ship.X, p.ship.Y, c.vessel.X, c.vessel.Y)
	}
	if r.hub.Markets.Venues[0].Flow[12] != -120 {
		t.Error("no market effect")
	}
	paid := p.Credits
	r.z.finishConvoy(c, true)
	r.do(watchCmd(c, "shield"))
	r.do(watchCmd(c, "join"))
	if p.Credits != paid || p.Action != "idle" {
		t.Fatal("repeated settlement")
	}
	r.reload(t, 26)
	steps(r.World, 1)
	if r.z.convoy != nil || r.p.Credits != paid || r.p.History.Convoys != 1 {
		t.Fatal("bad cleanup or persistence")
	}
	t.Logf("solo win in %d s, HP %d", r.now-1800000013-26, c.vessel.HP)
}

func TestEscortValidationAndFailure(t *testing.T) {
	r := berth(t)
	p := r.p
	for _, level := range []int{0, 2, 3, 4, math.MaxInt, -1} {
		r.do(Command{Op: "convoy", Mode: "call", Item: level})
	}
	r.do(Command{Op: "convoy", Mode: "call", Item: 1, Origin: 1})
	if r.z.convoy != nil {
		t.Fatal("invalid launch")
	}
	c := startConvoy(t, r, 1)
	r.do(watchCmd(c, "join"))
	if !p.Docked || p.Action != "docked" {
		t.Fatal("joined while docked")
	}
	r.do(Command{Op: "convoy", Mode: "call", Item: 1})
	if r.z.convoy != c {
		t.Fatal("overlapping flight")
	}
	r.do(Command{Op: "undock"})
	r.do(Command{Op: "convoy", Mode: "join", Target: "stale"})
	if p.Action != "idle" {
		t.Fatal("accepted stale id")
	}
	r.do(watchCmd(c, "shield"))
	if p.Energy != 100 || c.records[p.ID].Points != 0 {
		t.Fatal("farm via full shield")
	}
	// Different piers can add a physical detour before the first defence.
	// Wait at most a minute for the first hit, with the pilot still at port.
	for i := 0; i < 300 && c.vessel.Shield >= c.Capacity; i++ {
		steps(r.World, 1)
	}
	if c.vessel.Shield >= c.Capacity || c.Wave != 1 || c.Phase != "defend" || distance(&p.ship, &c.vessel) <= 8 {
		t.Fatalf("expected first hit beyond support range: %s wave %d shield %d/%d at %.3f km", c.Phase, c.Wave, c.vessel.Shield, c.Capacity, distance(&p.ship, &c.vessel))
	}
	r.do(watchCmd(c, "shield"))
	if c.records[p.ID].Points != 0 {
		t.Fatal("interacted across map")
	}
	r.do(watchCmd(c, "join"))
	for i := 0; i < 75 && (distance(&p.ship, &c.vessel) > 8 || c.Capacity-c.vessel.Shield < 36); i++ {
		steps(r.World, 1)
	}
	if c.Wave != 1 || distance(&p.ship, &c.vessel) > 8 || c.Capacity-c.vessel.Shield < 36 {
		t.Fatalf("missed support window: %d shield %.3f km", c.vessel.Shield, distance(&p.ship, &c.vessel))
	}
	r.do(watchCmd(c, "shield"))
	award := c.records[p.ID].Points
	r.do(watchCmd(c, "shield"))
	if award != 72 || c.records[p.ID].Points != award || p.Energy != 80 {
		t.Fatalf("credit or cooldown %+v", c.records[p.ID])
	}
	r.reload(t, 1)
	r.do(watchCmd(c, "shield"))
	if c.records[r.p.ID].Points != award {
		t.Fatal("cooldown bypass")
	}
	for i := 0; i < 800 && !c.ended(); i++ {
		steps(r.World, 1)
	}
	if c.Phase != "lost" || c.vessel.HP != 0 || r.z.convoy == nil || c.Time != 125 {
		t.Fatal("failure not displayed after lost merchant")
	}
	steps(r.World, 125)
	if c.Phase != "lost" || r.z.convoy != nil || r.p.History.Convoys > 0 || r.p.Credits != 28500 || r.z.objects[c.ID] != nil {
		t.Fatal("abandoned flight did not fail")
	}
}

func TestConvoyPrivateSnapshot(t *testing.T) {
	r := berth(t)
	a := r.p
	b := join(t, r.World, "blair", 0)
	a.compact = true
	c := startConvoy(t, r, 1)
	c.records[a.ID].Points = 7182
	sawPacked, sawPlain, sawLocal := false, false, false
	r.Tick(func(id string, body []byte) {
		if IsStreamFrame(body) {
			sawPacked = bytes.Contains(body, []byte(c.ID))
			if bytes.Contains(body, []byte("7182")) {
				t.Fatal("private score in public scene")
			}
		} else {
			var s struct {
				Type   string
				Convoy *crossing
				Duty   watch
			}
			if err := json.Unmarshal(body, &s); err != nil {
				t.Fatal(err)
			}
			if id == b.ID {
				if s.Type == "scene" {
					sawPlain = s.Convoy != nil && s.Convoy.ID == c.ID
				}
				if s.Duty.Joined {
					t.Fatal("mixed owners")
				}
			}
			if id == a.ID && s.Type == "self" {
				sawLocal = s.Duty.Points == 7182
			}
		}
	})
	if !sawPacked || !sawPlain || !sawLocal {
		t.Fatalf("packed %v, plain %v, private %v", sawPacked, sawPlain, sawLocal)
	}
}

func TestConvoyMultiRoleAndExpiry(t *testing.T) {
	r := berth(t)
	r.p.History.Convoys = 3
	c := startConvoy(t, r, 3)
	b := join(t, r.World, "helper", 0)
	silent := join(t, r.World, "observer", 0)
	r.z.dock(silent)
	r.z.dock(b)
	for _, p := range []*pilot{r.p, b, silent} {
		r.Command(p.ID, Command{Op: "undock"})
		r.Command(p.ID, watchCmd(c, "join"))
	}
	before := r.p.Credits
	b.stats.Abilities |= 8
	b.stats.Link = 42
	for i := 0; i < 1505 && !c.ended(); i++ {
		if c.vessel.Shield < c.Capacity && b.Reuse[2] == 0 {
			r.Command(b.ID, Command{Op: "activate", Item: 3, Target: c.ID})
		}
		if r.p.Fire == "" {
			for _, enemy := range c.foes {
				if enemy.HP <= 0 {
					continue
				}
				r.do(Command{Op: "cycle", Target: enemy.ID})
				break
			}
		}
		r.p.stats.Damage = 120
		r.p.Energy = 100
		r.p.AttackRange = 10
		steps(r.World, 1)
		if i%5 == 0 {
			r.now++
		}
	}
	a, helper, passive := c.records[r.p.ID], c.records[b.ID], c.records[silent.ID]
	if c.Phase != "safe" || c.Wave != 3 || a.Paid == 0 || helper.Paid == 0 || helper.Points < 18 || passive.Paid != 0 || b.History.Assists == 0 || r.p.History.Convoys != 4 || silent.History.Convoys != 0 {
		t.Fatalf("unbalanced escort: %s, wave %d, hull %d, %+v / %+v / %+v", c.Phase, c.Wave, c.vessel.HP, a, helper, passive)
	}
	if a.Paid+helper.Paid < 86249 || a.Paid+helper.Paid > 86250 || r.p.Credits != before+a.Paid {
		t.Error("inexact pool")
	}
	if r.hub.Markets.Venues[0].Flow[14] != -235 {
		t.Error("supply")
	}
	r.elapse(25)
	r.z.dock(r.p)
	c = startConvoy(t, r, 2)
	r.elapse(361)
	if c.Phase != "lost" || r.p.History.Convoys != 4 || r.z.objects[c.ID] != nil {
		t.Error("wall clock backstop")
	}
}
