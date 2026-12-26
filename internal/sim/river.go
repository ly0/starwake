package sim

import "math"

// A river is a downhill profile on the tangent plane of a landing
// district. Shared chart samples are metres along/across the flow.
// Only the sector owner chooses valleys. Terrain workers and both
// renderers receive the finished profile and never need to retrace it.
const riverSamples = 256
const channelSearch = 3900.

type riverRoute struct {
	Site  int        `json:"site"`
	Axis  [2]float64 `json:"axis"`
	Start float64    `json:"start"`
	Step  float64    `json:"step"`
	Sea   bool       `json:"sea"`
	// Cross-track centre, stage above sea level, half width and arc length.
	Nodes [riverSamples][4]float64 `json:"nodes"`
}
type riverBed struct {
	path        *riverRoute
	along, side axis3
	rocks       []riverBlock
}

func flightChart(b skyBody) *descentChart {
	c := airChart(b)
	if c == nil || !c.solid() || c.Terrain != 7 && c.Terrain != 0 {
		return c
	}
	c.Streams = make([]riverRoute, 0, len(c.Sites))
	for i := range c.Sites {
		stream, ok := c.drainage(i)
		if !ok {
			continue
		}
		c.Streams = append(c.Streams, stream)
		c.channels[i] = c.reachOf(&c.Streams[len(c.Streams)-1])
	}
	c.Spring = c.hangingValley()
	if c.Spring != nil {
		c.Spring.gradeBanks(c)
	}
	for _, bed := range c.channels {
		if bed != nil {
			bed.rocks = bed.boulders(c)
		}
	}
	return c
}

func (c *descentChart) reachOf(p *riverRoute) *riverBed {
	e, n, _ := c.Sites[p.Site].At.basis()
	u, v := p.Axis[0], p.Axis[1]
	return &riverBed{path: p, along: e.mul(u).add(n.mul(v)), side: e.mul(v).sub(n.mul(u))}
}
func (c *descentChart) relief(p axis3) float64 {
	h, _ := c.reliefWater(p)
	return h
}
func (c *descentChart) reliefWater(p axis3) (float64, float64) {
	h := c.baseRelief(p)
	stage := 0.
	if len(c.Streams) > 0 {
		for i, bed := range c.channels {
			d := p.sub(c.pads[i])
			if bed != nil && d.dot(d) < channelSearch*channelSearch {
				h, stage = bed.section(p, h, c.Seed)
				break
			}
		}
	}
	if c.Terrain == 7 && h > 124 {
		for i := len(c.pads) - 1; i >= 0; i-- {
			d := p.sub(c.pads[i])
			if d.dot(d) <= 11500*11500 {
				h = c.districtFace(p, i, h, stage)
				break
			}
		}
	}
	if c.Spring != nil {
		return c.Spring.section(p, h, stage)
	}
	return h, stage
}
func (c *descentChart) streamEdge(at globePoint, h float64) bool {
	if len(c.Streams) == 0 {
		return false
	}
	p := at.up().mul(c.Radius)
	for i, b := range c.channels {
		d := p.sub(c.pads[i])
		if b != nil && d.dot(d) < channelSearch*channelSearch {
			_, stage := b.section(p, h, c.Seed)
			return stage > 0 && h < stage+29
		}
	}
	return false
}

func (b *riverBed) point(c *descentChart, s, t float64) axis3 {
	up := c.pads[b.path.Site]
	// Exact inverse of the two orthogonal projections in section().
	return up.mul(math.Sqrt(1 - (s*s+t*t)/(c.Radius*c.Radius))).add(b.along.mul(s)).add(b.side.mul(t))
}

