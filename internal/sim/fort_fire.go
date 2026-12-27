package sim

import (
	"fmt"
	"math"
	"slices"
)

// Handoffs cancel queued work, never a round which has cleared its tube.
// A weak target reference is only compared against the same grid's object
// table. The shooter's identity and the tower position are value snapshots.
type wallFlight struct {
	picketID         int64
	picketSlot       int
	picketOwner      int64
	serial           uint64
	base             Entity
	solution         fireSolution
	shot             gunSolution
	target           *Entity
	position, course axis3
	aim              axis3
	life             int
	payload          int
	shellHP          int
	detached         bool
}

func (z *sector) fireWall(h *clearingHouse, x *stead, d *fireDeck, v wallSpec, i int, e *Entity, now, ms int64, repeat bool) string {
	if i < 0 || i >= len(x.Parts) {
		return "机架已变化"
	}
	if e == nil || !z.wallVisible(e) {
		return "目标已离场"
	}
	if why := z.wallRight(e, now); why != "" {
		return why
	}
	base := &z.posts[x.ID].Entity
	gap := distance(base, e) * 1000
	if gap > float64(v.Distance) {
		return "超出建筑锁定范围"
	}
	r := x.Parts[i]
	if rippleMount(product(r.Item)) {
		return "涟波需要先标定空域和确认波及范围"
	}
	if signalMount(product(r.Item)) {
		return z.startProjection(h, x, d, v, i, e, now, ms, repeat)
	}
	if arcGun(product(r.Item)) {
		return "天弧需要单独确认，无法连续发射"
	}
	if a := product(r.Item); engineeringGun(a) {
		if flakGun(a) {
			return "点防御炮会波及友舰，请先确认范围"
		}
		return z.startDrain(h, x, d, v, i, e, now, ms, repeat)
	}
	b := product(r.Clip.Charge)
	if !wallStock(b) || wallCapacity(product(r.Item), b) == 0 {
		return "请先装入匹配弹药"
	}
	if b.Role == "siegeBomb" && (e.Kind == bombKind || e.Kind == "drone") {
		return "制导炸弹需要以舰船为目标"
	}
	shot := v.trajectory(b)
	if gap > shot.Reach+1e-6 {
		return "目标超出弹药理论射程"
	}
	next := x.clone()
	if why := next.spendShell(i, ms, v); why != "" {
		return why
	}
	h.publishYard(next)
	p := d.helm
	if repeat {
		d.repeats[i] = wallTrigger{mount: r.Item, ammo: b.ID, stamp: next.Parts[i].Clip.Stamp, subject: e, id: e.ID}
	}
	z.wallRound(base, e, r.Item, b, shot, v.power(b), p.ID)
	p.Law.Weapons = max(p.Law.Weapons, now+weaponsSeconds)
	p.fresh = true
	z.fresh = true
	return ""
}

// Crewed and automatic batteries use one missile integrator.
func (z *sector) wallRound(base, e *Entity, rack int, b *article, shot gunSolution, power int, pilotID string) *wallFlight {
	origin := flightCenter(base)
	at := flightCenter(e)
	dir := at.sub(origin)
	origin = origin.add(dir.direction().mul(min(base.rim(), dir.length())))
	serial := z.world.launchSeq.Add(1)

	f := &wallFlight{serial: serial, base: *base, position: origin, target: e, aim: at, course: dir.direction(), life: int(math.Round(shot.Duration * 1000)), shot: shot, payload: power, shellHP: b.n("hp"),
		solution: fireSolution{unit: rack, charge: b.ID, pilot: pilotID, to: e.ID, phase: tideDrive, base: power, frame: z.world.frame}}
	z.wallFlights = append(z.wallFlights, f)
	z.setLoaded()
	z.fresh = true
	return f
}

