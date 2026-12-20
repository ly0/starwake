package sim

import (
	"cmp"
	"fmt"
	"slices"
	"strconv"
)

const tractorStopKM = 2.5

func (z *sector) checkTractor(p *pilot, a *article, r *systemRun) string {
	v := z.find(r.Target)
	if v == nil || (v.Kind != "wreck" && v.Kind != "flotsam") || !z.hasFix(p, &v.Entity) || v.recovered.Site == 0 {
		return "请先锁定可牵引的残骸或货柜"
	}
	gap := distance(&p.ship, &v.Entity)
	if gap > a.Stats["reachM"]*.001 {
		return "目标超出牵引范围"
	}
	if gap <= tractorStopKM {
		return "目标已在回收距离内"
	}
	for _, q := range z.pilots {
		if q.systems == nil {
			continue
		}
		for i := range q.systems.slots {
			if k := &q.systems.slots[i]; k.Left > 0 && !k.Cold && k.source == &v.Entity {
				return "该残骸已被其他牵引光束占用"
			}
		}
	}
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	now := z.world.now()
	_, f, ok := z.recoveryRecord(h, v, now)
	if !ok || f.HP <= 0 {
		return "回收信号已消失"
	}
	claim := h.claimKind(p, f, r.party, now)
	if claim == "other" {
		return "未获牵引许可 · 请物主释放残骸"
	}
	// Re-evaluate a fleet-based permission at the next manual activation.
	if claim == "fleet" {
		r.Repeat = false
	}
	r.source = &v.Entity
	return ""
}

func (z *sector) tickTractor(p *pilot, a *article, r *systemRun) {
	v := z.find(r.Target)
	fail := func() { r.Repeat = false; r.Cold = true }
	if v == nil || r.source != &v.Entity || !z.hasFix(p, r.source) {
		fail()
		return
	}
	d := distance(&p.ship, r.source)
	if d <= tractorStopKM || d > a.Stats["reachM"]*.001 {
		fail()
		return
	}
	step := min(a.factor("maxTractorVelocity")*.001*flightStep, d-tractorStopKM)
	motion := separationVector(&v.Entity, &p.ship).direction().mul(step)
	from := axis3{v.X, v.Y, v.Z}
	to := from.add(motion)
	if z.solid().cast(from, motion, .01).hit() {
		fail()
		p.notice("牵引路径被建筑遮挡")
		return
	}
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	now := z.world.now()
	s, f, ok := z.recoveryRecord(h, v, now)
	if !ok || f.HP <= 0 || h.claimKind(p, f, r.party, now) == "other" {
		fail()
		return
	}
	f.Rest = [3]float64{to.x, to.y, to.z}
	z.saveRecovery(h, v, s, f, now)
	v.X, v.Y, v.Z = to.x, to.y, to.z
	z.fresh = true
	if r.Left%5 == 0 {
		z.impact(&p.ship, &v.Entity, "tow", 0)
	}
	if d-step <= tractorStopKM+1e-6 {
		fail()
		p.notice("牵引完成 · 已进入回收范围")
	}
}

func microVector(p *pilot, a *article) axis3 {
	return p.face.vector().direction().mul(a.factor("mjdJumpRange") * .001)
}
func clearLeap(p *pilot, delta axis3) bool {
	to := p.position().add(delta)
	f := p.flightSpace()
	return f.holds(to) && !f.body.occupied(to, f.radius)
}

func (z *sector) checkLeap(p *pilot, a *article, r *systemRun) string {
	if p.scrambled() || p.running("networked") != nil || p.running("foldKit") != nil || p.dockLocked() {
		return "跃迁扰频或舰体限制阻止微跳"
	}
	if !clearLeap(p, microVector(p, a)) {
		return "距航区边界不足或落点被占用，请调整舰首朝向"
	}
	return ""
}

// A field may reach a pilot a second time during the same simulation
// step. Use the frame, not a wall-clock deadline, and keep this separate
// from post-jump scramble (which applies only to the capital field).
func fieldPassenger(a *article, hull int) bool {
	if hull == capsuleClass || supercapital(hull) || hull < 0 || hull >= hullCount {
		return false
	}
	if a.Flight.Family == 1533 {
		return !capital(hull) && !freighter(hull) && codex.Hulls[hull].Line != "IT"
	}
	return true
}

