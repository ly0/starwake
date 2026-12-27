package sim

import (
	"fmt"
	"slices"
)

type worksRead struct {
	// Public towers and haulways are visible from a ship. Quantities and
	// processing orders travel only to the corporation running this station.
	Built  bool          `json:"built"`
	Admin  bool          `json:"admin"`
	Hold   string        `json:"hold,omitempty"`
	Line   *surfaceWorks `json:"line,omitempty"`
	Flow   flowSpec      `json:"flow"`
	Point  surfacePoint  `json:"point"`
	Reason string        `json:"reason,omitempty"`
	Status string        `json:"status"`
}

func (t *workTx) workAuthority(s *landingStation, x *stead, realm int) string {
	if s == nil || s.Ready > t.now {
		return "请等待军团登陆站通航"
	}
	g := t.h.Network.member(t.p.ID)
	switch {
	case s.InTrust:
		return "当前站点由中立机构托管"
	case g == nil || g.ID != s.Corporation:
		return "仅运营军团可调度产线"
	case g.Members[t.p.ID] < 2:
		return "请由团长或执行官调度"
	case t.z.realm() != realm || farKind(t.z.info.Orbit) == abyss:
		return "请先返回该行星所在星系"
	case x == nil || !groundLink(x, t.now):
		return "需要在线的轨道海关或吊港"
	}
	return ""
}

