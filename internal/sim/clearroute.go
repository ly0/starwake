package sim

import (
	"math"
	"strconv"
)

// Station or gate flight orders can change the plane or side of a
// manoeuvre. The pilot still has to fly the approach. No part of a
// correction is a position snap or a rotation of the velocity vector.
type localPass struct {
	inspect                               bool
	via, land, entry                      axis3
	planned, leg, capture, apron, braking bool
}

func (p *pilot) automaticSite(e *Entity) bool {
	return p.grid != nil && (e == &p.grid.gate && e.Kind == "gate" || e == &p.grid.port && e.Kind == "station")
}

// A stationary ore body may have a station on the far side of its
// orbit. Check the actual structure, not only the selected object type.
func (p *pilot) checkStructure(e *Entity) bool {
	return p.automaticSite(e) || p.grid != nil && e.Kind == "asteroid" && (p.grid.port.Kind == "station" || p.grid.gate.Kind == "gate")
}

// Check the whole swept circle, including the chord sagitta and
// a tracking allowance. The same test protects pilots and relief ships.
func (f freeFlight) clearRing(center, arm, n axis3, r, guard float64) bool {
	const steps = 32
	margin := f.radius + r*(1-math.Cos(math.Pi/steps)) + guard
	u := arm.sub(n.mul(arm.dot(n)))
	if u.length() < 1e-6 {
		u = normalTo(n)
	}
	u = u.direction()
	v := n.cross(u)
	first := center.add(u.mul(r))
	if f.body.occupied(first, margin) {
		return false
	}
	for i := 1; i <= steps; i++ {
		s, c := math.Sincos(2 * math.Pi * float64(i) / steps)
		end := center.add(u.mul(c * r)).add(v.mul(s * r))
		if f.body.cast(first, end.sub(first), margin).hit() {
			return false
		}
		first = end
	}
	return true
}

func (p *pilot) circlePlane(e *Entity, arm, normal axis3, r float64) (axis3, float64) {
	p.orbitLift = 0
	if !p.checkStructure(e) {
		return normal, r
	}
	f := p.flightSpace()
	center := axis3{e.X, e.Y, e.Z}
	// The largest port and gate extents are verified against the packed
	// vertices. Distant rings need no geometry queries.
	if f.body.model == nil || math.Abs(center.sub(f.body.center).length()-r) > f.body.model.reach+f.radius+.001 {
		return normal, r
	}
	side := arm.cross(normal)
	clear := func(n axis3, r float64) bool { return f.clearRing(center, arm, n, r, .05) }
	if clear(normal, r) {
		return normal, r
	}
	// Keep the initial radius vector in the plane when possible. This
	// also preserves the direction of travel on an inclined capture.
	for _, tilt := range [...]float64{15, -15, 30, -30, 45, -45, 60, -60, 75, -75, 90} {
		s, c := math.Sincos(tilt * math.Pi / 180)
		n := normal.mul(c).add(side.mul(s)).direction()
		if clear(n, r) {
			return n, r
		}
	}
	if e.Kind == "station" || e.Kind == "asteroid" {
		n := center.sub(f.body.center).direction()
		if n.dot(normal) < 0 {
			n = n.mul(-1)
		}
		if clear(n, r) {
			return n, r
		}
	}
	// A broad hull may not fit any great circle through the beacon at
	// the mouth of the dock. Offset the plane along the approach axis.
	// This keeps the selected hull-to-beacon range exact at every azimuth.
	if e.Kind == "station" {
		n := f.body.outbound()
		for step := 1; step <= 18; step++ {
			h := float64(step) * .05 * r
			path := math.Sqrt(r*r - h*h)
			if f.clearRing(center.add(n.mul(h)), arm, n, path, .10) {
				p.orbitLift = h
				return n, r
			}
		}
	}
	// No continuous circle fits the requested gap. Use the nearest
	// confirmed clear ring and publish that actual radius to the owner.
	rims := e.rim() + p.ship.rim()
	gap := int(math.Round(r - rims))
	for k := gap + 1; k <= min(24, max(7, gap+6)); k++ {
		if clear(normal, float64(k)+rims) {
			p.OrbitKM = k
			p.notice("环绕路径受阻，改用 " + strconv.Itoa(k) + " km 净空轨道")
			return normal, float64(k) + rims
		}
	}
	return normal, r
}

