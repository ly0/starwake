package sim

import (
	"fmt"
	"math"
)

// Harbour trials put private light gates in the actual station volume.
// They are optical marks. They add no metal, no pathfinding shortcuts and
// no position resets. A pass is evaluated on the existing 5 Hz ship path.
const (
	harbourCount = 3
	harbourLimit = 210 * 1000 / TickMS
	harbourPulse = 30
	harbourTrim  = 45
)

var harbourNames = [harbourCount]string{"初灯", "慢行水道", "越潮"}
var harbourFee = [harbourCount]int{1200, 2200, 3200}

// The pilot chooses when to cut, so landing precision is in metres.
// Award radii remain the same across hulls. A voluntary lower throttle
// can be used to fine-tune before cutting. All money is in CR.
type harbourBest struct {
	Hull  int `json:"hull"`
	MM    int `json:"mm"`
	Steps int `json:"steps"`
	Cut   int `json:"cut"`
}

func (b harbourBest) band() int {
	if b.Steps == 0 {
		return 0
	}
	switch d := math.Abs(float64(b.MM)); {
	case d <= 140000:
		return 3
	case d <= 460000:
		return 2
	case d <= 1100000:
		return 1
	default:
		return 0
	}
}
func (b harbourBest) pay(course int) int {
	return harbourFee[course] * [...]int{0, 4, 7, 10}[b.band()] / 10
}

type harbourBook [harbourCount]harbourBest

// Keep existing stop records and corridors. A slow drive needs
// a longer clock for its measured cruise and exponential coast.
func trialLimit(i int) int {
	if i < legacyShips || i >= hullCount {
		return harbourLimit
	}
	h := codex.Hulls[i]
	tau := float64(h.Drive.Mass) * h.Drive.Inertia * 1e-6
	return max(harbourLimit, int(math.Ceil((16200/float64(h.Speed)+14*tau)/flightStep)))
}
func (a harbourBook) valid() bool {
	for _, b := range a {
		if b == (harbourBest{}) {
			continue
		}
		if b.Hull < 0 || b.Hull >= hullCount || b.Steps < 2 || b.Steps > trialLimit(b.Hull) || b.Cut < 1 || b.Cut >= b.Steps || b.band() == 0 {
			return false
		}
	}
	return true
}

type lightGate struct {
	Mark int `json:"mark"` // metres from launch
	Min  int `json:"min"`  // whole m/s. Max zero is open above.
	Max  int `json:"max,omitempty"`
}
type harbourCourse struct {
	Index  int          `json:"index"`
	Target int          `json:"target"`
	Gates  [2]lightGate `json:"gates"`
	Cost   int          `json:"cost"`
}

// Calibrate each course by flying a reference profile with this actual
// ship. Only distances, pass bands and cost are published. No scripted
// manoeuvres, timers or extrapolated positions can pass a light gate.
func lightPlan(d handling, course int) harbourCourse {
	cold := d.cruise(false)
	plan := harbourCourse{Index: course}
	speed, rangeKM := axis3{}, axis3{}
	advance := func(m envelope, pct int, seconds float64) {
		dx, v := m.advance(speed, axis3{x: m.limit * float64(pct) * .01}, seconds)
		rangeKM = rangeKM.add(dx)
		speed = v
	}
	ticks := func(t float64) int { return int(math.Ceil(t*5 - 1e-9)) }
	setGate := func(i int, low, high float64) {
		plan.Gates[i] = lightGate{int(math.Round(rangeKM.x * 1000)), int(math.Floor(low * 1000)), int(math.Ceil(high * 1000))}
	}
	switch course {
	case 0:
		// Fixed range lets the pilot directly compare two different fittings.
		// Retain the original threshold on fast ships. On a heavy hull
		// the gate may fall inside the coast: v <= remaining / tau.
		plan.Target = 10800
		plan.Gates[0] = lightGate{Mark: 4050, Min: min(280, d.Cruise*65/100, int(math.Floor(4800/cold.tau)))}
		return plan
	case 1:
		full, slow := ticks(max(3.4, 1.25*cold.tau)), ticks(max(3.4, 1.7*cold.tau))
		advance(cold, 100, float64(full)*flightStep)
		setGate(0, speed.x*.88, 0)
		advance(cold, 100, 1)
		advance(cold, harbourTrim, float64(slow)*flightStep)
		setGate(1, speed.x-.09*cold.limit, speed.x+.09*cold.limit)
		// With unchanged mass, distance through the end of an infinite
		// coast equals the sum of commanded speeds times step duration.
		// Integer metre rounding must agree exactly at every half metre.
		plan.Target = (d.Cruise*((full+5)*100+(slow+17)*harbourTrim) + 250) / 500
		return plan
	case 2:
		plan.Cost = d.Cost
		hot := d.cruise(true)
		advance(hot, 100, 4.6)
		setGate(0, speed.x*.87, 0)
		advance(hot, 100, 1.4)
		advance(cold, 100, 3.6)
	}
	// Infinite-coast reference. The small terminal drift cutoff is part of
	// the real test. It is never rounded away when deciding a result.
	plan.Target = int(math.Round((rangeKM.x + speed.x*cold.tau) * 1000))
	return plan
}

