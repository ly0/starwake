package sim

import (
	"encoding/binary"
)

// A pilot can cover over a kilometre in one tick, including when a
// pulse expires. Query the entire segment in local mesh coordinates.
// A sphere swept against the triangles visits both sides of the skin
// and the edges and vertices of open or very thin structures.
type touch struct {
	fraction float64
	normal   axis3
}

func (h touch) hit() bool { return h.normal != (axis3{}) }

type metalSweep struct {
	mesh         *metalMesh
	start, delta axis3
	extent       float64
	stop         touch
	overlap      bool
}

// First intersect the line with the node's expanded slabs. A slab hit
// only qualifies a triangle for a distance test, it is not a collision.
func clipPlane(lo, hi, p, d, first, last float64) (float64, float64) {
	if d == 0 {
		if p < lo || p > hi {
			return 1, -1
		}
		return first, last
	}
	if d < 0 {
		lo, hi = hi, lo
	}
	return max(first, (lo-p)/d), min(last, (hi-p)/d)
}
func (q *metalSweep) enters(b metalBox) bool {
	u, r := q.mesh.unit, q.extent
	a, c := clipPlane(float64(b.lo[0])*u-r, float64(b.hi[0])*u+r, q.start.x, q.delta.x, 0, q.stop.fraction)
	if a > c {
		return false
	}
	a, c = clipPlane(float64(b.lo[1])*u-r, float64(b.hi[1])*u+r, q.start.y, q.delta.y, a, c)
	if a > c {
		return false
	}
	a, c = clipPlane(float64(b.lo[2])*u-r, float64(b.hi[2])*u+r, q.start.z, q.delta.z, a, c)
	if a > c {
		return false
	}
	// Slab dilation has square corners. A very large ship close to a
	// station can fall inside every expanded slab without ever touching
	// the node. Compute a conservative squared Euclidean lower bound
	// between the unexpanded box and the clipped centre segment.
	if r < .25 {
		return true
	}
	p := q.start.add(q.delta.mul(a))
	v := q.start.add(q.delta.mul(c))
	gap := func(k int, x, y float64) float64 {
		return max(0., float64(b.lo[k])*u-max(x, y), min(x, y)-float64(b.hi[k])*u)
	}
	x, y, z := gap(0, p.x, v.x), gap(1, p.y, v.y), gap(2, p.z, v.z)
	return x*x+y*y+z*z <= r*r+1e-9
}

func vertexAt(f []byte, u float64) axis3 {
	return axis3{
		float64(int16(binary.LittleEndian.Uint16(f))) * u,
		float64(int16(binary.LittleEndian.Uint16(f[2:]))) * u,
		float64(int16(binary.LittleEndian.Uint16(f[4:]))) * u,
	}
}
func (q *metalSweep) visit(node int32, begin, end int) {
	b := q.mesh.boxes[node]
	if !q.enters(b) {
		return
	}
	if b.right != 0 {
		mid := (begin + end) / 2
		q.visit(node+1, begin, mid)
		if q.stop.fraction > 0 {
			q.visit(b.right, mid, end)
		}
		return
	}
	u := q.mesh.unit
	left := q.mesh.faces[18*begin : 18*end]
	for len(left) > 0 {
		a, b, c := vertexAt(left, u), vertexAt(left[6:], u), vertexAt(left[12:], u)
		q.triangle(a, b, c)
		if q.stop.fraction == 0 {
			return
		}
		left = left[18:]
	}
}

func segmentPoint(p, a, b axis3) axis3 {
	edge := b.sub(a)
	d := edge.dot(edge)
	if d == 0 {
		return a
	}
	return a.add(edge.mul(max(0., min(1., p.sub(a).dot(edge)/d))))
}

// Return the nearest point on the *finite* triangle, not its plane.
// A few deliberately tiny details become a line after quantisation.
func meshPoint(p, a, b, c axis3) axis3 {
	ab, ac, ap := b.sub(a), c.sub(a), p.sub(a)
	d1, d2 := ab.dot(ap), ac.dot(ap)
	if d1 <= 0 && d2 <= 0 {
		return a
	}
	bp := p.sub(b)
	d3, d4 := ab.dot(bp), ac.dot(bp)
	if d3 >= 0 && d4 <= d3 {
		return b
	}
	cp := p.sub(c)
	d5, d6 := ab.dot(cp), ac.dot(cp)
	if d6 >= 0 && d5 <= d6 {
		return c
	}
	vc := d1*d4 - d3*d2
	vb := d5*d2 - d1*d6
	va := d3*d6 - d5*d4
	if vc <= 0 && d1 >= 0 && d3 <= 0 && d1 > d3 {
		return a.add(ab.mul(d1 / (d1 - d3)))
	}
	if vb <= 0 && d2 >= 0 && d6 <= 0 && d2 > d6 {
		return a.add(ac.mul(d2 / (d2 - d6)))
	}
	if va <= 0 && d4 >= d3 && d5 >= d6 && d4-d3+d5-d6 > 0 {
		return b.add(c.sub(b).mul((d4 - d3) / (d4 - d3 + d5 - d6)))
	}
	if sum := va + vb + vc; sum > 1e-24 {
		return a.add(ab.mul(vb / sum)).add(ac.mul(vc / sum))
	}
	// Degenerate triangle. Treat its longest edge as a capsule spine.
	if ab.dot(ab) > ac.dot(ac) {
		if bc := b.sub(c); bc.dot(bc) > ab.dot(ab) {
			return segmentPoint(p, b, c)
		}
		return segmentPoint(p, a, b)
	}
	if bc := b.sub(c); bc.dot(bc) > ac.dot(ac) {
		return segmentPoint(p, b, c)
	}
	return segmentPoint(p, a, c)
}

// At each closest point the support plane separates the entire triangle
// from the sphere. Advancing just to that plane cannot skip the first hit.
// The face case needs one advance. For an edge or corner the planes
// converge from outside, even when both endpoints are in clear space.
func (q *metalSweep) triangle(a, b, c axis3) {
	at := 0.
	for n := 0; n < 32; n++ {
		p := q.start.add(q.delta.mul(at))
		normal := p.sub(meshPoint(p, a, b, c))
		r := normal.length()
		if q.overlap {
			if r <= q.extent {
				q.stop = touch{0, normal.direction()}
			}
			return
		}
		closing := -normal.dot(q.delta)
		if closing <= 0 {
			return
		}
		if r <= q.extent+1e-10 {
			q.stop = touch{at, normal.mul(1 / r)}
			return
		}
		at += (r - q.extent) * r / closing
		if at > q.stop.fraction {
			return
		}
	}
}

func (s structure) cast(start, delta axis3, radius float64) touch {
	if s.model == nil {
		return touch{}
	}
	p := start.sub(s.center)
	var line touch
	if s.model.cable {
		line = s.cableStrike(p, delta, radius)
	}
	// Avoid even the coordinate change on distant grids.
	if reach := radius + s.model.reach + delta.length(); p.dot(p) > reach*reach {
		return line
	}
	q := metalSweep{mesh: s.model, start: s.local(p), delta: s.local(delta), extent: radius, overlap: delta == (axis3{})}
	q.stop.fraction = 1
	q.visit(0, 0, s.model.count)
	if q.stop.hit() {
		q.stop.normal = s.world(q.stop.normal)
	}
	if line.hit() && (!q.stop.hit() || line.fraction < q.stop.fraction) {
		return line
	}
	return q.stop
}
func (s structure) occupied(at axis3, radius float64) bool {
	return s.cast(at, axis3{}, radius).hit()
}
