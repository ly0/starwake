package sim

import (
	"errors"
	"fmt"
	"maps"
	"math/rand/v2"
	"slices"
	"strconv"
)

// Granularity is one physics step. A unit of progress is an exact fraction
// of the target, including the slower, modifier-independent idle recovery.
// A negative balance is defender control of a node. A hub starts defended.
const (
	nodeTicks      = 240 * 1000 / TickMS
	hubMend        = 50 * 60 * 1000 / TickMS
	nodeMend       = 98 * 60 * 1000 / TickMS
	firstNodes     = 4
	scorePerNode   = 7
	firstScore     = 60
	nodeCapacity   = 20
	systemCapacity = 5
	wavePeriod     = 5 * 60 * 1000 / TickMS
)

type struggle struct {
	Balance int64 `json:"balance,omitempty"`
	// The grid writes only into its own ballot box. These are transient,
	// intentionally excluded from saved worlds and public notifications.
	pending, seen votes
}
type votes struct{ attack, guard, warm int }

func (v votes) sides() int {
	n := 0
	if v.attack > 0 {
		n++
	}
	if v.guard > 0 {
		n++
	}
	return n
}
func (v *struggle) tick(base, decay, factor int) (int, int64) {
	n := v.pending
	v.seen, v.pending = n, votes{}
	goal := int64(base * factor * decay)
	switch {
	case n.attack != 0 && n.guard != 0:
	case n.attack != 0:
		v.Balance += int64(10 * decay)
	case n.guard != 0:
		v.Balance -= int64(factor * decay)
	case n.warm == 0:
		v.Balance -= int64(base * factor)
	}
	if v.Balance >= goal {
		return 1, goal
	}
	if v.Balance <= -goal || base == tapBase && v.Balance <= 0 {
		return -1, goal
	}
	return 0, goal
}

type mandateNode struct {
	Ticket int64    `json:"ticket"`
	Star   int      `json:"star"`
	Born   int64    `json:"born"`
	Work   struggle `json:"work"`
}

func nodeWay(ticket int64) int { return farWay(0, controlSite, int(ticket%tokenMod), 0) }
func nodeKey(id int64) string  { return "sig-" + strconv.FormatInt(id, 36) }
func nodeCode(id int64) string { return fmt.Sprintf("%04X", id) }

type siege struct {
	Site     int64          `json:"site"`
	Home     int            `json:"home"`
	League   int64          `json:"league"`
	Factor   int            `json:"factor"`
	Began    int64          `json:"began"`
	Overtime int64          `json:"overtime"`
	Work     struggle       `json:"work,omitzero"`
	Muster   int64          `json:"muster,omitempty"`
	At       int64          `json:"at,omitempty"`
	Score    int            `json:"score,omitempty"`
	Won      int            `json:"won,omitempty"`
	Lost     int            `json:"lost,omitempty"`
	Wave     int            `json:"wave,omitempty"`
	Desired  int            `json:"desired,omitempty"`
	Nodes    []*mandateNode `json:"nodes,omitempty"`
}

