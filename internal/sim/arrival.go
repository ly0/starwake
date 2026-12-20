package sim

import (
	"math"
	"math/rand/v2"
)

// Two independent clocks start on the receiving side. Moving uncovers the
// ship, never shortens the gate handoff. Both run offline. Old version-1
// records store the protection deadline in whole seconds and omit the rest.
const arrivalSeconds = 60
const arrivalTicks = 1000 * arrivalSeconds / TickMS
const handoffTicks = 10000 / TickMS

type reception struct {
	RelaySite [3]int `json:"relaySite,omitzero"`
	Relay     int64  `json:"relay,omitempty"`
	// A passage can collapse on this very jump. Restore the receiver from
	// the committed exit and its crossing mass, never from a live link.
	Passage int64 `json:"passage,omitempty"`
	MassKG  int   `json:"massKg,omitempty"`
	SpreadM int   `json:"spreadM,omitempty"`
	Roll    int64 `json:"roll,omitempty"`
	RimM    int   `json:"rimM,omitempty"` // zero keeps a pre-rim checkpoint at its original position
	Steps   int   `json:"steps"`
	Until   int64 `json:"until"`
	Millis  int   `json:"ms,omitempty"`
	Pad     int   `json:"pad,omitempty"`
}
type handoff struct {
	Steps int   `json:"steps"`
	Until int64 `json:"untilMs"`
}

func (w *World) gateTime() int64 {
	// Use the world's civil clock for persistence. A separate presentation
	// clock may be held at an arbitrary epoch for timetable replays.
	sec := w.now()
	if ms := w.millis(); ms/1000 == sec {
		return ms
	}
	return sec * 1000
}

func (r reception) deadline() int64 { return r.Until*1000 + int64(r.Millis) }
func ticksBefore(remaining int, deadline, now int64) int {
	if now >= deadline || remaining <= 0 {
		return 0
	}
	return min(remaining, int((deadline-now+TickMS-1)/TickMS))
}
func (p *pilot) receiving() bool { return p.entry.Steps > 0 }
func (p *pilot) unmoor() {
	if !p.receiving() {
		return
	}
	if p.grid != nil {
		p.offGrid.Store(false)
		p.grid.visibilityChanged, p.grid.fresh = true, true
	}
	p.entry = reception{}
	// Force a descriptor even if the two dictionaries have the same
	// numerical version. Someone else's private scope is never reused.
	p.privateScope, p.dictionary = nil, 0
}

// The ordinary marshal belongs to one system. A new jurisdiction starts
// its own dispatch only once the arrival is visible. Never clear an
// outstanding criminal response, even when the public timer has elapsed.
func (p *pilot) leaveJurisdiction(now int64) {
	if !p.Law.pending(now) {
		p.Law.Response = 0
	}
}

func (z *sector) shelterArrival(p *pilot, r reception) {
	p.clearPortClock()
	now := z.world.gateTime()
	p.leaveJurisdiction(now / 1000)
	p.offGrid.Store(true)
	z.visibilityChanged = true
	r.Steps, r.Until, r.Millis = arrivalTicks, now/1000+arrivalSeconds, int(now%1000)
	p.entry = r
	p.GateWait, p.handoffUntil = handoffTicks, now+10000
	p.privateScope, p.dictionary = nil, 0
}

func (z *sector) receive(p *pilot) {
	z.shelterArrival(p, reception{RimM: z.gate.RimM, Pad: 1 + rand.IntN(len(receivingOffsets))})
	z.berthArrival(p)
}

func (p *pilot) restoreHandoff(h handoff, now int64) bool {
	if h == (handoff{}) {
		return true
	}
	if h.Steps < 1 || h.Steps > handoffTicks || h.Until <= 0 || h.Until > 1<<52 {
		return false
	}
	if p.GateWait = ticksBefore(h.Steps, h.Until, now); p.GateWait > 0 {
		p.handoffUntil = h.Until
	}
	return true
}

