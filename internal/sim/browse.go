package sim

import "math"

// A site shares one survey for browsing and pursuit. Work in metres on
// the local east/north plane. Project back to the planet before emitting
// any position, height, or scanner fix.
const (
	browsePitch = 5.
	browseHalf  = 54
	browseSpan  = 2*browseHalf + 1
	browseReach = (browseHalf - 2) * browsePitch
)

type trackPoint struct{ e, n float64 }

func trackVector(yaw float64) trackPoint {
	x, y := math.Sincos(yaw)
	return trackPoint{x, y}
}
func (p trackPoint) add(v trackPoint) trackPoint { return trackPoint{p.e + v.e, p.n + v.n} }
func (p trackPoint) sub(v trackPoint) trackPoint { return trackPoint{p.e - v.e, p.n - v.n} }
func (p trackPoint) mul(f float64) trackPoint    { return trackPoint{p.e * f, p.n * f} }
func (p trackPoint) sq() float64                 { return p.e*p.e + p.n*p.n }
func (p trackPoint) bearing() float64            { return math.Atan2(p.e, p.n) }

type browseObstacle struct {
	p      trackPoint
	radius float64
}
type browseTile struct {
	open    bool
	hazards []browseObstacle
}
type browseField struct {
	at    globePoint
	world *descentChart
	tiles [browseSpan * browseSpan]browseTile
}

func (g *browseField) project(p trackPoint) globePoint {
	return g.at.offsetMeters(p.e, p.n, g.world.Radius)
}
func (g *browseField) local(q globePoint) trackPoint {
	d, b := g.at.fix(q, g.world.Radius)
	return trackVector(b).mul(d)
}
func (g *browseField) supports(p trackPoint, r float64) bool {
	if p.sq() > browseReach*browseReach {
		return false
	}
	i, j := int(math.Round(p.e/browsePitch))+browseHalf, int(math.Round(p.n/browsePitch))+browseHalf
	t := &g.tiles[j*browseSpan+i]
	if !t.open {
		return false
	}
	for _, o := range t.hazards {
		guard := r + o.radius
		if p.sub(o.p).sq() < guard*guard {
			return false
		}
	}
	return true
}

func (g *browseField) survey() {
	// Reject banks where a pair of planted hooves would straddle a
	// channel or a sharp break in the slope. Check all four diagonals.
	c := g.world
	const N = browseSpan
	var h [N * N]float64
	var dry [N * N]bool
	for j := -browseHalf; j <= browseHalf; j++ {
		for i := -browseHalf; i <= browseHalf; i++ {
			if i*i+j*j > browseHalf*browseHalf {
				continue
			}
			k := i + browseHalf + (j+browseHalf)*N
			q := g.project(trackPoint{float64(i) * browsePitch, float64(j) * browsePitch}).up().mul(c.Radius)
			z, water := c.reliefWater(q)
			if z < max(4., water+3.) || z > 589 {
				continue
			}
			apron := false
			for _, pad := range c.pads {
				d := q.sub(pad)
				if d.dot(d) < 139*139 {
					apron = true
					break
				}
			}
			dry[k] = !apron
			h[k] = z
		}
	}
	for k := N + 1; k < N*N-N-1; k++ {
		if !dry[k] {
			continue
		}
		open := true
		for _, s := range [...]int{1, -1, N, -N, N + 1, N - 1, 1 - N, -1 - N} {
			limit := .327 * browsePitch
			if s != 1 && s != -1 && s != N && s != -N {
				limit *= math.Sqrt2
			}
			if !dry[k+s] || math.Abs(h[k]-h[k+s]) > limit {
				open = false
				break
			}
		}
		g.tiles[k].open = open
	}
	c.obstacles(g.at, browseReach+55, func(o solidFeature) {
		p := g.local(o.At)
		r := o.Width
		if o.Kind == 1 {
			r *= .333
		}
		guard := r + 10
		for z := max(0, int((p.n-guard)/browsePitch)+browseHalf-1); z <= min(N-1, int((p.n+guard)/browsePitch)+browseHalf+1); z++ {
			for x := max(0, int((p.e-guard)/browsePitch)+browseHalf-1); x <= min(N-1, int((p.e+guard)/browsePitch)+browseHalf+1); x++ {
				t := &g.tiles[z*N+x]
				if t.open {
					t.hazards = append(t.hazards, browseObstacle{p, r + .44})
				}
			}
		}
	})
}

type woodTrack struct {
	field           *browseField
	pos, start, end trackPoint
	radius          float64
	gait            *strideClock
	facing          float64
	turn            float64
}

