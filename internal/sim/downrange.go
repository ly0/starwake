package sim

import (
	"math"
)

// All distances below are metres, angles are radians. The reference
// ellipsoid is the catalogued sphere. East, north and the normal form
// the local flight frame. Great circles remain continuous at both poles.
const (
	floatOrbit       = 240000.
	deckRise         = 4.4
	footHeight       = 2.071 * 3.2
	padRadius        = 37.
	desertBasinStart = 117.
)

type globePoint [2]float64 // latitude, longitude

func (c globePoint) good() bool {
	return math.Abs(c[0]) <= math.Pi*.5 && math.Abs(c[1]) <= math.Pi
}
func (c globePoint) basis() (east, north, normal axis3) {
	s, k := math.Sincos(c[0])
	u, v := math.Sincos(c[1])
	return axis3{v, 0, -u}, axis3{-s * u, k, -s * v}, axis3{k * u, s, k * v}
}
func (c globePoint) up() axis3 { _, _, u := c.basis(); return u }
func groundAt(n axis3) globePoint {
	return globePoint{math.Atan2(n.y, math.Hypot(n.x, n.z)), math.Atan2(n.x, n.z)}
}
func (c globePoint) offsetMeters(e, n, r float64) globePoint {
	d := math.Hypot(e, n)
	if d < 1e-9 {
		return c
	}
	east, north, up := c.basis()
	sn, cs := math.Sincos(d / r)
	return groundAt(up.mul(cs).add(east.mul(sn * e / d)).add(north.mul(sn * n / d)))
}
func (c globePoint) fix(q globePoint, radius float64) (distance, bearing float64) {
	e, n, h := c.basis()
	v := q.up()
	east, north := v.dot(e), v.dot(n)
	return radius * math.Atan2(math.Hypot(east, north), h.dot(v)), math.Atan2(east, north)
}

// IDs 0–2 are the local ports, 3–7 the instruments and 8–12 the
// geological field stations. Fauna use a moving, time-dependent fix.
type fieldPoint struct {
	At globePoint `json:"at"`
	H  float64    `json:"h"`
}
type descentChart struct {
	Monuments []*monumentFrame  `json:"monuments,omitempty"`
	Terminal  *terminalFrame    `json:"terminal,omitempty"`
	Buildings []surfaceBuilding `json:"buildings,omitempty"`
	parcels   *surfaceDistrict
	Ports     *landingPermit `json:"ports,omitempty"`
	Sector    int            `json:"sector"`
	Way       int            `json:"way"`
	Realm     int            `json:"realm"`
	Body      int            `json:"body"`
	Terrain   int            `json:"terrain"`
	Seed      uint32         `json:"seed"`
	Radius    float64        `json:"radius"`
	Gravity   float64        `json:"gravity"`
	Air       float64        `json:"air"`
	Start     float64        `json:"start"`
	Home      globePoint     `json:"home"`
	Sun       globePoint     `json:"sun"`
	Sites     [3]fieldPoint  `json:"sites"`
	Signals   [5]fieldPoint  `json:"signals"`
	Samples   [5]fieldPoint  `json:"samples"`
	Name      string         `json:"name"`
	Moon      bool           `json:"moon"`
	Broken    bool           `json:"broken"`
	Streams   []riverRoute   `json:"streams,omitempty"`
	Spring    *springRun     `json:"spring,omitempty"`
	channels  [3]*riverBed
	valleys   [3][]surveyArm
	// Geometry caches live only on the server. The renderer makes the
	// same arrays when it receives the chart.
	pads  [3]axis3
	cores [5]axis3
}

