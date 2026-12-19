package sim

// A FleetFlight is an opaque identity for one hull in one local volume.
// It is comparable on the server. None of its fields are on the wire.
// The transport binds the lifetime to one connection and one membership.
type FleetFlight struct {
	system, orbit, class int
}

// FleetReading is intentionally less precise than an acquired sensor track.
// In particular neither fitted hit points nor capacitor charge are public.
type FleetReading struct {
	ID     string   `json:"id"`
	Hull   int      `json:"hull"`
	Bands  [3]uint8 `json:"bands"`
	Closed bool     `json:"closed,omitempty"`
	flight FleetFlight
	group  int // within this sample only, based on grid pointer equality
}

func (r FleetReading) VisibleTo(viewer FleetReading) bool {
	return r.ID != "" && viewer.ID != "" && r.group > 0 && r.group == viewer.group
}

// A broadcast describes a ship asking for remote support. Losing the ship,
// leaving the grid or going under protection ends that request. This is
// not a lock check, a safety clearance or permission to use a device.
func (r FleetReading) CanRequest() bool    { return r.ID != "" && !r.Closed }
func (r FleetReading) Flight() FleetFlight { return r.flight }

func integrityPercent(hp, capacity int) uint8 {
	if hp <= 0 || capacity <= 0 {
		return 0
	}
	if hp >= capacity {
		return 100
	}
	// Never hide a surviving point or a small but real loss.
	return uint8(min(99, max(1, (int64(hp)*100+int64(capacity)/2)/int64(capacity))))
}

func (p *pilot) fleetReading() FleetReading {
	if p.Docked || p.masked() || p.crossing() || p.Action == "slip" || p.Hull <= 0 {
		return FleetReading{}
	}
	r := FleetReading{
		ID: p.ID, Hull: p.Class, Closed: p.sheltered() || p.noRemote(),
		flight: FleetFlight{p.sector, p.grid.info.Orbit, p.Class},
	}
	c := p.condition()
	for i := range r.Bands {
		r.Bands[i] = integrityPercent(c.Left[i], c.Max[i])
	}
	return r
}

// FleetReadings takes a transport-supplied roster. Sample each occupied
// grid once under the normal world -> grid lock order. No two grid locks
// overlap and no ship pointer survives the sample.
func (w *World) FleetReadings(roster []string) map[string]FleetReading {
	if len(roster) == 0 || len(roster) > FleetLimit {
		return nil
	}
	out := make(map[string]FleetReading, len(roster))
	w.mu.RLock()
	defer w.mu.RUnlock()
	var sampled [FleetLimit]*sector
	for i, id := range roster {
		p := w.registry[id]
		if p == nil {
			continue
		}
		z := p.grid
		seen := false
		for _, other := range sampled[:i] {
			if other == z {
				seen = true
				break
			}
		}
		if seen {
			continue
		}
		sampled[i] = z
		z.Lock()
		for _, member := range roster[i:] {
			if q := z.players[member]; q != nil && q.grid == z {
				if r := q.fleetReading(); r.ID != "" {
					r.group = i + 1
					out[member] = r
				}
			}
		}
		z.Unlock()
	}
	return out
}
