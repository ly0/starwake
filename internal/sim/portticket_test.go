package sim

import "testing"

func TestPassengerIndustrialBerth(t *testing.T) {
	w := New()
	justiceClock(w)
	p := slotPilot(t, w, "furnace", 1, 0)
	const industrial, titan = 152, 192
	t.Log(geo.Stars[1].Name, geo.Stars[1].Security, whereShip(p.berth()), codex.Hulls[industrial].Name)
	if !capital(industrial) || supercapital(industrial) || berthRule(industrial, p.berth()) != "" || berthRule(titan, p.berth()) == "" {
		t.Fatal("industrial and supercapital berths must differ")
	}
	p.deliverHull(industrial)
	w.Command(p.ID, Command{Op: "board", Item: industrial})
	w.Command(p.ID, Command{Op: "undock"})
	if p.Active != industrial || p.Docked {
		t.Fatal("unable to undock", p.notices)
	}
	steps(w, p.PortClock.Hold)
	w.Command(p.ID, Command{Op: "dock"})
	for i := 0; i < 2400 && !p.Docked; i++ {
		w.Tick(nil)
	}
	if !p.Docked || p.Citadel != 0 || p.berth() != 1 || p.Active != industrial {
		t.Fatal("industrial did not return to the NPC station", p.Action, p.notices)
	}
	t.Log("return", p.berth(), p.Active, p.Docked)
}

func TestPassengerChoiceAndCustody(t *testing.T) {
	w := New()
	clock := justiceClock(w)
	p := slotPilot(t, w, "transit", 1, 0)
	x := openHaven(t, w, p)
	const titan, industrial = 192, 152
	p.deliverHull(industrial)
	p.deliverHull(titan)
	w.Command(p.ID, Command{Op: "board", Item: titan})
	w.Command(p.ID, Command{Op: "undock"})
	orderCitadel(w, p, x)
	untilMoored(t, w, p, x)
	origin, quay := p.berth(), x.ID
	money, fleet, owned, fit := p.Credits, p.Fleet, p.Owned, p.Equipment
	check := func() {
		t.Helper()
		if p.Credits != money || p.Owned != owned || p.Fleet != fleet || p.Equipment != fit || !p.Docked {
			t.Fatal("passage must never settle, commission or refit a ship", p.Active, p.notices)
		}
	}
	out := Command{Op: "passenger", Mode: "pod", Origin: origin + 1, Slot: titan + 1, Item: industrial, Value: 1}
	checkStays := func() {
		t.Helper()
		check()
		if p.Shuttle.Total != 0 || p.Active != titan || p.Citadel != quay || p.Berths[industrial] != 2 || p.Berths[titan] != 0 || p.Quays[titan] != 0 {
			t.Fatal("changed source on refusal or cancellation", p.Active, p.notices, p.Shuttle)
		}
	}
	for _, mutate := range []func(*Command){
		func(c *Command) { c.Op = "shuttle" }, func(c *Command) { c.Mode = "" }, func(c *Command) { c.Mode = "free" },
		func(c *Command) { c.Item = -1 }, func(c *Command) { c.Item = capsuleClass }, func(c *Command) { c.Item = 153 },
		func(c *Command) { c.Origin = 1 }, func(c *Command) { c.Slot = 0 }, func(c *Command) { c.Item = titan },
		func(c *Command) { c.Value = 2 }, func(c *Command) { c.Ref = quay },
	} {
		bad := out
		mutate(&bad)
		w.Command(p.ID, bad)
		checkStays()
	}
	p.Task.Units = 1
	w.Command(p.ID, out)
	checkStays()
	p.Task.Units = 0
	p.Rescue.Mask = 1
	w.Command(p.ID, out)
	checkStays()
	p.Rescue.Mask = 0
	p.Cargo = 1
	w.Command(p.ID, out)
	checkStays()
	p.Cargo = 0
	p.Law.Weapons = *clock + 1
	w.Command(p.ID, out)
	checkStays()
	p.Law.Weapons = 0
	queue := func(c Command) {
		t.Helper()
		w.Command(p.ID, c)
		if p.Shuttle.Ticks < 2 || p.Shuttle.PodOnly != (c.Mode == "pod") || p.Shuttle.Hull != c.Item || p.Shuttle.Source != p.Active {
			t.Fatal("incorrect seat", p.Shuttle, p.notices)
		}
		check()
	}
	arrive := func() {
		t.Helper()
		for range p.Shuttle.Ticks {
			w.Tick(nil)
		}
		if p.Shuttle != (passengerTrip{}) {
			t.Fatal("dangling passage")
		}
		check()
	}
	queue(out)
	w.Tick(nil)
	w.Command(p.ID, Command{Op: "shuttle", Mode: "cancel"})
	checkStays()
	queue(out)
	w.Tick(nil)
	w = checkpointPress(t, w, clock)
	p = w.registry[p.ID]
	checkStays()
	queue(out)
	p.Berths[industrial] = 0 // custody must still match on arrival
	arrive()
	p.Berths[industrial] = 2
	checkStays()
	queue(out)
	arrive()
	if !p.inCapsule() || p.Class != capsuleClass || p.Citadel != 0 || p.berth() != 1 || p.Berths[industrial] != 2 || p.Berths[titan] != origin+1 || p.Quays[titan] != quay || p.LastShip != titan+1 || p.TransferUntil != *clock+10 {
		t.Fatal("expected pod only, both hulls parked", p.Active, p.notices)
	}
	home := Command{Op: "passenger", Mode: "pod", Item: titan, Origin: 2, Slot: capsuleClass + 1, Value: origin, Ref: quay}
	w.Command(p.ID, home)
	if p.Shuttle.Total != 0 {
		t.Fatal("session restriction bypass")
	}
	w = checkpointPress(t, w, clock)
	p = w.registry[p.ID]
	check()
	*clock += 10
	queue(home)
	arrive()
	if !p.inCapsule() || p.Citadel != quay || p.Berths[industrial] != 2 || p.Berths[titan] != origin+1 || p.TransferUntil > *clock {
		t.Fatal("capsule return", p.Active, p.notices)
	}
	out.Slot = capsuleClass + 1
	out.Mode = "board"
	queue(out)
	arrive()
	if p.Active != industrial || p.Citadel != 0 || p.Berths[industrial] != 0 || p.Quays[titan] != quay || p.LastShip != 0 || p.TransferUntil != *clock+10 {
		t.Fatal("explicitly board the existing industrial", p.Active, p.notices)
	}
	*clock += 10
	home.Slot = industrial + 1
	home.Mode = "board"
	queue(home)
	arrive()
	checkStays()
}
