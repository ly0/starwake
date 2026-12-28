package sim

import (
	"math"
	"slices"
)

// Phase, position, input expiry, and every landing/scan decision run on the
// grid clock. A client may suggest a destination, never a new position.
const (
	signalSlot = 3
	coreSlot   = 8
	trackSlot  = 13
	fieldSlot  = 19
	markSlot   = 20
)

type groundTrack struct {
	At     globePoint `json:"at"`
	Height float64    `json:"height"` // hull origin above reference sphere, m
	Yaw    float64    `json:"yaw"`    // clockwise from local true north
	Pitch  float64    `json:"pitch"`
	Bank   float64    `json:"bank"`
	Gear   float64    `json:"gear"`
	Tilt   float64    `json:"tilt"`
	Thrust float64    `json:"thrust"`
	Lift   float64    `json:"lift"`
	Phase  string     `json:"phase"`
}
type landerState struct {
	Vista     int   `json:"vista,omitempty"`
	Series    []int `json:"series,omitempty"`
	TourLeft  int   `json:"tourLeft,omitempty"` // metres along the cleared route
	Circuit   int   `json:"circuit,omitempty"`
	Circuited bool  `json:"circuited,omitempty"`
	groundTrack
	Ref         int64         `json:"ref"`
	Tick        uint64        `json:"tick"`
	Way         int           `json:"way"`
	Sector      int           `json:"sector"`
	Leg         int           `json:"leg,omitempty"`
	Legs        int           `json:"legs,omitempty"`
	Heat        float64       `json:"heat"`
	Hot         bool          `json:"hot,omitempty"`
	Boost       bool          `json:"boost,omitempty"`
	Speed       float64       `json:"speed"`
	Side        float64       `json:"side"`
	VSpeed      float64       `json:"vs"`
	Throttle    float64       `json:"throttle"`
	GroundSpeed float64       `json:"groundSpeed"`
	Auto        bool          `json:"auto,omitempty"`
	Recall      bool          `json:"recall,omitempty"`
	Target      int           `json:"target"`
	Focus       fieldPoint    `json:"focus"`
	Mark        globePoint    `json:"mark,omitzero"`
	Distance    float64       `json:"distance"` // ground arc to target, m
	Bearing     float64       `json:"bearing"`
	Surface     contactSurvey `json:"surface"`
	Skids       float64       `json:"skids"`
	Risk        string        `json:"risk,omitempty"`
	Message     string        `json:"message,omitempty"`
	Pulse       int           `json:"pulse,omitempty"`
	Reading     int           `json:"reading,omitempty"`
	Candidate   int           `json:"candidate,omitempty"`
	Range       float64       `json:"range"`
	Err         string        `json:"err,omitempty"`
	Seen        fieldReport   `json:"log"`
	Wind        [2]float64    `json:"wind"`
}
type nearbyShip struct {
	Name string `json:"name"`
	Key  int64  `json:"key"`
	groundTrack
}
type descentView struct {
	Alert *incomingLock  `json:"alert,omitempty"`
	Ports *landingPermit `json:"ports,omitempty"`
	landerState
	Traffic []nearbyShip     `json:"traffic,omitempty"`
	Riders  []traveller      `json:"riders,omitempty"`
	Crew    []rampMarshal    `json:"crew,omitempty"`
	Service []serviceVehicle `json:"service,omitempty"`
	Life    []wildTrack      `json:"life,omitempty"`
}
type nearFlight struct {
	run          *cargoRun
	construction bool
	landerState
	world                            *descentChart
	keys                             int
	until                            uint64
	steer, yawRate, climb, lean      float64
	from, to                         globePoint
	bypass                           []globePoint
	span, course, alt, goal, oldGear float64
	mode                             string // next leg of guided flight
	keep                             bool
	infoFor                          int
}

