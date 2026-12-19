package sim

import (
	"fmt"
	"math"
	"sync"
)

// Scheduled cargo services use one shared clock and one hull per line.
// An unoccupied grid can stay asleep. On entry the same hull will be in
// the phase it reached while no one was looking. No cross-grid locks.
const (
	sortFreight = iota // alongside the loading quay
	castOff
	outboundLeg
	enterGate
	leaveGate
	inboundLeg
	makeFast
	stageCount
)
const carrierHull = 2
const packetApronKM = 6.7

type packetLine struct {
	Code     string          `json:"code"`
	A        int             `json:"a"`
	B        int             `json:"b"`
	Epoch    int             `json:"epoch"` // tick within a round trip at which A starts loading
	Span     [stageCount]int `json:"span"`
	Duration int             `json:"duration"`
	Fare     int             `json:"fare"`
	serial   int
	ship     string
	name     string
}
type timetable [SectorCount][]*packetLine

var sailings = sync.OnceValue(buildTimetable)

func buildTimetable() *timetable {
	out := new(timetable)
	serial := 0
	add := func(a, b int) {
		src, dst := a%SectorCount, b%SectorCount
		serial++
		prefix, title := "T", "远帆"
		var one, two int
		var au float64
		span := [stageCount]int{40, 17 + spoolTicks, 0, 26, 23 + spoolTicks, 0, 30}
		if src == dst {
			prefix, title = "C", "渡鸥"
			one = timetableTicks(src, a/SectorCount, b/SectorCount, carrierHull)
			au = orbitAU(src, a/SectorCount, b/SectorCount)
			span[enterGate], span[leaveGate] = 0, 0
		} else {
			u, v := gateGrid(src, dst), gateGrid(dst, src)
			one = timetableTicks(src, a/SectorCount, u, carrierHull)
			two = timetableTicks(dst, v, b/SectorCount, carrierHull)
			au = orbitAU(src, a/SectorCount, u) + orbitAU(dst, v, b/SectorCount)
		}
		span[outboundLeg], span[inboundLeg] = one, two
		d := 0
		for _, n := range span {
			d += n
		}
		code := fmt.Sprintf("%s%04X", prefix, serial)
		l := &packetLine{Code: code, A: a, B: b, Epoch: (serial*257 + a*47 + b*113) % (d * 2), Span: span, Duration: d, Fare: 120 + int(math.Ceil(au*3)), serial: serial, ship: "pc" + code, name: title + " · " + code}
		out[src] = append(out[src], l)
		if src != dst {
			out[dst] = append(out[dst], l)
		}
	}
	for src, s := range geo.Stars {
		for _, dst := range s.Links {
			if src < dst {
				add(src, dst)
			}
		}
		for i := 1; i < s.Gates[0]; i++ {
			if hasStation(src, i) {
				add(src, src+i*SectorCount)
			}
		}
	}
	// Keep every established ship ID, flight phase and booking on its
	// original service. Append the new feeder and a short shuttle where
	// the two berths share a moon away from the capital.
	for id, s := range geo.Stars {
		if p := s.Companion; p != nil {
			dst := id + p[1]*SectorCount
			add(id, dst)
			if p[0] != 0 {
				add(id+p[0]*SectorCount, dst)
			}
		}
	}
	return out
}

func findLine(a, b int) *packetLine {
	if !validPort(a) || !validPort(b) {
		return nil
	}
	for _, l := range sailings()[a%SectorCount] {
		if (a == l.A && b == l.B) || (a == l.B && b == l.A) {
			return l
		}
	}
	return nil
}

type passage struct {
	from, to, stage, ticks, total int
}

func (l *packetLine) phase(at int64) passage {
	t := int((at - int64(l.Epoch)) % int64(l.Duration*2))
	if t < 0 {
		t += l.Duration * 2
	}
	from, to, span := l.A, l.B, l.Span
	if t >= l.Duration {
		from, to = to, from
		t -= l.Duration
		if from%SectorCount != to%SectorCount {
			span[outboundLeg], span[inboundLeg] = span[inboundLeg], span[outboundLeg]
		}
	}
	for i, n := range span {
		if t < n {
			return passage{from, to, i, t, n}
		}
		t -= n
	}
	panic("invalid scheduled crossing")
}