func (z *sector) advanceDecks() {
	if len(z.fireDecks) == 0 {
		return
	}
	h := &z.world.hub
	h.Lock()
	defer z.releasePulses()
	defer h.Unlock()
	now := z.world.now()
	ms := z.world.gateTime()
	ids := make([]int64, 0, len(z.fireDecks))
	for id := range z.fireDecks {
		ids = append(ids, id)
	}
	slices.Sort(ids)
	for _, id := range ids {
		d := z.fireDecks[id]
		if d == nil {
			continue
		}
		x := h.yard(id, now)
		if why := z.deckBlock(h, x, d.helm, now); why != "" {
			z.releaseDeck(d, why)
			continue
		}
		p := d.helm
		v := x.wallParameters(p, now)
		z.updateWallLock(d, &z.posts[id].Entity, v, true)
		p.fresh = true
		if len(d.repeats) == 0 {
			continue
		}
		slots := make([]int, 0, len(d.repeats))
		for i := range d.repeats {
			slots = append(slots, i)
		}
		slices.Sort(slots)
		for _, i := range slots {
			x = h.Yards[id]
			plan := d.repeats[i]
			stop := func(why string) {
				delete(d.repeats, i)
				p.notice(fmt.Sprintf("驻港火控 · 第 %d 位已停止 · %s", i+1, why))
			}
			if i >= len(x.Parts) {
				stop("已拆卸")
				continue
			}
			r := x.Parts[i]
			t := d.contact(plan.id)
			a := product(r.Item)
			flak := flakGun(a)
			switch {
			case !r.On || r.Item != plan.mount || r.Clip.Stamp != plan.stamp || r.Clip.Charge != plan.ammo:
				stop("机架已变化")
			case !flak && (t == nil || t.ref != plan.subject || t.Left > 0):
				stop("锁定丢失")
			case !flak && z.wallRight(t.ref, now) != "":
				stop("交战许可失效")
			case r.Clip.Reload > ms || r.Clip.Cycle > ms:
				continue
			case r.Clip.Units < wallCount(a):
				if flak && x.Locker[flakID]+r.Clip.Units < wallCount(a) {
					stop("破片弹不足一轮")
					continue
				}
				next := x.clone()
				if why := next.stowRounds(i, plan.ammo, ms); why != "" {
					stop(why)
					continue
				}
				h.publishYard(next)
				plan.stamp = next.Parts[i].Clip.Stamp
				d.repeats[i] = plan
				p.notice(fmt.Sprintf("驻港火控 · 第 %d 位自动装填", i+1))
			case flak:
				if why := z.fireFlak(h, x, d, v, i, now, ms, true); why != "" {
					stop(why)
				}
			default:
				if why := z.fireWall(h, x, d, v, i, t.ref, now, ms, true); why != "" {
					stop(why)
				}
			}
		}
	}
}

func (z *sector) setLoaded() {
	active := len(z.patrols) > 0 || len(z.ordnance) > 0 || len(z.wallFlights) > 0 || len(z.arcs) > 0 || len(z.ripples) > 0 || len(z.wakes) > 0 || len(z.shocks) > 0
	if z.ballistic.Swap(active) != active {
		if active {
			z.world.loadedGrids.Add(1)
		} else {
			z.world.loadedGrids.Add(-1)
		}
	}
}

func (f *wallFlight) warning() fireZone {
	b := product(f.solution.charge)
	shape := "batteryMissile"
	if b.n("radiusM") > 0 {
		shape = "guidedBomb"
	}
	mark := f.solution.to
	if f.detached {
		mark = ""
	}
	course := millimetres(f.course.mul(f.shot.Velocity * .001))
	return fireZone{Shape: shape, Mark: mark, Sender: f.base.ID, Key: int64(f.serial), Weapon: b.ID, From: millimetres(f.position), To: millimetres(f.aim), Next: &course, Radius: b.n("radiusM"), FuseMS: f.life, Remain: systemSteps(f.life)}
}

// Trace relative movement over a step. A ship crossing the ray between
// samples can take a hit. A retreating ship can outrun its pursuer.
func wallContact(muzzle, delta, target, shift axis3, r float64) (float64, bool) {
	q := target.sub(muzzle)
	rel := shift.sub(delta)
	c := q.dot(q) - r*r
	if c <= 1e-12 {
		return 0, true
	}
	a, b := rel.dot(rel), q.dot(rel)
	if a < 1e-24 || b >= 0 {
		return 1, false
	}
	det := b*b - a*c
	if det < -1e-10 {
		return 1, false
	}
	u := c / (-b + math.Sqrt(max(0., det)))
	return min(1., u), u <= 1+1e-9
}

