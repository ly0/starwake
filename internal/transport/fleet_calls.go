package transport

import (
	"time"

	"starwake/internal/sim"
)

// Numbers are short-lived visual handles. Only the server reference can
// identify a call. All state, including rate limits, lives under fleets.mu.
const (
	callDuration  = time.Minute
	personalCalls = 3
)

type callBoard [sim.FleetLimit]*targetCall

type callListener struct {
	ship     sim.FleetFlight
	answered bool
	sent     bool
	mask     uint16
}

type targetCall struct {
	issuer  *peer
	expires time.Time
	bearing sim.FleetBearing
	message callEvent
	heard   map[*peer]*callListener // fixed at publication, can only shrink
}

type callEvent struct {
	Type   string   `json:"type"`
	Code   string   `json:"code"`
	ID     string   `json:"id"`
	Target string   `json:"target"`
	Name   string   `json:"name,omitempty"`
	Kind   string   `json:"kind,omitempty"`
	Class  int      `json:"class,omitempty"`
	Origin int      `json:"origin"`
	Orbit  int      `json:"orbit"`
	Slot   int      `json:"slot"`
	Ref    int64    `json:"ref"`
	Left   int64    `json:"left"`
	End    string   `json:"end,omitempty"`
	Crew   []string `json:"crew,omitempty"`
}

type callRadio struct {
	ids   []string
	seats [sim.FleetLimit + 1]string
	links [sim.FleetLimit + 1]uint16
}

func (f *fleets) frequency(code string) (r callRadio) {
	var w *sim.World
	for p := range f.teams[code] {
		w = p.server.world
		r.ids = append(r.ids, p.pilot.ID)
		r.seats[p.seat] = p.pilot.ID
	}
	if w != nil {
		r.links = w.FleetRadio(r.seats)
	}
	return
}

func (a *targetCall) finish(reason string) {
	m := a.message
	m.End = reason
	m.Name, m.Kind, m.Class = "", "", 0
	data := encode(m)
	for q := range a.heard {
		q.enqueue(data)
	}
}

func (a *targetCall) sample(r *callRadio, now time.Time) bool {
	if !a.expires.After(now) {
		a.finish("expired")
		return false
	}
	m := a.message
	b, near := a.issuer.server.world.FleetPlot(m.ID, m.Target, m.Origin, m.Orbit, r.ids)
	if ship, ok := near[m.ID]; b != a.bearing || !ok || ship != a.heard[a.issuer].ship {
		a.finish("lost")
		return false
	}
	for q, v := range a.heard {
		if ship, ok := near[q.pilot.ID]; !ok || v.ship != ship || r.links[q.seat]&(1<<a.issuer.seat) == 0 {
			delete(a.heard, q)
			m.End = "lost"
			m.Name, m.Kind, m.Class = "", "", 0
			q.enqueue(encode(m))
		}
	}
	return true
}

// Coalesce concurrent acknowledgements into at most one delta per listener
// per tick. A mute also removes a respondent from other people's counters.
func (a *targetCall) deliver(r *callRadio, now time.Time) {
	var replies uint16
	for q, v := range a.heard {
		if v.answered {
			replies |= 1 << q.seat
		}
	}
	m := a.message
	m.Left = max(1, a.expires.Sub(now).Milliseconds())
	for q, v := range a.heard {
		mask := replies & r.links[q.seat]
		if v.sent && mask == v.mask {
			continue
		}
		m.Crew = nil
		for i, id := range r.seats {
			if mask&(1<<i) != 0 {
				m.Crew = append(m.Crew, id)
			}
		}
		q.enqueue(encode(m))
		v.sent, v.mask = true, mask
	}
}

func (f *fleets) transmitCalls(now time.Time) {
	f.mu.Lock()
	defer f.mu.Unlock()
	for code, board := range f.calls {
		r := f.frequency(code)
		active := false
		for i, a := range board {
			if a == nil {
				continue
			}
			if !a.sample(&r, now) {
				board[i] = nil
				continue
			}
			a.deliver(&r, now)
			active = true
		}
		if !active {
			delete(f.calls, code)
		}
	}
}

