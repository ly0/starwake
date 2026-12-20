package sim

import (
	"fmt"
	"math"
	"strconv"
)

// A launch is an NPC accompanying one pilot, never a second player or a
// saved ship. Owners alone receive the next instruction. The craft, its
// heading, signals and travel are public in the grids it actually visits.
const (
	launchClass   = 1 // fast courier, the client keeps its public livery
	launchVariant = 3
	launchConsent = -1 // fleet manifests always have a positive reference
	launchMinimum = 20
	launchWait    = 90 * 1000 / TickMS
)

type Pilotage struct {
	Boat  string `json:"boat"`
	Phase string `json:"phase"`
	From  int    `json:"from"`
	To    int    `json:"to"`
	Ticks int    `json:"ticks,omitempty"`
}

type pilotBoat struct {
	helm npcHelm
	Entity
	age      int
	from     int
	incoming bool
	rally    Entity
	group    *Wing
	diverted bool
}

func (p *pilot) guideState(phase string, to, ticks int) {
	// Self is compared with its previous value before encoding. Replace
	// the immutable receipt so the last frame can't change in place.
	if p.Pilotage == nil || p.Pilotage.Phase != phase || ticks == 0 {
		p.fresh, p.grid.fresh = true, true
	}
	p.Pilotage = &Pilotage{p.launch.ID, phase, p.launch.from, to, ticks}
}

func (z *sector) launchHub() *Entity {
	if z.gate.Kind == "gate" {
		return &z.gate
	}
	if z.port.Kind == "station" {
		return &z.port
	}
	return nil
}

func (z *sector) dismiss(p *pilot, flash bool) {
	b := p.launch
	if b == nil {
		return
	}
	if p.bound == launchConsent && p.Action == "standby" {
		p.stop()
	}
	if z.objects[b.ID] == &b.Entity {
		delete(z.objects, b.ID)
		if flash {
			z.traceLaunch(b, z.launchFrame+1, false)
		}
	}
	p.launch, p.Pilotage = nil, nil
	p.fresh, z.fresh = true, true
}

func (z *sector) pilotageCommand(p *pilot, c Command) {
	id, here := z.info.ID, z.info.Orbit
	a := p.Pilotage
	if c.Origin != id+1 || c.Item != here || (a == nil && c.Target != "") || (a != nil && a.Boat != c.Target) {
		p.notice("领航员或出发地已变更，请重新确认")
		return
	}
	hub := z.launchHub()
	switch c.Mode {
	case "release":
		if a != nil {
			if a.Phase == "jump" || a.Phase == "dock" {
				p.stop()
			}
			z.dismiss(p, true)
			p.notice("领航艇已离队")
		}
		return
	case "jump", "dock":
		if z.held(p, c.Mode, z.world.now()) {
			return
		}
		if a == nil || a.Phase != "lead" || a.Ticks > 0 || p.Action != "idle" || hub == nil {
			p.notice("请先等领航艇进入引航位")
			return
		}
		if c.Mode == "jump" && hub.Kind == "gate" && exitAt(id, here) == c.Value && distance(&p.launch.Entity, hub) <= gateUseKM {
			z.command(p, Command{Op: "jump", Target: hub.ID, Value: c.Value})
		} else if c.Mode == "dock" && hub.Kind == "station" && c.Value == here {
			z.command(p, Command{Op: "dock", Target: hub.ID})
		} else {
			p.notice("请核对领航艇的停靠站或过门方向")
			return
		}
		if p.Action == c.Mode {
			p.guideState(c.Mode, here, 0)
		}
		return
	case "undock", "launch":
	default:
		p.notice("请选择本次领航的操作")
		return
	}
	leg := ConvoyLeg{Ref: 1, System: id, From: here, To: c.Value}
	switch {
	case p.foldHeld():
		p.notice(p.heldReason())
	case hub == nil || !leg.valid():
		p.notice("请选择本星系的另一座港口或星门")
	case p.run != nil || p.bound != 0 || (a != nil && a.Phase != "entry" && (a.Phase != "lead" || a.Ticks > 0)):
		p.notice("已有航行任务，请先结束当前任务")
	case (c.Mode == "undock") != p.Docked || !p.Docked && p.Action != "idle":
		p.notice("舰船状态已改变，请先停船再呼叫领航艇")
	case distance(&p.ship, hub) > 14.00001:
		p.notice("领航艇在本地设施 14 km 内接引")
	case p.Energy < z.foldCharge(p, c.Value):
		p.notice(fmt.Sprintf("领航折航需要 %d 点电容", z.foldCharge(p, c.Value)))
	default:
		if p.Docked {
			if p.changeWait() || p.capsuleWait(z.world.now()) {
				return
			}
			z.command(p, Command{Op: "undock"})
			if p.Docked {
				return
			}
		}
		z.beginPilotage(p, leg)
	}
}

