package sim

import "math"

// Ships in this release share an exit instant and velocity. During the
// natural coast the higher time constant always gives the higher speed.
// Thus their signed radial difference varies monotonically between its
// two endpoint values. The angular term can only shrink. This tighter
// bound does not apply to unrelated traffic with independent clocks.
func (q arrivalHull) alongside(other arrivalHull) bool {
	start, end := q.hi-other.hi, q.lo-other.lo
	radial := max(0., min(start, end), min(-start, -end))
	d := q.direction.sub(other.direction)
	gap := max(receivingGap, q.radius+other.radius+.06)
	return radial*radial+q.lo*other.lo*d.dot(d) >= gap*gap
}

// A close wing is free to rotate on a sphere. A directed wing must preserve
// its orientation as well as its distances, especially when relaying an
// existing formation. Translate the whole layout by a single vector.
// Called only on commit, with the same locks as fitApproach.
func (z *sector) placeWing(l ConvoyLeg, line wingLine, seats []WingSeat) error {
	hub := radialAnchor(l.System, l.To)
	centre := axis3{hub.X, hub.Y, hub.Z}
	var body structure
	if dest := exitAt(l.System, l.To); dest >= 0 {
		body = gateBody(l.System, l.To, dest)
	} else {
		hub.Variant = codex.Sectors[l.System%len(codex.Sectors)].PortClass
		body = portBody(l.System, l.To, &hub)
	}
	limit := chartLimit(l.System, l.To)
	members := line.hulls[:line.count]
	var largest float64
	for _, h := range members {
		largest = max(largest, h.size)
	}
	// The rows have different depths. One bounded query covers the whole
	// receiving chart, including other ships' pending braking segments.
	outer := limit*math.Sqrt(3) + centre.length()
	var local [2*SectorLimit + 8]arrivalHull
	traffic := z.approachTraffic(l.To, &hub, outer, largest, outer, local[:0])
	anchor := func(dir axis3, extra float64) axis3 {
		var r float64
		for _, h := range members {
			r = max(r, h.size+h.run-h.offset.dot(dir))
		}
		return centre.add(dir.mul(gateDropKM + hub.rim() + r + extra))
	}
	nominal := anchor(line.frame.aft, 0)
	var reserved [FleetLimit]arrivalHull
	free := false
	try := func(origin axis3) bool {
		for i, h := range members {
			pt := origin.add(h.offset)
			if !occupies(limit, pt.x, pt.y, pt.z) {
				return false
			}
			v := pt.sub(centre)
			hi := v.length()
			lo := hi - h.run
			dir := v.direction()
			reserved[i] = arrivalHull{dir, h.size, lo, hi}
			for _, q := range reserved[:i] {
				if !q.alongside(reserved[i]) {
					return false
				}
			}
		}
		free = true
		for i, r := range reserved[:line.count] {
			for _, q := range traffic {
				if !q.clearOf(r.direction, r.lo, r.hi, r.radius) {
					return false
				}
			}
			// Both ends must be on the same outside face of the swept
			// structure. A centre gap alone misses long piers and spars.
			pt := origin.add(members[i].offset)
			if !body.wingClear(pt, r.direction.mul(-members[i].run), r.radius+.012) {
				return false
			}
		}
		shift := int(math.Round(origin.sub(nominal).length() * 1000))
		for i, h := range members {
			pt := origin.add(h.offset)
			seats[i] = WingSeat{Pilot: seats[i].Pilot, X: pt.x, Y: pt.y, Z: pt.z, ShiftM: shift}
		}
		return true
	}
	// Retain the inbound course wherever possible. Spread candidate
	// directions over the sphere with a bounded amount of work per party.
	for _, extra := range [...]float64{0, 4, 12, 32, 64} {
		if try(anchor(line.frame.aft, extra)) {
			return nil
		}
		for i := 0; i < len(approachTurns); i += 32 {
			t := approachTurns[i]
			dir := line.frame.grid(axis3{t.x * t.sin, t.y * t.sin, t.cos})
			if try(anchor(dir, extra)) {
				return nil
			}
		}
	}
	if !free {
		return errNoSeparation
	}
	return errApproachBusy
}

func (s structure) wingClear(start, delta axis3, radius float64) bool {
	a := start.sub(s.center)
	if a.length() > s.model.reach+radius+delta.length() {
		return true
	}
	p, d := s.local(a), s.local(delta)
	for i, n := range serviceNormals {
		if p.dot(n)+min(0., d.dot(n)) >= s.model.guides[i]+radius {
			return true
		}
	}
	return false
}
