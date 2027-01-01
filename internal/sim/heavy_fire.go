package sim

import (
	"fmt"
	"math"
	"math/rand/v2"
)

// Bind the firing solution to the installation, not a name, a marker or
// its mutable hit points. Supply, fittings and other volleys can change
// the yard revision during missile flight.
type siegeLock struct {
	post, corp, born int64
	owner            string
	model            int
	pad              [3]float64
	face             heading
}

func (x *stead) siegeLock() siegeLock {
	return siegeLock{x.ID, x.Corporation, x.Born, x.Owner, x.Item, x.Pad, x.installedFace()}
}

// Only sent to the pilot inspecting their own launchers or turrets. Exact health
// belongs to a completed lock. The per-second limit isn't a reservation.
type siegeReading struct {
	Banner string `json:"banner,omitempty"`
	Rate   int    `json:"rate"`
	Layer  string `json:"layer,omitempty"`
	Left   int    `json:"left,omitempty"`
}

// Retain targeting and ownership checks for conventional capital fire.
// Same-size ships and incidental structures keep their own target rules.
func portTarget(e *Entity) bool {
	return e != nil && e.Kind == "habitat" && e.Variant >= 5332 && e.Variant <= 5345
}

// Both the grid and exchange locks are held here.
func (z *sector) batteryPost(h *clearingHouse, p *pilot, e *Entity, now int64) (*stead, string) {
	a := z.postFor(e.ID)
	if a == nil || &a.Entity != e || z.objects[e.ID] != e || e.Kind != "habitat" {
		return nil, "未找到当前驻港设施"
	}
	x := h.Yards[a.id]
	if x == nil || x.citadelSize() == 0 {
		return nil, "未找到当前驻港设施"
	}
	if x.ID != a.id || x.Realm != z.realm() || x.Way != z.info.Orbit || x.Item != e.Variant ||
		x.Owner != e.Principal || x.Pad != [3]float64{e.X, e.Y, e.Z} || x.installedFace() != e.Face {
		return nil, "设施或归属已变更，请重新确认"
	}
	if x.shielded(now) || e.Immortal || h.titled(x) {
		return nil, "设施处于强化或保护中"
	}
	g, owner := h.Network.member(p.ID), h.Network.Charters[x.Corporation]
	if x.Corporation != 0 && owner == nil {
		return nil, "无法确认设施所属军团"
	}
	if x.Owner == p.ID || g != nil && g.ID == x.Corporation {
		return nil, "无法攻击自己或本军团的驻港设施"
	}
	if g != nil && owner != nil && g.Alliance != 0 && g.Alliance == owner.Alliance {
		return nil, "无法攻击同盟驻港设施"
	}
	return x, ""
}

func (z *sector) batteryLock(p *pilot, e *Entity, now int64) (*siegeLock, string) {
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	x, why := z.batteryPost(h, p, e, now)
	if x == nil {
		return nil, why
	}
	fix := x.siegeLock()
	return &fix, ""
}

func (z *sector) readBatteryPost(p *pilot, e *Entity, locked bool, now int64) (*siegeReading, string) {
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	x, why := z.batteryPost(h, p, e, now)
	if x == nil {
		return nil, why
	}
	v := &siegeReading{Rate: x.model().n("rate")}
	if g := h.Network.Charters[x.Corporation]; g != nil {
		v.Banner = "[" + g.Tag + "] " + g.Name
	}
	if locked {
		for i, n := range x.hullLayers() {
			if n > x.Wounds[i] {
				v.Layer = [...]string{"护盾", "装甲", "结构"}[i]
				v.Left = n - x.Wounds[i]
				break
			}
		}
	}
	return v, ""
}

func batteryPhase(a *article) int {
	switch a.Flight.Family {
	case 53, 1986:
		return prismDrive
	case 74:
		return flowDrive
	case 55:
		return shardDrive
	default:
		return tideDrive
	}
}

