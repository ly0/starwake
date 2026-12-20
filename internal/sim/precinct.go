package sim

import "math"

// A port's flight grid and its custody key are different coordinates.
// A second citadel in the same grid must never inherit a hangar, the
// first citadel's access policy, or its last approach order.
func (x *stead) preciseOrbit() bool {
	if !x.portPlot() {
		return x.signalTower()
	}
	if !x.plotSystem() || farKind(x.Way) != moored || moorBody(x.Way) != x.Planet || x.Indoor {
		return false
	}
	for _, v := range x.Pad {
		if math.IsNaN(v) || math.Abs(v) > float64(x.plotFence()) || math.Abs(v*1000-math.Round(v*1000)) > 1e-6 {
			return false
		}
	}
	return x.citadelSize() > 0
}

// Preserve a named objective through local align and coast. A manual
// order, loss of the target or interrupted alignment clears it.
func (z *sector) slipAndDock(p *pilot, e *Entity, id int64, now int64) {
	order := Command{Op: "slip", Origin: z.info.ID + 1, Item: z.info.Orbit, Target: e.ID}
	if z.veilBlock(p, order) || z.restricted(p, order) || z.held(p, order.Op, now) {
		return
	}
	if !p.canSlipTo(e) {
		return
	}
	z.command(p, order)
	if p.Action == "align" && p.Target == e.ID {
		p.slipDock = id
		p.notice("滑跃并停靠 · " + e.Name + " · 抵达后再次核对泊位")
	}
}

func (h *clearingHouse) nearestPort(z *sector, p *pilot, now int64) int64 {
	var best, remote int64
	gap := math.Inf(1)
	for _, f := range h.Yards {
		if f.Realm != z.realm() || !(f.management(h, p.ID) || f.Corporation != 0 && h.Network.Rosters[p.ID] == f.Corporation) || f.berthAccess(h, p, now) != "" {
			continue
		}
		if f.Way == z.info.Orbit {
			d := f.distance(z, p)
			if d < gap || d == gap && f.ID < best {
				gap, best = d, f.ID
			}
		} else if remote == 0 || f.ID < remote {
			remote = f.ID
		}
	}
	if best != 0 {
		return best
	}
	return remote
}

// Every dock sees the public sky, but only its own hangar roster.
// There is still one shared body per occupied quay and encoding, including
// passengers moving between two scopes with coincident version numbers.
type quayHall struct {
	guests []Entity
	feed   sceneFeed
}

func (z *sector) addGuest(key int64, e Entity) {
	if z.quayHalls == nil {
		z.quayHalls = make(map[int64]*quayHall)
	}
	hall := z.quayHalls[key]
	if hall == nil {
		hall = &quayHall{}
		z.quayHalls[key] = hall
	}
	hall.guests = append(hall.guests, e)
}
func (hall *quayHall) publish(send func(string, []byte), p *pilot, scene Scene) {
	if (p.compact && hall.feed.packed == nil) || (!p.compact && hall.feed.plain == nil) {
		sky := scene.Entities
		scene.Entities = append(sky[:len(sky):len(sky)], hall.guests...)
	}
	hall.feed.publish(send, p, &scene)
}
func (z *sector) finishHalls() {
	for k, hall := range z.quayHalls {
		if len(hall.guests) == 0 {
			delete(z.quayHalls, k)
			continue
		}
		hall.feed = sceneFeed{stream: hall.feed.stream}
		clear(hall.guests)
		hall.guests = hall.guests[:0]
	}
}