// Release point-based autopilot orders without deleting inertia. A ship
// already under power keeps its heading and commanded throttle. An idle
// or siege ship stays idle, even if a projector moved it.
func (p *pilot) leapCourse() {
	rate := p.throttle
	moving := p.Action != "idle" && !p.anchored()
	if moving && rate == 0 && p.velocity.length() > 0 {
		rate = p.setting()
	}
	if moving && rate > 0 {
		p.course("cruise", strconv.Itoa(rate))
		p.courseAxis, p.throttle = p.face.vector().direction(), rate
	} else {
		p.stop()
	}
}
func (z *sector) leapCraft(p *pilot, delta axis3, radius float64, r *systemRun, now int64) {
	f := p.flightSpace()
	for _, owner := range z.pilots {
		team := owner == p || slices.Contains(r.party, p.ID) && slices.Contains(r.party, owner.ID)
		for _, d := range owner.air {
			if d.lastLeap == z.launchFrame+1 || d.HP <= 0 || d.shifting || d.recovery != nil ||
				centerDistance(&p.ship, &d.Entity) > radius {
				continue
			}
			pos := axis3{d.X, d.Y, d.Z}.add(delta)
			if !f.holds(pos) || f.body.occupied(pos, 0) {
				continue
			}
			if !team && !z.commitAuthorized(p, &d.Entity, now, r.risk) {
				continue
			}
			old := d.Entity
			d.X, d.Y, d.Z = pos.x, pos.y, pos.z
			d.lastLeap = z.launchFrame + 1
			z.impact(&d.Entity, &old, "leap", 0)
			owner.fresh = true
		}
	}
}
func (z *sector) moveLeap(p *pilot, delta axis3, delay int, now int64) {
	pos := p.position().add(delta)
	origin := p.ship
	p.unmoor()
	p.releaseJump(now)
	p.castLoose()
	p.leapCourse()
	p.lastLeap = z.launchFrame + 1
	p.ship.X, p.ship.Y, p.ship.Z = pos.x, pos.y, pos.z
	if delay > 0 {
		k := p.controller()
		k.arrest = max(k.arrest, delay)
	}
	p.burn = manoeuvre{}
	p.fresh = true
	z.fresh = true
	z.impact(&p.ship, &origin, "leap", 0)
}

// Resolve the area at the end of spool. The small field locks its
// command heading while charging. A siege/triage hull can be moved by an external projector,
// even though it cannot initiate a jump. Scramblers stop both kinds.
func (z *sector) completeLeap(p *pilot, a *article, r *systemRun, now int64) {
	delta := microVector(p, a)
	if p.scrambled() || p.running("networked") != nil || p.anchored() || p.lastLeap == z.launchFrame+1 || !clearLeap(p, delta) {
		p.notice("微跳中断 · 检查扰频状态和舰首前方的落点")
		return
	}
	delay := systemSteps(int(a.factor("mjdPostActivationScramDuration")))
	n := 0
	if a.Role == "leapField" {
		radius := a.factor("mjfgRadius") * .001
		z.leapCraft(p, delta, radius, r, now)
		type member struct {
			q   *pilot
			gap float64
		}
		group := make([]member, 0)
		for _, q := range z.pilots {
			if q == p || q.siphoning() || q.lastLeap == z.launchFrame+1 || q.invulnerable() || q.scrambled() || !fieldPassenger(a, q.Active) || !z.scannable(p, &q.ship) {
				continue
			}
			d := centerDistance(&p.ship, &q.ship)
			if d <= radius && clearLeap(q, delta) {
				group = append(group, member{q, d})
			}
		}
		slices.SortFunc(group, func(x, y member) int {
			if v := cmp.Compare(x.gap, y.gap); v != 0 {
				return v
			}
			return cmp.Compare(x.q.ID, y.q.ID)
		})
		left := p.jumpQuota(a)
		for _, m := range group {
			q := m.q
			i := 0
			if capital(q.Active) || freighter(q.Active) {
				i = 1
			}
			if left[i] == 0 {
				continue
			}
			if !(slices.Contains(r.party, p.ID) && slices.Contains(r.party, q.ID)) && !z.commitAuthorized(p, &q.ship, now, r.risk) {
				continue
			}
			z.moveLeap(q, delta, delay, now)
			q.notice("舰船被 " + p.ship.Name + " 的微跳力场带离原位")
			n++
			left[i]--
		}
	}
	z.moveLeap(p, delta, delay, now)
	p.notice(fmt.Sprintf("微跳完成 · %.0f km · 同行 %d 艘", delta.length(), n))
}
