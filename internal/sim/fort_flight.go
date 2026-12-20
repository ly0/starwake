package sim

import (
	"fmt"
	"slices"
)

// The grid owns manoeuvres and targets. Only the detached value of unit
// crosses into the durable station ledger. The pilot never owns the craft.
type guardWing struct {
	sortie
	unit      airUnit
	watch     int64
	secondary bool
	link      patrolLink
	screen    *arrivalScreen
}

func (z *sector) stationWing(e *Entity) *guardWing {
	if e == nil || e.Kind != "drone" {
		return nil
	}
	for _, f := range z.patrols {
		if &f.Entity == e {
			return f
		}
	}
	return nil
}
func (z *sector) onPatrol(id int64, i int) *guardWing {
	for _, f := range z.patrols {
		if f.post == id && f.tube == i+1 {
			return f
		}
	}
	return nil
}
func (z *sector) putPatrol(f *guardWing, land bool) {
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	x := h.Yards[f.post]
	i := f.tube - 1
	if x == nil || !x.Hangar.abroad(i) || x.Hangar.Tubes[i].Model != f.Variant {
		return
	}
	next := x.clone()
	b := next.Hangar
	b.Tubes[i] = f.unit
	if land {
		b.landed(i, z.world.now())
	}
	next.trimHangar()
	h.publishYard(next)
}
func (z *sector) pullPatrol(f *guardWing) {
	z.detachLock(&f.Entity)
	if z.objects[f.ID] == &f.Entity {
		delete(z.objects, f.ID)
	}
	z.patrols = slices.DeleteFunc(z.patrols, func(a *guardWing) bool { return a == f })
	z.fresh = true
	z.setLoaded()
}
func (z *sector) loseStationWings(id int64) {
	for i := len(z.patrols) - 1; i >= 0; i-- {
		f := z.patrols[i]
		if f.post != id {
			continue
		}
		z.impact(&f.Entity, &f.Entity, "shatter", 0)
		z.pullPatrol(f)
	}
}
func (f *guardWing) holdFire() {
	f.link = patrolLink{}
	f.mode, f.mark, f.Target = "circle", nil, ""
	if f.screen != nil {
		f.mode = "screen"
	}
	f.secondary, f.shifting = false, false
}
func (f *guardWing) returnHome() {
	f.link = patrolLink{}
	f.screen = nil
	f.mode = "recall"
	f.mark = nil
	f.Target = ""
	f.shifting = false
	f.secondary = false
	f.returnAlign = false
	f.destination = axis3{}
}
func (z *sector) handBack(d *fireDeck) {
	for _, f := range z.patrols {
		if f.post == d.post && f.watch == d.token {
			f.returnHome()
			f.watch = 0
		}
	}
}

func (z *sector) sendPatrol(x *stead, d *fireDeck, selection uint, now int64) string {
	home := &z.posts[x.ID].Entity
	b := x.Hangar
	limits := x.wingSlots()
	var batch []launchRail
	for i := 0; i < limits[0]; i++ {
		if selection != 0 && selection&(1<<i) == 0 {
			continue
		}
		if b == nil || b.Tubes[i].Model == 0 || b.abroad(i) || b.Tubes[i].Rest > now {
			continue
		}
		u := readyWing(b.Tubes[i], now)
		rail, ok := z.clearRail(nil, &u, batch, home, launchRail{post: x.ID, tube: i + 1})
		if !ok {
			return fmt.Sprintf("%d 号管外出口受阻，未放飞", i+1)
		}
		batch = append(batch, rail)
	}
	if len(batch) == 0 {
		return "没有已整备且尚未起飞的中队"
	}
	// All clearances are decided before the first object becomes visible.
	for _, r := range batch {
		i := r.tube - 1
		u := readyWing(b.Tubes[i], now)
		b.Tubes[i] = u
		b.Flying |= 1 << i
		z.sortieSequence++
		f := &guardWing{unit: u, watch: d.token}
		f.flightID = z.sortieSequence
		f.post, f.tube, f.mode = x.ID, i+1, "circle"
		f.departure, f.berth, f.departureTicks = r.exit, r.exit, 5
		a := product(u.Model)
		id := fmt.Sprintf("cap-%x-%x-%x", x.ID, r.tube, f.flightID)
		for z.objects[id] != nil {
			id += "x"
		}
		f.Entity = Entity{ID: id, Kind: "drone", Variant: u.Model, Principal: home.ID, Name: a.Name, Badge: fmt.Sprintf("%s · %02d 管", x.Title, i+1),
			Shield: u.Shield, MaxHP: u.hitpoints() * u.Count, HP: u.body(), Action: "approach", X: r.at.x, Y: r.at.y, Z: r.at.z, Face: initialHeading.turned(r.exit)}
		z.objects[id] = &f.Entity
		z.patrols = append(z.patrols, f)
	}
	z.setLoaded()
	z.fresh = true
	return ""
}
func (z *sector) hitStationWing(f *guardWing, source *Entity, damage int, label string) {
	if f.HP <= 0 || f.recovery != nil || z.objects[f.ID] != &f.Entity {
		return
	}
	u := &f.unit
	v := product(u.Model)
	_, _, rate := f.boostStats(v, z.world.frame)
	before, sh := f.HP, f.Shield
	n := u.hitFlight(&f.sortie, damage, rate, 1/z.fighterExposure(ratesOf(u.Model), source), 1)
	z.layerImpact(source, &f.Entity, label, n, healthBands{sh - f.Shield, 0, before - f.HP})
	old := u.Count
	u.Count = (f.HP + u.hitpoints() - 1) / u.hitpoints()
	f.MaxHP = u.Count * u.hitpoints()
	f.Shield = min(f.Shield, u.shieldMax())
	u.Lost, u.Shield = f.MaxHP-f.HP, f.Shield
	if old > u.Count {
		if d := z.fireDecks[f.post]; d != nil {
			d.helm.notice(fmt.Sprintf("%02d 号管 · 损失 %d 架，剩余 %d 架", f.tube, old-u.Count, u.Count))
			d.edits++
		}
	}
	if u.Count == 0 {
		z.impact(source, &f.Entity, "shatter", 0)
		f.unit = airUnit{}
		z.putPatrol(f, true)
		z.pullPatrol(f)
		return
	}
	z.putPatrol(f, false)
}

