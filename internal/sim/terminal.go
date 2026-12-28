package sim

import "math"

// Wing clearance at a cargo terminal cannot be encoded by a height map.
// These are the structural envelopes, in the tangent of A-01. Local +X is
// right, +Y is up and -Z points along the survey approach. Share ONE plan
// with everyone on the planet, including visitors without berth clearance.
type terminalFrame struct {
	Cable                  [3]float64     `json:"cable"`
	Across                 [3]float64     `json:"across"`
	Bearing                float64        `json:"bearing"`
	Datum                  float64        `json:"datum"`
	Parts                  []terminalPart `json:"parts"`
	outwork                bool
	origin, right, up, aft axis3
}

type terminalPart struct {
	Kind   string     `json:"kind"`
	Center [3]float64 `json:"center"`
	Size   [3]float64 `json:"size"`
	Turn   float64    `json:"turn,omitempty"`
	Lean   float64    `json:"lean,omitempty"`
	Round  bool       `json:"round,omitempty"`
	axes   [3]axis3
	extent axis3
}

func (f *terminalFrame) add(kind string, x, y, z, w, h, d, turn, lean float64) {
	s, c := math.Sincos(turn)
	a, b := math.Sincos(lean)
	round := false
	switch kind {
	case "hyperbola", "windbase", "helix", "pivot", "collectorDish", "inductor", "impeller", "wellhead", "bark", "terrace", "pump", "still", "intake", "ladle", "auger", "bore", "bin", "mirrorbase", "solar", "stem", "wheel", "fan", "bell", "drum", "shaft", "dynamo", "spire", "head", "kiln", "collector", "crown":
		round = true
	}
	f.Parts = append(f.Parts, terminalPart{
		Kind: kind, Center: [3]float64{x, y, z}, Size: [3]float64{w, h, d}, Turn: turn, Lean: lean, Round: round,
		axes: [3]axis3{{c * b, a, -s * b}, {-c * a, b, s * a}, {s, 0, c}},
	})
	t := &f.Parts[len(f.Parts)-1]
	for i, v := range t.axes {
		t.extent = t.extent.add(axis3{math.Abs(v.x), math.Abs(v.y), math.Abs(v.z)}.mul(t.Size[i] * .5))
	}
}

