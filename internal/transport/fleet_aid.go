package transport

import (
	"bytes"
	"slices"
	"time"

	"starwake/internal/sim"
)

// Commits are social acknowledgements only. They do not reserve a target,
// alter safety, launch a repair cycle or command somebody else's ship.
const distressWindow = time.Minute

type watchState struct {
	on         bool
	sent       []byte
	refresh    time.Time
	lastCall   time.Time
	lastAnswer time.Time
	call       *aidCall
}

type aidCall struct {
	ref     int64
	kind    string
	ship    sim.FleetFlight
	expires time.Time
	// Use connection identities, not pilot names, slots or fleet code.
	heard   map[*peer]bool
	answers map[*peer]sim.FleetFlight
}

type aidEvent struct {
	Type string   `json:"type"`
	Code string   `json:"code"`
	ID   string   `json:"id"`
	Ref  int64    `json:"ref"`
	Kind string   `json:"kind"`
	Left int64    `json:"left"`
	End  string   `json:"end,omitempty"`
	Crew []string `json:"crew,omitempty"`
}

// All helpers handling membership run with fleets.mu held. No request or
// telemetry packet can overtake the roster which created its membership.
func (f *fleets) noticeAid(p *peer, now time.Time, end string) {
	c := p.support.call
	e := aidEvent{Type: "aidCall", Code: p.team, ID: p.pilot.ID, Ref: c.ref, Kind: c.kind, End: end}
	if end == "" {
		e.Left = max(1, c.expires.Sub(now).Milliseconds())
	}
	w := p.server.world
	for q := range c.heard {
		if !w.Audible(q.pilot.ID, p.pilot.ID) {
			delete(c.heard, q)
			delete(c.answers, q)
			continue
		}
		e.Crew = nil
		for helper := range c.answers {
			if w.Audible(q.pilot.ID, helper.pilot.ID) {
				e.Crew = append(e.Crew, helper.pilot.ID)
			}
		}
		slices.Sort(e.Crew)
		q.enqueue(encode(e))
	}
	if end != "" {
		p.support.call = nil
	}
}

func (f *fleets) trackSupport(code string) {
	for p := range f.teams[code] {
		if p.support.on || p.support.call != nil {
			if f.monitoring == nil {
				f.monitoring = make(map[string]bool)
			}
			f.monitoring[code] = true
			return
		}
	}
	delete(f.monitoring, code)
}

func (f *fleets) stopSupport(p *peer) {
	now := time.Now()
	if p.support.call != nil {
		f.noticeAid(p, now, "left")
	}
	p.support.on, p.support.sent = false, nil
	for q := range f.teams[p.team] {
		if c := q.support.call; c != nil {
			delete(c.heard, p)
			if _, ok := c.answers[p]; ok {
				delete(c.answers, p)
				f.noticeAid(q, now, "")
			}
		}
	}
	f.trackSupport(p.team)
}