// Each point belongs to a single cross section. Rounding the caps with
// distance along the end tangent closes the spring and inland lakes.
// Behind the gravel banks the buried water table returns to sea level.
func (b *riverBed) section(p axis3, ground float64, seed uint32) (float64, float64) {
	r := b.path
	pos := p.dot(b.along) - r.Start
	step := r.Step
	span := step * (riverSamples - 1)
	if pos < -310 || pos > span+310 {
		return ground, 0
	}
	u := max(0., min(pos/step, riverSamples-1.))
	i := min(int(u), riverSamples-2)
	a, k := r.Nodes[i], r.Nodes[i+1]
	f := u - float64(i)
	across := p.dot(b.side) - mixHeight(a[0], k[0], f)
	if math.Abs(across) > 690 {
		return ground, 0
	}
	radius := mixHeight(a[2], k[2], f)
	stage := mixHeight(a[1], k[1], f)
	before, after := max(i-1, 0), min(i+2, riverSamples-1)
	d1 := (k[3] - r.Nodes[before][3]) / float64(i+1-before)
	d2 := (r.Nodes[after][3] - a[3]) / float64(after-i)
	tangent := step / mixHeight(d1, d2, f)
	dist := math.Hypot(across*tangent, pos-u*step)
	if dist > radius+238 {
		return ground, 0
	}
	ripple := basalt(seed+1401, p, 9.7)
	wash := basalt(seed+1429, p, 38.)
	edge := dist - radius - 1.23*ripple - 2.64*wash
	terrace := 92. + min(124., .98*math.Abs(ground-stage)) + 13*wash
	if edge >= terrace {
		return ground, 0
	}
	depth := min(13., 2.14+.172*radius) + .72*ripple + 1.09*wash
	// A gently sloping gravel bar gives way to a steeper bank. Use the
	// same perturbed distance for the wet edge and the dry shoulder.
	var rel float64
	if edge < 0 {
		rel = depth * (math.Pow(max(0., 1.+edge/radius), 1.61) - 1.)
	} else {
		rel = edge*(.196+.071*wash+.19*coastBlend(edge/49)) + (ripple*.65+wash*1.6)*coastBlend(edge/16)
	}
	// Gravel settles on only part of a bend. Leave the middle open,
	// draw long bars out from the bank and cut pools between them.
	if dist < radius*1.31 && dist > .119*radius {
		q := dist / radius
		spit := coastBlend((q-.12)/.43) * (1. - coastBlend((q-.57)/.73))
		drift := basalt(seed+1453, p, 53.) + .62*wash + .37*basalt(seed+1459, p, 14.4)
		rel += spit * depth * (1.08*coastBlend((drift+.06)/.86) - .15 + .121*ripple)
	}
	h := stage + rel
	if r.Sea {
		mouth := 1. - coastBlend(stage/5.)
		h = mixHeight(h, min(h, ground), mouth)
	}
	h = mixHeight(h, ground, coastBlend((edge-9)/(terrace-9)))
	datum := stage * (1. - coastBlend((edge-4.)/(terrace*.7)))
	return h, datum
}

// A route has a free head and either a sea-level mouth or a closed
// basin. Fit a gently descending grade to the local elevation samples.
// An uphill pair is pooled at each projection. A second projection
// limits the fall across a rapid, so a cliff cannot turn the river
// into a near-vertical sheet. Prefer a cut over a tall retaining bank.
func riverGrade(terrain []float64, step float64, sea bool) ([]float64, float64) {
	n := len(terrain)
	stage := make([]float64, n)
	bottom := max(4., terrain[n-1]-10)
	if sea {
		bottom = 0
	}
	lo, hi := .0064*step, .217*step
	for i, h := range terrain {
		remain := float64(n - 1 - i)
		stage[i] = min(bottom+hi*remain, max(bottom+lo*remain, h-8.5))
	}
	// Alternating sweeps diffuse small terraces without moving the outlet.
	for k := 0; k < 13; k++ {
		for i := 1; i < n-1; i++ {
			stage[i] = .48*stage[i] + .26*(stage[i-1]+stage[i+1])
		}
		for i := 0; i < n-2; i++ {
			a, b := stage[i], stage[i+1]
			delta := a - b
			excess := delta - min(hi, max(lo, delta))
			stage[i] -= .65 * excess
			stage[i+1] += .35 * excess
		}
		for i := n - 2; i >= 0; i-- {
			stage[i] = min(stage[i+1]+hi, max(stage[i+1]+lo, stage[i]))
		}
	}
	// Let the grade follow low saddles. Cut a gorge on the far side
	// instead of damming a low pass to reach the next ridge. Keep the
	// mouth pinned when projecting the two slope limits again.
	for i := 0; i < n-1; i++ {
		remain := float64(n - 1 - i)
		stage[i] = min(stage[i], max(terrain[i]+8., bottom+lo*remain))
		if i > 0 {
			stage[i] = min(stage[i], stage[i-1]-lo)
		}
	}
	for i := n - 2; i >= 0; i-- {
		stage[i] = min(stage[i], stage[i+1]+hi)
	}
	cost := 0.
	for j, base := range terrain {
		e := stage[j] + 6 - base
		if e > 36 && stage[j] > 4 {
			return stage, math.Inf(1)
		}
		if sea && j == n-1 && e > 0 {
			continue
		}
		if e > 0 {
			e *= 1.72
		}
		cost += e * e
	}
	return stage, math.Sqrt(cost / float64(n))
}

