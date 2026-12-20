package sim

import (
	"fmt"
	"maps"
	"slices"
	"strings"
)

// A permission addresses a physical sovereignty hub, never just a solar
// system name. Replacing a destroyed endpoint cannot inherit its agreement.
type workforcePlan struct {
	Alliance int64   `json:"alliance"`
	Mode     string  `json:"mode"`
	Peers    []int64 `json:"peers,omitempty"`
	Amount   int     `json:"amount,omitempty"`
}

func (x *stead) workforceMode() string {
	if x == nil || x.Transport == nil {
		return "local"
	}
	return x.Transport.Mode
}
func (l *ledger) workforceOwner(x *stead) int64 {
	if x == nil || x.Item != 5129 || x.Corporation == 0 || !validSector(x.Realm) || nightClass(x.Realm) != 9 {
		return 0
	}
	g, f := l.Network.Charters[x.Corporation], l.Network.Frontier[x.Realm]
	if g == nil || f == nil || f.Owner != x.Corporation || g.Alliance == 0 || l.Network.Alliances[g.Alliance] == nil {
		return 0
	}
	return g.Alliance
}
func (l *ledger) validWorkforce(x *stead) bool {
	p := x.Transport
	if p == nil {
		return true
	}
	if p.Alliance == 0 || p.Alliance != l.workforceOwner(x) || x.Retirement != 0 {
		return false
	}
	switch p.Mode {
	case "transit":
		if len(p.Peers) != 0 || p.Amount != 0 {
			return false
		}
	case "import":
		if len(p.Peers) > 3 || p.Amount != 0 {
			return false
		}
	case "export":
		if len(p.Peers) != 1 || p.Amount <= 0 || p.Amount > maxDeposit {
			return false
		}
	default:
		return false
	}
	for i, id := range p.Peers {
		y := l.Yards[id]
		if id <= 0 || i > 0 && id <= p.Peers[i-1] || l.workforceOwner(y) != p.Alliance || y.Realm == x.Realm || y.Retirement != 0 {
			return false
		}
	}
	return true
}

type crewHub struct {
	ID        int64  `json:"id"`
	Realm     int    `json:"realm"`
	Name      string `json:"name"`
	Tag       string `json:"tag"`
	Mode      string `json:"mode"`
	Available bool   `json:"available"`
	Local     int    `json:"local"`
	In        int    `json:"in"`
	Out       int    `json:"out"`
	Passing   int    `json:"passing"`
	Via       []int  `json:"via,omitempty"`
	Offered   int    `json:"offered,omitempty"`
	Accepts   bool   `json:"accepts,omitempty"`
}
type crewLane struct {
	From   int64  `json:"from"`
	To     int64  `json:"to"`
	Amount int    `json:"amount"`
	Sent   int    `json:"sent"`
	Path   []int  `json:"path,omitempty"`
	Why    string `json:"why,omitempty"`
}
type crewWindow struct {
	Alliance string     `json:"alliance,omitempty"`
	Nodes    []crewHub  `json:"nodes,omitempty"`
	Lines    []crewLane `json:"lines,omitempty"`
	Why      string     `json:"why,omitempty"`
}
type dispatchGrid struct {
	hubs  map[int]*stead
	byID  map[int64]*stead
	order []int
}

func (l *ledger) crewGrid(league, now int64) dispatchGrid {
	r := dispatchGrid{hubs: map[int]*stead{}, byID: map[int64]*stead{}}
	if league != 0 {
		for id, x := range l.Yards {
			if l.workforceOwner(x) != league || x.Retirement != 0 || !x.built(now) {
				continue
			}
			r.hubs[x.Realm] = x
			r.byID[id] = x
			r.order = append(r.order, x.Realm)
		}
		slices.Sort(r.order)
	}
	return r
}
func dispatchOpen(x *stead, now int64) bool {
	return x != nil && x.Reinforced <= now && x.Recover <= now && x.Retirement == 0 && x.built(now)
}

