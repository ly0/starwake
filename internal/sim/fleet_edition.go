package sim

// An unversioned save used the first free class after the 200 ships for
// its escape capsule. Fourteen more ships now occupy that part of the
// catalogue. Only fields which admit vehicles can ever contain this
// sentinel. Never touch deeds, artwork numbers, quantities, LastShip
// (one based), fitted equipment, cargo keys or destroyed ship IDs.
const firstCapsuleClass = 200
const fleetEdition = 1

func upgradeVehicle(class *int) {
	if *class == firstCapsuleClass {
		*class = capsuleClass
	}
}

func (s *profile) readFleet() bool {
	if s.FleetEdition != 0 {
		return s.FleetEdition == fleetEdition
	}
	s.FleetEdition = fleetEdition
	if b := s.PortCalls; b != nil {
		for i := range b.Entries {
			call := &b.Entries[i]
			upgradeVehicle(&call.Hull)
			if call.Boarded == firstCapsuleClass+1 {
				call.Boarded = capsuleClass + 1
			}
		}
	}
	c := s.Career
	if c == nil {
		return true
	}
	upgradeVehicle(&c.Active)
	if c.Escape != nil {
		upgradeVehicle(&c.Escape.Hull)
	}
	if b := c.Travel; b != nil {
		for i := range b.Legs {
			upgradeVehicle(&b.Legs[i].Hull)
		}
		for _, v := range b.First {
			if v != nil {
				upgradeVehicle(&v.Hull)
			}
		}
		if b.LongFold != nil {
			upgradeVehicle(&b.LongFold.Hull)
		}
		if b.LongJump != nil {
			upgradeVehicle(&b.LongJump.Hull)
		}
	}
	for key, v := range c.Times {
		upgradeVehicle(&v.Class)
		c.Times[key] = v
	}
	return true
}

func (l *ledger) readFleet() bool {
	if l.FleetEdition != 0 {
		return l.FleetEdition == fleetEdition
	}
	l.FleetEdition = fleetEdition
	for _, row := range l.Podium {
		for k := range row {
			upgradeVehicle(&row[k].Class)
		}
	}
	for _, mail := range l.Losses {
		for _, v := range mail {
			if v == nil {
				continue
			} // Let normal restore validation reject missing records.
			upgradeVehicle(&v.Hull)
			for i := range v.Sources {
				upgradeVehicle(&v.Sources[i].Hull)
			}
		}
	}
	return true
}
