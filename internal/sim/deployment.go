package sim

import (
	"fmt"
	"math"
)

type fieldPermit struct {
	Station bool   `json:"station,omitempty"`
	Wait    int64  `json:"wait"`
	Life    int64  `json:"life"`
	Gate    int    `json:"gate"`
	Gap     int    `json:"gap"`
	Spent   bool   `json:"spent"`
	Sensor  int    `json:"sensor"`
	Text    string `json:"text"`
}

func (t *workTx) setMooring(x *stead) string {
	p, z, v := t.p, t.z, t.item
	rules := v.Placement
	if rules == nil || rules.Life == 0 && !x.isDen() {
		return "此型号已经退役，仅限收藏交易"
	}
	if p.Docked || t.local >= 0 {
		return "请从货舱在太空中部署个人设施"
	}
	if v.n("wild") != 0 && z.info.Security > 0 || v.Stats["limit"] > 0 && z.info.Security > v.Stats["limit"] {
		return "该设施不允许在此安全等级部署"
	}
	x.Way = z.info.Orbit
	x.Pad = [3]float64{t.z.clamp(p.ship.X + 1), p.ship.Y, p.ship.Z}
	x.MaxAge = t.now + rules.Life
	x.Planet = 0
	pos := Entity{X: x.Pad[0], Y: x.Pad[1], Z: x.Pad[2]}
	if farKind(x.Way) == mooringArc {
		if _, _, tower := arcBody(x.Way); !tower && min(p.position().length(), axis3{x.Pad[0], x.Pad[1], x.Pad[2]}.length()) < 75 {
			return "请驶离卫星采集信标至少 75 km"
		}
	}
	for _, e := range []*Entity{&z.port, &z.gate} {
		if (e.Kind == "station" || e.Kind == "gate") && (distance(&pos, e) < float64(rules.Gate) || distance(&p.ship, e) < float64(rules.Gate)) {
			return fmt.Sprintf("需要与空间站或星门间隔至少 %d km", rules.Gate)
		}
	}
	switch v.Role {
	case "depot":
		if sealedWay(z.info.Orbit) {
			return "请在死亡空间以外部署补给坞"
		}
		x.Policy = "private"
	case "leap":
		x.Policy = "public"
	case "veil":
		if farKind(x.Way) == aperture && math.Min(p.position().length(), axis3{x.Pad[0], x.Pad[1], x.Pad[2]}.length()) < 75 {
			return "请驶离虫洞至 75 km 以外"
		}
	case "proxy":
		return t.attachDen(x)
	case "pin":
		return t.pinPrism(x)
	case "vault", "log":
		x.Policy = "private"
		x.AutoLock = x.documented()
		x.addRecord(t.now, p.ID, "yardDeploy", 0, 0, x.Title)
		if z.info.Security > .7 {
			return "请到安等 0.7 及以下空间锚定保管柜"
		}
	case "flare", "quiet", "lens", "assay", "radio", "ear":
		if x.Realm >= SectorCount || z.info.Security >= .5 || sealedWay(x.Way) {
			return "仅限低安或零安常规空间"
		}
		if x.broadcast() {
			return t.postRange(x)
		}
		if v.Role == "flare" {
			party := false
			for _, id := range t.party {
				if id == p.ID {
					party = true
				}
			}
			if !party {
				return "引光信标需要在舰队中部署"
			}
		}
		if v.Role == "flare" && t.h.darkSignal(x, t.now) {
			return "当地干扰场阻止普通信标启动"
		}
	}
	return ""
}

