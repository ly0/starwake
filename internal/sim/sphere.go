package sim

import (
	"fmt"
	"maps"
	"math"
	"slices"
)

const (
	sphereBay    = 8129
	broadSphere  = 8130
	narrowSphere = 8131
	washSphere   = 8132
	probeKind    = "fieldProbe"
)

// The magazine stays aboard. The released charge is an independent object,
// including when its original hull crosses a gate, docks or disconnects.
// Values in the ledger are copied into a capture. Due is local to one boot.
type freeProbe struct {
	Owner  string     `json:"owner"`
	System int        `json:"system"`
	Orbit  int        `json:"orbit"`
	At     [3]float64 `json:"at"`
	Item   int        `json:"item"`
	HP     int        `json:"hp"`
	Ends   int64      `json:"ends"`
	Left   int        `json:"left"`
	due    uint64
}

func probeLauncher(a *article) bool { return a != nil && a.ID == sphereBay }
func sphereRound(id int) bool       { return id >= broadSphere && id <= washSphere }
func probeTicks(id int) int {
	if !sphereRound(id) {
		return 0
	}
	a := product(id)
	if id == washSphere {
		return systemSteps(a.n("delayMS"))
	}
	return systemSteps(a.n("durationMS"))
}
func (v freeProbe) place() mouth { return mouth{realmOf(v.System, v.Orbit), v.Orbit} }
func (v freeProbe) marker(id int64) catchField {
	q := catchField{ID: id, Item: v.Item, Center: axis3{v.At[0], v.At[1], v.At[2]}, ProbeEnd: v.due, Integrity: v.HP}
	if v.Item != washSphere {
		q.Radius = float64(product(v.Item).n("radiusM")) * .001
	}
	return q
}
func permittedProbeGrid(system, way int) bool {
	return validPosition(system, way) && farKind(way) != abyss && (uncharted(way) || geo.Stars[system].Security <= 0)
}
func (l *ledger) checkFreeProbes(known map[string]string, tickets map[int64]string) error {
	for id, v := range l.Probes {
		if id < 1 || id > l.Serial || tickets[id] != "" || known[v.Owner] == "" || !validSector(v.System) || !permittedProbeGrid(v.System, v.Orbit) || !fitsChart(v.System, v.Orbit, v.At[0], v.At[1], v.At[2]) ||
			!sphereRound(v.Item) || v.HP < 1 || v.HP > product(v.Item).n("hp") || v.Left < 1 || v.Left > probeTicks(v.Item) || v.Ends <= 0 || v.Ends > 1<<52 {
			return fmt.Errorf("invalid field probe %d", id)
		}
		tickets[id] = v.Owner
	}
	return nil
}

// All writers hold the hub. A publication replaces only the changed slice.
// In-flight pilots retain immutable references to their command-time chart.
func (n *netIndex) writeProbe(id int64, v freeProbe, keep bool) {
	book := netMap{}
	if m := n.current.Load(); m != nil {
		book = maps.Clone(*m)
	}
	key := v.place()
	fields := slices.DeleteFunc(slices.Clone(book[key]), func(f catchField) bool { return f.ID == id })
	if keep {
		fields = append(fields, v.marker(id))
	}
	if len(fields) == 0 {
		delete(book, key)
	} else {
		book[key] = fields
	}
	n.current.Store(&book)
}
func (h *clearingHouse) stageProbe(id int64, v freeProbe) {
	if h.Probes == nil {
		h.Probes = make(map[int64]freeProbe)
	}
	h.Probes[id] = v
	h.nets.writeProbe(id, v, true)
	if tick := h.nets.next.Load(); tick == 0 || v.due < tick {
		h.nets.next.Store(v.due)
	}
}
func (h *clearingHouse) restoreProbes(now int64) {
	h.nets.next.Store(0)
	h.nets.tick.Store(0)
	for id, v := range h.Probes {
		v.Left = ticksBefore(v.Left, v.Ends, now)
		if v.Left <= 0 {
			delete(h.Probes, id)
			continue
		}
		v.due = uint64(v.Left)
		h.stageProbe(id, v)
	}
}
func (h *clearingHouse) savedProbes() map[int64]freeProbe {
	if len(h.Probes) == 0 {
		return nil
	}
	fields := maps.Clone(h.Probes)
	tick := h.nets.tick.Load()
	for id, v := range fields {
		if tick >= v.due {
			delete(fields, id)
			continue
		}
		v.Left = int(v.due - tick)
		v.due = 0
		fields[id] = v
	}
	return fields
}

