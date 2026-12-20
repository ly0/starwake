package sim

import (
	"errors"
	"fmt"
)

// An optical claim runs on simulation steps. Fuel and capacitor are paid
// for whole cycles; a successful takeover never refunds the unused tail.
// Each solar system has one phase and a single active battle per target.
const (
	jurisdictionHub = 5129
	linkRole        = "mandate"
	tapBase         = 595 * 1000 / TickMS
)

type claimWork struct {
	Side  int64 `json:"side"`
	Steps int   `json:"steps"`
}
type linkDisplay struct {
	War      *warReading `json:"war,omitempty"`
	Status   string      `json:"status"`
	Holding  string      `json:"holding,omitempty"`
	Active   int         `json:"active,omitempty"`
	Tuning   int         `json:"tuning,omitempty"`
	Factions int         `json:"factions,omitempty"`
	Done     int         `json:"done,omitempty"`
	Need     int         `json:"need"`
	Until    int64       `json:"until,omitempty"`
}
type mandateView struct {
	Intent string `json:"intent,omitempty"`
	*linkDisplay
	Why string `json:"why,omitempty"`
}

func battleIntent(pilot, owner int64) string {
	if pilot == owner {
		return fmt.Sprintf("guard-%d", owner)
	}
	return fmt.Sprintf("attack-%d-%d", owner, pilot)
}
func (l *ledger) checkMandates() error {
	for id, run := range l.Claims {
		x := l.Yards[id]
		if x == nil || !x.InTrust || run == nil || run.Steps < 1 || run.Steps >= tapBase || l.Network.Alliances[run.Side] == nil {
			return errors.New("invalid neutral claim")
		}
	}
	for index, f := range l.Network.Frontier {
		if f.Nexus == 0 {
			continue
		}
		x := l.Yards[f.Nexus]
		if x == nil || x.Item != jurisdictionHub || x.InTrust || x.Realm != index || x.Corporation != f.Owner || f.Contender != 0 || f.Claimed <= 0 || f.Claimed < x.Finish {
			return errors.New("invalid registered jurisdiction")
		}
	}
	neutral := map[int]bool{}
	for _, x := range l.Yards {
		if x == nil {
			return errors.New("missing platform")
		}
		if !x.InTrust {
			continue
		}
		if x.Item != jurisdictionHub || !validSector(x.Realm) || nightClass(x.Realm) != 9 || x.Retirement != 0 || x.Profile != 0 || x.Fee != 0 || x.Corporation == 0 || x.Policy != "private" || len(x.Parts) != 0 || len(x.Vault) != 0 || len(x.Stalls) != 0 || x.Transport != nil || l.Network.Frontier[x.Realm] != nil ||
			len(x.Guests) != 0 || len(x.Locker) != 0 || len(x.Jobs) != 0 || x.Kernel != 0 || x.Fuel != 0 || x.Indoor || x.Wounds != ([3]int{}) || x.MaxAge != 0 || x.Reinforced != 0 {
			return errors.New("invalid neutral hub")
		}
		if neutral[x.Realm] {
			return errors.New("duplicate neutral hub")
		}
		neutral[x.Realm] = true
	}
	return nil
}
func (h *clearingHouse) registerCharter(x *stead) string {
	if x.Item != jurisdictionHub {
		return ""
	}
	if f := h.Network.Frontier[x.Realm]; f != nil {
		if f.Owner == x.Corporation && f.Contender == 0 && f.Nexus == 0 {
			return ""
		} // existing title
		return "已有主权或正在争夺该星系"
	}
	g := h.Network.Charters[x.Corporation]
	if g == nil || g.Alliance == 0 || h.Network.Alliances[g.Alliance] == nil {
		return "在无主零安星系投放辖区中枢需加入联盟"
	}
	if x.Profile != 0 {
		return "中立中枢无法预设军团权限，请在接管后分配配置"
	}
	x.InTrust = true
	x.Policy, x.Fee = "private", 0
	return ""
}
func (h *clearingHouse) claimInfo(x *stead, now int64) *linkDisplay {
	d := &linkDisplay{Status: "中立待接管", Need: tapBase}
	if now < x.Finish {
		d.Status = "锚定中"
		d.Until = x.Finish
	}
	if u := h.Claims[x.ID]; u != nil {
		d.Status = "接管暂停"
		d.Done = u.Steps
		if a := h.Network.Alliances[u.Side]; a != nil {
			d.Holding = a.Tag
		}
	}
	return d
}

