package sim

import "math"

// A pod follows a deep-water circuit. The calf uses the lead animal's
// line at a slight delay. A second adult travels on its seaward flank.
type deepPassage struct {
	centre                                      globePoint
	bearing, seed, rate, clock, initial, oxygen float64
	alert, drive, sound                         float64
	time                                        uint64
	wait                                        int
}

// Survey concentric swaths wide enough for the whole pod, flukes
// and the outside fin of the escort. Leave a separate lane for shoals.
func (c *descentChart) whaleWater(site int, first globePoint, neighbours []specimen) *deepPassage {
	start := c.seed(2240+site) * 2 * math.Pi
	origin := c.Sites[site].At
	var chosen *deepPassage
	best := 13.4
	clear := func(q globePoint) float64 {
		for i := range neighbours {
			r := &neighbours[i]
			if r.Kind != shoalFin && r.Kind != wakeWhale || r.row != 0 {
				continue
			}
			if r.home.up().sub(q.up()).length()*c.Radius < 550 {
				return 0
			}
		}
		bottom := 1e6
		// Coarse soundings reject most locations. Refine only contenders:
		// the tip of an outstretched flipper can pass over a narrow reef.
		for _, grid := range [][2]int{{5, 46}, {14, 164}} {
			for layer := 0; layer < grid[0]; layer++ {
				span := 251. - float64(layer)*102/float64(grid[0]-1)
				for j := 0; j < grid[1]; j++ {
					angle := (float64(j) + float64(layer)*.381966) * 2 * math.Pi / float64(grid[1])
					dx, dz := math.Sincos(angle)
					at := q.offsetMeters(span*dx, span*dz, c.Radius)
					h, y, _ := c.floor(at)
					bottom = min(bottom, -h)
					if y > 0 || bottom <= best {
						return 0
					}
				}
			}
		}
		return bottom
	}
	for k := 0; k < 480; k++ {
		q := first
		if k > 0 {
			sn, cs := math.Sincos(start + 2.3999632297*float64(k))
			d := 1675. + float64(k%29)*19.1
			q = origin.offsetMeters(d*sn, d*cs, c.Radius)
		}
		if clearance := clear(q); clearance > best {
			best = clearance
			chosen = &deepPassage{sound: math.Min(9.03, clearance-12.22), centre: q, seed: start, bearing: start, rate: .041, initial: c.seed(2141+site) * 2 * math.Pi, oxygen: .171 + .023*c.seed(2101+site)}
			if best >= 21.25 {
				break
			}
		}
	}
	return chosen
}

func (r *deepPassage) at(member int, radius float64) globePoint {
	a := r.bearing - [3]float64{0, .413, .278}[member]
	span := 181. + 7.82*math.Sin(2*a+r.seed) + 2.41*math.Sin(3*a-.339*r.seed)
	if member == 1 {
		span += 42. + 3.6*math.Sin(.187*r.clock+r.seed)
	}
	if member == 2 {
		span -= 3.51 + 1.87*math.Sin(.331*r.clock+r.seed)
	}
	x, n := math.Sincos(a)
	return r.centre.offsetMeters(span*x, span*n, radius)
}

// Zero phase marks an exposed blowhole. Exhale for a short interval,
// arch down and coast before the next ascent. Breathing is shared by
// observers even as they enter and leave the area.
func (r *deepPassage) level(v *specimen) (float64, float64, int) {
	phase := wrapped(r.initial + r.oxygen*r.clock - [3]float64{0, 2.354, .969}[v.row])
	q := min(1., max(0., (math.Abs(phase)-.174)/1.93))
	drop := q * q * q * (q*(q*6-15) + 10)
	heave := .122*math.Cos(v.Stroke-.436) + .078*math.Sin(.744*r.clock+v.tide)
	h := v.scale * (-1.062 - r.sound*drop + heave)
	state := cruising
	switch {
	case phase < -2.104 || phase > 2.104:
		if v.Small {
			state = protectedYoung
		}
	case phase < -.126:
		state = surfacing
	case phase < .399:
		state = exhaling
	default:
		state = deepDive
	}
	if r.wait > 0 && state != exhaling {
		state = running
	}
	return phase, h, state
}

func (r *deepPassage) seedWhale(v *specimen, i int, c *descentChart) {
	v.pod = r
	v.row = i
	v.home = r.centre
	v.At = r.at(i, c.Radius)
	v.Stroke = v.tide
	v.Breath, v.Height, v.State = r.level(v)
	next := *r
	next.clock += flightStep
	next.bearing += next.rate * flightStep
	d, yaw := v.At.fix(next.at(i, c.Radius), c.Radius)
	_, h, _ := next.level(v)
	v.Yaw = yaw
	v.Pitch = airLimit(math.Atan2(h-v.Height, max(.1, d)), .232)
	v.Speed = d / flightStep
}

func (r *deepPassage) advance(z *sector, c *descentChart, pod []specimen) {
	r.clock += flightStep
	for _, p := range z.pilots {
		f := p.nearFlight
		if f == nil || f.Phase == "ground" {
			continue
		}
		reach := 121. + 56*f.Thrust
		for j := range pod {
			v := &pod[j]
			if v.pod == r && math.Hypot(f.At.up().sub(v.At.up()).length()*c.Radius, f.Height-v.Height) < reach {
				r.wait = 26
			}
		}
	}
	drive := 0.
	if r.wait > 0 {
		r.wait--
		drive = 1
	}
	r.alert += .23 * (drive - r.alert)
	r.drive += .119 * (r.alert - r.drive)
	r.rate = .041 + .0142*r.drive + .0033*math.Sin(.227*r.clock)
	r.bearing = wrapped(r.bearing + r.rate*flightStep)
}

func (v *specimen) whaleStep(b *biosphere, z *sector) {
	r := v.pod
	if r.time != b.tick {
		r.advance(z, b.world, b.units)
		r.time = b.tick
	}
	to := r.at(v.row, b.world.Radius)
	d, heading := v.At.fix(to, b.world.Radius)
	v.Speed = d / flightStep
	v.Stroke = math.Mod(v.Stroke+flightStep*(.78+.087*v.Speed/math.Sqrt(v.scale)), 2*math.Pi)
	cycle, h, mode := r.level(v)
	slope := math.Atan2(h-v.Height, max(.1, d))
	delta := wrapped(heading - v.Yaw)
	v.Bank += airLimit((-.107-.03*math.Cos(cycle)-airLimit(delta*2.9, .13)-v.Bank)*.187, .024)
	v.Curl += (airLimit(-delta*21, .5) - v.Curl) * .331
	v.Pitch += airLimit((airLimit(slope, .267)-v.Pitch)*.431, .027)
	v.Yaw = heading
	v.At = to
	v.Height = h
	v.Breath = cycle
	v.State = mode
}