// Advance once per universe step even when the last ship left the grid.
// A web impulse is sampled on a single frame, never on the next visit.
func (w *World) ageProbes(frame uint64) {
	h := &w.hub
	w.impulses = nil
	deadline := h.nets.next.Load()
	if deadline == 0 || deadline > frame {
		h.nets.tick.Store(frame)
		return
	}
	h.Lock()
	defer h.Unlock()
	h.nets.tick.Store(frame)
	next := uint64(0)
	book := maps.Clone(*h.nets.current.Load())
	changed := map[mouth]bool{}
	for id, v := range h.Probes {
		if v.due > frame {
			if next == 0 || v.due < next {
				next = v.due
			}
			continue
		}
		key := v.place()
		if v.Item == washSphere && v.due == frame {
			if w.impulses == nil {
				w.impulses = make(map[mouth][]catchField)
			}
			w.impulses[key] = append(w.impulses[key], v.marker(id))
		}
		changed[key] = true
		delete(h.Probes, id)
	}
	for k := range changed {
		f := slices.DeleteFunc(slices.Clone(book[k]), func(f catchField) bool { return f.ProbeEnd != 0 && f.ProbeEnd <= frame })
		if len(f) == 0 {
			delete(book, k)
		} else {
			book[k] = f
		}
	}
	h.nets.current.Store(&book)
	h.nets.next.Store(next)
}

func probeID(id int64) string { return fmt.Sprintf("buoy-%x", id) }
func (z *sector) localProbeFields() []catchField {
	return z.world.hub.nets.fields(z.realm(), z.info.Orbit)
}
func (z *sector) syncProbes() {
	if z.world == nil || z.objects == nil {
		return
	}
	clock := z.world.hub.nets.tick.Load()
	for id, actor := range z.probeActors {
		if actor.due > clock {
			continue
		}
		z.unstaff(&actor.Entity)
		delete(z.objects, actor.ID)
		delete(z.probeActors, id)
		z.fresh = true
	}
	if z.world.hub.nets.next.Load() == 0 {
		return
	}
	for _, f := range z.localProbeFields() {
		if f.ProbeEnd <= clock || z.probeActors[f.ID] != nil {
			continue
		}
		if z.probeActors == nil {
			z.probeActors = make(map[int64]*probeActor)
		}
		a := product(f.Item)
		e := Entity{ID: probeID(f.ID), Name: a.Name, Kind: probeKind, Variant: f.Item, MaxHP: a.n("hp"), HP: f.Integrity,
			RimM: 1, X: f.Center.x, Y: f.Center.y, Z: f.Center.z, Immortal: true, Machinery: "active"}
		if f.Item == washSphere {
			e.Machinery = "preheat"
		}
		actor := &probeActor{Entity: e, due: f.ProbeEnd}
		z.probeActors[f.ID] = actor
		z.objects[e.ID] = &actor.Entity
		z.fresh = true
	}
}

type probeActor struct {
	Entity
	due uint64
}

func (z *sector) showProbes(show func(Entity)) {
	if len(z.probeActors) == 0 {
		return
	}
	clock := z.world.hub.nets.tick.Load()
	for _, id := range slices.Sorted(maps.Keys(z.probeActors)) {
		v := z.probeActors[id]
		if v.due <= clock {
			continue
		}
		e := v.Entity
		e.Lifetime = (int(v.due-clock) + 4) / 5
		show(e)
	}
}
func (z *sector) beaconFor(f catchField) *Entity {
	if f.ID < 0 {
		return z.nodes[f.ID]
	}
	if f.ProbeEnd > 0 {
		if a := z.probeActors[f.ID]; a != nil {
			return &a.Entity
		}
	} else if a := z.posts[f.ID]; a != nil {
		return &a.Entity
	}
	return nil
}

func (z *sector) checkSphere(p *pilot, c Command, a *article) string {
	if c.Pulse != 1 || c.Target != "" || c.Mode != "" || c.Note != "" || len(c.Party) != 0 || c.RunID != 0 {
		return "拦截探针只接受本舰单次发射"
	}
	if z.info.Security > 0 || !permittedProbeGrid(z.info.ID, z.info.Orbit) {
		return "拦截探针仅可在零安与虫洞航区使用"
	}
	if !fitsChart(z.info.ID, z.info.Orbit, p.ship.X, p.ship.Y, p.ship.Z) {
		return "舰船不在本地航区边界内"
	}
	if p.systems != nil {
		for i, r := range p.systems.slots {
			if i != c.Slot && r.ID == sphereBay && r.Left+r.Cool > 0 {
				return "发射器尚未完成上轮操作"
			}
		}
	}
	q := p.magazine(c.Slot)
	if q.Units < 1 || !sphereRound(q.ID) {
		return "发射舱为空，请装填拦截探针"
	}
	if q.ID != c.Charge || c.Price != q.Units || !chargeMatches(a, product(q.ID)) {
		return "探针种类或余量已变化，请重新确认"
	}
	return p.unmet(product(q.ID).Need)
}
func (z *sector) releaseSphere(p *pilot, r *systemRun) {
	e := p.ship
	life := probeTicks(r.Charge)
	h := &z.world.hub
	now := z.world.gateTime()
	b := product(r.Charge)
	v := freeProbe{Owner: p.ID, System: z.info.ID, Orbit: z.info.Orbit, At: [3]float64{e.X, e.Y, e.Z}, Item: r.Charge, HP: b.n("hp"), Ends: now + int64(life)*TickMS, Left: life}
	// Only the original physical round is spent. No stock debit on replay.
	p.spendRound(r.Slot, b, 0)
	h.Lock()
	v.due = h.nets.tick.Load() + uint64(life)
	id := h.next()
	h.stageProbe(id, v)
	h.Unlock()
	z.syncProbes()
	p.notice(fmt.Sprintf("%s已发射 · 余量 %d", b.Name, p.magazine(r.Slot).Units))
	if r.Charge != washSphere {
		for _, v := range z.pilots {
			if v.Action != "align" && v.Action != "spool" && v.Action != "standby" {
				continue
			}
			if !v.approachNet.screened && z.insideNet(v, z.world.now()) {
				v.course("idle", "")
				v.notice("新牵滞场打断了起跳")
			}
		}
	}
}