func (z *sector) beginPilotage(p *pilot, l ConvoyLeg) {
	hub := z.launchHub()
	fresh := p.launch == nil
	if fresh {
		n := z.world.launchSeq.Add(1)
		ref := "lb" + strconv.FormatUint(n, 36)
		p.launch = &pilotBoat{Entity: Entity{ID: ref, Kind: "trader", Variant: launchVariant, Class: launchClass, Name: fmt.Sprintf("雁灯 · 领航艇 %03d", n%1000), Face: initialHeading}}
	}
	b := p.launch
	b.from = l.From
	b.diverted = false
	pace := p.Class
	clock := p.flightSpec()
	if geo.WarpSpeed[launchClass] < clock.Rate {
		pace = launchClass
		clock = flightSpec{Rate: geo.WarpSpeed[launchClass], Cruise: nominalSpeed(launchClass)}
	}
	b.group = &Wing{Pace: pace, clock: clock, Seats: []WingSeat{l.seat(p.ID, 0), l.seat(b.ID, 5)}}
	z.spaceWing(l.To, b.group.Seats)
	z.standby(p, l.To)
	p.bound = launchConsent
	p.unmoor()
	// The ship accelerates throughout alignment. Put the rendezvous at
	// its predicted position on the departure tick, not at command time.
	delay := max(launchMinimum, p.Alignment.Left)
	for attempt := 0; attempt < 5; attempt++ {
		dx, _ := p.flightHandling().project(p.velocity, p.turn.to.vector(), p.poweredTicks(), delay)
		projected := p.position().add(dx)
		b.rally = z.rallyAt(p, l, b, projected)
		if fresh {
			break
		}
		next := max(delay, z.launchTicks(b, &b.rally, npcDrive(launchClass, 2950), 0)+3)
		if next == delay {
			break
		}
		delay = next
	}
	if fresh {
		d := separationVector(&p.ship, &b.rally).direction().mul(4.5)
		b.X, b.Y, b.Z = b.rally.X+d.x, b.rally.Y+d.y, b.rally.Z+d.z
		b.Face = b.Face.turned(separationVector(&b.Entity, &b.rally))
		b.incoming = true
	}
	z.objects[b.ID] = &b.Entity
	b.Action, b.Target = "approach", p.ID
	b.age = 0
	delay = max(delay, z.launchTicks(b, &b.rally, npcDrive(launchClass, 2950), 0)+3)
	p.guideState("rally", l.To, delay)
	p.notice("雁灯领航艇正从" + hub.Name + "赶来 · 停船可取消")
}

