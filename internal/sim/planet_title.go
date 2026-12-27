package sim

import (
	"fmt"
	"slices"
)

// The registered owner, the current orbital operator, and the builder of
// each site can all be different. Only a signed claim conveys the surface.
type groundTitle struct {
	Owner   int64 `json:"owner,omitempty"`
	Claimed int64 `json:"claimed,omitempty"`
	Build   int   `json:"build,omitempty"`
	Port    int   `json:"port,omitempty"`
}

const (
	ownUse = iota
	leagueUse
	publicUse
)

var scopeText = [3]string{"本军团", "同盟", "公开"}

func (l *ledger) permittedBy(owner int64, visitor *charter, scope int) bool {
	if owner == 0 || scope == publicUse {
		return true
	}
	if visitor == nil {
		return false
	}
	if visitor.ID == owner {
		return true
	}
	host := l.Network.Charters[owner]
	return scope == leagueUse && host != nil && host.Alliance > 0 && host.Alliance == visitor.Alliance
}
func (l *ledger) canSettle(d *planetDistrict, g *charter) bool {
	return d == nil || l.permittedBy(d.Owner, g, d.Build)
}
func (l *ledger) canBerth(d *planetDistrict, g *charter) bool {
	return d == nil || l.permittedBy(d.Owner, g, d.Port)
}

// Three landing strips are geography. If all are occupied a new orbital
// controller can construct a separate station on a shared strip. Until
// the transfer its production and staff have no access to the other lots.
type annexStation struct {
	Area    int             `json:"area"`
	Station *landingStation `json:"station"`
	Works   *surfaceWorks   `json:"works,omitempty"`
}

func (d *planetDistrict) count() int {
	if d == nil {
		return 3
	}
	return 3 + len(d.Annexes)
}
func (d *planetDistrict) lot(i int) (int, *landingStation, *surfaceWorks) {
	if d == nil || i < 0 || i >= d.count() {
		return i, nil, nil
	}
	if i < 3 {
		return i, d.Stations[i], d.Works[i]
	}
	a := d.Annexes[i-3]
	return a.Area, a.Station, a.Works
}
func (d *planetDistrict) modify(i int, s *landingStation, m *surfaceWorks) {
	if i < 3 {
		d.Stations[i], d.Works[i] = s, m
		return
	}
	d.Annexes = slices.Clone(d.Annexes)
	d.Annexes[i-3].Station, d.Annexes[i-3].Works = s, m
}
func (d *planetDistrict) tiedTo(x *stead) bool {
	if x == nil || d == nil {
		return false
	}
	for i := range d.count() {
		_, s, _ := d.lot(i)
		if s.qualifies(x) {
			return true
		}
	}
	return false
}
func (s *landingStation) qualifies(x *stead) bool {
	return s != nil && x != nil && s.Anchor == x.ID && s.Corporation == x.Corporation && !s.InTrust && !s.Former
}
func (d *planetDistrict) sharedStrip(x *stead, g *charter) bool {
	return d != nil && x != nil && g != nil && x.Corporation == g.ID && d.Owner != g.ID &&
		!slices.Contains(d.Stations[:], nil) && !d.tiedTo(x)
}

// A change of operator during an occupation invalidates the former
// registration even if the same charter later buys back the same office.
func (h *clearingHouse) detachClaims(x *stead) {
	if x.model().Branch != "orbit" {
		return
	}
	old := h.district(x.Realm, x.Planet)
	if old == nil || !old.tiedTo(x) {
		return
	}
	d := *old
	d.Annexes = slices.Clone(old.Annexes)
	for i := range old.count() {
		_, s, _ := old.lot(i)
		if !s.qualifies(x) {
			continue
		}
		u := *s
		u.Former = true
		if i < 3 {
			d.Stations[i] = &u
		} else {
			d.Annexes[i-3].Station = &u
		}
	}
	h.publishDistrict(&d)
}

func (t *workTx) districtRank(g *charter, realm int) string {
	switch {
	case g == nil || g.Members[t.p.ID] < 2:
		return "请由团长或执行官办理"
	case t.z.realm() != realm || farKind(t.z.info.Orbit) == abyss:
		return "请先回到行星所在星系"
	}
	return ""
}
func (h *clearingHouse) otherSovereign(g *charter, realm int) bool {
	f := h.Network.Frontier[realm]
	if f == nil || f.Owner == 0 {
		return false
	}
	return !h.permittedBy(f.Owner, g, leagueUse)
}

