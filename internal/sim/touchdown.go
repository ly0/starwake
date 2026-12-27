package sim

import "math"

// A tile is a patch of a latitude ring. The column count shrinks toward
// either pole and wraps at ±π. The same scatter is used by the landing
// radar, flight ceiling and the artist's instanced vegetation/rock field.
const terrainStep = 31.
const flightSpan = 18.5

type solidFeature struct {
	At    globePoint `json:"at"`
	Kind  int        `json:"kind"` // 0 boulder, 1 forest, 2 ice needle, 3 basalt, 4 mineral, 5 tower
	H     float64    `json:"h"`
	Rise  float64    `json:"rise"`
	Width float64    `json:"width"`
	Salt  uint32     `json:"salt"`
}

func (c *descentChart) feature(at globePoint, k uint32) (solidFeature, bool) {
	p := at.up().mul(c.Radius)
	for _, q := range c.pads {
		d := p.sub(q)
		if d.dot(d) < 123*123 {
			return solidFeature{}, false
		}
	}
	for _, q := range c.cores {
		d := p.sub(q)
		if d.dot(d) < 52*52 {
			return solidFeature{}, false
		}
	}
	u := plateRandom(k+2)*.5 + .5
	v := plateRandom(k+3)*.5 + .5
	shape := 0
	rise := 2.1 + 8.6*v*v
	width := rise * .79
	wooded := c.Terrain == 7 || c.Terrain == 0
	var h, water float64
	if wooded {
		h, water = c.reliefWater(p)
		if h >= water-5 && h < water+15 && (h < water+4 || u > .27) {
			if water > 0 && h < water-1.4 {
				return solidFeature{}, false
			}
			if u > .87 {
				return solidFeature{}, false
			}
			if c.Terrain == 0 && water == 0 {
				ledge := basalt(c.Seed+2163, p, 136)
				if u > .27+.54*ledge+.016*h {
					return solidFeature{}, false
				}
			}
			rise = 1.73 + v*v*6.47
			width = rise * (1.48 + .34*plateRandom(k+65))
			return solidFeature{at, 0, h, rise, width, k}, true
		}
		if basalt(c.Seed+28, p, 349) > -.31 && u < .87 {
			shape = 1
			rise = 18 + v*31
			width = 8.8 + 5.1*v
		} else if u > .19 {
			return solidFeature{}, false
		}
	} else if c.Terrain == 4 {
		return c.ejectaBlock(at, p, k, u, v)
	} else if c.Terrain == 3 {
		return c.iceFront(at, p, k, u, v)
	} else if c.Terrain == 2 {
		return c.flowFront(at, p, k, u, v)
	} else if c.Terrain == 5 && u > .918 {
		shape = 3
		rise = 7.8 + v*32
		width = 6.6 + v*4.1
	} else if u > .235 {
		return solidFeature{}, false
	}
	if !wooded {
		h = c.relief(p)
	}
	if c.Terrain == 5 {
		return c.remnant(at, p, k, shape, h, rise, width, u)
	}
	if c.liquid() && h < water+2.5 {
		return solidFeature{}, false
	}
	if shape == 1 && h > 640 {
		return solidFeature{}, false
	}
	if (c.Terrain == 7 || c.Terrain == 0) && shape == 0 && h > 565 && u > .033 {
		return solidFeature{}, false
	}
	if shape == 1 {
		e := c.relief(at.offsetMeters(9, 0, c.Radius).up().mul(c.Radius)) - h
		n := c.relief(at.offsetMeters(0, 9, c.Radius).up().mul(c.Radius)) - h
		slope := e*e + n*n
		limit := 5.3 + v*3.2
		if slope > limit*limit {
			if u > .17 || slope > 231 {
				return solidFeature{}, false
			}
			shape = 0
			rise = 2.1 + 8.6*v*v
			width = rise * .87
		}
	}
	return solidFeature{at, shape, h, rise, width, k}, true
}

// A younger cohort grows along the edges of a stand. These are real
// obstacles for both the landing computer and the flight controller.
func (c *descentChart) companion(f solidFeature) (solidFeature, bool) {
	k := f.Salt
	damp := f.H < 36 || c.streamEdge(f.At, f.H)
	if f.Kind != 1 && !damp {
		return solidFeature{}, false
	}
	score := plateRandom(k + 27)
	limit := .48
	if damp {
		limit = .89
	}
	if score > limit {
		return solidFeature{}, false
	}
	e, n := math.Sincos(math.Pi * plateRandom(k+28))
	d := 15.9 + 3.4*plateRandom(k+29)
	at := f.At.offsetMeters(d*e, d*n, c.Radius)
	p := at.up().mul(c.Radius)
	for _, base := range c.pads {
		if delta := p.sub(base); delta.dot(delta) < 139*139 {
			return solidFeature{}, false
		}
	}
	for _, core := range c.cores {
		if delta := p.sub(core); delta.dot(delta) < 61*61 {
			return solidFeature{}, false
		}
	}
	h, water := c.reliefWater(p)
	if h < water-4.5 || water > 0 && h < water-1.4 || h > 565 {
		return solidFeature{}, false
	}
	b := .5 + .5*plateRandom(k+30)
	salt := (k ^ 0xbb67ae85) * 0x6c8e9cf5
	if h < water+6.8 || h < water+19 && score > .28 {
		rise := 1.25 + b*b*4.7
		return solidFeature{at, 0, h, rise, rise * (1.74 + .39*plateRandom(k+31)), salt}, true
	}
	if math.Abs(h-f.H) > d*.67 {
		return solidFeature{}, false
	}
	grove := basalt(c.Seed+188, p, 87)
	if !damp && grove < -.27 && score > -.45 {
		return solidFeature{}, false
	}
	width := 2.75
	salt >>= 1
	if h < 120 && grove > -.32 || h < 400 && grove > .14 {
		width = 3.75
		salt |= 1 << 31
	}
	return solidFeature{at, 1, h, 5.3 + 12.6*b, width + 3.7*b, salt}, true
}

