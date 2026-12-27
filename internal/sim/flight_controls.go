package sim

import "math"

const (
	advanceBit = 1 << iota
	reverseBit
	portBit
	starboardBit
	leftBit
	rightBit
	raiseBit
	lowerBit
	pitchUpBit
	pitchDownBit
	bankLeftBit
	bankRightBit
	boostBit
	inputMax
)

func keyAxis(mask, a, b int) float64 {
	v := 0.
	if mask&a != 0 {
		v++
	}
	if mask&b != 0 {
		v--
	}
	return v
}
func (e *nearFlight) controls(mask int) {
	e.keys = mask
	// Four ticks without a new packet releases all held controls. The
	// selected throttle is a detent, it persists until X or an explicit cut.
	e.until = e.Tick + 4
}
func (e *nearFlight) armBrake() {
	e.clearOrders()
	if e.Phase == "settle" || e.Phase == "lift" {
		e.stage("air")
		e.Tilt = 1
	}
	e.say("悬停制动 · 油门归零")
}
func (e *nearFlight) protected() bool {
	return e.Phase == "settle" || e.Phase == "ground" || e.Phase == "lift" && e.Skids < 24
}
func (z *sector) fieldBusy(e *nearFlight) bool {
	for _, p := range z.pilots {
		u := p.nearFlight
		if u == nil || u == e || !u.protected() {
			continue
		}
		if e.At.up().sub(u.At.up()).length()*e.world.Radius < flightSpan*2+5 {
			return true
		}
	}
	return false
}
func (z *sector) landingRadio(e *nearFlight) {
	if !e.world.solid() || e.Height > 6000 {
		e.Surface = contactSurvey{Site: -1}
		e.Skids = e.Height
		if !e.world.solid() {
			e.Risk = "没有连续固体地表"
		} else {
			e.Risk = "请先进入低空"
		}
		return
	}
	c := e.world
	v := c.surveyLanding(e.At, e.Yaw)
	if c.terminalHit(e.At, v.Level, e.At, max(v.Level+255, e.Height)) {
		v.Block = "太空电梯设备区 · 请在支脚和吊梁外着陆"
	}
	if e.construction {
		v.Block = "新登陆站启用 · 请先爬升或飞离施工带"
	}
	if z.fieldBusy(e) {
		v.Block = "另一艘登陆舰占用着陆区"
		v.Ceiling = max(v.Ceiling, v.Level+14)
	}
	e.Surface = v
	e.Skids = e.Height - v.Level - footHeight
	e.Risk = ""
	switch {
	case e.Phase == "ground":
		e.Skids = 0
	case e.Phase != "air":
		e.Risk = v.Block
	case e.Skids > 180:
		e.Risk = "请下降至 180 米以内"
	case e.GroundSpeed > 150:
		e.Risk = "请减速至 150 m/s 以内"
	case math.Abs(e.VSpeed) > 22:
		e.Risk = "垂直速度过大"
	case math.Abs(e.Bank) > .37 || math.Abs(e.Pitch) > .33:
		e.Risk = "先改平机身"
	default:
		e.Risk = v.Block
	}
}

