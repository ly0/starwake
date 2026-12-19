package sim

import (
	"fmt"
	"math"
)

// A hidden approach time is shared by all visitors. The evacuation window is
// public only once the screen appears. The deadline survives a restart.
const responseWindow = 30
const retreatDelay = 22
const hazardRadius = 10.

type flareSite struct {
	Deadline int64  `json:"deadline,omitempty"`
	Seals    int    `json:"seals"`
	Lost     int    `json:"lost"`
	Taken    int    `json:"taken"`
	Threat   int    `json:"threat"`
	Diameter int    `json:"diameter"`
	Pin      string `json:"pin,omitempty"`
}

func (s surveySite) covertRank() int {
	switch nightClass(s.Realm) {
	case 7:
		return 0
	case 8:
		return 1
	case 9:
		return 2
	}
	return 3
}
func (s surveySite) flareMark(z *sector, p *pilot, now int64) *flareSite {
	m := &flareSite{Threat: s.covertRank() + 1, Diameter: 2 * hazardRadius}
	if s.Watch > 0 && now >= s.Watch-responseWindow {
		m.Deadline = s.Watch
	}
	for i := 0; i < 4; i++ {
		if s.Spoiled&(1<<(2*i)) != 0 {
			m.Lost++
		} else if s.Caches&(1<<i) == 0 {
			m.Taken++
			m.Seals++
		} else if s.Unlatched&(1<<i) != 0 {
			m.Seals++
		}
	}
	if a := z.drifterHold(p); a != nil {
		m.Pin = a.ID
	}
	return m
}
func (s surveySite) quarantineBerth(i int) axis3 {
	a := float64(riftMix(s.Way, 83)%10000)*math.Pi/5000 + math.Pi/2*float64(i)
	return axis3{x: 11.5 * math.Cos(a), y: 11.5 * math.Sin(a)}
}
func (s surveySite) researchCargo(i int) stockpile {
	grade := s.covertRank()
	special := int(riftMix(int(s.ID), 101) % 4)
	n := 2 + grade
	cargo := stockpile{pickArticle("prize", "index"): n, pickArticle("prize", "rune"): n}
	if i == special {
		cargo.add(pickArticle("prize", "plate"), 8+4*grade)
		things := byBranch["implant"]
		slot := int(riftMix(int(s.ID), i+17)) % len(things)
		cargo.add(things[slot], 1)
	}
	return cargo
}

type tidalBurst struct {
	at    Entity
	power int
}

func (z *sector) flareCache(s surveySite, i int) {
	if e := z.crate(i); e != nil {
		z.shelf.bursts = append(z.shelf.bursts, tidalBurst{*e, 180 + 60*s.covertRank()})
	}
}

// Damage must run outside of the account lock. Rescue can settle a manifest.
func (z *sector) disperseBursts() {
	if z.shelf == nil || len(z.shelf.bursts) == 0 {
		return
	}
	for _, j := range z.shelf.bursts {
		at := j.at
		at.Name = "密封舱坍缩"
		z.impact(&at, &at, "nova", 0)
		for _, p := range z.pilots {
			d := distance(&at, &p.ship)
			if d >= hazardRadius {
				continue
			}
			power := int(math.Ceil(float64(j.power) * (1 - .65*d/hazardRadius)))
			z.hitPilotWith(p, power, &at, &at, "nova")
		}
	}
	z.shelf.bursts = nil
}
func (z *sector) covertPulse(h *clearingHouse, s surveySite, now int64) {
	if s.Caches == 0 {
		return
	}
	if s.Watch == 0 {
		for _, p := range z.pilots {
			if p.Docked || p.receiving() || p.crossing() || p.Action == "slip" {
				continue
			}
			// The duration before the warning is original. CCP only publishes
			// the final response window, not the current distribution.
			s.Watch = now + 75 + int64(riftMix(int(s.ID)^int(now), s.Realm)%76) + responseWindow
			h.setSite(s)
			z.announce("已进入静默实验场，容器受到监视。失败会引发 10 km 范围冲击。")
			break
		}
	}
	if s.Watch == 0 || now < s.Watch-responseWindow {
		return
	}
	if now >= s.Watch {
		for i := 0; i < 4; i++ {
			if s.Caches&(1<<i) == 0 {
				continue
			}
			if now <= s.Watch+1 {
				z.flareCache(s, i)
			}
			s.Spoiled |= 1 << (2 * i)
		}
		s.Caches = 0
		s.Unlatched = 0
		s.deplete(now)
		h.setSite(s)
		for _, p := range z.pilots {
			p.lattice = nil
		}
		z.syncCrates(s)
		z.announce("研究舱集体坍缩 · 立即撤离")
		return
	}
	if z.space.raid != nil || s.Clear > 0 {
		return
	}
	alarm := &Entity{ID: z.localID("alarm"), Kind: "breach", Name: "撤离警报"}
	units := 3 + s.covertRank()
	r := &encounter{raidState: raidState{ID: alarm.ID, Name: "收容队", Wave: 1, Size: units, Remaining: units, Time: int(s.Watch+retreatDelay-now) * 5, Level: min(3, 1+s.covertRank())},
		source: &site{Entity: *alarm}, ends: s.Watch + retreatDelay, credit: map[string]int{}, restored: map[string]int{}, scale: 100, transient: true}
	for i := 0; i < units; i++ {
		a := float64(i) * 2 * math.Pi / float64(units)
		hp := 110 + 55*s.covertRank()
		e := Entity{ID: z.localID(fmt.Sprintf("ghost-%d", i)), Kind: "raider", Name: "收容队 · 灰鸥", Variant: 2, HP: hp, MaxHP: hp, Shield: 33 + 9*s.covertRank(), X: 8 * math.Cos(a), Y: 8 * math.Sin(a), Z: 1.5}
		if i == 0 {
			e.Name = "收容队 · 牵引哨"
			e.Variant = 1
		}
		a1 := &npc{Entity: e, home: e, cooldown: 9 + i}
		z.objects[e.ID] = &a1.Entity
		r.units = append(r.units, a1)
	}
	z.space.raid = r
	z.announce(fmt.Sprintf("收容队抵达 · %d 秒后剩余研究舱将自毁", s.Watch-now))
}
func (z *sector) drifterHold(p *pilot) *Entity {
	r := z.space.raid
	if r == nil || !r.transient || len(r.units) == 0 || p.Docked || p.receiving() || p.crossing() || p.Action == "slip" {
		return nil
	}
	e := &r.units[0].Entity
	if e.HP <= 0 || distance(&p.ship, e) > 24 || distance(&p.ship, &r.source.Entity) > 30 {
		return nil
	}
	return e
}
func (z *sector) holdInLab(p *pilot, op string) bool {
	if farKind(z.info.Orbit) != blackout {
		return false
	}
	switch op {
	case "slip", "slipMark", "returnMark", "transferOrbit", "arrivalOrbit", "standby", "spool":
		if z.drifterHold(p) != nil {
			p.notice("受收容队牵制，驶离牵引哨 24 km 或清除牵引哨")
			return true
		}
	}
	return false
}
func (z *sector) leaveCovert(r *encounter) {
	for _, a := range r.units {
		z.forgetAnchor(&a.Entity)
	}
	z.space.raid = nil
	h := &z.world.hub
	h.Lock()
	s := h.stage(z.realm(), z.info.Orbit)
	if s.ID == z.pocketID && s.ID != 0 {
		s.Clear = 1
		h.setSite(s)
	}
	h.Unlock()
	z.announce("收容队的信号已消失")
}