func plannedSite(r workRequest, pad surfacePoint) surfacePoint {
	if r.Aim == "mine" && (surfacePoint{r.X, r.Y}).valid() {
		return surfacePoint{r.X, r.Y}
	}
	return pad
}
func (t *workTx) worksRead(r *districtRead, d *planetDistrict, x *stead, realm, planet, raw int) {
	r.Bond = t.a.bondAt(realm, planet)
	r.Costs, r.Watts, r.Names = bayPrice, bayWatt, bayName
	r.Step = shiftTick
	g := t.h.Network.member(t.p.ID)
	for i, s := range r.Stations {
		area, _, line := d.lot(i)
		point := siteGrid(r.Areas[area])
		site := plannedSite(t.req, point)
		w := worksRead{Hold: t.workAuthority(s, x, realm), Point: point}
		w.Admin = w.Hold == ""
		m := surfaceWorks{Raw: raw, Site: site, Levels: [bayCount]int{1, 1, 1, 1, 1}}
		if line != nil {
			w.Built = true
			if g == nil || g.ID != s.Corporation {
				w.Status = "军团产业区"
				r.Works[i] = w
				continue
			}
			m = *line
			w.Flow = m.spec(realm, planet, point)
			m = m.settle(w.Flow, t.now)
			w.Status = m.condition(w.Flow)
		} else {
			if !t.surveyRange(realm) {
				w.Status = "超出遥感范围"
				if w.Hold == "" {
					w.Hold = w.Status
				}
				r.Works[i] = w
				continue
			}
			w.Flow = m.spec(realm, planet, point)
			w.Status = "一期勘测"
			if w.Flow.Item == 0 {
				w.Reason = "请选用本地初级矿物"
			}
			m.Levels = [bayCount]int{}
		}
		w.Line = &m
		r.Works[i] = w
	}
}
func (t *workTx) plantOrder() string {
	h, r, q := t.h, t.req, t.q
	realm, planet, i := r.Sector, r.Planet, r.Slot
	if h.SurveySchool || !stationWorld(realm, planet) || i < 0 {
		return "请选择可开发的行星和站点"
	}
	prev := h.district(realm, planet)
	if prev == nil || i >= prev.count() {
		return "需要先建设军团登陆站"
	}
	d := *prev
	if d.Revision >= 1<<30 {
		return "该行星的设施登记已满"
	}
	area, s, line := d.lot(i)
	x := h.planetAnchor(realm, planet)
	if why := t.workAuthority(s, x, realm); why != "" {
		return why
	}
	if s.ID != r.Ticket || t.item == nil {
		return "站点或物资已变化，请重新核对"
	}
	b, _ := bodyAt(realm, planet)
	point := siteGrid(airChart(b).Sites[area])
	m := surfaceWorks{Raw: t.item.ID, Site: plannedSite(r, point), Last: t.now}
	if line != nil {
		m = *line
		m = m.settle(m.spec(realm, planet, point), t.now)
	} else if r.Action != "plantBuild" {
		return "请先铺设产线"
	}
	choices := landMaterials(realm, planet)
	if !slices.Contains(choices[:], m.Raw) || r.Action != "plantSend" && t.item.ID != m.Raw {
		return "需要与该站产线相符的本地原料"
	}
	if r.Aim == "mine" && !(surfacePoint{r.X, r.Y}).valid() {
		return "选址超出勘测图范围"
	}
	flow := m.spec(realm, planet, point)
	if flow.Item == 0 {
		return "没有匹配的初级加工工艺"
	}
	owner := h.Network.Charters[s.Corporation]
	q.Scale, q.Service = d.Revision, s.Corporation
	q.Label = fmt.Sprintf("%s · %c-0%d · ", outerName(realm, planet), 'A'+area, area+1)
	if i >= 3 {
		q.Label += fmt.Sprintf("分站 #%d · ", s.ID)
	}
	var shipment *colony
	t.apply = func(a *holding) {
		d.modify(i, s, &m)
		h.publishDistrict(&d)
		if shipment != nil {
			a.putOrbit(shipment)
		}
		owner.note(t.now, t.p.sector, t.p.ship.Name+" · "+q.Label, 0)
	}
	switch r.Action {
	case "plantBuild":
		label, cost := m.engineer(r.Mode, r.Node)
		if cost <= 0 {
			return "选择尚未铺设或仍可升级的设备"
		}
		if line == nil {
			cost += flow.Distance * 4
		}
		flow = m.spec(realm, planet, point)
		q.Charge = cost
		q.Label += label
		q.Warning = fmt.Sprintf("取料 %s，矿区 (%d, %d)，线路 %d km。设备和产出归%s，使用你的个人账户出资。", product(m.Raw).Name, m.Site[0], m.Site[1], flow.Distance, owner.Name)
		if flow.Power < flow.Watt {
			q.Warning += fmt.Sprintf(" 需电 %d MW，供电 %d MW，扩容前全线停机。", flow.Watt, flow.Power)
		}
		m.Last = t.now
	case "plantSwitch":
		if r.Mode != "run" && r.Mode != "pause" || m.Paused == (r.Mode == "pause") {
			return "生产状态已变更"
		}
		if r.Mode == "run" && flow.Power < flow.Watt {
			return "请先补足电力"
		}
		m.Paused = r.Mode == "pause"
		m.Last = t.now
		if m.Paused {
			q.Label += "全线暂停"
		} else {
			q.Label += "恢复生产"
		}
	case "plantSend":
		if r.Count < 1 || r.Count > m.Stock || t.item.ID != flow.Item {
			return "请核对成品种类和当前库存"
		}
		// A station's loading dock is a real planetary launch pad. Reuse
		// customs permissions, tax, storage ceilings and the operator's income.
		shipment = t.a.orbitCopy(realm, planet)
		pad := &installationPin{Kind: "pad", Store: stockpile{flow.Item: m.Stock}}
		task := *t
		task.req.Action = "piExport"
		if why := task.dispatch(shipment, pad); why != "" {
			return why
		}
		t.apply = task.apply
		q.Label = fmt.Sprintf("军团发运 · %s × %d", t.item.Name, r.Count)
		q.Warning = "从军团地面仓发往你的私人海关寄存，入轨后归你保管。"
		m.Stock = pad.Store[flow.Item]
		m.Sent += int64(r.Count)
	default:
		return "未知产业指令"
	}
	if !m.valid(realm, planet, point, s) {
		return "无法保存该生产计划"
	}
	return ""
}
