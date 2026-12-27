package sim

import "math"

// The surface collar is a single installation. Gantries, stay bundles
// and the passages between pylons live in the same A-01 local frame as
// the piers. None of these positions depend on the viewer's camera.
func (f *terminalFrame) dockworks() {
	link := func(kind string, a, b axis3, depth, width float64) {
		v := b.sub(a)
		mid := a.add(b).mul(.5)
		f.add(kind, mid.x, mid.y, mid.z, v.length(), depth, width,
			math.Atan2(-v.z, v.x), math.Atan2(v.y, math.Hypot(v.x, v.z)))
	}
	pier := func(kind string, x, z, w, d, y, a float64) {
		bottom := -2400 - f.Datum
		f.add(kind, x, (bottom+y)*.5, z, w, y-bottom, d, a, 0)
	}
	// A rail deck hanging off the near transfer piers. Its undercroft
	// leaves both the low water approach and the turn to the kiln open.
	for _, s := range []float64{-1, 1} {
		pier("abutment", s*518, -1503, 242, 232, 476, 0)
		pier("abutment", s*440, -2060, 236, 272, 557, 0)
		link("trunk", axis3{s * 500, 238, -1454}, axis3{s * 426, 403, -2087}, 101, 158)
		link("rack", axis3{s * 490, 426, -1480}, axis3{s * 445, 519, -2070}, 69, 93)
		link("trunk", axis3{s * 425, 444, -2030}, axis3{s * 654, 679, -2555}, 116, 139)
		link("stays", axis3{s * 926, 753, -1470}, axis3{s * 532, 474, -1470}, 21, 58)
		link("stays", axis3{s * 940, 819, -1540}, axis3{s * 302, 463, -1540}, 20, 42)
		// Transfers visible through the far arch, including a low cut for
		// incoming aircraft. The distant masts carry the return conveyors.
		pier("abutment", s*738, -5020, 261, 317, 634, 0)
		link("rack", axis3{s * 699, 460, -4988}, axis3{s * 833, 333, -3957}, 74, 103)
		link("trunk", axis3{s * 738, 527, -5050}, axis3{s * 1272, 843, -6005}, 126, 157)
		pier("gantry", s*1310, -6135, 389, 488, 1135, 0)
		link("stays", axis3{s * 1310, 1114, -6041}, axis3{s * 641, 702, -5090}, 19, 46)
		link("rack", axis3{s * 1344, 996, -6130}, axis3{s * 1870, 1505, -7583}, 87, 76)
		link("rack", axis3{s * 1170, 196, -1640}, axis3{s * 1787, 354, -2332}, 83, 78)
		link("stays", axis3{s * 1450, 1080, -5023}, axis3{s * 416, 632, -5023}, 20, 54)
		link("stays", axis3{s * 1493, 1011, -5023}, axis3{s * 960, 646, -5023}, 27, 45)
	}
	link("trunk", axis3{-441, 542, -2078}, axis3{454, 525, -2078}, 108, 218)
	link("rack", axis3{-419, 464, -1911}, axis3{419, 447, -1911}, 48, 58)
	link("rack", axis3{-1324, 847, -6093}, axis3{1324, 1127, -6093}, 170, 168)
	// Eight pylons on individual caissons carry a 9.3 km suspended
	// marshalling loop. The primary cables splay toward separate shoes;
	// keep the low central axes and the vertical approach to A-01 clear.
	at := func(a, r, y float64) axis3 { return axis3{math.Sin(a) * r, y, math.Cos(a)*r - 3260} }
	const radius = 4650.
	for i := range 24 {
		a := (float64(i) + .5) * math.Pi / 12
		b := a + math.Pi/12
		link("rimway", at(a, radius, 4610), at(b, radius, 4610), 297, 478)
		if i%3 != 1 {
			continue
		}
		x := at(a, radius, 0)
		peak := 4800. + float64((i*16)%7)*61
		pier("anchor", x.x, x.z, 805, 740, peak, a)
		// The rim is braced to the head above the highest low-level turn.
		link("stays", at(a, 72, 6870), at(a, radius-90, 4781), 57, 122)
		for _, s := range []float64{-1, 1} {
			link("hanger", at(a, radius, 3096), at(a+s*.225, radius, 4530), 124, 140)
			link("stays", at(a, radius, peak-100), at(a+s*math.Pi/12, radius, 4649), 25, 59)
		}
		// Two levels of radial transfer. Leave the mouths between the
		// bell and the crown clear. The upper stays fan apart at the rim,
		// the lower decks meet at the anchor's inspection shoulder.
		side := 1.
		if i%2 == 1 {
			side = -1
		}
		foot := at(a, 767, 1075)
		// Fan the two heat recovery galleries around the kiln outlets,
		// including the low return cable beneath each gallery.
		bend := .049
		if i == 4 || i == 19 {
			bend = .278
		}
		knee := at(a+bend*side, 2565, 1253+float64(i%5)*77)
		track := at(a, radius, 1931+float64(i%4)*97)
		if i != 1 && i != 22 {
			link("ribbon", foot, knee, 102, 176)
			link("ribbon", knee, track, 83, 123)
			link("stays", knee, at(a, radius, 2676), 32, 47)
			link("stays", at(a, 840, 1065), at(a+bend*side, 2608, knee.y-64), 26, 52)
		}
		link("stays", at(a-.046, 693, 2094), at(a-.137, radius, 4510), 32, 73)
		if i != 10 {
			link("stays", at(a+.046, 693, 2094), at(a+.137, radius, 4510), 32, 73)
		}
		link("cablecar", at(a, 692, 2076), at(a, radius, 3996), 81, 114)
		if i >= 13 {
			link("stays", at(a, 312, 3348), at(a, radius, 4758), 38, 105)
		}
		// Two widely spaced outriggers carry the industrial district behind
		// the inbound lane. Alternate the load and the height of its arms.
		if x.z < -6100 || math.Abs(x.x) > 3900 {
			p := at(a, radius+1710, 0)
			pier("gantry", p.x, p.z, 740, 672, 1625+float64(i%4)*381, a)
			link("trunk", at(a, radius, 1781), at(a, radius+1680, 975), 225, 320)
			link("rack", at(a, radius+1740, 1260), at(a+math.Pi/4, radius, 1204), 118, 181)
		}
	}
	// Shallow barges and clockwork vaults lie on the quays. Keep the
	// straight channel and its perpendicular escape line open. The
	// abeam rail yards stay clear of the surveyed factory plots at A-01.
	for _, s := range []float64{-1, 1} {
		high, low := 0., 1.
		if s > 0 {
			high, low = low, high
		}
		pier("dock", s*(1454+264*low), -953, 872, 632, 129+high*112, -s*.065)
		pier("dock", s*938, -1961, 601, 386, 137+86*low, -s*.138)
		pier("dock", s*1277, -2608, 571, 608, 133+high*42, s*.087)
		pier("dock", s*1825, -3615, 966, 1422, 157-high*42, s*.055)
		pier("dock", s*2650, -2895, 871, 1763, 152+low*26, -s*.027)
		pier("dock", s*2757, -4630, 1180, 1441, 235+high*85, s*.095)
		pier("dock", s*1951, -5525, 1498, 737, 155+high*256, -s*.18)
		pier("dock", s*1271, -4700, 1202, 427, 174+low*138, -s*.173)
		pier("dock", s*897, -5517, 619, 676, 206+low*63, -s*.162)
		pier("dock", s*2250, -6467, 1787, 1238, 235+high*138, -s*.085)
		pier("dock", s*2370, -7963, 1923, 1533, 235+low*195, -s*.127)
		link("rack", axis3{s * 1550, 957, -5088}, axis3{s * 1980, 325, -6620}, 68, 117)
		link("trunk", axis3{s * 1838, 842, -2677}, axis3{s * 2422, 695, -4312}, 86, 172)
		pier("gantry", s*2424, -4389, 361, 383, 740+s*46, s*.116)
		link("stays", axis3{s * 1844, 1172, -2772}, axis3{s * 2332, 703, -4145}, 23, 57)
		link("rack", axis3{s * 956, 657, -1619}, axis3{s * 1759, 744, -2420}, 62, 131)
	}
	pier("dock", -1083, -8801, 2090, 924, 312, .14)
	pier("dock", 1063, -9074, 2074, 1261, 399, -.039)
	// The far processing stack continues past the final span. It has a
	// different rhythm from the radial cables, like a city behind the bay.
	for i := range 7 {
		x := float64(i-3) * 1160
		z := -9140 - math.Abs(x)*.263
		height := 1430. + float64((i*11+5)%7)*239
		pier("digestor", x, z, 684, 790, height, .17)
		if i > 0 {
			link("trunk", axis3{x - 1160, 706, -9140 - math.Abs(x-1160)*.263}, axis3{x, 706, z}, 193, 268)
		}
	}
}
