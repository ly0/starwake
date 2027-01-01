package sim

import (
	"fmt"
	"math"
)

func bomber(i int) bool { return i < 8 || i >= siegeVan && i%2 == 0 }
func waveOf(i int) int {
	if i < siegeVan {
		return 0
	}
	return 1 + (i-siegeVan)/8
}

func (b *siegeBattle) deploy(z *sector, side, to int) {
	for i := b.active[side]; i < to; i++ {
		c, body, shield := fleetClass(i, side)
		kind, banner := "guard", "晨星"
		role := "截击"
		body *= 2
		shield *= 2
		if side == 0 {
			if i < 8 {
				if i == 0 {
					c = 160
				}
				role, body, shield = "攻坚", 6700, 3600
			} else if i < 12 {
				c, role, body, shield = 180, "后勤", 5400, 3200
				if i < 10 {
					body, shield = 3800, 2600
				}
			} else if i < 24 {
				role = "护航"
			}
		} else {
			kind, banner = "pirate", "暮湾"
			if bomber(i) {
				c, role, body, shield = 115, "轰炸", 3150, 1500
			} else if i < 24 {
				c, role, body, shield = 111, "护航", 1240, 620
			}
		}
		spec := codex.Hulls[c]
		e := &b.lines[side][i]
		*e = Entity{ID: z.localID(fmt.Sprintf("wing%d-%02d", side, i)), Kind: kind, Class: c, Livery: fleetLivery,
			Name: fmt.Sprintf("%s%s · %s %02d", banner, role, spec.Name, i+1), MaxHP: body, HP: body, Shield: shield, peakShield: shield,
			RimM: (spec.RadiusMM + 999) / 1000}
		// The van met the previous wave before this command was handed over.
		if i == 16+side || i == 26+side || i == 35+side || (side == 0 && i == 45) {
			e.Shield = 0
			e.HP = max(17, body/10)
		}
		b.position(side, i)
		if b.order == "" {
			e.Wake = wake{}
		}
		z.objects[e.ID] = e
	}
	b.active[side] = to
}

// The two support lines occupy opposite ends of the firing lane. Smaller
// vessels cross it on offset runs. The axial corridor stays clear of the
// command ship and the short local warp to the ruins. Positions, headings
// and transmitted velocities all use the same local clock.
func (b *siegeBattle) position(side, i int) {
	e := &b.lines[side][i]
	t := float64(b.tick) * flightStep
	wing := float64(1 - 2*side)
	bank := float64(1 - 2*(i%2))
	k := float64(i / 2)
	phase := t*.021 + float64(i*47+side)
	var x, y, h, vx, vy, vh float64
	switch {
	case i < 12:
		x = 76 + wing*(54+math.Mod(k, 3)*4+2*math.Sin(phase))
		y = bank * (10 + math.Mod(k, 3)*12 + 2*math.Cos(phase))
		h = float64(1-2*(i/6))*(7+math.Mod(k, 3)*2) + math.Sin(phase)*1.8
		vx, vy, vh = wing*.042*math.Cos(phase), -bank*.042*math.Sin(phase), .0378*math.Cos(phase)
	case i < 24:
		x = 76 + wing*(39.5+5*math.Sin(phase))
		y = bank * (12 + 4.3*(k-6) + 3*math.Cos(phase))
		h = 18 * math.Sin(phase)
		vx, vy, vh = wing*.105*math.Cos(phase), -bank*.063*math.Sin(phase), .378*math.Cos(phase)
	default:
		phase = t*.051 + float64(i*41+side*27)
		// Cross through the opposing screen between the cruisers and
		// the command ship. Stagger the two sides in height. Each relief
		// wave takes the next outer lane, so it never passes through the
		// earlier ships as it brakes into formation.
		const speed = .051
		run := (i - 24) / 2
		x = 76 + wing*(7+17.6*math.Cos(phase))
		y = bank * (9 + float64(run/4)*9 + 2.35*math.Sin(phase))
		h = (float64(run%4)-1.5)*11 + wing*2.8 + 1.32*math.Sin(phase*1.31)
		vx = -wing * 17.6 * speed * math.Sin(phase)
		vy = bank * 2.35 * speed * math.Cos(phase)
		vh = 1.32 * math.Cos(phase*1.31) * speed * 1.31
	}
	if side == 1 && i >= siegeVan {
		arrival := float64(b.tick-b.joined[waveOf(i)]) * flightStep
		if arrival < 28 {
			remain := 1 - arrival/28
			y += bank * 53 * remain * remain
			vy -= bank * 106 * remain / 28
		}
	}
	if i >= 24 {
		// Bank the crossing plane as a single rigid frame. Carry the
		// angular velocity into the lead solution used by live weapons.
		sn, cs := math.Sincos(.28 * math.Sin(.049*t))
		roll := .28 * .049 * math.Cos(.049*t)
		y, h = y*cs-h*sn, y*sn+h*cs
		vy, vh = vy*cs-vh*sn-h*roll, vy*sn+vh*cs+y*roll
	}
	at := b.staging.add(b.out.mul(x)).add(b.side.mul(y)).add(b.up.mul(h))
	v := b.out.mul(vx).add(b.side.mul(vy)).add(b.up.mul(vh))
	e.X, e.Y, e.Z = at.x, at.y, at.z
	n := v
	if i < 24 {
		n = b.out.mul(-wing).add(b.side.mul(-y / 190)).add(b.up.mul(-h / 160))
	}
	e.Face = e.Face.turned(n)
	*e = traceVelocity(*e, v, exhaust(v, 1.8))
}