// A broken lock inhibits transmission immediately. The paid cycle still
// binds the ship, including across a disconnect and a saved-world reload.
func (p *pilot) activeChain() *article {
	if p.systems != nil {
		for i := range p.systems.slots {
			r := &p.systems.slots[i]
			if r.Left > 0 {
				if a := product(r.ID); a != nil && a.Role == linkRole {
					return a
				}
			}
		}
	}
	return nil
}
func linkBarredHull(h int) bool { return h == 1 || h >= 20 && h <= 23 }
func (p *pilot) linkExclusion(a *article) string {
	if p.activeChain() != nil {
		switch a.Role {
		case "bridge", "industryBridge", "cloneLine", "leapDrive", "leapField", "shelter", "cloak":
			return "接管链接已占用跃迁和投送通道"
		}
	}
	if a.Role != linkRole {
		return ""
	}
	if linkBarredHull(p.Active) {
		return "截击舰无法启动接管链"
	}
	if p.activeChain() != nil || p.shiftLocked() || p.anchored() || p.fastening(p.grid.world.now()) {
		return "请先结束投送、固定和其他接管周期"
	}
	if p.driveVelocity() > float64(int(a.factor("speedLimit")))+.01 {
		return fmt.Sprintf("请先将航速降至 %d m/s", int(a.factor("speedLimit")))
	}
	return ""
}
func (p *pilot) driveVelocity() float64 {
	return 1000 * p.velocity.length()
}
func (z *sector) linkFix(p *pilot, a *article, e *Entity) string {
	if e == nil || (e.Kind != "habitat" || e.Variant != jurisdictionHub) && (e.Kind != "signalNode" || e != z.linkNode) {
		return "请选择辖区中枢或指挥节点"
	}
	if z.objects[e.ID] != e || !z.hasFix(p, e) {
		return "接管前需完成目标锁定"
	}
	if distance(&p.ship, e)*1000 > float64(a.n("reachM"))+.001 {
		return fmt.Sprintf("请接近到 %d km 范围内", a.n("reachM")/1000)
	}
	return ""
}
func (z *sector) checkMandate(p *pilot, a *article, r *systemRun, peek bool) *mandateView {
	d := &mandateView{}
	if d.Why = p.linkExclusion(a); d.Why != "" {
		return d
	}
	e := z.objects[r.Target]
	if d.Why = z.linkFix(p, a, e); d.Why != "" {
		return d
	}
	h, now := &z.world.hub, z.world.now()
	h.Lock()
	defer h.Unlock()
	g := h.Network.member(p.ID)
	if g == nil || g.Alliance == 0 || h.Network.Alliances[g.Alliance] == nil {
		d.Why = "接管链仅限正式联盟成员"
		return d
	}
	h.refreshDefense(now)
	if e == z.linkNode {
		s, n := h.nodeAt(z.info.ID, z.info.Orbit)
		if n == nil || n.Ticket != z.linkTicket || nodeKey(n.Ticket) != e.ID {
			d.Why = "指挥节点已撤离"
			return d
		}
		d.linkDisplay = h.battleLink(h.Watches[s.Home], s, n, now)
		d.Intent = battleIntent(g.Alliance, s.League)
		r.league, r.site, r.source = g.Alliance, n.Ticket, e
		return d
	}
	var x *stead
	for id, post := range z.posts {
		if &post.Entity == e {
			x = h.Yards[id]
			break
		}
	}
	if x == nil || x.Item != jurisdictionHub || x.Realm != z.realm() || x.Way != z.info.Orbit {
		d.Why = "辖区中枢已失效"
		return d
	}
	if !x.InTrust {
		if defense := h.warGuard(x); defense != nil {
			d.linkDisplay = h.battleLink(defense, h.Campaigns[x.ID], nil, now)
			d.Intent = battleIntent(g.Alliance, defense.League)
		}
		if _, d.Why = h.openAssault(x, now); d.Why != "" {
			return d
		}
	} else {
		d.linkDisplay = h.claimInfo(x, now)
	}
	if e.Chain != nil && peek {
		d.linkDisplay = e.Chain
	}
	if x.Finish > now {
		d.Why = "中枢仍在锚定"
		return d
	}
	r.league, r.site, r.source = g.Alliance, x.ID, e
	return d
}
func (z *sector) fireLink(p *pilot, r *systemRun) {
	r.Delay = r.Left
	p.Law.Weapons = max(p.Law.Weapons, z.world.now()+weaponsSeconds)
	p.PendingTrace = max(p.PendingTrace, z.world.now()+900)
	p.fresh = true
	p.dirty()
}

// Physical ship presence is checked each step under the local grid lock.
// Count coalitions, never beams. Choosing a stable sponsor also resolves
// ties between simultaneous pilots of the same alliance deterministically.
type mandateVotes struct {
	side, corp         int64
	pilot              string
	tuning, live, back int
	opposed            map[int64]bool
}

