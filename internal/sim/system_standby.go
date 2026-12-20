package sim

// Keep the cold timers on the hull which incurred them. A ship change
// must neither reset a jump drive nor block a different ship's sockets.
// Entries are detached immutable values, including during an async save.
// The stored epoch is civil time. The active controller uses simulation ticks.
func (v *systemView) cooling(ms int64) bool {
	for _, r := range v.Runs {
		if ms < v.At+int64((r.Left+r.Cool)*TickMS) {
			return true
		}
	}
	return false
}
func (p *pilot) savedStandby() (out []*systemView) {
	if len(p.standby) == 0 || p.grid == nil {
		return nil
	}
	ms := p.grid.world.gateTime()
	for _, v := range p.standby {
		if v.cooling(ms) {
			out = append(out, v)
		}
	}
	return out
}
func (p *pilot) resumeStandby(serial int64, views []*systemView, ms int64) bool {
	if serial < 0 || serial >= 1<<52 || len(views) > hullCount {
		return false
	}
	p.systemSerial = serial
	if len(views) == 0 {
		return true
	}
	var known [hullCount]bool
	for _, v := range views {
		if v == nil || v.Hull < legacyShips && starterCell(v.Hull) == 0 || v.Hull >= hullCount || known[v.Hull] || v.Hull == p.Active ||
			v.Anchor != 0 || v.Exhaust != 0 || v.Arrest != 0 || v.Snare != 0 || len(v.Buffs) != 0 || len(v.Runs) == 0 {
			return false
		}
		known[v.Hull] = true
		for _, r := range v.Runs {
			if !r.Cold || r.Key > serial || r.Gate != 0 || r.System != 0 || r.Charge != 0 || r.Delay != 0 {
				return false
			}
		}
		// A cold timer carries no live references or authorization.
		blank := pilot{}
		blank.Active = v.Hull
		if !blank.resumeSystems(v, ms) {
			return false
		}
		if v.cooling(ms) {
			p.standby = append(p.standby, v)
		}
	}
	return true
}
func (p *pilot) changeSystemHull() {
	if p.service.mask != 0 && p.service.hull != p.Active {
		p.service = mobileBayAccess{}
	}
	if p.systems == nil && len(p.standby) == 0 {
		return
	}
	if p.systems != nil && p.systems.hull == p.Active && !p.inCapsule() {
		return
	}
	if p.grid == nil {
		p.systems = nil
		p.Systems = nil
		return
	}
	ms := p.grid.world.gateTime()
	var keep []*systemView
	if k := p.systems; k != nil {
		v := &systemView{Hull: k.hull, At: ms}
		for i := range k.slots {
			r := k.slots[i].runRecord
			if r.ID == 0 || r.Left+r.Cool == 0 {
				continue
			}
			v.Runs = append(v.Runs, runRecord{Slot: i, ID: r.ID, Key: r.Key, Length: r.Length, Left: r.Left, Cool: r.Cool, Cold: true})
		}
		if len(v.Runs) > 0 {
			keep = append(keep, v)
		}
		p.systems = nil
		p.Systems = nil
	}
	for _, v := range p.standby {
		if !v.cooling(ms) {
			continue
		}
		if v.Hull == p.Active {
			p.resumeSystems(v, ms)
		} else {
			keep = append(keep, v)
		}
	}
	p.standby = keep
}
