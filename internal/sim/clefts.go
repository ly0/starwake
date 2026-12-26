package sim

import "math"

// See graniteFace in web/crust.js. Lengths and the two tilted joint
// sets are fixed in the district, independent of a traveller's chart.
func planeDistance(x, spacing float64) float64 {
	return math.Abs(x - spacing*math.Floor(x/spacing+.5))
}
func graniteFace(seed uint32, u, v, h, weight float64) float64 {
	x := .802*u + .597*v
	z := .802*v - .597*u
	seam := jointPlane(seed+4922, x/225, z/271)
	chip := jointPlane(seed+4923, x/49, z/63)
	slew := jointPlane(seed+4924, (z+x*.685)/117, (x-z*.326)/143)
	face := x + z*.263 + seam*26 + slew*6
	cross := z - .41*x - .16*h - 22*slew + 11*seam
	gap := planeDistance(face, 123)
	span := planeDistance(cross, 174)
	rift := 1 - coastBlend((gap-1.7)/21.6)
	canyon := 1 - coastBlend((span-2.6)/32.8)
	opening := rift*(20+12*slew) + canyon*(24-13*seam)
	lip := 1 - coastBlend(planeDistance(face+cross*.457+chip*3.6, 48.4)/11.8)
	notch := lip * (6.9 - 4.3*chip)
	bed := (h - opening*.65 + u*.089 + v*.122 + chip*3.5 + seam*13) / 54
	layer := bed - math.Floor(bed)
	step := max(0., layer-coastBlend((layer-.56)/.44))
	ledge := step * (32 + 10.5*seam)
	return h - weight*(opening+notch+ledge)
}

// Carve after routing and grading the channel. Preserve the bed, shore,
// apron, first road and the flat land beside each coring rig.
func (c *descentChart) districtFace(p axis3, site int, h, water float64) float64 {
	delta := p.sub(c.pads[site])
	d := delta.length()
	if d <= 728 || d >= 11128 {
		return h
	}
	weight := coastBlend((d-728)/427) * (1 - coastBlend((d-7936)/3192))
	weight *= coastBlend((h-124)/210) * coastBlend((h-water-36)/128)
	for _, core := range c.cores {
		v := p.sub(core)
		q := v.dot(v)
		if q < 378*378 {
			weight *= coastBlend((math.Sqrt(q) - 78) / 300)
		}
	}
	if weight <= 0 {
		return h
	}
	e, n, _ := c.Sites[site].At.basis()
	u := delta.dot(e) + float64(c.Seed&8191) + float64(site*4870)
	v := delta.dot(n) + float64((c.Seed>>13)&8191) - float64(site*3193)
	return graniteFace(c.Seed, u, v, h, weight)
}
