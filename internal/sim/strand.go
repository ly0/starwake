package sim

import (
	_ "embed"
	"math"
)

// CIRES, NOAA NCEI CUDEM 1/9 arc-second, doi:10.25921/ds9v-ky35.
// See tools/pali.mjs for the tile and scanline window.
//
//go:embed pali.bin
var paliTile string
var coastalHeights = readRelief(paliTile)

// The shore and its submarine terrace come from the same survey.
// Keep the three approaches in one local east/north chart. Each headland
// faces its own strait; the old island, stream and port remain at the core.
func strand(seed uint32, site int, e, n, d, home, region, coast, small, fine, high, grain float64) float64 {
	turn := float64(int(seed>>9&31)+6*site+27) * .19634954084936207
	along := e*math.Sin(turn) + n*math.Cos(turn)
	side := e*math.Cos(turn) - n*math.Sin(turn)
	dx := [3]float64{334, 392, 432}[site] + (float64(seed&15)-7)*1.11
	dy := [3]float64{352, 321, 277}[site] + (float64(seed>>14&15)-7)*1.6
	plait := jointPlane(seed+2147, .00297*along-.00191*side, .00338*side)
	crack := jointPlane(seed+2148, .0083*along+.0031*side, .0123*side-.00134*along)
	fault := jointPlane(seed+2149, .0203*along, .0219*side)
	breakline := .85*plait + .19*crack + .077*fault
	head := along + .45*side + 111*coast + 57*small
	water := -max(5.2, 38.+region*37.+coast*21.+small*6.) - coastBlend((d-2304)/2876)*192
	// Shoals on the seaward side of the bay. The reef never entirely
	// closes: one passage cuts across the bank, another along its axis.
	oval := d + .127*side + .37*along + 121*coast + 63*small + 18*fine + 11*plait
	run := math.Abs(oval - 1731 - 119*region)
	reach := 1. - coastBlend((run-41)/384)
	crown := 1. - coastBlend((run-12)/86)
	opening := coastBlend((math.Abs(side+204+84*small)-52)/196) * coastBlend((math.Abs(head+653+98*small)-57)/155)
	shelf := 1. - coastBlend((oval-1623)/566)
	lagoon := -13.9 + 5.71*plait + 3.7*small + 4.2*fine
	trench := mixHeight(water, lagoon, shelf)
	gap := 3.86*small + 1.78*fine + 2.91*plait + 1.62*high + .463*grain + .847*crack
	reef := mixHeight(trench, -6.71+gap+4.69*crown, reach*opening)
	fwd := along*.066 + region*5.71 + small*1.62 + breakline*.573
	arc := side*.066 + coast*6.11 + fine*.96 + crack*.16
	x := dx + .546*fwd + .838*arc
	y := dy + .838*fwd - .546*arc
	ledge := coastalHeights.at(x, y)
	dry := coastBlend((ledge + 4) / 73)
	seam := coastBlend((x-169)/99) * coastBlend((y-195)/91) * (1. - coastBlend((x-697)/76))
	cape := seam * coastBlend((along-173+347*coast+48*small)/791) * (1. - coastBlend((math.Abs(side)-2079-461*region)/1781))
	spine := coastBlend((math.Abs(plait+.29*crack) - .048) / .48)
	flutes := 7.13*crack + 7.81*plait + 17.*(spine-.824) + 4.63*high + 2.16*grain
	bed := ledge + dry*(small*18.4+fine*12.86+flutes) + .39*gap
	main := mixHeight(reef, bed, cape)
	// Two coastal stacks, cut from separate folds of the same heights.
	sx := side + 1583 + 188*coast
	sy := along + 1028 + 312*region
	bay := sx + .471*sy + 219*small + 89*fine + 42*plait + 9*crack
	point := math.Sqrt(bay*bay+.318*sy*sy) + 91*region + 18*high
	west := 1. - coastBlend((point-137)/713)
	tx := side - 2783 - 217*coast
	ty := along + 1267 - 286*small
	spur := ty - .241*tx + 316*small + 71*fine + 85*plait + 23*crack
	toe := math.Sqrt(.329*tx*tx+spur*spur) + 191*region + 21*high
	east := 1. - coastBlend((toe-256)/1024)
	wave := coastalHeights.at(514+.185*sx+8.2*small, 524-.149*sy+4.7*fine)
	rift := coastalHeights.at(312+.113*tx+7*region, 577+.162*ty+4.9*plait)
	// Break up the ridge itself, including where a spur meets the sea.
	ribs := math.Abs(bay + 94*plait + 21*crack - .166*sy)
	notch := math.Abs(spur + 173*plait - 46*crack + .342*tx)
	gouge := 19.1*crack + 33.*plait + 9.18*fault + flutes
	reefTop := .308*wave + gouge - 91. - .221*ribs + 81.*(1.-coastBlend(ribs/95))
	headland := mixHeight(main, reefTop, west)
	pillar := .539*rift + gouge - 103. - .258*notch + 107.*(1.-coastBlend(notch/194))
	silhouette := mixHeight(headland, pillar, east)
	coastHeight := fluting(seed, e, n, silhouette, .573+spine*.31, high, grain, ledge)
	blend := coastBlend((d-741)/628) * (1. - coastBlend((d-6816)/4548))
	// Two intersecting lava dikes run out from the old caldera.
	// They taper at the waterline and leave the base and its track clear.
	rim := side + .57*along - 139*small - 38*plait - 21*fine - 8*crack
	eastWall := along - .263*side + 73.*small + 47*plait + 12*crack
	sill := 1. - coastBlend((math.Abs(rim)-13)/221)
	notchWall := 1. - coastBlend((math.Abs(eastWall)-5)/148)
	dike := sill*(117.+43*small) + notchWall*79. + 55*plait + 42*fine + 15.*crack + 5.8*fault + 9.1*high
	core := coastBlend((d-370)/178) * (1. - coastBlend((d-683)/528))
	return mixHeight(home+core*dike, coastHeight, blend)
}