// Pick a reachable point on a sphere, preferring the pilot's original
// line of sight. The beacon can be outside the structure even when the
// requested standoff on its far side lies inside a gantry.
func (p *pilot) approachArm(e *Entity, u axis3, r float64) axis3 {
	if !p.checkStructure(e) {
		return u.mul(r)
	}
	return p.flightSpace().standOff(p.position(), axis3{e.X, e.Y, e.Z}, u, r)
}

func (f freeFlight) standOff(pos, center, u axis3, r float64) axis3 {
	goal := center.add(u.mul(r))
	if !f.body.occupied(goal, f.radius+.006) && !f.body.cast(pos, goal.sub(pos), f.radius).hit() {
		return u.mul(r)
	}
	side := normalTo(u).direction()
	up := u.cross(side)
	preferred := u
	best := -1e12
	for i := 0; i <= 12; i++ {
		s, c := math.Sincos(float64(i) * math.Pi / 12)
		for j := 0; j < 12; j++ {
			sn, cs := math.Sincos(2 * math.Pi * float64(j) / 12)
			arm := u.mul(c).add(side.mul(cs * s)).add(up.mul(sn * s))
			aim := center.add(arm.mul(r))
			if f.body.occupied(aim, f.radius+.018) {
				continue
			}
			if !f.body.cast(pos, aim.sub(pos), f.radius+.005).hit() {
				return arm.mul(r)
			}
			// A recessed pocket is a poor place for an automatic stop.
			score := c*.2 + aim.sub(f.body.center).length()
			if score > best {
				best, preferred = score, arm
			}
			if i == 0 || i == 12 {
				break
			}
		}
	}
	return preferred.mul(r)
}

// If straight-in flight is occluded, look for a two-leg approach. Use
// the shortest of several paths over, under and around the obstruction.
func (f freeFlight) bend(start, end axis3) (axis3, bool) {
	track := end.sub(start)
	if track.length() < .001 || f.body.occupied(end, f.radius) {
		return axis3{}, false
	}
	front := f.body.cast(start, track, f.radius)
	if !front.hit() {
		return axis3{}, false
	}
	aim := track.direction()
	side := normalTo(aim).direction()
	up := aim.cross(side)
	offset := f.body.center.sub(start).dot(aim)
	if f.body.model.reach > 10 {
		// Stay near the obstruction. A pier can now be tens of kilometres
		// ahead of the nominal centre, especially along a shallow course.
		back := f.body.cast(end, track.mul(-1), f.radius)
		offset = track.length() * (front.fraction + 1 - back.fraction) * .5
	}
	foot := start.add(aim.mul(offset))
	best := math.Inf(1)
	var via axis3
	for j := 0; j < 16; j++ {
		sn, cs := math.Sincos(float64(j) * math.Pi / 8)
		step := side.mul(cs).add(up.mul(sn))
		for _, gap := range [...]float64{.35, .7, 1.15, 1.65, 2.2, 2.9, 3.7, 4.8, 6, 8, 11, 14, 18, 24, 32} {
			point := foot.add(step.mul(gap))
			d1, d2 := point.sub(start), point.sub(end)
			dist := d1.length() + d2.length()
			if dist >= best {
				break
			}
			if !f.holds(point) || f.body.cast(start, d1, f.radius+.002).hit() || f.body.cast(end, d2, f.radius+.002).hit() {
				continue
			}
			via, best = point, dist
			break
		}
	}
	return via, !math.IsInf(best, 1)
}
func (p *pilot) flyPass(m envelope, e *Entity, end axis3) bool {
	if !p.checkStructure(e) {
		return false
	}
	if !p.pass.planned {
		p.pass.planned = true
		f := p.flightSpace()
		pos := p.position()
		if f.body.cast(pos, end.sub(pos), f.radius).hit() {
			if p.Action == "jump" && p.ship.RimM == 0 {
				// A trigger sphere may cross solid metal. Find a clear
				// chord to the transponder itself. Entry triggers earlier.
				end = axis3{e.X, e.Y, e.Z}
			}
			if via, ok := f.bend(pos, end); ok {
				p.pass.leg, p.pass.via = true, via
				if p.Action == "jump" {
					// Preserve the tested endpoint through the final turn. A
					// fresh beam to the centre could strike a different strut.
					p.pass.apron, p.pass.entry = true, end
				}
			} else if a, b, ok := f.clearFlank(pos, end); ok {
				p.pass.leg, p.pass.via = true, a
				p.pass.apron, p.pass.entry = true, b
			} else if e.Kind == "station" {
				// A berth can lie inside the wake of several support trusses.
				// Fly to the apron first, then approach the entrance from outside.
				c := axis3{e.X, e.Y, e.Z}
				entry := c.add(c.sub(f.body.center).direction().mul(2.2 + p.ship.rim()))
				if via, ok := f.bend(pos, entry); ok {
					p.pass.leg, p.pass.via = true, via
					p.pass.apron, p.pass.entry = true, entry
				} else if !f.body.cast(pos, entry.sub(pos), f.radius).hit() {
					p.pass.leg, p.pass.via = true, entry
				}
			}
			if p.pass.leg {
				p.notice("前方有设施遮挡，正在绕行")
			}
		}
		if p.pass.leg {
			end = p.pass.via
		}
		p.pass.braking = p.checkCurve(f, m, end, e)
	}
	if p.pass.braking {
		// Reverse only as long as needed. The last order is usually less
		// than full thrust and reaches rest at a simulation boundary.
		counter := p.velocity.mul(-1 / math.Expm1(flightStep/m.tau))
		p.thrust(m, counter)
		if p.velocity.length() < 1e-9 {
			p.velocityAt(axis3{})
			p.pass = localPass{}
			p.orbitNormal, p.orbitLift = axis3{}, 0
			p.approachSet = false
			p.burn = manoeuvre{}
		}
		return true
	}
	if !p.pass.leg {
		return false
	}
	if p.attain(m, p.pass.via) {
		p.pass.leg, p.pass.via = p.pass.apron, p.pass.entry
		p.pass.apron = false
	}
	return true
}

