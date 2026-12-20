package sim

import (
	"encoding/json"
	"maps"
	"slices"
	"time"
)

func warTime(unix int64) string { return time.Unix(unix, 0).UTC().Format("01-02 15:04 UTC") }

type warReading struct {
	Phase     string `json:"phase"`
	Home      int    `json:"home"`
	Site      int64  `json:"site"`
	Factor    int    `json:"factor"`
	Score     int    `json:"score,omitempty"`
	Node      int64  `json:"node,omitempty"`
	Attack    int    `json:"attack,omitempty"`
	Guard     int    `json:"guard,omitempty"`
	Bias      int    `json:"bias,omitempty"` // signed basis points, positive = attacking coalition
	Unopposed int    `json:"unopposed,omitempty"`
	Defensive int    `json:"defensive,omitempty"`
	Recovery  int    `json:"recovery,omitempty"`
	Closing   int64  `json:"closing,omitempty"`
}

func (d *linkDisplay) showSides(v votes) {
	u := d.War
	d.Tuning, d.Active, d.Factions = v.warm, v.attack+v.guard, v.sides()
	u.Attack, u.Guard = v.attack, v.guard
	switch {
	case d.Factions == 2:
		d.Status = "攻守对峙"
	case u.Attack > 0:
		d.Status = "攻方接入"
		if u.Bias < 0 {
			d.Status = "清除守方控制"
		}
	case u.Guard > 0:
		d.Status = "守方接入"
		if u.Bias > 0 {
			d.Status = "收复中"
		}
	case d.Tuning > 0:
		d.Status = "正在校准"
	}
}
func (h *clearingHouse) battleLink(d *sectorWatch, s *siege, n *mandateNode, now int64) *linkDisplay {
	x := h.Yards[d.Hub]
	a := h.Network.Alliances[d.League]
	u := &warReading{Home: x.Realm, Site: d.Hub, Factor: d.factor(now, a.Seat.Realm == x.Realm+1)}
	q := &linkDisplay{Holding: a.Tag, War: u, Need: 10000}
	base, regen := tapBase, hubMend
	var p struggle
	switch {
	case n != nil:
		u.Node, u.Phase, u.Score, u.Factor = n.Ticket, "node", s.Score, s.Factor
		base, regen = nodeTicks, nodeMend
		q.Status = "节点回稳"
		p = n.Work
	case s != nil && s.At > 0:
		u.Phase, u.Score, u.Factor = "battle", s.Score, s.Factor
		q.Status, q.Done = "星座争夺", s.Score*100
		return q
	case s != nil && s.Muster > 0:
		u.Phase, u.Factor = "hardened", s.Factor
		q.Status, q.Until, q.Done = "中枢强化", s.Muster, 10000
		return q
	case s != nil:
		u.Factor = s.Factor
		u.Closing = s.Overtime
		u.Phase, q.Status = "assault", "中枢回稳"
		if now >= s.Overtime {
			u.Phase, q.Status = "overtime", "窗口延时"
		}
		p = s.Work
	case d.Secure > now:
		u.Phase, q.Status, q.Until = "secure", "守方胜出", d.Secure
		if d.Next.Mid != 0 {
			q.Until = d.Next.opens()
		}
		return q
	case !d.Clock.open(now):
		u.Phase, q.Status, q.Until = "closed", "等待防御窗口", d.Clock.opens()
		return q
	default:
		u.Phase, q.Status, u.Closing = "open", "防御窗口开放", d.Clock.closes()
	}
	limit := int64(base * u.Factor * regen)
	u.Bias = int((10000 * p.Balance) / limit)
	q.Done = max(u.Bias, -u.Bias)
	steps := func(num, den int64) int { return int((num + den - 1) / den) }
	u.Unopposed = steps(limit-p.Balance, int64(10*regen))
	left := p.Balance
	if n != nil {
		left += limit
	}
	u.Defensive = steps(left, int64(u.Factor*regen))
	u.Recovery = steps(left, int64(base*u.Factor))
	q.showSides(p.seen)
	return q
}

type nodeRow struct {
	ID   int64        `json:"id"`
	Star int          `json:"star"`
	Way  int          `json:"way"`
	Key  string       `json:"key"`
	Code string       `json:"code"`
	Born int64        `json:"born"`
	Link *linkDisplay `json:"link"`
}
type warRow struct {
	Title     string       `json:"title"`
	Way       int          `json:"way"`
	Key       string       `json:"key"`
	Group     int          `json:"group"`
	Tag       string       `json:"tag"`
	Defending bool         `json:"defending,omitempty"`
	Start     int64        `json:"start,omitempty"`
	Muster    int64        `json:"muster,omitempty"`
	Won       int          `json:"won,omitempty"`
	Lost      int          `json:"lost,omitempty"`
	Link      *linkDisplay `json:"link"`
	Nodes     []nodeRow    `json:"nodes,omitempty"`
}
type warReport struct {
	Type    string    `json:"type"`
	Time    int64     `json:"time"`
	Side    string    `json:"side,omitempty"`
	Events  []warRow  `json:"events"`
	History []verdict `json:"history,omitempty"`
}

