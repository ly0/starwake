package sim

import (
	"fmt"
	"math"
)

// Bind the firing solution to the installation, not a name, a marker or
// its mutable hit points. Supply, fittings and other volleys can change
// the yard revision while the projector is charging.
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

// Only sent to the pilot inspecting their own projector. Exact health
// belongs to a completed lock. The per-second limit isn't a reservation.
type siegeReading struct {
	Banner string `json:"banner,omitempty"`
	Rate   int    `json:"rate"`
	Layer  string `json:"layer,omitempty"`
	Left   int    `json:"left,omitempty"`
}

const daystarTargets = "定向末日只接受旗舰、旗舰级货舰或已投运的敌方 XL 驻港城塞"

func (z *sector) daystarHull(e *Entity) bool {
	q := z.players[e.ID]
	return q != nil && e == &q.ship && (capital(q.Active) || freighter(q.Active))
}

// Called with the grid and exchange locked. The same check gates the
// inspection, ignition and the actual impact, even between grid refreshes.
func (z *sector) daystarPost(h *clearingHouse, p *pilot, e *Entity, now int64) (*stead, string) {
	a := z.postFor(e.ID)
	if a == nil || &a.Entity != e || z.objects[e.ID] != e || e.Kind != "habitat" {
		return nil, daystarTargets
	}
	x := h.Yards[a.id]
	if x == nil || !x.xlCitadel() {
		return nil, daystarTargets
	}
	if x.ID != a.id || x.Realm != z.realm() || x.Way != z.info.Orbit || x.Item != e.Variant ||
		x.Owner != e.Principal || x.Pad != [3]float64{e.X, e.Y, e.Z} || x.installedFace() != e.Face {
		return nil, "城塞或归属已变更，请重新确认"
	}
	if !x.built(now) {
		return nil, "城塞尚未投运或已撤收"
	}
	if x.shielded(now) || e.Immortal || h.titled(x) {
		return nil, "城塞处于强化或保护中"
	}
	g, owner := h.Network.member(p.ID), h.Network.Charters[x.Corporation]
	if x.Corporation != 0 && owner == nil {
		return nil, "无法确认城塞所属军团"
	}
	if x.Owner == p.ID || g != nil && g.ID == x.Corporation {
		return nil, "不能对自己或本军团的城塞使用定向末日"
	}
	if g != nil && owner != nil && g.Alliance != 0 && g.Alliance == owner.Alliance {
		return nil, "不能对同盟城塞使用定向末日"
	}
	return x, ""
}

func (z *sector) readDaystar(p *pilot, e *Entity, locked bool, now int64) (*siegeReading, string) {
	if z.daystarHull(e) {
		return nil, ""
	}
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	x, why := z.daystarPost(h, p, e, now)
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

func (z *sector) aimDaystar(p *pilot, e *Entity, r *systemRun) string {
	if !z.hasFix(p, e) {
		return "定向末日需要持续锁定目标"
	}
	now := z.world.now()
	if !z.daystarHull(e) {
		h := &z.world.hub
		h.Lock()
		defer h.Unlock()
		x, why := z.daystarPost(h, p, e, now)
		if why != "" {
			return why
		}
		fix := x.siegeLock()
		r.siege = &fix
	}
	if risk := z.liability(p, e, now); risk == forbidden || risk != r.risk || !p.Safety.permits(risk) {
		return "该目标的交战授权不足"
	}
	r.source = e
	return ""
}

// The release and the debit against the shared cap form one transaction.
// No one can sell the yard or change its allegiance after authorization
// but before the ordinary reinforcement / asset safety checks.
func (z *sector) strikeCitadel(p *pilot, a *article, r *systemRun, now int64) {
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	e := r.source
	x, why := z.daystarPost(h, p, e, now)
	if why != "" {
		p.notice("定向末日中断 · " + why)
		return
	}
	if x.siegeLock() != *r.siege || !z.commitAuthorized(p, e, now, r.risk) {
		p.notice("定向末日中断 · 城塞或交战授权已改变")
		return
	}

	z.discharge(p, a, r)
	n, scale := z.capitalYield(p, a, e)
	old := z.salvo
	defer func() { z.salvo = old }()
	p.Combat.Applied, p.Combat.Last, p.Combat.At = int(math.Round(scale*100)), 0, z.world.frame
	z.salvo = fireSolution{unit: a.ID, pilot: p.ID, to: e.ID, phase: flowDrive, base: n, efficiency: p.Combat.Applied, frame: z.world.frame - min(z.world.frame, uint64(a.windup()))}
	z.applyPostDamage(h, h.yard(x.ID, now), now, p, e, n, &p.ship, "nova")
	if p.Combat.Last == 0 {
		p.notice(e.Name + " · 本秒承伤已达上限")
	} else {
		p.notice(fmt.Sprintf("%s · %s 实际承伤 %d", a.Name, e.Name, p.Combat.Last))
	}
	p.fresh = true
}
