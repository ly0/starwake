package sim

import "math"

// A local, optional controlled departure. Only the harbour master assigns
// the berth and the far end. Even the outside row finishes inside the
// same 5 km apron as a direct undock. Values in km, in the station grid.
const (
	departureLimit = 25
	departureRange = 3.8
	departurePitch = .96
	departureGap   = .88
)

type departureTrack struct {
	start, end axis3
	number     int
}

// The primaries are extensions of the actual beacon-to-station axes,
// not the heading the player happened to have when the ship last docked.
// Number down the centre line first, then open the adjacent rows.
func (z *sector) departureSlot(body structure, number int) departureTrack {
	p := &z.port
	hub := axis3{p.X, p.Y, p.Z}
	out := body.outbound()
	across := axis3{out.y, -out.x, 0}.direction()
	up := axis3{across.y * out.z, -across.x * out.z, across.x*out.y - across.y*out.x}
	offset := [...]float64{0, 1, -1, 2, -2}
	first := hub.add(across.mul(offset[(number-1)%5] * departurePitch)).add(up.mul(offset[(number-1)/5] * departurePitch))
	return departureTrack{first, first.add(out.mul(departureRange)), number}
}

func (a departureTrack) near(q axis3) bool {
	return a.nearAt(q, departureGap)
}
func (a departureTrack) nearAt(q axis3, radius float64) bool {
	d := a.end.sub(a.start)
	c := q.sub(a.start)
	gap := c.sub(d.mul(max(0., min(1., c.dot(d)/d.dot(d)))))
	return gap.dot(gap) < radius*radius
}

func (z *sector) departureFree(p *pilot, a departureTrack) bool {
	for _, other := range z.pilots {
		if other == p || other.Docked || other.crossing() {
			continue
		}
		// Reserve even an unfinished leg. A slower ship must never
		// share a line with a faster hull that departs a tick later.
		gap := clearance(&other.ship, &p.ship, departureGap)
		if other.Action == "castoff" && (other.departure.number == a.number || other.departure.nearAt(a.start, gap) || other.departure.nearAt(a.end, gap)) || a.nearAt(other.position(), gap) {
			return false
		}
	}
	return true
}

func (z *sector) castOff(p *pilot, c Command) {
	if !p.Docked {
		return
	}
	if z.port.Kind != "station" || c.Origin != z.info.ID+1 || c.Item != z.info.Orbit || c.Target != z.port.ID {
		p.notice("指定的泊位已变化，请重新选择出港站")
		return
	}
	body := z.solid()
	for i := 1; i <= 25; i++ {
		a := z.departureSlot(body, i)
		padding := max(padKM, portLibrary().radius[p.Class]+hullPadding)
		if p.ship.RimM > 0 {
			hub := axis3{z.port.X, z.port.Y, z.port.Z}
			leg := a.end.sub(a.start)
			spacing := max(1., (2*padding+.16)/departurePitch)
			a.start = hub.add(a.start.sub(hub).mul(spacing)).add(leg.direction().mul(p.ship.rim() + .58))
			a.end = a.start.add(leg)
		}
		if !z.departureFree(p, a) || !z.inside(a.end.x, a.end.y, a.end.z) || !z.inside(a.start.x, a.start.y, a.start.z) || body.occupied(a.start, padding) || body.cast(a.start, a.end.sub(a.start), padding).hit() {
			continue
		}
		z.visibilityChanged, z.fresh = true, true
		p.primeTube()
		p.Docked = false
		p.rest()
		p.course("castoff", "")
		p.startPortClock(false)
		p.ship.Offer, p.ship.Units = 0, 0
		p.departure = a
		p.ship.X, p.ship.Y, p.ship.Z = a.start.x, a.start.y, a.start.z
		p.face = p.face.turned(a.end.sub(a.start))
		p.fresh, z.fresh = true, true
		return
	}
	p.notice("出港航道繁忙，仍在停靠。可稍候重试或按 D 直接离港")
}

// Private navigation marks use the same signed mm positions as the helm.
// The speed along the track is the actual velocity, never the setpoint.
type departureReading struct {
	Number int      `json:"number"`
	Start  [3]int32 `json:"start"`
	End    [3]int32 `json:"end"`
	Along  int      `json:"along"`
	Phase  string   `json:"phase"`
	Ticks  int      `json:"ticks,omitempty"`
}

func (p *pilot) departureStatus() departureReading {
	a := p.departure
	if p.Action != "castoff" || a.number == 0 {
		return departureReading{}
	}
	r := departureReading{Number: a.number, Start: millimetres(a.start), End: millimetres(a.end), Along: int(math.Round(p.velocity.dot(a.end.sub(a.start).direction()) * 1e6)), Phase: "push"}
	m := p.localDrive(p.drive())
	if p.velocity.dot(p.demand.sub(p.velocity)) < -1e-12 {
		r.Phase = "brake"
	} else if p.velocity.length() >= m.limit*.96 {
		r.Phase = "run"
	}
	left := p.burn.push + p.burn.reverse
	if left > 0 && p.guide.phase == 1 && p.burn.end == a.end && p.burn.mode == m && (p.poweredTicks() == 0 || p.poweredTicks() >= left) {
		r.Ticks = left
	}
	return r
}
