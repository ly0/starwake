package sim

import (
	_ "embed"
	"math"
)

// NASA GSFC LOLA, Barker et al. 2023, doi:10.3847/PSJ/acf3e1.
// tools/shackleton.mjs resamples an adjusted 20 m south polar DEM.
//
//go:embed shackleton.bin
var polarTile string
var polarField = readRelief(polarTile)

// Three families of secondary impacts. The lip flattens into its own
// floor and decays completely before the boundary of the host cell.
// Positions and dimensions are metres in the district's tangent plane.
func pock(seed uint32, x, y, pitch float64) float64 {
	u := x / pitch
	v := y / pitch
	i := math.Floor(u)
	j := math.Floor(v)
	k := seed + uint32(int64(i))*0x1f123bb5 + uint32(int64(j))*0x6ad75239
	dx := u - i - .5 - .122*plateRandom(k)
	dy := v - j - .5 - .118*plateRandom(k+5)
	r := .154 + .092*plateRandom(k+11)
	q := dx*dx + dy*dy
	if q >= 2.25*r*r {
		return 0
	}
	dist := math.Sqrt(q) / r
	age := .646 + .345*plateRandom(k+14)
	lip := .088 + .035*plateRandom(k+17)
	debt := .224 + .091*plateRandom(k+21)
	bowl := 1. - coastBlend((dist-.184)/.768)
	rim := coastBlend((dist-.699)/.27) * (1. - coastBlend((dist-.969)/.528))

	return pitch * r * age * (lip*rim - debt*bowl)
}

// Two main strings of blocks and a weaker interrupted fan across the rim.
// Keep each ray's physical width in the crater's own frame, even where
// the bearing crosses the seam of a longitude tile.
func rays(seed uint32, x, y float64) float64 {
	r := math.Sqrt(x*x + y*y)
	if r < .611 || r > 3.21 {
		return 0
	}
	wobble := jointPlane(seed+1936, x*3.83, y*3.83) * .039
	first := math.Abs(.832*x + .554*y + wobble + .076)
	second := math.Abs(.166*x - .986*y + wobble - .012)
	fan := math.Abs(.481*x - .876*y - wobble - .194)
	lead := (1. - coastBlend((first-.039)/(.078+.084*r))) * coastBlend((y+.3)*2.71)
	tail := (1. - coastBlend((second-.028)/(.063+.044*r))) * coastBlend((.27-x)*3.34)
	scattering := (1. - coastBlend((fan-.013)/(.069+.036*r))) * coastBlend((x+.43)*2.92)
	damping := coastBlend((r-.611)/.334) * (1. - coastBlend((r-1.07)/2.14))
	return damping * min(1., lead+tail*.796+scattering*.706)
}

// Only obstacle candidates call this extra projection. In a terrain
// sample the same local coordinates are already needed to cut the bowl.
func ejecta(seed uint32, site int, e, n float64) float64 {
	course := (float64(seed>>9&31) + 9*float64(site) + 17.5) * .19634954084936207
	scale := 159 + 3*float64(seed>>16&15)
	x := (e*math.Sin(course) + n*math.Cos(course) - 822) / scale
	y := (e*math.Cos(course) - n*math.Sin(course)) / scale
	lip := 1. - coastBlend((math.Abs(math.Sqrt(x*x+y*y)-1.075)-.031)/.263)
	return max(lip*.673, rays(seed, x, y))
}