func (z *sector) flyStation(frame uint64) {
	if len(z.patrols) == 0 {
		return
	}
	now := z.world.now()
	// A launch can destroy another flight or finish its own approach.
	for _, f := range slices.Clone(z.patrols) {
		if z.objects[f.ID] != &f.Entity {
			continue
		}
		host := z.posts[f.post]
		if host == nil {
			z.pullPatrol(f)
			continue
		}
		d := z.fireDecks[f.post]
		if d == nil || d.token != f.watch || host.disabled {
			if f.mode != "recall" {
				f.returnHome()
			}
			d = nil
		}
		z.flyPatrol(f, &host.Entity, d, frame, now)
	}
}
func (z *sector) flyPatrol(f *guardWing, home *Entity, d *fireDeck, frame uint64, now int64) {
	u, a := &f.unit, &f.sortie
	v := product(u.Model)
	if f.cooldown > 0 {
		f.cooldown--
	}
	if frame%5 == 0 && f.Shield < u.shieldMax() {
		gain := f.rechargeWing(u)
		if gain > 0 {
			f.Shield = min(u.shieldMax(), f.Shield+gain)
			u.Shield = f.Shield
			z.putPatrol(f, false)
		}
	}
	z.maintainScreen(f)
	if f.mode == "engage" && (d == nil || z.stationTrack(d, f.mark, now) != "") {
		f.holdFire()
	}
	if f.boost > frame && v.fleetMode() == 1 && z.scramWing(a) {
		f.boost = 0
	}
	if f.shifting {
		z.patrolJump(f, d, frame)
	}
	pace, _, _ := f.boostStats(v, frame)
	vel := envelope{limit: pace * v.Stats["speed"] * .001, tau: .54}
	if f.departureTicks > 0 && f.mode == "circle" {
		f.departureTicks--
		f.Action, f.Target = "approach", ""
		point := flightCenter(&f.Entity).add(f.departure.mul(max(2, vel.limit*2)))
		z.steerFlight(nil, &f.npc, home, home, vel, point)
		return
	}
	f.departureTicks = 0
	switch f.mode {
	case "screen":
		f.Action, f.Target = "approach", f.screen.id
		var protected *Entity
		if f.screen.id != "" {
			protected = &z.convoy.vessel
		}
		z.steerFlight(nil, &f.npc, home, protected, vel, f.screen.at)
	case "recall":
		f.Action, f.Target = "approach", home.ID
		if z.recoverFlight(nil, a, home, vel, distance(home, &f.Entity)) {
			z.putPatrol(f, true)
			z.pullPatrol(f)
			if c := z.fireDecks[f.post]; c != nil {
				c.helm.notice(fmt.Sprintf("%02d 号管 · %d 架回收，开始整备", f.tube, u.Count))
				c.edits++
			}
		}
	case "hold":
		f.Action, f.Target = "idle", ""
		start := flightCenter(&f.Entity)
		room := z.trafficSpace(&f.Entity)
		f.helm.advance(room, &f.Entity, z.slowNPC(&f.Entity, z.windDrive(&f.Entity, vel)), axis3{})
		wingSpace(nil, &f.npc, home, nil).sweep(&f.npc, room, start)
	case "vector":
		z.flyToPoint(nil, a, home, vel)
	case "engage":
		f.Action, f.Target = "approach", f.mark.ID
		gap := max(.1, v.Stats["orbit"]*.001)
		z.orbitCraft(nil, a, f.mark, f.cruise(v, distance(&f.Entity, f.mark), vel), gap, frame, f.tube)
		z.patrolFire(d, f, v, frame, now)
	default:
		f.Action, f.Target = "orbit", home.ID
		z.orbitCraft(nil, a, home, vel, 1.35+.21*float64(f.tube), frame, f.tube)
	}
}

func (z *sector) patrolJump(f *guardWing, d *fireDeck, frame uint64) {
	if d == nil || f.mode != "engage" || z.scramWing(&f.sortie) {
		f.shifting = false
		f.boost = 0
		return
	}
	if frame < f.boost {
		return
	}
	f.shifting = false
	aim := flightCenter(&f.Entity).add(f.align.mul(.001 * product(f.Variant).Stats["stride"]))
	pos, _ := z.trafficSpace(&f.Entity).checkedFix(aim)
	if !z.inside(aim.x, aim.y, aim.z) || farKind(z.info.Orbit) == abyss || !z.clearLanding(nil, &f.sortie, &z.posts[f.post].Entity, pos) {
		d.helm.notice("城防战机短跳出口受阻")
		return
	}
	f.X, f.Y, f.Z = pos.x, pos.y, pos.z
	f.helm = npcHelm{}
	z.fresh = true
}