func (u *mandateVotes) send(g *charter, id string) {
	u.live++
	if u.side == 0 {
		u.side, u.corp, u.pilot = g.Alliance, g.ID, id
		return
	}
	if g.Alliance != u.side {
		if u.opposed == nil {
			u.opposed = map[int64]bool{u.side: true}
		}
		u.opposed[g.Alliance] = true
		return
	}
	if g.ID < u.corp || g.ID == u.corp && id < u.pilot {
		u.corp, u.pilot = g.ID, id
	}
}
func (u mandateVotes) factions() int {
	if len(u.opposed) != 0 {
		return len(u.opposed)
	}
	if u.side != 0 {
		return 1
	}
	return 0
}
func (z *sector) linkVotes(h *clearingHouse, site int64, e *Entity, now int64, defender ...int64) mandateVotes {
	var tally mandateVotes
	for _, p := range z.pilots {
		if p.systems == nil {
			continue
		}
		for j := range p.systems.slots {
			r := &p.systems.slots[j]
			if r.site != site || r.Left == 0 || r.Cold {
				continue
			}
			a := p.systemAt(j)
			g := h.Network.member(p.ID)
			if a == nil || a.ID != r.ID || a.Role != linkRole || p.Hull <= 0 || r.source != e || z.linkFix(p, a, e) != "" || g == nil || g.Alliance != r.league || h.Network.Alliances[g.Alliance] == nil {
				r.Cold, r.Repeat = true, false
				p.notice("接管链断开 · 已缴费周期结束后可重新校准")
				p.fresh = true
				continue
			}
			p.Law.Weapons = max(p.Law.Weapons, now+weaponsSeconds)
			p.PendingTrace = max(p.PendingTrace, now+900)
			if r.Tuned {
				tally.send(g, p.ID)
				if len(defender) > 0 && g.Alliance == defender[0] {
					tally.back++
				}
			} else {
				tally.tuning++
			}
		}
	}
	return tally
}
func (z *sector) advanceLinks(now int64) {
	if z.linkNode != nil {
		z.nodeVote(now)
	}
	for id, b := range z.posts {
		if b.Variant != jurisdictionHub {
			continue
		}
		h := &z.world.hub
		h.Lock()
		x := h.Yards[id]
		if x != nil && x.InTrust && now >= x.Finish {
			tally := z.linkVotes(h, id, &b.Entity, now)
			z.runClaim(x, b, tally, now)
		} else if h.titled(x) {
			z.runAssault(x, b, now)
		} else if x == nil {
			z.missingPost(id)
		}
		h.Unlock()
	}
}
func (z *sector) stopLinks(id int64) {
	for _, p := range z.pilots {
		if p.systems == nil {
			continue
		}
		for i := range p.systems.slots {
			r := &p.systems.slots[i]
			if r.site == id && r.Left > 0 && !r.Cold {
				r.Cold, r.Repeat = true, false
				p.fresh = true
			}
		}
	}
}
func (z *sector) runClaim(x *stead, b *yardActor, u mandateVotes, now int64) {
	w, h := z.world, &z.world.hub
	progress := h.Claims[x.ID]
	if u.factions() == 1 {
		if progress == nil {
			progress = &claimWork{Side: u.side}
			if h.Claims == nil {
				h.Claims = map[int64]*claimWork{}
			}
			h.Claims[x.ID] = progress
		}
		if progress.Side == u.side {
			progress.Steps++
		} else {
			progress.Steps--
			if progress.Steps == 0 {
				delete(h.Claims, x.ID)
			}
		}
		if progress.Steps == tapBase {
			delete(h.Claims, x.ID)
			z.stopLinks(x.ID)
			v := x.clone()
			g := h.Network.Charters[u.corp]
			a := h.Network.Alliances[u.side]
			v.Owner, v.Corporation, v.Policy, v.InTrust = u.pilot, g.ID, "corp", false
			v.Title = realmName(v.Realm) + " · 辖区中枢"
			h.publishYard(v)
			h.Network.Frontier[x.Realm] = &territory{Sector: x.Realm, Owner: g.ID, Name: g.Tag, Claimed: now, Nexus: x.ID}
			g.Points += 400
			g.note(now, x.Realm, "接管完成 · "+v.Title, 0)
			a.note(now, g.Name+" 接管 "+v.Title, 0)
			h.recheckDefense(now)
			h.recordPorts(v, now)
			w.alertAssembly(a)
			z.syncPost(v, now)
			z.announce(a.Tag + " 完成接管 · " + v.Title)
			z.fresh = true
			return
		}
	}
	d := h.claimInfo(x, now)
	d.Active, d.Tuning, d.Factions = u.live, u.tuning, u.factions()
	switch {
	case d.Factions > 1:
		d.Status = "多方对峙"
	case d.Factions == 1 && progress != nil && progress.Side != u.side:
		d.Status = "清除对方进度"
	case d.Factions == 1:
		d.Status = "接管中"
	case d.Tuning != 0:
		d.Status = "正在校准"
	}
	b.Chain = d
	b.Badge = d.Status
}

// A hub can be taken on a remote grid. Publish its title independently
// of the legacy centre-port relay and without taking a second grid lock.
func (z *sector) sceneTerritory() *territory {
	if z.border != nil || z.info.Security > 0 || z.separate() {
		return z.border
	}
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	f := h.Network.Frontier[z.realm()]
	if f == nil || f.Nexus == 0 {
		return nil
	}
	v := *f
	return &v
}
