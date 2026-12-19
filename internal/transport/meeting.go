package transport

import (
	"cmp"
	"slices"
	"time"

	"starwake/internal/sim"
)

const inviteDuration = 5 * time.Minute

type invitation struct {
	id    int64
	point sim.PinOffer
	until time.Time
}

// No orbit or pilot coordinate is sent before acceptance. An invitation
// belongs to the current pair of connections, never to the reusable code.
type invitationPreview struct {
	Ref    int64  `json:"ref"`
	Other  string `json:"other"`
	Title  string `json:"title"`
	Sector int    `json:"sector"`
	Sent   bool   `json:"sent"`
	Wing   int    `json:"wing,omitempty"`
	WingM  int    `json:"wingM,omitempty"`
	Left   int64  `json:"left"`
}

func (f *fleets) pending(p *peer, now time.Time) []invitationPreview {
	var result []invitationPreview
	appendIfLive := func(sender, receiver, partner *peer) {
		q, ok := sender.invitations[receiver]
		if !ok {
			return
		}
		if !q.until.After(now) {
			delete(sender.invitations, receiver)
			return
		}
		seat, spacing := 0, 0
		if _, ok := q.point.Wing(receiver.seat); ok {
			seat = receiver.seat
			if q.point.WingMetres() != 2000 {
				spacing = q.point.WingMetres()
			}
		}
		result = append(result, invitationPreview{
			Wing: seat, WingM: spacing,
			Ref: q.id, Other: partner.pilot.ID, Title: q.point.Name(),
			Sector: q.point.System(), Sent: sender == p, Left: q.until.Sub(now).Milliseconds(),
		})
	}
	for other := range f.teams[p.team] {
		if other != p {
			appendIfLive(p, other, other)
			appendIfLive(other, p, other)
		}
	}
	slices.SortFunc(result, func(a, b invitationPreview) int { return cmp.Compare(b.Ref, a.Ref) })
	return result
}

func (p *peer) meetNotice(kind string, partner *peer, offer invitation, index int) {
	p.enqueue(encode(map[string]any{
		"type": "meeting", "code": p.team, "event": kind, "other": partner.pilot.ID,
		"ref": offer.id, "title": offer.point.Name(), "sector": offer.point.System(), "index": index,
	}))
}

func (f *fleets) meet(p *peer, c sim.Command, now time.Time) {
	f.mu.Lock()
	defer f.mu.Unlock()
	var other *peer
	if p.team != "" && f.teams[p.team][p] {
		for q := range f.teams[p.team] {
			if p != q && q.pilot.ID == c.Target {
				other = q
				break
			}
		}
	}
	if other == nil {
		p.problem("请先选择一名同队飞行员")
		return
	}
	refresh := func() {
		f.roster(p.team, p)
		f.roster(other.team, other)
	}
	world := p.server.world
	if c.Mode == "offer" {
		if previous, ok := p.invitations[other]; ok && previous.until.After(now) {
			p.problem("已有等待这名队友接收的航标")
			return
		}
		point, err := world.OfferPin(p.pilot.ID, other.pilot.ID, c)
		if err != nil {
			p.problem(err.Error())
			return
		}
		if p.invitations == nil {
			p.invitations = make(map[*peer]invitation)
		}
		f.nextInvite++
		q := invitation{id: f.nextInvite, point: point, until: now.Add(inviteDuration)}
		p.invitations[other] = q
		p.meetNotice("sent", other, q, -1)
		other.meetNotice("offered", p, q, -1)
		refresh()
		return
	}

	sender, receiver := other, p
	switch c.Mode {
	case "cancel":
		sender, receiver = p, other
	case "accept", "decline", "wing":
	default:
		p.problem("未知会合指令")
		return
	}
	q, ok := sender.invitations[receiver]
	if !ok || q.id != c.Ref || !q.until.After(now) {
		if ok && !q.until.After(now) {
			delete(sender.invitations, receiver)
		}
		p.problem("此邀请已失效，请核对列表")
		f.roster(p.team, p)
		return
	}
	switch c.Mode {
	case "accept", "wing":
		if c.Mode == "wing" {
			slot, ok := q.point.Wing(receiver.seat)
			if !ok {
				p.problem("此航标没有可用的编队位置")
				return
			}
			q.point = slot
		}
		index, fresh, err := world.AcceptPin(sender.pilot.ID, receiver.pilot.ID, q.point)
		if err == sim.ErrMeetFull {
			p.problem(err.Error())
			return
		}
		if err != nil {
			receiver.problem(err.Error())
			sender.meetNotice("invalid", receiver, q, -1)
		} else {
			status := "saved"
			if !fresh {
				status = "existing"
			}
			receiver.meetNotice(status, sender, q, index)
			sender.meetNotice("received", receiver, q, -1)
		}
	case "cancel":
		sender.meetNotice("withdrawn", receiver, q, -1)
		receiver.meetNotice("cancelled", sender, q, -1)
	case "decline":
		receiver.meetNotice("ignored", sender, q, -1)
		sender.meetNotice("declined", receiver, q, -1)
	}
	delete(sender.invitations, receiver)
	refresh()
}
