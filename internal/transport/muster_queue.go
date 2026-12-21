package transport

import (
	"container/heap"
	"time"
)

// A ticket is held by a single candidate and one charter. Officers and
// candidates see different projections. No ticket contains a fleet roster.
type application struct {
	ref       int64
	crew      *charter
	candidate *peer
	issuer    *peer // nil while awaiting approval
	ad        *rallyAd
	role      int
	offered   bool // direct invitation, as opposed to an approved application
	until     time.Time
	index     int
}

type deadlines []*application

func (d deadlines) Len() int           { return len(d) }
func (d deadlines) Less(i, j int) bool { return d[i].until.Before(d[j].until) }
func (d deadlines) Swap(i, j int) {
	d[i], d[j] = d[j], d[i]
	d[i].index, d[j].index = i, j
}
func (d *deadlines) Push(v any) {
	a := v.(*application)
	a.index = len(*d)
	*d = append(*d, a)
}
func (d *deadlines) Pop() any {
	n := len(*d) - 1
	a := (*d)[n]
	(*d)[n] = nil
	*d = (*d)[:n]
	a.index = -1
	return a
}

func (b *musterBook) unlink(a *application) {
	delete(a.crew.pending, a.ref)
	delete(a.candidate.mailbox, a.ref)
	heap.Remove(&b.due, a.index)
	b.touch(a.candidate)
	b.updateDesk(a.crew)
}
func (b *musterBook) finish(a *application, msg string) {
	b.unlink(a)
	if msg != "" {
		b.tell(a.candidate, receipt{message: msg})
	}
}
func (b *musterBook) clearMailbox(p *peer) {
	for _, a := range p.mailbox {
		b.unlink(a)
	}
	p.mailbox = nil
}
func (b *musterBook) endListing(c *charter, ad *rallyAd) {
	if c == nil {
		return
	}
	for _, a := range c.pending {
		if a.ad == ad {
			b.finish(a, "本次公开招募已结束")
		}
	}
}
func (b *musterBook) expire(now time.Time) {
	for len(b.due) > 0 && !now.Before(b.due[0].until) {
		b.unlink(b.due[0])
	}
}
func (f *fleets) expireMuster(now time.Time) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.muster.expire(now)
	f.muster.flush(now)
}

// Called after an address book edit, with the simulation lock released.
// Revoked offers must not reappear after unmuting. Inspect this pilot's
// two bounded queues only. A deputy's personal mute does not deny the chief
// independent review of another pilot's outstanding application.
func (f *fleets) contactChanged(p *peer, now time.Time) {
	f.mu.Lock()
	defer f.mu.Unlock()
	b := &f.muster
	check := func(a *application) {
		if !a.visible(a.candidate) {
			b.unlink(a)
		}
	}
	for _, a := range p.mailbox {
		check(a)
	}
	if c := b.crews[p.team]; c != nil && c.officer(p) {
		for _, a := range c.pending {
			check(a)
		}
		b.touch(p)
	}
	b.flush(now)
}

func (a *application) visible(p *peer) bool {
	return linked(p, a.candidate) && linked(a.crew.owner, a.candidate) && (a.issuer == nil || linked(a.issuer, a.candidate))
}
func (a *application) bind(b *musterBook, now time.Time) {
	a.ref = b.next()
	a.until = now.Add(requestLife)
	if a.issuer != nil {
		a.until = now.Add(offerLife)
	}
	if a.ad != nil && a.ad.expires <= a.until.Unix() {
		a.until = time.Unix(a.ad.expires, 0)
	}
	p := a.candidate
	if p.mailbox == nil {
		p.mailbox = map[int64]*application{}
	}
	p.mailbox[a.ref] = a
	a.crew.pending[a.ref] = a
	heap.Push(&b.due, a)
	b.touch(p)
	b.updateDesk(a.crew)
}

const unavailable = "对方当前无法接收邀请"
const noReview = "该舰队当前不接受申请"
const oldPaper = "邀请或申请已结束，请查看最新消息"

func pending(c *charter, p *peer) bool {
	for _, a := range p.mailbox {
		if a.crew == c {
			return true
		}
	}
	return false
}

func (b *musterBook) apply(p *peer, c *charter, ad *rallyAd, role int, now time.Time) string {
	if p.team != "" {
		return "请先离开当前舰队"
	}
	if !p.musterReady || c == nil || c.policy != musterReview || !linked(p, c.owner) {
		return noReview
	}
	if _, blocked := c.excluded[p.pilot.ID]; blocked {
		return noReview
	}
	if len(c.members) >= c.limit {
		return "舰队名额已满"
	}
	if pending(c, p) {
		return "已有待处理的邀请或申请"
	}
	if len(p.mailbox) >= pilotQueue || len(c.pending) >= fleetQueue {
		return "待处理名额已满，请稍后再试"
	}
	if p.nextRequest.After(now) {
		return "请稍后再申请"
	}
	p.nextRequest = now.Add(3 * time.Second)
	a := &application{crew: c, candidate: p, ad: ad, role: role}
	a.bind(b, now)
	return ""
}

