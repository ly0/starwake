package sim

import (
	"fmt"
	"math"
	"testing"
)

func seek(t testing.TB, z *sector, kind string) *site {
	t.Helper()
	for _, s := range z.space.finds {
		if s.Kind == kind {
			return s
		}
	}
	t.Fatal("missing " + kind)
	return nil
}
func survey(t testing.TB, r *rig) {
	t.Helper()
	r.do(Command{Op: "undock"})
	r.do(Command{Op: "scan"})
	if r.p.SectorScan <= 0 {
		t.Fatal("no scan")
	}
	steps(r.World, r.p.SectorScan)
}
func TestSharedSignalFirstSynchronizer(t *testing.T) {
	r := berth(t)
	q := join(t, r.World, "rival", 0)
	r.do(Command{Op: "scan"})
	if r.p.SectorScan != 0 || len(r.z.space.finds) != 0 {
		t.Fatal("scanned in port")
	}
	survey(t, r)
	s := seek(t, r.z, "echo")
	if len(r.z.space.finds) != 3 || r.p.History.Scans != 1 {
		t.Fatal("missing discoveries")
	}
	r.Command(q.ID, Command{Op: "scan"})
	for _, p := range []*pilot{r.p, q} {
		r.Command(p.ID, Command{Op: "recover", Target: s.ID})
		r.Command(p.ID, Command{Op: "tune", Target: s.ID, Value: s.wave(0)})
		if p.Sync != 0 || p.Signal != 0 {
			t.Fatal("remote hacking")
		}
	}
	steps(r.World, 85)
	if len(r.z.space.finds) != 3 || r.p.Signal == 0 || q.Signal == 0 {
		t.Fatal("replaced shared site", r.p.Self, q.Self)
	}
	r.do(Command{Op: "tune", Target: s.ID, Value: r.p.Signal%9 + 1})
	r.do(Command{Op: "tune", Target: s.ID, Value: r.p.Signal})
	if r.p.Sync != 0 || r.p.calibrate == 0 {
		t.Fatal("brute forcing accepted")
	}
	steps(r.World, 6)
	for i := 0; i < 3; i++ {
		for _, p := range []*pilot{r.p, q} {
			r.Command(p.ID, Command{Op: "tune", Target: s.ID, Slot: i, Value: s.wave(i)})
		}
		steps(r.World, 1)
	}
	if r.p.Items[starKey] != 1 || q.Items[starKey] != 0 || r.p.History.Recoveries != 1 || r.z.objects[s.ID] != nil ||
		q.Signal != 0 || r.p.Action != "idle" {
		t.Fatal("double claim, stale channel or missed reward")
	}
	s = seek(t, r.z, "echo")
	r.p.ship.Z = 165 // Approach the echo from the open side of the port.
	r.p.rest()
	r.do(Command{Op: "slip", Target: s.ID})
	steps(r.World, alignTicks)
	r.z.retire(s)
	completeSlip(t, r.World, r.p)
	if math.Abs(distance(&r.p.ship, &s.Entity)-2) > 1e-6 {
		t.Fatal("disappearing beacon altered committed flight")
	}
}
func TestCombatSeparationAndWreck(t *testing.T) {
	r := berth(t)
	drillAtBerth(t, r.z)
	r.do(Command{Op: "undock"})
	r.do(Command{Op: "orbit", Target: "p1", Value: 7})
	r.do(Command{Op: "attack", Target: "p1"})
	if r.p.Action != "orbit" || r.p.Fire != "" || r.p.Sensors.Fire != "p1" || r.p.OrbitKM != 7 {
		t.Fatal("course lost")
	}
	steps(r.World, 94)
	if r.p.History.Defeats != 1 || r.p.Fire != "" || r.p.Action != "idle" {
		t.Fatal("target not destroyed or fire not released", r.p.Self)
	}
	s := seek(t, r.z, "wreck")
	r.do(Command{Op: "salvage", Target: s.ID})
	steps(r.World, 45)
	if r.p.Items[salvage] != 9 || r.p.History.Salvages != 1 || r.z.objects[s.ID] != nil {
		t.Fatal("wreck recovery failed")
	}
	r.do(Command{Op: "hold", Target: "port", Value: 10})
	steps(r.World, 100)
	if math.Abs(distance(&r.p.ship, &r.z.port)-10) > .001 || r.p.Speed != 0 {
		t.Fatal("range hold")
	}
}