func (h *clearingHouse) warRows(now, league int64) []warRow {
	var rows []warRow
	for _, i := range slices.Sorted(maps.Keys(h.Watches)) {
		d := h.Watches[i]
		x := h.Yards[d.Hub]
		if !h.titled(x) {
			continue
		}
		s := h.Campaigns[x.ID]
		r := warRow{Title: x.Title, Way: x.Way, Key: postID(d.Hub), Group: geo.Stars[i].Group, Tag: h.Network.Alliances[d.League].Tag, Defending: league == d.League, Link: h.battleLink(d, s, nil, now)}
		if s != nil {
			r.Start, r.Muster, r.Won, r.Lost = s.Began, s.Muster, s.Won, s.Lost
			for _, n := range s.Nodes {
				r.Nodes = append(r.Nodes, nodeRow{n.Ticket, n.Star, nodeWay(n.Ticket), nodeKey(n.Ticket), nodeCode(n.Ticket), n.Born, h.battleLink(d, s, n, now)})
			}
		}
		rows = append(rows, r)
	}
	return rows
}
func (w *World) warReport(p *pilot, now int64) []byte {
	h := &w.hub
	h.Lock()
	defer h.Unlock()
	w.settleAlliances(now)
	var league int64
	var tag string
	if g := h.Network.member(p.ID); g != nil && g.Alliance != 0 {
		league = g.Alliance
		tag = h.Network.Alliances[league].Tag
	}
	b, _ := json.Marshal(warReport{"campaign", now, tag, h.warRows(now, league), h.Verdicts})
	return b
}

// The contact list intentionally contains no pilot or ship identities.
type nodeSignal struct {
	Site   int64  `json:"site"`
	Ticket int64  `json:"ticket"`
	Home   int    `json:"home"`
	Way    int    `json:"way"`
	Name   string `json:"name"`
	Score  int    `json:"score"`
}

func nodeTitle(s *siege, n *mandateNode) string {
	return realmName(s.Home) + " · 指挥节点 " + nodeCode(n.Ticket)
}
func (z *sector) nodeContacts() []nodeSignal {
	if z.separate() || !z.world.hasNodes.Load() {
		return nil
	}
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	var list []nodeSignal
	for _, s := range h.Campaigns {
		for _, n := range s.Nodes {
			if n.Star == z.info.ID {
				list = append(list, nodeSignal{s.Site, n.Ticket, s.Home, nodeWay(n.Ticket), nodeTitle(s, n), s.Score})
			}
		}
	}
	slices.SortFunc(list, func(a, b nodeSignal) int { return int(a.Ticket - b.Ticket) })
	return list
}
func (z *sector) openNode() {
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	s, n := h.nodeAt(z.info.ID, z.info.Orbit)
	e := z.linkNode
	if e != nil && (n == nil || nodeKey(n.Ticket) != e.ID) {
		z.stopLinks(z.linkTicket)
		delete(z.objects, e.ID)
		z.linkNode = nil
		z.linkTicket = 0
		z.fresh = true
	}
	if n == nil {
		return
	}
	if z.linkNode == nil {
		e = &Entity{ID: nodeKey(n.Ticket), Kind: "signalNode", Name: nodeTitle(s, n), Immortal: true, RimM: controlRadiusM, MaxHP: 1, HP: 1}
		z.linkNode, z.linkTicket = e, n.Ticket
		z.objects[e.ID] = e
		z.fresh = true
	}
	e.Chain = h.battleLink(h.Watches[s.Home], s, n, z.world.now())
	e.Badge = e.Chain.Status
}
func (z *sector) nodeVote(now int64) {
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	s, n := h.nodeAt(z.info.ID, z.info.Orbit)
	if n == nil || n.Ticket != z.linkTicket {
		z.stopLinks(z.linkTicket)
		return
	}
	u := z.linkVotes(h, n.Ticket, z.linkNode, now, s.League)
	n.Work.pending = votes{u.live - u.back, u.back, u.tuning}
	z.linkNode.Chain.showSides(n.Work.pending)
	z.linkNode.Badge = z.linkNode.Chain.Status
}
func (z *sector) warFlight(p *pilot, c Command, now int64) {
	if p.Docked || p.crossing() || z.separate() || c.Origin != z.info.ID+1 || c.Item != z.info.Orbit || c.Ref < 1 {
		p.notice("请先出港并核对当前星系和航区")
		return
	}
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	if farKind(c.Value) == controlSite {
		s, n := h.nodeAt(z.info.ID, c.Value)
		if n == nil || n.Ticket != c.Ref || c.Target != nodeKey(n.Ticket) {
			p.notice("指挥节点已经撤离或不在本星系")
			return
		}
		if z.routeSignal(p, c.Value, c.RangeKM) {
			p.notice("折航 · " + nodeTitle(s, n))
		}
		return
	}
	x := h.Yards[c.Ref]
	if h.warGuard(x) == nil || x.Realm != p.sector || x.Way != c.Value || c.Target != postID(x.ID) {
		p.notice("中枢状态或航区已变化")
		return
	}
	if why := z.callOnYard(p, x.ID, now, c.RangeKM); why != "" {
		p.notice(why)
	}
}

// The navigation map only needs a marker and node count for each affected
// system. Avoid sending grid addresses, fitting data or individual votes
// to every route planner whenever a fleet starts a capture cycle.
type campaignBeacon struct {
	Site   int64  `json:"site"`
	Home   int    `json:"home"`
	Star   int    `json:"star"`
	Status string `json:"status"`
	Score  int    `json:"score,omitempty"`
	Count  int    `json:"count,omitempty"`
	Muster int64  `json:"muster,omitempty"`
}

func (h *clearingHouse) campaignBeacons(now int64) []campaignBeacon {
	var out []campaignBeacon
	for _, site := range slices.Sorted(maps.Keys(h.Campaigns)) {
		s := h.Campaigns[site]
		d := h.Watches[s.Home]
		if d == nil || d.Hub != site || !h.titled(h.Yards[site]) {
			continue
		}
		status := h.battleLink(d, s, nil, now).Status
		stars := map[int]int{s.Home: 0}
		for _, n := range s.Nodes {
			stars[n.Star]++
		}
		for _, star := range slices.Sorted(maps.Keys(stars)) {
			out = append(out, campaignBeacon{site, s.Home, star, status, s.Score, stars[star], s.Muster})
		}
	}
	return out
}
