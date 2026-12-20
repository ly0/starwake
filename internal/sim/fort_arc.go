package sim

import (
	"fmt"
	"math"
)

const (
	arcUnit     = 5399
	arcCourse   = 289
	fireEdition = 4
)

func arcGun(a *article) bool { return a != nil && a.ID == arcUnit }
func arcRig(a *article) bool { return a != nil && (a.ID == 5468 || a.ID == 5485) }
func (s fireSolution) fromBattery() bool {
	return s.unit == arcUnit || wallStock(product(s.charge)) || stationCraft(product(s.unit))
}

// Called only after validating against the recorded edition. A legacy
// integrated rig increased structure HP; preserve damaged fractions, including
// an entirely breached layer, without admitting an over-damaged old record.
func (l *ledger) upgradeBatteries() {
	if l.FireEdition == fireEdition {
		return
	}
	for _, x := range l.Yards {
		if l.FireEdition < 4 {
			legacy, _ := x.calculateAt(l.FireEdition)
			current, _ := x.calculate()
			x.CarriedCPU = max(0, min(legacy.Cap, legacy.CPU)-current.Cap)
		}
		old, next := x.layersAt(l.FireEdition), x.hullLayers()
		for i, before := range old {
			if before != next[i] && before > 0 && x.Wounds[i] > 0 {
				damage := x.Wounds[i]
				x.Wounds[i] = int(math.Round(float64(damage) * float64(next[i]) / float64(before)))
				if damage < before && next[i] > 0 {
					x.Wounds[i] = min(x.Wounds[i], next[i]-1)
				}
			}
		}
	}
	l.FireEdition = fireEdition
}

type arcShot struct {
	base               Entity
	post               int64
	serial             int64
	target             *Entity
	helm               string
	count, left, reach int
	retain             float64
}

func (z *sector) arcMass(e *Entity) int {
	if e == nil {
		return 0
	}
	if e.Kind == "vacant" && capital(e.Class) {
		return codex.Hulls[e.Class].Drive.Mass
	}
	if e.Kind == "player" {
		if p := z.players[e.ID]; p != nil && &p.ship == e && !p.inCapsule() && capital(p.Active) {
			return p.launchMass()
		}
	}
	return 0
}

func (z *sector) startArc(h *clearingHouse, x *stead, d *fireDeck, v wallSpec, i int, e *Entity, now, ms int64) string {
	if !z.wallVisible(e) {
		return "目标已离场"
	}
	if why := z.wallRight(e, now); why != "" {
		return why
	}
	if z.arcMass(e) <= 0 {
		return "天弧只能指向旗舰或超级旗舰"
	}
	base := z.posts[x.ID].Entity
	if distance(&base, e)*1000 > float64(v.Distance) {
		return "超出建筑锁定范围"
	}
	next := x.clone()
	if why := next.spendShell(i, ms, v); why != "" {
		return why
	}
	h.publishYard(next)
	a := product(arcUnit)
	b := &arcShot{base: base, post: x.ID, target: e, helm: d.helm.ID, serial: int64(z.world.launchSeq.Add(1)),
		left: a.n("primeMS"), reach: v.Distance, count: v.ArcCount, retain: v.ArcRetain}
	z.arcs = append(z.arcs, b)
	z.setLoaded()
	p := d.helm
	p.Law.Weapons = max(p.Law.Weapons, now+weaponsSeconds)
	p.fresh, z.fresh = true, true
	p.notice(fmt.Sprintf("天弧 · 开始蓄能 · %.2f 秒后放电 · 最多 %d 艘", float64(b.left)/1000, b.count))
	if q := z.players[e.ID]; q != nil {
		q.notice(base.Name + " 的天弧正在向你蓄能 · 脱离射界或进入跃迁可中断命中")
	}
	return ""
}
func (z *sector) arcForecast(first *Entity, count int, now int64) []string {
	path := z.arcPath(first, count, now)
	ids := make([]string, 0, len(path))
	for _, step := range path {
		ids = append(ids, step.target.ID)
	}
	return ids
}
func (b *arcShot) warning(z *sector) fireZone {
	a := product(arcUnit)
	return fireZone{Shape: "fortArc", Arc: z.arcForecast(b.target, b.count, z.world.now()), Sender: b.base.ID, Mark: b.target.ID, Weapon: a.ID, Key: b.serial,
		From: millimetres(flightCenter(&b.base)), To: millimetres(flightCenter(b.target)), Radius: a.n("jumpM"),
		Warmup: systemSteps(a.n("primeMS")), Remain: systemSteps(b.left), FuseMS: b.left}
}