func TestActiveEquipmentAndInsurance(t *testing.T) {
	r := berth(t)
	r.p.Credits = 1000000
	r.order("purchase", 6, 0)
	r.order("board", 6, 0)
	r.order("device", 11, 0)
	r.order("device", 12, 0)
	r.do(Command{Op: "install", Item: 11})
	r.do(Command{Op: "install", Item: 12, Slot: 1})
	r.do(Command{Op: "insurance"})
	r.p.adjust(ice, 54)
	r.p.adjust(cell, 2)
	r.do(Command{Op: "undock"})
	q := join(t, r.World, "ally", 0)
	q.Shield = 5
	acquireForTest(t, r.z, r.p, &q.ship)
	r.do(Command{Op: "activate", Item: 3, Target: q.ID})
	r.do(Command{Op: "activate", Item: 3, Target: q.ID})
	if q.Shield != 67 || r.p.Energy != 78 || r.p.History.Assists != 1 {
		t.Fatal("link cooldown or amount", q.Shield)
	}
	r.order("activate", 2, 0)
	r.order("activate", 1, 0)
	r.order("consume", cell, 0)
	r.order("consume", cell, 0)
	if r.p.Energy != 89 || r.p.Items[cell] != 1 || r.p.CD != [4]int{120, 130, 30, 60} {
		t.Fatal("system activation", r.p.Self)
	}
	r.z.hitPilot(r.p, 40, &r.z.crew[0].Entity)
	if r.p.Shield != r.p.MaxShield-20 {
		t.Fatal("barrier failure")
	}
	r.reload(t, 0)
	r.order("activate", 1, 0)
	if r.p.Flare != 0 || r.p.Reuse[0] != 120 {
		t.Fatal("cooldown bypass")
	}
	r.z.hitPilot(r.p, 10000, &r.z.crew[0].Entity)
	saved := r.hub.Markets.Investors[r.p.ID].Vaults[r.p.homePort()]
	if r.p.Docked || !r.p.inCapsule() || r.p.Insured || r.p.loaded() != 0 || saved.Items[ice] != 54 || saved.Items[cell] != 1 || r.p.History.Losses != 1 || r.p.owns(6) {
		t.Fatal("insurance failed")
	}
	// Re-ship precisely those goods and check a second loss is not insured.
	r.elapse(10)
	r.z.dock(r.p)
	r.do(Command{Op: "board", Item: 0})
	r.elapse(11)
	for _, i := range []int{ice, cell} {
		r.p.adjust(i, saved.Items[i])
		saved.Items[i] = 0
	}
	r.do(Command{Op: "undock"})
	r.elapse(30)
	r.z.hitPilot(r.p, 10000, &r.z.crew[0].Entity)
	saved = r.hub.Markets.Investors[r.p.ID].Vaults[r.p.homePort()]
	if saved.Items[ice] != 27 || saved.Items[cell] != 1 || r.p.loaded() != 0 || r.p.History.Losses != 2 || !r.p.inCapsule() {
		t.Fatal("insurance duplicated")
	}
}