type districtReport struct {
	groundTitle
	Name        string       `json:"name,omitempty"`
	Member      bool         `json:"member,omitempty"`
	Manager     bool         `json:"manager,omitempty"`
	BuildOK     bool         `json:"buildOK"`
	BerthOK     bool         `json:"berthOK"`
	Annex       bool         `json:"annex,omitempty"`
	Control     bool         `json:"control"`
	Established bool         `json:"established"`
	Productive  bool         `json:"productive"`
	Flag        int64        `json:"flag,omitempty"`
	Block       string       `json:"block,omitempty"`
	Sites       int          `json:"sites"`
	Lines       int          `json:"lines"`
	Estates     []estateInfo `json:"estates,omitempty"`
}

func (t *workTx) titleRead(d *planetDistrict, x *stead, realm, planet int) districtReport {
	h := t.h
	g := h.Network.member(t.p.ID)
	o := districtReport{BuildOK: h.canSettle(d, g), BerthOK: h.canBerth(d, g), Annex: d.sharedStrip(x, g)}
	if d != nil {
		o.groundTitle = d.groundTitle
		if a := h.Network.Charters[d.Owner]; a != nil {
			o.Name = a.Name
			o.Member = g != nil && g.ID == d.Owner
			o.Manager = o.Member && t.districtRank(g, realm) == ""
		}
		if o.Member {
			o.Estates = d.indexEstates()
		}
	}
	o.Control = g != nil && groundLink(x, t.now) && x.Corporation == g.ID
	b, _ := bodyAt(realm, planet)
	if d != nil {
		for i := range d.count() {
			area, s, m := d.lot(i)
			if s == nil {
				continue
			}
			o.Sites++
			if m != nil {
				o.Lines++
			}
			if !o.Control || !s.qualifies(x) || s.Ready > t.now {
				continue
			}
			o.Established = true
			if o.Productive || m == nil {
				continue
			}
			pad := siteGrid(airChart(b).Sites[area])
			if v := m.settle(m.spec(realm, planet, pad), t.now); v.First > 0 && v.Made > 0 {
				o.Productive = true
				o.Flag = s.ID
			}
		}
	}
	switch {
	case h.SurveySchool || schoolSpace(realm) || !stationWorld(realm, planet):
		o.Block = "这里不办理行星申领"
	case o.Member:
		o.Block = "本军团已持有行星所有权"
	case t.districtRank(g, realm) != "":
		o.Block = t.districtRank(g, realm)
	case g.Founded+anchorWeek > t.now:
		o.Block = "军团须成立满七天"
	case h.otherSovereign(g, realm):
		o.Block = "该星系由其他阵营持有主权"
	case !o.Control:
		o.Block = "先控制该行星唯一的在线海关或吊港"
	case !o.Established:
		o.Block = "控制轨道后，部署本军团登陆站并等待通航"
	case !o.Productive:
		o.Block = "在本次建成的登陆站生产至少一件成品"
	}
	return o
}

func (t *workTx) titleOrder() string {
	h, p, r, q := t.h, t.p, t.req, t.q
	realm, planet := r.Sector, r.Planet
	if h.SurveySchool || schoolSpace(realm) || !stationWorld(realm, planet) {
		return "这里不办理行星申领"
	}
	old := h.district(realm, planet)
	if old == nil {
		return "请先建站并投产"
	}
	if old.Revision >= 1<<30 {
		return "行星登记已满"
	}
	d := *old
	g := h.Network.member(p.ID)
	if why := t.districtRank(g, realm); why != "" {
		return why
	}
	q.Scale, q.Service = d.Revision, g.ID
	name := outerName(realm, planet)
	if r.Action == "planetPolicy" {
		if g.ID != d.Owner || r.Ticket != d.Claimed {
			return "仅现任行星所有军团可管理许可"
		}
		if r.Slot < ownUse || r.Slot > publicUse || r.Node < ownUse || r.Node > publicUse {
			return "请选择有效的访问范围"
		}
		if d.Build == r.Slot && d.Port == r.Node {
			return "许可范围没有变化"
		}
		d.Build, d.Port = r.Slot, r.Node
		q.Label = fmt.Sprintf("行星许可 · %s · 新建站 %s · 公共港 %s", name, scopeText[d.Build], scopeText[d.Port])
		q.Warning = "新建站包括军团登陆站和个人指挥中心。更改立即生效，不限制野外勘察和迫降。"
		t.apply = func(_ *holding) {
			h.publishDistrict(&d)
			g.note(t.now, p.sector, p.ship.Name+" · "+q.Label, 0)
		}
		return ""
	}
	x := h.planetAnchor(realm, planet)
	status := t.titleRead(&d, x, realm, planet)
	if status.Block != "" {
		return status.Block
	}
	if x == nil || x.ID != r.Ticket || status.Flag == 0 {
		return "轨道控制或投产证明已变化"
	}
	return t.takeDistrict(d, g, status)
}
