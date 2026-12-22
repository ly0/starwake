package sim

import (
	_ "embed"
	"math"
)

// Public USGS 3DEP data processed by tools/icefall.mjs. Heights are
// relative to 2400 m at 27.25 m spacing before local projection.
//
//go:embed icefall.bin
var iceTile string
var iceField = readRelief(iceTile)

// Grid positions of passes and valley mouths. Keep the same site and
// seed transform as web/crust.js even when crossing the antimeridian.
var iceAxes = [8][2]float64{{477, 237}, {536, 151}, {159, 327}, {480, 714}, {247, 439}, {603, 343}, {325, 146}, {641, 730}}

func (c *descentChart) icefall(p axis3, site int, old, d, region, coast, small, fine float64) float64 {
	if d <= 358 || d >= 11327 {
		return old
	}
	seed := c.Seed
	east, north, _ := c.Sites[site].At.basis()
	q := p.sub(c.pads[site])
	e, n := q.dot(east), q.dot(north)
	high, grain := basalt(seed+976, p, 37.91), basalt(seed+977, p, 11.46)
	at := iceAxes[(int(seed&7)+site)%8]
	ax := at[0] + (float64(seed&31)-15.5)*1.14
	ay := at[1] + (float64(seed>>5&31)-15.5)*.88
	shift := (int(seed>>10&15) + site*5) % 16
	az := (float64(shift) - 15.15) * .39269908169872414
	cs, sn := math.Cos(az), math.Sin(az)
	along, across := e*sn-n*cs, e*cs+n*sn
	weave := jointPlane(seed+971, across*.0023+along*.0018, along*.0029)
	patch := jointPlane(seed+972, across*.0052-along*.00167, along*.0041)
	scallop := jointPlane(seed+973, across*.0143+along*.011, along*.0177-across*.0097)
	x := ax + across*.0524 + region*7.7 + weave*1.6 + high*.18
	y := ay + along*.0524 + coast*4.4 + patch*.98 + grain*.099
	relief := iceField.at(x, y) - iceField.at(ax, ay)
	rim := coastBlend((relief - 51) / 585)
	shoulder := iceField.at(612-y*3.11, x*3.56-217)
	shelf := relief*(.932-rim*.13) + rim*(shoulder*.056+region*58+small*77)
	rib := 1 - coastBlend(math.Abs(weave+patch*.33+scallop*.09)*3.79)
	wash := 1 - coastBlend(math.Abs(scallop+grain*.12)*4.82)
	flank := shelf + coast*40 + small*24 + fine*11.87 + high*3.69 + grain*.887 - rim*(rib*53+wash*7.13+19*math.Abs(patch+.43*scallop))
	foot := across + along*.625 + weave*44 + high*4
	run := along - across*.321 + small*84
	bed := jointPlane(seed+979, foot*.00139, run*.00188)
	spur := jointPlane(seed+980, foot*.0044+bed*.39, run*.00363)
	split := jointPlane(seed+981, foot*.0183+run*.0071, run*.00525-high*.059)
	tooth := max(0., .83-math.Abs(bed+spur*.36+patch*.119+split*.073)*1.35)
	crown := coastBlend((relief - 93) / 871)
	arete := (tooth*tooth*266 + 103*math.Abs(spur+split*.28) + 34*math.Abs(scallop+grain*.35) - 112) * crown
	channel := across + along*.219 + coast*299 + small*105 + fine*41 + high*3
	band := jointPlane(seed+974, channel*.0079, along*.00104+weave*.17)
	crack := jointPlane(seed+975, channel*.00531, along*.0253+patch*.65+high*.057)
	seam := 1 - coastBlend(math.Abs(crack+scallop*.19+grain*.07)*4.75)
	apronBed := -29 + small*20 + coast*74 + fine*9.86 + high*2.18 + grain*.54
	support := apronBed + coastBlend((flank-apronBed)/120)*max(0., flank-apronBed)
	ridge := (1 - coastBlend(math.Abs(band+.091)*3.45)) * (17.89 + fine*6.8)
	floor := c.Sites[site].H + support + arete*.612 + (1-rim)*(ridge-6.81*seam)
	rise := coastBlend((d-358)/836) * (1 - coastBlend((d-7473)/3854))
	cut := inciseValley(c.valleys[site], floor, e, n, c.Sites[site].H, coast, small, fine, high, grain, patch, scallop, arete*.727)
	return mixHeight(old, cut, rise)
}

// Project each survey point on its district's tangent plane once. Avoid
// flattening a high ridge in the last few hundred metres of the route.
type surveyArm struct{ length, x, y, h float64 }

func (c *descentChart) surveyValleys() {
	for site, a := range c.pads {
		e, n, _ := c.Sites[site].At.basis()
		for i := 1; i < len(c.cores); i++ {
			q := c.cores[i].sub(a)
			if q.dot(q) > 5500*5500 {
				continue
			}
			east, north := q.dot(e), q.dot(n)
			length := math.Sqrt(east*east + north*north)
			if length > 0 {
				c.valleys[site] = append(c.valleys[site], surveyArm{length, east / length, north / length, c.Samples[i].H})
			}
		}
	}
}

// A winding valley with an apron and a rounded head. The soft minimum
// at the lip leaves natural spurs where the bed is already below it.
func inciseValley(arms []surveyArm, h, e, n, apron, coast, small, fine, high, grain, patch, scallop, rib float64) float64 {
	for _, v := range arms {
		run := e*v.x + n*v.y
		t := max(0., min(1., run/v.length))
		tail := run - v.length*t
		edge := e*v.y - n*v.x
		bend := coastBlend(min(t, 1-t)*v.length/731) * (coast*241 + small*94 + fine*18)
		side := edge - bend
		length := math.Sqrt(side*side + tail*tail*1.14)
		width := coastBlend((length - 33) / 628)
		shoulder := length*(.518+.47*coastBlend((length-285)/887)) - 83*coastBlend(length/322)
		relief := coast*142 + small*102 + fine*32 + high*8.17 + grain*2.57 + patch*75 + scallop*16 + coastBlend((length-448)/462)*rib
		floor := 22 + mixHeight(apron, v.h, coastBlend(t)) + max(0., shoulder) + width*relief
		contact := max(0., 1-math.Abs(h-floor)/123)
		h = min(h, floor) - 30.75*contact*contact
	}
	return h
}
