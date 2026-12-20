package sim

import "fmt"

// A visit has no effect on any other course. Carry the same regional
// identity through all four exercises, including an independently installed
// night shift. Only the classroom coach sees the assignment.
type labAssignment struct {
	Sector int    `json:"sector"`
	System string `json:"system"`
	Site   int64  `json:"site,omitempty"`
	Gas    int    `json:"gas"`
	Sheet  int    `json:"sheet"`
	Result int    `json:"result"`
	Order  int64  `json:"order,omitempty"`
}

func (r *harborClass) postLab() (*labAssignment, error) {
	stop := &r.syllabus.Stops[0]
	for _, leg := range nearbyGates(stop.Sector, 25) {
		realm := leg.Realm
		if nightClass(realm) != 8 || !labDistrict(realm, chemicalLab) {
			continue
		}
		band := geo.Stars[realm].Region % 8
		sheet := labLines()[band][0]
		a := &labAssignment{Sector: realm, System: realmName(realm), Gas: cloudFirst + band, Sheet: sheet, Result: product(sheet).n("reaction")}
		stop.Lab = a
		return a, nil
	}
	return nil, fmt.Errorf("no training district in reach")
}

func (r *harborClass) chargeRetort(ticket int64) error {
	a, err := r.postLab()
	if err != nil {
		return err
	}
	b := product(a.Result).Fabrication
	if b.Inputs[a.Gas] != 40 || b.Formula != a.Sheet || b.Service != "serum" {
		return fmt.Errorf("mismatched feed")
	}
	r.station(0, stockpile{a.Sheet: 1})
	r.station(0, b.Inputs)
	// Keep exactly one sheet tied up until the player collects the order.
	// Its original delivery instruction points at the owner's refinery bin.
	id, err := r.order(0, a.Result, workRequest{Action: "yardBuild", Ticket: ticket, Count: 1, Feed: "local", Dispatch: "private"})
	if err != nil {
		return err
	}
	a.Order = id
	r.station(0, b.Inputs)
	return nil
}

func (r *harborClass) enterLab() error {
	a, err := r.postLab()
	if err != nil {
		return err
	}
	p := r.passengers[0]
	kind := chemicalLab
	fit := fittedShip{Hull: 3}
	switch r.syllabus.Course {
	case "dew":
		kind = nebula
	case "cordon":
		fit = escortFit()
	}
	r.board(0, fit.Hull)
	if err := r.fit(p, fit); err != nil {
		return err
	}
	if kind == nebula {
		k := pickArticle("kit", "gas")
		r.station(0, stockpile{k: 1})
		if _, err := r.order(0, k, workRequest{Page: "survey", Action: "rackMount", Mode: "vault", Slot: 0}); err != nil {
			return err
		}
	} else if r.syllabus.Course == "cask" {
		if _, err := r.order(0, 0, workRequest{Page: "survey", Action: "supplyScan"}); err != nil {
			return err
		}
		if !p.instrument("data") {
			return fmt.Errorf("missing codebreaker")
		}
	}
	// Select an actual field. No substitutions are made in the two clouds
	// or the sealed cargo. The second watch starts after the combat watch.
	for range 1024 {
		s := r.hub.createSite(a.Sector, kind, fieldTier(a.Sector, kind, 0), r.now)
		near := axis3{x: 1.25}
		if kind == nebula {
			if s.gasKind(0) != a.Gas || s.gasLeft(1) == 0 || s.flashPower() != 0 {
				continue
			}
		} else {
			if s.contents(0)[a.Sheet] != 1 {
				continue
			}
			if r.syllabus.Course == "cask" {
				near = s.crateAt(0).add(near)
			}
		}
		a.Site = s.ID
		r.hub.setSite(s)
		if r.syllabus.Course == "cask" {
			if err := r.relieveEscort(s); err != nil {
				return err
			}
		}
		p.grid.command(p, Command{Op: "undock"})
		if p.Docked || p.Active != fit.Hull {
			return fmt.Errorf("training departure")
		}
		p.clearPortClock()
		r.placeInRealm(p, mouth{a.Sector, s.Way}, near)
		r.hub.alertSite(a.Sector, s.Way, r.now)
		return nil
	}
	return fmt.Errorf("no matching yield")
}

const labLead = 420

func escortFit() fittedShip {
	return fittedShip{Hull: 109, Primary: 1, Slots: [equipmentSlots]uint8{0: 21, 1: 21, 2: 21, 3: 21, 4: 21, 5: 21, 8: 42, 9: 42, 10: 40, 11: 34, 12: 32, 13: 45, 14: 45, 16: 33, 17: 35, 18: 39, 19: 39, 20: 39}}
}

// Before admitting a codebreaker, let an allied pilot fly the same cover
// shift. Targeting, range, capacitor, reinforcements, recovery and loot
// use the live simulation. Neither access nor damage is set by the lesson.
func (r *harborClass) relieveEscort(s surveySite) error {
	handover := r.now + labLead
	guard := r.passengers[1]
	fit := escortFit()
	r.board(1, fit.Hull)
	if err := r.fit(guard, fit); err != nil {
		return err
	}
	guard.grid.command(guard, Command{Op: "undock"})
	if guard.Docked || guard.Active != fit.Hull {
		return fmt.Errorf("escort departure")
	}
	guard.clearPortClock()
	r.placeInRealm(guard, mouth{s.Realm, s.Way}, axis3{x: 1.25})
	for frame := 0; r.now < handover; frame++ {
		if guard.Active != fit.Hull || guard.Docked {
			break
		}
		if raid := guard.grid.space.raid; raid != nil {
			if guard.Fire == "" && guard.Sensors.Fire == "" {
				for _, u := range raid.units {
					if u.HP > 0 {
						r.Command(guard.ID, Command{Op: "attack", Target: u.ID, Origin: guard.sector + 1, Item: s.Way})
						break
					}
				}
			}
		} else if r.hub.stage(s.Realm, s.Way).Clear != 0 {
			r.now = handover
			return nil
		}
		r.Tick(nil)
		if (frame+1)%(1000/TickMS) == 0 {
			r.now++
		}
	}
	return fmt.Errorf("escort unable to relieve watch")
}