// Compute a shortest path through hubs that opt in to transit. Empty transit
// capacity means no local workforce, not an unusable route. Ties follow the
// stable gate order in the same atlas used for navigation. One search per
// origin also gives the operator a preview of every reachable destination.
func (r *dispatchGrid) reach(x *stead, now int64) map[int]int {
	parents := make(map[int]int)
	if !dispatchOpen(x, now) {
		return parents
	}
	parents[x.Realm] = -1
	queue := []int{x.Realm}
	for len(queue) > 0 {
		at := queue[0]
		queue = queue[1:]
		for _, id := range geo.Stars[at].Links {
			if _, ok := parents[id]; ok {
				continue
			}
			peer := r.hubs[id]
			if !dispatchOpen(peer, now) {
				continue
			}
			parents[id] = at
			if peer.workforceMode() == "transit" {
				queue = append(queue, id)
			}
		}
	}
	return parents
}
func crewPath(parents map[int]int, to int) []int {
	if _, found := parents[to]; !found {
		return nil
	}
	var path []int
	for n := to; n >= 0; n = parents[n] {
		path = append(path, n)
	}
	slices.Reverse(path)
	return path
}

func (r *dispatchGrid) lane(from *stead, now int64, available int) crewLane {
	plan := from.Transport
	edge := crewLane{From: from.ID, To: plan.Peers[0], Amount: plan.Amount}
	to := r.byID[edge.To]
	switch {
	case !dispatchOpen(from, now) || !dispatchOpen(to, now):
		edge.Why = "端点暂停服务"
	case to.workforceMode() != "import":
		edge.Why = "对端未启用输入"
	case !slices.Contains(to.Transport.Peers, from.ID):
		edge.Why = "等待对端接纳此来源"
	default:
		edge.Path = crewPath(r.reach(from, now), to.Realm)
		if len(edge.Path) == 0 {
			edge.Why = "缺少中转通路"
		} else {
			edge.Sent = min(available, edge.Amount)
			if edge.Sent < edge.Amount {
				edge.Why = "来源吊港人力不足"
			}
		}
	}
	return edge
}
func (r *dispatchGrid) edges(h *clearingHouse, now int64) []crewLane {
	var lines []crewLane
	for _, id := range r.order {
		x := r.hubs[id]
		if x.workforceMode() == "export" {
			lines = append(lines, r.lane(x, now, h.localSources(x, now).Local))
		}
	}
	return lines
}

func (h *clearingHouse) networkSources(x *stead, now int64) *hubBudget {
	v := h.localSources(x, now)
	if x.Transport == nil || x.Transport.Mode == "transit" {
		return v
	}
	r := h.crewGrid(x.Transport.Alliance, now)
	if r.hubs[x.Realm] == nil {
		return v
	}
	for _, m := range r.hubs {
		v.boundary(now, m.Reinforced)
		v.boundary(now, m.Recover)
	}
	if x.Transport.Mode == "export" {
		e := r.lane(x, now, v.Local)
		v.Outgoing = e.Sent
	} else {
		for _, id := range x.Transport.Peers {
			m := r.byID[id]
			if m.workforceMode() != "export" || m.Transport.Peers[0] != x.ID {
				continue
			}
			anchor := h.localSources(m, now)
			v.boundary(now, anchor.Next)
			v.Incoming += r.lane(m, now, anchor.Local).Sent
		}
	}
	// No transit re-export, no civic re-export and no exported power. The
	// planetary deduction happens once before servicing the local priority list.
	v.Labor += v.Incoming - v.Outgoing
	return v
}