// Terrain-specific terminals share a footprint, but the crown and
// equipment heights are measured from each station's local datum.
// Keep the survey in step with the roofs in web/yardroads.js.
func concourseRoof(terrain int) float64 {
	switch terrain {
	case 0:
		return 19.75
	case 2:
		return 20.5
	case 3:
		return 17.75
	case 4:
		return 16.75
	case 5:
		return 18.25
	default:
		return 19
	}
}

func (c *descentChart) obstacles(pos globePoint, r float64, visit func(solidFeature)) {
	radius := c.Radius
	center := pos.up().mul(radius)
	c.buildingRoofs(center, r, visit)
	inside := func(q axis3) bool { d := center.sub(q); return d.dot(d) <= r*r }
	if s := c.Spring; s != nil {
		if d := center.sub(s.origin); d.dot(d) <= (r+180)*(r+180) {
			for j := range s.rocks {
				if rock := &s.rocks[j]; inside(rock.pos) {
					visit(rock.peak)
				}
			}
		}
	}
	for i, bed := range c.channels {
		if bed == nil {
			continue
		}
		if d := center.sub(c.pads[i]); d.dot(d) > (r+channelSearch)*(r+channelSearch) {
			continue
		}
		for j := range bed.rocks {
			if rock := &bed.rocks[j]; inside(rock.pos) {
				visit(rock.peak)
			}
		}
	}
	for i, q := range c.cores {
		if inside(q) {
			b := c.Samples[i]
			visit(solidFeature{b.At, 4, b.H, 21, 13, c.Seed + uint32(i)})
		}
	}
	for i, q := range c.pads {
		if d := center.sub(q); !c.station(i) || d.dot(d) > (r+128)*(r+128) {
			continue
		}
		b := c.Sites[i]
		visitApron := func(j int, item [4]float64) {
			at := b.At.offsetMeters(item[0], item[1], radius)
			if inside(at.up().mul(radius)) {
				visit(solidFeature{at, 5, b.H, item[2], item[3], uint32(j)})
			}
		}
		for j, item := range [][4]float64{{-76, 38, 55, 18}, {74, 42, 26, 19}, {83, -29, 18, 17}, {-68, -47, 14, 17}, {0, 91, 28, 19}, {30, -76, concourseRoof(c.Terrain), 20.75}} {
			visitApron(j, item)
		}
		for j, item := range waitingAreas {
			visitApron(j+6, item)
		}
		if c.industrial(i) {
			for j, roof := range worksRoofs {
				visitApron(j+6+len(waitingAreas), roof)
			}
		}
	}
	// A companion can lie just inside a query whose parent lies outside.
	wooded := c.Terrain == 7 || c.Terrain == 0
	query := r
	if c.Terrain == 5 {
		query += 22
	} else if wooded {
		query += 20
	}
	rows := int(math.Ceil(math.Pi * radius / terrainStep))
	h := math.Pi / float64(rows)
	near := int(math.Floor((pos[0] + math.Pi*.5) / h))
	half := 2 + int(math.Ceil(query/(radius*h)))
	for row := max(0, near-half); row <= min(rows-1, near+half); row++ {
		count := max(1, int(math.Round(2*math.Pi*radius*math.Sin((float64(row)+.5)*h)/terrainStep)))
		step := 2 * math.Pi / float64(count)
		k := min(count-1, int(math.Floor((pos[1]+math.Pi)/step)))
		// Use a wider longitude interval where parallel spacing changes
		// appreciably inside one footprint. Close to the pole visit one ring.
		extra := half + 2
		if math.Abs(pos[0])+2*query/radius > 1.45 {
			extra = half*4 + 3
		}
		if math.Abs(pos[0])+2*query/radius >= math.Pi*.5 {
			extra = count
		}
		for j := 0; j < min(2*extra+1, count); j++ {
			col := ((k+j-extra)%count + count) % count
			salt := c.Seed + uint32(row)*0x2c1b3c6d + uint32(col)*0x297a2d39
			at := globePoint{(float64(row)+.5+.39*plateRandom(salt))*h - math.Pi*.5, (float64(col)+.5+.39*plateRandom(salt+1))*step - math.Pi}
			v := center.sub(at.up().mul(radius))
			d := v.dot(v)
			if d > query*query {
				continue
			}
			if obj, ok := c.feature(at, salt); ok {
				if d <= r*r {
					visit(obj)
				}
				if c.Terrain == 5 && obj.Kind == 3 {
					c.talus(obj, func(f solidFeature) {
						if inside(f.At.up().mul(radius)) {
							visit(f)
						}
					})
				}
				if wooded {
					f, valid := c.companion(obj)
					if valid && inside(f.At.up().mul(radius)) && (c.Terrain != 7 || f.Kind != 1 || !c.crowded(f.At, h, rows, salt)) {
						visit(f)
					}
					if c.Terrain == 7 {
						c.woodPatch(obj, f, valid, row, col, step, h, rows, inside, visit)
					}
				}
			}
		}
	}
}

