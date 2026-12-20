package sim

import (
	"fmt"
	"math"
)

// The outer groups cross the approach at speed. The last boats lie in
// ambush at the head of the pier, within point-defence range. Nothing
// fires at the infrastructure. Losing the shipment is the failure state.
func (z *sector) pierInterception(c *escortRoute) {
	extra := min(6, max(0, c.Pilots-1))
	count := c.Level + extra/2
	if c.Wave > 1 {
		count++
	}
	c.Arrival.Raiders = make([]pierTarget, 0, count)
	side := axis3{-c.axis.y, c.axis.x, 0}
	for i := 0; i < count; i++ {
		id := fmt.Sprintf("cut-%x", z.space.serial+1)
		z.space.serial++
		for z.objects[id] != nil {
			z.space.serial++
			id = fmt.Sprintf("cut-%x", z.space.serial)
		}
		angle := math.Pi*2*float64(i)/float64(count) + .39
		role, variant, name, hp := "strike", 1, "折潮猎艇", 129
		at := flightCenter(&c.vessel).add(c.axis.mul(5 * math.Sin(angle))).add(side.mul(6 * math.Cos(angle))).add(axis3{z: 2 * math.Sin(angle)})
		switch {
		case c.Wave == 3:
			role, variant, name, hp = "lance", 2, "黑礁伏击舰", 253
			at = c.pierAmbush(i, 0)
		case c.Wave == 2 && i == 0:
			role, variant, name, hp = "repair", 1, "织雾补给艇", 113
		case c.Wave == 2 || i%2 == 1:
			role, variant, name, hp = "breach", 2, "破闸突击舰", 214
		}
		hp = (hp + 45*(c.Level-1)) * (100 + extra*12) / 100
		e := Entity{ID: id, Name: name, Kind: "pirate", Variant: variant, Action: "attack", Target: c.ID, HP: hp, MaxHP: hp, Shield: 24 * c.Level, X: at.x, Y: at.y, Z: at.z}
		e.RimM = int(math.Ceil(1000 * portLibrary().traffic[trafficHull(&e)]))
		u := &npc{Entity: e, cooldown: 20 + i*2}
		c.Arrival.Raiders = append(c.Arrival.Raiders, pierTarget{id, role})
		c.foes = append(c.foes, u)
		z.objects[id] = &u.Entity
	}
	c.Threats = count
	prompt := []string{"截击艇横穿航线", "发现远程补给艇", "侧港内侧出现伏击舰，核对近防范围"}
	z.announce(fmt.Sprintf("%s 遇袭 · %d / 3 · %s", c.vessel.Name, c.Wave, prompt[c.Wave-1]))
}

// Keep the close formation moving across the face of the port rather
// than rotating it around the merchant on the far side of the blast.
func (c *escortRoute) pierAmbush(i int, turn float64) axis3 {
	dir := 1.
	if i%2 != 0 {
		dir = -1
	}
	side := axis3{-c.axis.y, c.axis.x, 0}
	return c.Path[len(c.Path)-1].point().add(c.axis.mul(1.15 + .11*math.Cos(turn))).add(side.mul(dir * (1.25 + float64(i/2)*.93 + .47*math.Sin(turn)))).add(axis3{z: dir * (.62 + .18*math.Sin(turn))})
}

func (z *sector) resupplyPier(c *escortRoute, u *npc) bool {
	var friend *npc
	need := 0
	for i, a := range c.foes {
		if a == u || a.HP <= 0 || c.Arrival.Raiders[i].Job == "repair" || !z.npcAccepts(&u.Entity, a.ID) || distance(&u.Entity, &a.Entity) > 12*z.npcLock(&u.Entity) {
			continue
		}
		if missing := 24*c.Level - a.Shield; missing > need {
			friend, need = a, missing
		}
	}
	if friend == nil {
		return false
	}
	u.Action, u.Target = "assist", friend.ID
	if u.cooldown == 0 && z.energize(&u.Entity, 6) {
		n := min(need, 16*c.Level)
		friend.Shield += n
		z.impact(&u.Entity, &friend.Entity, "link", n)
		u.cooldown = 10
	}
	return true
}

func (z *sector) pierDefense(c *escortRoute, frame uint64) {
	side := axis3{-c.axis.y, c.axis.x, 0}
	for i, u := range c.foes {
		if u.HP <= 0 {
			continue
		}
		if u.cooldown > 0 {
			u.cooldown--
		}
		role := c.Arrival.Raiders[i].Job
		angle := float64(frame%200)*math.Pi/100 + float64(i)*2*math.Pi/float64(len(c.foes))
		at := flightCenter(&c.vessel).add(c.axis.mul(4 * math.Sin(angle))).add(side.mul(4 * math.Cos(angle))).add(axis3{z: 1.1 * math.Sin(2*angle)})
		speed, reach, dmg, interval := 805., 7.2, 6, 11
		switch role {
		case "breach":
			speed, dmg, interval = 480, 11, 14
		case "repair":
			speed, dmg, interval = 650, 3, 13
		case "lance":
			at = c.pierAmbush(i, angle)
			speed, reach, dmg, interval = 260, 11.5, 13, 15
		}
		goal := Entity{X: at.x, Y: at.y, Z: at.z}
		z.follow(u, &goal, npcDrive(1, speed), 0)
		if role == "repair" && z.resupplyPier(c, u) {
			continue
		}
		if target := z.pierCounterfire(c, u, role, reach); target != nil {
			u.Action, u.Target = "attack", target.ID
			if u.cooldown == 0 && z.energize(&u.Entity, 3) {
				u.cooldown = interval
				z.hitStationWing(target, &u.Entity, z.npcHit(&u.Entity, dmg+2*(c.Level-1)), "pulse")
			}
			continue
		}
		u.Action, u.Target = "attack", c.ID
		if u.cooldown != 0 || !z.npcAccepts(&u.Entity, c.ID) || distance(&u.Entity, &c.vessel) > z.npcReach(&u.Entity, reach) || !z.energize(&u.Entity, 3) {
			continue
		}
		u.cooldown = interval
		hit := z.npcHit(&u.Entity, dmg+2*(c.Level-1))
		z.impact(&u.Entity, &c.vessel, "pulse", min(c.vessel.HP+c.vessel.Shield, hit))
		if absorb(&c.vessel.Shield, &c.vessel.HP, hit) {
			z.wreck(&c.vessel)
			z.finishConvoy(c, false)
			return
		}
	}
}
