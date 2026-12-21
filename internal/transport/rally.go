package transport

import (
	"crypto/rand"
	"fmt"
	"slices"
	"time"

	"starwake/internal/sim"
)

const rallyRoles = 7
const rallySpan = 30 * time.Minute

// Like squads, adverts live only for the current session. A listing never
// contains the squad code, an orbit, a pilot ID or names of other members.
// All fields in this file except the prepared travel map are under fleets.mu.
type rallyAd struct {
	id               int64
	star, plan, need int
	owner            *peer
	expires          int64
	roles            map[*peer]int
}
type rallyBook struct {
	serial int64
	byTeam map[string]*rallyAd
	byStar map[int]map[int64]*rallyAd
}
type rallyListing struct {
	Limit   int             `json:"limit,omitempty"`
	Review  bool            `json:"review,omitempty"`
	Applied bool            `json:"applied,omitempty"`
	ID      int64           `json:"id"`
	Star    int             `json:"star"`
	Plan    int             `json:"plan"`
	Name    string          `json:"name"`
	Until   int64           `json:"until"`
	Need    int             `json:"need"`
	Count   int             `json:"count"`
	Roles   [rallyRoles]int `json:"roles"`
	Jumps   int             `json:"jumps"`
	Mine    bool            `json:"mine,omitempty"`
	Aboard  bool            `json:"aboard,omitempty"`
	Role    int             `json:"role,omitempty"`
}

func (a *rallyAd) visibleTo(p *peer) bool {
	w := p.server.world
	return w.Audible(p.pilot.ID, a.owner.pilot.ID) && w.Audible(a.owner.pilot.ID, p.pilot.ID)
}

type rallyView struct {
	Type    string         `json:"type"`
	Records []rallyListing `json:"records"`
	Limit   int            `json:"limit"`
	Star    int            `json:"star"`
	Now     int64          `json:"now"`
	Done    string         `json:"done,omitempty"`
	Message string         `json:"message,omitempty"`
	Barred  string         `json:"barred,omitempty"`
}