func (h *clearingHouse) workforceWindow(chosen *stead, league, now int64) *crewWindow {
	if league == 0 || h.Network.Alliances[league] == nil {
		return &crewWindow{Why: "请先加入联盟，并由主权军团管理本星系的中枢。"}
	}
	r := h.crewGrid(league, now)
	if chosen != nil && r.byID[chosen.ID] == nil {
		return &crewWindow{Why: "请先完成锚定，并确认星系主权与中枢归属一致。"}
	}
	out := &crewWindow{Alliance: h.Network.Alliances[league].Name, Lines: r.edges(h, now)}
	var parents map[int]int
	if chosen != nil {
		parents = r.reach(chosen, now)
	}
	for _, id := range r.order {
		m := r.hubs[id]
		node := crewHub{ID: m.ID, Realm: id, Name: realmName(id), Tag: h.Network.Charters[m.Corporation].Tag, Mode: m.workforceMode(), Available: dispatchOpen(m, now), Local: h.localSources(m, now).Local}
		if chosen != nil && m.ID != chosen.ID {
			node.Via = crewPath(parents, id)
			if node.Mode == "export" && m.Transport.Peers[0] == chosen.ID {
				node.Offered = m.Transport.Amount
			}
			node.Accepts = node.Mode == "import" && slices.Contains(m.Transport.Peers, chosen.ID)
		}
		for _, edge := range out.Lines {
			if edge.From == m.ID {
				node.Out = edge.Sent
			} else if edge.To == m.ID {
				node.In += edge.Sent
			} else if slices.Contains(edge.Path, id) {
				node.Passing += edge.Sent
			}
		}
		out.Nodes = append(out.Nodes, node)
	}
	return out
}

// When a system changes allegiance or a hub is removed, revoke its outbound
// commitments and remove it from every signed source list. An unavailable
// intermediate hub can be bypassed without rewriting the two endpoints.
func (h *clearingHouse) meterLeague(league, now int64) {
	if league == 0 {
		return
	}
	for id, x := range h.Yards {
		if x.Transport != nil && x.Transport.Alliance == league {
			h.yard(id, now)
		}
	}
}
func (h *clearingHouse) revokeTransport(league, corp, site, now int64) {
	if league == 0 {
		return
	}
	h.meterLeague(league, now)
	matches := func(x *stead) bool {
		return x != nil && (corp == 0 || x.Corporation == corp) && (site == 0 || x.ID == site)
	}
	for _, x := range h.Yards {
		p := x.Transport
		if p == nil || p.Alliance != league {
			continue
		}
		if matches(x) {
			y := x.clone()
			y.Transport = nil
			h.publishYard(y)
			continue
		}
		peers := slices.DeleteFunc(slices.Clone(p.Peers), func(id int64) bool { return matches(h.Yards[id]) })
		if len(peers) == len(p.Peers) {
			continue
		}
		y := x.clone()
		if p.Mode == "export" {
			y.Transport = nil
		} else {
			q := *p
			q.Peers = peers
			y.Transport = &q
		}
		h.publishYard(y)
	}
	// Even former endpoints that have no remaining policy must immediately
	// lose imported workers; do not let a shipyard advance on stale capacity.
	for id, x := range h.Yards {
		if h.workforceOwner(x) == league {
			h.yard(id, now)
		}
	}
}
func (h *clearingHouse) removeSectorRoutes(system int, now int64) {
	// The territorial entry is removed or transferred immediately after the routes.
	h.nextWatch = 0
	for _, x := range h.Yards {
		if x.Realm == system && x.Item == 5129 {
			h.revokeTransport(h.workforceOwner(x), 0, x.ID, now)
			return
		}
	}
}

type routeRevision struct {
	Hub    int64   `json:"hub"`
	Mode   string  `json:"mode"`
	Peers  []int64 `json:"peers,omitempty"`
	Amount int     `json:"amount,omitempty"`
}

func (h *clearingHouse) routeCommitments(league, now int64) []routeRevision {
	r := h.crewGrid(league, now)
	var list []routeRevision
	for _, key := range r.order {
		m := r.hubs[key]
		q := routeRevision{Hub: m.ID, Mode: m.workforceMode()}
		if p := m.Transport; p != nil {
			q.Peers = p.Peers
			q.Amount = p.Amount
		}
		list = append(list, q)
	}
	return list
}