func (z *sector) conducting(b *arcShot, now int64) bool {
	e := b.target
	if e == nil || z.wallRight(e, now) != "" || z.arcMass(e) == 0 || distance(&b.base, e)*1000 > float64(b.reach) {
		return false
	}
	base := z.posts[b.post]
	if base == nil || base.HP <= 0 || base.Variant != b.base.Variant || base.disabled {
		return false
	}
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	x := h.Yards[b.post]
	if x == nil || !x.built(now) || !x.warm() || x.received(now) || x.Retirement > 0 {
		return false
	}
	// Other modules may have been removed, shifting the slot index.
	for _, q := range x.Parts {
		if q.Item == arcUnit && q.On && q.Done <= now {
			return true
		}
	}
	return false
}

func (z *sector) advanceArcs() {
	if len(z.arcs) == 0 {
		return
	}
	now := z.world.now()
	all := z.arcs
	kept := all[:0]
	for _, b := range all {
		if !z.conducting(b, now) {
			if p := z.players[b.helm]; p != nil {
				p.notice("天弧 · 失去目标或供能中断 · 冷却继续")
			}
			continue
		}
		b.left -= TickMS
		if b.left > 0 {
			kept = append(kept, b)
			continue
		}
		z.strikeArc(b, now)
	}
	clear(all[len(kept):])
	z.arcs = kept
	z.setLoaded()
}

type arcContact struct {
	target *Entity
	mass   int
	at     axis3
}

// Starwake's selection rule is evaluated at discharge, not at confirmation.
// Every hop starts at the previous hull. Among legal, visible capitals use
// live mass, then shortest surface gap, then stable id. Snapshot the whole
// walk first: killing a hull can replace its entity in place with a pod.
func (z *sector) arcPath(first *Entity, count int, now int64) []arcContact {
	if z.arcMass(first) <= 0 || z.wallRight(first, now) != "" || count <= 0 {
		return nil
	}
	path := []arcContact{{first, z.arcMass(first), flightCenter(first)}}
	var options []arcContact
	for _, e := range z.objects {
		if e == first {
			continue
		}
		if m := z.arcMass(e); m > 0 && z.wallRight(e, now) == "" {
			options = append(options, arcContact{e, m, flightCenter(e)})
		}
	}
	limit := float64(product(arcUnit).n("jumpM")) * .001
	for len(path) < count {
		from := path[len(path)-1].target
		best, gap := -1, 0.
		for i, opt := range options {
			d := distance(from, opt.target)
			if d > limit+1e-9 {
				continue
			}
			if best < 0 || opt.mass > options[best].mass ||
				opt.mass == options[best].mass && (d < gap || d == gap && opt.target.ID < options[best].target.ID) {
				best, gap = i, d
			}
		}
		if best < 0 {
			break
		}
		path = append(path, options[best])
		options[best] = options[len(options)-1]
		options = options[:len(options)-1]
	}
	return path
}
func (z *sector) strikeArc(b *arcShot, now int64) {
	path := z.arcPath(b.target, b.count, now)
	actor := z.players[b.helm]
	if actor == nil {
		actor = &pilot{}
		actor.ID = b.helm
		actor.ship = Entity{ID: actor.ID, Name: b.base.Name, Kind: "player"}
		actor.sector, actor.grid = z.info.ID, z
	}
	previous := z.salvo
	defer func() { z.salvo = previous }()
	origin := flightCenter(&b.base)
	a := product(arcUnit)
	power := 4 * a.n("band")
	hits := 0
	for i, hop := range path {
		e := hop.target
		if z.arcMass(e) == 0 || z.wallRight(e, now) != "" {
			break
		}
		raw := int(math.Round(float64(power) * math.Pow(b.retain, float64(i))))
		z.salvo = fireSolution{unit: a.ID, pilot: b.helm, to: e.ID, phase: flowDrive, base: raw, efficiency: 100, frame: z.world.frame}
		section := fireZone{Shape: "arcHit", Sender: b.base.ID, Mark: e.ID, Key: b.serial, Weapon: a.ID,
			From: millimetres(origin), To: millimetres(hop.at), Delay: i, Radius: a.n("jumpM")}
		z.wallDamage(actor, &b.base, e, raw, 1, now)
		z.impact(&b.base, &b.base, "discharge", 0)
		z.effects[len(z.effects)-1].Burst = &section
		origin = hop.at
		hits++
	}
	if p := z.players[b.helm]; p != nil {
		p.notice(fmt.Sprintf("天弧 · 命中 %d 艘旗舰 · 末次保留 %.1f%%", hits, 100*math.Pow(b.retain, float64(max(0, hits-1)))))
	}
}
