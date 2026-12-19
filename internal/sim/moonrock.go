package sim

import (
	"fmt"
	"math"
	"math/rand/v2"
)

// Immutable owner instrument. Contains no identities or industrial logs.
// Leftover ore in the pilot's own hold is overlaid at snapshot time.
type moonReading struct {
	Ray   [3]int    `json:"ray,omitzero"`
	ID    int64     `json:"id"`
	Body  int       `json:"body"`
	Moon  int       `json:"moon"`
	Start int64     `json:"start,omitempty"`
	Due   int64     `json:"due,omitempty"`
	Auto  int64     `json:"auto,omitempty"`
	Pause int64     `json:"pause,omitempty"`
	Units int       `json:"units,omitempty"`
	Open  int64     `json:"open,omitempty"`
	Close int64     `json:"close,omitempty"`
	Blue  bool      `json:"blue,omitempty"`
	Ore   [8][2]int `json:"ore,omitzero"`
	Room  int       `json:"room"`
}

func (x *stead) moonPulse() moonReading {
	f := x.Lunar
	if f == nil || f.Pull == nil && f.Belt == nil {
		return moonReading{}
	}
	m := moonReading{ID: x.ID, Body: x.Planet, Moon: x.satellite()}
	if a := f.Pull; a != nil {
		m.Start, m.Due, m.Auto, m.Pause, m.Units = x.Picked, x.Cultivation, x.Cultivation+int64(a.Gear.Delay), a.Paused, a.Units
	}
	if b := f.Belt; b != nil {
		m.Open, m.Close, m.Blue = b.Open, b.Close, b.Blue
		for i, d := range b.Beds {
			m.Ore[i][0] = d.Ore
		}
	}
	return m
}
func (z *sector) clearBeds() {
	if z.strata.Open != 0 {
		for i := range z.rocks {
			e := &z.rocks[i].Entity
			if e.ID != "" {
				delete(z.objects, e.ID)
				e.HP = 0
			}
		}
		z.rocks = nil
		z.fresh = true
	}
	z.strata = moonReading{}
}
func (z *sector) stageMoon(x *stead, now int64) {
	next := x.moonPulse()
	if next.Due > 0 {
		_, _, point, radius := z.satelliteSite()
		if point.length() > radius && radius > 0 {
			at := point.mul(1 - radius/point.length())
			next.Ray = [3]int{int(math.Round(at.x)), int(math.Round(at.y)), int(math.Round(at.z))}
		}
	}
	old := z.strata
	if next.Open != old.Open || next.ID != old.ID {
		z.clearBeds()
		if b := x.Lunar; b != nil && b.Belt != nil {
			// A single accessible arc, tucked outside the refinery's collision
			// radius. Tighter orbits with a guidance rig, true depth offsets.
			a := b.Belt
			_, _, moon, _ := z.satelliteSite()
			direction := moon.direction()
			if moon.length() == 0 {
				direction = axis3{x: 1}
			}
			side := direction.cross(axis3{z: 1})
			if side.length() < .1 {
				side = direction.cross(axis3{y: 1})
			}
			side = side.direction()
			up := direction.cross(side)
			z.rocks = make([]deposit, len(a.Beds))
			for i, d := range a.Beds {
				if d.Left == 0 {
					continue
				}
				it := product(d.Ore)
				t := math.Pi * 2 * float64(i) / float64(len(a.Beds))
				near := float64(a.Spread) * .01
				at := direction.mul(21 + 3*near*math.Cos(2*t)).add(side.mul(11 * near * math.Cos(t))).add(up.mul(9 * near * math.Sin(t)))
				e := &z.rocks[i].Entity
				label := fmt.Sprintf("R%d · 卫星矿带", it.n("rarity"))
				if a.Blue {
					label += " · 蓝闪"
				}
				*e = Entity{ID: z.localID(fmt.Sprintf("moonrock-%x-%x-%d", x.ID, a.Open, i)),
					Name: it.Name, Kind: "asteroid", Badge: label, Variant: (d.Ore - lunarFeed) % 3, Livery: firstLivery + d.Ore - lunarFeed,
					X: x.Pad[0] + at.x, Y: x.Pad[1] + at.y, Z: x.Pad[2] + at.z,
					HP: d.Left, MaxHP: d.Total}
				z.objects[e.ID] = e
			}
			if now >= a.Open && now-a.Open < 3 && old.Due != 0 {
				tip := "月岩已碎裂 · 卫星矿带开放"
				if a.Blue {
					tip = "蓝闪 · 卫星矿带全域发现极富集矿"
				}
				z.announce(tip)
			}
			z.fresh = true
		}
	}
	z.strata = next
}
func (z *sector) moonCargo(p *pilot) moonReading {
	m := z.strata
	if m.Open != 0 {
		for i, v := range m.Ore {
			if v[0] != 0 {
				m.Ore[i][1] = p.minedUnits(v[0])
			}
		}
		m.Room = p.mineralRoom(lunarFeed)
	}
	return m
}
func moonLot(e *Entity) int {
	if e != nil && e.Kind == "asteroid" && e.Livery >= firstLivery && e.Livery < firstLivery+60 {
		return lunarFeed + e.Livery - firstLivery
	}
	return 0
}
func (p *pilot) mineralRoom(k int) int {
	return p.miningRoom(k)
}
func specialistOre(k int) bool { return k == rainbowStone || k >= lunarFeed && k < lunarPress }
func (z *sector) mineMoon(p *pilot, e *Entity, volume, cap int, waste bool) int {
	k := moonLot(e)
	if k == 0 || e.HP <= 0 || cap <= 0 || z.objects[e.ID] != e || z.strata.Open == 0 {
		return 0
	}
	now := z.world.now()
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	x := h.yard(z.strata.ID, now)
	if x == nil || x.Realm != z.realm() || x.Way != z.info.Orbit || x.Lunar == nil || x.Lunar.Belt == nil {
		return 0
	}
	b := x.Lunar.Belt
	if b.Open != z.strata.Open || now < b.Open || now >= b.Close {
		return 0
	}
	for i := range z.rocks {
		if &z.rocks[i].Entity != e {
			continue
		}
		if i >= len(b.Beds) || b.Beds[i].Ore != k || b.Beds[i].Left != e.HP {
			return 0
		}
		n := min(cap, e.HP)
		if !waste {
			litres := volume * 1000
			size := product(k).Volume
			qty := litres / size
			if rand.IntN(size) < litres%size {
				qty++
			}
			n = min(n, qty)
		}
		if n <= 0 {
			return 0
		}
		y := x.clone()
		y.Lunar.Belt.Beds[i].Left -= n
		if !waste {
			y.Lunar.record(now, p.ID, k, n)
		}
		h.publishYard(y)
		e.HP -= n
		if e.HP == 0 {
			delete(z.objects, e.ID)
		}
		z.fresh = true
		return n
	}
	return 0
}