func wrapped(x float64) float64       { return math.Atan2(math.Sin(x), math.Cos(x)) }
func airLimit(x, l float64) float64   { return max(-l, min(l, x)) }
func flightEase(x float64) float64    { return x * x * x * (x*(x*6-15) + 10) }
func descentTime(dist float64) int    { return 19 + min(94, int(6*math.Log1p(dist/49000))) }
func (e *nearFlight) say(text string) { e.Message = text; e.infoFor = 24 }
func (e *nearFlight) clearOrders() {
	e.stopCircuit()
	e.keys, e.until = 0, 0
	e.Auto, e.Recall, e.keep = false, false, false
	e.mode = ""
	e.Reading, e.Pulse = 0, 0
	e.Throttle, e.steer, e.lean, e.climb = 0, 0, 0, 0
}
func (e *nearFlight) stage(phase string) {
	e.Phase = phase
	e.bypass = nil
	e.Leg, e.Legs = 0, 0
	e.Speed, e.Side, e.VSpeed, e.GroundSpeed, e.Throttle, e.yawRate = 0, 0, 0, 0, 0, 0
	e.Boost = false
	e.keys, e.until = 0, 0
	e.Pulse, e.Reading = 0, 0
}
func (e *nearFlight) leg(phase string, q globePoint, h float64, ticks int) {
	e.stage(phase)
	e.Legs = ticks
	e.from, e.to = e.At, q
	e.span, e.course = e.At.fix(q, e.world.Radius)
	e.alt, e.goal = e.Height, h
	e.oldGear = e.Gear
	e.bypass = e.planCable()
}
func (e *nearFlight) upper() bool {
	switch e.Phase {
	case "orbit", "depart", "board", "coast":
		return true
	}
	return false
}
func (e *nearFlight) upGround() bool {
	switch e.Phase {
	case "air", "ground", "lift", "settle":
		return true
	}
	return false
}
func (e *nearFlight) target(slot int, b *biosphere) (fieldPoint, bool) {
	c := e.world
	switch {
	case slot < 0 || slot > markSlot:
		return fieldPoint{}, false
	case slot >= signalSlot && slot < coreSlot:
		return c.Signals[slot-signalSlot], true
	case !c.solid():
		return fieldPoint{}, false
	case slot < signalSlot:
		if e.Vista > 0 && e.run == nil && (e.Vista-1)/3 == slot && e.mode != "visit" {
			if m := c.monument(e.Vista); m != nil {
				return m.Entry, true
			}
		}
		v := c.Sites[slot]
		if c.station(slot) {
			v.H += deckRise
		}
		return v, true
	case slot < trackSlot:
		v := c.Samples[slot-coreSlot]
		v.H += 21
		return v, true
	case slot < fieldSlot:
		if b == nil {
			return fieldPoint{}, false
		}
		a, ok := b.nearest(e.At, slot-trackSlot)
		return fieldPoint{a.At, a.Height}, ok
	case slot == fieldSlot:
		if !e.Seen.FieldSet {
			return fieldPoint{}, false
		}
		_, h, _ := c.floor(e.Seen.Field)
		return fieldPoint{e.Seen.Field, h}, true
	default:
		if m := c.gateAt(e.Mark); m != nil {
			return m.Entry, true
		}
		_, h, _ := c.floor(e.Mark)
		return fieldPoint{e.Mark, h}, true
	}
}
func (e *nearFlight) guide(b *biosphere) {
	var ok bool
	e.Focus, ok = e.target(e.Target, b)
	if !ok {
		e.Target = signalSlot
		e.Focus = e.world.Signals[0]
	}
	e.Distance, e.Bearing = e.At.fix(e.Focus.At, e.world.Radius)
}
func (e *nearFlight) selectEntry(to globePoint) {
	if !e.world.solid() {
		return
	}
	_, h, _ := e.world.floor(to)
	if e.world.parcels != nil {
		e.world.buildingRoofs(to.up().mul(e.world.Radius), flightSpan+buildingRadius, func(f solidFeature) {
			h = max(h, f.H+f.Rise)
		})
	}
	// Enter high up the inbound arc and flare to a safe stationary hover.
	// The end fix stays on the same chart even if the target was an animal.
	h += footHeight + 86
	if e.Vista != 0 || e.Target == markSlot && e.world.gateAt(to) != nil {
		h = max(h, e.Focus.H)
	}
	e.leg("entry", to, h, 75)
}
func (e *nearFlight) orbitalRoute() {
	if e.Recall {
		d, _ := e.At.fix(e.world.Home, e.world.Radius)
		if d < .02 {
			e.leg("board", e.world.Home, e.world.Start, 26)
		} else {
			e.mode = "board"
			e.leg("coast", e.world.Home, floatOrbit, descentTime(d))
		}
		return
	}
	if !e.Auto {
		e.stage("orbit")
		return
	}
	if e.Target >= signalSlot && e.Target < coreSlot {
		if e.Distance <= 5 {
			e.stage("orbit")
			e.Auto = false
			e.say("轨道信号在范围内 · C 采集")
			return
		}
		e.mode = "orbit"
		e.leg("coast", e.Focus.At, floatOrbit, descentTime(e.Distance))
		return
	}
	to := e.Focus.At
	// Lead in from a fix behind the selected approach. No midpoint
	// teleport at the transition to the low-altitude terrain renderer.
	arc := min(e.world.Radius*.094, 122000.)
	_, back := to.fix(e.At, e.world.Radius)
	if e.Distance < arc*1.18 {
		back = e.Yaw + math.Pi
	}
	// Re-enter through the clear approach under the outer loop. A
	// straight descent over the far side can meet an inclined stay at
	// 4-6 km even though the apron itself has full vertical clearance.
	if f := e.world.terminal(); f != nil {
		if d, _ := to.fix(e.world.Sites[0].At, e.world.Radius); d < 550 {
			back = f.Bearing + math.Pi
		}
	}
	inbound := e.world.monument(e.Vista)
	if e.Target == markSlot {
		inbound = e.world.gateAt(to)
	}
	if m := inbound; m != nil {
		_, az := to.fix(m.At, e.world.Radius)
		back = az + math.Pi
		// Flare outside the A-01 freight rim, where the terrain is
		// still clear at the lower end of the inbound descent.
		arc = min(arc, 36500.)
	}
	top := to.offsetMeters(math.Sin(back)*arc, math.Cos(back)*arc, e.world.Radius)
	d, _ := e.At.fix(top, e.world.Radius)
	if d < 4300 {
		e.selectEntry(to)
		return
	}
	e.mode = "entry"
	e.leg("coast", top, floatOrbit, descentTime(d))
}
func (e *nearFlight) rise() {
	if e.Phase == "ground" || e.Phase == "settle" {
		e.mode = "climb"
		e.liftOff()
		return
	}
	if e.Height >= floatOrbit-.01 {
		e.Height = floatOrbit
		e.stage("orbit")
		e.orbitalRoute()
		return
	}
	if e.leaveTerminal() {
		return
	}
	ticks := max(17, int(60*math.Sqrt((floatOrbit-e.Height)/floatOrbit)))
	e.leg("climb", e.At, floatOrbit, ticks)
}
func (e *nearFlight) liftOff() {
	e.leg("lift", e.At, max(e.Height+54, e.Surface.Ceiling+62), 16)
}
func (e *nearFlight) plot() {
	switch e.Phase {
	case "orbit":
		e.orbitalRoute()
	case "ground":
		e.mode = "air"
		if e.Distance > 28000 || e.Focus.H == floatOrbit {
			e.mode = "climb"
		}
		e.liftOff()
	case "air":
		if e.Distance > 28000 || e.Focus.H == floatOrbit {
			e.rise()
		}
	}
}
func (e *nearFlight) flyLeg(p *pilot, now int64) {
	c := e.world
	e.Leg++
	u := float64(e.Leg) / float64(e.Legs)
	time := flightEase(u)
	gear, tilt, nose, thrust, lift, bank := 0., 0., 0., .62, .05, 0.
	if e.Phase == "entry" {
		// Flight path becomes progressively shallower. Flare in ground
		// effect, after horizontal deceleration has already begun.
		tilt = coastBlend((u - .55) / .41)
		thrust = .76 - .66*tilt
		lift = .06 + .8*tilt
		nose = -.81 * coastBlend(u/.14) * (1 - coastBlend((u-.52)/.42))
		bank = math.Sin(2*math.Pi*u) * .19
	} else if e.Phase == "climb" {
		tilt = 1 - coastBlend((u-.28)*1.74)
		thrust = .15 + .81*(1-tilt)
		nose = 1.21 * coastBlend(u/.36) * (1 - coastBlend((u-.71)/.29))
		lift = .12 + .88*tilt
		gear = e.oldGear * (1 - coastBlend(3*u))
	} else if e.Phase == "settle" || e.Phase == "lift" {
		tilt, thrust, lift = 1, .04, .66
		if e.Phase == "settle" {
			gear = mixHeight(e.oldGear, 1, coastBlend(u*2.27))
			lift = .78 * (1 - coastBlend((u-.7)/.3))
			nose = e.Surface.Pitch * time
			bank = e.Surface.Roll * time
		} else {
			gear = e.oldGear * (1 - coastBlend((u-.29)*1.69))
			lift = .85 * coastBlend(u*5)
		}
	} else if e.Phase == "coast" {
		bank = -.35 * math.Sin(2*math.Pi*u)
		thrust = .18 + .79*math.Sin(math.Pi*u)
	} else if e.Phase == "depart" {
		nose = -.55 * math.Sin(math.Pi*u)
		thrust = .98 - .72*u
	} else if e.Phase == "board" {
		nose = .83 * math.Sin(math.Pi*u)
		thrust = .44 + .54*math.Sin(math.Pi*u)
	}
	last, old := e.At, e.Height
	e.At, e.Height = e.checkpoint(e.Leg)
	if e.Leg < len(e.bypass) {
		e.At = e.bypass[e.Leg]
	}
	if e.span > .001 {
		delta, bearing := e.At.fix(e.to, c.Radius)
		if delta > .5 {
			e.Yaw = wrapped(e.Yaw + wrapped(bearing-e.Yaw)*.31)
		}
	}
	if e.Phase == "entry" && e.Height < 3400 && e.Leg < e.Legs {
		_, floor, _ := c.floor(e.At)
		protect := floor + footHeight + 79
		if e.Height < protect {
			e.Height = protect
		}
	}
	if c.terminalHit(last, old, e.At, e.Height) {
		e.At, e.Height = last, old
		e.holdClear()
		return
	}
	e.VSpeed = (e.Height - old) / flightStep
	length, _ := last.fix(e.At, c.Radius)
	e.GroundSpeed = length / flightStep
	e.Speed = e.GroundSpeed * (1 + e.Height/c.Radius)
	e.Gear, e.Tilt, e.Lift, e.Thrust = gear, tilt, lift, thrust
	e.Pitch += (nose - e.Pitch) * .36
	e.Bank += (bank - e.Bank) * .36
	if e.Leg < e.Legs {
		return
	}
	switch e.Phase {
	case "depart":
		e.stage("orbit")
		e.say("停泊轨道 · C 采集信号 · R 引导航向")
		if e.Auto {
			e.orbitalRoute()
		}
	case "coast":
		switch e.mode {
		case "board":
			e.leg("board", c.Home, c.Start, 26)
		case "entry":
			e.selectEntry(e.Focus.At)
		default:
			e.stage("orbit")
			e.Auto = false
			e.say("轨道信号在范围内 · C 采集")
		}
	case "entry":
		e.stage("air")
		e.Tilt = 1
		e.Auto = false
		if e.Vista != 0 {
			if why := e.beginVisit(e.Vista); why != "" {
				e.say(why)
			}
		} else if m := e.world.gateAt(e.Mark); e.Target == markSlot && m != nil {
			_, e.Yaw = e.At.fix(m.At, e.world.Radius)
			e.say(m.Name + "入口 · L 选择穿越，或手动驾驶")
		} else if e.Target == markSlot && e.world.hasBuilding(e.Mark) {
			e.say("设施上空悬停 · 按 7 近看 · 着陆请另选空地")
		} else {
			e.say("低空悬停 · 检查净空后按 F 放下起落架")
		}
	case "settle":
		e.stage("ground")
		e.Pitch, e.Bank = e.Surface.Pitch, e.Surface.Roll
		e.Gear, e.Lift, e.Thrust = 1, 0, 0
		e.Auto = false
		p.landRecord(e, now)
		e.Seen = p.atlas[c.key()]
		e.say("支脚承重 · 引擎怠速 · C 扫描 · W 起飞")
	case "lift":
		e.stage("air")
		if e.mode == "climb" {
			e.rise()
		} else if e.mode == "visit" {
			if why := e.beginVisit(e.Vista); why != "" {
				e.say(why)
			}
		} else if e.mode == "circuit" {
			e.mode = ""
			if why := e.beginCircuit(); why != "" {
				e.say(why)
			}
		} else {
			e.say("离地 · 已收起起落架")
		}
	case "climb":
		e.stage("orbit")
		e.orbitalRoute()
	case "board":
		p.deliverField(e, now)
		p.endFlight("登陆舰已归还 · 母舰接管")
	}
}
func (z *sector) landingTraffic(e *nearFlight) []nearbyShip {
	var others []nearbyShip
	for _, p := range z.pilots {
		f := p.nearFlight
		if f == nil || f == e {
			continue
		}
		others = append(others, nearbyShip{p.ship.Name, f.Ref, f.groundTrack})
	}
	if len(others) > 16 {
		at := e.At.up()
		slices.SortFunc(others, func(a, b nearbyShip) int {
			x, y := at.dot(a.At.up()), at.dot(b.At.up())
			if x > y {
				return -1
			}
			if x < y {
				return 1
			}
			return 0
		})
		others = others[:16]
	}
	return others
}
func (z *sector) publicAir(p *pilot) *descentView {
	e := p.nearFlight
	if e == nil {
		return nil
	}
	v := &descentView{landerState: e.landerState, Traffic: z.landingTraffic(e)}
	if e.world != nil && z.world != nil {
		v.Ports = e.world.Ports
		v.Alert = z.ringThreat(p, z.world.now())
		v.Service = e.world.apron(e.At, e.Height, z.world.frame)
		v.Crew = marshals(v.Service)
		v.Riders = e.world.passengers(v.Service, z.world.frame)
	}
	if e.Height < 6900 && z.biota != nil {
		v.Life = z.biota.visible(e.At)
	}
	return v
}