// Close bookings one second before the exact departure. Packet tickets
// bind to that departure so a late confirmation can't board a later run.
func (l *packetLine) next(from int, at int64) int64 {
	dep := int64(l.Epoch + l.Span[sortFreight])
	if from == l.B {
		dep += int64(l.Duration)
	}
	interval := int64(l.Duration * 2)
	return at + 5 + ((dep-at-5)%interval+interval)%interval
}
func (l *packetLine) delivery(depart int64) int64 {
	return depart + int64(l.Duration-l.Span[sortFreight])
}
func (q passage) grid() (int, int) {
	a, b := q.from%SectorCount, q.to%SectorCount
	switch q.stage {
	case sortFreight, castOff:
		return a, q.from / SectorCount
	case enterGate:
		return a, gateGrid(a, b)
	case leaveGate:
		return b, gateGrid(b, a)
	case makeFast:
		return b, q.to / SectorCount
	}
	return -1, -1
}

// Both ends of a packet leg face the physical waypoint in their own
// system. The grid's north axis is negative chart Y. Z is altitude in
// both frames. The distant star is never the target of a local leg.
func (l *packetLine) course(id, here int) axis3 {
	dest := 0
	if l.A%SectorCount == l.B%SectorCount {
		dest = l.A / SectorCount
		if here == dest {
			dest = l.B / SectorCount
		}
	} else if here == 0 {
		remote := l.A
		if remote == id {
			remote = l.B
		}
		dest = gateGrid(id, remote)
	}
	return chartDirection(waySpace(id, here), waySpace(id, dest))
}

// A quay is a lateral offset in the station plane, independent of the
// vertical component of the route. It remains perpendicular to the path
// even for a near-vertical departure.
func (l *packetLine) quay(z *sector, course axis3) axis3 {
	across := axis3{-course.y, course.x, 0}.direction()
	offset := 5.84 + .63*math.Cos(float64(l.serial)*2.3999632297)
	if z.port.X*across.x+z.port.Y*across.y > 0 {
		offset = -offset
	}
	return across.mul(offset)
}

// Keep the liner's entire leg in front of the city while preserving the
// course to the gate. The margin covers the steepest installation and
// full swept hull. Mirror this translation in web/fairway.js.
func (l *packetLine) pier(z *sector, course axis3) axis3 {
	at := l.quay(z, course)
	s, c := math.Sincos(stationYaw(&z.port))
	n := axis3{s, -c, 0}
	return at.add(n.mul(max(0., 1.67-at.dot(n)-min(0., course.dot(n)*packetApronKM))))
}
func flyAlong(e, anchor *Entity, offset axis3) {
	e.X, e.Y, e.Z = anchor.X+offset.x, anchor.Y+offset.y, anchor.Z+offset.z
}
func (l *packetLine) project(z *sector, q passage, e *Entity) {
	ratio := float64(q.ticks) / float64(q.total)
	*e = Entity{ID: l.ship, Name: l.name, Kind: "trader", HP: 160, MaxHP: 160, Shield: 90}
	course := l.course(z.info.ID, z.info.Orbit)
	if q.stage == enterGate || q.stage == leaveGate {
		var radius float64
		if q.stage == enterGate {
			e.Action, e.Target = "jump", z.gate.ID
			radius = gateDropKM + (gateUseKM-gateDropKM)*float64(q.ticks)/float64(q.total-1)
		} else {
			e.Action = "move"
			if q.total-q.ticks <= spoolTicks {
				e.Action = "align"
			}
			radius = gateArrivalKM + 6.7*ratio*ratio
		}
		flyAlong(e, &z.gate, course.mul(radius+z.gate.rim()))
		return
	}
	// Each quay is tangent to its outgoing path. Prefer the near side
	// of the station's central drum, clearing the superstructure naturally.
	along := 0.
	switch q.stage {
	case sortFreight:
		e.Action, e.Target = "hold", z.port.ID
	case castOff:
		e.Action = "move"
		if q.total-q.ticks <= spoolTicks {
			e.Action = "align"
		}
		along = packetApronKM * ratio * ratio
	case makeFast:
		e.Action, e.Target = "dock", z.port.ID
		along = packetApronKM * (1 - ratio) * (1 - ratio)
	}
	flyAlong(e, &z.port, l.pier(z, course).add(course.mul(along)))
}
func (z *sector) scheduled(tick int64) {
	services := sailings()[z.info.ID]
	if z.liners == nil {
		z.liners = make([]*Entity, len(services))
	}
	for i, l := range services {
		q := l.phase(tick)
		z.watchPacket(tick, l, q)
		id, way := q.grid()
		e := z.liners[i]
		if z.info.ID != id || z.info.Orbit != way {
			if e != nil {
				for _, p := range z.pilots {
					p.cease(e.ID)
				}
				delete(z.objects, e.ID)
				z.liners[i] = nil
			}
			continue
		}
		if e == nil {
			e = new(Entity)
			z.objects[l.ship] = e
			z.liners[i] = e
		}
		l.project(z, q, e)
	}
	if tick > z.lastWatch {
		z.lastWatch = tick
	}
}