// A clear final circle need not have a clear entry arc. For a tight
// capture make for a visible point on the ring, come to rest there,
// then build up transverse speed. Do not change the selected throttle.
func (p *pilot) ringEntry(m envelope, e *Entity, r float64, rel axis3) {
	if !p.checkStructure(e) {
		return
	}
	f := p.flightSpace()
	n := p.orbitNormal
	// Test the actual transient, including normal thrust and pulse expiry.
	// Leave a clear flying entry alone, even for an inclined tight ring.
	pos0, smoothV := p.position(), p.velocity
	guide := p.guide
	center0 := flightCenter(e).add(n.mul(p.orbitLift))
	blocked := false
	// Heavy hulls can still be approaching the structure at tick 192.
	for i := 0; i < 192+int(math.Ceil(5*m.tau/flightStep)); i++ {
		if i > 0 {
			m = p.localDrive(p.flightHandling().cruise(i <= p.poweredTicks()))
		}
		cmd := ringDemand(m, pos0.sub(center0), smoothV, n, r)
		cmd, _ = guide.apply(m, smoothV, cmd)
		q := f.step(pos0, smoothV, m, cmd)
		if q.contacts > 0 {
			blocked = true
			break
		}
		pos0, smoothV = q.pos, q.v
	}
	if !blocked {
		return
	}
	u := rel.sub(n.mul(n.dot(rel)))
	if u.length() < 1e-6 {
		u = normalTo(n)
	}
	u = u.direction()
	v := n.cross(u)
	center := center0
	pos := p.position()
	landing := center.add(u.mul(r))
	if landing.sub(pos).length() < .001 {
		return
	}
	best := -math.MaxFloat64
	for j := 0; j < 32; j++ {
		alpha := float64((j+1)/2) * math.Pi / 16
		if j%2 == 1 {
			alpha = -alpha
		}
		sn, cs := math.Sincos(alpha)
		q := center.add(u.mul(cs * r)).add(v.mul(sn * r))
		if !f.body.cast(pos, q.sub(pos), f.radius+.005).hit() {
			landing = q
			break
		}
		if grade := q.sub(f.body.center).length() + .20*cs; grade > best {
			landing, best = q, grade
		}
	}
	p.pass = localPass{capture: true, land: landing}
}

