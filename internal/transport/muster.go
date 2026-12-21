package transport

import (
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"starwake/internal/sim"
)

// A formation pilot decides who flies with them on one leg. Membership
// officers only manage who can share the standing squad's channels.
// All state here belongs to fleets.mu, including the two ticket indices.
const (
	musterOpen    = "open"
	musterReview  = "review"
	musterPrivate = "invite"
	requestLife   = 5 * time.Minute
	offerLife     = 2 * time.Minute
	fleetQueue    = 24
	pilotQueue    = 8
	journalMax    = 48
	refusalMax    = 48
)

type musterBook struct {
	serial int64
	crews  map[string]*charter
	due    deadlines
	dirty  map[*peer]receipt
}

type charter struct {
	code     string
	stamp    int64
	owner    *peer
	policy   string
	limit    int
	notice   string
	members  map[*peer]appointment
	excluded map[string]exclusion
	pending  map[int64]*application
	events   []crewEvent
}

type appointment struct {
	since  int64
	deputy bool
}
type exclusion struct {
	Name string `json:"name"`
	Ref  int64  `json:"ref"`
}
type crewEvent struct {
	At   int64  `json:"at"`
	Text string `json:"text"`
}
type receipt struct {
	action, message string
	failed          bool
}

// Ref numbers order changes and detect stale controls. They are never
// authority: each request is bound to both endpoints, under the roster lock.
func (b *musterBook) next() int64 {
	b.serial = max(b.serial+1, time.Now().UnixMicro())
	return b.serial
}
func (c *charter) officer(p *peer) bool {
	return c.owner == p || c.members[p].deputy
}
func (c *charter) log(text string) {
	if len(c.events) == journalMax {
		c.events = slices.Delete(c.events, 0, 1)
	}
	c.events = append(c.events, crewEvent{time.Now().UnixMilli(), text})
}
func callSign(p *peer) string {
	p.pilot.mu.Lock()
	defer p.pilot.mu.Unlock()
	return p.pilot.Name
}
func linked(a, b *peer) bool {
	if a == b {
		return true
	}
	w := a.server.world
	return w.Audible(a.pilot.ID, b.pilot.ID) && w.Audible(b.pilot.ID, a.pilot.ID)
}

func (b *musterBook) touch(p *peer) {
	if !p.musterReady {
		return
	}
	if b.dirty == nil {
		b.dirty = map[*peer]receipt{}
	}
	if _, ok := b.dirty[p]; !ok {
		b.dirty[p] = receipt{}
	}
}
func (b *musterBook) tell(p *peer, reply receipt) {
	if !p.musterReady {
		return
	}
	b.touch(p)
	b.dirty[p] = reply
}
func (b *musterBook) update(c *charter) {
	for p := range c.members {
		b.touch(p)
	}
}
func (b *musterBook) change(c *charter) {
	c.stamp = b.next()
	b.update(c)
}
func (b *musterBook) updateDesk(c *charter) {
	for p := range c.members {
		if c.officer(p) {
			b.touch(p)
		}
	}
}
func (b *musterBook) flush(now time.Time) {
	// Coalesce a burst of invalidated applications into a single view per
	// recipient. The same socket can have other time-sensitive deliveries.
	for p, r := range b.dirty {
		if p.musterReady {
			p.enqueue(encode(b.view(p, r, now)))
		}
		delete(b.dirty, p)
	}
}

func (b *musterBook) arrived(p *peer) {
	// The pilot may have entered another fleet while an officer was
	// reviewing their papers. No old invitation survives a change of crew.
	b.clearMailbox(p)
	if b.crews == nil {
		b.crews = map[string]*charter{}
	}
	c := b.crews[p.team]
	if c == nil {
		c = &charter{code: p.team, policy: musterOpen, limit: sim.FleetLimit, owner: p, members: map[*peer]appointment{}, pending: map[int64]*application{}, excluded: map[string]exclusion{}}
		b.crews[p.team] = c
		c.log(callSign(p) + "　创建舰队")
	} else {
		c.log(callSign(p) + "　加入舰队")
	}
	c.members[p] = appointment{since: b.next()}
	b.countChanged(c)
	b.change(c)
}