func freightTerminal(c *descentChart) *terminalFrame {
	if !c.solid() || c.Moon || c.Broken {
		return nil
	}
	p := c.Sites[0]
	e, n, u := p.At.basis()
	_, az := p.At.fix(c.Samples[0].At, c.Radius)
	s, k := math.Sincos(az)
	f := &terminalFrame{Bearing: az, Datum: p.H, origin: u.mul(c.Radius), up: u,
		right: e.mul(k).sub(n.mul(s)), aft: e.mul(-s).sub(n.mul(k))}
	// Clear the approach and the through passage on mountainous worlds.
	// Caissons continue below the bed of the sea. Do not flatten an island
	// or change a player's mineral readings to accommodate the terminal.
	for i := 9; i <= 54; i++ {
		for _, r := range []float64{-215, 0, 215} {
			at := p.At.offsetMeters(s*float64(i)*100+k*r, k*float64(i)*100-s*r, c.Radius)
			_, h, _ := c.floor(at)
			f.Datum = math.Max(f.Datum, math.Ceil((h-85)/10)*10)
		}
	}
	base := func(kind string, x, z, w, d, top float64) {
		bottom := -2400 - f.Datum
		f.add(kind, x, (top+bottom)*.5, z, w, top-bottom, d, 0, 0)
	}
	// A pair of transfer stations and two open, elevated freight crossings.
	// The inner bridge is cantilevered from the far pair of thrust blocks.
	f.add("span", 0, 382, -1500, 1780, 154, 174, 0, 0)
	f.add("span", 0, 564, -5020, 2840, 182, 204, 0, 0)
	for _, hand := range []float64{-1, 1} {
		base("quay", hand*1095, -1500, 964, 686, 67)
		base("silo", hand*955, -1500, 348, 420, 710)
		f.add("mast", hand*955, 842, -1500, 162, 269, 216, 0, 0)
		f.add("derrick", hand*1216, 795, -1500, 802, 102, 102, 0, hand*.188)
		f.add("hawser", hand*1274, 889, -1500, 635, 18, 74, 0, -hand*.123)
		base("silo", hand*1500, -5020, 372, 464, 990)
		f.add("mast", hand*1500, 1124, -5020, 162, 269, 216, 0, 0)
		f.add("derrick", hand*1694, 1067, -5020, 663, 102, 102, 0, hand*.211)
		f.add("hawser", hand*1740, 1160, -5020, 488, 18, 74, 0, -hand*.182)
		base("mill", hand*1840, -2540, 768, 880, 408)
		// Protect the refractory well and the wider heat recovery stages.
		// The upper rim remains narrow enough to bank over the shoulders.
		f.add("kiln", hand*1840, 839, -2540, 496, 884, 496, 0, 0)
		f.add("collector", hand*1840, 649, -2540, 636, 502, 636, 0, 0)
		f.add("collector", hand*1840, 571, -2540, 680, 346, 680, 0, 0)
		f.add("collector", hand*1840, 459, -2540, 732, 122, 732, 0, 0)
		for _, edge := range []float64{-1, 1} {
			// Inclined twin shores carry the drum, leaving the inside hollow.
			z := -3260 + edge*675
			base("foot", hand*870, z, 554, 544, 205)
			f.add("shore", hand*644, 708, z, 306, 1264, 406, 0, hand*math.Atan2(446, 1160))
		}
		// Side galleries leave a second, perpendicular path through the legs.
		f.add("span", hand*1354, 299, -2585, 1000, 112, 120, 0, 0)
		for _, end := range []float64{-1, 1} {
			f.add("fin", hand*414, 1780, -3260+end*414, 126, 610, 182, math.Atan2(hand, end), 0)
		}
		f.add("rail", hand*213, 2712, -3260, 126, 1310, 190, 0, 0)
	}
	f.add("dynamo", 0, 749, -3260, 936, 96, 936, 0, 0)
	f.add("bell", 0, 1000, -3260, 1670, 408, 1670, 0, 0)
	f.add("drum", 0, 1335, -3260, 1300, 346, 1300, 0, 0)
	f.add("shaft", 0, 1752, -3260, 536, 526, 536, 0, 0)
	f.add("crown", 0, 2075, -3260, 1488, 212, 1488, 0, 0)
	f.add("spire", 0, 2712, -3260, 390, 1124, 390, 0, 0)
	f.add("head", 0, 3352, -3260, 692, 246, 692, 0, 0)
	// The high climber runs inside this reserved bore. The upper-air
	// guidance surface starts at 13 km. Orbital flight uses its own frame.
	f.add("lift", 0, 8340, -3260, 126, 10000, 126, 0, 0)
	f.mountLine(c)
	f.dockworks()
	return f
}

func (c *descentChart) terminal() *terminalFrame {
	if c.Ports == nil || c.Ports.Built&1 == 0 {
		return nil
	}
	return c.Terminal
}

func (f *terminalFrame) local(c *descentChart, at globePoint, h float64) axis3 {
	return f.project(at.up().mul(c.Radius + h))
}
func (f *terminalFrame) project(pos axis3) axis3 {
	v := pos.sub(f.origin)
	return axis3{v.dot(f.right), v.dot(f.up) - f.Datum, v.dot(f.aft)}
}

func (f *terminalFrame) world(c *descentChart, p axis3) (globePoint, float64) {
	v := f.origin.add(f.right.mul(p.x)).add(f.up.mul(p.y + f.Datum)).add(f.aft.mul(p.z))
	return groundAt(v), v.length() - c.Radius
}