type harbourReading struct {
	harbourCourse
	Start    uint64      `json:"start"`
	Port     int         `json:"port"`
	Base     [3]int32    `json:"base"` // mm
	Axis     [3]float64  `json:"axis"`
	Stage    string      `json:"stage"`
	Prev     harbourBest `json:"prev,omitzero"`
	Steps    int         `json:"steps"`
	Cut      int         `json:"cut,omitempty"`
	CutAt    int         `json:"cutAt,omitempty"`
	CutSpeed int         `json:"cutSpeed,omitempty"`
	At       int         `json:"at"` // mm
	Through  [2]int      `json:"through,omitzero"`
	Medal    int         `json:"medal,omitempty"`
	Reward   int         `json:"reward,omitempty"`
	Better   bool        `json:"better,omitempty"`
	Note     string      `json:"note,omitempty"`
}
type harbourLane struct {
	harbourReading
	pos, dir axis3
	drive    handling
	hull     int
	bumps    uint64
}

func (p *pilot) inHarbourTrial() bool {
	return p.practice != nil && (p.practice.Stage == "power" || p.practice.Stage == "glide")
}

// The line starts at the real fix. Prefer a view out over the apron.
// A second attempt farther out turns across the sky, leaving the harbour
// to one side of the track. Check the whole corridor and overshoot before
// accepting an attempt, even for a tall capital or a side-on berth.
func (z *sector) lightBearing(space freeFlight, pos, origin axis3, reach float64) (axis3, bool) {
	radial := pos.sub(origin)
	span := radial.length()
	dir := radial.direction()
	across := axis3{-dir.y, dir.x, 0}.direction()
	if span > 10 {
		dir = across.sub(dir.mul(1.45)).direction()
	} else {
		dir = dir.add(axis3{z: .21}).direction()
	}
	clear := func(d axis3) bool {
		delta := d.mul(reach)
		end := pos.add(delta)
		return space.holds(end) && (space.body.model == nil || !space.body.cast(pos, delta, space.radius).hit())
	}
	// Keep the training lane away from occupied patrol routes, including
	// both the current position and the usual centre of each patrol.
	// Never move or disable an NPC. Equipment cannot grant immunity.
	var avoid [4]axis3
	n := 0
	for i := range z.crew {
		a := &z.crew[i]
		if a.Kind != "pirate" || n+2 > len(avoid) {
			continue
		}
		for _, mark := range []*Entity{&a.Entity, &a.home} {
			avoid[n] = axis3{mark.X, mark.Y, mark.Z}.sub(pos)
			n++
		}
	}
	best, bestGrade := axis3{}, math.Inf(-1)
	choose := func(v axis3) bool {
		nearest := math.Inf(1)
		for _, a := range avoid[:n] {
			along := max(0., min(reach, a.dot(v)))
			closest := a.sub(v.mul(along))
			nearest = min(nearest, closest.dot(closest))
		}
		grade := min(20., math.Sqrt(nearest)) + .32*v.dot(dir)
		if grade > bestGrade && clear(v) {
			best = v
			bestGrade = grade
			return nearest >= 400
		}
		return false
	}
	if choose(dir) {
		return dir, true
	}
	for _, lift := range []float64{.44, -.44, .84, -.84, 1.4, -1.4} {
		if choose(dir.add(axis3{z: lift}).direction()) {
			return best, true
		}
	}
	// Fibonacci directions distribute alternatives in 3D without bias to
	// the traffic plane. A blocked line is refused, never clipped.
	for i := 0; i < 96; i++ {
		z := 1 - (float64(i)+.5)/48
		a := float64(i) * 2.399963229728653
		r := math.Sqrt(1 - z*z)
		alt := axis3{r * math.Cos(a), r * math.Sin(a), z}
		if choose(alt) {
			return best, true
		}
	}
	return best, best != (axis3{})
}