func (l *ledger) freezeCampaigns() {
	l.Verdicts = slices.Clone(l.Verdicts)
	l.Campaigns = copyMap(l.Campaigns)
	for _, s := range l.Campaigns {
		s.Nodes = slices.Clone(s.Nodes)
		for i, n := range s.Nodes {
			u := *n
			s.Nodes[i] = &u
		}
	}
}
func (l *ledger) validateCampaigns(tickets map[int64]string) error {
	if err := l.validVerdicts(); err != nil {
		return err
	}
	places := map[[2]int]bool{}
	for id, s := range l.Campaigns {
		x := l.Yards[id]
		if s == nil || s.Site != id || x == nil || s.Home != x.Realm || s.Began < x.Finish || s.League == 0 || s.Factor < 10 || s.Factor > defenseCeiling || s.Began < 1 || s.Began >= 1<<44 || s.Overtime <= s.Began || s.Overtime > s.Began+sovDay {
			return errors.New("invalid assault header")
		}
		d, f := l.Watches[s.Home], l.Network.Frontier[s.Home]
		if d == nil || d.League != s.League || d.Hub != id || s.Began < d.Since || d.Secure > s.Began || f == nil || f.Nexus != id {
			return errors.New("invalid assault jurisdiction")
		}
		if s.Muster == 0 {
			if s.Work.Balance <= 0 || s.Work.Balance >= int64(tapBase*s.Factor*hubMend) {
				return errors.New("invalid assault progress")
			}
		} else if s.Work.Balance != 0 || s.Muster <= s.Began || s.Muster >= 1<<44 {
			return errors.New("invalid reinforcement")
		}
		if s.At == 0 {
			if s.Score != 0 || s.Wave != 0 || len(s.Nodes) > 0 || s.Won != 0 || s.Lost != 0 || s.Desired != 0 {
				return errors.New("premature command event")
			}
			continue
		}
		if s.At != s.Muster || s.Muster <= 0 || s.Score <= 0 || s.Score >= 100 || s.Won < 0 || s.Won > 1<<40 || s.Lost < 0 || s.Lost > 1<<40 || s.Score != firstScore+(s.Won-s.Lost)*scorePerNode || s.Wave < 1 || s.Wave > wavePeriod || s.Desired < firstNodes || s.Desired > nodeCapacity || len(s.Nodes) != s.Desired {
			return errors.New("invalid command score")
		}
		counts := map[int]int{}
		limit := int64(nodeTicks * s.Factor * nodeMend)
		for _, n := range s.Nodes {
			if n == nil || n.Ticket <= id || n.Ticket > l.Serial || tickets[n.Ticket] != "" || l.Yards[n.Ticket] != nil || !validSector(n.Star) || geo.Stars[n.Star].Group != geo.Stars[s.Home].Group || n.Work.Balance <= -limit || n.Work.Balance >= limit || n.Born < s.At || n.Born >= 1<<44 {
				return errors.New("invalid command relay")
			}
			k := [2]int{n.Star, nodeWay(n.Ticket)}
			counts[n.Star]++
			if places[k] || counts[n.Star] > systemCapacity {
				return errors.New("duplicate command relay")
			}
			places[k] = true
			tickets[n.Ticket] = x.Owner
		}
	}
	return nil
}
func (h *clearingHouse) titled(x *stead) bool {
	if x == nil || x.Item != jurisdictionHub || x.InTrust {
		return false
	}
	f := h.Network.Frontier[x.Realm]
	return f != nil && f.Nexus == x.ID
}
func (h *clearingHouse) warGuard(x *stead) *sectorWatch {
	if h.titled(x) {
		if d := h.Watches[x.Realm]; d != nil && d.Hub == x.ID {
			return d
		}
	}
	return nil
}
func (h *clearingHouse) nodeAt(star, way int) (*siege, *mandateNode) {
	if farKind(way) != controlSite {
		return nil, nil
	}
	for _, s := range h.Campaigns {
		for _, n := range s.Nodes {
			if n.Star == star && nodeWay(n.Ticket) == way {
				return s, n
			}
		}
	}
	return nil, nil
}
func (h *clearingHouse) deployNodes(s *siege, now int64) {
	count := map[int]int{}
	for _, n := range s.Nodes {
		count[n.Star]++
	}
	stars := geo.Groups[geo.Stars[s.Home].Group].Members
	for len(s.Nodes) < s.Desired {
		// Uniform among eligible systems, even neutral or hostile ones. Other
		// campaigns have separate node counts but cannot share a physical grid.
		pick, left := -1, 0
		for _, i := range stars {
			if count[i] >= systemCapacity {
				continue
			}
			left++
			if rand.IntN(left) == 0 {
				pick = i
			}
		}
		if pick < 0 {
			s.Desired = len(s.Nodes)
			return
		}
		ticket := h.next()
		for {
			_, old := h.nodeAt(pick, nodeWay(ticket))
			if old == nil {
				break
			}
			ticket = h.next()
		}
		s.Nodes = append(s.Nodes, &mandateNode{Star: pick, Ticket: ticket, Born: now})
		count[pick]++
	}
}
func (w *World) warNotice(s *siege, now int64, label string) {
	h := &w.hub
	if a := h.Network.Alliances[s.League]; a != nil {
		a.note(now, realmName(s.Home)+" · "+label, 0)
		w.alertAssembly(a)
	}
}
func (w *World) launchCampaigns(now int64) {
	h := &w.hub
	for _, d := range h.Watches {
		if d.Scuttle != 0 && d.Scuttle <= now {
			x := h.Yards[d.Hub]
			if h.titled(x) {
				w.warNotice(&siege{League: d.League, Home: x.Realm}, d.Scuttle, "中枢完成自毁 · 主权注销")
				w.retireTitle(x, d.Scuttle, "自毁完成")
			}
		}
	}
	for _, id := range slices.Sorted(maps.Keys(h.Campaigns)) {
		s := h.Campaigns[id]
		if s.Muster == 0 || s.Muster > now || s.At > 0 {
			continue
		}
		d := h.warGuard(h.Yards[s.Site])
		a := h.Network.Alliances[s.League]
		if d == nil || d.League != s.League || a == nil {
			continue
		}
		s.At, s.Wave, s.Score, s.Desired = s.Muster, wavePeriod, firstScore, firstNodes
		s.Factor = d.factor(now, a.Seat.Realm == s.Home+1)
		h.deployNodes(s, now)
		w.hasNodes.Store(true)
		w.warNotice(s, now, "星座争夺开始 · 首批四处指挥节点已就位")
	}
}
func (w *World) reinforce(s *siege, now int64) {
	h := &w.hub
	a := h.Network.Alliances[s.League]
	// Select the scheduled window closest to the two-day mark, respecting
	// previously locked windows and a pending timezone change. Once drawn,
	// later changes cannot move the published event.
	d := *h.Watches[s.Home]
	want := now + 2*sovDay
	d.advance(a, s.Home, want-18*3600)
	best := d.Clock
	delta := func(t int64) int64 { return max(t-want, want-t) }
	for d.Clock.Mid <= want {
		d.advance(a, s.Home, d.Clock.closes())
		if delta(d.Clock.Mid) < delta(best.Mid) {
			best = d.Clock
		}
	}
	s.Muster = best.opens() + rand.Int64N(2*best.half())
	s.Work = struggle{}
	w.warNotice(s, now, "中枢进入强化 · "+warTime(s.Muster)+" 转入星座争夺")
}
func (w *World) settleCampaigns(now int64) {
	h := &w.hub
	h.Lock()
	defer h.Unlock()
	if len(h.Campaigns) == 0 {
		if w.hasNodes.Load() {
			w.hasNodes.Store(false)
		}
		return
	}
	// Settle only after all sectors vote. If two nodes finish on the same
	// step, net their scores before resolving victory. No worker wins by luck.
	for _, id := range slices.Sorted(maps.Keys(h.Campaigns)) {
		s := h.Campaigns[id]
		x := h.Yards[id]
		d := h.warGuard(x)
		if d == nil || d.League != s.League {
			delete(h.Campaigns, id)
			continue
		}
		if s.Muster == 0 {
			out, _ := s.Work.tick(tapBase, hubMend, s.Factor)
			if out > 0 {
				w.reinforce(s, now)
			} else if out < 0 {
				h.recordEnd(x, now, "中枢恢复控制")
				delete(h.Campaigns, id)
				w.warNotice(s, now, "辖区中枢已恢复控制")
			}
			continue
		}
		if s.At == 0 {
			continue
		}
		before := s.Score
		s.Nodes = slices.DeleteFunc(s.Nodes, func(n *mandateNode) bool {
			out, _ := n.Work.tick(nodeTicks, nodeMend, s.Factor)
			if out == 0 {
				return false
			}
			if out > 0 {
				s.Lost++
			} else {
				s.Won++
			}
			s.Score -= out * scorePerNode
			return true
		})
		if s.Score >= 100 {
			if d.Clock.open(now) {
				d.Secure = d.Clock.closes()
			}
			h.recordEnd(x, now, "守住指挥网络")
			w.warNotice(s, now, "防守成功 · 已收复指挥网络")
			delete(h.Campaigns, id)
			continue
		}
		if s.Score <= 0 {
			w.warNotice(s, now, "防线失守 · 辖区中枢解体，主权已解除")
			w.retireTitle(x, now, "指挥网络失守")
			continue
		}
		if s.Score != before {
			w.warNotice(s, now, fmt.Sprintf("指挥网络 · 守方控制 %d%%", s.Score))
		}
		s.Wave--
		if s.Wave <= 0 {
			s.Wave = wavePeriod
			// Local balance parameter. The original probability was not published.
			if s.Desired < nodeCapacity && rand.IntN(100) < 28 {
				s.Desired++
			}
		}
		if len(s.Nodes) < s.Desired {
			h.deployNodes(s, now)
		}
	}
}

