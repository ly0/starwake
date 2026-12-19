package sim

import (
	"math"
	"strconv"
)

// True course in the local grid. Bearing is clockwise from north, altitude
// positive up, both in hundredths of a degree. A nonzero bearing represents
// every direction (north = 36000), reserving a zero pair for legacy files
// and objects that have no attitude.
type heading [2]int

const angleSteps = 18000 / math.Pi
const readyTicks = spoolTicks // reference hull from rest, only for baseline schedules

func wayTarget(to int) string { return "way-" + strconv.Itoa(to) }

var initialHeading = heading{1318, 0}

func (h heading) valid() bool {
	return h[0] > 0 && h[0] <= 36000 && h[1] >= -9000 && h[1] <= 9000
}

func (h heading) turned(v axis3) heading {
	if !h.valid() {
		h = initialHeading
	}
	flat := math.Hypot(v.x, v.y)
	if flat < 1e-9 && math.Abs(v.z) < 1e-9 {
		return h
	}
	if flat >= 1e-9 {
		bearing := int(math.Round(math.Atan2(v.x, v.y) * angleSteps))
		if bearing <= 0 {
			bearing += 36000
		}
		h[0] = bearing
	}
	h[1] = int(math.Round(math.Atan2(v.z, flat) * angleSteps))
	return h
}
func (h heading) vector() axis3 {
	x, y := math.Sincos(float64(h[0]) / angleSteps)
	vertical, horizontal := math.Sincos(float64(h[1]) / angleSteps)
	return axis3{x * horizontal, y * horizontal, vertical}
}

func (h heading) toward(goal heading, u float64) heading {
	if u >= 1 {
		return goal
	}
	if u <= 0 || goal == h {
		return h
	}
	// The unit-vector arc avoids an artificial 360-degree rotation at north.
	// A consistent perpendicular handles antipodal bearings with a stable normal.
	from, to := h.vector(), goal.vector()
	dot := from.dot(to)
	if dot > .99999999 {
		return goal
	}
	tangent := to.sub(from.mul(dot))
	if tangent.length() < 1e-8 {
		tangent = normalTo(from)
	}
	s, c := math.Sincos(math.Acos(max(-1., min(1., dot))) * u)
	return h.turned(from.mul(c).add(tangent.direction().mul(s)))
}

// Orbital ephemerides measure the second coordinate southwards. The server
// grid uses north. Follow the real tangent of the swept departure/arrival
// rather than pointing a docked ship through its host structure.
func foldDirection(track foldTrack, arrival bool) axis3 {
	course := track.to.sub(track.from)
	if arrival {
		if track.back != (axis3{}) {
			course = track.back.mul(-1)
		}
	} else if track.out != (axis3{}) {
		course = track.out
	}
	return axis3{course.x, -course.y, course.z}
}

type steering struct {
	from, to heading
	recover  bool
	runway   axis3
}

func (z *sector) aimDeparture(p *pilot, initial int) {
	p.beginAlignment(foldDirection(z.pilotTrack(p), false), initial)
}

// Prealignment is a flight order. The pilot accelerates and stays on that
// course without spending fold charge until a separately confirmed order.
func (z *sector) standby(p *pilot, to int) {
	if p.run != nil {
		p.notice("计时航程期间不能预先定向")
		return
	}
	if p.Action == "standby" && p.voyage.To == to {
		return
	}
	p.holdFire()
	p.course("standby", wayTarget(to))
	p.voyage = transit{To: to}
	z.aimDeparture(p, 0)
	p.notice("正在定向加速 · " + wayName(p.sector, to))
}
func (z *sector) updateStandby(p *pilot, m envelope) {
	ready := p.Phase >= 1
	if p.lineUp(m) && !ready && p.bound != launchConsent {
		p.notice("定向就绪 · " + wayName(p.sector, p.voyage.To) + " · 巡航中，等待折航指令")
	}
}

func separationVector(a, b *Entity) axis3 {
	return axis3{b.X - a.X, b.Y - a.Y, b.Z - a.Z}
}
func (z *sector) followHeading(p *pilot, old axis3) {
	if p.Docked || p.Action == "standby" || p.Action == "spool" || p.Action == "align" || p.crossing() {
		return
	}
	move := axis3{p.ship.X - old.x, p.ship.Y - old.y, p.ship.Z - old.z}
	if move == (axis3{}) && (p.Action == "mine" || p.Action == "attack" || p.Action == "align") {
		if aim := z.aimPoint(p); aim != nil {
			move = separationVector(&p.ship, aim)
		}
	}
	p.face = p.face.turned(move)
}
