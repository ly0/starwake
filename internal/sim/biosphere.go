package sim

import "math"

// A herd belongs to the grid. A flock reacting to one pilot's engines is
// therefore seen turning by everyone else, including an observing pilot on
// the ground. World coordinates, alarm, pursuit and scan distance live here.
const (
	glideRay  = iota // tidal wing
	shoalFin         // coastal pack
	wakeWhale        // filter feeder
	reedDeer         // browsers
	reedCat          // stalkers
	sailBird         // high canopy
)
const (
	browsing = iota
	protectedYoung
	running
	stalking
	resting
	deepDive
	soaring
	surfacing
	exhaling
	cruising
)

func (c *descentChart) speciesSet() uint16 {
	if !c.solid() {
		return 0
	}
	switch c.Terrain {
	case 0:
		return 7
	case 7:
		return 56
	}
	return 0
}

type wildTrack struct {
	ID     int        `json:"id"`
	Kind   int        `json:"kind"`
	Small  bool       `json:"small,omitempty"`
	State  int        `json:"state,omitempty"`
	At     globePoint `json:"at"`
	Height float64    `json:"height"`
	Yaw    float64    `json:"yaw"`
	Speed  float64    `json:"speed"`
	Pitch  float64    `json:"pitch,omitempty"`
	Bank   float64    `json:"bank,omitempty"`
	Power  float64    `json:"power,omitempty"`
	Stroke float64    `json:"stroke,omitempty"`
	Curl   float64    `json:"curl,omitempty"`
	Breath float64    `json:"breath,omitempty"`
}
type specimen struct {
	wildTrack
	home   globePoint
	tide   float64
	reach  float64
	scale  float64
	alarm  int
	rest   int
	ridge  *windShelf
	climb  float64
	school *shoalRoute
	pod    *deepPassage
	row    int
}
type biosphere struct {
	world *descentChart
	tick  uint64
	units []specimen
}

