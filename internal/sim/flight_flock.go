package sim

import "math"

// Keep the same horizontal safety envelope for all phases of a stroke.
// This allows for the fully extended tips, the tail, banking and the
// fraction of a server step that the observer is interpolating.
const skyCorridor = 28.

type skyMotion struct {
	body                       *specimen
	origin, east, north, track axis3
	yaw                        float64
}

func airMove(a *specimen, radius float64) skyMotion {
	e, n, u := a.At.basis()
	sn, cs := math.Sincos(a.Yaw)
	return skyMotion{a, u.mul(radius), e, n, e.mul(sn * a.Speed).add(n.mul(cs * a.Speed)), a.Yaw}
}

// Choose a reachable heading with a clear line ahead. Measure relative
// motion in the planet frame so the calculation also works across a pole.
// Use only the start of the step for the forecast. A pair meeting head
// on will both prefer a small turn to starboard if the scores tie.
func (m *skyMotion) steer(group []skyMotion) {
	var near [15]struct{ delta, velocity axis3 }
	count := 0
	for k := range group {
		other := &group[k]
		if m == other {
			continue
		}
		delta := other.origin.sub(m.origin)
		if delta.dot(delta) > 236*236 {
			continue
		}
		near[count].delta = delta
		near[count].velocity = other.track
		count++
	}
	if count == 0 {
		return
	}
	want := wrapped(m.body.Yaw - m.yaw)
	heading := want
	best := math.Inf(1)
	for i := -1; i < 11; i++ {
		yaw := want
		if i >= 0 {
			yaw = .048 * float64(5-i)
		}
		sn, cs := math.Sincos(m.yaw + yaw)
		v := m.east.mul(sn).add(m.north.mul(cs)).mul(m.body.Speed)
		score := 16*(yaw-want)*(yaw-want) + .11*yaw*yaw
		for j := range count {
			other := near[j]
			closing := v.sub(other.velocity)
			eta := other.delta.dot(closing) / max(1., closing.dot(closing))
			if eta <= 0 && other.delta.dot(other.delta) > 69*69 {
				continue
			}
			dt := max(.64, min(2.7, eta))
			p := other.delta.sub(closing.mul(dt))
			if p.dot(p) > 69*69 {
				continue
			}
			clearance := p.length()
			score += .018 * (69 - clearance) * (69 - clearance)
			if clearance < 42 {
				score += .063 * (42 - clearance) * (42 - clearance)
			}
		}
		if score < best {
			best = score
			heading = yaw
		}
		if best == 0 {
			break
		}
	}
	m.body.Yaw = wrapped(m.yaw + heading)
}

func (m *skyMotion) direction() axis3 {
	sn, cs := math.Sincos(m.body.Yaw)
	return m.east.mul(sn).add(m.north.mul(cs))
}

func (b *biosphere) fly(group []skyMotion, t float64) {
	for j := range group {
		group[j].steer(group)
	}
	// Clip relative approach along the separating plane if a third
	// neighbour cut off the preferred turn. Give same-direction traffic
	// credit for distance the leading animal will cover this step.
	for i := range group {
		group[i].track = group[i].direction()
	}
	for pass := 0; pass < len(group); pass++ {
		limited := false
		for i := range group {
			a := &group[i]
			for j := i + 1; j < len(group); j++ {
				c := &group[j]
				p := c.origin.sub(a.origin)
				if p.dot(p) > 67*67 {
					continue
				}
				d := p.length()
				if d < .01 {
					continue
				}
				va := a.body.Speed * a.track.dot(p) / d
				vc := -c.body.Speed * c.track.dot(p) / d
				safe := max(0., (d-skyCorridor)/.535)
				if va+vc <= safe+.00001 {
					continue
				}
				f := (safe - min(0., va) - min(0., vc)) / (max(0., va) + max(0., vc))
				if va > 0 {
					a.body.Speed *= f
				}
				if vc > 0 {
					c.body.Speed *= f
				}
				limited = true
			}
		}
		if !limited {
			break
		}
	}
	for i := range group {
		v := group[i].body
		height := v.Height
		sn, cs := math.Sincos(v.Yaw)
		v.seek(b.world, v.At.offsetMeters(sn*v.Speed*flightStep, cs*v.Speed*flightStep, b.world.Radius), t)
		v.attitude(group[i].yaw, height)
		if v.Kind == sailBird {
			v.pinions(t)
		}
	}
}

// Bank toward the centre of a turn and follow the climb over a headland.
// The fins supply lift as well as lateral acceleration, so leave part of
// the turn to the stroke. Slew both signals before broadcasting to observers.
func (v *specimen) attitude(yaw, height float64) {
	lateral := v.Speed * wrapped(v.Yaw-yaw) / flightStep
	bank := -airLimit(math.Atan2(lateral, 9.81)*.67, .62)
	pitch := airLimit(math.Atan2(v.Height-height, max(2., v.Speed*flightStep))*.78, .512)
	v.Bank += airLimit((bank-v.Bank)*.35, .133)
	v.Pitch += airLimit((pitch-v.Pitch)*.36, .116)
}

// At the top of a climb birds coast with spread primaries. Falling out
// of the lift band, gaining height and evasive turns call for short
// powered runs. Keep one continuous crank angle while the stroke fades
// so an observer arriving mid-turn sees the same wingbeat as the flock.
func (v *specimen) pinions(t float64) {
	thermal := .5 + .5*math.Sin(.399*t+v.tide+.42*math.Cos(.61*t+v.tide))
	demand := max(0., (.327-thermal)*2.81, v.climb*.077)
	if v.State == running {
		demand = max(demand, .95)
	}
	power := min(1., .042+demand+.143*math.Abs(v.Bank))
	v.Power += airLimit((power-v.Power)*.412, .19)
	hz := .584 + .271*v.Power + .0037*v.Speed + .034*math.Sin(v.tide)
	v.Stroke = math.Mod(v.Stroke+2*math.Pi*hz*flightStep, 2*math.Pi)
}
