package sim

import "math"

// Check potential trees even outside this call's query. Decisions about
// an individual stem must never change as the survey moves past a cell.
// A parent is inset at least 0.11 cells and a companion can be no more
// than 19.3 m from that parent. Check the surrounding three rows.
func (c *descentChart) crowded(at globePoint, arc float64, rows int, parent uint32) bool {
	R := c.Radius
	lng, lat := at[1]+math.Pi, at[0]+.5*math.Pi
	scale := R * math.Cos(at[0])
	near := int(math.Floor(lat / arc))
	polar := min(near, rows-near-1) < 24
	var unit axis3
	if polar {
		unit = at.up().mul(R)
	}
	for y := max(0, near-1); y <= min(rows-1, near+1); y++ {
		count := max(1, int(math.Round(2*math.Pi*R*math.Sin((float64(y)+.5)*arc)/terrainStep)))
		step := 2 * math.Pi / float64(count)
		x := min(count-1, int(math.Floor(lng/step)))
		first, last := x-1, x+1
		if polar {
			first, last = 0, count-1
		}
		for i := first; i <= last; i++ {
			col := (i + count) % count
			key := c.Seed + uint32(y)*0x2c1b3c6d + uint32(col)*0x297a2d39
			if key == parent {
				continue
			}
			base := (float64(y) + .5 + .39*plateRandom(key)) * arc
			az := (float64(i) + .5 + .39*plateRandom(key+1)) * step
			north, east := (base-lat)*R, (az-lng)*scale
			d2 := north*north + east*east
			if !polar && d2 > 27*27 {
				continue
			}
			if !polar && d2 < 5.65*5.65 {
				return true
			}
			sin, cos := math.Sincos(math.Pi * plateRandom(key+28))
			d := 15.9 + 3.4*plateRandom(key+29)
			if polar {
				p := globePoint{base - math.Pi*.5, az - math.Pi}
				delta := unit.sub(p.up().mul(R))
				if delta.dot(delta) < 5.65*5.65 {
					return true
				}
				q := p.offsetMeters(sin*d, cos*d, R)
				delta = unit.sub(q.up().mul(R))
				if delta.dot(delta) < 5.65*5.65 {
					return true
				}
			} else {
				north += cos * d
				east += sin * d
				if north*north+east*east < 5.65*5.65 {
					return true
				}
			}
		}
	}
	return false
}

// Preserve the old mature-tree lattice and the existing 20 m query halo.
// Recruitment is patchy, lower on high slopes and absent on the apron,
// close to sample sites, in water and at the two polar caps.
func (c *descentChart) woodPatch(f, sapling solidFeature, hasSapling bool, row, col int, step, arc float64, rows int, inside func(axis3) bool, visit func(solidFeature)) {
	if f.Kind != 1 || f.H > 585 || min(row, rows-row-1) < 8 {
		return
	}
	k := f.Salt
	anchor := f.At.up().mul(c.Radius)
	cover := basalt(c.Seed+613, anchor, 219)
	pocket := basalt(c.Seed+188, anchor, 87)
	density := .855 + .542*cover + .327*pocket - .64*coastBlend((f.H-345)/245)
	if density < .097 {
		return
	}
	var other axis3
	if hasSapling {
		other = sapling.At.up().mul(c.Radius)
	}
	base := (k ^ 0xc2b2ae3d) * 0x27d4eb2d
	core := base + 4*0x45d9f3b
	u, v := .115*plateRandom(core+67), .115*plateRandom(core+68)
	middle := true
	for j := uint32(0); j < 5; j++ {
		salt := base + j*0x45d9f3b
		if .5+.5*plateRandom(salt+64) > density {
			continue
		}
		x, y := .115*plateRandom(salt+67), .115*plateRandom(salt+68)
		if j < 4 {
			x += float64(j&1)*.5 - .25
			y += float64((j>>1)&1)*.5 - .25
			// Reserve before clipping against the survey radius.
			if (x-u)*(x-u)+(y-v)*(y-v) < .218*.218 {
				middle = false
			}
		} else if !middle {
			continue
		}
		at := globePoint{(float64(row)+.5+y)*arc - math.Pi*.5, (float64(col)+.5+x)*step - math.Pi}
		p := at.up().mul(c.Radius)
		delta := p.sub(anchor)
		d := delta.dot(delta)
		if d < 8.95*8.95 || d > 19.95*19.95 || !inside(p) {
			continue
		}
		if hasSapling {
			delta = p.sub(other)
			if delta.dot(delta) < 7.1*7.1 {
				continue
			}
		}
		open := true
		for _, q := range c.pads {
			if a := p.sub(q); a.dot(a) < 171*171 {
				open = false
			}
		}
		for _, q := range c.cores {
			if a := p.sub(q); a.dot(a) < 62*62 {
				open = false
			}
		}
		if !open || c.crowded(at, arc, rows, k) {
			continue
		}
		h, water := c.reliefWater(p)
		if h < water+10.5 || h > 596 || (h-f.H)*(h-f.H) > d*.361 {
			continue
		}
		i := .5 + .5*plateRandom(salt+69)
		b := max(0., min(1., .8*i+.12*cover+.12*pocket+.087))
		rise := 12.16 + 22.3*b
		width := 7.55 + 5.29*b + .94*plateRandom(salt+72)
		visit(solidFeature{at, 1, h, rise, width, salt})
	}
}
