package transport

import (
	"slices"
	"strings"
	"sync"
	"time"

	"starwake/internal/sim"
)

// A temporary squad, keyed by exact name across all sectors.
// Joining a code gives nobody the right to fly another pilot’s ship.
type fleets struct {
	mu         sync.Mutex
	teams      map[string]map[*peer]bool
	nextInvite int64
	nextSignal int64
	calls      map[string]*callBoard
	monitoring map[string]bool // fleets with an open watch or a live call
	nextFlight int64
	flights    map[string]*departure
	rallies    rallyBook
	muster     musterBook
}

func (f *fleets) change(p *peer, code string) {
	code = strings.TrimSpace(code)
	if code != "" && !validName(code) {
		p.problem("舰队代号限 1–14 个文字、数字、空格、短横线或下划线")
		return
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	defer f.muster.flush(time.Now())
	if why := f.enlist(p, code); why != "" {
		p.problem(why)
	}
}

// Caller holds f.mu. Both code entry and Finder admission assign seats here.
func (f *fleets) enlist(p *peer, code string) string {
	return f.admit(p, code, false)
}

func (f *fleets) admit(p *peer, code string, invited bool) string {
	if code == p.team {
		f.roster(code, p)
		return ""
	}
	if len(f.teams[code]) >= sim.FleetLimit {
		return "舰队已满，最多容纳 12 人"
	}
	if why := f.muster.crews[code].gate(p, invited); why != "" {
		return why
	}
	kind := "team"
	if code == "" {
		kind = "leave"
	} else if p.team == "" {
		kind = "join"
	}
	if why := p.server.world.ChangeFleet(p.pilot.ID, kind); why != "" {
		return why
	}
	f.assign(p, code)
	return ""
}

// The initial three-seat crew of an isolated training world is already
// aboard at login. All live roster changes go through enlist.
func (f *fleets) assign(p *peer, code string) {
	f.remove(p)
	if code == "" {
		f.roster(code, p)
		return
	}
	if f.teams == nil {
		f.teams = make(map[string]map[*peer]bool)
	}
	if f.teams[code] == nil {
		f.teams[code] = make(map[*peer]bool)
	}
	var used [sim.FleetLimit + 1]bool
	for member := range f.teams[code] {
		used[member.seat] = true
	}
	for p.seat = 1; used[p.seat]; p.seat++ {
	}
	p.team = code
	f.teams[code][p] = true
	f.muster.arrived(p)
	f.roster(code, nil)
}

func (f *fleets) leave(p *peer) {
	f.mu.Lock()
	defer f.mu.Unlock()
	p.musterReady = false
	f.muster.clearMailbox(p)
	f.remove(p)
	f.muster.flush(time.Now())
}

func (f *fleets) remove(p *peer) {
	if code := p.team; code != "" {
		f.muster.depart(p)
		f.rallies.depart(p)
		f.stopSupport(p)
		f.stopCalls(p)
		f.stepOut(p)
		p.team = ""
		p.seat = 0
		p.invitations = nil
		for other := range f.teams[code] {
			delete(other.invitations, p)
		}
		delete(f.teams[code], p)
		if len(f.teams[code]) == 0 {
			delete(f.teams, code)
		} else {
			f.roster(code, nil)
		}
	}
}

func (f *fleets) refresh(p *peer, notifyAll bool) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if notifyAll {
		f.roster(p.team, nil)
	} else {
		f.roster(p.team, p)
	}
}

// Called with f.mu held. The requesting pilot can poll to refresh locations.
func (f *fleets) roster(code string, recipient *peer) {
	members := make([]map[string]any, 0, len(f.teams[code]))
	for p := range f.teams[code] {
		a := p.pilot
		a.mu.Lock()
		name := a.Name
		a.mu.Unlock()
		sector, orbit, moving, leg := p.server.world.FormationPosition(a.ID)
		member := map[string]any{"id": a.ID, "name": name, "sector": sector, "orbit": orbit, "seat": p.seat}
		if moving {
			member["moving"] = true
		}
		if leg != nil {
			member["leg"] = leg
		}
		members = append(members, member)
	}
	now := time.Now()
	var common, confirmed []byte
	deliver := func(p *peer) {
		offers := f.pending(p, now)
		d := f.flights[code]
		cache := &common
		if d != nil && len(d.plot.Offsets) > 0 && slices.Contains(d.pilots, p) {
			cache = &confirmed
		}
		if len(offers) == 0 && *cache != nil {
			p.enqueue(*cache)
			return
		}
		msg := map[string]any{"type": "fleet", "code": code, "members": members}
		if d != nil {
			msg["wing"] = d
			if cache == &confirmed {
				msg["wingPlot"] = d.plot
			}
		}
		if len(offers) > 0 {
			msg["meet"] = offers
		}
		data := encode(msg)
		if len(offers) == 0 {
			*cache = data
		}
		p.enqueue(data)
	}
	if recipient != nil {
		deliver(recipient)
		return
	}
	for p := range f.teams[code] {
		deliver(p)
	}
}

func (f *fleets) publish(sender *peer, payload []byte) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if sender.team == "" {
		sender.problem("请先加入舰队")
		return
	}
	for p := range f.teams[sender.team] {
		if p.server.world.Audible(p.pilot.ID, sender.pilot.ID) {
			p.enqueue(payload)
		}
	}
}
