package sim

import "math"

// A hanging valley below the eastern ridge at the first landing field.
// The lip is measured on the same tangent plane as the stream surveys.
// Run is positive upstream. The apron and the main river are well outside
// this small catchment. Pools use their actual stage for flight clearance.
type springRun struct {
	Site              int        `json:"site"`
	Mouth             [2]float64 `json:"mouth"`
	Axis              [2]float64 `json:"axis"`
	Lip               float64    `json:"lip"`
	Rise              float64    `json:"rise"`
	Speed             float64    `json:"speed"`
	origin, run, side axis3
}

func (c *descentChart) hangingValley() *springRun {
	if c.Realm != 1 || c.Body != 6 || c.Terrain != 7 {
		return nil
	}
	s := &springRun{
		Mouth: [2]float64{1802, -746},
		Axis:  [2]float64{.9238795325112867, -.3826834323650898},
		Lip:   34, Rise: 194, Speed: 11.9,
	}
	e, n, _ := c.Sites[s.Site].At.basis()
	s.origin = c.pads[s.Site].add(e.mul(s.Mouth[0])).add(n.mul(s.Mouth[1]))
	s.run = e.mul(s.Axis[0]).add(n.mul(s.Axis[1]))
	s.side = e.mul(s.Axis[1]).sub(n.mul(s.Axis[0]))
	return s
}

// A spring feeds three shallow steps and a wider reach immediately above
// the rim. The water plane turns back under the bed at the break of
// slope. The airborne sheet can pass above the shore without making the
// shore itself unnavigable.
func (s *springRun) section(p axis3, h, stage float64) (float64, float64) {
	q := p.sub(s.origin)
	if q.dot(q) > 282*282 {
		return h, stage
	}
	d := s.run.dot(q) - s.Lip
	x := s.side.dot(q)
	if d <= -84 || d >= 216 || math.Abs(x) >= 109 {
		return h, stage
	}
	t := max(d, 0.)
	u := 6.4 + coastBlend(t/42)*(7.72*math.Sin(t*.074)-5.2*math.Sin(t*.032))
	w := x - u
	ripple := math.Sin(x*.33+d*.14) * math.Cos(x*.107-d*.29)
	throat := 11.6 + 1.32*math.Sin(d*.19) + .61*ripple + 3.8*coastBlend((t-6)/13) - 4.1*coastBlend((t-34)/14) + 4.9*coastBlend((t-88)/15)
	edge := math.Abs(w) - throat
	canyon := coastBlend((d+84)/46) * (1 - coastBlend((d-147)/69)) * (1 - coastBlend((math.Abs(x)-44)/65))
	base := s.Rise + .109*t + 5.7*coastBlend((t-16)/17) + 8.9*coastBlend((t-47)/27) + 23.4*coastBlend((t-89)/40)
	tail := coastBlend((t - 118) / 22)
	bed := max(-3.46, edge*.506) + .39*ripple + tail*(18+5*ripple)
	shoulder := coastBlend(edge/27) * (13.8 + 6.8*math.Sin(d*.069+x*.16) + 3.8*math.Cos(d*.29))
	bank := base + bed + shoulder
	// Step the two buttresses back by different amounts. Change the
	// orientation below the shelf and break up the apron at the water.
	side := coastBlend(edge / 22)
	horn := jointPlane(18616, (w+.57*d)/39, (d-.13*w)/17)
	crack := jointPlane(18617, (w-.43*d)/15, (d+.027*w)/9)
	chip := jointPlane(18618, w*.15+d*.087, d*.31-w*.05)
	strata := math.Sin(.68*d + .16*w + 1.02*crack)
	extension := (16.4 + 16.8*horn + 6.24*crack + .044*x) * side
	ramp := coastBlend((d + 27 + extension) / 27)
	plinth := coastBlend((-d-1)/10) * coastBlend((d+58)/25)
	front := bank + side*(7.8*horn+4.8*crack+3.1*chip)
	face := mixHeight(-22+.33*(d+28)+3*ripple, front, ramp)
	face += plinth * (8.5*crack + 5.7*chip + 3.67*strata + 4.6*ripple + 3.84*math.Sin(1.2*d+.21*w+crack))
	shelf := coastBlend((d+5.5)/5.5) * (1 - coastBlend((t-128)/15)) * (1 - coastBlend((edge-2)/13))
	return mixHeight(h, face, canyon), mixHeight(stage, base, shelf)
}