func TestRaidThroughCommands(t *testing.T) {
	r := berth(t)
	r.p.Credits = 1_000_000
	r.order("purchase", 4, 0)
	r.order("board", 4, 0)
	for range 4 {
		r.do(Command{Op: "upgrade"})
	}
	q := join(t, r.World, "logistics", 0)
	r.z.dock(q)
	q.Credits = 200000
	r.Command(q.ID, Command{Op: "purchase", Item: 6})
	r.Command(q.ID, Command{Op: "board", Item: 6})
	r.Command(q.ID, Command{Op: "undock"})
	bystander := join(t, r.World, "watcher", 0)
	survey(t, r)
	s := seek(t, r.z, "breach")
	for _, a := range []*pilot{r.p, q, bystander} {
		a.ship.Z = -165
		a.rest()
		r.Command(a.ID, Command{Op: "slip", Target: s.ID})
	}
	team := []*pilot{r.p, q, bystander}
	done := make(map[*pilot]bool)
	for tick := 0; tick < 120 && len(done) < len(team); tick++ {
		r.World.Tick(nil)
		for _, pilot := range team {
			if done[pilot] || pilot.Action != "idle" {
				continue
			}
			if math.Abs(distance(&pilot.ship, &s.Entity)-2) > 1e-5 || pilot.Speed != 100 {
				t.Fatal("missed entry", pilot.ID)
			}
			done[pilot] = true
		}
	}
	if len(done) != len(team) {
		t.Fatal("missing arrivals", len(done))
	}
	r.do(Command{Op: "breach", Target: s.ID, Value: 1})
	r.Command(q.ID, Command{Op: "breach", Target: s.ID, Value: 2})
	// Commander arrives first by geometry. Either level is valid when both touch.
	steps(r.World, 8)
	raid := r.z.space.raid
	if raid == nil {
		t.Fatal("no encounter")
	}
	waves, pulses, support := 0, 0, 0
	for frame := 0; frame < 1501 && r.z.space.raid != nil; frame++ {
		waves = max(waves, raid.Wave)
		if raid.Pulse > 0 {
			pulses++
		}
		if r.p.Shield < r.p.MaxShield-24 && q.Reuse[2] == 0 {
			r.Command(q.ID, Command{Op: "activate", Item: 3, Target: r.p.ID})
			support++
		}
		for _, a := range []*pilot{r.p, q} {
			if a.Fire != "" || raid.Remaining == 0 {
				continue
			}
			for i := len(raid.units) - 1; i >= 0; i-- {
				if raid.units[i].HP > 0 {
					r.Command(a.ID, Command{Op: "attack", Target: raid.units[i].ID})
					break
				}
			}
		}
		steps(r.World, 1)
	}
	if r.z.space.raid != nil || waves != 3 || pulses == 0 || support == 0 || q.History.Assists == 0 || r.p.Items[relic] != raid.Level ||
		q.Items[relic] != raid.Level || bystander.Items[relic] != 0 || r.p.History.Battles != 1 || q.History.Battles != 1 {
		t.Fatalf("wave %d pulse %d link %d state %+v injuries %d %d rewards %d %d %d", waves, pulses, support, raid.raidState, r.p.History.Losses, q.History.Losses, r.p.Items[relic], q.Items[relic], bystander.Items[relic])
	}
	r.reload(t, 200)
	if r.p.History.Battles != 1 || r.p.Items[relic] != raid.Level {
		t.Fatal("reward failed to persist")
	}
}

func TestRaidExpireAndFullHold(t *testing.T) {
	r := berth(t)
	survey(t, r)
	s := seek(t, r.z, "breach")
	r.p.difficulty = 3
	r.z.begin(r.p, s)
	steps(r.World, 1500)
	if r.z.state() != nil || r.z.objects[s.ID] != nil || r.p.History.Battles != 0 {
		t.Fatal("failed event left an encounter")
	}
	steps(r.World, 201)
	r.z.reveal(r.p)
	s = seek(t, r.z, "breach")
	r.p.ship.X, r.p.ship.Y = s.X, s.Y
	r.p.Cargo = r.p.Capacity
	r.z.begin(r.p, s)
	raid := r.z.space.raid
	raid.credit[r.p.ID] = 800
	r.z.finish(raid, true)
	r.z.dock(r.p)
	r.do(Command{Op: "reserve"})
	if r.p.Reserve != 4 || r.p.room() != 0 {
		t.Fatal("full hold")
	}
	r.order("sell", 0, 2)
	r.do(Command{Op: "reserve"})
	if r.p.Reserve != 2 || r.p.Items[relic] != 2 || r.p.room() != 0 {
		t.Fatal("partial withdrawal")
	}
	for _, e := range r.z.objects {
		if e.Kind == "raider" || e.Kind == "warden" {
			t.Fatal(fmt.Sprintf("dangling %s", e.ID))
		}
	}
}
