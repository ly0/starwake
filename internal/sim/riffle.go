package sim

import "math"

// The bed, its banks and solid obstacles must be sampled on the same
// sphere, including on the far side of the date line. Retain the survey
// in the owner chart. The worker derives it from the existing profile.
type riverBlock struct {
	peak          solidFeature
	pos           axis3
	along, across float64
}

func (b *riverBed) boulders(c *descentChart) []riverBlock {
	r := b.path
	seed := c.Seed + uint32(r.Site+1)*0x1d8e4e27
	mm := func(x float64) float64 { return math.Floor(x*1000+.5) / 1000 }
	reserved := func(p axis3) bool {
		for _, v := range c.pads {
			if d := p.sub(v); d.dot(d) < 145*145 {
				return true
			}
		}
		for _, v := range c.cores {
			if d := p.sub(v); d.dot(d) < 74*74 {
				return true
			}
		}
		return false
	}
	step := r.Step
	rocks := make([]riverBlock, 0, 480)
	first := 0
	for i := 5; i < len(r.Nodes)-5; i += 3 {
		k := seed + uint32(i)*0x298623ad
		a, v, d := r.Nodes[i-4], r.Nodes[i], r.Nodes[i+4]
		grade := coastBlend(((a[1]-d[1])/(d[3]-a[3]) - .009) / .106)
		turn := (a[0] + d[0] - 2*v[0]) / (step * 4)
		if plateRandom(k+2) > .01+.76*grade+.18*min(1., math.Abs(turn)*3) {
			continue
		}
		// Skip completed bends. The largest possible offset ahead of or
		// behind a rank is <22 m and the largest rock radius is 6.58 m.
		flank := -1.
		if plateRandom(k+3) < min(.58, max(-.58, turn*1.8)) {
			flank = 1
		}
		arm := .68 + .27*plateRandom(k+4) - grade*.247
		centre := r.Start + step*(float64(i)+plateRandom(k+5)*.95)
		for first < len(rocks) && rocks[first].along < centre-40 {
			first++
		}
		big := (3.93 + 1.41*plateRandom(k+6) + grade*1.24) * min(1., v[2]/19)
		main := 5 + int(2.16*(1+plateRandom(k+7))+4.94*grade)
		for j := 0; j < main+11; j++ {
			salt := k + uint32(1+j)*0x9e3779b9
			shelf := j >= main
			factor := .404 + .32*plateRandom(salt+1)
			ix, iy := plateRandom(salt+2), plateRandom(salt+3)*1.76+.76
			size := 2.41
			switch {
			case shelf:
				factor = .216 + .145*plateRandom(salt+1)
				size = 2.76
			case j == 0:
				factor, ix, iy = 1, 0, 0
			case j == 1:
				factor, ix, iy = .719+.174*plateRandom(salt+1), -.29, 1.42
			}
			width := mm(big * factor)
			s := mm(centre + ix*big*size + iy*big*.21)
			u := (s - r.Start) / step
			idx := int(math.Floor(u))
			if idx < 1 || idx+2 >= len(r.Nodes) {
				continue
			}
			l, m, f := r.Nodes[idx], r.Nodes[idx+1], u-float64(idx)
			scale := (m[3] - l[3]) / step
			span := mixHeight(l[2], m[2], f)
			across := (arm*span + iy*big) * flank
			if shelf {
				across = (span - 1.2 + 4.4*plateRandom(salt+4)) * flank
			}
			if math.Abs(across) > span+3.9 {
				continue
			}
			t := mm(mixHeight(l[0], m[0], f) + across*scale)
			overlap := false
			gap := .815
			if shelf {
				gap = .71
			}
			for n := first; n < len(rocks); n++ {
				q := &rocks[n]
				dx, dy, offset := q.along-s, q.across-t, gap*(width+q.peak.Width)
				if dx*dx+dy*dy < offset*offset {
					overlap = true
					break
				}
			}
			if overlap {
				continue
			}
			stage := mixHeight(l[1], m[1], f)
			at := groundAt(b.point(c, s, t))
			p := at.up().mul(c.Radius)
			if reserved(p) {
				continue
			}
			h := c.relief(p)
			depth := mm(stage - h)
			if depth < -1.82 || depth > width*1.67 {
				continue
			}
			cap := width * (.419 + .24*plateRandom(salt+7) + .106*grade)
			rise := mm(min(width*1.73, max(width*.57, depth+cap)))
			rocks = append(rocks, riverBlock{solidFeature{at, 0, h, rise, width, salt}, p, s, t})
		}
	}
	return rocks
}
