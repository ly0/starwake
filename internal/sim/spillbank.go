package sim

import "math"

// The springs and steps belong to a single hanging valley. Place the
// exposed ribs relative to the banks so the deepest line of the stream
// alternates sides. Short fans of fallen stone collect at the toes of
// these ribs. The upper and lower pools have room for open water.
type springRib struct {
	up, side, size, freeboard, skew float64
}

var springRibs = [...]springRib{
	{6.9, -.98, 2.14, 1.24, -.24},
	{13.6, 1.05, 3.84, 2.28, .47},
	{21.4, .69, 2.69, 1.17, .16},
	{26.8, -.77, 4.18, 2.68, -.61},
	{31.6, -.36, 3.18, .85, .49},
	{37.1, .88, 3.26, 1.9, .71},
	{47.6, -.96, 2.47, 1.04, -.29},
	{54.7, .79, 4.59, 3.53, -.4},
	{60.3, .27, 3.48, 1.01, .35},
	{65.2, -.87, 3.65, 1.42, -.44},
	{73.8, -.81, 2.2, .75, -.33},
	{80.4, 1.03, 1.96, 1.53, .32},
	{94.8, .98, 3.55, 2.83, .32},
	{101.2, -.85, 4.4, 2.77, -.6},
	{105.4, -.44, 3.52, 1.12, -.31},
	{114.3, .81, 3.28, 2.13, .57},
	{122, .93, 4.77, 3.41, -.4},
	{123.6, -.69, 3.96, 2.75, .37},
	{125.6, .04, 2.55, 1.14, -.61},
}

func springChannel(t float64) float64 {
	return 6.4 + coastBlend(t/42)*(7.72*math.Sin(t*.074)-5.2*math.Sin(t*.032))
}
func springRadius(d, t, ripple float64) float64 {
	return 11.6 + 1.32*math.Sin(d*.19) + .61*ripple + 3.8*coastBlend((t-6)/13) - 4.1*coastBlend((t-34)/14) + 4.9*coastBlend((t-88)/15)
}

// Upstream, across from the axis, horizontal radius and height are
// centimetres. The fifth word stores the variant and turn packed into
// the top twelve bits of the instance seed. Quantize before projection,
// once, so the flight planner and map use the very same footprints.
func (s *springRun) gradeBanks(c *descentChart) {
	type block = [5]int16
	const radius = 180.
	cm := func(v float64) int16 { return int16(math.Round(v * 100)) }
	put := func(d, x, width, cap float64, k uint32) {
		row := block{cm(d), cm(x), cm(width), 0, int16(k >> 20)}
		d, x, width = float64(row[0])/100, float64(row[1])/100, float64(row[2])/100
		if width < .26 || d < 3.5+width || d > 129-width || math.Abs(x) > 32 {
			return
		}
		for i := range s.rocks {
			p := &s.rocks[i]
			a, b := d-p.along, x-p.across
			gap := (width + p.peak.Width) * .814
			if a*a+b*b < gap*gap {
				return
			}
		}
		at := groundAt(s.origin.add(s.run.mul(d + s.Lip)).add(s.side.mul(x)))
		p := at.up().mul(c.Radius)
		for _, q := range c.pads {
			if gap := p.sub(q); gap.dot(gap) < radius*radius {
				return
			}
		}
		for _, q := range c.cores {
			if gap := p.sub(q); gap.dot(gap) < 74*74 {
				return
			}
		}
		h, stage := c.reliefWater(p)
		depth := stage - h
		if depth < -3.42 || depth > 1.52*width || stage < s.Rise-.5 {
			return
		}
		proportion := .57
		if width >= 2.45 || width >= 1.72 && row[4]&1024 == 0 {
			// The ledges follow two joint sets oblique to the channel.
			// Each set has a narrow scatter around its mean strike.
			turn := 199.
			if row[4]&2048 != 0 {
				turn = 313
			}
			row[4] = row[4]&3072 | int16(math.Round(turn+63*plateRandom(k+13)))
			proportion = .365
		}
		rise := min(1.67*width, max(width*proportion, depth+cap))
		row[3] = cm(rise)
		salt := uint32(row[4])<<20 | uint32(len(s.Blocks)+1)
		feature := solidFeature{at, 0, h, float64(row[3]) / 100, width, salt}
		s.Blocks = append(s.Blocks, row)
		s.rocks = append(s.rocks, riverBlock{feature, p, d, x})
	}
	seed := c.Seed ^ 0xa74db681
	for i, t := range springRibs {
		k := seed + uint32(i)*0x5bd1e995
		put(t.up, springChannel(t.up)+springRadius(t.up, t.up, 0)*t.side, t.size, t.freeboard, k)
	}
	for pass := 0; pass < 2; pass++ {
		for i, t := range springRibs {
			seed := seed + uint32(i+1)*0x1b873593
			for j := 0; j < 17+pass*18; j++ {
				k := seed + uint32(j+pass*17)*0x9e3779b9
				r := t.size * (.437 + .25*plateRandom(k+7))
				if pass == 1 {
					r = t.size * (.174 + .085*plateRandom(k+7))
				}
				u := plateRandom(k+1) * 1.93
				d := t.up + u*t.size
				spread := t.size * (plateRandom(k+2)*1.45 - .2 + u*t.skew)
				x := springChannel(d) + springRadius(d, d, 0)*t.side + math.Copysign(1, t.side)*spread
				put(d, x, r, r*(.45+.24*plateRandom(k+3)), k)
			}
		}
	}
}
