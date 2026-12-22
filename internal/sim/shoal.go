package sim

import "math"

// There are two staggered lines in a family. Each juvenile swims in the
// wake of an adult with a small independent phase along the shelf. A
// passing lander can push the whole school aside and trigger a short dive.
type shoalRoute struct {
	origin                                                globePoint
	phase, seed, rate, driftE, driftN, east, north, surge float64
	ve, vn, reflex                                        float64
	elapsed                                               float64
	frame                                                 uint64
	wait                                                  int
}

// Check the open water around a colony, not just the depth under its
// centre. The inner and outer lines together can cover an arc 270 m wide.
func (c *descentChart) shoalWater(site int, p globePoint) *shoalRoute {
	seed := c.seed(1778+site) * 2 * math.Pi
	at := c.Sites[site].At
	safe := func(q globePoint) bool {
		h, y, _ := c.floor(q)
		return h < -12 && y <= 0
	}
	for attempt := 0; attempt < 160; attempt++ {
		if attempt != 0 {
			sn, cs := math.Sincos(seed + float64(attempt)*2.399963)
			d := 1391. + float64(attempt%18)*27.2
			p = at.offsetMeters(sn*d, cs*d, c.Radius)
		}
		if !safe(p) {
			continue
		}
		open := true
		for j := 0; j < 4 && open; j++ {
			r := 150. - float64(j)*33
			for k := 0; k < 26; k++ {
				sn, cs := math.Sincos((float64(k) + .5*float64(j)) * 2 * math.Pi / 26)
				if !safe(p.offsetMeters(r*sn, r*cs, c.Radius)) {
					open = false
					break
				}
			}
		}
		if open {
			return &shoalRoute{origin: p, phase: seed, seed: seed, rate: .076}
		}
	}
	return nil
}

func (s *shoalRoute) position(index int, tide, t, radius float64) globePoint {
	a := s.phase - [6]float64{0, .132, .251, .529, .648, .782}[index]
	a += .014 * math.Sin(.412*t+tide)
	r := 88. + 6.2*math.Sin(2*a+s.seed) + 3.15*math.Cos(4*a-.374*s.seed)
	if index%3 == 1 {
		r += 21.5
	}
	r += 1.37*math.Sin(.431*t+tide) + .79*math.Cos(.261*t+tide*3)
	sn, cs := math.Sincos(a)
	return s.origin.offsetMeters(s.east+sn*r, s.north+cs*r, radius)
}
func (s *shoalRoute) depth(v *specimen, t float64) float64 {
	return v.scale*(-.909+.376*math.Sin(.711*t+v.tide)+.214*math.Sin(.29*t+v.tide*2)) - 1.61*s.surge
}
func (s *shoalRoute) seedFish(v *specimen, i int, c *descentChart) {
	v.school = s
	v.row = i
	v.home = s.origin
	v.At = s.position(i, v.tide, 0, c.Radius)
	v.Height = s.depth(v, 0)
	v.Stroke = v.tide
	next := *s
	next.phase += s.rate * flightStep
	d, a := v.At.fix(next.position(i, v.tide, flightStep, c.Radius), c.Radius)
	v.Speed = d / flightStep
	v.Yaw = a
	if v.Small {
		v.State = protectedYoung
	}
}
func (s *shoalRoute) guide(z *sector, c *descentChart, group []specimen, t float64) {
	var danger = math.Inf(1)
	for _, p := range z.pilots {
		f := p.nearFlight
		if f == nil || f.Phase == "ground" {
			continue
		}
		reach := 109 + 57*f.Thrust
		for i := range group {
			v := &group[i]
			if v.school != s || math.Abs(v.Height-f.Height) >= reach {
				continue
			}
			d, angle := v.At.fix(f.At, c.Radius)
			d = math.Hypot(d, v.Height-f.Height)
			if d < reach && d < danger {
				danger = d
				s.wait = 23
				s.driftE = -16 * math.Sin(angle)
				s.driftN = -16 * math.Cos(angle)
			}
		}
	}
	target := 0.
	if s.wait > 0 {
		s.wait--
		target = 1
	} else {
		s.driftE = 0
		s.driftN = 0
	}
	// Limit the translation of the whole school as well as the rate of
	// change of tail beats. The juveniles need room to turn in its wake.
	dx, dz := s.driftE-s.east, s.driftN-s.north
	f := min(.124, .409/max(.01, math.Hypot(dx, dz)))
	s.ve += airLimit(f*dx-s.ve, .037)
	s.vn += airLimit(f*dz-s.vn, .037)
	s.east += s.ve
	s.north += s.vn
	s.reflex += (target - s.reflex) * .315
	s.surge += (s.reflex - s.surge) * .167
	s.rate = .076 + .055*s.surge + .0051*math.Sin(.339*t+s.seed)
	s.phase = wrapped(s.phase + s.rate*flightStep)
}

func (v *specimen) schoolStep(b *biosphere, z *sector) {
	s := v.school
	if s.frame != b.tick {
		s.elapsed += flightStep
		s.guide(z, b.world, b.units, s.elapsed)
		s.frame = b.tick
	}
	t := s.elapsed
	q := s.position(v.row, v.tide, t, b.world.Radius)
	h := s.depth(v, t)
	d, dir := v.At.fix(q, b.world.Radius)
	pitch := math.Atan2(h-v.Height, max(.1, d))
	delta := wrapped(dir - v.Yaw)
	v.Speed = d / flightStep
	v.Stroke = math.Mod(v.Stroke+flightStep*(2.087+.318*v.Speed/v.scale), 2*math.Pi)
	v.Bank += airLimit((-airLimit(delta*6, .321)-v.Bank)*.322, .083)
	v.Curl += airLimit((-airLimit(delta*11, .94)-v.Curl)*.374, .18)
	v.Pitch += airLimit((airLimit(pitch, .266)-v.Pitch)*.58, .119)
	v.Yaw = dir
	v.At = q
	v.Height = h
	v.State = browsing
	if v.Small {
		v.State = protectedYoung
	}
	if s.wait > 0 || s.surge > .61 {
		v.State = running
	}
}
