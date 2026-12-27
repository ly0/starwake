package sim

import "math"

// The two vehicles share the apron, not a clock local to the approaching
// ship. The timetable is periodic so an empty sector costs no simulation
// ticks. Re-entry and simultaneous pilots read the same vehicle phase.
const (
	laneLimit = 49.65 // outer edge of the painted service road
	laneClear = 3.75  // swept height, including the shuttle's antennas
	yardHz    = 5
)

type serviceVehicle struct {
	ID     int     `json:"id"` // 1..6, local to this planet. Odd = shuttle, even = hauler.
	X      float64 `json:"x"`  // metres east and south of the pad
	Z      float64 `json:"z"`
	Turn   float64 `json:"turn"` // right-handed about local up, nose faces -Z
	Speed  float64 `json:"speed"`
	Travel float64 `json:"travel"` // cumulative metres for unwrapped wheel motion
	Stop   int     `json:"stop"`
	Ticks  int     `json:"ticks"`          // positive to arrival, negative while berthed
	Open   float64 `json:"open,omitempty"` // door or loading ramp, 0..1
	// In route order, ticks to arrival, negative during the dwell.
	// Calculated from the same frame as the doors, including across laps.
	Boards [4]int  `json:"boards"`
	Flow   [4]int8 `json:"flow"` // +/- passenger number for boarding / leaving at the indicated call
	Brake  bool    `json:"brake,omitempty"`
}
type roadLeg struct {
	angle, distance float64
	stop, next      int
	duration        uint64
}
type serviceLine struct {
	radius, direction   float64
	dwell, ramp, period uint64
	legs                []roadLeg
}

// Angles here run from +X toward +Z. Stop short of each junction by
// at least nine metres, leaving the pedestrian crossing unobstructed.
// In trip order the spokes are tower, lab, terminal, tanks, bay, dish.
var junctions = [...]float64{
	math.Atan2(-20, -40), math.Atan2(31, -32), math.Atan2(43, 17),
	math.Atan2(33, 30), math.Atan2(-32, 30), -math.Pi / 2,
}

// The approaches from the greenhouse and the hangar meet the
// loop at an angle. Stop farther back so their aprons remain driveable.
// The counter-running hauler still uses the inside lane's original marks.
func stopAngle(dir float64, stop int) float64 {
	if dir > 0 {
		return junctions[stop] - .226
	}
	return junctions[stop] + [...]float64{.255, .300, .255, 0, .362, 0}[stop]
}

var scheduled = [...]serviceLine{
	serviceRoute(47.55, -1, 5.86, 36, 16, 0, 1, 2, 4),
	serviceRoute(44.45, 1, 4.47, 29, 14, 3, 1, 5, 4),
}

// Each waiting area is measured in the local frame of the stopped
// shuttle. The kerb, canopy, seats, signs and two access slopes share
// one conservative clearance envelope. Z points towards the rear axle.
var waitingAreas = func() [4][4]float64 {
	var areas [4][4]float64
	for i, stop := range scheduled[0].legs {
		s, c := math.Sincos(stop.angle)
		areas[i] = [4]float64{51.96*c + 1.60*s, -51.96*s + 1.60*c, 3.65, 7.84}
	}
	return areas
}()

func serviceRoute(radius, dir, maxSpeed float64, dwell, ramp uint64, order ...int) serviceLine {
	route := serviceLine{radius: radius, direction: dir, dwell: dwell, ramp: ramp}
	for j, src := range order {
		dest := order[(j+1)%len(order)]
		span := math.Mod(dir*(stopAngle(dir, dest)-stopAngle(dir, src))+2*math.Pi, 2*math.Pi)
		length := span * radius
		// Cosine acceleration and braking integrate to one full-speed
		// ramp together. Round the cruise duration up, never the speed.
		travel := ramp + uint64(math.Ceil(length*yardHz/maxSpeed))
		route.legs = append(route.legs, roadLeg{stopAngle(dir, src), length, src, dest, travel})
		route.period += travel + dwell
	}
	return route
}

func wheelRun(t, travel, ramp, d float64) (float64, float64) {
	v := d / (travel - ramp)
	ease := func(s float64) (float64, float64) {
		a := math.Pi * s / ramp
		return .5 * v * (s - ramp*math.Sin(a)/math.Pi), .5 * v * (1 - math.Cos(a))
	}
	if t < ramp {
		return ease(t)
	}
	if t > travel-ramp {
		q, s := ease(travel - t)
		return d - q, s
	}
	return v * (t - ramp*.5), v
}
func roadPrecision(a float64) float64 { return math.Round(a*10000) / 10000 }

func (line *serviceLine) at(frame uint64, id int) serviceVehicle {
	laps, t := frame/line.period, frame%line.period
	travel := float64(laps) * (2 * math.Pi * line.radius)
	phase := t
	for _, leg := range line.legs {
		if t >= line.dwell+leg.duration {
			t -= line.dwell + leg.duration
			travel += leg.distance
			continue
		}
		q := serviceVehicle{ID: id, Stop: leg.stop}
		var first uint64
		for i, segment := range line.legs {
			delta := (phase + line.period - first) % line.period
			if delta < line.dwell {
				q.Boards[i] = -int(line.dwell - delta)
			} else {
				q.Boards[i] = int(line.period - delta)
			}
			if id%2 == 1 {
				call := laps % 5
				if phase >= first+line.dwell {
					call++
				}
				q.Flow[i] = shuttleCall(int(call)*4 + i)
			}
			first += line.dwell + segment.duration
		}
		d := 0.
		if t < line.dwell {
			q.Ticks = -int(line.dwell - t)
			q.Brake = true
			q.Open = roadPrecision(coastBlend((float64(min(t, line.dwell-t)) - 2) / 5))
		} else {
			t -= line.dwell
			q.Stop = leg.next
			q.Ticks = int(leg.duration - t)
			q.Brake = t > leg.duration-line.ramp
			d, q.Speed = wheelRun(float64(t), float64(leg.duration), float64(line.ramp), leg.distance)
			q.Speed = roadPrecision(q.Speed * yardHz)
		}
		angle := leg.angle + line.direction*d/line.radius
		s, c := math.Sincos(angle)
		q.X, q.Z = roadPrecision(line.radius*c), roadPrecision(line.radius*s)
		if line.direction > 0 {
			angle -= math.Pi
		}
		q.Turn = roadPrecision(wrapped(-angle))
		q.Travel = roadPrecision(travel + d)
		return q
	}
	panic("apron schedule has no leg")
}

func (c *descentChart) serviceTime(line, site int, frame uint64) uint64 {
	id := 2*site + line + 1
	return frame + uint64(c.Seed+uint32(id)*0x9e3779b9)%scheduled[line].period
}

func (c *descentChart) apron(at globePoint, h float64, frame uint64) []serviceVehicle {
	if !c.solid() || h > 3200 {
		return nil
	}
	center := at.up().mul(c.Radius)
	for site, v := range c.pads {
		if !c.station(site) {
			continue
		}
		d := center.sub(v)
		if d.dot(d) > 2400*2400 {
			continue
		}
		vehicles := make([]serviceVehicle, len(scheduled))
		for i := range scheduled {
			id := 2*site + i + 1
			vehicles[i] = scheduled[i].at(c.serviceTime(i, site, frame), id)
		}
		return vehicles
	}
	return nil
}
