package sim

import (
	"fmt"
	"math"
	"slices"
)

// No pointer to a pilot may cross a handoff. Speed, direction, damage and
// identity are captured at release. The grid, not the ship, owns the fuse.
type shellFlight struct {
	Entity
	serial                  uint64
	origin, point, velocity axis3
	age, end                float64 // milliseconds from release
	intercept               bool
	owner                   string
	shooter                 Entity
	solution                fireSolution
	spectrum                [4]float64
	armor, hull             float64
}

func (f *shellFlight) place(elapsed float64) {
	f.age = min(elapsed, f.end)
	f.point = f.origin.add(f.velocity.mul(f.age / 1000))
	f.X, f.Y, f.Z = f.point.x, f.point.y, f.point.z
	f.Lifetime = max(1, int(math.Ceil((f.end-f.age)/1000)))
}
func (f *shellFlight) aimPoint() axis3 {
	return f.origin.add(f.velocity.mul(f.end / 1000))
}

// A bomb never turns. Intersect its line with an expanding sphere of
// possible defender positions, not its launch-time position. With a closing
// target, rationalise the positive root to avoid subtractive cancellation.
func interceptLead(r, v axis3, speed float64) (axis3, float64) {
	d2 := r.dot(r)
	if d2 < 1e-18 {
		return axis3{}, 0
	}
	b := r.dot(v)
	a := speed*speed - v.dot(v)
	if a <= 0 {
		return r.direction().mul(speed), math.Inf(1)
	}
	t := d2 / (math.Sqrt(b*b+a*d2) - b)
	// Snap to nanoseconds before comparing a contact to integral-ms
	// fuses. A subtraction in kilometre coordinates can cost a few ULPs.
	return r.add(v.mul(t)).direction().mul(speed), math.Round(t*1e9) / 1e6
}

func (z *sector) spawnRound(p *pilot, r *systemRun, b *article, kind, mark string, origin, v axis3, ms int) {
	serial := z.world.launchSeq.Add(1)
	id := fmt.Sprintf("shell-%x", serial)
	hp := b.n("hp") + b.n("armor")
	f := &shellFlight{serial: serial, origin: origin, velocity: v, end: float64(ms), owner: p.ID,
		shooter: Entity{ID: p.ID, Name: p.ship.Name, Kind: "player", Class: p.Active, Variant: p.ship.Variant},
		armor:   b.Stats["armor"], hull: b.Stats["hp"],
		solution: fireSolution{pilot: p.ID, unit: r.ID, charge: b.ID, frame: z.world.frame, phase: tideDrive, mask: 1 << r.Slot},
		spectrum: ringSpectrum(b)}
	if target := z.ordnance[mark]; target != nil {
		rate, at := interceptLead(target.point.sub(origin), target.velocity, float64(p.roundSpeed(b))/1000)
		f.velocity = rate
		f.intercept = at <= f.end+1e-7
		if f.intercept {
			f.end = at
		}
	}
	gain := p.bombBonus(b.ID)
	for i := range f.spectrum {
		f.spectrum[i] *= gain
	}
	f.Entity = Entity{ID: id, Name: b.Name, Variant: b.ID, Kind: kind, MaxHP: hp, HP: hp, Target: mark,
		Face: p.face.turned(f.velocity), Action: "flight", Immortal: kind == catchKind}
	f.place(0)
	if z.ordnance == nil {
		z.ordnance = map[string]*shellFlight{}
	}
	z.ordnance[id] = f
	z.objects[id] = &f.Entity
	z.setLoaded()
	z.fresh = true
}

func (z *sector) liveShots() []*shellFlight {
	if len(z.ordnance) == 0 {
		return nil
	}
	list := make([]*shellFlight, 0, len(z.ordnance))
	for _, f := range z.ordnance {
		list = append(list, f)
	}
	slices.SortFunc(list, func(a, b *shellFlight) int {
		if a.serial < b.serial {
			return -1
		}
		if a.serial > b.serial {
			return 1
		}
		return 0
	})
	return list
}