// Great-circle displacement with parallel transport of the nose vector.
// Re-establishing yaw from the old compass at a pole would reverse motion.
func (e *nearFlight) displace(east, north float64) {
	d := math.Hypot(east, north)
	if d <= 1e-6 {
		return
	}
	old := e.At
	e.At = old.offsetMeters(east, north, e.world.Radius)
	_, back := e.At.fix(old, e.world.Radius)
	e.Yaw = wrapped(e.Yaw + wrapped(back+math.Pi-math.Atan2(east, north)))
}
func (e *nearFlight) anticipate(dist, angle float64) float64 {
	c := e.world
	y := e.Surface.Ceiling
	sn, cs := math.Sincos(angle)
	n := clamp(int(math.Ceil(dist/62)), 8, 48)
	for i := 1; i <= n; i++ {
		d := dist * float64(i) / float64(n)
		q := e.At.offsetMeters(d*sn, d*cs, c.Radius)
		_, h, _ := c.floor(q)
		y = max(y, h+min(48., d*.32)-.099*d)
	}
	return y
}
func (e *nearFlight) manualBoost(mask int, drag float64) {
	e.Boost = mask&boostBit != 0 && !e.Hot && e.Throttle > 0
	if e.Boost {
		e.Heat = min(100., e.Heat+flightStep*(11.3+drag*2))
		if e.Heat >= 100 {
			e.Hot = true
		}
	} else {
		e.Heat = max(0., e.Heat-flightStep*(7.6+drag))
		if e.Heat <= 36 {
			e.Hot = false
		}
	}
}
func (e *nearFlight) pilotage() {
	if e.Tick > e.until {
		e.keys = 0
	}
	mask := e.keys
	c := e.world
	free := e.Phase == "orbit"
	air := c.Air * math.Exp(-max(0., e.Height)/11500)
	if free {
		air = 0
	}
	forward := keyAxis(mask, advanceBit, reverseBit)
	turn := keyAxis(mask, starboardBit, portBit)
	strafe := keyAxis(mask, rightBit, leftBit)
	climb := keyAxis(mask, raiseBit, lowerBit)
	pitch := keyAxis(mask, pitchUpBit, pitchDownBit)
	lean := keyAxis(mask, bankLeftBit, bankRightBit)
	top := 394. / (1 + .375*air)
	if free {
		top = min(62000., max(4930., c.Radius*.014))
	}
	const sideResponse = .22
	coast := .77 + .21*air
	coastWindow := 0.
	braking := false
	if e.Auto {
		if mask != 0 {
			e.Auto = false
			e.say("航线解除 · 手动飞行")
		} else {
			// Keep a stand-off at an outcrop or a moving animal. For a
			// pad or picked point, close the last metre under thrust.
			hold := 0.
			if e.Target >= coreSlot && e.Target < trackSlot {
				hold = 124
			}
			if e.Target >= trackSlot && e.Target < fieldSlot {
				hold = 292
			}
			if e.Target == markSlot && !free {
				// One step at the current speed plus the geometric tail
				// of the slower of the two responses after thrust ends.
				coastWindow = flightStep / min(sideResponse, 1-math.Exp(-flightStep/coast))
			}
			dist := e.Distance - hold
			err := wrapped(e.Bearing - e.Yaw)
			turn = airLimit(err*2.23-e.yawRate*.85, 1)
			if dist > 11 {
				e.Throttle = min(.92, dist/(top*2.3)) * max(0., math.Cos(err)) // no forward push in a turn
				// Count the ground we would cover coasting to a stop.
				// Taper thrust as the remaining approach runs out.
				if coastWindow > 0 {
					remaining := dist - math.Hypot(e.Speed, e.Side)*(coastWindow-flightStep)
					if limit := max(0., remaining) / (top * coastWindow); e.Throttle > limit {
						e.Throttle = limit
						braking = true
					}
				}
			} else {
				e.Throttle = 0
				if math.Abs(e.Speed) < 5 {
					turn = 0
				}
				if math.Abs(e.Speed) < .85 && math.Abs(e.VSpeed) < 4 {
					e.Auto = false
					e.say("到达导航点 · 已悬停")
				}
			}
			h := max(e.Surface.Ceiling+91, e.anticipate(min(max(0., dist), max(0., e.Speed*2.96+67)), e.Yaw)+76)
			climb = airLimit((h-e.Height)*.014-e.VSpeed*.007, 1)
		}
	}
	if forward != 0 {
		e.Throttle = max(-.31, min(1., e.Throttle+forward*.68*flightStep))
		if e.Throttle*forward < 0 && math.Abs(e.Throttle) < .076 {
			e.Throttle = 0
		}
	}
	e.manualBoost(mask, air)
	if e.Boost {
		top *= 1.86
	}
	tau := 1.37 + .025*c.Gravity + .34*air
	want := e.Throttle * top
	if math.Abs(e.Throttle) < .015 || (braking && want < e.Speed) {
		tau = coast
	}
	e.Speed += (want - e.Speed) * (1 - math.Exp(-flightStep/tau))
	if math.Abs(e.Speed) < .04 && want == 0 {
		e.Speed = 0
	}
	rudder := 1.31 / (1 + .73*math.Abs(e.Speed/top))
	e.yawRate += (turn*rudder - e.yawRate) * .33
	e.Yaw = wrapped(e.Yaw + flightStep*e.yawRate)
	e.Side += (strafe*top*.328 - e.Side) * sideResponse
	if math.Abs(e.Side) < .02 {
		e.Side = 0
	}
	e.Bank += (-.52*e.yawRate/rudder + lean*.79 - strafe*.18 - e.Bank) * .25
	e.Pitch += (pitch*.64 - .094*e.Throttle + climb*.12 - e.Pitch) * .19
	time := float64(e.Tick) * flightStep
	factor := min(1., math.Abs(e.Speed)/47) * air
	e.Wind = [2]float64{air * (math.Sin(time*.15+e.At[0]) + 1.52) * 4.2, air * math.Cos(time*.11+e.At[1]) * 4.7}
	sn, cs := math.Sincos(e.Yaw)
	east, north := sn*e.Speed+cs*e.Side, cs*e.Speed-sn*e.Side
	if free {
		e.VSpeed = 0
		e.GroundSpeed = math.Hypot(east, north) * c.Radius / (e.Height + c.Radius)
		e.displace(east*flightStep*c.Radius/(e.Height+c.Radius), north*flightStep*c.Radius/(e.Height+c.Radius))
		e.Tilt, e.Lift, e.Gear = 0, 0, 0
	} else {
		if !e.Auto {
			east += e.Wind[0] * factor
			north += e.Wind[1] * factor
		}
		dy := climb*(97-.95*c.Gravity) + pitch*math.Abs(e.Speed)*.51
		if e.Skids < 160 && dy < 0 {
			dy = max(dy, -max(3., (e.Skids-9)*.81))
		}
		// Follow the rising terrain before we reach the hard contact
		// envelope. Down-thrust cannot override a ridge warning.
		if speed := math.Hypot(east, north); speed > 48 && e.Height < 3100 {
			heading := math.Atan2(east, north)
			reach := speed*4.9 + 214
			if e.Auto && coastWindow > 0 {
				// Retain the long warning in a turn. Once the projected
				// drift is within a hull span of the course, check through
				// the stop or the coasting distance, whichever is farther.
				drift := speed * coastWindow
				if math.Abs(wrapped(e.Bearing-heading))*drift < flightSpan {
					reach = min(reach, max(e.Distance, drift)+2*flightSpan)
				}
			}
			ahead := e.anticipate(reach, heading)
			headroom := ahead + min(156., speed*.32+27) - e.Height
			if headroom > 0 {
				dy = max(dy, min(258., headroom*1.17))
			}
		}
		if e.Height > 12900 && dy > 0 {
			dy = min(dy, max(0., (13000-e.Height)*.69))
		}
		// The flight computer holds the local horizon, including the
		// centrifugal and gravity compensation of a vectored engine.
		accel := max(22., 64-c.Gravity*.87)
		if dy > 103 && e.VSpeed < dy {
			accel += min(99., (dy-103)*.73)
		}
		e.VSpeed += airLimit((dy-e.VSpeed)*.29, accel*flightStep)
		if math.Abs(e.VSpeed) < .011 {
			e.VSpeed = 0
		}
		prior := e.GroundSpeed
		e.GroundSpeed = math.Hypot(east, north)
		if ratio := e.climbPace(east, north, e.GroundSpeed, prior); ratio < 1 {
			east *= ratio
			north *= ratio
			e.Speed *= ratio
			e.Side *= ratio
			e.GroundSpeed *= ratio
		}
		distance := e.GroundSpeed * flightStep
		safe := e.Surface.Ceiling
		// Resolve the swept path, including high-speed flight between
		// consecutive server frames. Safety autopilot has priority over K.
		if e.Height < 3200 {
			n := max(1, int(math.Ceil(distance/10)))
			for j := 1; j <= n; j++ {
				d := float64(j) * flightStep / float64(n)
				at := e.At.offsetMeters(d*east, d*north, c.Radius)
				_, level, _ := c.floor(at)
				if e.Height-level < 150 {
					v := c.surveyLanding(at, e.Yaw)
					level = max(level, v.Ceiling)
				}
				// The craft has only climbed for d seconds at this sample.
				// Project that contact envelope to the end of the 200 ms tick.
				// A summit between two safe endpoints can be above their chord.
				safe = max(safe, level+max(0., e.VSpeed)*(flightStep-d))
			}
		}
		low := safe + footHeight + 6.8
		if low > e.Height+e.VSpeed*flightStep {
			e.VSpeed = max(0., e.VSpeed)
			if low > e.Height+1.25 {
				e.say("地形防撞 · 限速爬升")
				e.Speed *= .79
				e.Side *= .79
				e.VSpeed = min(266., e.VSpeed+19)
			}
			if low > e.Height+12 {
				east, north, e.GroundSpeed = 0, 0, 0
			}
		}
		e.approachSteel(&east, &north, low)
		old, alt, heading := e.At, e.Height, e.Yaw
		e.displace(east*flightStep, north*flightStep)
		e.Height = max(min(low, e.Height+12), min(13000., e.Height+e.VSpeed*flightStep))
		if c.terminalHit(old, alt, e.At, e.Height) {
			e.At, e.Height, e.Yaw = old, alt, heading
			e.holdClear()
		}
		e.Tilt += (1 - coastBlend((math.Abs(e.Speed)-40)/181) - e.Tilt) * .3
		e.Gear = max(0., e.Gear-.14)
		e.Lift = min(1., max(.064, e.Tilt*(.46+.011*c.Gravity+e.VSpeed*.004)))
	}
	e.Thrust = min(1., .067+math.Abs(e.Throttle)*.69+math.Abs(e.Speed/top)*.19)
	if e.Boost {
		e.Thrust = 1
	}
}

