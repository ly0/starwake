package sim

import "math"

// A pilot can resume an old position or fly a larger ship back to an
// existing mark. Only if the hull actually overlaps metal, find a nearby
// clear position visible from outside. Never modify the bookmark itself.
func (f freeFlight) checkedFix(pos axis3) (axis3, bool) {
	s := f.body
	if !s.occupied(pos, f.radius) && !s.inPlating(pos) {
		return pos, false
	}
	best := math.Inf(1)
	result := pos
	for i := -1; i < 32; i++ {
		dir := pos.sub(s.center).direction()
		if i >= 0 {
			z := (float64(i)+.5)/16 - 1
			a := math.Sqrt(1 - z*z)
			sn, cs := math.Sincos(float64(i) * 2.3999632297)
			dir = axis3{cs * a, sn * a, z}
		}
		eye := s.center.add(dir.mul(s.model.reach + 1 + f.radius))
		step := pos.sub(eye)
		h := s.cast(eye, step, f.radius+.02)
		if !h.hit() {
			continue
		}
		q := eye.add(step.mul(h.fraction))
		if d := q.sub(pos).length(); d < best && !s.occupied(q, f.radius) {
			best, result = d, q
		}
	}
	// Outward fallback for a degenerate face at the exact centre.
	if math.IsInf(best, 1) {
		dir := pos.sub(s.center).direction()
		if dir == (axis3{}) {
			dir = s.z
		}
		result = s.center.add(dir.mul(s.model.reach + 1 + f.radius))
	}
	return result, true
}
func (p *pilot) clearSavedFix() {
	if p.Docked {
		return
	}
	if q, adjusted := p.flightSpace().checkedFix(p.position()); adjusted {
		p.ship.X, p.ship.Y, p.ship.Z = q.x, q.y, q.z
		p.notice("舰体与设施重叠，已移至外侧净空处")
	}
}

// A local slip follows a straight chord after alignment. Check it
// before spending charge, including the actual extent of the ship. A
// private slip must keep an exact endpoint, so never shorten it silently.
func (p *pilot) clearSlip(e *Entity) bool {
	f := p.flightSpace()
	if f.body.model == nil {
		return true
	}
	chord := separationVector(&p.ship, e)
	d := chord.length()
	leg := d
	if e.ID != localFix {
		// Cast the same chord that advanceSlip will actually fly. A
		// gate's standoff is measured outward from its service rim.
		leg -= max(2., p.slipStandOff) + e.rim() + p.ship.rim()
	}
	if leg <= 0 {
		return true
	}
	h := f.body.cast(p.position(), chord.mul(leg/d), f.radius)
	if !h.hit() {
		return true
	}
	if !p.automaticSite(e) || h.fraction*leg < .5 {
		p.stop()
		p.notice("滑跃航线受设施遮挡，未扣除电容")
		return false
	}
	p.slipStandOff = d - h.fraction*leg + .1 - e.rim() - p.ship.rim()
	p.notice("已缩短滑跃，将在设施外壁前退出")
	return true
}

// Closed double walls are hollow triangle shells. An old saved centre
// can be between the skins with no face actually crossing the small ship.
// Use zero-width sight lines to avoid treating narrow but open service
// passages or the interior of the loading chamber as enclosed metal.
// Only used for insertions, never for normal flight integration.
func (s structure) inPlating(pos axis3) bool {
	if s.model == nil || s.model.reach <= 2.4 {
		return false
	}
	rel := pos.sub(s.center)
	radius := s.model.reach
	if rel.dot(rel) > radius*radius {
		return false
	}
	visible := func(direction axis3) bool {
		return !s.cast(pos, direction.mul(2*radius+.1), .0001).hit()
	}
	flat := axis3{rel.x, rel.y, 0}.direction()
	for _, direction := range [...]axis3{{z: 1}, {z: -1}, flat, flat.mul(-1), rel.direction()} {
		if visible(direction) {
			return false
		}
	}
	for j := 0; j < 96; j++ {
		sn, cs := math.Sincos(2.3999632297 * float64(j))
		z := float64(j*2+1)/96 - 1
		xy := math.Sqrt(1 - z*z)
		if visible(axis3{cs * xy, sn * xy, z}) {
			return false
		}
	}
	return true
}