type contactSurvey struct {
	Site    int     `json:"site"`
	Level   float64 `json:"level"`
	Ceiling float64 `json:"ceiling"`
	Spread  float64 `json:"spread"`
	Grade   float64 `json:"grade"`
	Roll    float64 `json:"roll"`
	Pitch   float64 `json:"pitch"`
	Block   string  `json:"block,omitempty"`
}

func (c *descentChart) surveyLanding(pos globePoint, yaw float64) contactSurvey {
	_, floor, site := c.floor(pos)
	out := contactSurvey{Site: site, Level: floor, Ceiling: floor}
	v := pos.up().mul(c.Radius)
	if !c.solid() {
		out.Block = "没有连续固体地表"
		return out
	}
	for i, b := range c.pads {
		if !c.station(i) {
			continue
		}
		d := v.sub(b).length()
		if d <= padRadius-flightSpan {
			out.Site = i
			if !c.authorized(i) {
				out.Block = "登陆站未授权靠港 · 请到港外寻找平地"
			}
			return out
		}
		if d <= padRadius+flightSpan {
			out.Block = "机翼越过平台边缘"
			out.Ceiling = math.Max(out.Ceiling, c.Sites[i].H+deckRise)
		} else if d <= laneLimit+flightSpan {
			// Protect both lanes even while a vehicle is away. A stationary
			// ship cannot be allowed to block a later trip round the loop.
			out.Block = "机翼侵入地勤车道"
			out.Ceiling = math.Max(out.Ceiling, c.Sites[i].H+laneClear)
		}
	}
	// Fit the plane under the undercarriage separately from the full
	// hull envelope. A single rock between the four feet is still unsafe.
	lo, hi := math.Inf(1), math.Inf(-1)
	s, k := math.Sincos(yaw)
	wet := false
	height := func(right, forward float64) float64 {
		at := pos.offsetMeters(right*k+forward*s, forward*k-right*s, c.Radius)
		h, water := c.reliefWater(at.up().mul(c.Radius))
		wet = wet || c.liquid() && h <= water+1.1
		return h
	}
	var blocks [7][7]float64
	for i := range blocks {
		for j := range blocks[i] {
			h := height(float64(i-3)*5.65, float64(j-3)*5.52)
			blocks[i][j] = h
			lo, hi = math.Min(lo, h), math.Max(hi, h)
		}
	}
	out.Spread = hi - lo
	out.Ceiling = math.Max(out.Ceiling, hi)
	if wet {
		out.Block = "水面或潮间带"
		if c.Terrain == 2 {
			out.Block = "高温熔岩"
		}
	}
	// x and z below are the actual skids of the baked hull, in metres.
	left, right := height(-4.5184, 7.5328), height(4.5184, 7.5328)
	aftL, aftR := height(-5.808, -6.7392), height(5.808, -6.7392)
	dx := ((right-left)/9.0368 + (aftR-aftL)/11.616) * .5
	dy := (left + right - aftL - aftR) / 28.544
	base := (left+right+aftL+aftR)*.25 - .3968*dy
	out.Grade = math.Atan(math.Hypot(dx, dy)) * 180 / math.Pi
	out.Roll = math.Atan(dx)
	out.Pitch = math.Atan(dy)
	twist := math.Abs((right-left)/9.0368-(aftR-aftL)/11.616) * 2.9
	if out.Block == "" {
		if out.Grade > 7.25 || out.Spread > 5.6 {
			out.Block = "坡度或起伏过大"
		} else if twist > .62 {
			out.Block = "支脚无法同时受力"
		}
	}
	if out.Block == "" {
		for i, row := range blocks {
			for j, h := range row {
				if h-base-float64(i-3)*5.65*dx-float64(j-3)*5.52*dy > 1.82 {
					out.Block = "机腹下方凸起"
					break
				}
			}
		}
	}
	c.obstacles(pos, flightSpan+21, func(o solidFeature) {
		if v.sub(o.At.up().mul(c.Radius)).length() > flightSpan+o.Width {
			return
		}
		if o.H+o.Rise > out.Ceiling {
			out.Ceiling = o.H + o.Rise
			out.Block = [...]string{"岩块侵入净空", "林冠遮挡", "冰柱遮挡", "岩塔遮挡", "采样岩簇", "设施占用"}[o.Kind]
		}
	})
	if out.Block == "" {
		out.Level = base
	}
	return out
}