func (b *siegeBattle) opponent(z *sector, side, i, round int) *Entity {
	if side == 0 {
		if i < 8 && b.order == "siege" {
			return b.port
		}
		if b.order == "screen" {
			if focus := z.objects[b.focus]; focus != nil && focus.HP > 0 {
				return focus
			}
		}
	}
	line := &b.lines[1-side]
	n := b.active[1-side]
	first := i*13 + round/4*7
	// On recall, the capital line counters cruisers attacking logistics.
	// The lighter screen keeps intercepting bombers. A screen order
	// instead commits every gun to the marked ship or the bombers.
	if side == 0 && b.order == "cover" && i < 24 {
		for j := range 16 {
			k := 8 + (first+j)%16
			if line[k].HP > 0 {
				return &line[k]
			}
		}
	}
	if side == 0 && (b.order == "screen" || b.order == "cover" || i >= 32) {
		for j := range n {
			k := (first + j) % n
			if bomber(k) && line[k].HP > 0 {
				return &line[k]
			}
		}
	}
	if side == 1 && b.flagship(z) && i >= 8 && i < 24 && round%3 != 1 {
		// The command ship coordinates pressure on the repair wing.
		for j := range 4 {
			k := 8 + (first+j)%4
			if line[k].HP > 0 {
				return &line[k]
			}
		}
	}
	for j := range n {
		k := (first + j) % n
		if line[k].HP > 0 {
			return &line[k]
		}
	}
	return nil
}

func (b *siegeBattle) strike(z *sector, p *pilot, a, m *Entity, arm string, amount int) {
	if a.HP <= 0 || m == nil || m != &p.ship && m.HP <= 0 || z.objects[m.ID] != m || z.objects[a.ID] != a {
		return
	}
	switch m {
	case b.port:
		z.damagePost(nil, m, amount, a, arm)
	case &p.ship:
		if p.Active == siegeTitan && !p.masked() {
			z.hitPilotWith(p, amount, a, a, arm)
		}
	default:
		if fleetContact(m) {
			z.fleetHit(a, m, arm, amount)
		}
	}
}

func (b *siegeBattle) support(z *sector, p *pilot, a *Entity) {
	if p.Active != siegeTitan || p.Docked || p.masked() || p.Action == "slip" || p.crossing() || distance(a, &p.ship) > 90 {
		return
	}
	amount := 1190
	if b.order == "cover" {
		amount = 2050
	}
	if repair := min(amount, p.MaxShield-p.Shield); repair > 0 {
		p.Shield += repair
		p.fresh = true
		z.impact(a, &p.ship, "link", repair)
		a.Action, a.Target = "link", p.ID
	}
}

func (b *siegeBattle) advanceWings(z *sector, p *pilot) {
	for side := range b.lines {
		for i := range b.active[side] {
			if b.lines[side][i].HP > 0 {
				b.position(side, i)
			}
		}
	}
	active := b.salvos[:0]
	for _, v := range b.salvos {
		if v.shooter.HP <= 0 || v.target != &p.ship && v.target.HP <= 0 || z.objects[v.Mark] != v.target || z.objects[v.Ship] != v.shooter {
			continue
		}
		if z.world.frame < v.End {
			active = append(active, v)
		} else {
			b.strike(z, p, v.shooter, v.target, "tide", v.damage)
		}
	}
	clear(b.salvos[len(active):])
	b.salvos = active
	for i := range siegeLine {
		for k := range 2 {
			s := (b.tick + i + k) % 2
			if i >= b.active[s] || p.Active != siegeTitan || b.port.HP <= 0 {
				continue
			}
			e := &b.lines[s][i]
			if e.HP <= 0 {
				continue
			}
			if s == 0 && i >= 8 && i < 12 {
				if (b.tick+7*i)%30 == 0 {
					b.support(z, p, e)
				}
				continue
			}
			period, amount, weapon := fleetCycle(i)
			period += 9
			if i >= 12 {
				amount = amount * 3 / 2
			}
			if s == 0 && i < 8 {
				period, amount = 28+i%5, 213
				if b.order == "siege" {
					amount = 1370
				}
				weapon = []string{"prism", "shard", "tide", "pulse"}[i%4]
			}
			if s == 1 && bomber(i) {
				period, amount, weapon = 33+i%7, 150, "tide"
			}
			if s == 1 && i >= 8 && i < 12 {
				period, amount, weapon = 27, 67, "shard"
			}
			// Without their commander the defenders cannot coordinate
			// the same rate of fire. The port has an independent fire desk.
			if s == 1 && !b.flagship(z) {
				period = period*2 + 4
			}
			elapsed := b.tick + (i*11+s*5+i/4)%period
			round, phase := elapsed/period, elapsed%period
			if weapon != "tide" && phase != 0 || phase >= 5 {
				continue
			}
			m := b.opponent(z, s, i, round)
			if s == 1 && bomber(i) && !p.masked() && distance(e, &p.ship) < 180 &&
				(b.flagship(z) || round%3 == 0) {
				m = &p.ship
			}
			if m == nil || m != &p.ship && m.HP <= 0 {
				continue
			}
			e.Action, e.Target = "attack", m.ID
			if weapon == "tide" {
				z.sequence++
				end := z.world.frame + uint64(math.Ceil(distance(e, m)/12/flightStep)) + 1
				v := resonance{Seq: z.sequence, Ship: e.ID, Mark: m.ID, From: [3]float64{e.X, e.Y, e.Z}, Start: z.world.frame, End: end}
				b.salvos = append(b.salvos, siegeRound{v, e, m, (phase+1)*amount/5 - phase*amount/5})
			} else {
				b.strike(z, p, e, m, weapon, amount)
			}
		}
	}
}
