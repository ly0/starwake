package sim

import "math"

// The optical assembly and the coarse model share this conservative sphere.
// Only the old transponder classes publish zero RIM on the wire.
func approachRadius(e *Entity) float64 {
	if e == nil {
		return 0
	}
	if e.RimM > 0 {
		return e.rim()
	}
	if e.Kind == "player" && e.Class >= 0 && e.Class < vehicleCount {
		return portLibrary().radius[e.Class] + hullPadding
	}
	return padKM
}
func clearance(a, b *Entity, floor float64) float64 {
	return max(floor, approachRadius(a)+approachRadius(b)+.06)
}

// At a station each service follows one straight segment in both
// directions, even when the berth is currently empty. Reserve the whole
// swept capsule, not merely the hull seen in this tick's public snapshot.
type packetLane struct{ start, axis axis3 }
type apronSchedule struct {
	port  int
	lanes []packetLane
}

func (z *sector) packetLanes() []packetLane {
	if z.port.Kind != "station" {
		return nil
	}
	id, way := z.info.ID, z.info.Orbit
	key := id + way*SectorCount
	if z.apronLanes == nil || z.apronLanes.port != key {
		plan := &apronSchedule{port: key}
		for _, l := range sailings()[id] {
			if l.A != key && l.B != key {
				continue
			}
			dir := l.course(id, way)
			plan.lanes = append(plan.lanes, packetLane{l.pier(z, dir), dir})
		}
		z.apronLanes = plan
	}
	return z.apronLanes.lanes
}

func lanesClear(lanes []packetLane, offset axis3, radius float64) bool {
	for _, lane := range lanes {
		v := offset.sub(lane.start)
		nearest := min(packetApronKM, max(0., v.dot(lane.axis)))
		gap := v.sub(lane.axis.mul(nearest))
		if gap.dot(gap) < radius*radius {
			return false
		}
	}
	return true
}

// A deterministic spherical spread for contested aprons. The local X
// direction points away from port. The exact station mesh, rather than
// the horizon of the antenna, decides whether the far side is usable.
var mooringDirections = func() (v [1536]axis3) {
	for i := range v {
		c := 1 - 2*float64(i)/float64(len(v))
		s := math.Sqrt(1 - c*c)
		sn, cs := math.Sincos(float64(i) * 2.399963229728653)
		v[i] = axis3{c, s * sn, s * cs}
	}
	return
}()

// Preserve the original unobstructed exit, then search around the
// transponder. The departure of one pilot may occupy several lanes.
func (z *sector) undockPoint(p *pilot) axis3 {
	hub := axis3{z.port.X, z.port.Y, z.port.Z}
	best := hub.add(axis3{1, -1, 0})
	quality := -1.
	space := freeFlight{z.solid(), portLibrary().radius[p.Class] + hullPadding, z.limitKM()}
	var lanes []packetLane
	var reserve float64
	if p.ship.RimM > 0 {
		lanes = z.packetLanes()
		reserve = p.ship.rim() + portLibrary().traffic[2] + hullPadding + .08
		best = hub.add(hub.sub(space.body.center).direction().mul(p.ship.rim() + .58))
	}
	free := func(a axis3) bool {
		if !z.inside(a.x, a.y, a.z) || !lanesClear(lanes, a.sub(hub), reserve) || space.body.occupied(a, space.radius) {
			return false
		}
		if p.ship.RimM > 0 {
			if a.sub(hub).length() < p.ship.rim()+.16 {
				return false
			}
			for _, e := range z.objects {
				switch e.Kind {
				case "guard", "trader", "pirate", "raider", "warden":
					if e.Docked || e.HP <= 0 {
						continue
					}
					r := p.ship.rim() + portLibrary().traffic[trafficHull(e)] + hullPadding + .08
					diff := a.sub(axis3{e.X, e.Y, e.Z})
					if diff.dot(diff) < r*r {
						return false
					}
				}
			}
		}
		near := math.Inf(1)
		for _, u := range z.pilots {
			if u == p || u.Docked || u.crossing() {
				continue
			}
			gap := clearance(&p.ship, &u.ship, departureGap)
			if u.Action == "castoff" && u.departure.nearAt(a, gap) {
				return false
			}
			d := a.sub(axis3{u.ship.X, u.ship.Y, u.ship.Z})
			near = min(near, d.dot(d)/(gap*gap))
		}
		if near > quality {
			quality = near
			best = a
		}
		return near >= 1
	}
	if free(best) {
		return best
	}
	axis := hub.sub(space.body.center).direction()
	left := normalTo(axis).direction()
	up := axis.cross(left)
	// Try to retain immediate docking eligibility, including for a very
	// large hull. Give the harbour plane priority, then fan out vertically.
	if p.ship.RimM > 0 {
		for _, slack := range [...]float64{.58, .985} {
			span := p.ship.rim() + slack
			for _, c := range [...]float64{.91, .68, .43, .18, 0} {
				s := math.Sqrt(1 - c*c)
				for j := range 16 {
					sn, cs := math.Sincos(float64(j) * math.Pi / 8)
					transverse := left.mul(cs).add(up.mul(sn))
					point := hub.add(axis.mul(c * span)).add(transverse.mul(s * span))
					if free(point) {
						return point
					}
				}
			}
		}
		for _, slack := range [...]float64{.988, 1.045, 1.11, 1.18, 1.26, 1.35, 1.45, 1.6, 1.85, 2.15, 2.65, 3.25, 3.9} {
			span := p.ship.rim() + slack
			for _, v := range mooringDirections {
				dir := axis.mul(v.x).add(left.mul(v.y)).add(up.mul(v.z))
				if point := hub.add(dir.mul(span)); free(point) {
					return point
				}
			}
		}
	}
	out := axis3{-hub.x, -hub.y, 0}.direction()
	side := axis3{out.y, -out.x, 0}
	// Fill a flat row before opening the upper and lower rows.
	for _, r := range []float64{2.35, 3.3, 4.25, 1.40} {
		base := hub.add(out.mul(r))
		for _, h := range [...]int{0, -1, 1, -2, 2, -3, 3} {
			for _, n := range [...]int{0, 1, -1, 2, -2, 3, -3} {
				lane := base.add(side.mul(float64(n) * .95))
				lane.z += float64(h) * .95
				if lane.sub(hub).length() <= 4.88 && free(lane) {
					return lane
				}
			}
		}
	}
	// With capital traffic the whole inner apron can be occupied. Search
	// successive outer moorings on the accessible side of the station.
	for k := 0; k < 9; k++ {
		span := p.ship.rim() + 1 + float64(k)*3.8
		for j := 0; j < 64; j++ {
			c := 1 - float64(j)/64
			sn, cs := math.Sincos(float64(j) * 2.399963)
			transverse := left.mul(sn).add(up.mul(cs))
			point := hub.add(axis.mul(c * span)).add(transverse.mul(math.Sqrt(1-c*c) * span))
			if free(point) {
				return point
			}
		}
	}
	return best
}
