package sim

import (
	"math/rand/v2"
	"strconv"
	"strings"
)

// A powered outer layer has four hit points per dormant point. Fractions
// of a dormant wound stay in the save so that powering down and back up
// cannot create healing or chip damage. Wounds always use the visible
// scale. Old saves only carried the dormant pools, even for online posts.
type shellState struct {
	Expanded bool     `json:"expanded,omitempty"`
	Excess   [2]uint8 `json:"excess,omitzero"`
}

func (x *stead) fieldService() bool { return x != nil && (x.Item == relayItem || x.well()) }
func (x *stead) surgeShell() bool   { return x.fieldService() || x.signalTower() }
func (x *stead) poweredShell() bool { return x.surgeShell() && x.warm() }
func (x *stead) scaleShell() {
	if !x.surgeShell() || x.Shell.Expanded == x.warm() {
		return
	}
	x.Shell.Expanded = x.warm()
	for i, excess := range x.Shell.Excess {
		n := x.Wounds[i]
		if x.Shell.Expanded {
			x.Wounds[i] = n*4 - int(excess)
			x.Shell.Excess[i] = 0
		} else {
			x.Wounds[i] = (n + 3) / 4
			x.Shell.Excess[i] = uint8(x.Wounds[i]*4 - n)
		}
	}
}

func (x *stead) validShell() bool {
	if !x.surgeShell() {
		return x.Shell == (shellState{})
	}
	if x.Shell.Expanded && !x.warm() || x.Recover != 0 && !x.signalTower() || x.Reinforced != 0 && (x.warm() || x.Wounds[0] == 0 || x.Wounds[1] == 0) {
		return false
	}
	for i, e := range x.Shell.Excess {
		if e > 3 || e != 0 && (x.Wounds[i] <= 0 || x.Shell.Expanded) {
			return false
		}
		if x.warm() && !x.Shell.Expanded && x.Wounds[i] > x.hullLayers()[i]/4 {
			return false
		}
	}
	return true
}

// The hour at least one hour away is chosen before sampling the jitter.
// Persist the resulting second. No reads or restarts reroll a timer.
func fieldDeadline(now int64, hour, jitter int) int64 {
	next := now - now%86400 + int64(hour)*3600
	for next < now+3600 {
		next += 86400
	}
	return next + int64(jitter)
}

func (x *stead) reinforceField(now int64) {
	x.Reinforced = fieldDeadline(now, x.Timer, rand.IntN(3601)-1800)
	if x.signalTower() {
		x.Recover = x.Reinforced + radioRepair
	}
	x.Retirement = 0
	x.powerOff(now)
}

func (x *stead) fieldReason(now int64) string {
	switch {
	case !x.fieldService():
		return "此设施不接受外部维修"
	case x.Reinforced > now:
		return "强化防护期间无法维修"
	case !x.built(now) || x.shielded(now):
		return "当前阶段不接受外部维修"
	}
	return ""
}

func (x *stead) restoreField(now int64, band, amount int) (int, bool) {
	if x.fieldReason(now) != "" || band < shieldBand || band > frameBand || amount <= 0 {
		return 0, false
	}
	n := min(x.Wounds[band], amount)
	if n <= 0 {
		return 0, false
	}
	x.Wounds[band] -= n
	if band < frameBand && x.Wounds[band] == 0 {
		x.Shell.Excess[band] = 0
		// Only a *post-reinforcement* completion restores the other pools.
		// Services remain offline. Restarting is a separate fuel commitment.
		if x.Reinforced != 0 {
			x.Wounds = [3]int{}
			x.Shell.Excess = [2]uint8{}
			x.Reinforced = 0
			return n, true
		}
	}
	return n, false
}

func (z *sector) fieldActor(e *Entity) *yardActor {
	if e == nil || e.Kind != "habitat" || (e.Variant != 5348 && e.Variant != relayItem) || z.objects[e.ID] != e {
		return nil
	}
	id, err := strconv.ParseInt(strings.TrimPrefix(e.ID, "yard-"), 16, 64)
	if a := z.posts[id]; err == nil && a != nil && &a.Entity == e {
		return a
	}
	return nil
}

func (p *pilot) fieldProjection(e *Entity, x *stead, a *article) aidProjection {
	band, key := relayBand(a.Role)
	if band < 0 || key == "" {
		return aidProjection{}
	}
	v := aidProjection{Range: p.relayScale(e, a)}
	if v.Range > 0 {
		v.Delivered = adjusted(int(a.factor(key)), p.transferScale(a)*v.Range)
		v.Applied = min(v.Delivered, x.Wounds[band])
	}
	return v
}

