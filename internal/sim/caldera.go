package sim

import (
	_ "embed"
	"math"
)

// Caldera relief derived from USGS 3DEP with tools/caldera.mjs.
// The grid stores height relative to 1120 m, in signed sixteenths.
//
//go:embed caldera.bin
var volcanicTile string

var craterField = readRelief(volcanicTile)

// The approach follows a breached caldera toward a sunken lake. The
// higher bench is folded against the outer scarp. The exit channel and
// its raised edges continue downstream after the large pool runs out.
func (c *descentChart) volcano(p axis3, site int, old, d, region, coast, small, fine float64) float64 {
	if d <= 373 || d >= 11285 {
		return old
	}
	seed := c.Seed
	east, north, _ := c.Sites[site].At.basis()
	q := p.sub(c.pads[site])
	e, n := q.dot(east), q.dot(north)
	high, grain := basalt(seed+1614, p, 36.75), basalt(seed+1615, p, 12.2)
	az := (float64((int(seed>>12&15)+site*5)%16) + .631) * .39269908169872414
	cs, sn := math.Cos(az), math.Sin(az)
	along, across := e*sn+n*cs, e*cs-n*sn
	bend := jointPlane(seed+1611, along*.00177, across*.00061)
	cut := jointPlane(seed+1612, across*.0043-along*.00182, along*.00374)
	edge := jointPlane(seed+1613, across*.0173+along*.0083, along*.01387)
	axis := along - 1781
	cross := across + 72 + 99*bend + 54*small + 23*cut + 18*fine + 4.7*high
	shift := float64(seed&31) - 15.5
	source := craterField.at(554+shift*.891+across*.0664+8.9*coast+3.03*cut, 502-axis*.0777+5.6*small+2.38*edge)
	flank := craterField.at(373+along*.0473+across*.053, 459+across*.061-along*.0232)
	bench := craterField.at(504+across*.258-along*.089, 389+along*.174+across*.123)
	arc := math.Sqrt(axis*axis*.617+cross*cross*1.225) + 167*coast + 103*small + 39*cut + 23*fine + 9*high + 4*edge
	wear := 8.62*high + 3.55*grain + 8.36*edge
	plate := (.54*flank + .25*source + .072*bench) + small*76 + fine*29 + cut*17
	lake := max(0, arc-532)
	crescent := 1 - coastBlend((math.Abs(arc-1226+123*region)-139)/760)
	back := coastBlend((along + 53) / 1477)
	buttress := coastBlend((math.Abs(across) - 473) / 1337)
	raw := coastBlend((d - 417) / 2822)
	bare := max(0, 132+plate+67*coast+65*region)
	drop := c.Sites[site].H + .54*plate - 31
	mountains := raw * (max(0, source+52)*1.51 + bare*.873 + 72.3)
	apron := drop + mountains + wear
	lip := back * (.67 + .33*buttress)
	basin := -44 + max(-40, min(69, source+29))*.603 + fine*24 + 6*cut + wear
	broken := max(0, .52+.34*region+.31*coast+.089*small+.079*edge)
	caldera := apron + crescent*lip*(102+391*broken+86*cut+16*edge+26*fine)
	shelf := basin + lake*(.656+coastBlend(lake/1240)*.33)
	height := min(caldera, shelf) - (max(0, 81-math.Abs(caldera-shelf))*max(0, 81-math.Abs(caldera-shelf)))/324
	// A sinuous young flow takes the low side of the rift. The flank
	// furthest from the opening has a wider, partly collapsed levee.
	feed := across - 107*bend - 98*coast - 69*small - 23*cut - 11*fine - 4*high
	lobe := math.Abs(feed) - 54 - 37*small - 17*fine - 8*edge
	levee := 1 - coastBlend((math.Abs(lobe-33)-9)/53)
	margins := max(0, lobe)
	side := coastBlend((feed + 183) / 696)
	add := 29*levee + margins*(.304+.335*side+.16*coastBlend(margins/713))
	bed := -24 + 11*fine + 8*cut + 4.8*edge + 2.9*high + 1.4*grain
	ends := max(0, 771-along, along-3811)
	flow := bed + add + ends*.547 + 54*coastBlend(margins/288)
	height = min(height, flow) - (max(0, 64-math.Abs(height-flow))*max(0, 64-math.Abs(height-flow)))/256
	// Half-buried clinker islands extend from one bank into the melt.
	// Their broad roots merge into the floor below the liquid surface.
	front := along - 1556 - 147*region
	crack := across + 148 + front*.62 + 16*fine + 7*high + 26*cut
	left := 67 + 47*cut + 22*small + 6*edge + 6*grain - math.Sqrt(front*front*.263+crack*crack*.822)
	rib := along - 2114 + 81*coast
	notch := across - 132 - rib*.38 + 31*cut + 17*fine + 6*high
	right := 88 + 31*cut + 16*edge + 14*fine + 3.7*grain - math.Sqrt(rib*rib*.117+notch*notch*.307)
	height = max(height, left, right)
	// Two spatter rims. The younger one has a low margin facing the
	// breached wall. The broader cone is open toward the lava lake.
	x := along - 1342 + 93*small + 26*fine
	y := across + 986 + 114*coast + 23*cut + 6*high
	r := math.Sqrt(.68*x*x+y*y) + 16*small + 13*cut + 3.1*edge
	cinder := 528 + 78*coast + 46*small + 17*fine + wear - .532*max(0, r-129) - .213*max(y, 0) - .935*max(0, 166-r)
	u := along - 2690 + 63*small + 27*cut
	v := across - 751 - 83*region + 31*fine + 5*high
	radius := math.Sqrt(u*u*.861+v*v) + 18*cut + 9*edge
	cone := 532 + 123*region + 37*small + 13*cut + wear - .761*max(0, radius-156) - 1.38*max(0, 166-radius) - .269*max(-v, 0)
	mound := max(cinder, cone)
	height = max(height, mound) + (max(0, 94-math.Abs(height-mound))*max(0, 94-math.Abs(height-mound)))/376
	// Lamination in the steep sides and small slump blocks in the scree.
	seam := (height + 13*coast + 9*cut + 3*edge) / 55
	seamU := seam - math.Floor(seam)
	height += coastBlend((height-38)/284) * ((coastBlend((seamU-.22)/.5)-seamU)*14.7 + 4.37*edge + 6.31*high)
	amount := coastBlend((d-373)/449) * (1 - coastBlend((d-7494)/3791))
	vent := inciseValley(c.valleys[site], height, e, n, c.Sites[site].H, coast, small, fine, high, grain, cut, edge, 9*bench*.031)
	clinker := coastBlend((vent+6)/52) * (1 - coastBlend((vent-156)/420))
	fold := math.Abs(jointPlane(seed+1616, along*.041+cut*.62, across*.038+fine*.39))
	rubble := clinker * (6.64*(fold-.37) + 3.42*edge + 2.13*grain)
	return mixHeight(old, vent+rubble, amount)
}
