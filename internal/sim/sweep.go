package sim

import (
	"encoding/json"
	"math"
)

const (
	sweepMaxKM  = 3590348897 // 24 AU at kilometre resolution
	sweepFrames = 7
)

type sweepRequest struct {
	cone              bool
	ref               int64
	aim, limit, angle int
	axis              axis3
	problem           string
}

type sweepCount struct {
	Class    int `json:"class"`
	Local    int `json:"anchored"`
	Crossing int `json:"crossing"`
}

// Only the receiver sees its own position and its position along this
// fold. Way remains the transmitting grid for correlating requests.
type sweepRide struct {
	To       int     `json:"to"`
	Fraction float64 `json:"fraction"`
}
type sweepReport struct {
	Type    string        `json:"type"`
	Cone    bool          `json:"cone,omitempty"`
	Groups  []signalGroup `json:"groups,omitempty"`
	Ride    *sweepRide    `json:"ride,omitempty"`
	Ref     int64         `json:"ref"`
	System  int           `json:"system"`
	Way     int           `json:"way"`
	Frame   uint64        `json:"frame"`
	Sampled int64         `json:"sampled"`
	Wait    int           `json:"wait"`
	Problem string        `json:"problem,omitempty"`
	Aim     int           `json:"aim"`
	Axis    [3]float64    `json:"axis"`
	Eye     [3]float64    `json:"eye"`
	Range   int           `json:"rangeKm"`
	Angle   int           `json:"angle"`
	Beacons []int         `json:"beacons"`
	Traffic []string      `json:"traffic"`
	Crews   []sweepCount  `json:"crews"`
}

type broadcaster struct {
	night  bool
	where  axis3
	sender string // private self-exclusion key, never part of the wire report
	way    int    // -1 while in flight
	code   string // present only for a scheduled public liner
	hull   int
}
type listening struct {
	id     string
	report sweepReport
}

func (z *sector) requestSweep(p *pilot, c Command) {
	if p.listen != nil {
		return
	}
	r := &sweepRequest{cone: c.Mode == "cone", ref: c.Ref, aim: -1, angle: c.Slot, limit: c.RangeKM}
	switch {
	case c.Ref < 1 || c.Ref > 2147483647:
		return
	case c.Origin != z.info.ID+1 || c.Item != z.info.Orbit:
		r.problem = "航区已变化，请重新测向"
	case r.cone && (c.RangeKM < 1 || c.RangeKM > contactRange):
		r.problem = "定向扫描量程为 1 km 至 14.3 AU"
	case r.cone && !permittedAngle(c.Slot):
		r.problem = "请从七种定向扫描角度中选择"
	case uncharted(z.info.Orbit) && !r.cone:
		r.problem = "该区域没有常规航标，请使用定向扫描"
	case !r.cone && c.RangeKM < 1000 || c.RangeKM > sweepMaxKM:
		r.problem = "量程须在 1,000 km 至 24 AU 之间"
	case (c.Slot < 10 || c.Slot > 1800) && c.Slot != 3600:
		r.problem = "张角可选 1° 至 180° 或全向"
	case farKind(z.info.Orbit) == abyss:
		r.problem = "深渊内无法使用此阵列"
	case c.Mode == "way" && !uncharted(z.info.Orbit) && validOrbit(z.info.ID, c.Value) && (c.Value != z.info.Orbit || p.crossing()):
		r.aim = c.Value
	case c.Mode == "axis" || r.cone:
		v := axis3{c.X, c.Y, c.Z}
		if !(math.Abs(v.length()-1) < 1e-5) {
			r.problem = "请重新选定方向"
		} else {
			r.axis = v.direction()
		}
	default:
		r.problem = "请选定其他航标或调整方向"
	}
	p.listen = r
	z.world.sectors[z.info.ID].requested.Store(true)
}

func containsSignal(v, axis axis3, limit, cosine float64) bool {
	d := v.length()
	return d <= limit && (cosine <= -1 || v.dot(axis) >= d*(cosine-1e-13))
}

func (l *listening) receive(objects []broadcaster) {
	r := &l.report
	if r.Problem != "" {
		return
	}
	eye := axis3{r.Eye[0], r.Eye[1], r.Eye[2]}
	n := axis3{r.Axis[0], r.Axis[1], r.Axis[2]}
	c := math.Cos(float64(r.Angle) * math.Pi / 3600)
	inside := func(p axis3) bool { return containsSignal(p.sub(eye), n, float64(r.Range), c) }
	r.Beacons = []int{}
	r.Traffic = []string{}
	r.Crews = []sweepCount{}
	for i := range geo.Stars[r.System].Ways {
		if !uncharted(r.Way) && farKind(r.Way) != abyss && (r.Ride != nil || i != r.Way) && inside(waySpace(r.System, i)) {
			r.Beacons = append(r.Beacons, i)
		}
	}
	var groups [vehicleCount]sweepCount
	for _, b := range objects {
		if uncharted(r.Way) != b.night || farKind(r.Way) == abyss || b.sender == l.id || (r.Ride == nil && b.way == r.Way) || !inside(b.where) {
			continue
		} // already on the local overview
		if b.code != "" {
			r.Traffic = append(r.Traffic, b.code)
			continue
		}
		g := &groups[b.hull]
		if b.way < 0 {
			g.Crossing++
		} else {
			g.Local++
		}
	}
	for class, g := range groups {
		if g.Local+g.Crossing > 0 {
			g.Class = class
			r.Crews = append(r.Crews, g)
		}
	}
}