// Privileges over a title cannot follow a resigning corporation. If the
// executive seat is vacant, the most senior remaining member holds it. A
// closed league, or departure of the last member, releases the claim.
func (w *World) passTitles(a *alliance, depart *charter, now int64) {
	h := &w.hub
	var next int64
	if depart != nil {
		if a.Members[a.Executor].Since > 0 {
			next = a.Executor
		} else {
			for id, row := range a.Members {
				if next == 0 || row.Since < a.Members[next].Since || row.Since == a.Members[next].Since && id < next {
					next = id
				}
			}
		}
	}
	for _, id := range slices.Sorted(maps.Keys(h.Network.Frontier)) {
		f := h.Network.Frontier[id]
		x := h.Yards[f.Nexus]
		if x == nil || f.Nexus == 0 || depart != nil && x.Corporation != depart.ID || h.workforceOwner(x) != a.ID {
			continue
		}
		if next == 0 {
			w.retireTitle(x, now, "联盟主权解除")
			continue
		}
		g := h.Network.Charters[next]
		v := x.clone()
		for pilot, rank := range g.Members {
			if rank == 3 {
				v.Owner = pilot
				break
			}
		}
		v.Corporation, v.Policy, v.Fee, v.Profile, v.Guests = g.ID, "corp", 0, 0, nil
		if d := h.Watches[x.Realm]; d != nil {
			d.Scuttle = 0
		}
		// Personal vaults and the former operator's corporate locker remain theirs.
		if len(v.Locker) != 0 {
			parcel := v.clone()
			parcel.Parts, parcel.Vault, parcel.Jobs, parcel.Stalls = nil, nil, nil, nil
			parcel.Owner, parcel.Corporation, parcel.Fuel, parcel.Kernel = x.Owner, x.Corporation, 0, 0
			h.evacuate(parcel, now)
			v.Locker = nil
		}
		f.Owner, f.Name = g.ID, g.Tag
		h.publishYard(v)
		g.note(now, x.Realm, "接管联盟辖区中枢 · "+x.Title, 0)
		a.note(now, g.Name+" 接任 "+x.Title+" 管理权", 0)
	}
}
func (w *World) retireTitle(x *stead, now int64, why string) {
	h := &w.hub
	h.recordEnd(x, now, why)
	h.removeSectorRoutes(x.Realm, now)
	h.stopDrydocks(x.Realm, now)
	x = h.yard(x.ID, now)
	if x == nil {
		return
	}
	// Settle installed upgrades and fuel separately from protected accounts.
	// Each stack gets exactly one roll, never an additional asset-safety copy.
	v := x.clone()
	v.Parts = nil
	v.Fuel = 0
	v.FuelMix = fuelLedger{}
	h.evacuate(v, now)
	loot := stockpile{}
	for id, n := range x.blockStacks() {
		if rand.IntN(2) == 0 {
			loot.add(id, n)
		}
	}
	for _, m := range x.Parts {
		if rand.IntN(2) == 0 {
			loot.add(m.Item, 1)
		}
	}
	if len(loot) > 0 {
		k := h.next()
		h.Safety[k] = safetyLot{ID: k, Owner: x.Owner, Realm: x.Realm, Way: x.Way, Drop: now, Sealed: loot, Title: x.Title, Free: true}
	}
	h.dismissPost(x, now)
	if g := h.Network.Charters[x.Corporation]; g != nil {
		g.note(now, x.Realm, x.Title+" · "+why, 0)
		w.bulletin(g)
	}
}

