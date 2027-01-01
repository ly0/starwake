package sim

import "fmt"

// Two independent corporations, one XL departure berth and one hostile
// port. The disconnected generator is the only place with a movable clock.
// Once packed, neither the browser nor the range officer can change time,
// grant a module, force a hit or decide the outcome.
func (r *harborClass) enterSiege() error {
	for _, crew := range []struct {
		star              int
		pilot, tag, guild string
	}{
		{1090, "望舒", "WEST", "暮湾守备军"},
		{1346, "逐日", "NOVA", "晨星远征军"},
		{1202, "见明", "DAWN", "破晓观测站"},
	} {
		if err := r.register(crew.star, crew.pilot, crew.tag, crew.guild); err != nil {
			return err
		}
	}
	r.now += anchorWeek
	arrival := r.now + 10*sovDay
	if err := r.raiseWatch(); err != nil {
		return err
	}
	if err := r.joinWatch(); err != nil {
		return err
	}

	const hull, launcher, round, device = 199, 7847, 8006, 7651
	const banks, rounds = 3, 2
	p := r.passengers[1]
	fuel, units, _ := p.systemBill(product(device), 0)
	stock := stockpile{launcher: banks, round: banks * rounds, device: 1, fuel: units}
	if err := r.buildWatch(1, 5334, 0, "晨星集结港", []int{5406}, stockpile{}, stock); err != nil {
		return err
	}
	if err := r.moorWatch(1); err != nil {
		return err
	}
	p.deliverHull(hull)
	r.Command(p.ID, Command{Op: "board", Item: hull})
	if p.Active != hull {
		return fmt.Errorf("titan boarding: %v", p.notices)
	}
	// F1–F3 are real missile magazines. The independent F4 projector
	// remains available against capital ships, never against the tower.
	for slot, weapon := range []int{launcher, launcher, launcher, device} {
		if _, err := r.order(1, weapon, workRequest{Page: "systems", Ticket: p.Citadel, Action: "rackMount", Mode: "vault", Slot: slot}); err != nil {
			return err
		}
		if slot < banks {
			if _, err := r.order(1, round, workRequest{Action: "yardTake", Ticket: p.Citadel, Count: rounds}); err != nil {
				return err
			}
			r.Command(p.ID, Command{Op: "gunFeed", Mode: "load", Origin: p.sector + 1, Item: p.grid.info.Orbit,
				Value: hull, Ref: p.Equipment.Order, Slot: slot, Charge: round})
			if load := p.magazine(slot); load.ID != round || load.Units != rounds {
				return fmt.Errorf("titan launcher %d: %v", slot, p.notices)
			}
		}
	}
	for left := units; left > 0; {
		n := min(10000, left)
		if _, err := r.order(1, fuel, workRequest{Action: "yardTake", Ticket: p.Citadel, Count: n}); err != nil {
			return err
		}
		left -= n
	}
	if err := r.siegeHistory(arrival); err != nil {
		return err
	}
	x := r.hub.Yards[r.syllabus.Stops[0].Fort]
	// Leave room for a normal local warp to the wreck. No flight,
	// target lock or fire order is issued here.
	vec := axis3{.155, -1, .102}.direction()
	r.launch(1, x.ID, vec.mul(x.rim()+p.ship.rim()+slipMinKM+5))
	p.face = initialHeading.turned(vec.mul(-1))
	if p.Docked || p.grid != r.passengers[0].grid || p.systemAt(0) != product(launcher) || p.systemAt(3) != product(device) || p.sheltered() {
		return fmt.Errorf("titan departure: %v", p.notices)
	}
	return nil
}

// Replay the earlier fleet's fire before the checkpoint through the normal
// damage ledger. Each layer reaches its real limit and each reinforcement
// must expire. Stop with one volley left. No scripted damage survives join.
func (r *harborClass) siegeHistory(arrival int64) error {
	const remaining = 68400
	z := r.passengers[0].grid
	id := r.syllabus.Stops[0].Fort
	x := r.hub.Yards[id]
	e := &z.posts[id].Entity
	ref := &Entity{ID: "vanguard", Kind: "raider", Name: "远征先遣队"}
	rate := x.model().n("rate")
	last := (arrival/3600 - 1) * 3600
	shield := last - 2*sovDay
	for i, capacity := range x.hullLayers() {
		start := []int64{shield - sovDay - 1800, shield, last}[i]
		stop := start + int64((capacity+rate-1)/rate)
		if i == 2 {
			capacity -= remaining
			stop = arrival
		}
		count := (capacity + rate - 1) / rate
		if start < r.now || stop-start < int64(count) {
			return fmt.Errorf("siege schedule %d", i)
		}
		for j := 0; j < count; j++ {
			r.now = start + int64(j)*(stop-start)/int64(count)
			z.damagePost(nil, e, min(rate, capacity-j*rate), ref, "nova")
		}
		x = r.hub.Yards[id]
		if x == nil || x.Wounds[i] != capacity || i == 0 && x.Reinforced != shield || i == 1 && x.Reinforced != last {
			return fmt.Errorf("siege layer %d", i)
		}
	}
	r.now = arrival
	if x.Recover <= arrival || x.shielded(arrival) || e.Shield != 0 || e.HP != remaining {
		return fmt.Errorf("siege handoff")
	}
	return nil
}