func (c *descentChart) solid() bool {
	return !c.Broken && c.Terrain >= 0 && c.Terrain != 1 && c.Terrain != 6
}
func (c *descentChart) liquid() bool       { return c.Terrain == 0 || c.Terrain == 2 || c.Terrain == 7 }
func (c *descentChart) seed(i int) float64 { return float64(riftMix(int(c.Seed), i)) / 4294967296 }
func airChart(b skyBody) *descentChart {
	if b.Index == 0 {
		return nil
	}
	// Survey coordinates in the map are X east, Y south, Z up.
	radial := b.position().sub(b.Center)
	light := b.Center.mul(-1)
	c := &descentChart{
		Sector: hostStar(b.Realm), Way: b.orbit(), Realm: b.Realm, Body: b.Index, Terrain: b.Terrain,
		Seed: riftMix(b.Realm, b.Index+99231), Radius: b.Radius * 1000, Name: b.name(),
		Home: groundAt(axis3{radial.x, radial.z, radial.y}), Sun: groundAt(axis3{light.x, light.z, light.y}),
		Start: (radial.length() - b.Radius) * 1000, Moon: b.Moon > 0,
		Broken: b.Realm >= SectorCount && b.Moon == 0 && climate(b.Realm, b.Planet) == 9,
	}
	c.Gravity = math.Min(22, math.Max(.38, 9.81*((.76+.43*c.seed(9))*b.Radius/6371)))
	c.Air = [...]float64{.96, 2.4, .52, .22, .0, .48, 2.85, 1.02}[b.Terrain] * (.82 + .27*c.seed(14))
	if c.Broken {
		c.Air = 0
	}
	// Three separated charted districts, not three copies at one latitude.
	// Keep each of the starting survey sites in daylight.
	turn := c.seed(5) * 2 * math.Pi
	for i := range c.Sites {
		d := [3]float64{0, .18, .34}[i] * c.Radius
		a := turn + float64(i)*2.26
		pos := c.Home.offsetMeters(d*math.Sin(a), d*math.Cos(a), c.Radius)
		c.pads[i] = pos.up().mul(c.Radius)
		c.Sites[i] = fieldPoint{pos, []float64{62, 158, 278}[i] + math.Floor(74*c.seed(101+i))}
	}
	for i := range c.Signals {
		j := [5]int{0, 1, 2, 1, 2}[i]
		a := turn + float64(i)*1.2
		d := []float64{0, 0, 0, .21, .16}[i] * c.Radius
		c.Signals[i] = fieldPoint{c.Sites[j].At.offsetMeters(d*math.Sin(a), d*math.Cos(a), c.Radius), floatOrbit}
		// The first outcrop lies within walking distance of the apron.
		d = []float64{385, 1170, 2360, 3660, 5190}[i]
		a = turn + float64(i)*2.763
		pos := c.Sites[j].At.offsetMeters(d*math.Sin(a), d*math.Cos(a), c.Radius)
		c.cores[i] = pos.up().mul(c.Radius)
		c.Samples[i] = fieldPoint{pos, 22 + math.Floor(198*c.seed(201+i))}
	}
	c.Samples[0].H = c.Sites[0].H + 18
	if c.Terrain == 3 || c.Terrain == 2 || c.Terrain == 4 {
		c.surveyValleys()
	}
	return c
}

func coastBlend(x float64) float64 {
	t := math.Max(0, math.Min(1, x))
	return t * t * (3 - 2*t)
}
func mixHeight(a, b, u float64) float64 { return a + (b-a)*u }
func plateRandom(k uint32) float64 {
	k ^= k >> 16
	k *= 0x7feb352d
	k ^= k >> 15
	k *= 0x846ca68b
	k ^= k >> 16
	return float64(k)/2147483648 - 1
}

// A continuous noise volume evaluated on the sphere, including across
// the antimeridian. Match the unsigned 32-bit lattice in crust.js.
func basalt(seed uint32, v axis3, span float64) float64 {
	x, y, z := v.x/span, v.y/span, v.z/span
	a, b, d := math.Floor(x), math.Floor(y), math.Floor(z)
	const X uint32 = 0x9e3779b9
	const Y uint32 = 0x68e31da4
	const Z uint32 = 0x85ebca6b
	k := seed + uint32(int(a))*X + uint32(int(b))*Y + uint32(int(d))*Z
	u, w, t := coastBlend(x-a), coastBlend(y-b), coastBlend(z-d)
	band := func(i uint32) float64 {
		l := mixHeight(plateRandom(i), plateRandom(i+X), u)
		h := mixHeight(plateRandom(i+Y), plateRandom(i+Y+X), u)
		return mixHeight(l, h, w)
	}
	return mixHeight(band(k), band(k+Z), t)
}