func (h *clearingHouse) openAssault(x *stead, now int64) (*sectorWatch, string) {
	d := h.warGuard(x)
	if d == nil {
		return nil, "中枢未登记联盟主权或正在解锚"
	}
	if s := h.Campaigns[x.ID]; s != nil {
		if s.At != 0 {
			return nil, "星座争夺中，请锁定对应指挥节点"
		}
		if s.Muster != 0 {
			return nil, "中枢已强化 · " + warTime(s.Muster) + " 开战"
		}
		return d, ""
	}
	if d.Secure > now {
		return nil, "守方已胜出，等待下一防御窗口"
	}
	if !d.Clock.open(now) {
		return nil, "下次防御窗口 · " + warTime(d.Clock.opens())
	}
	return d, ""
}
func (z *sector) runAssault(x *stead, b *yardActor, now int64) {
	h := &z.world.hub
	d, why := h.openAssault(x, now)
	if why != "" {
		z.stopLinks(x.ID)
		if d := h.warGuard(x); d != nil {
			b.Chain = h.battleLink(d, h.Campaigns[x.ID], nil, now)
			b.Badge = b.Chain.Status
		}
		return
	}
	u := z.linkVotes(h, x.ID, &b.Entity, now, d.League)
	s := h.Campaigns[x.ID]
	if s == nil && u.live > u.back && u.back == 0 {
		a := h.Network.Alliances[d.League]
		s = &siege{Site: x.ID, Home: x.Realm, League: d.League, Factor: d.factor(now, a.Seat.Realm == x.Realm+1), Began: now, Overtime: d.Clock.closes()}
		if h.Campaigns == nil {
			h.Campaigns = map[int64]*siege{}
		}
		h.Campaigns[x.ID] = s
	}
	v := votes{u.live - u.back, u.back, u.tuning}
	if s != nil {
		s.Work.pending = v
	}
	b.Chain = h.battleLink(d, s, nil, now)
	b.Chain.showSides(v)
	b.Badge = b.Chain.Status
}

