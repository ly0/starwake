package sim

// The harbour can be hundreds of kilometres across. A short-range
// squadron must be able to assemble at its assigned pier before a
// freighter calls. Build the same approach as dispatchPier. Never move
// a wing or create a real ship merely by opening the assignment sheet.
type arrivalScreen struct {
	level, berth int
	id           string
	at           axis3
}

func screenPoint(c *escortRoute, tube int) axis3 {
	// A staggered horizontal screen on the seaward side of the hull.
	// Stay clear of the freight lane and of the docking face on final.
	side := axis3{-c.axis.y, c.axis.x, 0}
	offset := float64(tube - 3)
	return flightCenter(&c.vessel).add(c.axis.mul(3.7 + c.vessel.rim() + .31*offset*offset)).add(side.mul(1.48 * offset)).add(axis3{z: .46 * float64((tube%3)-1)})
}

func (z *sector) planScreen(x *stead, d *fireDeck, f *guardWing, order Command, now int64) (func(), string) {
	level := order.Origin
	c := z.convoy
	if level < 1 || level > len(codex.Convoys) {
		return nil, "请选择接应班次"
	}
	if c == nil {
		if order.Target != "" {
			return nil, "该航班已经结束"
		}
		if why := z.inboundBlock(x, now); why != "" {
			return nil, why
		}
		if d.helm.History.Convoys < codex.Convoys[level-1].Need {
			return nil, "护航资历不足"
		}
		c = &escortRoute{post: x.ID, crossing: crossing{Level: level, Arrival: &pierConvoy{}},
			vessel: Entity{Kind: "trader", Variant: 1}}
		c.vessel.RimM = freightRadius(&c.vessel)
		if !z.approachChannel(x, c) {
			return nil, "进场航道占用，请重新选择"
		}
	} else if c.post != x.ID || c.ID != order.Target || c.Level != level || c.ended() || c.Arrival == nil {
		return nil, "请重新核对当前接应航班"
	}
	point := screenPoint(c, f.tube)
	space := z.trafficSpace(&f.Entity)
	if !space.holds(point) || !z.openVector(nil, &f.sortie, &z.posts[x.ID].Entity, space, point) {
		return nil, "航道集结点被占用"
	}
	watch := &arrivalScreen{level, c.Arrival.Berth, c.ID, point}
	return func() {
		f.screen = watch
		f.holdFire()
	}, ""
}

// Rejoin the same ship after engaging a raider. A later departure,
// an operator change or a different berth never inherits this order.
func (z *sector) maintainScreen(f *guardWing) {
	task, c := f.screen, z.convoy
	if task == nil {
		return
	}
	if c == nil && task.id == "" {
		return
	}
	if c == nil || c.ended() || c.post != f.post || c.Level != task.level || c.Arrival == nil || c.Arrival.Berth != task.berth || task.id != "" && task.id != c.ID {
		f.screen = nil
		if f.mode == "screen" {
			f.mode = "hold"
			f.Target = ""
		}
		return
	}
	task.id, task.at = c.ID, screenPoint(c, f.tube)
}