// Look for an unobstructed rendezvous on the outer side of the pilot.
// The arrival chord is a continuation of the lateral offset, so the
// launch does not change sides through the middle of the fold.
func (z *sector) launchRally(p *pilot, l ConvoyLeg, b *pilotBoat) Entity {
	return z.rallyAt(p, l, b, p.position())
}
func (z *sector) rallyAt(p *pilot, l ConvoyLeg, b *pilotBoat, origin axis3) Entity {
	host := Entity{X: origin.x, Y: origin.y, Z: origin.z}
	home := z.launchHub()
	out := separationVector(home, &host).direction()
	a := b.group.Seats[0]
	own := z.trackBetween(&host, l.To, a.point())
	original := z.trackBetween(&p.ship, l.To, a.point())
	best := -math.MaxFloat64
	var q Entity
	// Some diagnostics construct an abstract track with no installed hull.
	var approach freeFlight
	if home.Kind == "station" || home.Variant > 0 {
		approach = z.trafficSpace(&Entity{Kind: "trader", Variant: launchVariant})
	}
	consideringFresh := b.age == 0 && b.Action == ""
	candidates := [...]int{5, 6, 9, 10, 3, 4, 7, 8, 1, 2, 11}
	consider := func(seat WingSeat, v axis3, radius float64, score float64) {
		delta := seat.point().sub(a.point())
		pos := origin.add(v.mul(radius))
		r := Entity{X: pos.x, Y: pos.y, Z: pos.z}
		if approach.body.model != nil {
			spawn := separationVector(&p.ship, &r).direction().mul(4.5)
			if approach.body.occupied(pos, approach.radius+.04) || consideringFresh && approach.body.cast(pos, spawn, approach.radius+.025).hit() {
				return
			}
		}
		merit := math.Min(.5, score) + .65*v.dot(delta.direction()) - .021*math.Abs(delta.length()-3.8)
		for _, u := range z.pilots {
			if u == p || u.Docked || u.masked() || u.crossing() {
				continue
			}
			if distance(&r, &u.ship) < .94 {
				merit -= 6
			}
			if u.launch != nil && distance(&r, &u.launch.rally) < .7 {
				merit -= 5
			}
		}
		if merit > best {
			other := z.trackBetween(&r, l.To, axis3{seat.X, seat.Y, seat.Z})
			gap := math.Min(launchClearance(own, other), launchClearance(original, other))
			if gap < 1.35 {
				merit -= 100 + (1.35-gap)*32
			}
		}
		if merit > best {
			best = merit
			b.group.Seats[1] = seat
			q = r
		}
	}
	for _, k := range candidates {
		seat := l.seat(b.ID, k)
		v := seat.point().sub(a.point()).direction()
		score := v.dot(out)
		// A modest outward correction avoids clipping the harbour even
		// when all of the destination bands point toward this station.
		if score < .32 {
			v = v.add(out.mul(.46 - score)).direction()
		}
		consider(seat, v, 1.87, score)
	}
	// Resolve a packed rendezvous in 3D before publishing the meeting
	// point. Changing the far endpoint cannot undo a close turn here.
	if best < -2 {
		right := normalTo(out).direction()
		up := out.cross(right)
		for j := range 36 {
			c := .21 + .78*float64((j*11)%36)/36
			u, t := math.Sincos(float64(j) * math.Pi * (3 - math.Sqrt(5)))
			v := out.mul(c).add(right.mul(u).add(up.mul(t)).mul(math.Sqrt(1 - c*c)))
			for _, k := range candidates {
				consider(l.seat(b.ID, k), v, 2.45+.42*float64(j%3), c)
			}
			if best > .95 {
				break
			}
		}
	}
	return q
}

// Abort pending consent on any new heading. A spent receipt can never
// start another flight if the player steers back to the same target.
func (z *sector) checkLaunch(p *pilot, stop bool) {
	a := p.Pilotage
	if a == nil {
		return
	}
	valid := !p.Docked && p.run == nil
	switch a.Phase {
	case "rally":
		valid = valid && p.bound == launchConsent && p.Action == "standby" && p.voyage.To == a.To
	case "cross":
		valid = p.crossing() && p.Wing == p.launch.group
	case "lead", "entry":
		valid = valid && p.Action == "idle"
	case "jump", "dock":
		valid = valid && p.Action == a.Phase
	default:
		valid = false
	}
	if !valid || stop && !p.crossing() {
		z.dismiss(p, !p.Docked)
	}
}

func (z *sector) advanceLaunch(p *pilot, frame uint64) {
	z.checkLaunch(p, false)
	a, b := p.Pilotage, p.launch
	if a == nil {
		return
	}
	b.age++
	switch a.Phase {
	case "rally":
		if b.incoming {
			b.incoming = false
			z.traceLaunch(b, frame, true)
		}
		_, ready := z.guideBerth(&b.helm, &b.Entity, &b.rally, npcDrive(launchClass, 2950), 0)
		if ready {
			b.Action, b.Target = "standby", wayTarget(a.To)
			b.Face = b.Face.toward(p.face, .52)
		}
		left := max(1, a.Ticks-1)
		if !ready || !p.readyForFold() || a.Ticks > 1 {
			p.guideState("rally", a.To, left)
			return
		}
		if z.insideNet(p, z.world.now()) || z.netContains(flightCenter(&b.Entity), z.world.now()) {
			z.dismiss(p, true)
			p.notice("牵滞场内无法领航折航")
			return
		}
		if p.Energy < z.foldCharge(p, a.To) {
			z.dismiss(p, true)
			p.notice("能量不足，领航已取消")
			return
		}
		if !z.fitApproach(a.To, b.group.Seats, p) {
			z.dismiss(p, true)
			p.notice(errApproachBusy.Error())
			return
		}
		p.voyage = transit{To: a.To}
		z.launchNet(p, b)
		z.enterFold(p, b.group, nil, frame)
		b.Action, b.Target = "cross", p.Target
		b.Face = b.Face.turned(foldDirection(z.launchTrack(p), false))
		delete(z.objects, b.ID)
		z.traceLaunch(b, frame, false)
		p.guideState("cross", a.To, 0)
		if p.Inbound != nil && p.Inbound.Intercept != nil {
			b.diverted = true
		}
		if b.diverted {
			p.notice("航线遭遇牵滞场 · 退出折航后解除领航")
		} else {
			p.notice("与雁灯领航艇同行 · " + wayName(p.sector, a.To) + b.group.Seats[0].notice())
		}
	case "lead":
		if a.Ticks > 0 {
			hub := z.launchHub()
			radius := launchCenterRange(hub)
			_, done := z.guideBerth(&b.helm, &b.Entity, hub, npcDrive(launchClass, 1400), radius)
			if done {
				b.Action, b.Target = "idle", ""
				p.guideState("lead", a.To, 0)
				if hub.Kind == "gate" {
					p.notice("领航艇已进门区 · 确认后接近到 2.5 km 过门")
				} else {
					p.notice("领航艇已就位 · 确认后接近至 1 km 停靠")
				}
			} else {
				p.guideState("lead", a.To, max(1, a.Ticks-1))
			}
		}
		fallthrough
	case "entry":
		if b.age >= launchWait {
			z.dismiss(p, true)
			p.notice("领航艇等候结束，可再次呼叫")
		}
	}
}