// Read, check and (on the application frame) repair under one ledger
// lock. A repaired, removed, reinforced or replaced target cannot consume
// another pilot's pulse. Ship and structure health are different units.
func (z *sector) fieldCycle(p *pilot, a *article, r *systemRun, apply bool) (*aidProjection, string) {
	e := z.objects[r.Target]
	post := z.fieldActor(e)
	if post == nil || r.source != nil && r.source != e || !z.hasFix(p, e) || p.masked() || p.Action == "spool" {
		return nil, "请先稳定锁定目标建筑"
	}
	if r.risk != "" || !p.Safety.permits("") {
		return nil, "请重新确认建筑支援许可"
	}
	band, _ := relayBand(a.Role)
	if band < 0 {
		return nil, "建筑不能接收舰船电容"
	}
	h, now := &z.world.hub, z.world.now()
	h.Lock()
	defer h.Unlock()
	x := h.yard(post.id, now)
	if x == nil || x.Item != e.Variant || x.Realm != z.realm() || x.Way != z.info.Orbit {
		return nil, "建筑已离场"
	}
	if why := x.fieldReason(now); why != "" {
		return nil, why
	}
	est := p.fieldProjection(e, x, a)
	if est.Range <= 0 {
		return &est, "建筑超出后勤设备作用范围"
	}
	if est.Applied <= 0 {
		return &est, "建筑对应防护层完好"
	}
	r.source = e
	if apply {
		if z.deliverFieldAid(p, &p.ship, e, x, band, est.Applied, now) {
			r.Repeat = false
		}
	}
	return &est, ""
}

// Caller owns the ledger lock and has checked the published target.
// A complete layer stops repeat orders even if the service reset left
// a different layer full at the same instant.
func (z *sector) deliverFieldAid(p *pilot, src, e *Entity, x *stead, band, amount int, now int64) bool {
	y := x.clone()
	actual, rearmed := y.restoreField(now, band, amount)
	if actual <= 0 {
		return true
	}
	z.world.hub.publishYard(y)
	z.syncPost(y, now)
	z.repairEffect(src, e, band, actual)
	p.progress("assist", 1)
	p.fresh, z.fresh = true, true
	if rearmed {
		z.announce(y.Title + " 已全层恢复，管理者可重新上线服务")
	}
	return y.Wounds[band] == 0
}

func droneBand(v *article) int {
	switch v.Role {
	case "aegis":
		return shieldBand
	case "patch":
		return armorBand
	case "hull":
		return frameBand
	}
	return -1
}

// The drone flight controller and the small shield projector each test
// their own distance at application. Both require an enduring target lock.
func (z *sector) smallFieldAid(p *pilot, src, e *Entity, band, amount int) (bool, string) {
	post := z.fieldActor(e)
	if post == nil || !z.hasFix(p, e) || p.masked() || p.Action == "spool" {
		return false, "请先锁定建筑"
	}
	if band < 0 || band > frameBand {
		return false, "请选择维修无人机"
	}
	h, now := &z.world.hub, z.world.now()
	h.Lock()
	defer h.Unlock()
	x := h.yard(post.id, now)
	if x == nil || x.Item != e.Variant || x.Realm != z.realm() || x.Way != z.info.Orbit {
		return false, "建筑已离场"
	}
	if why := x.fieldReason(now); why != "" {
		return false, why
	}
	if x.Wounds[band] <= 0 {
		return true, "建筑对应防护层完好"
	}
	if src == nil {
		return false, ""
	}
	if amount <= 0 {
		return false, "维修设备无输出"
	}
	return z.deliverFieldAid(p, src, e, x, band, amount, now), ""
}

type repairSurvey struct {
	Revision int64           `json:"revision"`
	Locked   bool            `json:"locked,omitempty"`
	Aid      int             `json:"aid,omitempty"`
	Team     []systemReadout `json:"team,omitempty"`
}

// Use the active hull and measured range even for planning, but a plan
// never spins up an emitter. Local readings and cycle checks share units.
func (x *stead) repairSurvey(p *pilot) *repairSurvey {
	if !x.fieldService() {
		return nil
	}
	r := &repairSurvey{Revision: int64(p.Equipment.Order)}
	z := p.grid
	if z == nil || p.inCapsule() {
		return r
	}
	e := z.objects[postID(x.ID)]
	local := z.fieldActor(e) != nil && !p.Docked
	if local {
		r.Locked = z.hasFix(p, e)
	}
	if p.stats.Abilities&(1<<3) != 0 {
		r.Aid = adjusted(p.stats.Link, p.pulseFactor(52))
	}
	for slot, id := range p.Equipment.Instruments[p.Active] {
		if id == 0 {
			continue
		}
		a := mounted(id)
		if a == nil || a.Flight == nil || !(a.Role == "shieldRelay" || a.Role == "armorRelay" || a.Role == "hullRelay") {
			continue
		}
		row := p.systemPrice(slot, id, a)
		if id > 0 && local {
			est := p.fieldProjection(e, x, a)
			row.Service = &est
		}
		r.Team = append(r.Team, row)
	}
	return r
}
