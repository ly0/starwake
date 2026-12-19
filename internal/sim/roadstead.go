package sim

// Work performed in space uses only the pilot's physical hold. Always pick
// the closest eligible workshop; hostile mobile depots are never an option.
type roadsideService struct {
	Host    string `json:"host,omitempty"`
	ID      int64  `json:"id"`
	Title   string `json:"title"`
	Problem string `json:"blocked,omitempty"`
}

func (x *stead) offersFitting(h *clearingHouse, z *sector, p *pilot, now int64) bool {
	if !x.inRange(z, p, 2.5) || !x.built(now) || !x.warm() || x.Reinforced > now || x.Retirement != 0 {
		return false
	}
	if x.mobile() {
		return x.model().Role == "depot" && x.Owner == p.ID
	}
	return x.allows(h, p.ID) && (x.fixed() || x.has("dock", now))
}
func (p *pilot) fittingProblem(now int64) string {
	if p.runningSystems() || p.Law.Weapons > now || len(p.air) > 0 || p.winglets != nil || p.poweredTicks() > 0 || p.Fire != "" || p.regenDelay > 0 || p.Rack.Switches != (switchState{}) {
		return "请先脱离交战，关闭设备并召回无人机"
	}
	if p.survey != nil && p.survey.Until > now || p.intakes != (intakeTimers{}) || p.lattice != nil {
		return "请先收回探针并停止采集或分析"
	}
	return ""
}
func (t *workTx) nearestService() *roadsideService {
	if t.local >= 0 || t.p.Docked || t.z == nil {
		return nil
	}
	var nearest *stead
	gap := 0.
	for id, x := range t.h.Yards {
		if !x.inRange(t.z, t.p, 2.5) {
			continue
		}
		x = t.h.yard(id, t.now)
		if !x.offersFitting(t.h, t.z, t.p, t.now) {
			continue
		}
		if d := x.distance(t.z, t.p); nearest == nil || d < gap || d == gap && x.ID < nearest.ID {
			nearest = x
			gap = d
		}
	}
	var bay *pilot
	for _, q := range t.z.pilots {
		if t.p.getBay(q, t.party, t.now)&(3*yardFitBit) == 0 {
			continue
		}
		d := distance(&t.p.ship, &q.ship)
		if d > bridgeKM || nearest != nil && d >= gap || bay != nil && (d > gap || d == gap && q.ID >= bay.ID) {
			continue
		}
		gap = d
		bay = q
	}
	if bay != nil {
		return &roadsideService{ID: -bay.service.key, Host: bay.ID, Title: bay.ship.Name + " · 舰船维护舱", Problem: t.p.fittingProblem(t.now)}
	}
	if nearest == nil {
		return nil
	}
	return &roadsideService{ID: nearest.ID, Title: nearest.Title, Problem: t.p.fittingProblem(t.now)}
}
func (t *workTx) fieldWork(plan func() string) string {
	if t.local >= 0 {
		return plan()
	}
	b := t.view.Service
	if b == nil {
		return "请停靠空间站，或靠近自己的移动补给坞、获准整备的建筑至 2,500 m 内"
	}
	if b.Problem != "" {
		return b.Problem
	}
	if b.Host != "" {
		q := t.z.players[b.Host]
		if t.p.getBay(q, t.party, t.now)&(3*yardFitBit) == 0 || -q.service.key != b.ID || distance(&t.p.ship, &q.ship) > bridgeKM {
			return "维护舰已离开或关闭服务"
		}
		if why := plan(); why != "" {
			return why
		}
		t.q.Service = b.ID
		t.q.Host = b.Host
		return ""
	}
	x := t.h.Yards[b.ID]
	if x == nil || !x.offersFitting(t.h, t.z, t.p, t.now) {
		return "整备设施不可用"
	}
	if why := plan(); why != "" {
		return why
	}
	// Bind approval to the selected station as well as to the ship's revision.
	t.q.Service = x.ID
	t.q.Scale = x.Rev
	apply := t.apply
	t.apply = func(a *holding) {
		if apply != nil {
			apply(a)
		}
		if x.mobile() {
			y := x.clone()
			y.MaxAge = t.now + 30*86400
			t.h.publishYard(y)
		}
	}
	return ""
}