// startBattery runs at the point of commitment, not when a target is
// first selected. All costs, range ratings and authorization are recomputed
// on every repeat. No movement or automatic approach is implied by firing.
func (z *sector) startBattery(p *pilot, a *article, c Command, ramp int) string {
	if c.Slot < 0 || c.Slot >= 8 || p.systemAt(c.Slot) != a {
		return "高槽武器已更换"
	}
	b := product(c.Charge)
	stock := p.magazine(c.Slot)
	if !chargeMatches(a, b) || stock.Units < 1 || stock.ID != b.ID {
		return "请核对已装填的弹药"
	}
	if why := p.unmet(a.Need); why != "" {
		return why
	}
	if why := p.unmet(b.Need); why != "" {
		return why
	}
	if p.systemSerial >= 1<<52-2 {
		return "武器流水已满"
	}
	if p.systems != nil && p.systems.slots[c.Slot].ID != 0 {
		return "武器尚未就绪"
	}
	if a.Role != "tideGun" {
		ramp = 0
	}
	shot := p.heavyProfile(a, b, ramp)
	r := systemRun{runRecord: runRecord{Slot: c.Slot, ID: a.ID, Length: shot.Steps, Left: shot.Steps, Target: c.Target, Charge: b.ID, Repeat: c.Pulse == 2, Key: p.systemSerial + 1, Ramp: ramp}, risk: c.Mode}
	if why := z.checkSystem(p, a, &r, c); why != "" {
		return why
	}
	cost := p.systemGJ(shot.Draw)
	if cost > float64(p.Energy)+p.remainderGJ+1e-9 {
		return fmt.Sprintf("电容不足 · 需要 %d GJ", shot.Draw)
	}
	e := z.objects[c.Target]
	if e == nil || !z.hasFix(p, e) {
		return "请等待目标锁定完成"
	}
	if a.Role == "tideGun" && distance(&p.ship, e)*1000 > shot.Reach {
		return "目标已离开递增炮最佳射程"
	}
	now := z.world.now()
	var fix *siegeLock
	if portTarget(e) {
		var why string
		fix, why = z.batteryLock(p, e, now)
		if why != "" {
			return why
		}
	}
	risk := z.liability(p, e, now)
	if risk == forbidden {
		return "该目标受保护或无法交战"
	}
	if risk != "" && risk != c.Mode || !p.Safety.permits(risk) {
		return "请核对安全等级与交战许可"
	}
	// Each repeat inherits only the permission required for the
	// committed shot. A gratuitous flag on a legal shot cannot turn a
	// later loss of standing into an authorized offense.
	r.risk = risk
	if !z.commitAuthorized(p, e, now, risk) {
		return "交战条件已变，请重新确认"
	}
	// No stock, capacitor or sequence mutations before the checks above.
	p.unmoor()
	p.releaseJump(now)
	p.castLoose()
	p.spendRound(c.Slot, b, rand.Float64())
	p.drainSystem(cost)
	p.systemSerial = r.Key
	r.source = e
	p.controller().slots[c.Slot] = r
	phase := batteryPhase(a)
	f := z.chamber(p, e, phase, 1<<c.Slot, 0)
	f.unit, f.charge, f.lens, f.siege = a.ID, b.ID, 0, fix
	if phase == tideDrive {
		z.sendRocket(p, e, shot, f)
		p.systems.slots[c.Slot].Launch = z.sequence
		if fix != nil {
			if d := z.fireDecks[fix.post]; d != nil && d.helm != nil {
				d.helm.notice(fmt.Sprintf("驻港火控预警 · %s 已向 %s 发射 %s", p.ship.Name, e.Name, b.Name))
				d.helm.fresh = true
			}
		}
	} else {
		guess := z.predictHeavy(p, e, shot)
		z.applyHeavyShot(p, e, shot, f, gunRoll(guess.Chance, rand.Float64()))
	}
	return ""
}

func (z *sector) applyHeavyShot(p *pilot, e *Entity, s gunSolution, f fireSolution, factor float64) {
	prior := z.salvo
	defer func() { z.salvo = prior }()
	z.salvo = f
	z.salvo.base = int(math.Round(s.total()))
	z.salvo.efficiency = int(math.Round(100 * factor))
	if _, immune := z.disposition(e, z.world.now()); immune {
		z.resolveCivil(p, e, 0, "immune", &p.ship)
		return
	}
	if factor <= 0 {
		p.Combat.Applied, p.Combat.Last, p.Combat.At = 0, 0, z.world.frame
		z.impact(&p.ship, e, "miss", 0)
		return
	}
	damage := max(1, int(math.Round(s.total()*factor)))
	if q := z.players[e.ID]; q != nil {
		if q.invulnerable() {
			z.impact(&p.ship, e, "immune", 0)
			return
		}
		damage = q.localHealth(adjusted(damage, q.weatherDamage(product(f.charge))), -1)
	}
	if z.battle != nil {
		damage = z.battle.applyResistance(e, s.Volley, damage)
	}
	z.weaponHit(p, &p.ship, e, damage, codex.Emitters[f.phase].Effect, factor)
}

