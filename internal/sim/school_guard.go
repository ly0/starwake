package sim

import "fmt"

// Reserve the anchor interval and the slowest magazine in the exercise
// clock. No command sent by a connected pilot can change either clock.
const watchLead = sovDay + 2*900 + 181

func (r *harborClass) raiseWatch() error {
	stop := &r.syllabus.Stops[0]
	initial := r.now
	const (
		fort     = 5334
		core     = 5422
		exchange = 5406
	)
	fuel := pickArticle("stores", "fuel")
	fit := []int{exchange, 5393, 5385, 5376, 5395, 5397, 5377, 5393, 5374, 5381, 5372, 5389}

	locker := stockpile{8324: 600, 8325: 450, 8326: 120, 8327: 120, 8328: 90, 8329: 15, 8330: 10, flakID: 4000}
	material := locker.copy()
	material.add(fort, 1)
	material.add(core, 1)
	material.add(fuel, 50000)
	for _, id := range fit {
		material.add(id, 1)
	}
	r.station(0, material)
	ticket, err := r.order(0, fort, workRequest{Action: "yardDeploy", Mode: "corp", Planet: 1, Aim: "归潮堡"})
	if err != nil {
		return err
	}
	stop.Fort = ticket
	work := func(id int, action string, count int) error {
		req := workRequest{Action: action, Ticket: ticket, Count: count}
		if action == "yardKeep" {
			req.Mode = "shared"
		}
		_, err := r.order(0, id, req)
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
	for _, id := range []int{8324, 8325, 8326, 8327, 8328, 8329, 8330, flakID} {
		if err = work(id, "yardKeep", locker[id]); err != nil {
			return err
		}
	}

	if r.now+180 > initial+watchLead {
		return fmt.Errorf("training calendar")
	}
	r.now = initial + watchLead - 181
	return nil
}

func (r *harborClass) joinWatch() error {
	ticket := r.syllabus.Stops[0].Fort
	// Arrive along an actual modelled side pier, then ask the normal
	// harbour controller to brake, check access and transfer custody.
	x := r.hub.Yards[ticket]
	pier, ok := berthDoor(x.Item, x.installedFace(), x.rim(), 0)
	if !ok {
		return fmt.Errorf("missing training pier")
	}
	p := r.passengers[0]
	start, ok := pier.threshold(x.rim() + p.ship.rim() + .86)
	if !ok {
		return fmt.Errorf("training entrance")
	}
	r.launch(0, ticket, start)
	r.Tick(nil)
	r.Command(p.ID, Command{Op: "dock", Mode: "citadel", Origin: p.sector + 1, Item: p.grid.info.Orbit, Ref: x.ID})
	for n := 0; n < 1800 && (!p.Docked || p.PortClock.Hold > 0); n++ {
		r.Tick(nil)
	}
	if !p.Docked || p.Citadel != ticket {
		return fmt.Errorf("training berth %s %v", p.Action, p.notices)
	}
	r.Command(p.ID, Command{Op: "gunnery", Mode: "claim", Ref: ticket})
	for n, charge := range []int{8324, flakID, 0, 8329, 8327, 0, 8325} {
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
	d := p.grid.fireDecks[ticket]
	r.Command(p.ID, Command{Op: "gunnery", Mode: "release", Ref: ticket, RunID: d.token})
	r.now += 181
	return nil
}
