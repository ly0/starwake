package sim

import (
	"fmt"
	"maps"
	"slices"
)

// Reserve the anchor interval and the slowest magazine in the exercise
// clock. No command sent by a connected pilot can change either clock.
const watchLead = sovDay + 2*900 + 181

func (r *harborClass) raiseWatch() error {
	const exchange = 5406
	fit := []int{exchange, 5393, 5385, 5376, 5395, 5397, 5377, 5393, 5374, 5381, 5372, 5389}

	locker := stockpile{8324: 600, 8325: 450, 8326: 120, 8327: 120, 8328: 90, 8329: 15, 8330: 10, flakID: 4000}
	switch r.syllabus.Course {
	case "titan":
		return r.buildWatch(0, 5340, int((r.now/3600+23)%24), "星髓天垒", fit, locker, stockpile{})
	case "aircover":
		fit = append(fit, 5468)
	case "arc":
		fit = []int{exchange, arcUnit, 5385, 5372, 5389, 5468}
	case "signal":
		fit = []int{exchange, 5360, 5358, 5356, 5352, 5351, 5350, 5372, 5389}
		locker = stockpile{8335: 1, 8336: 1, 8337: 1, 8338: 1, 8339: 1}
	case "ripple":
		fit = []int{exchange, 5366, 5365, 5368, 5367, 5369, 5363, 5372, 5389}
		locker = nil
	case "undertow":
		fit = []int{exchange, 5364, 5372, 5389}
		locker = nil
	}
	// Stock the two independently permissioned shelves from the same real
	// station before boarding. The student performs both fits after joining.
	private := stockpile{}
	if r.syllabus.Course == "refit" {
		private.add(5390, 1)
		locker.add(5392, 1)
	}
	return r.buildWatch(0, 5334, 0, "归潮堡", fit, locker, private)
}

func (r *harborClass) buildWatch(i, fort, hour int, name string, fit []int, locker, private stockpile) error {
	stop := &r.syllabus.Stops[i]
	initial := r.now
	const core, exchange = 5422, 5406
	fuel := pickArticle("stores", "fuel")
	material := locker.copy()
	for id, n := range private {
		material.add(id, n)
	}
	reserve := r.schoolReserve()
	for id, n := range reserve {
		material.add(id, n)
	}
	material.add(fort, 1)
	material.add(core, 1)
	material.add(fuel, 50000)
	for _, id := range fit {
		material.add(id, 1)
	}
	r.station(i, material)
	ticket, err := r.order(i, fort, workRequest{Action: "yardDeploy", Mode: "corp", Planet: 1, Aim: name, Slot: hour})
	if err != nil {
		return err
	}
	stop.Fort = ticket
	work := func(id int, action string, count int) error {
		req := workRequest{Action: action, Ticket: ticket, Count: count}
		if action == "yardKeep" {
			req.Mode = "shared"
		}
		_, err := r.order(i, id, req)
		return err
	}
	r.now = r.hub.Yards[ticket].Finish
	if err = work(core, "yardCore", 0); err != nil {
		return err
	}
	r.now = r.hub.Yards[ticket].Ready
	if err = work(fuel, "yardFuel", 50000); err != nil {
		return err
	}
	for _, id := range fit {
		if err = work(id, "yardFit", 0); err != nil {
			return err
		}
	}
	if err = work(exchange, "yardEnable", 0); err != nil {
		return err
	}
	for _, id := range slices.Sorted(maps.Keys(locker)) {
		if err = work(id, "yardKeep", locker[id]); err != nil {
			return err
		}
	}

	for _, id := range slices.Sorted(maps.Keys(private)) {
		if _, err := r.order(i, id, workRequest{Action: "yardKeep", Ticket: ticket, Count: private[id]}); err != nil {
			return err
		}
	}

	for _, id := range slices.Sorted(maps.Keys(reserve)) {
		if err = work(id, "yardWingIn", reserve[id]); err != nil {
			return err
		}
	}
	if r.now+180 > initial+watchLead {
		return fmt.Errorf("training calendar")
	}
	r.now = initial + watchLead - 181
	return nil
}