func (f *fleets) supportOrder(p *peer, c sim.Command, now time.Time) {
	f.mu.Lock()
	defer f.mu.Unlock()
	members := f.teams[p.team]
	if p.team == "" || !members[p] || c.Note != p.team {
		p.problem("当前舰队已变化，请重新打开舰队窗口")
		return
	}
	s := &p.support
	w := p.server.world
	switch c.Mode {
	case "watch", "hide":
		if on := c.Mode == "watch"; on != s.on {
			s.on, s.sent = on, nil
			f.trackSupport(p.team)
		}
	case "shield", "armor", "hull", "power":
		if c.Target != "" || c.Ref != 0 {
			p.problem("只能为本舰发出支援请求")
			return
		}
		if now.Sub(s.lastCall) < 1500*time.Millisecond {
			p.problem("请稍候再呼叫支援")
			return
		}
		a := w.FleetReadings([]string{p.pilot.ID})[p.pilot.ID]
		if !a.CanRequest() {
			p.problem("本舰当前无法接收远程支援，请检查停靠、航行、保护与核心状态")
			return
		}
		s.lastCall = now
		if s.call != nil {
			f.noticeAid(p, now, "changed")
		}
		f.nextSignal++
		s.call = &aidCall{
			ref: f.nextSignal, kind: c.Mode, expires: now.Add(distressWindow), ship: a.Flight(),
			heard: make(map[*peer]bool, len(members)), answers: make(map[*peer]sim.FleetFlight),
		}
		for other := range members {
			s.call.heard[other] = true
		}
		f.trackSupport(p.team)
		f.noticeAid(p, now, "")
	case "clear":
		if c.Target != "" || s.call == nil || s.call.ref != c.Ref {
			p.problem("该支援请求已结束")
			return
		}
		f.noticeAid(p, now, "clear")
		f.trackSupport(p.team)
	case "answer", "release":
		if now.Sub(s.lastAnswer) < 350*time.Millisecond {
			p.problem("请稍候再回应")
			return
		}
		s.lastAnswer = now
		for sender := range members {
			a := sender.support.call
			if sender == p || sender.pilot.ID != c.Target || a == nil || c.Ref != a.ref ||
				!a.heard[p] || !a.expires.After(now) || !w.Audible(p.pilot.ID, c.Target) || !w.Audible(c.Target, p.pilot.ID) {
				continue
			}
			_, answered := a.answers[p]
			if answered == (c.Mode == "answer") {
				return
			}
			if answered {
				delete(a.answers, p)
			} else {
				r := w.FleetReadings([]string{p.pilot.ID, c.Target})
				own, target := r[p.pilot.ID], r[c.Target]
				if !target.VisibleTo(own) || !target.CanRequest() || target.Flight() != a.ship {
					p.problem("需要与求援舰船同场，并且目标仍可接受支援")
					return
				}
				a.answers[p] = own.Flight()
			}
			f.noticeAid(sender, now, "")
			return
		}
		p.problem("请求已过期或无法回应")
	default:
		p.problem("未知的舰队支援指令")
	}
}

type formationHealth struct {
	Type  string             `json:"type"`
	Code  string             `json:"code"`
	Ships []sim.FleetReading `json:"ships"`
}

// Active squadrons are sampled at 2.5 Hz. Quiet readings are repeated only
// every two seconds. A hidden window creates no subscriptions by itself.
func (f *fleets) transmitSupport(now time.Time) {
	f.mu.Lock()
	defer f.mu.Unlock()
	for code := range f.monitoring {
		var w *sim.World
		ids := make([]string, 0, len(f.teams[code]))
		for p := range f.teams[code] {
			w = p.server.world
			ids = append(ids, p.pilot.ID)
		}
		if w == nil {
			delete(f.monitoring, code)
			continue
		}
		slices.Sort(ids)
		rows := w.FleetReadings(ids)
		for p := range f.teams[code] {
			own := rows[p.pilot.ID]
			if a := p.support.call; a != nil {
				if !a.expires.After(now) {
					f.noticeAid(p, now, "expired")
				} else if !own.CanRequest() || a.ship != own.Flight() {
					f.noticeAid(p, now, "unavailable")
				} else {
					changed := false
					for q, ship := range a.answers {
						r := rows[q.pilot.ID]
						if !own.VisibleTo(r) || r.Flight() != ship || !w.Audible(p.pilot.ID, q.pilot.ID) || !w.Audible(q.pilot.ID, p.pilot.ID) {
							delete(a.answers, q)
							changed = true
						}
					}
					if changed {
						f.noticeAid(p, now, "")
					}
				}
			}
			if !p.support.on {
				continue
			}
			event := formationHealth{Type: "fleetVitals", Code: code, Ships: make([]sim.FleetReading, 0, len(ids))}
			for _, id := range ids {
				if r := rows[id]; id != p.pilot.ID && r.VisibleTo(own) && w.Audible(p.pilot.ID, id) {
					event.Ships = append(event.Ships, r)
				}
			}
			payload := encode(event)
			if now.Before(p.support.refresh) && bytes.Equal(payload, p.support.sent) {
				continue
			}
			p.enqueue(payload)
			p.support.sent, p.support.refresh = payload, now.Add(2*time.Second)
		}
		f.trackSupport(code)
	}
}