func (z *sector) advanceWallFlights() {
	if len(z.wallFlights) == 0 {
		return
	}
	now := z.world.now()
	list := z.wallFlights
	kept := list[:0]
	for _, f := range list {
		if f.shellHP <= 0 {
			continue
		}
		dt := min(TickMS, f.life)
		e := z.objects[f.solution.to]
		// Never reacquire a name after a warp, cloak, dock or ejection.
		if e != f.target || !z.wallVisible(e) || z.wallRight(e, now) != "" || !z.guidedPicket(f, e, now) {
			f.detached = true
			f.target = nil
		}
		travel := f.shot.Velocity * float64(dt) * 1e-6
		f.life -= dt
		if !f.detached {
			to := flightCenter(e)
			shift := to.sub(f.aim)
			course := to.sub(f.position).direction()
			if course.length() > .9 {
				f.course = course
			}
			delta := f.course.mul(travel)
			fraction, hit := wallContact(f.position, delta, f.aim, shift, e.rim())
			f.position = f.position.add(delta.mul(fraction))
			f.aim = to
			if hit {
				z.wallImpact(f, e, now)
				continue
			}
		} else {
			f.position = f.position.add(f.course.mul(travel))
			f.aim = f.position.add(f.course.mul(f.shot.Velocity * float64(f.life) * 1e-6))
		}
		if f.life > 0 {
			kept = append(kept, f)
		} else if p := z.players[f.solution.pilot]; p != nil {
			p.notice(product(f.solution.charge).Name + " · 航时耗尽")
		}
	}
	clear(list[len(kept):])
	z.wallFlights = kept
	z.setLoaded()
}

func (z *sector) wallImpact(f *wallFlight, target *Entity, now int64) {
	b := product(f.solution.charge)
	radius := b.Stats["radiusM"] * .001
	victims := []*Entity{target}
	if radius > 0 {
		flare := Entity{ID: fmt.Sprintf("salvo-%x", f.serial), X: f.position.x, Y: f.position.y, Z: f.position.z, Kind: "wave"}
		burst := f.warning()
		burst.To = burst.From
		z.impact(&f.base, &flare, "detonate", 0)
		z.effects[len(z.effects)-1].Burst = &burst
		victims = nil
		for _, e := range z.objects {
			if !z.wallVisible(e) || flightCenter(e).sub(f.position).length() > radius+e.rim()+1e-9 {
				continue
			}
			victims = append(victims, e)
		}
		slices.SortFunc(victims, func(a, b *Entity) int {
			if a.ID < b.ID {
				return -1
			}
			if a.ID > b.ID {
				return 1
			}
			return 0
		})
	}
	actor := z.players[f.solution.pilot]
	if actor == nil {
		actor = &pilot{}
		actor.ID = f.solution.pilot
		actor.ship = Entity{ID: actor.ID, Name: f.base.Name, Kind: "player"}
		actor.sector = z.info.ID
		actor.grid = z
	}
	prior := z.salvo
	defer func() { z.salvo = prior }()
	for _, e := range victims {
		if z.wallRight(e, now) != "" {
			continue
		}
		rate := f.shot.yieldAt(float64(z.signature(e)), z.movingMark(e).v.length()*1000)
		dmg := int(math.Round(float64(f.payload) * rate))
		z.salvo = f.solution
		z.salvo.to = e.ID
		z.salvo.efficiency = int(math.Round(100 * rate))
		if dmg <= 0 {
			z.impact(&f.base, e, "miss", 0)
			continue
		}
		z.wallDamage(actor, &f.base, e, dmg, rate, now)
	}
}

// Radar reports the same point that a radial weapon tests. Accumulate
// damage into each casing separately and stop reporting a lost shot now.
func (z *sector) cutWallShots(at axis3, radius float64, damage int) int {
	if len(z.wallFlights) == 0 || damage <= 0 || radius < 0 {
		return 0
	}
	hit := 0
	flights := z.wallFlights
	live := flights[:0]
	for _, f := range flights {
		if f.position.sub(at).length() <= radius+1e-9 {
			f.shellHP -= min(damage, f.shellHP)
			if f.shellHP == 0 {
				hit++
				flare := Entity{ID: fmt.Sprintf("shell-%x", f.serial), Kind: "wave", X: f.position.x, Y: f.position.y, Z: f.position.z}
				z.impact(&flare, &flare, "intercept", 0)
				if p := z.players[f.solution.pilot]; p != nil {
					p.notice(product(f.solution.charge).Name + "在飞行中被拦截")
				}
				continue
			}
		}
		live = append(live, f)
	}
	clear(flights[len(live):])
	z.wallFlights = live
	z.setLoaded()
	return hit
}