// The closest satellite crater in the survey sequence. Its lip, two
// fallen shelves and smaller scours all refer to the same oblique axis.
// Keep the rim discontinuous where impacts overlap; fade the ejecta to
// zero before it reaches either the unmodified apron or district edge.
func shell(seed uint32, site int, e, n, grainLine, high, grain float64) float64 {
	course := (float64(seed>>9&31) + 9*float64(site) + 17.5) * .19634954084936207
	axis := e*math.Sin(course) + n*math.Cos(course)
	if axis < 174 || axis > 1455 {
		return 0
	}
	wing := e*math.Cos(course) - n*math.Sin(course)
	if wing > 603 || wing < -635 {
		return 0
	}
	scale := 159 + 3*float64(seed>>16&15)
	u := (axis - 822) / scale
	v := wing / scale
	x := u + .023*v + .011*grainLine + .006*high
	y := v*1.034 + .007*high + .013*grainLine
	q := x*x + y*y
	r := math.Sqrt(q)
	east := x / max(.33, r)
	north := y / max(.33, r)
	flutes := jointPlane(seed+1917, east*3.728+grainLine*.32+x*.451, north*3.73+high*.279+y*.692)
	rill := jointPlane(seed+1918, east*12.34+north*.93+v*3.221, north*12.27+u*2.824)
	spur := rays(seed, u, v)
	wall := r - .018*flutes - .008*rill
	halo := 1. - coastBlend((wall-.89)/1.86)
	bound := coastBlend((axis-210)/201) * (1. - coastBlend((axis-1288)/121)) * (1. - coastBlend((math.Abs(wing)-449)/99))
	carve := coastBlend((wall - .284) / .764)
	bowl := (1.-carve)*.67 + (1.-coastBlend((wall-.15)/.852))*.33
	shelf := coastBlend((wall-.53)/.088) * (1. - coastBlend((wall-.632)/.084))
	lip := coastBlend((wall-.79)/.219) * (1. - coastBlend((wall-1.009)/.309))
	skirt := coastBlend((wall-.91)/.194) * (1. - coastBlend((wall-1.023)/.797))
	fresh := .721 + .209*flutes + .057*rill - .164*north
	ramp := .113 + .054*north + .079*flutes
	main := scale * (.108*lip*fresh + .018*skirt + (.012*spur+.006*rill+.008*grainLine)*halo*coastBlend((wall-.45)/.52) - .382*bowl + shelf*ramp*.139)
	dx := x - .491
	dy := y + 1.33
	cut := math.Sqrt(dx*dx + dy*dy)
	flank := coastBlend((cut-.218)/.087) * (1. - coastBlend((cut-.305)/.127))
	gouge := 1. - coastBlend((cut-.044)/.268)
	secondary := scale * (.031*flank - .081*gouge)

	return bound * (main + secondary + grain*1.047*halo)
}
func (c *descentChart) impact(p axis3, site int, old, d, region, coast, small, fine float64) float64 {
	if d <= 362 || d >= 11332 {
		return old
	}
	seed := c.Seed
	east, north, _ := c.Sites[site].At.basis()
	q := p.sub(c.pads[site])
	e, n := q.dot(east), q.dot(north)
	high, grain := basalt(seed+1905, p, 38.91), basalt(seed+1906, p, 9.67)
	ax := [3]float64{455, 581, 521}[site] + (float64(seed&15)-7.5)*1.9
	ay := [3]float64{468, 462, 597}[site] + (float64(seed>>5&15)-7.5)*1.5
	turn := (float64((int(seed>>15)%24+7*site)%24) + .849) * .2617993877991494
	along := e*math.Sin(turn) + n*math.Cos(turn)
	across := e*math.Cos(turn) - n*math.Sin(turn)
	patch := jointPlane(seed+1901, .00371*along-.0021*across, .00431*across)
	grainLine := jointPlane(seed+1902, .0134*along, .0115*across+along*.0167)
	x := ax + .0504*along + region*3.45 + small*1.44 + patch*.268
	y := ay + .0504*across + coast*4.76 + fine*.67 + grainLine*.083
	sample := polarField.at(x, y)
	// At the scale of a landing zone the inner escarpment has lost
	// most of its smaller impacts to mass wasting. Read the regional
	// grade independently of the much steeper slopes of the new bowls.
	gx := polarField.at(x+1.86, y) - polarField.at(x-1.86, y)
	gy := polarField.at(x, y+1.86) - polarField.at(x, y-1.86)
	scarp := coastBlend((gx*gx + gy*gy - 322) / 3458)
	apron := c.Sites[site].H
	dx := x - 524
	dy := y - 498
	radius := math.Sqrt(dx*dx + dy*dy)
	out := coastBlend((radius - 122) / 113)
	flank := coastBlend((radius-68)/88) * (1. - coastBlend((radius-204)/64))
	radial := 4381. / max(2271., radius*19.841)
	spray := jointPlane(seed+1904, dx*radial*.084+coast*.55, dy*radial*.089+small*.225)
	plane := sample + 1042 + small*32 + fine*10 + high*2.74 + grain*.517
	facet := coastBlend((.416*spray + .521*patch + .071*high + .023*grain) / .387)
	slip := scarp * (14.8*facet + 4.34*grainLine + 2.16*high)
	grooves := flank*(36.2*spray+12.98*patch+4.28*grainLine) + slip
	cut := inciseValley(c.valleys[site], plane+grooves, e, n, apron, coast, small, fine, high, grain, .29*patch, .42*grainLine, 14*spray)
	near := shell(seed, site, e, n, grainLine, high, grain)
	large := pock(seed+1913, along+51*region+14*small+508, across+28*coast+3*fine+131, 927)
	next := pock(seed+1914, across+2*high-32, along+small*24-2*grain+67, 188)
	tiny := pock(seed+1915, along*.798-across*.602+27, across*.798+along*.602+14, 46)
	survival := 1. - .793*scarp
	floorBed := cut + survival*((large+next)*(.862+.246*out)+tiny) + .642*grainLine
	blend := coastBlend((d-362)/795) * (1. - coastBlend((d-7060)/4272))
	floorMask := coastBlend((d-362)/287) * (1. - coastBlend((d-1587)/466))
	return mixHeight(old, max(19., floorBed), blend) + near*floorMask
}

func (c *descentChart) ejectaBlock(at globePoint, p axis3, k uint32, u, v float64) (solidFeature, bool) {
	if u > .79 {
		return solidFeature{}, false
	}
	facing := 0.
	for i, q := range c.pads {
		delta := p.sub(q)
		sq := delta.dot(delta)
		if sq >= 1580*1580 {
			continue
		}
		if sq <= 362*362 {
			if u > .235 {
				return solidFeature{}, false
			}
			rise := 2.1 + 8.6*v*v
			return solidFeature{at, 0, c.relief(p), rise, rise * .79, k}, true
		}
		e, n, _ := c.Sites[i].At.basis()
		facing = ejecta(c.Seed, i, delta.dot(e), delta.dot(n))
		break
	}
	band := basalt(c.Seed+1937, p, 227)
	chip := basalt(c.Seed+1938, p, 58)
	loose := coastBlend((.691*band + .677*chip - .096) / .487)
	bank := max(facing, .423*loose)
	if u > .018+.77*bank {
		return solidFeature{}, false
	}
	scale := .372 + .773*bank
	rise := (2.3 + 9.7*v*v) * scale
	width := min(15.65, rise*(1.063+.215*plateRandom(k+845)))
	h := c.relief(p)
	across := min(10., width)
	dx := c.relief(at.offsetMeters(across, 0, c.Radius).up().mul(c.Radius)) - h
	dz := c.relief(at.offsetMeters(0, across, c.Radius).up().mul(c.Radius)) - h
	if dx*dx+dz*dz > across*across*(.336+.227*bank) {
		return solidFeature{}, false
	}
	return solidFeature{at, 0, h, rise, width, k}, true
}
