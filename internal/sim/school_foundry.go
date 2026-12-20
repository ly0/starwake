package sim

import "fmt"

// The night crew starts work early enough to have one real, unclaimed
// order on the slipway. There is no clock control in the online client.
const shipwrightLead = watchLead + sovDay

func (r *harborClass) openShipyard() error {
	const (
		plate = 8396
	)
	initial := r.now
	stop := &r.syllabus.Stops[0]
	hall, kiln, title := 5342, 5407, "冬湾船台"
	parts := []int{kiln, 5548, 5541, 5597}
	if r.syllabus.Course == "retort" {
		hall, kiln, title = 5345, 5414, "夏汐精炼厂"
		parts = []int{kiln}
	}
	core := 5415 + product(hall).n("key")
	r.station(0, stockpile{hall: 1, core: 1, 7017: 8400})
	for _, id := range parts {
		r.station(0, stockpile{id: 1})
	}
	ticket, err := r.order(0, hall, workRequest{Action: "yardDeploy", Mode: "corp", Planet: 1, Aim: title})
	if err != nil {
		return err
	}
	stop.Fort = ticket
	place := func(id int, action string, n int) error {
		_, err := r.order(0, id, workRequest{Action: action, Ticket: ticket, Count: n})
		return err
	}
	r.now = r.hub.Yards[ticket].Finish
	if err := place(core, "yardCore", 0); err != nil {
		return err
	}
	r.now = r.hub.Yards[ticket].Ready
	if err := place(7017, "yardFuel", 8400); err != nil {
		return err
	}
	for _, id := range parts {
		if err := place(id, "yardFit", 0); err != nil {
			return err
		}
	}
	if err := place(kiln, "yardEnable", 0); err != nil {
		return err
	}
	switch r.syllabus.Course {
	case "retort":
		if err := r.chargeRetort(ticket); err != nil {
			return err
		}
	case "salvage":
		r.passengers[0].adjust(salvage, 8)
		r.station(0, stockpile{7139: 12, 7022: 4})
	case "furnace":
		r.station(0, stockpile{8415: 100})
		for id, n := range product(8414).Fabrication.Inputs {
			r.station(0, stockpile{id: n * 2})
		}
	case "slipway":
		// The two foremen left different delivery instructions. One lot
		// goes to the yard vault, the rest to the orbital port.
		kit := product(5332).Fabrication.Inputs.copy()
		for _, section := range []int{plate, 8388} {
			r.station(0, product(section).Fabrication.Inputs)
			request := workRequest{Action: "yardBuild", Ticket: ticket, Count: 1}
			if section == plate {
				request.Dispatch = "private"
			}
			if _, err := r.order(0, section, request); err != nil {
				return err
			}
			kit.add(section, -1)
		}
		r.station(0, kit)
	}
	for _, j := range r.hub.Yards[ticket].Jobs {
		if j.Until > initial+shipwrightLead-181 {
			return fmt.Errorf("first shift still working")
		}
	}
	if r.now+180 > initial+shipwrightLead {
		return fmt.Errorf("shipyard calendar")
	}
	r.now = initial + shipwrightLead - 181
	return nil
}
