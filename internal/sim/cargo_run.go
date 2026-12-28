package sim

import "math"

// A cargo inspection flight in the A-01 survey tangent. These are control
// points in metres, not timers or gates. Cruise goes through the lower
// passage twice, around the right kiln and inside the crown of the lift.
var tidalRun = [...]axis3{
	{}, {38, 191, -411}, {74, 205, -971}, {95, 191, -1489},
	{77, 219, -1900}, {10, 261, -2260}, {-99, 303, -2640},
	{-121, 330, -2910}, {48, 357, -3160}, {480, 383, -3295},
	{1075, 428, -3380}, {1590, 506, -3470}, {2090, 579, -3580},
	{2590, 644, -3430}, {2910, 710, -2950}, {2910, 769, -2440},
	{2530, 838, -1830}, {2020, 928, -1614}, {1482, 1045, -1750},
	{1115, 1149, -2095}, {935, 1240, -2380}, {853, 1340, -2700},
	{850, 1422, -3240}, {754, 1530, -3780}, {389, 1666, -4096},
	{60, 1726, -4050}, {0, 1742, -3890}, {0, 1745, -3698},
	{-58, 1747, -3610}, {-201, 1756, -3546}, {-335, 1765, -3375},
	{-394, 1773, -3260}, {-524, 1784, -3163}, {-893, 1821, -3162},
	{-1280, 1910, -3421}, {-1809, 2025, -3815}, {-2039, 2129, -4271},
	{-1880, 2206, -4921}, {-1269, 2270, -5240}, {-605, 2351, -5092},
	{94, 2434, -4729}, {527, 2489, -4035}, {569, 2542, -3313},
	{458, 2630, -2720}, {0, 2719, -2436}, {-603, 2855, -2522},
	{-1120, 2998, -3007}, {-1121, 3125, -3751}, {-613, 3234, -4146},
	{0, 3370, -4018}, {340, 3482, -3620}, {658, 3551, -3108},
	{1255, 3575, -2331}, {2059, 3380, -2256}, {2901, 2980, -2561},
	{3475, 2627, -3385}, {3225, 2160, -4536}, {2590, 1832, -5244},
	{1874, 1496, -6062}, {915, 1104, -6491}, {195, 776, -6257},
	{-88, 459, -5805}, {-61, 278, -5426}, {-85, 242, -4980},
	{-238, 282, -4480}, {-265, 308, -3960}, {-210, 399, -3360},
	{-153, 367, -2844}, {-205, 259, -2109}, {-206, 207, -1444},
	{-108, 209, -867}, {-11, 161, -456}, {},
}

type cargoKnot struct {
	point        axis3
	length, pace float64
	lane, visit  int
}

type cargoRun struct {
	path           []cargoKnot
	cursor, anchor int
	along, speed   float64
	paused         bool
}

func inspectionLane(i int) int {
	switch {
	case i < 5:
		return 1
	case i < 11:
		return 2
	case i < 24:
		return 3
	case i < 34:
		return 4
	case i < 52:
		return 5
	case i < 62:
		return 6
	case i < 68:
		return 7
	default:
		return 8
	}
}

func terminalBend(a, b, c, d axis3, u float64) axis3 {
	span := c.sub(b).length()
	tangent := func(v axis3) axis3 { return v.mul(span / max(1., v.length())) }
	s := u * u * (3 - 2*u)
	return b.mul(1 - s).add(c.mul(s)).add(tangent(c.sub(a)).mul(u * (1 - u) * (1 - u))).sub(tangent(d.sub(b)).mul(u * u * (1 - u)))
}

// Resample before engaging. The reference altitude is adjusted for the
// planet's actual terrain, and both the outbound and inbound paths must
// fit between the installed beams. Never hand an obstructed route to the
// controller. Do not use hidden production records to chart this course.
func (f *terminalFrame) inspect(c *descentChart, start axis3) *cargoRun {
	controls := tidalRun
	controls[0] = start
	pad := c.Sites[0]
	controls[len(controls)-1] = f.local(c, pad.At, pad.H+deckRise+footHeight+86)
	return f.course(c, controls[:], func(i int) (int, int) { return inspectionLane(i), 0 })
}

