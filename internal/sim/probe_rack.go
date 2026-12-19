package sim

import "math"

// The manifest is the sole ownership ledger. An occupied tube and a probe
// in flight are two mutually exclusive reservations against it. Keeping the
// return volume open guarantees a recall even after mining or taking loot.
// Camera movement, polls, failed quotes and losing a connection mint nothing.
type probeFeed struct {
	Hull   int   `json:"hull"`
	Unit   int   `json:"unit"`
	Item   int   `json:"item"`
	Count  int   `json:"count"`
	Ready  int64 `json:"readyMs,omitempty"`
	Next   int64 `json:"nextMs,omitempty"`
	Manual bool  `json:"manual,omitempty"`
}

type probeMeter struct {
	probeFeed
	TimeMS   int64         `json:"timeMs"`
	Free     stockpile     `json:"free,omitempty"`
	Deployed int           `json:"out"`
	Queued   int           `json:"queued,omitempty"`
	Rise     int64         `json:"launchMs,omitempty"`
	Move     int64         `json:"moveMs,omitempty"`
	Arrive   int64         `json:"arriveMs,omitempty"`
	At       []probeVector `json:"transit,omitempty"`
	Cases    int           `json:"cases,omitempty"`
}
type probeVector struct {
	From   [3]float64 `json:"from"`
	To     [3]float64 `json:"to"`
	Travel int64      `json:"travel"`
}

func probeType(a *article) bool { return a != nil && (a.Role == "probe" || a.Role == "tracker") }
func fitsTube(unit, a *article) bool {
	return unit != nil && probeType(a) && (unit.Role == "deep" || unit.Role == "scanner" && a.Role == "probe") && unit.n("probeBay") >= a.Volume
}
func (p *pilot) fitsFeed(m probeFeed) bool {
	if m == (probeFeed{}) {
		return true
	}
	u := p.antenna()
	if u == nil || u.ID != m.Unit || p.Active != m.Hull || m.Count < 0 || m.Count > p.Load[m.Item] || m.Ready < 0 || m.Ready > 1<<52 || m.Next < 0 || m.Next > 1<<52 {
		return false
	}
	if m.Count == 0 {
		return m.Item == 0 && m.Ready == 0
	}
	a := product(m.Item)
	return fitsTube(u, a) && m.Count <= u.n("probeBay")/a.Volume && p.unmet(a.Need) == ""
}
func (p *pilot) resetTube() {
	if p.feed.Unit != 0 && !p.fitsFeed(p.feed) {
		p.feed = probeFeed{}
		p.survey = nil
	}
}
func (p *pilot) mountedFeed(u *article) probeFeed {
	if p.feed.Unit == u.ID && p.feed.Hull == p.Active {
		return p.feed
	}
	return probeFeed{Hull: p.Active, Unit: u.ID}
}
func (p *pilot) primeTube() {
	u := p.antenna()
	if u == nil || p.survey != nil || p.feed.Count != 0 || p.feed.Manual {
		return
	}
	if a, n := p.pickProbe(0, ""); a != nil && n >= 4 {
		m := p.mountedFeed(u)
		m.Item, m.Count, m.Ready = a.ID, n, 0
		p.feed = m
	}
}
func (p *pilot) flying(id int) int {
	if v := p.survey; v != nil && v.Probe == id && !v.Queued {
		return v.Count
	}
	return 0
}
func (p *pilot) reserved(id int) int {
	n := p.flying(id)
	if p.feed.Item == id {
		n += p.feed.Count
	}
	return n
}
func (p *pilot) reservedTubes() stockpile {
	var reserved stockpile
	if m := p.feed; m.Count > 0 {
		reserved.add(m.Item, m.Count)
	}
	if v := p.survey; v != nil && !v.Queued {
		reserved.add(v.Probe, v.Count)
	}
	return reserved
}
func (p *pilot) checkMagazine(c Command, ms int64) string {
	u := p.antenna()
	if u == nil {
		return "请先在高槽上线探针发射器"
	}
	if p.receiving() || p.crossing() || p.Action == "slip" || farKind(p.grid.info.Orbit) == abyss {
		return "当前无法调整探针装填"
	}
	m := p.mountedFeed(u)
	if c.Mode == "autoProbes" {
		if c.Value != 0 && c.Value != 1 {
			return "请选择自动装填状态"
		}
		m.Manual = c.Value == 0
		p.feed = m
		return ""
	}
	if p.survey != nil && p.survey.Queued {
		return "请先取消待发阵列"
	}
	if !p.Docked && max(m.Ready, m.Next) > ms {
		return "发射器仍在装填或复位"
	}
	if c.Mode == "unloadProbes" {
		if m.Count == 0 {
			return "发射器内没有探针"
		}
		m.Item, m.Count, m.Ready = 0, 0, 0
		p.feed = m
		return ""
	}
	r := c.Work
	if r == nil {
		return "请选择探针和装填数量"
	}
	a := product(r.Node)
	if !fitsTube(u, a) {
		return "该型号与发射器不兼容"
	}
	if why := p.unmet(a.Need); why != "" {
		return a.Name + " · " + why
	}
	if r.Count < 1 || r.Count > u.n("probeBay")/a.Volume {
		return "装填数量超过发射器容量"
	}
	if p.Load[a.ID]-p.flying(a.ID) < r.Count {
		return "可装填的同型探针不足，需先收回在外探针"
	}
	if m.Count == r.Count && m.Item == a.ID {
		return "已按该数量装填"
	}
	m.Item, m.Count, m.Ready = a.ID, r.Count, 0
	if !p.Docked {
		m.Ready = ms + int64(u.n("reloadMs"))
	}
	p.feed = m
	return ""
}
func (p *pilot) probeStatus(ms int64) *probeMeter {
	u := p.antenna()
	if u == nil {
		return nil
	}
	m := &probeMeter{TimeMS: ms, probeFeed: p.mountedFeed(u), Cases: p.sleeves.stowed(p.Load)}
	if m.Next <= ms {
		m.Next = 0
	}
	if m.Ready <= ms {
		m.Ready = 0
	}
	for id, n := range p.Load {
		if probeType(product(id)) {
			m.Free.add(id, n-p.reserved(id))
		}
	}
	if v := p.survey; v != nil {
		if v.Queued {
			m.Queued = v.Count
		} else {
			m.Deployed = v.Count
		}
		m.Rise, m.Move, m.Arrive = v.Rise, v.Move, v.Arrive
		if ms < v.Arrive {
			for i := 0; i < v.Count; i++ {
				a, b := v.Stops[i], v.element(i).at
				m.At = append(m.At, probeVector{[3]float64{a.x, a.y, a.z}, [3]float64{b.x, b.y, b.z}, v.Leg[i]})
			}
		}
	}
	return m
}

