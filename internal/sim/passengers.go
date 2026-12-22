package sim

import "math"

// X is measured outwards along the centre of the coach door. Metres
// above the same pad datum as the wheels, rather than above the planet.
// Standing on the cabin floor, step and platform are distinct contacts.
var footpath = [...][2]float64{
	{-.213, .587}, {.307, .587}, {.829, .587}, {1.314, .417}, {1.898, .246},
	{2.365, .246}, {2.832, .246}, {3.299, .246}, {3.766, .246}, {4.233, .246},
}

type traveller struct {
	ID    int       `json:"id"`
	Bay   int       `json:"bay"` // -1 in a moving coach, otherwise 0..3 in the shelter frame
	X     float64   `json:"x"`
	Y     float64   `json:"y"`
	Turn  float64   `json:"turn"`
	Sit   float64   `json:"sit,omitempty"`
	Pivot []float64 `json:"pivot,omitempty"`
	Step  *footSpan `json:"step,omitempty"`
	Check float64   `json:"check,omitempty"`
	Phase float64   `json:"phase"`
}

type footSpan struct {
	Plant [2]float64 `json:"plant"`
	From  [2]float64 `json:"from"`
	To    [2]float64 `json:"to"`
	Leg   int        `json:"leg"`
	U     float64    `json:"u"`
}

// Change support only on a network boundary. The server sends the
// three foot contacts so an interpolation never drags both feet.
func (v *traveller) cross(start, finish, t, stepTicks int) {
	count, dir := finish-start, 1
	if count < 0 {
		count, dir = -count, -1
	}
	if t < 0 || t >= (count+1)*stepTicks {
		return
	}
	k := t / stepTicks
	u := float64(t%stepTicks) / float64(stepTicks)
	foot := func(i int) [2]float64 { return footpath[start+dir*max(0, min(count, i))] }
	a, b, c := foot(k-1), foot(k), foot(k+1)
	v.Step = &footSpan{b, a, c, (1 - 2*(k%2)) * dir, u}
	mix := func(i int) float64 {
		d := coastBlend(u)
		if i == 0 {
			// Smooth centre travel while the boots follow their own arcs.
			d = u
			if k == 0 {
				d = u * u
			} else if k == count {
				d = u * (2 - u)
			}
		}
		return roadPrecision((b[i] + mixHeight(a[i], c[i], d)) * .5)
	}
	v.X, v.Y = mix(0), mix(1)
}

// Open the inside boot first and bring the trailing boot to meet it
// three times. Six two-tick transfers complete a half-turn in 2.4 s.
func (v *traveller) reverse(t int, yaw float64) {
	if t < 0 || t >= 12 {
		return
	}
	leg := 0
	if yaw < 0 {
		leg = 1
	}
	phi := [2]float64{yaw, yaw}
	lift := 0.
	for k := 0; k < 6; k++ {
		i := (leg + k) % 2
		end := yaw * (1 - 2*float64(k/2+1)/3)
		phi[i] = mixHeight(phi[i], end, coastBlend(float64(t-2*k)*.5))
		if t == k*2+1 {
			lift = float64(1-2*i) * .061
		}
	}
	v.Pivot = []float64{roadPrecision(phi[0]), roadPrecision(phi[1]), lift}
	v.Turn = roadPrecision(yaw * (1 - 2*coastBlend(float64(t)/12)))
}

func tripAt(id, leg, stage, t, eta int, phase float64) traveller {
	const aisle = math.Pi / 2
	// Two employees board two stops apart, ride one leg, then wait at
	// their destination for the next lap. Four bays and a five-visit
	// roster give a complete repeating timetable every five laps.
	bay := (leg + 1 - stage + 4) % 4
	v := traveller{ID: id, Bay: bay, X: footpath[9][0], Y: .246, Turn: roadPrecision(aisle), Phase: roadPrecision(phase)}
	switch stage {
	case 4:
		if eta <= 33 {
			v.X = footpath[4][0]
			v.cross(9, 4, 33-eta, 3)
		}
	case 0:
		v.Bay = leg
		if t < 7 {
			v.X = footpath[4][0]
		} else {
			v.X, v.Y = footpath[0][0], footpath[0][1]
			if t < 17 {
				v.cross(4, 0, t-7, 2)
			} else if t < 29 {
				v.reverse(t-17, aisle)
			} else {
				v.Turn = roadPrecision(-aisle)
				v.Sit = roadPrecision(coastBlend(float64(t-29)/6) * coastBlend(float64(eta-7)/6))
				if t >= int(scheduled[0].dwell) {
					v.Bay = -1
				}
			}
		}
	case 1:
		if t < 8 {
			v.Turn = roadPrecision(-aisle)
			v.X, v.Y = footpath[0][0], footpath[0][1]
		} else if t < 18 {
			v.Turn = roadPrecision(-aisle)
			v.cross(0, 4, t-8, 2)
		} else if t < 36 {
			v.Turn = roadPrecision(-aisle)
			v.cross(4, 9, t-18, 3)
		} else if t < 48 {
			v.reverse(t-36, -aisle)
		}
	case 2, 3:
		v.Check = roadPrecision(coastBlend(float64(t-23)/6) * coastBlend(float64(54-t)/6))
	}
	return v
}

// The signed number associates the corresponding departure board
// with a particular seat reservation, including across the lap seam.
func shuttleCall(serial int) int8 {
	return [...]int8{1, -1, 2, -2, 0}[serial%5]
}
func passengerFrame(line *serviceLine, clock uint64, site int) []traveller {
	phase := clock % line.period
	t := phase
	for i, leg := range line.legs {
		span := line.dwell + leg.duration
		if t >= span {
			t -= span
			continue
		}
		serial := int((clock/line.period)%5)*4 + i
		phase := float64(phase) * (2 * math.Pi / float64(line.period))
		riders := make([]traveller, 2)
		for j := range riders {
			riders[j] = tripAt(2*site+j+1, i, (serial+5-j*2)%5, int(t), int(span-t), phase)
		}
		return riders
	}
	panic("no segment for shuttle passenger")
}

func (c *descentChart) passengers(service []serviceVehicle, frame uint64) []traveller {
	if len(service) == 0 {
		return nil
	}
	site := (service[0].ID - 1) / 2
	return passengerFrame(&scheduled[0], c.serviceTime(0, site, frame), site)
}
