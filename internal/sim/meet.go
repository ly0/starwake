package sim

import (
	"errors"
	"fmt"
	"math"
	"slices"
)

// PinOffer is an immutable snapshot of an existing entry, bound to one
// recipient. Its private fields must never be sent with a public roster.
type PinOffer struct {
	from, to        string
	original, point bookmark
	spacingM        int
}

func (q PinOffer) Name() string { return q.point.Name }
func (q PinOffer) System() int  { return q.point.ID }

var (
	ErrMeetUnavailable = errors.New("目前无法与这名队友交换航标")
	ErrMeetChanged     = errors.New("原航标已删除或变更，请重新发送")
	ErrMeetHull        = errors.New("舰船尺寸已变，请重新发送编队邀请")
	ErrMeetFull        = errors.New("个人航标已满，请腾出一个位置再接收")
)

// Called only while the transport holds the fleet membership lock.
func (w *World) OfferPin(from, to string, c Command) (PinOffer, error) {
	w.mu.RLock()
	defer w.mu.RUnlock()
	p := w.registry[from]
	if from == to || p == nil || w.registry[to] == nil {
		return PinOffer{}, ErrMeetUnavailable
	}
	// Sample the receiver before taking the sender's lock. Never hold two
	// grid locks together. A larger replacement is checked on acceptance.
	other := w.registry[to]
	other.grid.Lock()
	radius := approachRadius(&other.ship)
	other.grid.Unlock()
	z := p.grid
	z.Lock()
	defer z.Unlock()
	w.hub.Lock()
	defer w.hub.Unlock()
	if w.hub.Network.muted(to, from) || w.hub.Network.muted(from, to) {
		return PinOffer{}, ErrMeetUnavailable
	}
	q := p.matchMark(c)
	if q == nil {
		return PinOffer{}, ErrMeetChanged
	}
	return PinOffer{from: from, to: to, original: *q, point: *q, spacingM: meetingSpacingM(approachRadius(&p.ship), radius)}, nil
}

// Each connected fleet member has a stable berth while they stay in
// the team. Alternating height on the ring separates adjacent arrivals.
// Only a midcourse grid is free of public objects throughout this volume.
const FleetLimit = 12

// Neighbouring unit directions are at least 0.747 apart. For unequal
// radii R and S their separation is at least 0.3735*(R+S). Reserving
// 2.7 ship radii per guest therefore also covers a mixed fleet. Leaving
// 50% around the pair allows a readable lateral passage. Store
// the advertised distance in metres, rounded up to whole hectometres.
func meetingSpacingM(host, guest float64) int {
	return 100 * int(math.Ceil(10*max(2., host+guest+.65, 1.5*(host+guest), 2.7*(guest+.06))))
}
func (q PinOffer) WingMetres() int { return max(2000, q.spacingM) }

func (q PinOffer) Wing(position int) (PinOffer, bool) {
	if q.original != q.point || !midAddress(q.point.Orbit) || position < 1 || position > FleetLimit {
		return PinOffer{}, false
	}
	x := q.point
	radius := float64(q.WingMetres()) / 1000
	if max(math.Abs(x.X), math.Abs(x.Y), math.Abs(x.Z))+radius > 48 {
		return PinOffer{}, false
	}
	ang := float64(position-1) * 2 * math.Pi / FleetLimit
	z := 0.28 * radius
	if position%2 == 0 {
		z = -z
	}
	distance := math.Sqrt(radius*radius - z*z)
	mm := func(d float64) float64 { return math.Round(d*1e6) / 1e6 }
	x.X = mm(x.X + distance*math.Cos(ang))
	x.Y = mm(x.Y + distance*math.Sin(ang))
	x.Z = mm(x.Z + z)
	x.Name = clean(fmt.Sprintf("编队 %02d · %.16s", position, x.Name), 24)
	q.point = x
	return q, true
}

// AcceptPin changes the recipient's log only. Serialize the short, explicit
// two-owner transfer with membership, checkpoints and flight commands,
// even if the two pilots are in different solar systems.
func (w *World) AcceptPin(from, to string, q PinOffer) (index int, added bool, err error) {
	w.mu.Lock()
	defer w.mu.Unlock()
	sender, p := w.registry[from], w.registry[to]
	if from == to || sender == nil || p == nil || q.from != from || q.to != to {
		return -1, false, ErrMeetUnavailable
	}
	w.hub.Lock()
	defer w.hub.Unlock()
	if w.hub.Network.muted(to, from) || w.hub.Network.muted(from, to) {
		return -1, false, ErrMeetUnavailable
	}
	if !slices.Contains(sender.Markers, q.original) {
		return -1, false, ErrMeetChanged
	}
	if q.point != q.original && q.WingMetres() < meetingSpacingM(approachRadius(&sender.ship), approachRadius(&p.ship)) {
		return -1, false, ErrMeetHull
	}
	if at := slices.Index(p.Markers, q.point); at >= 0 {
		return at, false, nil
	}
	if len(p.Markers) >= bookmarkLimit {
		return -1, false, ErrMeetFull
	}
	p.Markers = append(p.Markers, q.point)
	p.dirty()
	p.grid.fresh = true
	return len(p.Markers) - 1, true, nil
}