func (b *musterBook) countChanged(c *charter) {
	// Pending offers carry current occupancy, never the membership list.
	for _, a := range c.pending {
		b.touch(a.candidate)
	}
}

func (b *musterBook) depart(p *peer) {
	c := b.crews[p.team]
	if c == nil {
		return
	}
	delete(c.members, p)
	b.touch(p)
	if len(c.members) == 0 {
		for _, a := range c.pending {
			b.finish(a, "舰队已解散")
		}
		delete(b.crews, c.code)
		return
	}
	if _, removed := c.excluded[p.pilot.ID]; !removed {
		c.log(callSign(p) + "　离开舰队")
	}
	if c.owner == p {
		// Deputies first. Among ordinary members prefer an up-to-date
		// bridge that can manage the fleet. Seats never affect seniority.
		var next *peer
		for who, j := range c.members {
			k := c.members[next]
			if next == nil || j.deputy && !k.deputy ||
				j.deputy == k.deputy && (who.musterReady && !next.musterReady ||
					who.musterReady == next.musterReady && j.since < k.since) {
				next = who
			}
		}
		b.handover(c, next)
	} else {
		b.revoke(c, p)
		b.countChanged(c)
		b.change(c)
	}
}

func (b *musterBook) handover(c *charter, next *peer) {
	// Revoke old offers, even if someone later reuses the same code or
	// becomes chief a second time. Applicants can approach the new team.
	for _, a := range c.pending {
		b.finish(a, "舰队已移交，请重新联系队长")
	}
	c.owner = next
	j := c.members[next]
	j.deputy = false
	c.members[next] = j
	c.log(callSign(next) + "　接任队长")
	b.tell(next, receipt{message: "你已接任「" + c.code + "」队长"})
	b.change(c)
}
func (b *musterBook) revoke(c *charter, p *peer) {
	for _, a := range c.pending {
		if a.issuer == p {
			b.finish(a, "签发人已离任，邀请失效")
		}
	}
}

// Validate before changing a member's session or removing them from an
// existing squad. Ordinary code entry and Finder pass through this guard.
func (c *charter) gate(p *peer, invited bool) string {
	if c == nil {
		return ""
	}
	if _, blocked := c.excluded[p.pilot.ID]; blocked {
		return "该舰队暂不接受入队"
	}
	if !invited {
		switch c.policy {
		case musterReview:
			return "该舰队需要审批，请在舰队的「入队管理」中申请"
		case musterPrivate:
			return "该舰队仅接受队长或副队长的邀请"
		}
	}
	if len(c.members) >= c.limit {
		return "舰队名额已满"
	}
	return ""
}

type musterSettings struct {
	Policy string `json:"policy"`
	Limit  int    `json:"limit"`
	Notice string `json:"notice"`
}

func (m musterSettings) valid() string {
	if m.Policy != musterOpen && m.Policy != musterReview && m.Policy != musterPrivate {
		return "请指定入队方式"
	}
	if m.Limit < 1 || m.Limit > sim.FleetLimit {
		return "人数上限为 1 到 12 人"
	}
	if utf8.RuneCountInString(m.Notice) > 160 || strings.IndexFunc(m.Notice, func(r rune) bool { return !unicode.IsPrint(r) }) >= 0 {
		return "公告限 160 个可显示字符"
	}
	return ""
}
func (f *fleets) closeRecruitment(c *charter) {
	if ad := f.rallies.byTeam[c.code]; ad != nil {
		f.rallies.withdraw(ad)
		f.muster.endListing(c, ad)
		c.log("撤下公开招募")
	}
}
func (f *fleets) configure(c *charter, m musterSettings) {
	if c.policy != m.Policy {
		// A previous public listing must not silently gain new terms.
		f.closeRecruitment(c)
		for _, a := range c.pending {
			f.muster.finish(a, "入队方式已变更，请重新联系舰队")
		}
	}
	c.policy = m.Policy
	c.notice = strings.TrimSpace(m.Notice)
	c.limit = m.Limit
	mode := map[string]string{musterOpen: "开放加入", musterReview: "申请审批", musterPrivate: "仅限邀请"}
	c.log(mode[c.policy] + "　·　上限 " + strconv.Itoa(c.limit) + " 人")
	f.muster.change(c)
}
