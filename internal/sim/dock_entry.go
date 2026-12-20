package sim

import "math"

// The owner can miss the entire approach between two snapshots. Keep the
// two physical observations of the last accepted order together. A transfer
// to a new grid is committed at the end of a tick, before the next update.
type landingStart struct {
	pier        pierAdvice
	turn        axis3 // optional outer lead-in, never a transfer point
	pending     int64
	track       *portTrack
	target      string
	steps       uint64
	gap, speed  int
	align, warp int
	edgeOutside bool
	automatic   bool
}

// Private, short-lived and immutable. Values are metres, m/s and simulation
// steps. The client may stage a crane or a camera, never delay admission.
type dockEntry struct {
	Frame       uint64 `json:"frame"`
	Ticks       uint64 `json:"ticks"`
	Gap         int    `json:"gap"`
	Final       int    `json:"final"`
	Speed       int    `json:"speed"`
	AlignTicks  int    `json:"alignTicks,omitempty"`
	WarpTicks   int    `json:"warpTicks,omitempty"`
	EdgeOutside bool   `json:"edgeOutside,omitempty"`
	Automatic   bool   `json:"automatic,omitempty"`
	Citadel     bool   `json:"citadel,omitempty"`
}

// The whole-metre transponder is not an admission test. At 1,000.4 m
// the display rounds down but the pilot is still outside the ring.
func landingGap(km float64, citadel bool) (int, bool) {
	m := int(math.Round(km * 1000))
	return m, citadel && m == int(citadelCaptureKM*1000) && !insideCitadelRing(km)
}

func (z *sector) requestBerth(p *pilot, e *Entity) {
	// A distant destination starts a normal approach. Check a transfer
	// already within the docking ring before disturbing the present course.
	if p.PortClock.Hold > 0 && distance(&p.ship, e) <= 1+1e-8 && p.berthWait() {
		return
	}
	if p.Action == "dock" && p.Target == e.ID {
		return
	}
	p.course("dock", e.ID)
	gap, outside := landingGap(distance(&p.ship, e), e.Kind == "habitat")
	p.landing = landingStart{
		target: e.ID, track: startPortTrack(p, e, gap),
		gap: gap, edgeOutside: outside, speed: p.Speed,
	}
}

// Call only after the facility has revalidated range, permission and hull.
// The general dock() operation also handles medical and passenger transfers,
// which must never publish a flight arrival.
func (z *sector) berthShip(p *pilot, e *Entity) {
	start := p.landing
	final := int(math.Round(1000 * distance(&p.ship, e)))
	z.logBerth(p, e, start, final)
	z.dock(p)
	p.startPortClock(true)
	if start.target == "" || start.target != e.ID || start.steps == 0 {
		return
	}
	p.DockEntry = &dockEntry{
		Frame: z.launchFrame, Ticks: start.steps,
		AlignTicks: start.align, WarpTicks: start.warp, EdgeOutside: start.edgeOutside,
		Gap: start.gap, Final: final, Speed: start.speed, Automatic: start.automatic,
		Citadel: e.Kind == "habitat",
	}
}

// Count the owning grid's steps. A command outside simulation is
// synchronized on the sector, not on the global tick counter. An empty
// destination can also have a very old previous publication frame.
func (p *pilot) advanceLanding(frame uint64) {
	if p.landing.target != "" {
		p.landing.track.observe(p, p.landing.steps)
		p.landing.steps++
	}
	if e := p.DockEntry; e != nil && (!p.Docked || frame < e.Frame || frame-e.Frame >= 1000/TickMS) {
		p.DockEntry = nil
	}
}