// Test both sides of each bearing. Curves which pass the apron or a
// sampling rig, cross existing open water or need a high embankment
// are rejected before any terrain is changed.
func (c *descentChart) drainage(site int) (riverRoute, bool) {
	best := math.Inf(1)
	var route riverRoute
	const ds = 42.
trials:
	for trial := 0; trial < 96; trial++ {
		// Small catchments near steep coasts may only support a short
		// stream. Search these if the larger basins cannot carry a river.
		if trial == 64 && !math.IsInf(best, 1) {
			break
		}
		a := math.Pi * 2 * (float64(trial/2) + c.seed(4991+site)) / 32
		sn, cs := math.Sincos(a)
		r := riverRoute{Site: site, Axis: [2]float64{sn, cs}}
		bed := c.reachOf(&r)
		seed := c.Seed + uint32(911*trial+site*717)
		miss := 806. + 67*plateRandom(seed+7)
		head, run := 34, 9
		amplitude := 1.
		if trial%8 >= 4 {
			head = 17 + int(13*c.seed(site+trial+722))
			miss -= 148
		}
		if trial >= 64 {
			head, run = 8, 7
			miss = 568 + 72*plateRandom(seed+193)
			amplitude = .61
		}
		if c.Terrain == 0 {
			head, run = 5, 5
			miss = 492 + 47*plateRandom(seed+7)
			amplitude = .47
		}
		sign := 1.
		if trial%2 == 1 {
			sign = -1
		}
		phase := 3.14 * plateRandom(seed+91)
		angle := 3.14 * plateRandom(seed+147)
		bend := func(x float64) float64 {
			return sign * (miss + amplitude*(86*math.Sin(x/208+phase)+40*math.Sin(x/104+angle)+12.2*math.Sin(x/52+angle+phase)+3.2*math.Sin(x/24+angle*.76)))
		}
		var samples [95]float64
		count := 0
		closed := true
		start := -ds * float64(head)
		end := 0.
		limit := 59
		if trial >= 64 {
			limit = 22
		}
		for i := -head; i <= limit; i++ {
			x := float64(i) * ds
			lateral := bend(x)
			p := bed.point(c, x, lateral)
			blocked := false
			for _, core := range c.cores {
				d := p.sub(core)
				if d.dot(d) < 361*361 {
					blocked = true
					break
				}
			}
			if blocked {
				break
			}
			h := c.baseRelief(p)
			if h < 5 && i < run {
				break
			}
			samples[count] = h
			count++
			end = x
			if h < -6 {
				closed = false
				break
			}
		}
		if end < ds*float64(run) || count < head+run+1 {
			continue
		}
		if closed {
			if count <= head+run+1 {
				continue
			}
			low := head + run + 1
			for i := low + 1; i < count; i++ {
				if samples[i] < samples[low] {
					low = i
				}
			}
			if samples[low] < 10 {
				continue
			}
			count = low + 1
			end = start + float64(count-1)*ds
		}
		level, score := riverGrade(samples[:count], ds, !closed)
		drop := level[0] - level[count-1]
		if drop < 16 {
			continue
		}
		score += .095*math.Abs(drop-132.) + 53000/(end-start)
		if closed {
			score += 76.
		}
		if score >= best {
			continue
		}
		r.Start = start
		r.Sea = !closed
		r.Step = (end - start) / float64(riverSamples-1)
		distance := 0.
		for j := range r.Nodes {
			x := start + r.Step*float64(j)
			side := bend(x)
			if j > 0 {
				distance += math.Hypot(r.Step, side-r.Nodes[j-1][0])
			}
			t := float64(j) / (riverSamples - 1)
			u := t * float64(count-1)
			h := min(count-2, int(u))
			stage := mixHeight(level[h], level[h+1], u-float64(h))
			width := 15.7 + 13.3*t + 4.7*math.Sin(phase+x/109) + 2.3*math.Sin(x/42+angle) + 2.6*math.Sin(x/76)
			width += 13 * (1. - coastBlend(t*8))
			if closed {
				width += 56 * coastBlend((t-.82)/.18)
			} else {
				width += 11 * coastBlend((t-.89)/.11)
			}
			mm := func(v float64) float64 { return math.Round(v*1000) / 1000 }
			r.Nodes[j] = [4]float64{mm(side), mm(stage), mm(max(13., width)), mm(distance)}
		}
		// Resolve narrow saddles missed by the coarse samples. At a
		// mouth use the existing sea floor when it is already deeper.
		for j, node := range r.Nodes {
			p := bed.point(c, start+float64(j)*r.Step, node[0])
			base := c.baseRelief(p)
			if base > node[1]+184 || (node[1] > 4 && node[1]-base > 34) {
				continue trials
			}
		}
		// A narrow bend can have a broad terrace, especially on
		// the closed end of a lake. Check the finished banks against
		// the flat survey areas before accepting the early line test.
		for i, core := range c.cores {
			d := core.sub(c.pads[site])
			if d.dot(d) > (channelSearch+31)*(channelSearch+31) {
				continue
			}
			fix := c.Samples[i]
			for j := range 9 {
				p := core
				if j != 0 {
					s, k := math.Sincos(float64(j) * math.Pi / 4)
					p = fix.At.offsetMeters(31*s, 31*k, c.Radius).up().mul(c.Radius)
				}
				if h, water := bed.section(p, fix.H, c.Seed); math.Abs(h-fix.H) > 1e-7 || water > 0 {
					continue trials
				}
			}
		}
		best = score
		route = r
	}
	return route, !math.IsInf(best, 1)
}
