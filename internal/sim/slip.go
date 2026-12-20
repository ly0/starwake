package sim

import "math"

const (
	alignTicks = spoolTicks
	slipCost   = 35
	slipMinKM  = 150.0
	localFix   = "personal-mark"
)

// Test the departure baseline before changing orders or consuming energy.
// At exactly 150 km, acceleration can take the ship inside this boundary
// during alignment. The launch point and standoff are separate concerns.
func (p *pilot) canSlipTo(end *Entity) bool {
	if p.grid != nil && p.grid.firmament(p, "slip") {
		return false
	}
	if !(distance(&p.ship, end) >= slipMinKM) {
		p.notice("滑跃至少需要 150 km，近距离请常规推进")
		return false
	}
	if p.Energy < slipCost {
		p.notice("滑跃需要 35 点能量")
		return false
	}
	return true
}

// Copy on acceptance: a rename, removal or index shift cannot steer a ship.
func (z *sector) alignBookmark(p *pilot, c Command) {
	q := p.flightMark(c)
	if q == nil || c.Item != z.info.Orbit || q.ID != z.info.ID || q.Orbit != z.info.Orbit || !z.inside(q.X, q.Y, q.Z) {
		p.notice("航标已变更或不在本航区，请重新选择")
		return
	}
	end := Entity{ID: localFix, Kind: "bookmark", Name: q.Name, X: q.X, Y: q.Y, Z: q.Z}
	p.slipToMark(end)
}
func (p *pilot) slipToMark(end Entity) {
	if !p.canSlipTo(&end) {
		return
	}
	p.holdFire()
	p.course("align", localFix)
	p.slipEnd = end
	p.beginAlignment(separationVector(&p.ship, &end), 0)
}

func (z *sector) aimPoint(p *pilot) *Entity {
	if p.Action == "slip" || p.Action == "align" && p.Target == localFix {
		return &p.slipEnd
	}
	return z.objects[p.Target]
}

// Only stationary reference points can be selected. Movement remains in the
// sector's ordinary coordinate space for the whole flight, including combat.
func (p *pilot) advanceSlip(target *Entity, m envelope) {
	if p.Action == "align" {
		direction := separationVector(&p.ship, target)
		var pier pierAdvice
		arrival := *target
		if p.slipDock > 0 && target.Kind == "habitat" && target.ID == postID(p.slipDock) {
			radius := target.rim() + p.ship.rim() + 2
			if line, offset, ok := incomingPier(target.Variant, target.Face, target.rim(), radius, direction.mul(-1)); ok {
				point := flightCenter(target).add(offset)
				arrival.X, arrival.Y, arrival.Z = point.x, point.y, point.z
				direction = point.sub(p.position())
				pier = line.advice(target.Variant, 2000)
			}
		}
		p.turn.to = p.face.turned(direction)
		ready := p.lineUp(m)
		if p.Action != "align" {
			return
		}
		// A very fast ship may already be inside the public stand-off by
		// the time it's ready. Do not reverse the slip or charge for it.
		if p.Target != localFix && distance(&p.ship, target) <= max(2., p.slipStandOff) {
			p.stop()
			p.notice("已进入目标近场，取消滑跃")
			return
		}
		if !ready {
			return
		}
		// Repair and boost may have consumed energy during alignment.
		if p.Energy < slipCost {
			p.stop()
			p.notice("能量不足，滑跃已取消")
			return
		}
		if !p.clearSlip(target) {
			return
		}
		// Check the 150 km command range only at acceptance. Alignment
		// and the requested stand-off both shorten the actual flight.
		metres := 1000 * centerDistance(&p.ship, target)
		gap := 0.
		if pier.Berth > 0 {
			gap = 2.
			metres = 1000 * direction.length()
		} else if target.ID != localFix {
			gap = max(2., p.slipStandOff)
			metres -= 1000 * (gap + target.rim() + p.ship.rim())
		}
		var contact *netContact
		if o := p.approachNet; o.book != nil && metres > 0 {
			destination := p.position().add(direction.direction().mul(metres / 1000))
			delta := destination.sub(o.from)
			at, edge := o.crossing(mouth{p.grid.realm(), p.grid.info.Orbit}, destination, delta.direction(), delta.length())
			if edge != nil {
				arrival = Entity{ID: localFix, Kind: "bookmark", Name: "牵滞场边界", X: at.x, Y: at.y, Z: at.z}
				if !p.clearSlip(&arrival) {
					return
				}
				move := at.sub(p.position())
				if move.dot(delta) <= 0 || move.length() < .01 {
					p.stop()
					p.notice("已抵达牵滞场边界，未扣除电容")
					return
				}
				metres, gap, pier, contact = move.length()*1000, 0, pierAdvice{}, edge
			}
		}
		spec := p.flightSpec()
		f := flightEnvelope(metres, spec.Rate, spec.Cruise)
		if f == nil {
			p.stop()
			p.notice("落点过近，取消滑跃，未扣除电容")
			return
		}
		f.Kind, f.Gap, f.Metres = "local", int(math.Round(gap*1000)), metres
		p.Energy -= slipCost
		p.point.X, p.point.Y, p.point.Z = p.ship.X, p.ship.Y, p.ship.Z
		p.slipEnd = arrival
		f.Pier = pier
		f.Intercept = contact
		f.Screened = p.approachNet.screened
		if contact != nil {
			p.notice(contact.message())
			p.slipDock, p.GateMode, p.OrbitKM, p.slipStandOff = 0, "", 0, 0
		}
		p.rest()
		requested := p.OrbitKM
		p.course("slip", arrival.ID)
		p.OrbitKM, p.Inbound = requested, f
		p.Speed = int(math.Round(f.Entry))
		return
	}
	// The launch point, landing and motion law are fixed together.
	// Evaluate absolute position to avoid accumulating integration drift.
	f := p.Inbound
	if f == nil || f.Kind != "local" || f.Ticks <= 0 {
		p.stop()
		return
	}
	p.slipTicks++
	p.Phase = float64(p.slipTicks) / float64(f.Ticks)
	chord := separationVector(&p.point, target)
	dir := chord.direction()
	travel := f.Metres / 1000 * f.fraction(p.Phase, f.Metres)
	at := axis3{p.point.X, p.point.Y, p.point.Z}.add(dir.mul(travel))
	fixed := p.Target == localFix
	if fixed && p.slipTicks == f.Ticks {
		at = axis3{target.X, target.Y, target.Z}
	}
	p.Speed = int(math.Round(f.speed(p.Phase)))
	p.ship.X, p.ship.Y, p.ship.Z = at.x, at.y, at.z
	if p.slipTicks == f.Ticks {
		p.face = p.face.turned(dir)
		p.velocityAt(dir.mul(f.Exit / 1000))
		// target points into p.slipEnd. Stopping clears that field.
		end := *target
		name, mode, dest, dock := end.Name, p.GateMode, p.dest, p.slipDock
		p.stop()
		if f.Intercept != nil {
			p.notice(f.Intercept.message())
			return
		}
		if dock > 0 && end.Kind == "habitat" && end.ID == postID(dock) {
			p.grid.beginCitadel(p, dock, p.grid.world.now())
			if p.Action == "dock" {
				p.landing.pier = f.Pier
			}
		} else if mode != "" && end.Kind == "gate" {
			p.course("jump", end.ID)
			p.GateMode, p.dest = mode, dest
			p.notice(gateLegText(mode, distance(&p.ship, &end)))
		} else if fixed {
			p.notice("定点滑跃完成 · " + name)
		} else {
			p.notice("滑跃完成，已抵达" + name + "附近")
		}
	}
}
