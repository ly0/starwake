package sim

// The link is public. Repair times, offline gear and returning craft
// are private. Never send this record with the scene or put it in a save.
// Durations are *remaining simulation steps* at the current pulse phase.
// Zero means no outstanding job. Recharge, a new hit or a launch can
// change the estimate at any time. The schedule cannot advance the beam.
type shoreWork struct {
	Shield  int `json:"shield,omitempty"`
	Plate   int `json:"plate,omitempty"`
	Frame   int `json:"frame,omitempty"`
	Cell    int `json:"cell,omitempty"`
	Gear    int `json:"gear,omitempty"`
	Bay     int `json:"bay,omitempty"`
	Modules int `json:"modules,omitempty"`
	Groups  int `json:"groups,omitempty"`
}

const (
	shorePeriod = 1000 / TickMS
	shoreCharge = 5
	shoreModule = 4
)

func shoreIncrement(capacity int) int { return max(1, (capacity+29)/30) }
func (p *pilot) serviceable(u *airUnit) bool {
	return u.Ship == p.Active && u.Moor == nil && p.air[u.Serial] == nil
}
func (p *pilot) shoreSchedule() (work shoreWork) {
	if !p.Tether.Active || !p.Tether.Repair || p.Docked || p.Hull <= 0 {
		return
	}
	duration := func(missing, increment int) int {
		if missing <= 0 {
			return 0
		}
		return ((missing-1)/increment+1)*shorePeriod - p.repairPulse
	}
	health := p.condition()
	frame, plate := health.missing(frameBand), health.missing(armorBand)
	pace := shoreIncrement(p.MaxHull)
	work.Shield = duration(health.missing(shieldBand), shoreIncrement(p.MaxShield))
	work.Frame = duration(frame, pace)
	// Structure and armour share a budget. Unused points in the pulse
	// completing a frame are already available to the armour in that pulse.
	if plate > 0 {
		work.Plate = duration(frame+plate, pace)
	}
	work.Cell = duration(100-p.Energy, shoreCharge)
	for _, w := range p.Equipment.Wear[p.Active] {
		if w > 0 {
			work.Modules++
			work.Gear = max(work.Gear, duration(int(w), shoreModule))
		}
	}
	for i := range p.Bay.Units {
		u := &p.Bay.Units[i]
		if !p.serviceable(u) {
			continue
		}
		capacity := u.shieldMax()
		if u.Shield >= capacity && u.Lost <= 0 && u.Wear == 0 {
			continue
		}
		work.Groups++
		// A wing replaces one unit's share of body HP at a time. Its
		// shield is restored against the capacity of the entire group.
		work.Bay = max(work.Bay, duration(capacity-u.Shield, shoreIncrement(capacity)), duration(max(1, u.Lost), shoreIncrement(u.hitpoints())))
	}
	return
}