func (c *descentChart) nursery(site, kind int) globePoint {
	// Predators and grazers share the edge of a clearing. Offshore pods
	// need a genuine stretch of water, never the interior of an island.
	origin := c.Sites[site].At
	turn := c.seed(801+site) * 2 * math.Pi
	start := []float64{540, 1360, 2080, 338, 614, 796}[kind]
	for j := range 76 {
		a := turn + float64(j)*2.399963
		d := start + float64(j)*11
		if kind == reedCat {
			a += .17
		}
		if kind == wakeWhale {
			a += .34
		}
		if kind == sailBird {
			a -= 1.54
		}
		q := origin.offsetMeters(math.Sin(a)*d, math.Cos(a)*d, c.Radius)
		if kind == glideRay || kind == sailBird {
			return q
		}
		h, water := c.reliefWater(q.up().mul(c.Radius))
		if (kind == shoalFin || kind == wakeWhale) && water == 0 && h < -14 {
			return q
		}
		if (kind == reedCat || kind == reedDeer) && h >= water+5 && h < 580 {
			s := specimen{wildTrack: wildTrack{Kind: kind}}
			if s.seek(c, q, 0) {
				return q
			}
		}
	}
	// The basalt shelf of the district keeps the edge of the apron dry.
	if kind == reedCat || kind == reedDeer {
		return origin.offsetMeters(0, -82, c.Radius)
	}
	return origin.offsetMeters(-1320, 0, c.Radius)
}
func seedBiosphere(c *descentChart) *biosphere {
	b := &biosphere{world: c}
	for site := range c.Sites {
		for kind := range 6 {
			if (c.speciesSet()>>kind)&1 == 0 {
				continue
			}
			anchor := c.nursery(site, kind)
			var ridge *windShelf
			var school *shoalRoute
			var pod *deepPassage
			if kind == wakeWhale {
				pod = c.whaleWater(site, anchor, b.units)
			}
			if kind == shoalFin {
				school = c.shoalWater(site, anchor)
			}
			if kind == glideRay || kind == sailBird {
				ridge = flightHeights(c, anchor)
			}
			for j := range []int{5, 6, 3, 7, 2, 5}[kind] {
				id := 1 + len(b.units)
				turn := c.seed(950+id) * 2 * math.Pi
				young := (kind == reedDeer || kind == wakeWhale || kind == shoalFin) && j%3 == 2
				size := 1.
				if young {
					size = .59
				}
				v := specimen{wildTrack: wildTrack{ID: id, Kind: kind, Small: young, At: anchor, Yaw: turn},
					home: anchor, tide: turn, ridge: ridge, reach: []float64{322, 116, 223, 164, 426, 408}[kind], scale: size}
				if pod != nil {
					pod.seedWhale(&v, j, c)
					b.units = append(b.units, v)
					continue
				}
				if school != nil {
					school.seedFish(&v, j, c)
					b.units = append(b.units, v)
					continue
				}
				if kind == sailBird {
					v.Power = .085
					v.Stroke = turn
				}
				step := 8.
				if kind == wakeWhale {
					step = 49
				}
				if kind == glideRay {
					step = 33
				} else if kind == sailBird {
					// Leave room to bank even when a pilot startles a
					// pair before it has accelerated to cruising speed.
					step = 63
				}
				offset := float64(j) * step
				for attempt := range 96 {
					a := turn + float64(attempt)*2.399963
					d := offset + float64(attempt)*1.29
					p := anchor.offsetMeters(math.Cos(a)*d, math.Sin(a)*d, c.Radius)
					if attempt == 95 {
						p = anchor
					}
					if v.seek(c, p, 0) {
						b.units = append(b.units, v)
						break
					}
				}
			}
		}
	}
	return b
}
func (a *specimen) seek(c *descentChart, q globePoint, t float64) bool {
	h, y, site := c.floor(q)
	switch a.Kind {
	case shoalFin, wakeWhale:
		if y > 0 || h > -8 {
			return false
		}
		a.Height = -.63 + math.Sin(a.tide+t*.67)*1.65
		if a.Kind == wakeWhale {
			d := math.Sin(t*.23 + a.tide)
			a.Height = -1.2 + 3.5*d
			if d < -.27 {
				a.State = deepDive
			}
		}
	case reedCat, reedDeer:
		if site >= 0 || h < 2 || y > h || h > 600 {
			return false
		}
		if a.Height > 0 && math.Abs(h-a.Height) > max(4., a.Speed*flightStep) {
			return false
		}
		blocked := false
		c.obstacles(q, 23, func(v solidFeature) {
			d := q.up().sub(v.At.up()).length() * c.Radius
			w := v.Width
			if v.Kind == 1 {
				w *= .28
			}
			if d < w+1.4 {
				blocked = true
			}
		})
		if blocked {
			return false
		}
		a.Height = h
	case glideRay, sailBird:
		a.Height = a.soar(c, q, y, t)
	}
	a.At = q
	return true
}
func (b *biosphere) nearest(q globePoint, kind int) (wildTrack, bool) {
	result := wildTrack{}
	minRange := math.Inf(1)
	pos := q.up()
	for i := range b.units {
		a := &b.units[i]
		if a.Kind != kind {
			continue
		}
		d := a.At.up().sub(pos)
		if r := d.dot(d); r < minRange {
			minRange = r
			result = a.wildTrack
		}
	}
	return result, result.ID > 0
}
func (b *biosphere) visible(q globePoint) (list []wildTrack) {
	p := q.up()
	for i := range b.units {
		a := &b.units[i]
		if a.At.up().sub(p).length()*b.world.Radius < 4250 {
			list = append(list, a.wildTrack)
		}
	}
	return list
}
func (b *biosphere) advance(z *sector, frame uint64) {
	if b.tick == frame {
		return
	}
	b.tick = frame
	t := float64(frame) * flightStep
	var flyers [15]skyMotion
	group := flyers[:0]
	for i := range b.units {
		u := &b.units[i]
		if u.pod != nil {
			u.whaleStep(b, z)
			continue
		}
		if u.school != nil {
			u.schoolStep(b, z)
			continue
		}
		rangeHome, dir := u.At.fix(u.home, b.world.Radius)
		cruise := []float64{28, 7, 9, 1.3, 2.35, 37}[u.Kind]
		if u.Kind == sailBird {
			// Cross the moving band of lift in broad arcs. The bearing to
			// home is close to perpendicular when on the target contour.
			// A slight outward bias during the turn counters chord drift.
			band := .66 + .155*math.Sin(.129*t+u.tide) + .069*math.Sin(.236*t-u.tide)
			dir += math.Pi*.5 + 1.83*(band-rangeHome/u.reach)
		} else {
			dir += math.Pi * .54
			dir += .38 * math.Sin(t*.46+u.tide)
			dir -= min(1.37, rangeHome/u.reach) * 1.12
		}
		u.State = browsing
		if u.Kind == glideRay || u.Kind == sailBird {
			u.State = soaring
		}
		if u.rest > 0 {
			u.rest--
			u.State = resting
			cruise = 0
		} else if u.Kind == reedCat {
			if prey, ok := b.nearest(u.At, reedDeer); ok {
				if r, a := u.At.fix(prey.At, b.world.Radius); r < 506 && rangeHome < 798 {
					dir = a
					u.State = stalking
					cruise = 5.4
					if r < 119 {
						cruise = 18.5
					}
					if r < 12 {
						u.rest = 135
					}
				}
			}
		} else if u.Small {
			parent := &b.units[max(0, i-2)]
			if parent.Kind != u.Kind || parent.home != u.home {
				parent = u
			}
			if d, a := u.At.fix(parent.At, b.world.Radius); d > 14 {
				dir = a
				cruise = min(16., cruise+d*.14)
				u.State = protectedYoung
			}
		} else if u.Kind == reedDeer && math.Sin(.17*t+u.tide) > .984 {
			u.rest = 28
		}
		danger := math.Inf(1)
		alarm := func(q globePoint, dy, r float64) {
			if math.Abs(dy) > r {
				return
			}
			d, ang := u.At.fix(q, b.world.Radius)
			if dist := math.Hypot(d, dy); dist < r && dist < danger {
				danger = dist
				dir = ang + math.Pi + .24*math.Cos(u.tide)
				u.alarm = 23
			}
		}
		for _, p := range z.pilots {
			f := p.nearFlight
			if f == nil || f.Phase == "ground" {
				continue
			}
			alarm(f.At, f.Height-u.Height, 109+57*f.Thrust)
		}
		if u.Kind == reedDeer {
			if cat, ok := b.nearest(u.At, reedCat); ok && cat.State == stalking {
				alarm(cat.At, 0, 102)
			}
		}
		if u.alarm > 0 {
			if danger == math.Inf(1) {
				dir = u.Yaw + .07*math.Sin(t)
			}
			u.alarm--
			u.State = running
			cruise = max(cruise*1.63, 14.)
		} else if rangeHome > u.reach*1.36 {
			_, dir = u.At.fix(u.home, b.world.Radius)
			cruise = max(cruise, 6.)
		}
		if u.Kind == glideRay || u.Kind == sailBird {
			group = append(group, airMove(u, b.world.Radius))
		}
		turn := math.Atan2(math.Sin(dir-u.Yaw), math.Cos(dir-u.Yaw))
		u.Yaw = wrapped(u.Yaw + max(-.24, min(.24, turn)))
		u.Speed += (cruise*(.63+.37*u.scale) - u.Speed) * .18
		if u.Kind == glideRay || u.Kind == sailBird {
			continue
		}
		sn, cs := math.Sincos(u.Yaw)
		q := u.At.offsetMeters(sn*u.Speed*flightStep, cs*u.Speed*flightStep, b.world.Radius)
		if !u.seek(b.world, q, t) {
			u.Yaw = wrapped(u.Yaw + 1.27)
			u.Speed *= .55
		}
	}
	if len(group) > 0 {
		b.fly(group, t)
	}
}