func (r *harborClass) moorWatch(i int) error {
	ticket := r.syllabus.Stops[i].Fort
	// Arrive along an actual modelled side pier, then ask the normal
	// harbour controller to brake, check access and transfer custody.
	x := r.hub.Yards[ticket]
	pier, ok := berthDoor(x.Item, x.installedFace(), x.rim(), 0)
	if !ok {
		return fmt.Errorf("missing training pier")
	}
	p := r.passengers[i]
	start, ok := pier.threshold(x.rim() + p.ship.rim() + .86)
	if !ok {
		return fmt.Errorf("training entrance")
	}
	r.launch(i, ticket, start)
	r.Tick(nil)
	r.Command(p.ID, Command{Op: "dock", Mode: "citadel", Origin: p.sector + 1, Item: p.grid.info.Orbit, Ref: x.ID})
	for n := 0; n < 1800 && (!p.Docked || p.PortClock.Hold > 0); n++ {
		r.Tick(nil)
	}
	if !p.Docked || p.Citadel != ticket {
		return fmt.Errorf("training berth %s %v", p.Action, p.notices)
	}
	return nil
}

func (r *harborClass) joinWatch() error {
	if err := r.moorWatch(0); err != nil {
		return err
	}
	p, ticket := r.passengers[0], r.syllabus.Stops[0].Fort
	x := r.hub.Yards[ticket]
	r.Command(p.ID, Command{Op: "gunnery", Mode: "claim", Ref: ticket})
	loads := []int{8324, flakID, 0, 8329, 8327, 0, 8325}
	if r.syllabus.Course == "arc" {
		loads = []int{0, flakID}
	}
	switch r.syllabus.Course {
	case "signal", "ripple", "undertow":
		loads = nil
	}
	for n, charge := range loads {
		if charge == 0 {
			continue
		}
		v := p.grid.deckReading(p, r.now, r.gateTime())
		if v == nil || v.Session <= 0 || n >= len(v.Racks) {
			return fmt.Errorf("training watch %d %v", n, p.notices)
		}
		a := v.Racks[n]
		r.Command(p.ID, Command{Op: "gunnery", Mode: "load", Ref: ticket, Trade: int64(v.Sequence), RunID: v.Session, Slot: a.Slot, Item: a.Mount, Origin: charge})
		if r.hub.Yards[ticket].Parts[a.Slot].Clip.Charge != charge {
			return fmt.Errorf("training magazine %d %v", charge, p.notices)
		}
	}
	if err := r.loadWings(p, ticket); err != nil {
		return err
	}
	d := p.grid.fireDecks[ticket]
	r.Command(p.ID, Command{Op: "gunnery", Mode: "release", Ref: ticket, RunID: d.token})
	r.now += 181
	if r.syllabus.Course == "arc" {
		return r.towHulls(x, p)
	}
	switch r.syllabus.Course {
	case "signal":
		return r.receiver(x, 1, 156, 0)
	case "ripple":
		if err := r.receiver(x, 1, 13, -7); err != nil {
			return err
		}
		return r.receiver(x, 2, 10, 7)
	case "undertow":
		return r.receiver(x, 1, 13, 0)
	}
	return nil
}

// Only the disconnected rehearsal generator can create training hulls. Every
// target is a recoverable ship in the exercise ledger. Place them in a bent
// line with adjacent gaps inside reach and every other gap outside it.
func (r *harborClass) towHulls(x *stead, p *pilot) error {
	if r.syllabus.Course != "arc" || !p.Docked || p.Citadel != x.ID {
		return fmt.Errorf("training berth unavailable")
	}
	if r.hub.Adrift == nil {
		r.hub.Adrift = make(map[int64]*adriftHull)
	}
	origin := axis3{x.Pad[0], x.Pad[1] + x.rim() + 34, x.Pad[2] + 18}
	for i, step := range []struct {
		class  int
		offset axis3
	}{
		{156, axis3{-39, -6, -5}},
		{157, axis3{-23, 1, 3}},
		{158, axis3{-8, -4, -4}},
		{159, axis3{7, -5, 6}},
		{152, axis3{23, 2, 7}},
		{153, axis3{39, -2, -3}},
	} {
		id := r.hub.next()
		k := step.class
		shell := codex.Hulls[k]
		at := origin.add(step.offset)
		a := &adriftHull{System: p.sector, Orbit: p.grid.info.Orbit, Serial: id, Frame: retainedHull{Hull: k, Serial: id}, Stamp: r.gateTime(), Charge: 100,
			Body: Entity{ID: emptyShipID(id), Kind: "vacant", Class: k, Principal: p.ID, Name: fmt.Sprintf("退役 %02d · %s", i+1, shell.Name),
				X: at.x, Y: at.y, Z: at.z, RimM: (shell.RadiusMM + 999) / 1000, HP: shell.Armor, MaxHP: shell.Armor, Shield: shell.Shield}}
		if !capital(k) || !a.valid(id, r.hub.names) {
			return fmt.Errorf("invalid training hull %d", k)
		}
		r.hub.Adrift[id] = a
		p.grid.attachVacant(a)
	}
	return nil
}