func (z *sector) harbourCommand(p *pilot, c Command) bool {
	if c.Op != "lightRun" {
		return false
	}
	// A pilot can press Escape before the next owner packet. In that
	// window only the departure request is known. After acknowledgement
	// the unique server start frame identifies the run instead.
	if c.Mode == "exit" || c.Mode == "cancel" {
		if p.practice == nil || (c.Mode == "exit" && int64(p.practice.Start) != c.Ref) ||
			(c.Mode == "cancel" && p.trialRequest != c.Ref) {
			return true
		}
		if p.inHarbourTrial() {
			if p.Action == "cruise" && p.courseAxis == p.practice.dir {
				p.stop()
			}
			p.notice("已退出试航，保留滑行速度")
		}
		p.practice = nil
		return true
	}
	// Bind both the light course and any pulse charge to the departure
	// the pilot can see. No client clock or position determines scoring.
	id := c.Value
	turn := int64(z.world.frame) + 1
	switch {
	case c.Mode != "start" || id < 0 || id >= harbourCount || c.Ref < 1 || c.Ref > turn || turn-c.Ref > 30 ||
		z.port.Kind != "station" || c.Item != z.info.Orbit || c.Origin != p.sector+1 || p.Class != c.Slot:
		p.notice("航区或舰体已变化，请重新检查试航线")
	case p.inHarbourTrial() || c.Ref <= p.trialRequest || p.practice != nil && c.Ref <= int64(p.practice.Start):
		p.notice("已有试航记录，请核对后再出发")
	case p.Docked:
		p.notice("请离港后再试航")
	case p.Action != "idle" || p.velocity != (axis3{}) || p.Speed != 0 || p.BoostTicks > 0:
		p.notice("请等舰船完全停稳、增压结束")
	case p.launch != nil || p.bound != 0 || p.racing() || p.receiving() || p.Fire != "" || p.Sensors.Fire != "":
		p.notice("请先结束编队、引航、赛事或交战")
	default:
		d := p.stats.Drive
		plan := lightPlan(d, id)
		if c.Price != plan.Cost || p.Energy < plan.Cost {
			p.notice(fmt.Sprintf("请核对能量，本航次需要 %d 点", plan.Cost))
			return true
		}
		pos := p.position()
		reach := float64(plan.Target)/1000 + 3 + flightStep*d.cruise(true).limit
		axis, ok := z.lightBearing(p.flightSpace(), pos, axis3{z.port.X, z.port.Y, z.port.Z}, reach)
		if !ok {
			p.notice("当前船位无安全试航线，请先远离站壁")
			return true
		}
		r := &harbourLane{
			harbourReading: harbourReading{harbourCourse: plan, Start: uint64(turn), Port: z.berth(),
				Base: millimetres(pos), Axis: [3]float64{axis.x, axis.y, axis.z}, Stage: "power", Prev: p.LightsBook[id]},
			pos: pos, dir: axis, drive: d, bumps: p.bumps, hull: p.Class,
		}
		if id == 2 {
			z.command(p, Command{Op: "boost"})
			if p.BoostTicks != harbourPulse {
				return true
			}
		}
		p.practice = r
		p.trialRequest = c.Ref
		p.course("cruise", "100")
		p.courseAxis, p.throttle = axis, 100
		p.notice("试航 · " + harbourNames[id] + "　全推力起步")
	}
	return true
}

func (r *harbourLane) fail(note string) {
	r.Stage = "void"
	r.Note = note
}
func (p *pilot) checkThrust() {
	if !p.inHarbourTrial() {
		return
	}
	r := p.practice
	wanted := 0
	if r.Index == 2 {
		wanted = max(0, harbourPulse-r.Steps)
	}
	switch {
	case p.Docked || p.Class != r.hull || p.stats.Drive != r.drive || p.bumps != r.bumps || p.grid.port.Kind != "station" || p.grid.berth() != r.Port:
		r.fail("航区、配装或船位已变化")
	case p.BoostTicks != wanted:
		r.fail("增压状态已改变")
	case p.Action == "idle":
		if r.Stage == "power" {
			r.Stage = "glide"
			r.Cut = r.Steps
			r.CutAt = r.At
			r.CutSpeed = p.Speed
		}
	case r.Stage == "glide":
		r.fail("收油后重新推进，试航结束")
	case p.Action != "cruise" || p.courseAxis != r.dir:
		r.fail("航向已改变，试航结束")
	}
}

// Integrate the zero-input glide through the end of a pulse, then through
// normal mass. This upper bound is used solely for overshoot protection.
// Score is always measured from the actual resting point.
func (r *harbourLane) remaining(v float64, ticks int) float64 {
	cold := r.drive.cruise(false).tau
	if ticks == 0 {
		return v * cold
	}
	hot := r.drive.cruise(true).tau
	left := v * math.Exp(-float64(ticks)*flightStep/hot)
	return (v-left)*hot + left*cold
}

