package sim

import "math"

// Assign the endpoint once, on the existing approach path. The sensor
// solution and the industrial timer still refer to the deposit itself.
// Manoeuvres, braking and obstacle avoidance remain under the usual helm.
// Idle ships in the working area are not moved to make room for new ones.
func (z *sector) workingArm(p *pilot, e *Entity, primary axis3) axis3 {
	if p == nil || e.Kind != "asteroid" || primary.length() < 1.29 {
		return primary
	}
	type neighbor struct {
		offset axis3
		gap    float64
	}
	var local [8]neighbor
	occupied := local[:0]
	hulls := portLibrary()
	radius := hulls.radius[p.Class] + hullPadding
	center := axis3{e.X, e.Y, e.Z}
	add := func(point axis3, r float64) {
		// Positions and reserved arms are centre offsets. Include another
		// hull whenever it can reach this ship's entire transfer sphere.
		if point.length() > max(3., p.ship.rim()+e.rim()+collectionKM+max(.52, radius+r+.12)) {
			return
		}
		// Keep space for two fully extended workheads. Larger ships use
		// their calibrated hull spheres, including the larger of the two bows.
		occupied = append(occupied, neighbor{point, max(.52, radius+r+.12)})
	}
	for _, q := range z.pilots {
		if q == p || q.Docked || q.masked() || q.crossing() {
			continue
		}
		if q.Action == "mine" && q.Target == e.ID && q.approachSet {
			add(q.arm, hulls.radius[q.Class]+hullPadding)
		} else if q.velocity == (axis3{}) {
			add(q.position().sub(center), hulls.radius[q.Class]+hullPadding)
		}
	}
	for j := range z.crew {
		a := &z.crew[j]
		if a.Kind != "trader" || a.Variant != 2 || a.Target != e.ID || a.HP <= 0 {
			continue
		}
		point := axis3{a.X, a.Y, a.Z}
		if lane := a.helm.lane; lane != nil && lane.center == center {
			point = lane.stop
		}
		add(point.sub(center), hulls.traffic[trafficHull(&a.Entity)]+hullPadding)
	}
	if len(occupied) == 0 {
		return primary
	}
	free := func(arm axis3) float64 {
		best := 1.0
		for _, n := range occupied {
			d := arm.sub(n.offset)
			best = min(best, d.dot(d)/(n.gap*n.gap))
		}
		return best
	}
	best, score := primary, free(primary)
	if score >= 1 {
		return primary
	}
	dir := primary.direction()
	side := normalTo(dir).direction()
	up := dir.cross(side).direction()
	f := p.flightSpace()
	pos := p.position()
	// Cover the visible cap. Stay on the near side, within the 2 km
	// collection sphere. In dense traffic keep the best reachable gap.
	for layer, shell := range [][2]float64{{.46, 1.30}, {.88, 1.37}, {1.19, 1.62}, {.61, 1.78}} {
		n := 6 * (layer + 1)
		s, c := math.Sincos(shell[0])
		for j := 0; j < n; j++ {
			v, h := math.Sincos((float64(j) + .5) * 2 * math.Pi / float64(n))
			arm := dir.mul(c).add(side.mul(h * s)).add(up.mul(v * s)).mul(shell[1] + p.ship.rim() + e.rim())
			merit := free(arm)
			if merit <= score {
				continue
			}
			aim := center.add(arm)
			if !z.inside(aim.x, aim.y, aim.z) || f.body.occupied(aim, radius+.012) || f.body.cast(pos, aim.sub(pos), radius).hit() {
				continue
			}
			best, score = arm, merit
			if score >= 1 {
				return arm
			}
		}
	}
	return best
}
