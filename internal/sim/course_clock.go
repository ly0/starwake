package sim

import (
	"math"
	"math/rand/v2"
)

// A fleet may publish the clock on an open chord, never a private offset,
// trajectory, or a copy of the fittings that produced it.
type flightSpec struct {
	Rate   float64 `json:"rate"`
	Cruise float64 `json:"cruise"`
}

func nominalSpeed(hull int) float64 {
	if hull == capsuleClass {
		return 150
	}
	return float64(codex.Hulls[hull].Speed)
}

func nominalCourse(system, from, to, hull int) *inboundFlight {
	return inboundCurve(orbitAU(system, from, to)*kmAU*1000, geo.WarpSpeed[hull], nominalSpeed(hull))
}

func (p *pilot) flightSpec() flightSpec {
	speed := float64(p.stats.Drive.Cruise)
	if speed <= 0 {
		speed = nominalSpeed(p.Class)
	}
	return flightSpec{Rate: geo.WarpSpeed[p.Class] * p.mind.mult("warp"), Cruise: speed}
}

// A private grid is an address, not a licence to warp. Two previously
// recorded positions can be metres apart even on different address pages.
// Compare their physical separation before changing the current order. Keep
// the subtraction in local km to avoid rounding a 150 km request in deep space.
func (z *sector) crossingKM(p *pilot, to int, fix *bookmark) float64 {
	from, id := z.info.Orbit, z.info.ID
	if !midAddress(from) && !midAddress(to) {
		return orbitAU(id, from, to) * kmAU
	}
	d := waySpace(id, to).sub(waySpace(id, from))
	if d.length() >= 1024 {
		return d.length()
	}
	// Only near-field chords can be moved across the minimum by local XYZ.
	hub := &z.port
	if z.gate.Kind == "gate" {
		hub = &z.gate
	}
	d = d.sub(axis3{p.ship.X - hub.X, hub.Y - p.ship.Y, p.ship.Z - hub.Z})
	if fix != nil && fix.Orbit == to && fix.ID == id {
		target := radialAnchor(id, to)
		d = d.add(axis3{fix.X - target.X, target.Y - fix.Y, fix.Z - target.Z})
	}
	return d.length()
}

func (z *sector) withinWarpRange(p *pilot, to int, fix *bookmark) bool {
	if z.crossingKM(p, to, fix) >= slipMinKM {
		return true
	}
	p.notice("折航需要至少 150 km · 目标过近，请选更远的航点")
	return false
}

// A coordinated group shares one motion law, including the ramps. Propulsion
// and collision checks in the receiving grid remain individual. NPC pilot
// launches use the public pace even when they have no user flight computer.
func (z *sector) planCrossing(p *pilot, wing *Wing) {
	spec := p.flightSpec()
	if wing != nil {
		if wing.clock.Rate > 0 {
			spec = wing.clock
		} else {
			spec = flightSpec{Rate: geo.WarpSpeed[wing.Pace], Cruise: nominalSpeed(wing.Pace)}
		}
	}
	distance := z.crossingKM(p, p.voyage.To, p.Fix)
	// An accepted departure can approach its target during alignment.
	// Never manufacture a one-tick trip on a degenerate trajectory.
	f := flightEnvelope(distance*1000, spec.Rate, spec.Cruise)
	if f == nil {
		p.Inbound, p.voyage.Frames = nil, 0
		return
	}
	if (midAddress(z.info.Orbit) || midAddress(p.voyage.To)) && distance < 2048 {
		f.Metres = distance * 1000
	}
	if p.voyage.After == "dock" {
		if p.Inbound != nil && p.Inbound.Order != 0 {
			f.Order = p.Inbound.Order
		} else {
			f.Order = newDockOrder()
		}
	}
	f.Screened = p.approachNet.screened
	p.Inbound = f
	p.voyage.Frames = f.Ticks
	z.describeArrival(p, wing, nil)
}

func (z *sector) describeArrival(p *pilot, wing *Wing, drop *WingSeat) {
	f := p.Inbound
	if f == nil || f.Kind == "citadel" {
		return
	}
	id, to := p.sector, p.voyage.To
	f.Kind, f.Gap, f.Dock = "way", 0, p.voyage.After == "dock"
	switch {
	case p.Fix != nil:
		f.Kind = "mark"
		return
	case exitAt(id, to) >= 0:
		f.Kind = "gate"
	case hasStation(id, to):
		f.Kind = "station"
	default:
		return
	}
	anchor := radialAnchor(id, to)
	var point axis3
	if drop != nil {
		point = drop.point()
	} else if wing != nil {
		for _, s := range wing.Seats {
			if s.Pilot == p.ID {
				point = s.point()
				break
			}
		}
	} else {
		point = p.destination(id, z.info.Orbit, &anchor)
	}
	f.Gap = max(0, int(math.Round(1000*(point.sub(axis3{anchor.X, anchor.Y, anchor.Z}).length()-anchor.rim()-p.ship.rim()))))
}

func (p *pilot) crossingFraction(step int) float64 {
	v := p.voyage
	if step <= 0 {
		return 0
	}
	if step >= v.Frames {
		return 1
	}
	phase := float64(step) / float64(v.Frames)
	from := p.grid.info.Orbit
	if f := p.Inbound; f != nil {
		if f.Metres > 0 {
			return f.fraction(phase, f.Metres)
		}
		return f.fraction(phase, orbitAU(p.sector, from, v.To)*kmAU*1000)
	}
	return transitFraction(p.sector, from, v.To, p.pace(), v.Frames, phase)
}

// Find the nearest *distance* sample to half the leg. Half the elapsed
// time is usually far past the midpoint on an asymmetric deceleration.
func (p *pilot) passingHalfway() bool {
	n := p.slipTicks
	if n < 1 || n >= p.voyage.Frames {
		return false
	}
	if p.Inbound == nil {
		return n == (p.voyage.Frames+1)/2
	}
	at := p.crossingFraction(n)
	if at < .5 {
		return at+p.crossingFraction(n+1) > 1
	}
	return at+p.crossingFraction(n-1) <= 1
}

func newDockOrder() int64 {
	return 1 + int64(rand.Uint64N(1<<52))
}

// Revoke just the post-flight instruction. Do not change a trajectory,
// a reservation or an energy debit, even in the last simulation tick.
func (z *sector) cancelArrival(p *pilot, c Command) {
	f, v := p.Inbound, &p.voyage
	if !p.crossing() || f == nil || !f.Dock || f.Order <= 0 || f.Order != c.Ref ||
		c.Origin != z.info.ID+1 || c.Item != z.info.Orbit || c.Value != v.To ||
		(v.After != "dock" && v.After != "citadel") {
		p.notice("当前航程没有可取消的停靠指令")
		return
	}
	copy := *f
	copy.Dock, copy.Order = false, 0
	p.Inbound = &copy
	v.After, v.Citadel = "", 0
	p.withdrawn = p.Inbound
	z.fresh, p.fresh = true, true
	p.notice("已取消自动停靠 · 继续跃迁，抵达后留在站外")
}