// Locate the crossing inside the current 200 ms step. A fast hull can
// travel several kilometres in one hot step. Using its endpoint speed or
// testing membership in a narrow slab would give the wrong result.
func passSpeed(m envelope, old, want, metres float64) int {
	lo, hi := 0., flightStep
	for n := 0; n < 40; n++ {
		t := (hi + lo) * .5
		s := want*t + (old-want)*m.tau*(-math.Expm1(-t/m.tau))
		if s*1000 < metres {
			lo = t
		} else {
			hi = t
		}
	}
	return int(math.Round(1000 * (want + (old-want)*math.Exp(-hi/m.tau))))
}
func (g lightGate) accepts(v int) bool {
	return v >= g.Min && (g.Max == 0 || v <= g.Max)
}

func (z *sector) checkLights(p *pilot, old, velocity axis3) {
	r := p.practice
	if r == nil {
		return
	}
	if !p.inHarbourTrial() {
		if z.world.frame > r.Start+uint64(r.Steps)+900 || p.Docked || z.port.Kind != "station" || z.berth() != r.Port ||
			p.Class != r.hull || r.Stage == "finish" && (p.Action != "idle" || p.velocity != (axis3{})) {
			p.practice = nil
		}
		return
	}
	delta := p.position().sub(r.pos)
	now := delta.dot(r.dir)
	before := old.sub(r.pos).dot(r.dir)
	if p.bumps != r.bumps || p.Docked || p.atEdge(r.dir) || delta.sub(r.dir.mul(now)).length() > 1e-6 || now+1e-8 < before {
		r.fail("离开试航线或触碰站壁")
		return
	}
	r.At = int(math.Round(now * 1e6))
	hot := r.Index == 2 && r.Steps < harbourPulse
	m := r.drive.cruise(hot)
	want := 0.
	if p.Action == "cruise" {
		want = m.limit * float64(p.throttle) * .01
	}
	for i, g := range r.Gates {
		if g.Mark == 0 || r.Through[i] != 0 || now*1000 < float64(g.Mark) {
			continue
		}
		r.Through[i] = passSpeed(m, velocity.dot(r.dir), want, float64(g.Mark)-before*1000)
	}
	r.Steps++
	switch {
	case r.Stage == "glide" && p.velocity == (axis3{}):
		z.judgeLights(p)
	case r.Steps >= trialLimit(r.hull):
		if r.Stage == "power" {
			p.stop()
		}
		r.fail("试航超时，已收油")
	case r.Stage == "power" && now+r.remaining(p.velocity.length(), p.BoostTicks) > float64(r.Target)*.001+2.2:
		p.stop()
		r.fail("预计冲过终点 2.2 km，已收油")
	}
}

func (z *sector) judgeLights(p *pilot) {
	r := p.practice
	r.Stage = "finish"
	if r.Cut == 0 {
		r.Note = "尚未起步就收油"
		return
	}
	for i, g := range r.Gates {
		if g.Mark == 0 {
			continue
		}
		switch v := r.Through[i]; {
		case v == 0:
			r.Note = fmt.Sprintf("未抵达 %d 号灯", i+1)
			return
		case !g.accepts(v):
			r.Note = fmt.Sprintf("%d 号灯速度未达标", i+1)
			return
		}
	}
	b := harbourBest{Hull: p.Class, Steps: r.Steps, Cut: r.Cut, MM: r.At - r.Target*1000}
	r.Medal = b.band()
	if r.Medal == 0 {
		r.Note = "停点超出 1.1 km"
		return
	}
	prev := p.LightsBook[r.Index]
	if prev.Steps != 0 && math.Abs(float64(b.MM)) >= math.Abs(float64(prev.MM)) {
		r.Note = "已达标，保留原纪录"
		return
	}
	pay := b.pay(r.Index) - prev.pay(r.Index)
	if pay < 0 || p.Credits > maxBalance-pay {
		r.Note = "余额已满，未登记本次成绩"
		return
	}
	p.LightsBook[r.Index] = b
	r.Better = true
	r.Reward = pay
	if pay > 0 {
		p.Credits += pay
		p.write(z.world.now(), "港外试航 · "+harbourNames[r.Index], pay)
	} else {
		p.dirty()
	}
	r.Note = "个人最佳"
	p.notice(fmt.Sprintf("试航 · %s　停点偏差 %+.1f m", harbourNames[r.Index], float64(b.MM)/1000))
}