// Sweep the clearance envelope over the entire interval, including the
// endpoints. Pitch and bank can put a wingtip above or below the cockpit.
func (f *terminalFrame) sweep(a, b axis3, clearance float64) float64 {
	if f.outwork && (min(a.y, b.y) > 3900+clearance || max(a.y, b.y) < -2350-f.Datum-clearance || min(a.z, b.z) > 2300+clearance || max(a.z, b.z) < -2300-clearance || min(a.x, b.x) > 2650+clearance || max(a.x, b.x) < -2650-clearance) {
		return 1
	}
	best := f.lineSweep(a, b, clearance)
	if min(a.y, b.y) > mastTop+clearance || min(a.z, b.z) > 2540 || max(a.z, b.z) < -11200 || min(a.x, b.x) > 7140 || max(a.x, b.x) < -7140 {
		return best
	}
	ray := b.sub(a)
	// A short flight step or a parking check usually visits zero bays.
	// Use the axis-aligned extent only for rejection, never for contact.
	mid := a.add(b).mul(.5)
	pad := math.Sqrt(3) * clearance
	half := axis3{math.Abs(ray.x)*.5 + pad, math.Abs(ray.y)*.5 + pad, math.Abs(ray.z)*.5 + pad}
	for i := range f.Parts {
		m := &f.Parts[i]
		if math.Abs(mid.x-m.Center[0]) > half.x+m.extent.x || math.Abs(mid.z-m.Center[2]) > half.z+m.extent.z || math.Abs(mid.y-m.Center[1]) > half.y+m.extent.y {
			continue
		}
		p := a.sub(axis3{m.Center[0], m.Center[1], m.Center[2]})
		lo, hi := 0., best
		for k, axis := range m.axes {
			x, d, w := p.dot(axis), ray.dot(axis), m.Size[k]*.5+clearance
			if math.Abs(d) < 1e-9 {
				if math.Abs(x) > w {
					lo = 2
					break
				}
			} else {
				enter, leave := (-w-x)/d, (w-x)/d
				lo = max(lo, min(enter, leave))
				hi = min(hi, max(enter, leave))
				if hi < lo {
					break
				}
			}
		}
		// The empty corners of a circular collar can be hundreds of
		// metres across. Keep them open on a tangent or a climbing turn.
		if m.Round && lo <= hi {
			ray := ray
			if m.Lean != 0 {
				p = axis3{x: p.dot(m.axes[0]), z: p.dot(m.axes[2])}
				ray = axis3{x: ray.dot(m.axes[0]), z: ray.dot(m.axes[2])}
			}
			radius := m.Size[0]*.5 + clearance
			g := p.x*p.x + p.z*p.z - radius*radius
			u := ray.x*ray.x + ray.z*ray.z
			if u < 1e-14 {
				if g > 0 {
					continue
				}
			} else {
				b := ray.x*p.x + ray.z*p.z
				delta := b*b - u*g
				if delta < 0 {
					continue
				}
				root := math.Sqrt(delta)
				lo = max(lo, (-b-root)/u)
				hi = min(hi, (-b+root)/u)
			}
		}
		if lo <= hi {
			best = lo
		}
	}
	return best
}

func (c *descentChart) terminalHit(at globePoint, h float64, to globePoint, end float64) bool {
	return c.obstruction(at, h, to, end) != nil
}

func (c *descentChart) obstruction(at globePoint, h float64, to globePoint, end float64) *terminalFrame {
	if f := c.terminal(); f != nil && f.sweep(f.local(c, at, h), f.local(c, to, end), flightSpan) < 1 {
		return f
	}
	if len(c.Monuments) == 0 {
		return nil
	}
	start, finish := at.up().mul(c.Radius+h), to.up().mul(c.Radius+end)
	for _, m := range c.Monuments {
		if m.sweep(m.project(start), m.project(finish), flightSpan) < 1 {
			return &m.terminalFrame
		}
	}
	return nil
}

// Never let a programmed entry or a terrain assist tunnel through a beam.
func (e *nearFlight) holdClear() {
	e.clearOrders()
	e.stage("air")
	e.Tilt = 1
	e.say("巨构净空不足 · 已悬停 · 先平飞离开横梁再爬升")
}

