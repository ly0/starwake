package sim

import "math"

// Track the same collision footprints as the client. Ice is carried in
// broken fronts with wide open patches between them. A wall on too steep
// a base has no stable footing, so it is absent from both sets of probes.
func (c *descentChart) iceFront(at globePoint, p axis3, k uint32, u, v float64) (solidFeature, bool) {
	if u > .173 && u < .703 {
		return solidFeature{}, false
	}
	stress := basalt(c.Seed+861, p, 419)
	breakage := basalt(c.Seed+862, p, 98)
	front := 1 - coastBlend((math.Abs(stress+.27*breakage-.086)-.031)/.213)
	shape, grade := 0, .416
	var rise, width float64
	if u >= .703 {
		if u < .98-.261*front {
			return solidFeature{}, false
		}
		shape, grade = 2, .236
		rise = (8.7 + v*v*48.5) * (.348 + .652*front)
		width = (10.6 + v*10.7) * (.664 + .336*front)
	} else {
		if u > .027+.117*front+.029*breakage {
			return solidFeature{}, false
		}
		rise = (1.03 + 7.43*v*v) * (.66 + .34*front)
		width = rise * (1.24 + .431*plateRandom(k+963))
	}
	h := c.relief(p)
	d := min(width, 12)
	e := c.relief(at.offsetMeters(d, 0, c.Radius).up().mul(c.Radius)) - h
	n := c.relief(at.offsetMeters(0, d, c.Radius).up().mul(c.Radius)) - h
	if e*e+n*n > d*d*grade {
		return solidFeature{}, false
	}
	return solidFeature{at, shape, h, rise, width, k}, true
}
