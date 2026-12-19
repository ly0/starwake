package sim

import (
	"fmt"
	"math"
)

// Local weather and pylons are part of the room geometry. They are not
// status icons rolled anew for each visitor. A ship on the edge samples
// the same sphere as the NPCs and outboard units next to it.
const (
	mistAmber = 1 + iota
	mistCyan
	mistSilver
	towerTrack
	towerMute
)

type windMask struct {
	cloud  int
	track  int
	pulse  int
	source *Entity
}
type windReading struct {
	ID     string  `json:"id"`
	Name   string  `json:"name"`
	Mode   int     `json:"mode"`
	Radius int     `json:"radius"`
	Gap    float64 `json:"gap"`
	Inside bool    `json:"inside"`
}

func influence(e *Entity) int { return e.Livery }
func (z *sector) fillSky(way int) {
	d := z.shelf
	if d == nil || len(d.fields) > 0 {
		return
	}
	head := inlet(way).direction()
	axis := head.cross(axis3{z: 1}).direction()
	up := axis.cross(head)
	c := centreOf(way)
	makeField := func(n, k, r int, pt axis3) {
		name := []string{"", "电离云", "镜蓝云", "流银云", "校准塔", "静默塔"}[k]
		kind := "billow"
		if k >= towerTrack {
			kind = "pylon"
		}
		e := &Entity{ID: z.localID(fmt.Sprintf("wind-%d", n)), Kind: kind, Immortal: true, Name: name, Variant: k, Livery: r, X: pt.x, Y: pt.y, Z: pt.z}
		z.objects[e.ID] = e
		d.fields = append(d.fields, e)
	}
	first := int(riftMix(way, 701) % 3)
	sign := 1.
	if riftMix(way, 702)%2 == 0 {
		sign = -1
	}
	for n := 0; n < 2; n++ {
		k := 1 + (first+n)%3
		r := 7 + int(riftMix(way, 709+n)%6)
		lean := float64(r - 2 + int(riftMix(way, 712+n)%7))
		rise := float64(riftMix(way, 713+n)%11) - 5
		length := -.31
		dir := sign
		if n > 0 {
			dir = -sign
			length = .41
		}
		makeField(n, k, r, c.mul(1+length).add(axis.mul(lean*dir)).add(up.mul(rise)))
	}
	k := towerTrack + int(riftMix(way, 730)%2)
	radius := 15
	if riftMix(way, 731)%2 == 0 {
		radius = 40
	}
	makeField(2, k, radius, c.mul(.68).add(up.mul(float64(radius)*.56)).add(axis.mul(-sign*7.2)))
	z.fresh = true
}
func (z *sector) localWind(e *Entity) windMask {
	out := windMask{}
	if e == nil || z == nil || z.shelf == nil {
		return out
	}
	for _, n := range z.shelf.fields {
		delta := separationVector(e, n)
		radius := influence(n)
		if delta.dot(delta) > float64(radius*radius) {
			continue
		}
		switch n.Variant {
		case towerMute:
			out.source = n
			out.pulse = 12
			if radius == 15 {
				out.pulse = 27
			}
		case towerTrack:
			out.track = 60
			if radius == 15 {
				out.track = 80
			}
		case mistAmber, mistSilver, mistCyan:
			out.cloud = n.Variant
		}
	}
	return out
}
func (z *sector) windReport(p *pilot, r *roomDetails) {
	if z.shelf == nil {
		return
	}
	for _, n := range z.shelf.fields {
		d := distance(&p.ship, n)
		r.Local = append(r.Local, windReading{n.ID, n.Name, n.Variant, influence(n), d, d <= float64(influence(n))})
	}
}
func (z *sector) atmosphere(frame uint64) {
	if z.shelf == nil {
		return
	}
	for _, p := range z.pilots {
		if p.Docked || p.crossing() {
			continue
		}
		mask := z.localWind(&p.ship)
		if p.weatherBand != mask.cloud {
			p.weatherBand = mask.cloud
			p.setStats()
			p.dirty()
			p.notice([]string{"已飞离局部云团", "进入电离云 · 护盾增量与循环时间降低 40%", "进入镜蓝云 · 信号半径 ×4", "进入流银云 · 航速上限 ×4、惯性系数减半"}[mask.cloud])
		}
		if frame%5 == 0 {
			for id, d := range p.air {
				near := z.localWind(&d.Entity)
				u := p.unit(id)
				if u != nil && near.pulse != 0 {
					z.breakWing(p, u, d, near.pulse, near.source, "pulse")
				}
			}
		}
	}
	if frame%5 == 0 {
		if r := z.space.raid; r != nil {
			// Only autonomous scouts are affected. Area damage is never
			// credited to a player, the expedition has no NPC bounty.
			for _, a := range r.units {
				if a.HP <= 0 || a.Variant != 1 {
					continue
				}
				field := z.localWind(&a.Entity)
				if field.pulse > 0 {
					z.impact(field.source, &a.Entity, "pulse", min(a.HP+a.Shield, field.pulse))
					z.hitInvader(nil, &a.Entity, field.pulse)
				}
			}
		}
	}
}
func (z *sector) windDrive(e *Entity, m envelope) envelope {
	if z.shelf == nil {
		return m
	}
	if z.localWind(e).cloud == mistSilver {
		m.limit *= 4
		m.tau *= .5
	}
	return m
}
func (z *sector) trackingFactor(e *Entity) float64 {
	if z.shelf == nil {
		return 1
	}
	return 1. + .01*float64(z.localWind(e).track)
}
func reducedCycle(ticks, strength int, cloud int) (int, int) {
	if cloud != mistAmber {
		return ticks, strength
	}
	return max(1, int(math.Round(.6*float64(ticks)))), max(1, int(math.Round(.6*float64(strength))))
}
