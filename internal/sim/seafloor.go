package sim

import (
	"fmt"
	"math"
	"slices"
)

// The simulated coordinate origin is the outbound gate. The field is
// centred BETWEEN doors, so even an arrival at 70 km is comfortably
// inside its own 65 km shell. The axis is fixed per pocket and shared
// by the whole crew. Each ship has a separate arrival offset.
const shellRadius = 65

func inlet(way int) axis3 {
	angle := float64(riftMix(way, 174)) * 2 * math.Pi / 4294967296.
	rise := (float64(riftMix(way, 175)%601) - 300) * .001
	direction := axis3{math.Cos(angle), math.Sin(angle), rise}
	return direction.direction().mul(35 + float64(riftMix(way, 176)%36))
}
func driftIn(id string, way int) axis3 {
	axis := inlet(way)
	drift := (float64(pilotPhase(id)%1001) - 500) / 500
	u := axis.direction().cross(axis3{z: 1}).direction()
	// Small offsets along a spherical cap keep all members in range.
	return axis.add(u.mul(.8 * drift)).direction().mul(axis.length())
}
func centreOf(way int) axis3 { return inlet(way).mul(.5) }
func (p *pilot) wallGap() float64 {
	return shellRadius - p.position().sub(centreOf(p.grid.info.Orbit)).length()
}

type coffer struct {
	Wounds  int  `json:"wounds,omitempty"`
	Taken   bool `json:"taken,omitempty"`
	Cleared bool `json:"cleared,omitempty"`
}
type prizeMark struct {
	Node   int     `json:"node"`
	ID     string  `json:"id"`
	Name   string  `json:"name"`
	Gap    float64 `json:"gap"`
	HP     int     `json:"hp"`
	Taken  bool    `json:"taken"`
	Locked bool    `json:"locked"`
}

const cofferHP = 300

func (s surveySite) boxCount(level int) int {
	if farKind(s.Way) != abyss || level < 0 || level >= 3 {
		return 0
	}
	if s.Tier == 0 {
		return 1
	}
	return 2 + int(riftMix(int(s.ID), level+333)%2)
}
func (s surveySite) boxesValid() bool {
	for i, row := range s.Holds {
		for k, v := range row {
			if v == (coffer{}) {
				continue
			}
			if k >= s.boxCount(i) || v.Wounds < 0 || v.Wounds > cofferHP || v.Taken && v.Wounds < cofferHP || v.Cleared && !v.Taken {
				return false
			}
		}
	}
	return true
}
func (s surveySite) cofferPoint(way, n int) axis3 {
	head := inlet(way).direction()
	side := head.cross(axis3{z: 1}).direction()
	// The principal hold floats just outside the passage. Extraction
	// satellites reward a detour; their position is never the entrance.
	if n == 0 {
		return head.mul(1.72).add(side.mul(1.03))
	}
	reach := 19. + float64(riftMix(way, n+221)%23)
	if n == 2 {
		reach = -reach
	}
	return centreOf(way).add(side.mul(reach)).add(axis3{z: float64(riftMix(way, n+256)%24) - 12})
}

type pocketStage struct {
	bursts []tidalBurst
	plant  *Entity
	crates [vaultCount]*Entity
	boxes  [3]*Entity
	fields []*Entity
}