func (b *biosphere) plantHerd(site int) {
	c := b.world
	home := c.Sites[site].At
	// Try several exposures around a district before moving to a different
	// bank. This also avoids choosing a narrow spit for an entire herd.
	start := c.seed(801+site) * 2 * math.Pi
	for turn := range 64 {
		angle := start + 2.399963*float64(turn)
		x, y := math.Sincos(angle)
		d := 374. + 32*float64(turn%21)
		anchor := home.offsetMeters(x*d, y*d, c.Radius)
		h, water := c.reliefWater(anchor.up().mul(c.Radius))
		if turn < 48 && (h < water+6 || h > 570) {
			continue
		}
		g := &browseField{at: anchor, world: c}
		g.survey()
		var group [9]specimen
		placed := 0
		for j := range group {
			id := len(b.units) + j + 1
			heading := c.seed(950+id) * 2 * math.Pi
			kind, reach, radius := reedDeer, 144., 4.72
			young := j == 2 || j == 5
			scale := 1.
			if young {
				scale = .59
			}
			if j >= 7 {
				kind, reach, radius = reedCat, 168., 4.36
			}
			path := &woodTrack{field: g, radius: radius * scale}
			var aim trackPoint
			if j != 0 && j < 7 {
				aim = group[0].path.pos
				if young {
					aim = group[j-2].path.pos
				}
			} else if j >= 7 {
				aim = group[0].path.pos.add(trackVector(start + float64(j)*.79).mul(154))
				if d := math.Sqrt(aim.sq()); d > 201 {
					aim = aim.mul(201 / d)
				}
			}
			for k := range 776 {
				theta := heading + float64(k)*2.399963
				r := math.Sqrt(float64(k)) * 6.47
				pos := aim.add(trackVector(theta).mul(r))
				if !g.supports(pos, path.radius+1.5) {
					continue
				}
				clear := true
				for i := range j {
					other := group[i].path
					space := other.radius + path.radius + 3.3
					if other.pos.sub(pos).sq() < space*space {
						clear = false
						break
					}
				}
				if !clear {
					continue
				}
				at := g.project(pos)
				z, sea, index := c.floor(at)
				if z < 4 || sea > z || index >= 0 {
					continue
				}
				path.pos, path.start, path.end = pos, pos, pos
				path.facing = heading
				group[j] = specimen{wildTrack: wildTrack{ID: id, Kind: kind, Small: young, At: at, Yaw: heading, Height: z},
					home: anchor, tide: heading, scale: scale, reach: reach, path: path}
				group[j].seedFeet()
				placed++
				break
			}
			if placed <= j {
				break
			}
		}
		if placed == len(group) {
			b.units = append(b.units, group[:]...)
			return
		}
	}
}

const trailBrake = 7.65

// Keep a clear stopping distance ahead of the advancing hoof line.
// A neighbour cannot take this part of the corridor until the animal
// has moved beyond it or steered onto an equally safe course.
func stoppingRoom(speed float64) float64 {
	return speed * (flightStep + speed/(2*trailBrake))
}

func trailSpeed(room float64) float64 {
	v := trailBrake * flightStep
	return math.Sqrt(v*v+2*trailBrake*max(0., room-.012)) - v
}

type closeTrack struct {
	pos, end trackPoint
	minimum  float64
}

func (u trackPoint) dot(v trackPoint) float64   { return u.e*v.e + u.n*v.n }
func (u trackPoint) cross(v trackPoint) float64 { return u.e*v.n - u.n*v.e }
func (u trackPoint) hit(q trackPoint, radius, limit float64) float64 {
	proj := u.dot(q)
	if proj <= 0 {
		return limit
	}
	off := u.cross(q)
	margin := radius*radius - off*off
	if margin <= 0 {
		return limit
	}
	return min(limit, max(0., proj-math.Sqrt(margin)))
}

func (c closeTrack) space(u trackPoint, limit float64) float64 {
	line := c.end.sub(c.pos)
	limit = u.hit(c.pos, c.minimum, limit)
	lengthSq := line.sq()
	if lengthSq < 1.e-9 {
		return limit
	}
	limit = u.hit(c.end, c.minimum, limit)
	// The two end caps leave the parallel sides of a swept disc.
	dx := u.cross(line)
	if math.Abs(dx) < 1e-8 {
		return limit
	}
	span := math.Sqrt(lengthSq) * c.minimum
	d := c.pos.cross(line)
	for _, offset := range [...]float64{-span, span} {
		t := (d + offset) / dx
		if t < 0 || t >= limit {
			continue
		}
		m := u.mul(t).sub(c.pos).dot(line)
		if m > 0 && m < lengthSq {
			limit = t
		}
	}
	return limit
}