func (f *terminalFrame) course(c *descentChart, controls []axis3, segment func(int) (int, int)) *cargoRun {
	start := controls[0]
	end := controls[len(controls)-1]
	path := make([]cargoKnot, 0, 2200)
	path = append(path, cargoKnot{point: start, lane: 1})
	for i := 0; i < len(controls)-1; i++ {
		a, b, p, d := controls[max(0, i-1)], controls[i], controls[i+1], controls[min(len(controls)-1, i+2)]
		lane, visit := segment(i)
		n := max(6, int(math.Ceil(p.sub(b).length()/18)))
		for j := 1; j <= n; j++ {
			q := terminalBend(a, b, p, d, float64(j)/float64(n))
			at, height := f.world(c, q)
			_, level, _ := c.floor(at)
			// A 100 m terrain margin includes the tree crowns and the small
			// surveyed structures. Fade it on the final stretch above the apron.
			safe := level + 58 + max(0., min(42., (math.Hypot(q.x-end.x, q.z-end.z)-116)*.31))
			if height < safe {
				q.y += safe - height
			}
			path = append(path, cargoKnot{point: q, lane: lane, visit: visit, pace: 121})
		}
	}
	last := len(path) - 1
	// Limit terrain avoidance gradients before computing distance and the
	// bend speed. Preserve both end fixes exactly.
	for i := 1; i < last; i++ {
		a, b := path[i-1].point, &path[i].point
		b.y = max(b.y, a.y-.47*math.Hypot(a.x-b.x, a.z-b.z))
	}
	for i := last - 1; i > 0; i-- {
		a, b := path[i+1].point, &path[i].point
		b.y = max(b.y, a.y-.47*math.Hypot(a.x-b.x, a.z-b.z))
	}
	// Round terrain crests without cutting into them. The smoothed line
	// still has to pass the same full collision check as the raw fixes.
	for pass := 0; pass < 3; pass++ {
		prev := path[0].point.y
		for i := 1; i < last; i++ {
			here := path[i].point.y
			path[i].point.y = max(here, (prev+2*here+path[i+1].point.y)*.25)
			prev = here
		}
	}
	for i := 1; i <= last; i++ {
		a, b := path[i-1].point, path[i].point
		r := b.sub(a)
		distance := r.length()
		if distance < .01 || f.sweep(a, b, flightSpan+14) < 1 || b.y+f.Datum > 12000 {
			return nil
		}
		if len(c.Monuments) != 0 {
			from, h := f.world(c, a)
			to, k := f.world(c, b)
			if c.terminalHit(from, h, to, k) {
				return nil
			}
		}
		path[i].length = path[i-1].length + distance
		// Limit vertical speed and the resultant lateral acceleration.
		pace := min(121., 47*distance/max(.01, math.Abs(r.y)))
		if i < last {
			v := path[i+1].point.sub(b)
			angle := v.separation(r)
			if angle > .0001 {
				pace = min(pace, math.Sqrt(7.8*(distance+v.length())*.5/angle))
			}
		}
		path[i].pace = pace
	}
	// Speed must be reachable with the available acceleration in both
	// directions. A low starting speed leaves time to look up at the span.
	path[last].pace = 0
	for i := last - 1; i > 0; i-- {
		next := path[i+1]
		path[i].pace = min(path[i].pace, math.Sqrt(next.pace*next.pace+16*(next.length-path[i].length)))
	}
	return &cargoRun{path: path}
}

func (e *nearFlight) stopCircuit() {
	e.run = nil
	e.Vista = 0
	e.Series = nil
	e.TourLeft = 0
	e.Circuit = 0
}

func (e *nearFlight) beginCircuit() string {
	if r := e.run; r != nil {
		r.paused = !r.paused
		e.Circuit = -e.Circuit
		if r.paused {
			e.say("巡航暂停 · 8 继续 · X 接管")
		} else {
			e.say("继续巡航 · 8 暂停 · X 接管")
		}
		return ""
	}
	f := e.world.terminal()
	if f == nil || (e.Phase != "air" && e.Phase != "ground") {
		return "请在 A-01 登陆站起飞"
	}
	d, _ := e.At.fix(e.world.Home, e.world.Radius)
	if d > 115 || e.GroundSpeed > 6 || math.Abs(e.VSpeed) > 6 || e.Height > e.world.Sites[0].H+251 || e.Recall || e.Auto || e.Reading > 0 {
		return "请先回到 A-01 起降坪附近悬停"
	}
	if e.Phase == "ground" {
		if e.Surface.Site != 0 {
			return "请先从野外起飞"
		}
		e.clearOrders()
		e.mode = "circuit"
		e.liftOff()
		e.say("准备离坪 · 绕塔巡航")
		return ""
	}
	if e.Skids < 46 {
		return "起飞后请先升至距地 46 米"
	}
	r := f.inspect(e.world, f.local(e.world, e.At, e.Height))
	if r == nil {
		return "山脊或设备占用航道 · 请手动飞行"
	}
	e.clearOrders()
	e.run = r
	e.Circuit = 1
	e.Auto = true
	e.Target = 0
	e.say("绕塔巡航 · 8 暂停 · X 接管")
	return ""
}