// Directors must be on the grid to arm or recall a demolition. Both
// operations use the same signed two-phase order as structure fittings.
const scuttleLead = 24 * 3600

func (t *workTx) scuttleHub(x *stead) string {
	h, z, q, p, now := t.h, t.z, t.q, t.p, t.now
	d := h.warGuard(x)
	if d == nil || !x.management(h, p.ID) || p.Docked || p.crossing() || p.Action == "spool" || !x.inRange(z, p, 250) {
		return "需要持有军团的团长或执行官亲临辖区中枢 250 km 内"
	}
	arm := t.req.Action == "yardScuttle"
	if arm != (d.Scuttle == 0) || !arm && d.Scuttle <= now {
		return "自毁状态已变化，请重新检查"
	}
	q.Scale = x.Rev
	q.Service = d.Scuttle
	q.Host = x.Title
	if arm {
		q.Wait = scuttleLead
		q.Label = "启动中枢自毁 · " + x.Title
		q.Warning = "24 小时后永久摧毁中枢与已装升级，解除星系主权并中止相关运输。本团团长或执行官可在到期前到场撤销。"
	} else {
		q.Label = "撤销中枢自毁 · " + x.Title
		q.Warning = "撤销自毁不影响接管链、强化和星座争夺。"
	}
	t.apply = func(_ *holding) {
		label := "撤销中枢自毁"
		d.Scuttle = 0
		if arm {
			d.Scuttle = now + scuttleLead
			label = "启动自毁 · 到期 " + warTime(d.Scuttle)
		}
		h.publishYard(x)
		g := h.Network.Charters[x.Corporation]
		g.note(now, x.Realm, p.ship.Name+" · "+label, 0)
		z.world.warNotice(&siege{League: d.League, Home: x.Realm}, now, g.Tag+" · "+label)
	}
	return ""
}
func (z *sector) warnIntrusion(r *systemRun, now int64) {
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	d := h.warGuard(h.Yards[r.site])
	if d == nil || d.League == r.league || d.lastAlarm > now {
		return
	}
	d.lastAlarm = now + 60
	label := "敌方接管链完成校准"
	if a := h.Network.Alliances[r.league]; a != nil {
		label = a.Tag + " · " + label
	}
	z.world.warNotice(&siege{League: d.League, Home: z.realm()}, now, label)
}
