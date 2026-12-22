package sim

import "math"

// One marshal per passenger stop. The position and turn are relative
// to the shuttle when berthed, so a distant world never needs a second
// floating point frame. X points out towards the benches and +Z aft.
type rampMarshal struct {
	Pivot  []float64 `json:"pivot,omitempty"` // right and left boot yaw, signed swing height
	ID     int       `json:"id"`
	X      float64   `json:"x"`
	Z      float64   `json:"z"`
	Turn   float64   `json:"turn"`
	Stride float64   `json:"stride,omitempty"` // 0..8 walk out, 8..16 return
	Guide  float64   `json:"guide,omitempty"`
	Clear  float64   `json:"clear,omitempty"`
	Check  float64   `json:"check,omitempty"`
	Phase  float64   `json:"phase"` // one revolution from one arrival to the next
}

func marshals(service []serviceVehicle) []rampMarshal {
	if len(service) == 0 {
		return nil
	}
	car := service[0]
	if car.ID < 1 || car.ID%2 == 0 {
		return nil
	}
	first := (car.ID-1)*2 + 1
	result := make([]rampMarshal, len(car.Boards))
	for bay, arrival := range car.Boards {
		result[bay] = marshalAt(first+bay, arrival)
	}
	return result
}

// From the same service clock as the vehicle doors and the timetable.
// At t=0 the shuttle is stopped, at t=dwell it starts moving again.
func marshalAt(id, arrival int) rampMarshal {
	route := &scheduled[0]
	period, dwell := int(route.period), int(route.dwell)
	t := -arrival
	if arrival < 0 {
		t = dwell + arrival
	}
	if t < -period/2 {
		t += period
	}
	ease := func(start, stop int) float64 { return coastBlend(float64(t-start) / float64(stop-start)) }
	interval := func(start, stop int) float64 { return ease(start, start+5) * (1 - ease(stop-5, stop)) }
	// Seven full step lengths including two half-steps. Accelerate
	// smoothly onto the first support foot, decelerate over the last.
	walk := func(start int) (float64, float64) {
		f := max(0., min(8., float64(t-start)/3))
		s := f - .5
		if f < 1 {
			s = f * f * .5
		}
		if f > 7 {
			s = 7 - .5*(8-f)*(8-f)
		}
		return f, s / 7
	}
	const x, z, dx, dz = 4.147, -4.321, -1.41, 3.213
	exit, along := walk(-39)
	back, home := walk(dwell + 15)
	at := along - home
	forward := math.Atan2(-dx, -dz)
	// Face the incoming vehicle, then turn to the door, follow the
	// departing driver, and pivot back towards the shelter.
	idle := 1.637 + .111*float64(id%4)
	yaw := idle
	var pivot []float64
	// During a turn, lead with the foot on the inside of the bend.
	// Switch support on an integer server tick. The stationary heel
	// retains its own heading instead of sliding with the torso.
	turn := func(start, stop int, heading float64, steps int) {
		if t <= start {
			return
		}
		if t >= stop {
			yaw = heading
			return
		}
		span := heading - yaw
		first := 0
		if span > 0 {
			first = 1
		}
		phi := [2]float64{yaw, yaw}
		lift := 0.
		for k := 0; k < steps; k++ {
			lo := start + (stop-start)*k/steps
			hi := start + (stop-start)*(k+1)/steps
			leg := (first + k) % 2
			// Bring the trailing boot level, without sweeping its toe
			// through the leading leg on the next facing.
			end := yaw + span*float64(k/2+1)/float64(steps/2)
			phi[leg] += (end - phi[leg]) * ease(lo, hi)
			if t > lo && t < hi {
				lift = float64(1-2*leg) * .049 * math.Sin(math.Pi*float64(t-lo)/float64(hi-lo))
			}
		}
		pivot = []float64{roadPrecision(phi[0]), roadPrecision(phi[1]), roadPrecision(lift)}
		yaw += span * ease(start, stop)
	}
	turn(-49, -40, forward, 4)
	turn(-15, -10, 2.37, 2)
	turn(-4, 4, 1.298, 4)
	turn(dwell-6, dwell+2, .952, 2)
	turn(dwell+6, dwell+14, forward-math.Pi, 4)
	turn(dwell+40, dwell+56, idle, 8)
	shift := float64(t) * 2 * math.Pi / float64(period)
	return rampMarshal{
		ID: id, X: roadPrecision(x + dx*at), Z: roadPrecision(z + dz*at),
		Turn: roadPrecision(yaw), Stride: roadPrecision(exit + back),
		Guide: roadPrecision(interval(-14, 5)), Clear: roadPrecision(interval(dwell-12, dwell+5)),
		Check: roadPrecision(interval(-73, -51) + interval(104+id, 135+id) + interval(-185+id, -156+id)),
		Phase: roadPrecision(shift), Pivot: pivot,
	}
}
