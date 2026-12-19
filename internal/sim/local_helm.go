package sim

import "math"

// Automatic steering can keep a pilot's chosen speed cap for nearby
// manoeuvres. A destination with a scheduled handoff has its own plan.
func helmSteers(action string) bool {
	switch action {
	case "approach", "hold", "orbit":
		return true
	}
	return false
}

func (p *pilot) setting() int {
	if p.Action == "castoff" {
		return departureLimit
	}
	if (p.Action == "cruise" || assisted(p.Action)) && p.throttle >= 1 && p.throttle <= 100 {
		return p.throttle
	}
	return 100
}

// Trim is tied to the order, target and volume last seen by the client.
// A delayed adjustment must never silently pick up a different object.
func (z *sector) trimHelm(p *pilot, c Command) {
	if !assisted(p.Action) || c.Mode != p.Action || c.Target != p.Target || c.Origin != p.sector+1 || c.Item != z.info.Orbit {
		p.notice("航行指令已变化，请重新调速")
		return
	}
	if c.Value < 1 || c.Value > 100 {
		p.notice("请选择 1 至 100% 推力")
		return
	}
	p.throttle = c.Value
	p.reviewPass()
	// The two-burn plan checks its envelope before reusing a solution.
	// Retain the established orbit normal, hold vector, target and speed.
}

func (p *pilot) localDrive(m envelope) envelope {
	if p.Action == "castoff" {
		m.limit *= departureLimit * .01
	} else if assisted(p.Action) && p.throttle > 0 && p.throttle < 100 {
		m.limit *= float64(p.throttle) * .01
	}
	return m
}

// Only the controller gets these vectors. They are signed local speeds,
// in mm/s on all three axes. Command is the motion the pilot or the
// automatic controller requested, after clipping to the active drive.
// Motion is measured at the end of the same integration step. It can
// exceed the new limit when a pulse expires or a pilot throttles down.
// A private, fixed destination survives camera changes but never becomes
// a public entity. The gap also distinguishes a course to (0,0,0) from
// an empty reading. All components are in millimetres.
type coursePoint struct {
	At  [3]int32 `json:"at"`
	Gap int32    `json:"gap"`
}

// Position is the owner's private fix, in millimetres. At low power a
// single flight step is often smaller than the public 10 m cell.
type helmReading struct {
	Ballast   ballastReading   `json:"ballast,omitzero"`
	Point     coursePoint      `json:"point,omitzero"`
	Departure departureReading `json:"departure,omitzero"`
	Berth     berthReading     `json:"berth,omitzero"`
	Keel      *keelReading     `json:"keel,omitempty"`
	Lift      int32            `json:"lift,omitzero"`  // Metres from the beacon along Plane, only while in an offset orbit.
	Plane     [3]int32         `json:"plane,omitzero"` // Orbit normal in millionths, private to the steering pilot.
	Contact   [3]int32         `json:"contact,omitzero"`
	Strike    coastStrike      `json:"strike,omitzero"`
	Position  [3]int32         `json:"position"`
	Percent   int              `json:"percent,omitempty"`
	Motion    [3]int32         `json:"motion,omitzero"`
	Command   [3]int32         `json:"command,omitzero"`
	Fine      [9]int16         `json:"fine,omitzero"`
}

func millimetres(v axis3) [3]int32 {
	return [3]int32{int32(math.Round(v.x * 1e6)), int32(math.Round(v.y * 1e6)), int32(math.Round(v.z * 1e6))}
}
func millimetresPerSecond(v axis3) [3]int32 { return millimetres(v) }

// The public grid rounds positions to 10 m. An idle ship can join or
// become visible close enough to an interaction boundary that this would
// reverse a decision. Keep those fixes precise in the owner stream only.
func (p *pilot) nearGateBoundary() bool {
	if p.grid == nil || p.grid.gate.Kind != "gate" {
		return false
	}
	gap := distance(&p.ship, &p.grid.gate)
	return math.Abs(gap-gateUseKM) <= .02 || math.Abs(gap-slipMinKM) <= .02
}

func (p *pilot) helmReading() helmReading {
	if p.Docked || p.Action == "slip" || p.crossing() {
		return helmReading{}
	}
	m := helmReading{Keel: p.keel, Berth: p.berthStatus(), Departure: p.departureStatus()}
	var d handling
	if p.velocity != (axis3{}) || p.systems != nil {
		d = p.unanchoredHandling()
		m.Ballast = p.ballast(d)
	}
	if p.Action == "move" {
		next := axis3{p.point.X, p.point.Y, p.point.Z}
		m.Point = coursePoint{At: millimetres(next), Gap: int32(math.Round(next.sub(p.position()).length() * 1e6))}
	}
	if assisted(p.Action) || p.Action == "cruise" || p.Action == "castoff" {
		m.Percent = p.setting()
	} else if p.velocity == (axis3{}) && p.keel == nil && m.Berth.Phase == "" && m.Ballast.Mass == 0 {
		// Keep a precise resting fix at decision boundaries and in the
		// private reception frame (e.g. 12.00 km from the gate rim).
		// Otherwise send the final resting fix once, then resume compact
		// snapshots. Compare with the last emitted packet, not a command.
		if !p.receiving() && !p.nearGateBoundary() && (p.Action != "idle" || p.last.Helm.Motion == ([3]int32{}) && p.last.Helm.Percent == 0) {
			return m
		}
	}
	m.Position = millimetres(p.position())
	m.Contact = p.contact
	if p.Action == "orbit" && (p.orbitLift > 0 || p.formation.id == p.Target && p.formation.v != (axis3{})) {
		m.Lift = int32(math.Round(p.orbitLift * 1000))
		m.Plane = millimetres(p.orbitNormal)
	}
	if p.velocity != (axis3{}) {
		ticks := p.poweredTicks()
		if b := m.Ballast; b.Mass > 0 {
			// Use the two-phase coast integral with the currently active
			// mass followed by the unpowered hull after deactivation.
			d.HotMass, ticks = b.Mass, b.Ticks
		}
		m.Strike = p.flightSpace().forecast(p.position(), p.velocity, d, ticks)
	}
	m.Motion = millimetresPerSecond(p.velocity)
	if m.Percent > 0 || m.Berth.Phase != "" {
		m.Command = millimetresPerSecond(p.demand)
	}
	// At grazing incidence a sub-millimetre component error is amplified
	// along the contact tangent. Retain the established integer vectors on
	// the wire, with their signed micrometre remainders only for manual
	// forecasts in a station or gate volume.
	if p.Action == "cruise" && p.grid.solid().model != nil {
		base := [3][3]int32{m.Position, m.Motion, m.Command}
		for i, v := range [...]axis3{p.position(), p.velocity, p.demand} {
			for j, x := range [...]float64{v.x, v.y, v.z} {
				m.Fine[i*3+j] = int16(math.Round((x*1e6 - float64(base[i][j])) * 1e3))
			}
		}
	}
	return m
}