// Reduce the horizontal component before the skids reach a rising
// face. Follow the current turn as well as the tangent. A change in
// helm cannot cancel a warning from the ridge straight ahead.
func (e *nearFlight) climbPace(east, north, speed, prior float64) float64 {
	if speed < 75 || e.Height >= 3070 || e.VSpeed <= 22 {
		return 1
	}
	c := e.world
	limit := 1.
	brg := math.Atan2(east, north)
	margin := min(93., speed*.124+18) + footHeight
	for ray := 0; ray < 2; ray++ {
		if ray == 1 && math.Abs(e.yawRate) < .083 {
			break
		}
		for j := range 23 {
			t := .2 + float64(j)*.088
			half := float64(ray) * e.yawRate * (t - flightStep) * .5
			arc := speed * t
			if math.Abs(half) > .001 {
				arc *= math.Sin(half) / half
			}
			sn, cs := math.Sincos(brg + half)
			arc += flightSpan
			q := e.At.offsetMeters(arc*sn, arc*cs, c.Radius)
			_, level, _ := c.floor(q)
			// A summit under a wing can carry trees whose crowns extend
			// beyond the flight envelope. Probe both sides of the near
			// corridor before the full collision sweep has to intervene.
			if (c.Terrain == 0 || c.Terrain == 7) && t <= 1.38 && e.Height < 890 && level+209 > e.Height {
				for _, hand := range [...]float64{-1., 1.} {
					reach := hand * (flightSpan + 6)
					wing := e.At.offsetMeters(arc*sn+reach*cs, arc*cs-reach*sn, c.Radius)
					_, high, _ := c.floor(wing)
					level = max(level, high)
				}
				if level < 690 {
					level += 37
				}
			}
			rise := level - e.Height + margin
			if rise <= 0 {
				continue
			}
			// Count only available lift at short lead times. At longer
			// horizons allow for acceleration up to the normal climb rate.
			budget := t * min(258., e.VSpeed+min(94., t*51))
			if rise > budget {
				limit = min(limit, budget/rise)
			}
		}
	}
	// Brake against actual ground speed, before this tick's thrust.
	// Boost cannot replace all the speed that a safety brake removes.
	brake := min(prior, speed)*(1-flightStep*.66) - 48*flightStep
	return max(.37, brake/speed, limit)
}