// Only a launch consumes the loaded stack. Repositioning a deployed array
// must preserve its original lifetime and cannot draw from a fresh stack.
func (p *pilot) advanceTubes(ms int64) {
	v := p.survey
	if v == nil {
		return
	}
	if v.Realm != p.grid.realm() || p.Docked || v.Until*1000 <= ms {
		p.survey = nil
		return
	}
	if !v.Queued || ms < v.Rise {
		return
	}
	m, u := p.feed, p.antenna()
	if p.masked() || p.crossing() || p.Action == "slip" || p.grid.behindCurtain(&p.ship, ms/1000) ||
		u == nil || u.ID != m.Unit || m.Hull != p.Active || m.Item != v.Probe || m.Count < v.Count || m.Count > p.Load[m.Item] || max(m.Next, m.Ready) > ms {
		p.survey = nil
		p.notice("发射中止 · 探针留在装填舱")
		return
	}
	v.Queued = false
	m.Next = v.Rise + int64(u.n("launchMs"))
	m.Count -= v.Count
	m.Ready = 0
	if m.Count == 0 {
		m.Item = 0
		if !m.Manual {
			if n := min(8, p.Load[v.Probe]-v.Count); n > 0 {
				m.Item, m.Count, m.Ready = v.Probe, n, v.Rise+int64(u.n("reloadMs"))
			}
		}
	}
	p.feed = m
}

// The destination is a control point in thousandths of an AU. The source
// is the ship or that probe's actual previous position. Flight times differ
// for every element. A result can only arrive after the slowest one.
func (v *surveyFlight) position(i int, ms int64) axis3 {
	if ms <= v.Move && v.Leg[i] > 0 {
		return v.Stops[i]
	}
	to := v.element(i).at
	if v.Leg[i] == 0 || ms >= v.Move+v.Leg[i] {
		return to
	}
	ratio := float64(ms-v.Move) / float64(v.Leg[i])
	return v.Stops[i].add(to.sub(v.Stops[i]).mul(ratio))
}
func (p *pilot) prepareFlight(v *surveyFlight, ms int64, listen bool) string {
	old, u, a := p.survey, p.antenna(), product(v.Probe)
	if !fitsTube(u, a) {
		return "需要适配的探针发射器"
	}
	m := p.mountedFeed(u)
	fresh := old == nil || old.Probe != v.Probe
	if old != nil && !listen {
		return "已有在外阵列，请先收回"
	}
	if fresh {
		// One click may order a type change. Geometry and inventory have already
		// been checked. Do not recall the old probes on a rejected request.
		if p.masked() {
			return "请先显形再发射"
		}
		if m.Item != v.Probe || m.Count < v.Count {
			m.Item, m.Count, m.Ready = v.Probe, v.Count, max(ms, m.Next, m.Ready)+int64(u.n("reloadMs"))
		}
		v.Rise = max(ms, m.Ready, m.Next)
		v.Move = v.Rise + int64(u.n("launchMs"))
		v.Until = (v.Rise + int64(a.n("flightMs"))) / 1000
		v.Queued = true
	} else {
		if old.Queued {
			return "探针正在装填，收回可取消本次发射"
		}
		v.Until, v.Rise, v.Move = old.Until, old.Rise, max(ms, m.Next)
	}
	source := p.grid.chartPosition(&p.ship).mul(1000 / kmAU)
	v.Arrive = v.Move
	for i := 0; i < v.Count; i++ {
		if fresh {
			v.Stops[i] = source
		} else {
			v.Stops[i] = old.position(i, ms)
		}
		gap := v.element(i).at.sub(v.Stops[i]).length()
		v.Leg[i] = int64(math.Ceil(gap / a.Stats["warpRate"]))
		v.Arrive = max(v.Arrive, v.Move+v.Leg[i])
	}
	if listen {
		v.Finish = (v.Arrive+999)/1000 + int64(v.Speed)
		if a.Role == "tracker" {
			v.SampleAt = v.Finish
		}
	}
	if v.Until <= max(v.Finish, (v.Arrive+999)/1000) {
		return "探针寿命不足，请收回后重新布阵"
	}
	p.feed, p.survey = m, v
	p.advanceTubes(ms)
	return ""
}