func (z *sector) forgetAnchor(e *Entity) {
	if e == nil {
		return
	}
	if z.objects[e.ID] == e {
		delete(z.objects, e.ID)
	}
	for _, u := range z.pilots {
		u.cease(e.ID)
	}
	z.fresh = true
}
func (z *sector) discardChamber() {
	if d := z.shelf; d != nil {
		z.forgetAnchor(d.plant)
		for _, e := range d.crates {
			z.forgetAnchor(e)
		}
		for _, e := range d.boxes {
			z.forgetAnchor(e)
		}
		for _, e := range d.fields {
			z.forgetAnchor(e)
		}
		z.shelf = nil
	}
}
func (z *sector) prepareHolds(s surveySite) {
	if z.shelf == nil {
		z.shelf = &pocketStage{}
	}
	way := z.info.Orbit
	at := farStage(way)
	d := z.shelf
	for i := 0; i < s.boxCount(at); i++ {
		q := s.Holds[at][i]
		e := d.boxes[i]
		if q.Cleared {
			z.forgetAnchor(e)
			d.boxes[i] = nil
			continue
		}
		kind := "coffer"
		if q.Wounds >= cofferHP {
			kind = "remnant"
		}
		if e == nil || e.Kind != kind {
			z.forgetAnchor(e)
			here := s.cofferPoint(way, i)
			title := "深渊储藏舱"
			if s.Capacity > 1 {
				title = "深渊复合储藏舱"
			}
			if i > 0 {
				title = fmt.Sprintf("提取节点 %02d", i)
			}
			if kind == "remnant" {
				title += " · 残体"
			}
			e = &Entity{ID: z.localID(fmt.Sprintf("%s-%d", kind, i)), Name: title, Kind: kind, X: here.x, Y: here.y, Z: here.z, Variant: i}
			z.objects[e.ID] = e
			d.boxes[i] = e
			z.fresh = true
		}
		if kind == "coffer" {
			e.HP, e.MaxHP = cofferHP-q.Wounds, cofferHP
		} else {
			e.Immortal = true
			if q.Taken {
				e.Livery = 1
			}
		}
	}
}
func (s surveySite) boxReport(p *pilot, r *roomDetails) {
	z := p.grid
	if z.shelf == nil {
		return
	}
	at := farStage(z.info.Orbit)
	for i, e := range z.shelf.boxes {
		if e == nil {
			continue
		}
		q := s.Holds[at][i]
		r.Boxes = append(r.Boxes, prizeMark{i, e.ID, e.Name, distance(&p.ship, e), e.HP, q.Taken, z.hasFix(p, e)})
	}
}
func (z *sector) breachCase(p *pilot, source, e *Entity, n int, label string) {
	if n <= 0 || e == nil || e.HP <= 0 || z.shelf == nil || z.objects[e.ID] != e {
		return
	}
	i := slices.Index(z.shelf.boxes[:], e)
	if i < 0 {
		return
	}
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	s := h.stage(z.realm(), z.info.Orbit)
	if s.ID != z.pocketID || !s.live(z.world.now()) || !slices.Contains(s.Crew[:], p.ID) {
		return
	}
	at := farStage(z.info.Orbit)
	box := &s.Holds[at][i]
	if box.Wounds >= cofferHP {
		return
	}
	n = min(n, cofferHP-box.Wounds)
	z.impact(source, e, label, n)
	box.Wounds += n
	h.setSite(s)
	z.prepareHolds(s)
	if box.Wounds == cofferHP {
		z.announce(e.Name + " 已开启 · 靠近残体至 2.5 km 内回收")
	}
}
func (s surveySite) reclaimYield() stockpile {
	return stockpile{pickArticle("prize", "alpha"): 1}
}
func (s surveySite) primaryHold(at int) stockpile {
	nGlass := s.Capacity * (1 + s.Tier/2)
	next := min(6, s.Tier+int(riftMix(int(s.ID), at+1)%2))
	goods := stockpile{pickArticle("prize", "glass"): nGlass, byBranch["filament"][s.Weather*7+next]: 1}
	s.prismLoot(goods, at)
	return goods
}
func (h *clearingHouse) takeHold(p *pilot, c Command, s surveySite) string {
	z := p.grid
	at := farStage(z.info.Orbit)
	n := c.Slot
	if n < 0 || n >= s.boxCount(at) || z.shelf == nil {
		return "没有找到该储藏舱"
	}
	q := &s.Holds[at][n]
	e := z.shelf.boxes[n]
	if e == nil || q.Cleared || c.Target != e.ID {
		return "请重新选取现场残体"
	}
	if q.Wounds < cofferHP {
		return "需要先击破储藏舱外壳"
	}
	if distance(&p.ship, e) > 2.5 {
		return "请接近至 2.5 km 内"
	}
	if c.Mode == "reclaim" {
		if !q.Taken {
			return "请先回收舱内物资"
		}
		if why := p.stowReward(s.reclaimYield()); why != "" {
			return why
		}
		q.Cleared = true
	} else {
		if q.Taken {
			return "物资已经被取走"
		}
		if n == 0 {
			// One shared cache per room. Larger entries consume more lines.
			items := s.primaryHold(at)
			if why := p.stowReward(items); why != "" {
				return why
			}
		} else if riftMix(int(s.ID), at*11+n)%4 == 0 {
			p.notice("提取节点仅余空壳")
		} else if !p.rewardCargo(pickArticle("prize", "alpha"), 1+s.Tier) {
			return "请腾出货舱空间"
		}
		q.Taken = true
	}
	h.setSite(s)
	z.prepareHolds(s)
	z.fresh = true
	return ""
}