func (z *sector) defenseCandidates(at axis3, radius float64) []*shellFlight {
	list := z.liveShots()
	return slices.DeleteFunc(list, func(f *shellFlight) bool {
		return f.Kind != bombKind || f.point.sub(at).length() > radius+1e-9
	})
}
func (z *sector) showOrdnance(show func(Entity)) {
	for _, f := range z.liveShots() {
		show(f.Entity)
	}
}
func (z *sector) ordnanceWarnings() []fireZone {
	var all []fireZone
	for _, b := range z.ripples {
		all = append(all, b.warning())
	}
	for _, b := range z.wakes {
		all = append(all, b.warning())
	}
	for _, b := range z.arcs {
		if b.target != nil && z.wallVisible(b.target) {
			all = append(all, b.warning(z))
		}
	}
	for _, f := range z.wallFlights {
		all = append(all, f.warning())
	}
	for _, f := range z.liveShots() {
		b := product(f.Variant)
		all = append(all, fireZone{Shape: f.Kind, Mark: f.ID, Sender: f.owner, Key: int64(f.serial), Weapon: b.ID,
			From: millimetres(f.origin), To: millimetres(f.aimPoint()), Radius: b.n("radiusM"),
			FuseMS: int(math.Ceil(f.end - f.age)), Remain: systemSteps(int(math.Ceil(f.end - f.age)))})
	}
	return all
}
func (z *sector) removeRound(f *shellFlight) {
	if z.ordnance[f.ID] != f {
		return
	}
	delete(z.objects, f.ID)
	delete(z.ordnance, f.ID)
	z.setLoaded()
	for _, p := range z.pilots {
		if c := p.contactFor(f.ID); c != nil {
			p.release(c)
		}
		if p.Target == f.ID {
			p.stop()
		}
	}
	z.fresh = true
}

func (z *sector) endFlight(f *shellFlight) {
	z.removeRound(f)
	if f.Kind == bombKind {
		z.bombBurst(f)
		return
	}
	b := z.ordnance[f.Target]
	if !f.intercept || b == nil || b.Kind != bombKind || b.point.sub(f.point).length() > .001 {
		z.impact(&f.Entity, &f.Entity, "fizzle", 0)
		if p := z.players[f.owner]; p != nil {
			p.notice("防卫导弹失去目标或超出航程")
		}
		return
	}
	z.impact(&f.Entity, &b.Entity, "intercept", 0)
	z.removeRound(b)
	if p := z.players[f.owner]; p != nil {
		p.notice("防卫导弹已拦截 · " + b.Name)
	}
	if p := z.players[b.owner]; p != nil {
		p.notice(b.Name + "在起爆前被防卫导弹摧毁")
	}
}

// Resolve contact and fuses in event-time order inside a 200 ms simulation
// step. 7500 ms is not an integral number of steps. A faster interceptor can
// reach a bomb in the same step that it would detonate. A simultaneous hit
// wins over the fuse. Equal-time bombs resolve in release order.
func (z *sector) advanceOrdnance() {
	z.advanceWallFlights()
	z.advanceArcs()
	if len(z.ordnance) == 0 {
		return
	}
	list := z.liveShots()
	for remaining := float64(TickMS); remaining > .0000001; {
		dt := remaining
		var due *shellFlight
		for _, f := range list {
			if z.ordnance[f.ID] != f {
				continue
			}
			t := max(0., f.end-f.age)
			if t < dt || t == dt && (due == nil || f.Kind == catchKind && due.Kind != catchKind) {
				due, dt = f, t
			}
		}
		for _, f := range list {
			if z.ordnance[f.ID] == f {
				f.place(f.age + dt)
			}
		}
		if due == nil {
			return
		}
		z.endFlight(due)
		remaining -= dt
	}
	// More than one event can land exactly on the step boundary.
	for _, kind := range [...]string{catchKind, bombKind} {
		for _, f := range list {
			if f.Kind == kind && z.ordnance[f.ID] == f && f.age >= f.end {
				z.endFlight(f)
			}
		}
	}
}