// Sample ahead without advancing the current control interval.
func (r *cargoRun) position(s float64) axis3 {
	i := r.cursor
	for i < len(r.path)-2 && r.path[i+1].length < s {
		i++
	}
	a, b := r.path[i], r.path[i+1]
	u := max(0., min(1., (s-a.length)/(b.length-a.length)))
	return a.point.mul(1 - u).add(b.point.mul(u))
}

// The ship, all observers and the collision sweep use the same server
// fixes. Normal controls take the helm with the current tilt and speed.
func (e *nearFlight) circuitTick() bool {
	r := e.run
	if r == nil {
		return false
	}
	c := e.world
	f := c.terminal()
	if e.Vista != 0 {
		f = nil
		if m := c.monument(r.anchor); m != nil {
			f = &m.terminalFrame
		}
	}
	if !e.Auto || f == nil || (e.keys != 0 && e.Tick <= e.until) {
		e.stopCircuit()
		if f == nil {
			e.armBrake()
		}
		return false
	}
	for r.cursor < len(r.path)-2 && r.path[r.cursor+1].length < r.along {
		r.cursor++
	}
	last := r.path[len(r.path)-1].length
	a, b := r.path[r.cursor], r.path[r.cursor+1]
	lane := b.lane
	if b.visit > 0 {
		e.Vista = b.visit
	}
	// A short chord gives a stable nose angle even as we cross a knot.
	// Look further ahead on the fast sections, and hold heading at rest.
	towards, _ := f.world(c, r.position(r.along+22+.26*r.speed))
	d, yaw := e.At.fix(towards, c.Radius)
	if d < 1 || r.paused && r.speed == 0 {
		yaw = e.Yaw
	}
	v := math.Sqrt(max(0., 16*(last-r.along)))
	if r.cursor+2 < len(r.path) {
		scale := (b.length - r.along) / (b.length - a.length)
		v = min(v, b.pace+min(0., a.pace-b.pace)*scale)
		if r.cursor == 0 {
			v = b.pace
		}
	}
	if r.paused {
		v = 0
		lane = -lane
	}
	e.Circuit = lane
	delta := wrapped(yaw - e.Yaw)
	if math.Abs(delta) > .31 {
		v = 0
	}
	turn := airLimit(delta/.34, .47)
	e.Yaw = wrapped(e.Yaw + turn*flightStep)
	e.yawRate = mixHeight(e.yawRate, turn, .37)
	accel := 9.2
	if r.paused {
		accel = 26
	}
	r.speed += airLimit(v-r.speed, accel*flightStep)
	r.along = min(last, r.along+r.speed*flightStep)
	if e.Vista != 0 {
		e.TourLeft = int(math.Ceil(last - r.along))
	}
	p := r.position(r.along)
	at, h := f.world(c, p)
	_, level, _ := c.floor(at)
	if c.terminalHit(e.At, e.Height, at, h) || h < level+footHeight+10 {
		e.holdClear()
		return true
	}
	e.VSpeed = (h - e.Height) / flightStep
	ground, _ := e.At.fix(at, c.Radius)
	if ground < 1e-6 {
		ground = 0
	}
	e.GroundSpeed = ground / flightStep
	e.At, e.Height = at, h
	e.Speed, e.Side = e.GroundSpeed, 0
	normal, limit := 19., .47
	if e.Vista != 0 && lane >= 4 && lane <= 6 {
		// The thrusters bank into the large turn. At 120 m/s the
		// canopy clears the sill even on the small rocky bodies.
		normal, limit = max(c.Gravity, 8), .62
	}
	e.Bank = mixHeight(e.Bank, -airLimit(math.Atan2(e.yawRate*r.speed, normal), limit), .21)
	elevation := math.Atan2(e.VSpeed, max(21., e.GroundSpeed))
	e.Pitch = mixHeight(e.Pitch, airLimit(.75*elevation-.018, .38), .27)
	e.Throttle = e.Speed * (1 + .375*c.Air*math.Exp(-max(0., h)/11500)) / 394
	e.Tilt = 1 - coastBlend((e.Speed-29)/105)
	e.Gear = 0
	e.Thrust = .076 + .82*e.Throttle
	e.Lift = .18 + .56*e.Tilt
	e.manualBoost(0, 0)
	if r.along >= last {
		arrival := "回到 A-01 上空 · 已悬停"
		if e.Vista != 0 {
			arrival = "穿越完成 · 已在勘察区上空悬停"
		} else {
			e.Circuited = true
		}
		e.clearOrders()
		e.stage("air")
		e.Tilt = 1
		e.say(arrival)
	}
	return true
}