func (h *clearingHouse) darkSignal(x *stead, now int64) bool {
	if x.Item == 5012 {
		return false
	}
	if d := h.radioStatus(x.Realm, now); d != nil && d.Jammer != 0 && d.Pending == 0 {
		return true
	}
	for _, q := range h.Yards {
		if q.Realm != x.Realm || q.ID == x.ID {
			continue
		}
		if q.model().Role == "quiet" && q.built(now) && q.Way == x.Way && q.dot().sub(x.dot()).length() <= 100 {
			return true
		}
	}
	return false
}
func (x *stead) traceRadius() int {
	r := max(120, int(x.rim()*1000))
	a := x.model()
	if x.citadelSize() != 0 {
		return a.n("radius")
	}
	if a.Placement != nil && a.Placement.Sensor > 0 && a.n("radius") > 0 {
		// Keep the signature/sensor ratio of the actual deployed variant.
		return max(1, a.n("radius")*12/a.Placement.Sensor)
	}
	return r
}
func (z *sector) behindCurtain(e *Entity, now int64) bool {
	if e.Kind == "depot" && product(e.Variant) != nil && product(e.Variant).Role == "veil" {
		return false
	}
	for _, a := range z.posts {
		if a.veilFrom != 0 && a.veilFrom <= now && a.veilTo > now && centerDistance(e, &a.Entity) <= 30 {
			return true
		}
	}
	return false
}
func (h *clearingHouse) covered(x *stead, now int64) bool {
	if x.model().Role == "veil" {
		return false
	}
	for _, a := range h.Yards {
		if a.Realm == x.Realm && a.Way == x.Way && a.model().Role == "veil" && a.built(now) && a.dot().sub(x.dot()).length() <= 30 {
			return true
		}
	}
	return false
}

const jumpPadSteps = 12000 / TickMS

// The initial bearing and the transponder are server state. No coordinate,
// direction, charge time or distance is read from the client.
type slingRun struct {
	ID   int64
	Axis axis3
}

func (t *workTx) startSling(x *stead) string {
	p, z, now := t.p, t.z, t.now
	if x == nil || x.model().Role != "leap" || !x.built(now) || !x.inRange(z, p, 5) {
		return "请进入已启动转接台的 5 km 服务范围"
	}
	if p.SlingMS > 0 || p.foldHeld() || p.launchMass() >= 1000000000 || p.practice != nil || p.run != nil || p.launch != nil || p.GateWait > 0 || p.Law.pending(now) && z.info.Security >= .5 {
		return "受牵制、交接中、计时航程或质量过大，无法接入"
	}
	axis := p.face.turned(axis3{}).vector()
	end := p.position().add(axis.mul(100))
	if !z.inside(end.x, end.y, end.z) {
		return "预计落点超出当前航区，请调整舰首方向"
	}
	q := t.q
	q.Label = "沿舰首转接 · 100 km"
	q.Wait = 12
	q.Scale = x.Rev
	q.Warning = "启动后将锁定当时的舰首方向，持续加速 12 秒。转接台损毁或舰船被牵制时中断。"
	t.apply = func(_ *holding) {
		p.course("cruise", "")
		p.courseAxis = axis
		p.throttle = 100
		p.SlingMS = 12000
		p.sling = slingRun{x.ID, axis}
		p.fresh = true
		z.syncPost(x, now)
	}
	return ""
}
func (p *pilot) endSling() { p.SlingMS = 0; p.sling = slingRun{}; p.fresh = true }
func (z *sector) advanceSling(p *pilot, m envelope) {
	u := p.sling
	post := z.posts[u.ID]
	if post == nil || post.disabled || post.Variant != 5020 || p.foldHeld() || p.launchMass() >= 1000000000 {
		p.endSling()
		p.notice("转接中止 · 舰船或信标状态发生变化")
		return
	}
	p.thrust(m, u.Axis.mul(m.limit))
	p.SlingMS -= TickMS
	if p.SlingMS > 0 {
		return
	}
	p.endSling()
	dst := p.position().add(u.Axis.mul(100))
	if !z.inside(dst.x, dst.y, dst.z) {
		p.notice("落点超出航区 · 转接中止")
		return
	}
	if _, hit := p.flightSpace().checkedFix(dst); hit {
		p.notice("落点净空不足 · 转接中止")
		return
	}
	p.ship.X, p.ship.Y, p.ship.Z = dst.x, dst.y, dst.z
	z.fresh = true
	p.notice("转接完成 · 前移 100 km，继续沿原航向飞行")
}