// Impact bowls are cuts through a sparse 3-D field. Each depression
// and its raised ejecta rim fit entirely inside the generating cell.
// No longitude seam, no latitude stretching near a pole.
func impactRim(s uint32, p axis3, scale float64) float64 {
	v := p.mul(1 / scale)
	a, b, d := math.Floor(v.x), math.Floor(v.y), math.Floor(v.z)
	k := s + uint32(int(a))*0x9e3779b9 + uint32(int(b))*0x68e31da4 + uint32(int(d))*0x85ebca6b
	dx, dy, dz := v.x-a-.5-.1*plateRandom(k), v.y-b-.5-.1*plateRandom(k+1), v.z-d-.5-.1*plateRandom(k+2)
	r := .312 + .081*plateRandom(k+3)
	t := (dx*dx + dy*dy + dz*dz) / (r * r)
	if t >= 1 {
		return 0
	}
	return scale * r * (.132*coastBlend((t-.39)/.27) - .132*coastBlend((t-.66)/.34) - .41*(1-coastBlend((t-.075)/.55)))
}
func (c *descentChart) rock(p axis3) float64 {
	s := c.Seed
	plate := basalt(s+82, p, c.Radius*.229) + .47*basalt(s+83, p, c.Radius*.061)
	base := basalt(s, p, 27940)
	hill := basalt(s+1, p, 4160)
	ridge := 1 - math.Abs(basalt(s+2, p, 1780))
	cliff := ridge * ridge
	ledge := basalt(s+3, p, 582)
	fine := basalt(s+4, p, 131)*9.6 + basalt(s+5, p, 37)*1.56 + basalt(s+6, p, 13)*.27
	m := coastBlend(.48 + hill*.97 + .21*base)
	rough := (cliff*494 + ledge*86 + fine) * m
	var h float64
	switch c.Terrain {
	case 0:
		// Submerged shelves break into volcanic arcs and gravel beaches.
		h = -325 + base*394 + hill*365 + rough + fine*.55
	case 2:
		h = 98 + base*197 + hill*215 + rough + fine - 268*coastBlend((ridge-.817)*7.6)
	case 3:
		h = 19 + base*180 + hill*141 + rough*1.97 + fine*.55
		if h < 4 {
			h = 3.1 + h*.006 + fine*.16
		}
	case 4:
		// A terraced crater rim with a depressed floor.
		f := math.Abs(basalt(s+9, p, 4270))
		h = 328 + base*216 + hill*141 + rough*.65 + fine + 151*coastBlend((f-.47)*9) - 234*coastBlend((f-.627)*7)
	case 5:
		q := base*333 + hill*464 + ledge*62
		h = 254 + q*.46 + math.Floor(q/67)*29 + 29*coastBlend((q/67-math.Floor(q/67)-.75)*4) + rough*.47 + fine*.78
	case 7:
		h = 54 + base*327 + hill*242 + rough + fine*.62
	}
	switch c.Terrain {
	case 0:
		h += plate * 887
	case 2:
		h += plate * 337
	case 3:
		h += coastBlend(plate*.9+.074) * 560
	case 4:
		h += impactRim(s+11, p, 5240) + impactRim(s+15, p, 1492) + impactRim(s+17, p, 317)
	case 5:
		h += plate * 367
	case 7:
		h += plate * 983
	}
	return h
}