// Take a single cut after all grids of this star have moved for the tick.
// Only one grid is locked at a time, always on the normal physics worker.
// The answer goes to the sender's private lane. Nothing is added to the
// sector dictionary or to the ordinary scene stream.
func (root *sector) answerSweeps(send func(string, []byte)) {
	w := root.world
	id := root.info.ID
	var receivers []listening
	var traffic []broadcaster
	var aux []contactEcho
	var samples []traceSample
	var probes []traceRequest
	var needsCone bool
	now := w.now()
	read := func(z *sector) {
		if z == nil || len(z.pilots) == 0 {
			return
		}
		z.Lock()
		defer z.Unlock()
		way := z.info.Orbit
		for _, p := range z.pilots {
			var eye axis3
			var fraction float64
			covered := !p.crossing() && z.behindCurtain(&p.ship, now)
			if !p.Docked {
				// Compute each position once, at the same instant for both
				// transmit and receive. While crossing, the ship has no local
				// grid. Other ships may still be on the departure grid.
				local := way
				if p.crossing() {
					fraction = p.crossingFraction(p.slipTicks)
					eye, local = z.pilotTrack(p).at(fraction), -1
				} else {
					eye = z.chartPosition(&p.ship)
				}
				// A listening pilot can receive while hidden without broadcasting a return.
				if !covered && !p.masked() && farKind(way) != abyss {
					traffic = append(traffic, broadcaster{where: eye, sender: p.ID, way: local, hull: p.Class, night: uncharted(way)})
				}
			}
			if !p.Docked && farKind(way) != abyss {
				aux = p.survey.radiators(p, now, aux)
				if !covered && !p.crossing() && !p.masked() && p.Action != "slip" {
					samples = append(samples, z.material(&p.ship, "舰船", p.vehicleName(), p.ID))
				}
				if v := p.survey; v != nil && v.SampleAt > 0 && v.SampleAt <= now {
					probes = append(probes, traceRequest{p, v})
				}
				for _, u := range p.air {
					if u.HP > 0 && !z.behindCurtain(&u.Entity, now) {
						samples = append(samples, z.material(&u.Entity, "无人机", u.Name, p.ID))
						aux = append(aux, contactEcho{z.chartPosition(&u.Entity), u.Name, "drone", p.ID, uncharted(way)})
					}
				}
			}
			pending := p.listen
			if pending == nil {
				continue
			}
			p.listen = nil
			if send == nil {
				continue
			}
			r := sweepReport{Type: "echoes", Cone: pending.cone, Ref: pending.ref, System: id, Way: way, Frame: w.frame, Sampled: w.sampled, Problem: pending.problem, Aim: pending.aim, Angle: pending.angle, Range: pending.limit}
			after := &p.listenAfter
			delay := uint64(sweepFrames)
			if pending.cone {
				after = &p.coneAfter
				delay = contactFrames
			}
			if r.Problem == "" {
				switch {
				case covered:
					r.Problem = "消隐场内无法使用测向阵列"
				case p.Docked:
					r.Problem = "离港后才能使用测向阵列"
				case p.Action == "slip":
					r.Problem = "飞行中断信号，请在抵达后重试"
				case w.frame < *after:
					r.Problem = "阵列尚未复位"
				default:
					if p.crossing() {
						r.Ride = &sweepRide{To: p.voyage.To, Fraction: fraction}
					}
					n := pending.axis
					if r.Aim >= 0 {
						n = waySpace(id, r.Aim).sub(eye).direction()
					}
					r.Eye = [3]float64{eye.x, eye.y, eye.z}
					r.Axis = [3]float64{n.x, n.y, n.z}
					*after = w.frame + delay
					if pending.cone {
						needsCone = true
					} else {
						z.recordRelay(p, &r, eye, n)
					}
				}
			}
			if w.frame < *after {
				r.Wait = int(*after-w.frame) * TickMS
			}
			receivers = append(receivers, listening{id: p.ID, report: r})
		}
	}
	read(root)
	if root.population > len(root.pilots) {
		for _, z := range root.deep {
			read(z)
		}
		for _, z := range root.outer {
			read(z)
		}
	}
	root.resolveContacts(probes, samples, now)
	if len(receivers) == 0 {
		return
	}
	for _, l := range sailings()[id] {
		q, way, ok := l.response(id, w.sampled/TickMS)
		if ok {
			traffic = append(traffic, broadcaster{where: q, way: way, code: l.Code})
		}
	}
	if needsCone {
		aux = root.fixedEchoes(aux, now)
	}
	for i := range receivers {
		q := &receivers[i]
		if q.report.Cone {
			q.coneReport(traffic, aux)
		} else {
			q.receive(traffic)
		}
		if data, err := json.Marshal(q.report); err == nil {
			send(q.id, data)
		}
	}
}
