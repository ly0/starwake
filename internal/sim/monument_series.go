package sim

import "math"

// Freeze the selected district at launch. A construction order arriving
// in the middle of a tour must not silently add a new destination.
func (c *descentChart) series(first int) []int {
	m := c.monument(first)
	if m == nil {
		return nil
	}
	route := []int{first}
	for len(route) < 3 {
		var next *monumentFrame
		best := math.Inf(1)
		for _, p := range c.Monuments {
			if p.Index == first || p.Index == m.Index || (p.Index-1)/3 != (first-1)/3 {
				continue
			}
			if d, _ := m.Entry.At.fix(p.Entry.At, c.Radius); d < best {
				best, next = d, p
			}
		}
		if next == nil {
			break
		}
		route = append(route, next.Index)
		m = next
	}
	return route
}

// Every point on the combined flight is expressed in the first building's
// tangent. Steering, velocity and the two cameras can then continue across
// the transfer without interpolation across a change of coordinate system.
func (m *monumentFrame) districtRun(c *descentChart, start axis3, route []int) *cargoRun {
	if len(route) < 2 || len(route) > 3 || route[0] != m.Index {
		return nil
	}
	type segment struct{ lane, visit int }
	var points []axis3
	var tags []segment
	add := func(point axis3, lane, visit int) {
		points = append(points, point)
		tags = append(tags, segment{lane, visit})
	}
	area := (m.Index - 1) / 3
	origin := c.Sites[area].At
	for j, idx := range route {
		current := c.monument(idx)
		if current == nil || (idx-1)/3 != area {
			return nil
		}
		inbound := start
		if j > 0 {
			inbound = current.local(c, current.Entry.At, current.Entry.H)
		}
		controls, added := current.waypoints(c, inbound)
		if j+1 < len(route) {
			// Both passes are complete. Leave the original route before the
			// return leg can enter the cargo ring over A-01.
			controls = controls[:visitThrough+added]
		}
		for i, p := range controls {
			lane := visitLeg(i - added)
			if j+1 < len(route) && lane == 8 {
				lane = 9
			}
			if current != m {
				at, h := current.world(c, p)
				p = m.local(c, at, h)
			}
			dest := idx
			if lane == 9 {
				dest = route[j+1]
			}
			add(p, lane, dest)
		}
		if j+1 == len(route) {
			break
		}
		next := c.monument(route[j+1])
		if next == nil {
			return nil
		}
		// Bend around the pad, following the shorter arc between surveyed
		// bearings. No climb to orbit or return to the launch tower in between.
		from, h0 := current.world(c, axis3{0, 479, 5220})
		to, h1 := next.world(c, axis3{0, 443, 5470})
		a, az := origin.fix(from, c.Radius)
		b, bz := origin.fix(to, c.Radius)
		swing := wrapped(bz - az)
		n := max(3, int(math.Ceil(math.Abs(swing)/.26)))
		for i := 0; i <= n; i++ {
			t := float64(i) / float64(n)
			s, k := math.Sincos(az + t*swing)
			dist := mixHeight(a, b, t)
			at := origin.offsetMeters(dist*s, dist*k, c.Radius)
			h := mixHeight(h0, h1, t) + math.Sin(math.Pi*t)*743
			add(m.local(c, at, h), 9, next.Index)
		}
	}
	r := m.course(c, points, func(i int) (int, int) { return tags[i].lane, tags[i].visit })
	if r != nil {
		r.anchor = m.Index
	}
	return r
}
