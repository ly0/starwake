package sim

// A visible departure does not use the hidden ship entry record. The
// hull keeps moving along the launch lane and everyone can see its path.
// Leaving protection never shortens the independent berth transfer time.
const portGuardTicks = 30_000 / TickMS

type portClock struct {
	Guard   int  `json:"guard,omitempty"`
	Hold    int  `json:"hold,omitempty"`
	Arrival bool `json:"arrival,omitempty"`
}

type portRecord struct {
	Window portClock `json:"window"`
	Until  int64     `json:"until"`
}

func (p *pilot) savePortClock() portRecord {
	return portRecord{p.PortClock, p.portUntil}
}

func (p *pilot) resumePortClock(k portRecord, now int64) bool {
	if k == (portRecord{}) {
		return true
	}
	v := k.Window
	if k.Until <= 0 || k.Until > 1<<52 || v.Guard < 0 || v.Guard > portGuardTicks || v.Hold < 0 || v.Hold > handoffTicks || v.Hold+v.Guard == 0 ||
		v.Arrival != p.Docked || v.Guard != 0 && (v.Arrival || p.receiving() || p.veiled() || p.Hull <= 0 || v.Hold != max(0, v.Guard-(portGuardTicks-handoffTicks))) {
		return false
	}
	p.PortClock, p.portUntil = v, k.Until
	p.agePortClock(now, 0)
	return true
}
func (p *pilot) startPortClock(docked bool) {
	ms := p.grid.world.gateTime()
	p.ageHandover(ms, 0)
	p.PortClock = portClock{Hold: handoffTicks, Arrival: docked}
	p.portUntil = ms + int64(handoffTicks*TickMS)
	if !docked {
		p.PortClock.Guard = portGuardTicks
	}
	p.fresh, p.grid.fresh = true, true
	p.dirty()
}
func (p *pilot) agePortClock(ms int64, n int) {
	if p.portUntil == 0 {
		return
	}
	v := p.PortClock
	p.PortClock.Hold = ticksBefore(v.Hold-n, p.portUntil, ms)
	p.PortClock.Guard = ticksBefore(v.Guard-n, p.portUntil+int64((portGuardTicks-handoffTicks)*TickMS), ms)
	if p.PortClock.Hold+p.PortClock.Guard == 0 {
		p.PortClock = portClock{}
		p.portUntil = 0
	}
	if (v.Hold > 0) != (p.PortClock.Hold > 0) || (v.Guard > 0) != (p.PortClock.Guard > 0) {
		p.fresh = true
		if p.grid != nil {
			p.grid.fresh = true
		}
	}
}
func (p *pilot) clearPortClock() {
	p.portUntil = 0
	p.PortClock = portClock{}
}
func (p *pilot) uncover() {
	if p.PortClock.Guard == 0 {
		return
	}
	p.PortClock.Guard = 0
	if p.PortClock.Hold == 0 {
		p.clearPortClock()
	}
	p.fresh = true
	if p.grid != nil {
		p.grid.fresh = true
	}
	p.dirty()
}
