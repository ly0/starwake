package sim

import "math"

// Only this small comparable signature changes on the clearance refresh.
// Visitors receive structural envelopes and operating states, never the
// owner's production figures, private orders or coordinates of vacant lots.
type monumentStates [9]uint8

const (
	ruinSite = iota
	buildSite
	idleSite
	liveSite
)

func (v *monumentStates) add(area int, m *surfaceWorks, on bool, now int64) {
	for j, p := range m.Projects {
		if p.Kind == 0 {
			continue
		}
		state := idleSite
		if p.Ready > now {
			state = buildSite
		} else if on {
			state = liveSite
		}
		v[area*3+j] = uint8(state*4 + p.Kind)
	}
}

type monumentFrame struct {
	Index   int        `json:"index"` // one based; zero denotes the original terminal
	Name    string     `json:"name"`
	At      globePoint `json:"at"`
	Kind    int        `json:"kind"`
	Entry   fieldPoint `json:"entry"`
	Stage   int        `json:"stage"`
	Ancient bool       `json:"ancient,omitempty"`
	terminalFrame
}

func (c *descentChart) monument(index int) *monumentFrame {
	for _, m := range c.Monuments {
		if m.Index == index {
			return m
		}
	}
	return nil
}

func (c *descentChart) monuments(states monumentStates, school bool) []*monumentFrame {
	if !c.solid() || !school && (c.Moon || shattered(c.Realm)) {
		return nil
	}
	var out []*monumentFrame
	for i, code := range states {
		plot := c.monumentPlot(i)
		kind, stage := int(code%4), int(code/4)
		if school {
			kind, stage = [...]int{1, 2, 3, 2, 1, 3, 1, 2, 3}[i], liveSite
		} else if kind == 0 {
			kind = plot.Ruin
		}
		if kind == 0 {
			continue
		}
		if old := c.monument(i + 1); old != nil && old.Kind == kind {
			m := *old
			m.Stage = stage
			out = append(out, &m)
			continue
		}
		// Positive local Z leads back to the district, even near a pole.
		_, back := plot.At.fix(c.Sites[i/3].At, c.Radius)
		az := wrapped(back + math.Pi)
		e, n, up := plot.At.basis()
		s, k := math.Sincos(az)
		f := terminalFrame{outwork: true, Bearing: az, origin: up.mul(c.Radius), up: up, right: e.mul(k).sub(n.mul(s)), aft: e.mul(-s).sub(n.mul(k))}
		// Raise the walkways above local ridges. Piers are sunk into the
		// unmodified bed at each support and also work at sea, over ice or lava.
		// A ridge just outside a low opening may force a steep descent.
		// Reserve the inbound and outbound slopes as well as the bore.
		level := 0.
		for z := -4600.; z <= 5400; z += 200 {
			ramp := max(0., math.Abs(z)-2200) * .374
			for _, x := range []float64{-240, 0, 240} {
				at, _ := f.world(c, axis3{x: x, z: z})
				_, h, _ := c.floor(at)
				level = max(level, h-ramp)
			}
		}
		f.Datum = math.Ceil(level/10) * 10
		m := &monumentFrame{Index: i + 1, Name: monumentNames[c.Terrain][kind-1], At: plot.At, Kind: kind, Stage: stage, Ancient: plot.Ruin != 0 && !school, terminalFrame: f}
		m.foundations(c)
		m.Entry = m.gate(c)
		out = append(out, m)
	}
	return out
}

