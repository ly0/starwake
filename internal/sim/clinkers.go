package sim

import "math"

// Each cooling front carries four silhouettes. Keep their width and
// rise coupled to the style selected by the renderer. A low, broad
// pressure ridge needs a more level footing than a vertical joint.
func (c *descentChart) flowFront(at globePoint, p axis3, k uint32, u, v float64) (solidFeature, bool) {
	if u > .139 && u < .813 {
		return solidFeature{}, false
	}
	stream := basalt(c.Seed+1401, p, 357)
	breaks := basalt(c.Seed+1402, p, 86)
	d := math.Abs(stream + .34*breaks - .123)
	ledge := 1 - coastBlend((d-.049)/.228)
	shape, grade := 0, .351
	var width, rise float64
	if u >= .813 {
		if u < .994-.181*ledge {
			return solidFeature{}, false
		}
		shape = 3
		scale := .671 + .329*ledge
		width = (11.4 + 9.41*v) * scale
		r := .5 + .5*plateRandom(k+914)
		switch int(float64(k) / 4294967296 * 3.9999) {
		case 0:
			if ledge < .313 {
				return solidFeature{}, false
			}
			rise = width * (1.074 + .897*r)
			grade = .207
		case 1:
			rise = width * (.586 + .628*r)
			grade = .155
		case 2:
			rise = width * (.571 + .487*r)
			grade = .08
		default:
			rise = width * (.367 + .574*r)
			grade = .063
		}
	} else {
		if u > .043+.092*ledge+.031*breaks {
			return solidFeature{}, false
		}
		rise = (1.03 + 6.72*v*v) * (.7 + .3*ledge)
		width = rise * (1.384 + .364*plateRandom(k+963))
	}
	h := c.relief(p)
	if c.liquid() && h < 2.5 {
		return solidFeature{}, false
	}
	step := min(width, 13)
	east := c.relief(at.offsetMeters(step, 0, c.Radius).up().mul(c.Radius)) - h
	north := c.relief(at.offsetMeters(0, step, c.Radius).up().mul(c.Radius)) - h
	if east*east+north*north > step*step*grade {
		return solidFeature{}, false
	}
	return solidFeature{at, shape, h, rise, width, k}, true
}