func (t *workTx) workforceOrder(x *stead) string {
	h, r, now := t.h, t.req, t.now
	if x.Item != 5129 || t.item == nil || t.item.ID != 5129 || !x.management(h, t.p.ID) {
		return "请由中枢管理人员调配人力"
	}
	league := h.workforceOwner(x)
	if league == 0 || !dispatchOpen(x, now) {
		return "需要正常运转且隶属于本联盟主权军团的辖区中枢"
	}
	if len(r.Path) > 3 {
		return "每个星系最多接纳三个来源"
	}
	p := &workforcePlan{Alliance: league, Mode: r.Mode, Amount: r.Count}
	for _, id := range r.Path {
		m := h.Yards[int64(id)]
		if id <= 0 || m == nil || m.ID == x.ID || m.Realm == x.Realm || h.workforceOwner(m) != league || m.Retirement != 0 || !m.built(now) {
			return "只能指定本联盟其他主权星系的中枢"
		}
		p.Peers = append(p.Peers, m.ID)
	}
	slices.Sort(p.Peers)
	if len(slices.Compact(slices.Clone(p.Peers))) != len(p.Peers) {
		return "人力来源不能重复"
	}
	if r.Mode == "local" {
		if len(p.Peers) != 0 || p.Amount != 0 {
			return "本地模式不能附带路线或配额"
		}
		p = nil
	}
	old := x.Transport
	if old == nil && p == nil || old != nil && p != nil && old.Mode == p.Mode && old.Amount == p.Amount && slices.Equal(old.Peers, p.Peers) {
		return "调配设置没有变化"
	}
	x.Transport = p
	if !h.validWorkforce(x) {
		return "请核对收发角色、来源数量与输出配额"
	}
	if p != nil && p.Mode == "export" && p.Amount > h.localSources(x, now).Local {
		return "输出配额不能超过本地可用的吊港人力，调配设备新增的人力不能外送"
	}
	// Compute material terms on a private graph. Only the signed command may
	// replace live pointers. Changing a transit role can reroute unrelated hubs.
	shadow := &clearingHouse{ledger: h.ledger}
	shadow.Yards = maps.Clone(h.Yards)
	shadow.Yards[x.ID] = x
	before := h.crewGrid(league, now)
	after := shadow.crewGrid(league, now)
	t.q.Crew = h.routeCommitments(league, now)
	t.q.Connections = after.edges(shadow, now)
	labels := map[string]string{"local": "仅本地", "transit": "中转", "export": "输出", "import": "输入"}
	t.q.Label = "人力运输 · " + realmName(x.Realm) + " · " + labels[r.Mode]
	if r.Mode == "export" {
		t.q.Label += fmt.Sprintf(" %d → %s", p.Amount, realmName(h.Yards[p.Peers[0]].Realm))
	}
	if r.Mode == "import" {
		t.q.Label += fmt.Sprintf(" · %d 个来源", len(p.Peers))
	}
	oldLines := before.edges(h, now)
	changed := map[int64]int{}
	for _, line := range oldLines {
		changed[line.To] -= line.Sent
		changed[line.From] += line.Sent
	}
	for _, line := range t.q.Connections {
		changed[line.To] += line.Sent
		changed[line.From] -= line.Sent
	}
	var report []string
	for _, id := range slices.Sorted(maps.Keys(changed)) {
		if n := changed[id]; n != 0 {
			report = append(report, fmt.Sprintf("%s %+d", realmName(h.Yards[id].Realm), n))
		}
	}
	if len(report) > 0 {
		t.q.Warning = "可用人力变化 · " + strings.Join(report, "、") + "。远端不足的设备将待机。"
	}
	if p != nil && p.Mode == "export" {
		n := slices.IndexFunc(t.q.Connections, func(e crewLane) bool { return e.From == x.ID })
		if n >= 0 && t.q.Connections[n].Why != "" {
			t.q.Warning += " " + t.q.Connections[n].Why + "，连接恢复后将自动输送。"
		}
	}
	shadowTx := *t
	shadowTx.h = shadow
	if why := shadowTx.manualGrid(x, -1); why != "" {
		return why
	}
	t.apply = func(_ *holding) {
		h.meterLeague(league, now)
		if h.Yards[x.ID].heavyGrid() && !x.heavyGrid() {
			h.stopDrydocks(x.Realm, now)
		}
		h.dropRadios(x.Realm, now, h.Yards[x.ID].circuits()&^x.circuits())
		if h.Yards[x.ID].logistics() && !x.logistics() {
			h.cutRelays(x.Realm, now)
		}
		h.publishYard(x)
		h.meterLeague(league, now)
		t.z.fresh = true
	}
	return ""
}