// Fractured mountain chains, reef basins and lava fissures. The local
// districts are sited in basins; the same faults extend behind the horizon.
func (c *descentChart) faults(h, d float64, p axis3, site int) float64 {
	s := c.Seed
	region := basalt(s+41, p, 1871)
	coast := basalt(s+42, p, 827)
	small := basalt(s+43, p, 365)
	fine := basalt(s+44, p, 123)
	crack := math.Abs(region + .34*coast + .123*small + .033*fine)
	wall := 1 - coastBlend((crack-.018)/.467)
	core := 1 - coastBlend(crack/.195)
	peak := coastBlend((.9 + coast) * .81)
	relief := (.54*wall + .38*core + .07*small + .038*fine) * (.23 + peak*.93)
	rise := coastBlend((d-705)/1378) * (1 - coastBlend((d-7050)/4387))
	if c.Terrain == 0 {
		// A flooded caldera with discontinuous basalt islets and shelves.
		surge := coastBlend((d-348)/229) * (173*small + 69*fine)
		bay := coastBlend((d-348+surge)/503) * (1 - coastBlend((d-1778)/1855))
		basin := -54 + 52*coast + 32*small + 14*fine
		h = mixHeight(h, basin, bay)
		h -= coastBlend((d-1413)/727) * (1 - coastBlend((d-4529)/3932)) * 93
	} else if c.Terrain == 7 {
		h += rise * (small*147 + fine*40 - 157)
	} else if c.Terrain == 5 {
		h -= coastBlend((d-desertBasinStart)/638) * (1 - coastBlend((d-2245)/1463)) * 74
		rise *= .35 + .84*coastBlend((wall-.33)/.2)
	}
	scale := [8]float64{971, 0, 1270, 1270, 620, 923, 0, 1577}[c.Terrain]
	elevation := h + scale*rise*relief
	if c.Terrain == 7 || c.Terrain == 0 {
		elevation = c.highlands(p, site, elevation, d, rise, region, coast, small, fine)
	} else if c.Terrain == 3 {
		elevation = c.icefall(p, site, elevation, d, region, coast, small, fine)
	} else if c.Terrain == 4 {
		elevation = c.impact(p, site, elevation, d, region, coast, small, fine)
	} else if c.Terrain == 2 {
		elevation = c.volcano(p, site, elevation, d, region, coast, small, fine)
	} else if c.Terrain == 5 {
		elevation = c.basin(p, site, elevation, d, region, coast, small, fine)
	}
	return min(2690., elevation)
}
func (c *descentChart) baseRelief(p axis3) float64 {
	h := c.rock(p)
	for i, v := range c.pads {
		delta := p.sub(v)
		sq := delta.dot(delta)
		if sq > 11500*11500 {
			continue
		}
		d := math.Sqrt(sq)
		around := c.Sites[i].H
		if d > 2650 {
			h = c.faults(h, d, p, i)
			continue
		}
		if c.Terrain == 0 {
			// Bring a reef to the waterline next to the island, leaving
			// an uninterrupted shelf around the landing strip.
			h = mixHeight(h, -95+min(51., h*.32), 1-coastBlend((d-1320)/1330))
		}
		corrugation := basalt(c.Seed+21, p, 333)*84 + basalt(c.Seed+22, p, 73)*9
		h = mixHeight(h, around+corrugation*coastBlend((d-122)/374), 1-coastBlend((d-209)/1190))
		h = mixHeight(h, around, 1-coastBlend((d-104)/106))
		if c.Terrain == 0 && d > 162 && d < 819 {
			plate := basalt(c.Seed+2171, p, 239)
			branch := basalt(c.Seed+2172, p, 108)
			vein := basalt(c.Seed+2173, p, 47)
			rib := 1 - coastBlend(math.Abs(plate+.23*branch+.078*vein)/.418)
			spur := basalt(c.Seed+2174, p, 341)
			crest := coastBlend((d-162)/208) * (1 - coastBlend((d-407)/412))
			h += crest * (rib*(66+37*spur) + 47*branch + 22*vein + 123*spur - 9)
		}
		// On dry worlds the basin already slopes away at 117 m. Waiting
		// for the island shoreline cuts a circular cliff into that slope.
		if d > 348 || (c.Terrain == 5 && d > desertBasinStart) {
			h = c.faults(h, d, p, i)
		}
	}
	for i, v := range c.cores {
		delta := p.sub(v)
		sq := delta.dot(delta)
		if sq > 485*485 {
			continue
		}
		d := math.Sqrt(sq)
		span := 454.
		if i == 0 {
			span = 196
		}
		// Preserve the level coring apron and taper the erosion completely
		// before the outer boundary, including on the steep inland shore.
		bench := c.Samples[i].H
		w := (d - 31) / span
		if c.Terrain == 0 && i > 0 && w > 0 {
			t := coastBlend(w) * (1 - coastBlend(w))
			point := basalt(c.Seed+2157, p, 175)
			rib := basalt(c.Seed+2158, p, 63)
			cut := basalt(c.Seed+2159, p, 24)
			reach := 1 - coastBlend((math.Abs(h-bench)-94)/181)
			w += t * (1.14*point + .61*rib + .219*cut) * reach
			h += t * (46*point + 66*rib + 24*cut)
		}
		h = mixHeight(h, bench, 1-coastBlend(w))
	}
	// A graded survey track connects the first coring rig to the port.
	// Keep the line of sight clear, even from the parked vehicle.
	if delta := p.sub(c.pads[0]); delta.dot(delta) < 550*550 {
		line := c.cores[0].sub(c.pads[0])
		u := max(0., min(1., delta.dot(line)/line.dot(line)))
		if d := delta.sub(line.mul(u)).length(); d < 112 {
			h = mixHeight(h, c.Sites[0].H+18*coastBlend((u-.33)/.55), 1-coastBlend((d-16)/96))
		}
	}
	return h
}

func (c *descentChart) floor(pos globePoint) (terrain, level float64, site int) {
	p := pos.up().mul(c.Radius)
	h, water := c.reliefWater(p)
	level = h
	if c.liquid() {
		level = math.Max(water, h)
	}
	site = -1
	for i, v := range c.pads {
		d := p.sub(v)
		if c.station(i) && d.dot(d) <= padRadius*padRadius {
			return h, c.Sites[i].H + deckRise, i
		}
	}
	return h, level, site
}