// The same path constructor as a human seat, with an independent launch
// position and a separate end point. Only the course and pace are shared.
func (z *sector) launchTrack(p *pilot) foldTrack {
	b := p.launch
	seat := b.group.Seats[1]
	return z.trackBetween(&b.Entity, p.voyage.To, axis3{seat.X, seat.Y, seat.Z})
}

func (z *sector) landLaunch(p *pilot, frame uint64) {
	b := p.launch
	seat := b.group.Seats[1]
	b.X, b.Y, b.Z = seat.X, seat.Y, seat.Z
	b.age = 0
	hub := z.launchHub()
	b.Face = b.Face.turned(separationVector(&b.Entity, hub))
	b.Action, b.Target = "approach", hub.ID
	z.objects[b.ID] = &b.Entity
	b.helm = npcHelm{}
	radius := launchCenterRange(hub)
	ticks := z.launchTicks(b, hub, npcDrive(launchClass, 1400), radius)
	p.guideState("lead", z.info.Orbit, ticks)
	z.traceLaunch(b, frame, true)
	if b.diverted {
		z.dismiss(p, false)
	}
}

func (z *sector) launchJump(p *pilot, frame uint64, entering bool) {
	b := p.launch
	if entering {
		b.age = 0
		// A separate receiving slot on the same twelve kilometre sphere.
		// Never replace the player's own arrival, protection or heading.
		z.berthLaunch(p, b)
		b.Action, b.Target = "idle", ""
		z.objects[b.ID] = &b.Entity
		b.from = z.info.Orbit
		p.guideState("entry", z.info.Orbit, 0)
	}
	z.lightGate(frame, z.world.sampled, b.ID, b.X, b.Y, b.Z, launchClass, entering, false)
}

func (z *sector) traceLaunch(b *pilotBoat, frame uint64, arriving bool) {
	if b.Face.valid() {
		z.addFoldLight(b.ID, frame, b.Face, launchClass, arriving, &b.Entity)
	}
}

// Each end steers along its own local tangent for the first 32 km.
// Minimize the vector between the vessels analytically on each straight
// section, including the AU-long centre. Sample both logarithmic bends.
func launchClearance(a, b foldTrack) float64 {
	km := min(a.to.sub(a.from).length(), b.to.sub(b.from).length())
	best := math.MaxFloat64
	linear := func(x, y axis3) {
		v := y.sub(x)
		d := v.dot(v)
		t := 0.
		if d > 1e-18 {
			t = max(0., min(1., -x.dot(v)/d))
		}
		q := x.add(v.mul(t))
		best = min(best, q.dot(q))
	}
	delta := func(f float64) axis3 { return a.at(f).sub(b.at(f)) }
	t := min(.029, 32/km)
	start, end := delta(t), delta(1-t)
	linear(delta(0), start)
	linear(delta(1), end)
	for j := 1; j <= 24; j++ {
		f := t * math.Pow(min(2400/km, .301)/t, float64(j)/24)
		next, last := delta(f), delta(1-f)
		linear(start, next)
		linear(end, last)
		start, end = next, last
	}
	linear(start, end)
	return math.Sqrt(best)
}

// The departure estimate and actual guide must brake at the exact same
// point. The NPC helm takes a centre radius, the public range uses the rim.
func launchCenterRange(hub *Entity) float64 {
	if hub.Kind == "gate" {
		return 2.12 + hub.rim()
	}
	return 1.48
}