func (b *rallyBook) withdraw(a *rallyAd) {
	delete(b.byTeam, a.owner.team)
	delete(b.byStar[a.star], a.id)
	if len(b.byStar[a.star]) == 0 {
		delete(b.byStar, a.star)
	}
}
func (b *rallyBook) depart(p *peer) {
	if a := b.byTeam[p.team]; a != nil {
		if a.owner == p {
			b.withdraw(a)
		} else {
			delete(a.roles, p)
		}
	}
}
func (b *rallyBook) open(p *peer, c sim.Command, star int, t time.Time) {
	if b.byTeam == nil {
		b.byTeam = map[string]*rallyAd{}
		b.byStar = map[int]map[int64]*rallyAd{}
	}
	if b.byStar[star] == nil {
		b.byStar[star] = map[int64]*rallyAd{}
	}
	b.serial = max(t.UnixMicro(), b.serial+1)
	a := &rallyAd{id: b.serial, star: star, plan: c.Value, need: c.Lane, owner: p, expires: t.Add(rallySpan).Unix(), roles: map[*peer]int{p: c.Slot}}
	b.byStar[star][a.id] = a
	b.byTeam[p.team] = a
}
func (f *fleets) relayRally(p *peer, c sim.Command, area sim.RallyArea, t time.Time) string {
	b := &f.rallies
	if c.Mode == "list" {
		return ""
	}
	now := t.Unix()
	ad := b.byTeam[p.team]
	if ad != nil && ad.expires <= now {
		b.withdraw(ad)
		ad = nil
	}
	if c.Mode == "close" {
		if ad == nil || ad.owner != p || ad.id != c.Ref {
			return "只有发布者能撤下本条招募"
		}
		b.withdraw(ad)
		f.muster.endListing(f.muster.crews[p.team], ad)
		return ""
	}
	if c.Slot < 1 || c.Slot > rallyRoles {
		return "请选择本次分工"
	}
	if c.Mode == "role" {
		if ad == nil || ad.id != c.Ref {
			return "招募已结束"
		}
		ad.roles[p] = c.Slot
		return ""
	}
	if area.Barred != "" {
		return area.Barred
	}
	if area.Star < 0 || c.Origin != area.Star+1 {
		return "所在星系已变化，请刷新"
	}
	switch c.Mode {
	case "post":
		if c.Ref != 0 || c.Value <= 0 || c.Lane < 1 || c.Lane > rallyRoles {
			return "请选择行动和所需岗位"
		}
		if ad != nil {
			return "当前舰队已有招募"
		}
		// A multi-pilot listing needs a fresh confirmation from its
		// chief. Older bridges can still post a one-pilot public group.
		if p.team != "" {
			crew := f.muster.crews[p.team]
			if crew == nil || crew.owner != p {
				return "只有队长能发布招募"
			}
			if crew.policy == musterPrivate {
				return "仅限邀请的舰队不能公开招募"
			}
			if (c.RunID != 0 || len(crew.members) > 1 || crew.policy != musterOpen) && c.RunID != crew.stamp {
				return "舰队已变更，请重新确认招募方式"
			}
		} else if c.RunID != 0 {
			return "请先确认当前舰队"
		}
		if p.team == "" {
			for {
				var entropy [6]byte
				_, err := rand.Read(entropy[:])
				if err != nil {
					return "暂时无法分配代号"
				}
				code := fmt.Sprintf("集结%x", entropy)
				if len(f.teams[code]) == 0 {
					if why := f.enlist(p, code); why != "" {
						return why
					}
					break
				}
			}
		}
		b.open(p, c, area.Star, t)
		return ""
	case "join", "apply":
		if p.team != "" {
			return "你已在舰队中，请先离队"
		}
		a := b.byStar[c.Item][c.Ref]
		if a == nil || a.expires <= now || a.plan != c.Value || !a.visibleTo(p) {
			return "招募信息已更新"
		}
		if _, reachable := area.Gates[a.star]; !reachable {
			return "当前舰船无法在五跳内抵达集结星系"
		}
		code := a.owner.team
		if code == "" || b.byTeam[code] != a || !f.teams[code][a.owner] {
			return "发起人已离开"
		}
		if len(f.teams[code]) >= sim.FleetLimit {
			return "舰队名额已满"
		}
		if c.Mode == "apply" {
			return f.muster.apply(p, f.muster.crews[code], a, c.Slot, t)
		}
		if why := f.enlist(p, code); why != "" {
			return why
		}
		a.roles[p] = c.Slot
		return ""
	}
	return "未知招募操作"
}
func (f *fleets) collectRallies(p *peer, area sim.RallyArea, now int64) rallyView {
	out := rallyView{Type: "rally", Records: []rallyListing{}, Limit: sim.FleetLimit, Star: area.Star, Now: now, Barred: area.Barred}
	b := &f.rallies
	add := func(a *rallyAd, jumps int) {
		if a.expires <= now {
			b.withdraw(a)
			return
		}
		code := a.owner.team
		me := code == p.team
		if !me && !a.visibleTo(p) {
			return
		}
		x := rallyListing{ID: a.id, Star: a.star, Plan: a.plan, Need: a.need, Until: a.expires, Count: len(f.teams[code]), Jumps: jumps, Mine: a.owner == p, Aboard: me, Role: a.roles[p]}
		if crew := f.muster.crews[code]; crew != nil {
			if _, excluded := crew.excluded[p.pilot.ID]; excluded {
				return
			}
			x.Limit = crew.limit
			x.Review = crew.policy == musterReview
			x.Applied = pending(crew, p)
		}
		a.owner.pilot.mu.Lock()
		x.Name = a.owner.pilot.Name
		a.owner.pilot.mu.Unlock()
		for member, role := range a.roles {
			if f.teams[code][member] {
				x.Roles[role-1]++
			}
		}
		out.Records = append(out.Records, x)
	}
	for star, jumps := range area.Gates {
		for _, a := range b.byStar[star] {
			add(a, jumps)
		}
	}
	if a := b.byTeam[p.team]; a != nil {
		if _, here := area.Gates[a.star]; !here {
			add(a, -1)
		}
	}
	slices.SortFunc(out.Records, func(a, b rallyListing) int {
		if a.Aboard != b.Aboard {
			if a.Aboard {
				return -1
			}
			return 1
		}
		if a.Jumps != b.Jumps {
			return a.Jumps - b.Jumps
		}
		if a.ID > b.ID {
			return -1
		}
		if a.ID < b.ID {
			return 1
		}
		return 0
	})
	if len(out.Records) > 64 {
		out.Records = out.Records[:64]
	}
	return out
}

func (f *fleets) rallyOrder(p *peer, c sim.Command, at time.Time) {
	plan := 0
	if c.Mode == "post" {
		plan = c.Value
	}
	area := p.server.world.RallyScope(p.pilot.ID, plan)
	f.mu.Lock()
	f.muster.expire(at)
	msg := f.relayRally(p, c, area, at)
	out := f.collectRallies(p, area, at.Unix())
	f.muster.flush(at)
	f.mu.Unlock()
	if msg == "" {
		out.Done = c.Mode
	} else {
		out.Message = msg
	}
	p.enqueue(encode(out))
}
