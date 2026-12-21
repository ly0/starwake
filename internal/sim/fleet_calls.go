package sim

// FleetBearing identifies one public object on one grid. References are
// opaque comparison keys only. Nothing outside this sample reads through
// them. Even equal system, orbit and object IDs can refer to separate rooms.
type FleetBearing struct {
	Name, Kind string
	Class      int
	grid       *sector
	object     *Entity
}

func (p *pilot) onFrequency() bool {
	return !p.Docked && p.Hull > 0 && !p.masked() && !p.crossing() && p.Action != "slip"
}

// FleetPlot samples the caller, the object and the original audience under
// the same grid lock. Check both the published view and live state. A guess
// at a hidden ID cannot be used to locate a ship. Protection from targeting
// does not hide a visible ship, and a bearing never grants a sensor fix.
func (w *World) FleetPlot(caller, id string, origin, orbit int, roster []string) (FleetBearing, map[string]FleetFlight) {
	if id == "" || caller == id || len(roster) == 0 || len(roster) > FleetLimit {
		return FleetBearing{}, nil
	}
	w.mu.RLock()
	defer w.mu.RUnlock()
	p := w.registry[caller]
	if p == nil || p.grid == nil {
		return FleetBearing{}, nil
	}
	z := p.grid
	z.Lock()
	defer z.Unlock()
	if z.players[caller] != p || !p.onFrequency() || z.info.ID+1 != origin || z.info.Orbit != orbit {
		return FleetBearing{}, nil
	}
	e := z.objects[id]
	if e == nil || e.ID != id || e.Kind == catchKind || e.Kind == "" || e.Action == "slip" || e.Action == "cross" || e.Docked {
		return FleetBearing{}, nil
	}
	if e.Kind == "player" {
		other := z.players[id]
		if other == nil || other.grid != z || e != &other.ship || !other.onFrequency() {
			return FleetBearing{}, nil
		}
	} else if e.MaxHP > 0 && e.HP <= 0 {
		return FleetBearing{}, nil
	}
	for i := range z.entities {
		a := &z.entities[i]
		if a.ID != id || a.Kind != e.Kind || a.Docked || a.Action == "slip" || a.Action == "cross" || a.Class != e.Class || a.Name != e.Name {
			continue
		}
		heard := make(map[string]FleetFlight, len(roster))
		for _, member := range roster {
			if q := z.players[member]; q != nil && q.grid == z && q.onFrequency() {
				heard[member] = FleetFlight{q.sector, orbit, q.Class}
			}
		}
		return FleetBearing{a.Name, a.Kind, a.Class, z, e}, heard
	}
	return FleetBearing{}, nil
}

// Seats are one-based. Sample mutual blocks once per active team, including
// between respondents. Never infer who can hear whom from a client packet.
func (w *World) FleetRadio(seats [FleetLimit + 1]string) (links [FleetLimit + 1]uint16) {
	w.hub.Lock()
	defer w.hub.Unlock()
	for i, a := range seats {
		if i == 0 || a == "" {
			continue
		}
		links[i] |= 1 << i
		for j := 1; j < i; j++ {
			if b := seats[j]; b != "" && !w.hub.Network.muted(a, b) && !w.hub.Network.muted(b, a) {
				links[i] |= 1 << j
				links[j] |= 1 << i
			}
		}
	}
	return
}