func (z *sector) resumeArrival(p *pilot) bool {
	if p.entry == (reception{}) {
		return true
	}
	if p.Docked || p.entry.Steps < 1 || p.entry.Steps > arrivalTicks || p.entry.Until < 0 ||
		p.entry.Until > (1<<52)/1000 || p.entry.Millis < 0 || p.entry.Millis >= 1000 {
		return false
	}
	var at axis3
	if p.entry.Relay == 0 && p.entry.RelaySite != [3]int{} {
		return false
	}
	if p.entry.Relay != 0 {
		e := p.entry
		for _, v := range e.RelaySite {
			if v < -plotFence*1000 || v > plotFence*1000 {
				return false
			}
		}
		if e.Relay < 1 || e.Relay > 1<<52 || e.Passage != 0 || e.MassKG != 0 || e.SpreadM != 0 || e.Roll != 0 || e.Pad != 0 || (farKind(z.info.Orbit) != moored && farKind(z.info.Orbit) != mooringArc) || e.RimM != int(math.Round((&stead{Item: relayItem}).rim()*1000)) {
			return false
		}
		at = e.relayPad(p)
	} else if p.entry.Passage != 0 {
		id := p.entry.Passage
		if id < 1 || id > 1<<52 || p.entry.Pad != 0 || p.entry.RimM != 0 || p.entry.MassKG < 1 || p.entry.MassKG > 1<<46 || p.entry.SpreadM < 2000 || p.entry.SpreadM > 5000 || p.entry.Roll < 1 || p.entry.Roll > 1<<48 ||
			z.info.Orbit != farWay(z.realm(), aperture, int(id), 0) {
			return false
		}
		stamped := false
		for _, stamp := range p.Polar {
			if stamp.ID == id && math.Abs(float64(stamp.Until-p.entry.Until-(300-arrivalSeconds))) <= 1 {
				stamped = true
			}
		}
		if !stamped {
			return false
		}
		at = p.entry.arrivalPad(p.ID)
	} else {
		if p.entry.MassKG != 0 || p.entry.SpreadM != 0 || p.entry.Roll != 0 || z.gate.Kind != "gate" || p.entry.Pad < 0 || p.entry.Pad > len(receivingOffsets) ||
			p.entry.RimM != 0 && (p.entry.RimM != z.gate.RimM || p.entry.Pad == 0) {
			return false
		}
		at = z.receivingPoint(p, p.entry.Pad)
	}
	if math.Abs(p.ship.X-at.x) > 1e-6 || math.Abs(p.ship.Y-at.y) > 1e-6 || math.Abs(p.ship.Z-at.z) > 1e-6 {
		return false
	}
	p.leaveJurisdiction(z.world.now())
	remaining := ticksBefore(p.entry.Steps, p.entry.deadline(), z.world.gateTime())
	if remaining == 0 {
		p.unmoor()
		return true
	}
	p.entry.Steps = remaining
	if p.entry.Passage == 0 && p.entry.Relay == 0 {
		z.berthArrival(p)
	}
	return true
}

func (z *sector) expireArrival(p *pilot) {
	if p.GateWait == 0 && !p.receiving() {
		return
	}
	now := z.world.gateTime()
	if p.GateWait > 0 {
		p.GateWait = ticksBefore(p.GateWait-1, p.handoffUntil, now)
		if p.GateWait == 0 {
			p.handoffUntil = 0
			p.fresh, z.fresh = true, true
		}
	}
	if !p.receiving() {
		return
	}
	if n := ticksBefore(p.entry.Steps-1, p.entry.deadline(), now); n > 0 {
		p.entry.Steps = n
		return
	}
	label := "离门"
	if p.entry.Relay != 0 {
		label = "跃桥抵达"
	}
	if p.entry.Passage != 0 {
		label = "虫洞抵达"
	}
	p.unmoor()
	p.notice(label + "保护结束 · 舰船已显形")
	p.fresh, z.fresh = true, true
}

// An optional explicit release for ships staying at rest. A stale click
// from an earlier passage cannot unmask a subsequent arrival.
func (z *sector) unmaskAtGate(p *pilot, c Command) {
	target := z.gate.ID
	if p.entry.Relay != 0 {
		target = "relay"
	}
	if p.entry.Passage > 0 {
		target = "aperture"
	}
	if !p.receiving() || c.Origin != z.info.ID+1 || c.Item != z.info.Orbit || c.Target != target ||
		c.Ref < 1 || c.Ref > int64(z.launchFrame) || int64(z.launchFrame)-c.Ref > 10 ||
		int64(z.launchFrame)-c.Ref >= int64(arrivalTicks-p.entry.Steps) {
		p.notice("离门状态已变化，请重新查看")
		return
	}
	p.unmoor()
	p.notice("已主动显形 · 保持停船")
}