// Keep the existing survey and inertial controls even under a suspended
// factory. Reduce closing speed on the last second of a collision course.
// Lateral, reverse and vertical escape are available immediately.
func (e *nearFlight) approachSteel(east, north *float64, low float64) {
	c := e.world
	f := c.terminal()
	for _, m := range c.Monuments {
		p := m.local(c, e.At, e.Height)
		if math.Abs(p.x) < 3450 && math.Abs(p.z) < 3150 && math.Abs(p.y) < 6500 {
			f = &m.terminalFrame
			break
		}
	}
	if f == nil {
		return
	}
	a := f.local(c, e.At, e.Height)
	if math.Abs(a.x) > 8110 || a.z > 3420 || a.z < -12080 || a.y < -4900 || a.y > 13600 {
		return
	}
	to := e.At.offsetMeters(*east*flightStep, *north*flightStep, c.Radius)
	h := max(min(low, e.Height+12), min(13000., e.Height+e.VSpeed*flightStep))
	b := f.local(c, to, h)
	u := f.sweep(a, a.add(b.sub(a).mul(6)), flightSpan) * 6
	if u >= 6 {
		return
	}
	if u < 1.35 {
		e.armBrake()
		e.say("巨构近壁 · 已制动 · 转向或侧移绕行")
		e.Speed, e.Side, e.VSpeed, e.GroundSpeed = 0, 0, 0, 0
		*east, *north = 0, 0
		return
	}
	scale := .48 + .52*(u-1.35)/4.65
	*east *= scale
	*north *= scale
	e.Speed *= scale
	e.Side *= scale
	e.GroundSpeed *= scale
	e.VSpeed *= scale
	if e.Auto {
		e.armBrake()
		e.say("前方是巨构承重结构 · 已解除引导")
	}
}

// A vertical handoff below a freight deck would pass through it. Find
// a short level run to open sky instead, keeping a full hull's separation
// from the girder and the surveyed terrain. The same leg can be braked.
func (e *nearFlight) leaveTerminal() bool {
	c := e.world
	f := c.obstruction(e.At, e.Height, e.At, floatOrbit)
	if f == nil {
		return false
	}
	p := f.local(c, e.At, e.Height)
	if f.sweep(p, p, flightSpan) < 1 {
		return false
	}
	// For every heading the first obstruction bounds the search. Test
	// terrain only for rays with a clear vertical continuation.
	best := 1850.
	var dest globePoint
	for j := range 32 {
		angle := e.Yaw + math.Pi*float64(j)/16
		s, k := math.Sincos(angle)
		finish := e.At.offsetMeters(best*s, best*k, c.Radius)
		end := f.local(c, finish, e.Height)
		limit := best * f.sweep(p, end, flightSpan+1)
		for d := 72.; d < limit-2; d += 54 {
			at := e.At.offsetMeters(d*s, d*k, c.Radius)
			bottom := f.local(c, at, e.Height)
			top := f.local(c, at, floatOrbit)
			if f.sweep(bottom, top, flightSpan+18) < 1 {
				continue
			}
			clear := true
			for u := min(9., d); ; u = min(d, u+9) {
				q := e.At.offsetMeters(u*s, u*k, c.Radius)
				_, h, _ := c.floor(q)
				if e.Height-h < 121 {
					h = max(h, c.surveyLanding(q, angle).Ceiling)
				}
				if h+footHeight+6.8 >= e.Height {
					clear = false
					break
				}
				if u == d {
					break
				}
			}
			if clear {
				best, dest = d, at
			}
			break
		}
	}
	if best >= 1850 {
		return false
	}
	e.mode = "climb"
	e.leg("lift", dest, e.Height, max(25, int(math.Ceil(best*1.875/(94*flightStep)))))
	e.say("上方有吊梁 · 先平飞至外侧再升轨")
	return true
}
