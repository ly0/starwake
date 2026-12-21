package transport

import (
	"time"

	"starwake/internal/sim"
)

// The private lesson never bypasses the multiplayer consent or flight
// handlers. The instructor makes decisions only for simulated crew.
func (r *classroom) wingOrder(c sim.Command, now time.Time) {
	p := r.crew[0]
	f := &r.server.fleets
	switch c.Mode {
	case "offer":
		if now.Sub(r.lastOffer) < 750*time.Millisecond {
			p.problem("发送过于频繁")
			return
		}
		r.lastOffer = now
		switch r.course.Lesson().Completed {
		case 0:
			if c.Formation.Shape < 1 || c.Formation.Shape > 4 {
				p.problem("去程请试用球阵、平阵、幕墙或箭阵")
				return
			}
		case 1:
			if c.Value != 0 || c.Formation.Shape != 5 {
				p.problem("返航请选出发空间站与保持相对位置")
				return
			}
		}
	case "fire":
		if d := f.flights[p.team]; d != nil && len(d.pilots) < len(r.crew) {
			p.problem("等待 11 艘僚舰全部确认")
			return
		}
	case "leave":
	default:
		p.problem("请由领航舰发起同行")
		return
	}
	f.sail(p, c, now)
}
func (r *classroom) wingStep(now time.Time) {
	f := &r.server.fleets
	f.departures(now)
	code := r.crew[0].team
	d := f.flights[code]
	if d == nil || !d.release.IsZero() || len(d.pilots) >= len(r.crew) {
		return
	}
	next := r.crew[len(d.pilots)]
	f.sail(next, sim.Command{Op: "wing", Mode: "join", Origin: d.System + 1, Item: d.From, Value: d.To, Ref: d.Ref, Note: code, Slot: d.Edition, Formation: d.Formation}, now)
}