// Dimensions in metres. Angular arches use individual members: the gaps
// between galleries, pylons, rings and trestles are real swept airspace.
// Moving cutters reserve only the circular disc swept by their tips.
func (m *monumentFrame) foundations(c *descentChart) {
	f := &m.terminalFrame
	block := func(key string, x, y, z, w, h, d float64) { f.add(key, x, y, z, w, h, d, 0, 0) }
	pier := func(key string, x, z, w, d, top float64) {
		bottom := -f.Datum - 2200
		block(key, x, (top+bottom)/2, z, w, top-bottom, d)
	}
	arch := func(key string, z, y, r, w, depth float64, lo, hi, n int) {
		for j := lo; j < hi; j++ {
			a := (float64(j) + .5) * 2 * math.Pi / float64(n)
			f.add(key, r*math.Sin(a), y+r*math.Cos(a), z, 2*(r+w/2)*math.Tan(math.Pi/float64(n)), w, depth, 0, -a)
		}
	}
	// Vary the handedness and the heights of the installation without
	// changing its flight clearances or the alignment with the pad.
	hand := 1.
	if c.seed(4900+m.Index) < .5 {
		hand = -1
	}
	rise := math.Floor(c.seed(4920+m.Index)*9) * 36
	for _, side := range []float64{-1, 1} {
		a := side * hand
		switch c.Terrain*10 + m.Kind {
		case 1: // stepped tidal sluices, an open passage under the gates
			for j := -1.; j <= 1; j++ {
				z := j * 1040
				pier("caisson", side*862, z, 654, 650, 1250-j*208+rise)
				if side > 0 {
					block("sluice", 0, 821-j*173, z, 1080, 284, 342)
				}
			}
			block("race", side*861, 418, 0, 500, 360, 2780)
			pier("pump", side*1416, 0, 615, 615, 1326+rise)
		case 2: // deep ocean separation columns
			h := 2670 + a*557 + rise
			pier("still", side*1005, 0, 1130, 1130, h)
			for _, z := range []float64{-960, 960} {
				pier("intake", side*1240, z, 535, 535, 1150+370*a)
				block("feed", side*1018, 800+289*a, z*.54, 394, 225, 956)
			}
			if side > 0 {
				block("crossing", 0, 1020, 0, 1160, 202, 297)
				block("bundles", 0, 1930, 0, 1440, 123, 210)
			}
		case 3: // Four hydroelectric caissons carry an elevated assembly dock.
			for _, z := range []float64{-1280, -430, 430, 1280} {
				pier("wellhead", side*1103, z, 831, 830, 821)
			}
			block("lockwall", side*1152, 987, 0, 1115, 381, 3598)
			for _, z := range []float64{-1172, 1172} {
				pier("davit", side*1456, z, 314, 334, 1960+rise)
				if side > 0 {
					block("crossing", 0, 1601, z, 2910, 238, 264)
				}
			}
			f.add("impeller", side*678, 536, 0, 749, 223, 749, 0, math.Pi/2)
			block("headrace", side*1305, 1304, -246*a, 526, 445, 849)
			if side > 0 {
				block("pipes", 0, 1134, 0, 1760, 218, 299)
			}
		case 21: // a suspended continuous caster
			for _, z := range []float64{-805, 805} {
				pier("furnaceLeg", side*1220, z, 558, 680, 1900+rise)
				if side > 0 {
					block("hotbridge", 0, 1610, z, 2360, 370, 442)
				}
			}
			block("trunk", side*928, 1505, 0, 575, 456, 1800)
			block("ladle", side*762, 1122, 0, 785, 1030, 785)
			pier("mould", side*762, 0, 827, 847, 233)
			if side > 0 {
				block("pipes", 0, 1410, 0, 1500, 222, 274)
			}
		case 22: // exposed fault, the heat shields splay outwards
			for j := -2.; j <= 2; j++ {
				h := 2890 - math.Abs(j)*626 + rise
				z := j * 537
				pier("mantle", side*927, z, 968, 488, h)
				f.add("radiator", side*(1250+h*.17), h*.55, z, 230, h, 370, 0, -side*.36)
			}
			if side > 0 {
				block("bundles", 0, 764, 0, 1130, 174, 213)
			}
		case 23: // One draught tower and a bank of two auxiliary coolers.
			if a > 0 {
				pier("hyperbola", side*1194, 0, 1530, 1530, 3070+rise)
			} else {
				for _, z := range []float64{-788, 788} {
					pier("hyperbola", side*1038, z, 1108, 1108, 1802+rise-z*.223)
				}
			}
			for _, z := range []float64{-570, 570} {
				if side > 0 {
					block("hotbridge", 0, 897, z, 2140, 312, 201)
				}
			}
			block("supply", side*1550, 624, 0, 365, 412, 2434)
		case 31: // deep cryogenic coring derricks
			for _, z := range []float64{-818, 818} {
				pier("trestle", side*872, z, 458, 455, 2560+rise)
				if side > 0 {
					block("gantry", 0, 1817, z, 2200, 248, 292)
				}
			}
			block("gantry", side*881, 1876, 0, 730, 422, 2002)
			block("auger", side*872, 775, 0, 747, 1800, 747)
			pier("bore", side*872, 0, 972, 972, 199)
		case 32: // condenser galleries
			for j := -3.; j <= 3; j++ {
				x, z := side*(864+math.Abs(j)*70), j*550
				h := 2816 + rise - 438*math.Abs(j)
				pier("icefoot", x, z, 728, 376, 585)
				f.add("gill", x+side*(h-300)*.124, h*.5+200, z, 656, h-180, 237, 0, -side*.234)
				if side > 0 {
					f.add("rib", 420, h*.427, z, 1020, 176, 156, 0, -.51)
					f.add("rib", -420, h*.427, z, 1020, 176, 156, 0, .51)
				}
			}
		case 33: // Magnetic collectors suspended from ice piers.
			for _, z := range []float64{-845, 845} {
				pier("electrode", side*1273, z, 562, 632, 2661+rise+265*a)
				if side > 0 {
					f.add("inductor", 0, 1840, z, 2044, 358, 2044, math.Pi/2, math.Pi/2)
					block("bundles", 0, 1769, z, 2461, 201, 193)
				}
			}
			block("conduit", side*1213, 1211, 0, 305, 414, 2102)
			if side > 0 {
				block("spindle", 0, 1840, 0, 367, 371, 2350)
			}
		case 41: // suspended bucket wheels and transverse conveyor
			f.add("wheel", side*747, 881, 0, 1960, 466, 1960, 0, math.Pi/2)
			pier("crusher", side*747, 0, 650, 1588, 129)
			pier("crawler", side*1320, 0, 676, 1597, 1270)
			block("hopper", side*1330, 1410, 0, 647, 641+rise, 862)
			if side > 0 {
				block("conveyor", 0, 914, 0, 3032, 237, 324)
			}
		case 42: // mass driver coils with an unobstructed, circular bore
			for j := -2.; j <= 2; j++ {
				z := j * 767
				pier("rail", side*911, z, 378, 356, 842)
				if side > 0 {
					arch("coil", z, 825, 737, 259, 278, 0, 20, 20)
				}
			}
			block("bus", side*940, 701, 0, 178, 231, 3390)
		case 43: // Off-axis solar bowls and receiver towers.
			pier("pivot", side*1320, 0, 711, 711, 1873+rise)
			f.add("collectorDish", side*1320, 2030+rise, 0, 1734, 488, 1734, .73*a-1.38, -side*.928)
			for _, z := range []float64{-1225, 1225} {
				pier("cell", side*961, z, 457, 464, 1013+a*152)
			}
			block("conduit", side*1145, 431, 0, 436, 312, 2467)
			if side > 0 {
				block("conveyor", 0, 1306, 0, 2531, 218, 311)
			}
		case 51: // wide dust separators venting downwind
			pier("vane", side*1295, -336, 593, 663, 1718+rise)
			f.add("fan", side*1295, 1208, 207, 1888, 426, 1888, math.Pi/2, math.Pi/2)
			pier("bin", side*1295, -1130, 798, 798, 833)
			if side > 0 {
				block("conveyor", 0, 1208, -342, 2770, 309, 339)
				f.add("fan", 0, 2162, -355, 1490, 300, 1490, math.Pi/2, math.Pi/2)
				block("vane", 0, 1656, -635, 227, 1031, 340)
			}
		case 52: // segmented heliostat reflectors and suspended receiver
			pier("obelisk", side*1024, 0, 544, 712, 2210+rise)
			for _, z := range []float64{-891, 891} {
				pier("mirrorbase", side*1272, z, 385, 385, 560)
				f.add("mirror", side*1338, 701, z, 1900, 232, 1230, 0, side*.51)
			}
			if side > 0 {
				block("bundles", 0, 1691, 0, 2060, 140, 265)
				block("solar", 0, 2081, 0, 1218, 791, 1218)
			}
		case 53: // Three helical wind turbines, each with a clear swept radius.
			if a > 0 {
				pier("windbase", side*1110, 0, 1210, 1210, 616)
				block("helix", side*1110, 1921+rise/2, 0, 1260, 2670+rise, 1260)
			} else {
				for _, z := range []float64{-785, 785} {
					pier("windbase", side*965, z, 997, 997, 616)
					block("helix", side*965, 1535-z*.24, z, 1015, 1900-z*.48, 1015)
				}
				block("conduit", side*981, 383, 0, 471, 245, 1733)
			}
			if side > 0 {
				block("crossing", 0, 984, 0, 2080, 208, 252)
			}
		case 71: // ribbed conservatory and hanging planters
			for j := -2.; j <= 2; j++ {
				z := j * 740
				pier("habitat", side*1011, z, 717, 676, 739)
				if side > 0 {
					arch("vault", z, 621, 1097, 178, 244, -6, 6, 24)
				}
			}
			block("orchard", side*1047, 820, 0, 260, 224, 3308)
		case 73: // Living terraces cast alternating pools of light and shade.
			for _, z := range []float64{-811, 811} {
				h := 1850 + rise + z*a*.795
				pier("bark", side*1050, z, 698, 698, h)
				for j := 0; j < 4; j++ {
					y := h * (.296 + float64(j)*.219)
					w := 1252 + 108*math.Cos(z*a+float64(j)*1.5)
					block("terrace", side*1050, y, z, w, 209, w)
				}
				if side > 0 {
					block("pipes", 0, 788, z, 1889, 129, 183)
				}
			}
			block("conduit", side*1110, 833, 0, 247, 322, 1898)
		case 72: // rain collectors on opposing banks
			for j := -1.; j <= 1; j++ {
				h := 1600 + rise - 392*j + 260*side
				z := j * 1278
				pier("stem", side*972, z, 376, 379, h)
				f.add("leaf", side*1163, h, z, 1900, 304, 1120, 0, side*.32)
			}
			if side > 0 {
				block("crossing", 0, 704, 0, 2028, 176, 334)
			}
		}
	}
}