func (f *fleets) stopCalls(p *peer) {
	board := f.calls[p.team]
	if board == nil {
		return
	}
	active := false
	for i, a := range board {
		if a == nil {
			continue
		}
		if a.issuer == p {
			a.finish("left")
			board[i] = nil
		} else {
			delete(a.heard, p)
			active = true
		}
	}
	if !active {
		delete(f.calls, p.team)
	}
}

func (f *fleets) callOrder(p *peer, c sim.Command, now time.Time) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if p.team == "" || !f.teams[p.team][p] || c.Note != p.team {
		p.problem("请先确认当前舰队")
		return
	}
	if c.Target == "" || len(c.Target) > 64 || len(c.Mode) > 12 {
		p.problem("无效的报靶目标")
		return
	}
	if c.Mode == "post" && c.Ref == 0 {
		if now.Sub(p.lastMark) < 750*time.Millisecond {
			p.problem("请稍候再报靶")
			return
		}
		p.lastMark = now
		f.postCall(p, c, now)
		return
	}
	if board := f.calls[p.team]; board != nil && c.Ref > 0 {
		for i, a := range board {
			if a == nil || a.message.Ref != c.Ref || a.message.Target != c.Target || a.heard[p] == nil {
				continue
			}
			r := f.frequency(p.team)
			if !a.sample(&r, now) {
				board[i] = nil
				break
			}
			if c.Mode == "clear" && a.issuer == p {
				a.finish("clear")
				board[i] = nil
				return
			}
			if (c.Mode == "ack" || c.Mode == "release") && a.issuer != p && a.heard[p] != nil {
				// Receipts are coalesced on the simulation tick. An immediate
				// correction must win even just after a status update.
				a.heard[p].answered = c.Mode == "ack"
				return
			}
			break
		}
	}
	p.problem("报靶已结束或无法操作")
}

func (f *fleets) postCall(p *peer, c sim.Command, now time.Time) {
	r := f.frequency(p.team)
	b, near := p.server.world.FleetPlot(p.pilot.ID, c.Target, c.Origin, c.Item, r.ids)
	if _, ok := near[p.pilot.ID]; !ok {
		p.problem("只能在太空中指示同场可见的其他目标")
		return
	}
	if f.calls == nil {
		f.calls = make(map[string]*callBoard)
	}
	board := f.calls[p.team]
	if board == nil {
		board = &callBoard{}
		f.calls[p.team] = board
	}
	slot, own := -1, 0
	for i, a := range board {
		if a != nil && !a.sample(&r, now) {
			board[i] = nil
			a = nil
		}
		if a == nil {
			if slot < 0 {
				slot = i
			}
			continue
		}
		if a.bearing == b && a.heard[p] != nil {
			p.problem("目标已有舰队报靶")
			return
		}
		if a.issuer == p {
			own++
		}
	}
	if slot < 0 || own >= personalCalls {
		p.problem("每人最多同时报靶 3 个，全队 12 个。可先撤回旧报靶")
		return
	}
	f.nextSignal++
	a := &targetCall{
		issuer: p, bearing: b, expires: now.Add(callDuration), heard: make(map[*peer]*callListener, len(near)),
		message: callEvent{Type: "fleetCall", Code: p.team, ID: p.pilot.ID, Target: c.Target, Name: b.Name, Kind: b.Kind, Class: b.Class, Origin: c.Origin, Orbit: c.Item, Slot: slot + 1, Ref: f.nextSignal},
	}
	for q := range f.teams[p.team] {
		if ship, ok := near[q.pilot.ID]; ok && r.links[p.seat]&(1<<q.seat) != 0 {
			a.heard[q] = &callListener{ship: ship}
		}
	}
	board[slot] = a
	a.deliver(&r, now)
}
