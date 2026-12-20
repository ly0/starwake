package sim

// A vector is relative to the server's current squadron position. It is
// committed once. Neither the ship nor a moving camera drags the result.
// Grid, pilot, hull and docking state are checked by wingReply before this.
func (z *sector) squadGoal(p *pilot, d *sortie, c Command) (axis3, string) {
	if c.Slot <= 0 || c.Ref != 0 || c.Target != "" || c.RunID <= 0 || c.RunID != d.flightID || d.tube <= 0 || d.Principal != p.ID || z.objects[d.ID] != &d.Entity {
		return axis3{}, "请重新选择一支已放飞的舰载机中队"
	}
	if d.mode == "recall" || d.recovery != nil || d.amount > 0 {
		return axis3{}, "中队正在返航"
	}
	if d.post != 0 && (d.post != z.commandPost || !z.canProject(p)) {
		return axis3{}, "请先取得建筑操控权"
	}
	delta := axis3{c.X, c.Y, c.Z}
	at := flightCenter(&d.Entity).add(delta)
	f := z.trafficSpace(&d.Entity)
	if !f.holds(at) || delta.length() < .005 {
		return axis3{}, "中队航点超出航区或不足 5 米"
	}
	if !z.openVector(p, d, z.airHost(p, d), f, at) || f.body.inPlating(at) {
		return axis3{}, "中队航点被舰体或设施占用"
	}
	return at, ""
}

func (z *sector) openVector(p *pilot, d *sortie, home *Entity, f freeFlight, end axis3) bool {
	room := wingSpace(p, &d.npc, home, nil)
	room.hull += .03
	return room.open(end) && !f.body.occupied(end, f.radius+.015)
}

func (z *sector) flyToPoint(p *pilot, d *sortie, home *Entity, vel envelope) {
	f := z.trafficSpace(&d.Entity)
	start := flightCenter(&d.Entity)
	end := d.destination
	if !z.openVector(p, d, home, f, end) {
		d.mode, d.Action = "hold", "idle"
		d.helm.burn, d.helm.lane = manoeuvre{}, nil
		if p != nil {
			p.notice("中队航点已被占用 · 停止推进")
		}
		wingSpace(p, &d.npc, home, nil).sweep(&d.npc, f, start)
		return
	}
	d.Action, d.Target = "approach", ""
	room := wingSpace(p, &d.npc, home, nil)
	// Use the normal obstacle pilot until a direct braking arc fits.
	// Keeping the last leg fixed permits the same bounded, zero-terminal-
	// velocity arrival used by the ship's own point order.
	if d.helm.lane != nil || room.waypoint(start, end) != end || f.body.cast(start, end.sub(start), f.radius+.008).hit() {
		z.steerFlight(p, &d.npc, home, nil, vel, end)
		return
	}
	m := z.slowNPC(&d.Entity, z.windDrive(&d.Entity, vel))
	_, done := d.helm.land(f, &d.Entity, &Entity{X: end.x, Y: end.y, Z: end.z}, m, 0)
	room.sweep(&d.npc, f, start)
	if done && end.sub(flightCenter(&d.Entity)).length() < 1e-8 && d.helm.velocity.length() < 1e-8 {
		d.mode, d.Action = "hold", "idle"
		d.destination = axis3{}
		z.fresh = true
	}
}
