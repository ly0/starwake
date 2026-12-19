package sim

// A public hop between two catalogue beacons, sampled in 200 ms steps.
// There is no ship offset, lane, heading, landing radius or private name.
type FormationLeg struct {
	From    int         `json:"from"`
	Clock   *flightSpec `json:"clock,omitempty"`
	To      int         `json:"to"`
	Class   int         `json:"class"`
	Pace    *int        `json:"pace,omitempty"`
	Frames  int         `json:"frames"`
	Elapsed int         `json:"elapsed"`
}

// A crossing is in neither local volume. Remote fleet members get a
// directionless "in flight" flag for any private or midcourse itinerary.
// Take the grid mutex inside the world read lock as Command does: membership
// is fixed by the latter but actions can change under the former.
func (w *World) FormationPosition(id string) (system, orbit int, moving bool, leg *FormationLeg) {
	w.mu.RLock()
	defer w.mu.RUnlock()
	p := w.registry[id]
	if p == nil {
		return -1, 0, false, nil
	}
	z := p.grid
	z.Lock()
	defer z.Unlock()
	here, from := p.sector, z.info.Orbit
	if !p.crossing() {
		return here, p.reportedOrbit(), false, nil
	}
	trip := p.voyage
	if p.Fix == nil && validOrbit(here, from) && validOrbit(here, trip.To) && trip.To != from && trip.Frames > 0 {
		leg = &FormationLeg{From: from, To: trip.To, Class: p.Class, Frames: trip.Frames, Elapsed: min(p.slipTicks, trip.Frames)}
		if f := p.Inbound; f != nil {
			leg.Clock = &flightSpec{Rate: f.Rate, Cruise: f.Entry / .75}
		}
		if p.Wing != nil {
			pace := p.pace()
			leg.Pace = &pace
		}
	}
	return here, -1, true, leg
}
