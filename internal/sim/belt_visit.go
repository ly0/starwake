package sim

import (
	"fmt"
	"math"
)

// A shared, occasional mining encounter. These are game-balance values,
// not a claim about another game's undocumented spawn tables. High-security
// traffic control never marks a neutral pilot or the industrial NPC hostile.
type beltVisit struct {
	next  uint64
	end   uint64
	visit int
}

func (z *sector) traceMiners(frame uint64) {
	if z.info.Security < .5 || z.info.Security >= .9 {
		return
	}
	v := &z.field.encounter
	live := 0
	for i := 0; i < 2; i++ {
		a := &z.crew[i]
		if a.ID == "" {
			continue
		}
		if a.HP > 0 && frame < v.end {
			live++
			continue
		}
		delete(z.objects, a.ID)
		*a = npc{}
		z.fresh = true
	}
	if live != 0 {
		return
	}
	if v.end != 0 {
		v.end = 0
		v.next = frame + 450
	}
	if frame < v.next {
		return
	}
	var miner *pilot
	for _, p := range z.pilots {
		if p.Action == "mine" && p.Sensors.Extracting && !p.Docked {
			miner = p
			break
		}
	}
	if miner == nil {
		return
	}
	tier := int(math.Round(z.info.Security * 10))
	seed := uint64(z.info.ID)*0x8da6b343 ^ uint64(z.info.Orbit)*0xd8163841 ^ uint64(v.visit)*0xcb1ab31f
	if v.next == 0 {
		v.next = frame + uint64(100+75*(tier-5)) + seed%125
		return
	}
	v.visit++
	v.end = frame + 450
	n := 1
	if tier <= 6 && seed%3 != 0 {
		n++
	}
	for j := 0; j < n; j++ {
		id := z.localID(fmt.Sprintf("seam-%d-p%d", v.visit, j+1))
		for z.objects[id] != nil {
			id += "x"
		}
		angle := float64(seed%628)/100 + float64(j)*1.7
		e := Entity{ID: id, Kind: "pirate", Name: []string{"灰烬拾荒者", "灰烬巡猎者"}[j],
			Action: "attack", Target: miner.ID, HP: 52 + 8*(8-tier), Shield: 8,
			X: miner.ship.X + 8.9*math.Cos(angle), Y: miner.ship.Y + 8.9*math.Sin(angle), Z: miner.ship.Z + 1.1}
		e.MaxHP = e.HP
		z.crew[j] = npc{Entity: e, home: e, cooldown: 9}
		z.objects[id] = &z.crew[j].Entity
	}
	z.announce(fmt.Sprintf("矿带警报 · %d 艘掠袭舰接近作业区", n))
}