// Unlike turret fire this projectile traverses the grid. Its velocity,
// lifetime and payload are captured at launch. Flight follows the same
// entity, and signature and speed are sampled on impact, not at launch.
type heavyRocket struct {
	profile   gunSolution
	point     axis3
	flown     float64
	connected bool
}

func (z *sector) sendRocket(p *pilot, e *Entity, s gunSolution, f fireSolution) {
	z.sequence++
	at := z.world.frame
	end := at + uint64(max(1, systemSteps(int(math.Ceil(1000*s.Duration)))))
	origin := rocketOrigin(p, e)
	wave := resonance{Seq: z.sequence, Ship: p.ID, Mark: e.ID, Start: at, End: end, From: [3]float64{origin.x, origin.y, origin.z}, Unit: f.unit}
	z.transitEffects = append(z.transitEffects, pendingEffect{solution: f, resonance: wave, sender: p, target: e, phase: tideDrive,
		rocket: &heavyRocket{profile: s, point: origin}})
	p.Combat.Queued++
	z.fresh = true
}

func rocketOrigin(p *pilot, e *Entity) axis3 {
	// Range is measured between transponder surfaces. A torpedo cannot
	// burn flight time crossing the launching ship's own hull.
	origin := p.position()
	line := axis3{e.X, e.Y, e.Z}.sub(origin)
	origin = origin.add(line.direction().mul(min(p.ship.rim(), line.length())))
	return origin
}

// The launch preview and live pursuit use identical steps. A partial
// last tick can cover only the remaining propellant's distance.
func (r *heavyRocket) flightStep(target axis3, rim float64) (axis3, float64, bool) {
	v := r.profile
	tick := min(v.Duration-r.flown, flightStep)
	if tick <= 0 {
		return axis3{}, 0, false
	}
	span := target.sub(r.point)
	travel := v.Velocity * tick * .001
	gap := max(0., span.length()-rim-v.fuseMetres*.001)
	return span.direction().mul(min(gap, travel)), tick, gap <= travel+1e-9
}

// Predict a moving intercept, including an inbound ship just outside
// nominal range. Future orders or acceleration are deliberately unknown.
// Impact is resolved on a simulation tick, never at the click time.
func (s gunSolution) intercept(p *pilot, e *Entity, velocity axis3) (float64, bool) {
	if s.Duration <= 0 || s.Velocity <= 0 {
		return 0, false
	}
	r := heavyRocket{profile: s, point: rocketOrigin(p, e)}
	at := axis3{e.X, e.Y, e.Z}
	shift := velocity.mul(flightStep)
	n := systemSteps(int(math.Ceil(s.Duration * 1000)))
	for i := 1; i <= n; i++ {
		at = at.add(shift)
		delta, dt, hit := r.flightStep(at, e.rim())
		if hit {
			return float64(i) * flightStep, true
		}
		if dt <= 0 {
			break
		}
		r.flown += dt
		r.point = r.point.add(delta)
	}
	return 0, false
}

func (x *pendingEffect) rocketInFlight(frame uint64) bool {
	r := x.rocket
	if frame <= x.Start {
		return true
	}
	v := r.profile
	e := x.target
	delta, tick, contact := r.flightStep(axis3{e.X, e.Y, e.Z}, e.rim())
	if contact || tick <= 0 {
		r.connected = contact
		return false
	}
	r.point = r.point.add(delta)
	r.flown += tick
	x.From = [3]float64{r.point.x, r.point.y, r.point.z}
	return frame < x.End && r.flown+1e-9 < v.Duration
}
func (z *sector) detonate(x *pendingEffect) {
	factor := 0.
	v := x.rocket.profile
	if x.rocket.connected {
		factor = v.yieldAt(float64(z.signature(x.target)), 1000*z.movingMark(x.target).v.length())
	}
	z.applyHeavyShot(x.sender, x.target, v, x.solution, factor)
}
