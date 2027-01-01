package sim

import "fmt"

// A sealed exercise nominates two real pilots and an existing port. No
// command can create this assignment or change a normal universe into one.
type siegeMission struct {
	Post    int64  `json:"post"`
	Lead    string `json:"lead"`
	Hostile string `json:"hostile"`
}

const (
	siegeStructure   = 1020000
	siegeRounds      = 15
	siegeCommandHull = 156
	siegeTitan       = 199
	siegeLine        = 56
	siegeVan         = 40
)

type siegeReport struct {
	Post     int64  `json:"post"`
	Lead     string `json:"lead"`
	Hostile  string `json:"hostile,omitempty"`
	Order    string `json:"order"`
	Focus    string `json:"focus,omitempty"`
	Result   string `json:"result,omitempty"`
	Strength [2]int `json:"strength"`
	Escorts  int    `json:"escorts"`
	Medics   int    `json:"medics"`
	Wave     int    `json:"wave"`
	Tick     int    `json:"tick"`
	Initial  int    `json:"initial"`
	Left     int    `json:"left"`
	Ordered  int    `json:"ordered"`
}

type siegeRound struct {
	resonance
	shooter, target *Entity
	damage          int
}

type siegeBattle struct {
	siegeMission
	port                         *Entity
	staging                      axis3
	out, side, up                axis3
	lines                        [2][siegeLine]Entity
	active                       [2]int
	salvos                       []siegeRound
	tick, ordered, wave, initial int
	joined                       [3]int
	order, focus, result         string
}

func (b *siegeBattle) flagship(z *sector) bool {
	p := z.players[b.Hostile]
	return p != nil && !p.Docked && p.Active == siegeCommandHull && z.objects[p.ID] == &p.ship
}

func (b *siegeBattle) report(z *sector) *siegeReport {
	if b == nil {
		return nil
	}
	x := &siegeReport{Post: b.Post, Lead: b.Lead, Order: b.order, Focus: b.focus, Result: b.result,
		Wave: b.wave, Tick: b.tick, Initial: b.initial, Left: max(0, b.port.HP), Ordered: b.ordered}
	if b.flagship(z) {
		x.Hostile = b.Hostile
	}
	if b.result == "won" {
		x.Left = 0
	}
	for s := range b.lines {
		for i := range b.active[s] {
			if b.lines[s][i].HP <= 0 {
				continue
			}
			x.Strength[s]++
			if s == 0 && i >= 8 && i < 12 {
				x.Medics++
			}
			if s == 1 && bomber(i) {
				x.Escorts++
			}
		}
	}
	return x
}
func (b *siegeBattle) show(show func(Entity)) {
	for side := range b.lines {
		for i := range b.active[side] {
			if e := &b.lines[side][i]; e.HP > 0 {
				show(*e)
			}
		}
	}
}

func (b *siegeBattle) engage() {
	if b.order == "" {
		b.order = "siege"
	}
}

// Orders apply only to the lead's present grid. The target, if supplied,
// must still be a live member of the defending wing on that same grid.
func (z *sector) siegeOrder(p *pilot, c Command) {
	b := z.assault
	if b == nil || b.result != "" || b.Lead != p.ID || p.Active != siegeTitan || z.players[p.ID] != p ||
		p.crossing() || p.Docked || p.Action == "slip" || c.Ref != b.Post || c.Origin != p.sector+1 || c.Item != z.info.Orbit ||
		z.objects[b.port.ID] != b.port || b.port.HP <= 0 || distance(&p.ship, b.port) > 300 {
		p.notice("当前没有可指挥的攻城舰队")
		return
	}
	if c.Mode != "siege" && c.Mode != "screen" && c.Mode != "cover" {
		return
	}
	if c.Target != "" {
		if c.Mode != "screen" {
			return
		}
		e := z.objects[c.Target]
		found := false
		for i := range b.active[1] {
			if e == &b.lines[1][i] && e.HP > 0 {
				found = true
				break
			}
		}
		if !found || !z.scannable(p, e) {
			p.notice("请指定仍在场的守方护航舰")
			return
		}
	}
	if b.order == c.Mode && b.focus == c.Target {
		return
	}
	b.order, b.focus, b.ordered = c.Mode, c.Target, b.tick
}

func (z *sector) advanceSiege(m *siegeMission) {
	p := z.players[m.Lead]
	if p == nil || p.Docked || z.objects[p.ID] != &p.ship {
		return
	}
	b := z.assault
	if b == nil {
		tower := z.objects[postID(m.Post)]
		if p.Active != siegeTitan || !portTarget(tower) || tower.HP <= 0 || tower.Variant != 5340 {
			return
		}
		out := separationVector(tower, &p.ship).direction()
		axis := axis3{z: 1}
		if out.z > 0.98 || out.z < -0.98 {
			axis = axis3{y: 1}
		}
		side := out.cross(axis).direction()
		b = &siegeBattle{siegeMission: *m, port: tower, staging: axis3{tower.X, tower.Y, tower.Z}.add(out.mul(tower.rim())), out: out, side: side, up: side.cross(out).direction(), initial: tower.HP}
		b.deploy(z, 0, siegeLine)
		b.deploy(z, 1, siegeVan)
		z.assault = b
	}
	if b.result != "" || p.Active != siegeTitan || b.port.HP <= 0 || z.objects[b.port.ID] != b.port {
		return
	}
	// A briefing, target lock or firing review never starts combat. The
	// fleet can also be sent in before the pilot fires by a direct order.
	if b.order == "" && p.systems != nil {
		for _, r := range p.systems.slots {
			if r.Left > 0 && !r.Reloading && (r.Target == b.port.ID || r.Target == b.Hostile || fleetContact(z.objects[r.Target])) {
				b.engage()
				break
			}
		}
	}
	if b.order == "" {
		return
	}
	if b.wave < 2 && (b.port.HP*10 <= b.initial*(7-3*b.wave) || b.tick >= (85+85*b.wave)*5) {
		b.wave++
		b.joined[b.wave] = b.tick
		b.deploy(z, 1, siegeVan+8*b.wave)
		p.notice(fmt.Sprintf("暮湾第 %d 批增援抵达 · 8 艘", b.wave))
	}
	b.advanceWings(z, p)
	b.tick++
}

func (b *siegeBattle) finish(z *sector) {
	if b.result != "" {
		return
	}
	p := z.players[b.Lead]
	if z.objects[b.port.ID] != b.port || b.port.HP <= 0 {
		if z.ruins[b.Post] != nil {
			b.result = "won"
		} else {
			b.result = "ended"
		}
	} else if p != nil && (p.Active != siegeTitan || p.Docked) {
		b.result = "lost"
	}
	if b.focus != "" {
		if e := z.objects[b.focus]; e == nil || e.HP <= 0 {
			b.focus = ""
		}
	}
	for side := range b.lines {
		for i := range b.active[side] {
			e := &b.lines[side][i]
			if e.HP <= 0 {
				if z.objects[e.ID] == e {
					z.detachLock(e)
					delete(z.objects, e.ID)
				}
			} else if b.result != "" {
				e.Action, e.Target, e.Wake = "idle", "", wake{}
				e.Immortal = true
				z.detachLock(e)
				for _, q := range z.pilots {
					q.cease(e.ID)
				}
			}
		}
	}
	if b.result != "" {
		b.salvos = nil
	}
}