// Visit every grid tile crossed, including slivers near a corner.
// Intersect the trunks and field rocks analytically so a newly occupied
// point on the next tick cannot invalidate an existing stopping path.
func (g *browseField) lane(p, u trackPoint, radius, limit float64) float64 {
	i := int(math.Round(p.e / browsePitch))
	j := int(math.Round(p.n / browsePitch))
	exit := func(x, v float64, k int) (int, float64, float64) {
		if math.Abs(v) < 1e-9 {
			return 0, math.Inf(1), 0
		}
		sign := 1
		if v < 0 {
			sign = -1
		}
		first := ((float64(k)+float64(sign)*.5)*browsePitch - x) / v
		return sign, max(0., first), browsePitch / math.Abs(v)
	}
	x, tx, sx := exit(p.e, u.e, i)
	y, ty, sy := exit(p.n, u.n, j)
	inside := p.dot(u)
	limit = min(limit, math.Sqrt(max(0., inside*inside+browseReach*browseReach-p.sq()))-inside)
	for t := 0.; t < limit; {
		tile := &g.tiles[(j+browseHalf)*browseSpan+i+browseHalf]
		if !tile.open {
			return t
		}
		for _, o := range tile.hazards {
			limit = u.hit(o.p.sub(p), radius+o.radius, limit)
		}
		if tx < ty {
			t, tx, i = tx, tx+sx, i+x
		} else {
			t, ty, j = ty, ty+sy, j+y
		}
	}
	return max(0., limit)
}

// A short fan of path probes distinguishes a lane from a short gap
// between two trees. Limit the speed to the room available to brake.
func (v *specimen) trail(b *biosphere, bearing, cruise float64) {
	a := v.path
	var neighbors [8]closeTrack
	count := 0
	for i := range b.units {
		other := b.units[i].path
		if other == nil || other == a || other.field != a.field {
			continue
		}
		q := other.start.sub(a.pos)
		if q.sq() < 55*55 {
			neighbors[count] = closeTrack{q, other.end.sub(a.pos), a.radius + other.radius + .23}
			count++
		}
	}
	probe := func(angle, limit float64) float64 {
		u := trackVector(angle)
		for _, other := range neighbors[:count] {
			limit = other.space(u, limit)
		}
		return a.field.lane(a.pos, u, a.radius, limit)
	}
	// Match the covering speed to the actual leg length. A calf
	// cannot span an adult's stance interval while turning.
	maxSpeed := min(14.*v.scale, cruise*(.46+.54*v.scale))
	// A clear route and low turn rate are preferable to making a series
	// of point turns against the first boulder on the desired bearing.
	if cruise > 0 {
		horizon := max(9., min(24., 3.+maxSpeed*1.17))
		want := wrapped(bearing - v.Yaw)
		best := math.Inf(1)
		next := v.Yaw
		for _, delta := range [...]float64{want, 0, .31, -.31, .69, -.69, 1.1, -1.1, 1.61, -1.61, 2.17, -2.17, 2.69, -2.69, math.Pi} {
			dir := v.Yaw + delta
			room := probe(dir, horizon)
			cost := math.Abs(wrapped(dir-bearing)) + .37*math.Abs(delta) + .44*math.Abs(wrapped(dir-a.facing))
			cost += 5. * (1 - room/horizon)
			if room < 2.6 {
				cost += 2.
			}
			if cost < best {
				best = cost
				next = dir
			}
			if best < .09 {
				break
			}
		}
		a.facing = wrapped(next)
	}
	yaw := wrapped(a.facing - v.Yaw)
	maxTurn := .315 / (1 + .092*v.Speed)
	a.turn += airLimit(airLimit(yaw, maxTurn)-a.turn, .127)
	candidate := wrapped(v.Yaw + a.turn)
	maxSpeed *= max(0., math.Cos(min(math.Pi*.5, math.Abs(yaw)*1.03)))
	brake := trailBrake * flightStep
	capacity := trailSpeed(probe(candidate, 23))
	if capacity < v.Speed-brake {
		// The previous step reserved this braking path. Stay on it
		// until the turning circle will fit through the opening.
		candidate = v.Yaw
		a.turn = 0
		maxSpeed = 0
		capacity = trailSpeed(probe(candidate, 23))
	}
	v.Yaw = candidate
	speed := min(capacity, max(0., v.Speed+min(1.29*v.scale, max(-brake, maxSpeed-v.Speed))))
	if speed < .001 {
		speed = 0
	}
	p := a.pos.add(trackVector(v.Yaw).mul(speed * flightStep))
	priorHeight := v.Height
	at := a.field.project(p)
	h, level, site := b.world.floor(at)
	if level > h || h < 2 || site >= 0 || !a.field.supports(p, a.radius) {
		speed = 0
	} else {
		a.pos = p
		v.At = at
		v.Height = h
	}
	v.Speed = speed
	if a.gait != nil {
		// Ramp the head down only after braking, then give the neck
		// time to lift even when the herd suddenly takes flight.
		if v.Kind == reedDeer {
			if v.State == resting && speed < .18 && v.rest > 4 {
				v.Graze = min(1., v.Graze+.125)
			} else {
				v.Graze = max(0., v.Graze-.2)
			}
			v.footfalls(flightStep)
		} else {
			v.bound(priorHeight)
		}
	}
	a.end = a.pos.add(trackVector(v.Yaw).mul(stoppingRoom(speed) - speed*flightStep))
}
