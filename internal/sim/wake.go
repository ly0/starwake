package sim

import "math"

// A public wake describes motion that a neighbour can see. Velocity is
// measured at the end of the tick in decimetres/second. The last word
// carries a coarse direction and intensity for the visible exhaust. It
// deliberately contains no position residual, command, fit, or destination.
// The normal public position stays on a 10 m grid.
type wake [4]int32

const (
	litPulse int32 = 1 << 15
	glanced  int32 = 1 << 16
)

func exhaust(u axis3, limit float64) int32 {
	if limit <= 0 || u == (axis3{}) {
		return 0
	}
	// A square-root light scale keeps the first few percent visible.
	// Round exact half-steps (notably quarter power) consistently even
	// after converting to and from different hull speed limits.
	v := u.clipped(limit).mul(1 / limit)
	channel := func(n float64) int32 {
		return int32(math.Round(math.Copysign(15*math.Sqrt(math.Abs(n))+1e-10, n))) & 31
	}
	return channel(v.x) | channel(v.y)<<5 | channel(v.z)<<10
}

func traceVelocity(e Entity, v axis3, light int32) Entity {
	if e.Docked || e.Action == "cross" || e.Action == "slip" {
		return e
	}
	e.Wake = wake{int32(math.Round(v.x * 1e4)), int32(math.Round(v.y * 1e4)), int32(math.Round(v.z * 1e4)), light}
	return e
}
func (p *pilot) visibleMotion(e Entity) Entity {
	light := p.lights
	if p.Action == "idle" {
		light = 0
	}
	if p.poweredTicks() > 0 && light != 0 {
		light |= litPulse
	}
	if (p.keel != nil || p.contact != ([3]int32{})) && !e.Docked && e.Action != "cross" && e.Action != "slip" {
		light |= glanced
		for i, v := range p.contact {
			e.Touch[i] = int16(math.Round(float64(v) / 10000))
		}
	}
	return traceVelocity(e, p.velocity, light)
}
func (h *npcHelm) visibleMotion(e Entity) Entity {
	if h.lights&glanced != 0 {
		e.Touch = h.touch
	}
	return traceVelocity(e, h.velocity, h.lights)
}
