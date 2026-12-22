package sim

import (
	_ "embed"
	"encoding/binary"
	"math"
)

// USGS 3DEP n39w110, cropped and resampled by tools/mesas.mjs. The
// values here are at 23.5 m spacing, in sixteenths of a metre above
// the local reference. The district projection changes the spacing.
//
//go:embed mesas.bin
var mesas string

var canyonField = func() [massifWidth * massifWidth]int16 {
	var field [massifWidth * massifWidth]int16
	if len(mesas) != 2*len(field) {
		panic("invalid canyon relief size")
	}
	for i := range field {
		field[i] = int16(binary.LittleEndian.Uint16([]byte(mesas[i*2 : i*2+2])))
	}
	return field
}()

func mesaPost(x, y float64) float64 {
	ix, iy := math.Floor(x), math.Floor(y)
	u, v := x-ix, y-iy
	left := (int(ix)%massifWidth + massifWidth) % massifWidth
	right := (left + 1) % massifWidth
	a := (int(iy)%massifWidth + massifWidth) % massifWidth * massifWidth
	b := (a + massifWidth) % len(canyonField)
	return mixHeight(
		mixHeight(float64(canyonField[a+left]), float64(canyonField[a+right]), u),
		mixHeight(float64(canyonField[b+left]), float64(canyonField[b+right]), u), v) / 16
}

// Preserve the surveyed apron. Blend the first wash toward the walls,
// then fault the shelf without cutting discontinuities in the flight
// floor. Use the same order of operations as web/crust.js.
func (c *descentChart) basin(p axis3, site int, old, d, region, coast, small, fine float64) float64 {
	if d <= 346 || d >= 11373 {
		return old
	}
	seed := c.Seed
	east, north, _ := c.Sites[site].At.basis()
	q := p.sub(c.pads[site])
	u := q.dot(east) + float64(seed&8191) + float64(site*4870)
	v := q.dot(north) + float64((seed>>13)&8191) - float64(site*3193)
	high := basalt(seed+821, p, 37.7)
	grain := basalt(seed+822, p, 13.4)
	bend := jointPlane(seed+815, u*.00206, v*.00296)
	notch := jointPlane(seed+819, u*.01363+v*.0082, v*.0143-u*.0061)
	flow := jointPlane(seed+820, u*.0407-v*.028, v*.022+u*.008)
	rx := (.63*u-.777*v)*.075 + 589 + region*4 + bend*1.29 + high*.43
	ry := 908 - (.777*u+.63*v)*.075 + coast*5.4 + notch*.614 + grain*.21
	raw := mesaPost(rx, ry)
	ledge := mesaPost(ry*4.54+179, -rx*4.54+461)
	caprock := coastBlend((raw - 104) / 191)
	steps := raw*1.98 - 212 + 36*small + 16*fine + 18*region
	rock := steps + caprock*((ledge-346)*.084+17*high+6*grain)
	folded := rock + .041*u - .019*v + notch*5 + grain*.84
	plane := folded / 67.6
	line := plane - math.Floor(plane)
	rim := (coastBlend((line-.298)/.405) - line) * 21.25
	trough := max(0., 1-math.Abs(bend+notch*.24)*2.84)
	split := max(0., 1-math.Abs(notch+flow*.255)*3.6)
	shelf := rock + caprock*(rim-53*trough*trough-19*split*split-4*math.Abs(flow))
	erosion := max(0., 1-math.Abs(flow)*2.5)
	bank := old + high*1.47 + grain*.721 + notch*4.19 - erosion*.91
	extent := coastBlend((d-346)/437) * (1 - coastBlend((d-7720)/3653))
	channel := 36 + small*11.63 + fine*8.23 + coast*71 + high*1.56 + grain*.38
	floorWash := mixHeight(channel, max(channel, shelf), coastBlend((shelf-channel)/75))
	arid := mixHeight(bank, floorWash, coastBlend((d-629)/1051))
	return mixHeight(old, arid, extent)
}

// Wind leaves scattered stone on the valley floor and larger remnants
// along the same surviving bands. Sample the actual contact surface
// on both horizontal axes before accepting a rock on the hillside.
func (c *descentChart) remnant(at globePoint, p axis3, k uint32, shape int, h, rise, width, u float64) (solidFeature, bool) {
	for _, q := range c.pads {
		if d := p.sub(q); d.dot(d) < 276*276 {
			return solidFeature{at, shape, h, rise, width, k}, true
		}
	}
	band := basalt(c.Seed+501, p, 277)
	fringe := basalt(c.Seed+504, p, 83)
	bank := coastBlend((.79*band + .51*fringe + .084) / .57)
	if shape == 3 {
		if bank < .69 || u < .961-.048*bank {
			return solidFeature{}, false
		}
		rise *= .59 + .38*bank
		width *= .91 + .30*bank
	} else {
		if u > .026+bank*.216 {
			return solidFeature{}, false
		}
		rise *= .61 + .39*bank
		width *= .92 + .38*bank
	}
	across := min(9., width)
	ix := c.relief(at.offsetMeters(across, 0, c.Radius).up().mul(c.Radius)) - h
	iz := c.relief(at.offsetMeters(0, across, c.Radius).up().mul(c.Radius)) - h
	if ix*ix+iz*iz > across*across*.593 {
		return solidFeature{}, false
	}
	return solidFeature{at, shape, h, rise, width, k}, true
}

// A run of fallen slabs at the foot of a sandstone remnant. Keep the
// volume of each block in the clearance survey, even when the pillar is
// just outside the requested disk. The longest chute is under 22 m.
func (c *descentChart) talus(f solidFeature, visit func(solidFeature)) {
	if f.Kind != 3 {
		return
	}
	k := f.Salt
	level := func(e, n float64) float64 { return c.relief(f.At.offsetMeters(e, n, c.Radius).up().mul(c.Radius)) }
	dx := level(f.Width, 0) - f.H
	dy := level(0, f.Width) - f.H
	// Avoid a discontinuous angle when a terrace is level. A fracture
	// direction breaks the tie between equally low sides of a boulder.
	phase := math.Pi * plateRandom(k+936)
	base := math.Atan2(1.75*math.Sin(phase)-dx, 1.75*math.Cos(phase)-dy)
	for i := range 9 {
		salt := (k^0x482641ad)*0x4a5727c9 + uint32(i)*0x9e3779b9
		a := base + plateRandom(salt+1)*.79
		if i >= 6 {
			a += math.Pi + .73*plateRandom(salt+4)
		}
		e, n := math.Sincos(a)
		reach := .57 + float64(i%3)*.405 + .153*plateRandom(salt+2)
		distance := f.Width * reach
		at := f.At.offsetMeters(distance*e, distance*n, c.Radius)
		p := at.up().mul(c.Radius)
		if c.reservedTalus(p) {
			continue
		}
		h := c.relief(p)
		if h-f.H > 1.33 || f.H-h > .55*distance {
			continue
		}
		width := f.Width * (.144 + .066*plateRandom(salt+3)) * (2. - reach)
		rise := width * (.537 + .197*plateRandom(salt+5))
		if i%3 == 0 {
			rise *= 1.29
		}
		visit(solidFeature{at, 0, h, rise, width, salt})
	}
}

func (c *descentChart) reservedTalus(p axis3) bool {
	for _, q := range c.pads {
		if v := p.sub(q); v.dot(v) < 129*129 {
			return true
		}
	}
	for _, q := range c.cores {
		if v := p.sub(q); v.dot(v) < 56*56 {
			return true
		}
	}
	return false
}