func (b *musterBook) invite(p *peer, c *charter, id string, now time.Time) string {
	if p.nextInvite.After(now) {
		return "请稍后再邀请"
	}
	p.nextInvite = now.Add(time.Second)
	if len(c.members) >= c.limit || len(c.pending) >= fleetQueue {
		return "舰队或邀请名额已满"
	}
	target, ok := p.server.clients.Load(id)
	if !ok {
		return unavailable
	}
	q := target.(*peer)
	if q == p || !q.musterReady || q.team != "" || q.quiet || q.server != p.server ||
		len(q.mailbox) >= pilotQueue || !linked(p, q) || !linked(c.owner, q) ||
		c.gate(q, true) != "" || q.nextOffer[c.code].After(now) {
		return unavailable
	}
	if pending(c, q) {
		return "这名驾驶员已有待处理的邀请或申请"
	}
	a := &application{crew: c, candidate: q, issuer: p, offered: true}
	a.bind(b, now)
	b.tell(q, receipt{message: callSign(p) + " 邀请你加入舰队　·　按 F 查看"})
	return ""
}

// A declined invitation silences further offers from that same squad
// briefly. This limit belongs to the current connection, just like quiet.
func (p *peer) decline(code string, now time.Time) {
	if p.nextOffer == nil {
		p.nextOffer = map[string]time.Time{}
	}
	for k, v := range p.nextOffer {
		if !now.Before(v) {
			delete(p.nextOffer, k)
		}
	}
	if len(p.nextOffer) < refusalMax {
		p.nextOffer[code] = now.Add(offerLife)
	}
}
func (f *fleets) review(p *peer, c *charter, mode string, ref int64, now time.Time) string {
	a := c.pending[ref]
	if a == nil || !a.visible(p) {
		return oldPaper
	}
	if mode == "cancel" {
		if a.issuer == nil || (p != a.issuer && p != c.owner) {
			return "只有签发人或队长能撤回邀请"
		}
		f.muster.finish(a, "入队邀请已撤回")
		return ""
	}
	if a.issuer != nil {
		return oldPaper
	}
	if mode == "reject" {
		f.muster.finish(a, "本次入队申请未通过")
		return ""
	}
	if why := c.gate(a.candidate, true); why != "" {
		return why
	}
	// A delayed cancel or replay of the old application must not confirm
	// approval on the applicant's behalf. Issue a new one-use reference.
	f.muster.unlink(a)
	a.issuer = p
	a.bind(&f.muster, now)
	f.muster.tell(a.candidate, receipt{message: "入队申请已通过　·　按 F 确认"})
	return ""
}

func (f *fleets) respond(p *peer, mode string, ref int64, now time.Time) string {
	a := p.mailbox[ref]
	if a == nil || a.candidate != p {
		return oldPaper
	}
	c := a.crew
	if mode == "decline" || mode == "withdraw" {
		if (a.issuer == nil) != (mode == "withdraw") {
			return oldPaper
		}
		if a.issuer != nil {
			p.decline(c.code, now)
			if a.visible(p) {
				f.muster.tell(a.issuer, receipt{message: callSign(p) + " 已婉拒邀请"})
			}
		}
		f.muster.unlink(a)
		return ""
	}
	if a.issuer == nil {
		return "请等待舰队审批"
	}
	if p.team != "" || !a.visible(p) || !a.issuer.musterReady || !c.officer(a.issuer) ||
		f.muster.crews[c.code] != c || !f.teams[c.code][a.issuer] || !now.Before(a.until) {
		f.muster.unlink(a)
		return oldPaper
	}
	if a.ad != nil {
		if f.rallies.byTeam[c.code] != a.ad || a.ad.expires <= now.Unix() || !a.ad.visibleTo(p) {
			f.muster.unlink(a)
			return "招募已结束"
		}
		area := p.server.world.RallyScope(p.pilot.ID, 0)
		if area.Barred != "" {
			return area.Barred
		}
		if _, ok := area.Gates[a.ad.star]; !ok {
			return "集合点已超出可达的五跳范围"
		}
	}
	// Recheck all seats and the same session timer as code entry. A full
	// squad or a busy ship must not consume an unexpired invitation.
	if why := f.admit(p, c.code, true); why != "" {
		return why
	}
	if a.ad != nil {
		a.ad.roles[p] = a.role
	}
	return ""
}