// Check for the case where the chord clears a truss but the ship's
// transverse velocity bends the powered leg through it. Preview only
// near a stationary destination, at order time, with no world changes.
func (p *pilot) checkCurve(f freeFlight, m envelope, goal axis3, e *Entity) bool {
	pos, v := p.position(), p.velocity
	if v.length() < .0005 {
		return false
	}
	radius := 1.
	if e.Kind == "gate" {
		radius = gateUseKM + e.rim() + p.ship.rim()
	}
	intercept := !p.pass.leg && p.Action == "jump"
	center := axis3{e.X, e.Y, e.Z}
	// A successful release must never enter a second forecasting path.
	var b manoeuvre
	guide, soft := p.guide, progressive(p.Action)
	// Heavy hulls can still be approaching the structure at tick 192.
	for i := 0; i < 192+int(math.Ceil(5*m.tau/flightStep)); i++ {
		if i != 0 {
			m = p.localDrive(p.flightHandling().cruise(i <= p.poweredTicks()))
		}
		var order axis3
		if intercept {
			toward := center.sub(pos)
			if toward.length() <= radius {
				return false
			}
			u := toward.direction()
			side := v.sub(u.mul(v.dot(u)))
			order = toward.sub(side.mul(m.tau)).direction().mul(m.limit)
		} else {
			if goal.sub(pos).length() < 1e-7 && v.length() < 1e-8 {
				return false
			}
			order = b.orderFor(m, goal, pos, v, soft)
			if soft {
				var limited bool
				order, limited = guide.apply(m, v, order)
				if limited {
					b = manoeuvre{}
				}
			}
		}
		next := f.step(pos, v, m, order)
		if next.contacts != 0 {
			return !intercept || next.first.sub(center).length() > radius+1e-7
		}
		pos, v = next.pos, next.v
	}
	return false
}

// Recheck safety when power changes during a capture. A trim command
// must not reset the range, orbit normal or the current velocity.
func (p *pilot) reviewPass() {
	if p.pass.braking {
		return
	}
	if p.Action == "orbit" && !p.pass.capture {
		p.pass.inspect = true
	} else if helmSteers(p.Action) || p.Action == "dock" || p.Action == "jump" {
		p.pass.planned, p.pass.leg, p.pass.apron = false, false, false
	}
}

// A far-side approach around an entire station may have no single turn
// that sees both ends. Search a pair of turns, anywhere from a tight
// dogleg around a crane to a tangent passing the whole city. Each of the
// three legs must clear the actual ship and stay in this flight volume.
func (f freeFlight) clearFlank(start, end axis3) (axis3, axis3, bool) {
	var a, b axis3
	delta := end.sub(start)
	if f.body.model == nil || f.body.occupied(end, f.radius) || delta.length() < .001 {
		return a, b, false
	}
	side := normalTo(delta.direction()).direction()
	up := delta.direction().cross(side)
	best := math.Inf(1)
	for i := 0; i < 24; i++ {
		sn, cs := math.Sincos(math.Pi * float64(i) / 12)
		dir := side.mul(cs).add(up.mul(sn))
		for _, gap := range [...]float64{.4, .8, 1.6, 2.4, 3.4, 4.6, 6, 8, 11, 14, 18, 23, 29, 36, 46, 56, 68, 82, 100} {
			if 2*gap+delta.length() >= best {
				break
			}
			offset := dir.mul(gap)
			p, q := start.add(offset), end.add(offset)
			margin := f.radius + .003
			if !f.holds(p) || !f.holds(q) || f.body.cast(start, offset, margin).hit() || f.body.cast(end, offset, margin).hit() || f.body.cast(p, delta, margin).hit() {
				continue
			}
			a, b, best = p, q, 2*gap+delta.length()
			break
		}
	}
	if !math.IsInf(best, 1) {
		return a, b, true
	}
	// A reinstated pilot can be above a ledge or between two ribs.
	// First reverse a clear ray out of the pocket, then turn for port.
	// Prefer short straight exits to the flank in the station plane.
	from := start.sub(f.body.center)
	flat := axis3{from.x, from.y, 0}.direction()
	for i := -3; i < 32; i++ {
		dir := flat
		if i == -2 {
			dir = axis3{z: 1}
		}
		if i == -1 {
			dir = from.direction()
		}
		if i >= 0 {
			z := (float64(i)+.5)/16 - 1
			sn, cs := math.Sincos(float64(i) * 2.3999632297)
			r := math.Sqrt(1 - z*z)
			dir = axis3{cs * r, sn * r, z}
		}
		eye := f.body.center.add(dir.mul(f.body.model.reach + 1 + f.radius))
		step := eye.sub(start).direction()
		if i == -3 {
			step = flat
		}
		for _, dist := range [...]float64{1.7, 4.9, 11, 23, 42, 72} {
			p := start.add(step.mul(dist))
			if !f.holds(p) || f.body.cast(start, p.sub(start), f.radius+.001).hit() {
				break
			}
			if !f.body.cast(p, end.sub(p), f.radius+.002).hit() {
				return p, p.add(end.sub(p).mul(.5)), true
			}
			if q, ok := f.bend(p, end); ok {
				return p, q, true
			}
		}
	}
	return a, b, false
}