// The physical charge can be destroyed by an area blast. No targeted
// weapon path calls this function. An old warp snapshot is never edited.
func (z *sector) blastProbes(center axis3, radius float64, damage int) int {
	if damage <= 0 || radius <= 0 || math.IsNaN(radius) || len(z.probeActors) == 0 {
		return 0
	}
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	hit := 0
	for id, actor := range z.probeActors {
		q, ok := h.Probes[id]
		if !ok || q.place() != (mouth{z.realm(), z.info.Orbit}) || flightCenter(&actor.Entity).sub(center).length() > radius+1e-9 {
			continue
		}
		hit++
		q.HP -= damage
		z.fresh = true
		if q.HP > 0 {
			actor.HP = q.HP
			h.Probes[id] = q
			h.nets.writeProbe(id, q, true)
		} else {
			delete(h.Probes, id)
			h.nets.writeProbe(id, q, false)
			z.unstaff(&actor.Entity)
			delete(z.objects, actor.ID)
			delete(z.probeActors, id)
		}
	}
	return hit
}

// Snapshot positions at detonation. A later arrival in the volume is not
// caught; another charge refreshes one entry rather than stacking copies.
func (z *sector) triggerProbes(frame uint64) {
	if len(z.world.impulses) == 0 {
		return
	}
	for _, pulse := range z.world.impulses[mouth{z.realm(), z.info.Orbit}] {
		b := product(pulse.Item)
		radius := b.Stats["radiusM"] * .001
		life := systemSteps(b.n("durationMS"))
		for _, e := range z.objects {
			if flightCenter(e).sub(pulse.Center).length() > radius+1e-9 {
				continue
			}
			p := z.players[e.ID]
			if p != nil {
				if p.Docked || p.Hull <= 0 || p.Action == "slip" || p.crossing() || p.sheltered() || p.invulnerable() || p.receiving() {
					continue
				}
				if !p.inCapsule() {
					p.controller().wash = life
				}
				p.notice(fmt.Sprintf("减速探针命中 · 最高航速降低 %d%%，持续 %d 秒", -b.n("velocity"), life/5))
				p.fresh = true
			} else {
				if e.Docked || e.Action == "slip" || e.Action == "cross" || e.HP <= 0 || e.Immortal {
					continue
				}
				switch e.Kind {
				case "pirate", "raider", "warden", "guard", "trader", "convoy", "freighter", "drone":
				default:
					continue
				}
			}
			z.applyWash(e, frame+uint64(life))
		}
		z.fresh = true
	}
}
func (z *sector) applyWash(e *Entity, end uint64) {
	if z.washed == nil {
		z.washed = make(map[*Entity]uint64)
	}
	z.washed[e] = end
	z.radiating = true
}
func (z *sector) washSignals(frame uint64, next map[*Entity]*signalField) map[*Entity]*signalField {
	for e, end := range z.washed {
		p := z.players[e.ID]
		if end <= frame || z.objects[e.ID] != e || p != nil && (p.Hull <= 0 || p.Docked || !p.inCapsule() && (p.systems == nil || p.systems.wash <= 0)) || p == nil && (e.HP <= 0 || e.Docked) {
			delete(z.washed, e)
			continue
		}
		if next == nil {
			next = make(map[*Entity]*signalField)
		}
		b := next[e]
		if b == nil {
			b = &signalField{}
			next[e] = b
		}
		b.wash = int(end - frame)
		b.pull = append(b.pull, -product(washSphere).Stats["velocity"]*.01)
		z.radiating = true
	}
	return next
}
