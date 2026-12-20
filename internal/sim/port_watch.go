package sim

import "slices"

// Keep an evacuated citadel's shift, not its players, grid, targeting
// systems, weapons or effects. Like the deep grid map, this small cache
// belongs to the parent star under World.mu (write). A runner's npc holds
// its own helm, not a pointer to the former sector.
type restingShift struct {
	way   int
	fleet *portFleet
}

const maxShiftPause = 750 // 150 s, longer than the longest replacement delay

func (home *sector) closeGrid(z *sector) {
	if z.ballistic.Load() {
		return
	}
	delete(home.deep, z.info.Orbit)
	f := z.portShips
	if f == nil {
		f = z.resuming
	}
	if f == nil || len(f.docks) == 0 || f.docks[0].host.Kind != "habitat" {
		return
	}
	home.resting = slices.DeleteFunc(home.resting, func(s restingShift) bool {
		return s.way == z.info.Orbit || s.fleet.last+maxShiftPause < f.last
	})
	// A succession of visits to different, private stations must not
	// keep all their sectors resident. Most recent eight per star.
	if len(home.resting) >= 8 {
		home.resting = slices.Delete(home.resting, 0, 1)
	}
	home.resting = append(home.resting, restingShift{z.info.Orbit, f})
}

func (home *sector) openGrid(z *sector) {
	for i, s := range home.resting {
		if s.way != z.info.Orbit {
			continue
		}
		z.resuming = s.fleet
		home.resting = slices.Delete(home.resting, i, i+1)
		return
	}
}

// Confirm the actual building is still operational on this grid first.
// Its name or plating can change, its physical address must match.
func (z *sector) resumeShift(e *Entity) bool {
	f := z.resuming
	if f == nil || e.Kind != "habitat" {
		return false
	}
	if z.launchFrame > f.last+maxShiftPause {
		z.resuming = nil
		return false
	}
	// A berth may reopen before the rest of its grid. Attach only the
	// shift whose building is live, regardless of the yard map order.
	for i, a := range f.docks {
		old := a.host
		if old.ID != e.ID {
			continue
		}
		f.docks = slices.Delete(f.docks, i, i+1)
		if len(f.docks) == 0 {
			z.resuming = nil
		}
		if e.Variant != old.Variant || e.X != old.X || e.Y != old.Y || e.Z != old.Z || e.RimM != old.RimM || e.Face != old.Face {
			return false
		}
		if z.portShips == nil {
			z.portShips = &portFleet{live: make(map[string]*portRun)}
		}
		active := z.portShips
		active.last = max(active.last, f.last)
		active.serial = max(active.serial, f.serial)
		a.host = e
		active.docks = append(active.docks, a)
		for j := range a.runs {
			r := &a.runs[j]
			if r.npc == nil {
				continue
			}
			active.live[r.ID] = r
			z.objects[r.ID] = &r.Entity
			delete(f.live, r.ID)
		}
		z.fresh = true
		return true
	}
	return false
}

// A contact continues its shift across an empty interval. This never
// extrapolates using client time. After a long absence all previously
// scheduled replacements are due. Bound the work on a new pilot's tick.
func (z *sector) catchUpShift(frame uint64) {
	// checkYards and staffPort have inspected all current installations.
	z.resuming = nil
	f := z.portShips
	if f == nil || f.last == 0 || frame <= f.last+1 {
		return
	}
	if frame > f.last+maxShiftPause {
		for _, a := range f.docks {
			for i := range a.runs {
				r := &a.runs[i]
				z.retireRun(r, false)
				a.begin(z, r, i, true)
			}
		}
	} else {
		for t := f.last + 1; t < frame; t++ {
			z.launchFrame = t
			z.advanceShift(t, false)
		}
		z.launchFrame = frame
	}
	f.last = frame - 1
}
