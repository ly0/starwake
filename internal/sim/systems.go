package sim

import "math"

func (p *pilot) endCombat() {
	p.resetSignals()
	p.clearSensors()
	p.Barrier, p.Flare = 0, 0
	p.SectorScan, p.ScanTotal = 0, 0
}
func (p *pilot) cease(target string) {
	if c := p.contactFor(target); c != nil {
		p.release(c)
	}
	if p.stats.Equipment != nil {
		p.stopAt(target)
	} else if p.Fire == target || p.Sensors.Fire == target {
		p.holdFire()
	}
	if p.Target == target && (p.Action == "attack" || p.Action == "orbit" || p.Action == "hold" || p.Action == "approach") {
		p.stop()
	}
}
func (z *sector) useSystems(p *pilot, c Command) bool {
	switch c.Op {
	case "cycle":
		e := z.objects[c.Target]
		if !z.orderFire(p, e, c, false) {
			return true
		}
		if p.Action == "spool" || p.Action == "mine" && c.Slot == 0 || p.Action == "align" || p.Action == "dock" || p.Action == "jump" || p.Action == "attack" && c.Slot == 0 {
			p.stop()
		}
		if a := p.stats.Equipment; a != nil {
			if z.hasFix(p, e) {
				p.notice(codex.Emitters[a.plan.kindAt(p.channelOrder(c))].Name + " 已连接 · " + e.Name)
			}
		} else if p.Fire != "" {
			p.notice(p.emitter().Name + " 已连接 · " + e.Name)
		}
	case "cease":
		if c.Slot != 0 {
			j := p.channelOrder(c)
			if j >= 0 && p.Sensors.Runs[j] == c.Target {
				p.stopChannels(p.Rack.Groups[p.Active].mask(j))
			}
			return true
		}
		p.breakBeams("")
		p.holdFire()
		if p.Action == "attack" {
			p.stop()
		}
	case "activate":
		a := c.Item
		if a < 1 || a > 3 || p.stats.Abilities&(1<<a) == 0 {
			p.notice("请先安装对应的主动设备")
			return true
		}
		index := a - 1
		if p.Reuse[index] > 0 {
			p.notice("设备仍在冷却")
			return true
		}
		cost := p.moduleCost([...]int{24, 30, 22}[index])
		if p.Energy < cost {
			p.notice("电容不足")
			return true
		}
		switch a {
		case 1:
			p.Flare = 40
			p.notice("谐振已启动 · 伤害强化 8 秒")
		case 2:
			p.Barrier = 40
			p.notice("白昼屏障 · 减伤 8 秒")
		case 3:
			if v := z.convoy; v != nil && v.ID == c.Target && !v.ended() {
				if v.vessel.Shield >= v.Capacity || distance(&p.ship, &v.vessel) > shieldLinkKM {
					p.notice("请接近 16 km 内护盾受损的运输舰")
					return true
				}
				if !z.linkReady(p, &v.vessel, "") {
					return true
				}
				z.boostConvoy(p, p.stats.Link)
				break
			}
			if g := z.battle; g != nil && g.ally != nil && c.Target == g.ally.ID {
				e := g.ally
				if e.HP >= e.MaxHP || e.HP <= 0 || distance(&p.ship, e) > shieldLinkKM {
					p.notice("请选择 16 km 内受损的援护目标")
					return true
				}
				if c.Mode != "" || (c.Origin != 0 || c.Slot != 0) && (c.Origin != z.info.ID+1 || c.Slot != z.info.Orbit+1) || !z.linkReady(p, e, "") {
					return true
				}
				if g.assist(z, p, shieldBand, adjusted(p.stats.Link, p.pulseFactor(52))) <= 0 {
					return true
				}
				break
			}
			if e := z.objects[c.Target]; z.fieldActor(e) != nil {
				if c.Mode != "" || (c.Origin != 0 || c.Slot != 0) && (c.Origin != z.info.ID+1 || c.Slot != z.info.Orbit+1) || distance(&p.ship, e) > shieldLinkKM {
					p.notice("请在 16 km 内重新确认建筑目标")
					return true
				}
				if !z.linkReady(p, e, "") {
					return true
				}
				gain := adjusted(p.stats.Link, p.pulseFactor(52))
				if _, why := z.smallFieldAid(p, &p.ship, e, shieldBand, gain); why != "" {
					p.notice(why)
					return true
				}
				break
			}
			if !z.shareShield(p, z.players[c.Target], c, z.world.now()) {
				return true
			}
		}
		p.Reuse[index] = [...]int{120, 130, 30}[index]
		if p.cycleHeat([...]string{"flare", "barrier", "link"}[index], 0, true) > 0 {
			p.Reuse[index] = (p.Reuse[index]*(100-p.heatGain(15)) + 50) / 100
		}
		p.CD = p.Reuse
		p.Energy -= cost
		p.dirty()
	case "consume":
		if c.Item != cell && c.Item != sealant || p.Items[c.Item] < 1 {
			p.notice("货舱中没有该补给品")
			return true
		}
		if p.Reuse[3] > 0 {
			p.notice("补给通道冷却中")
			return true
		}
		if c.Item == cell {
			if p.Energy >= 100 {
				p.notice("电容已满")
				return true
			}
			p.Energy = min(100, p.Energy+p.moduleCost(65))
		} else {
			if p.Hull >= p.MaxHull {
				p.notice("舰体完好")
				return true
			}
			paid := p.overhaul(85)
			z.layerImpact(&p.ship, &p.ship, "link", paid.sum(), paid)
		}
		p.Reuse[3] = 60
		p.CD = p.Reuse
		p.adjust(c.Item, -1)
		p.notice("已使用 " + codex.Goods[c.Item].Name)
	default:
		return false
	}
	return true
}
func (z *sector) systemsTick(p *pilot) {
	if p.Reuse != [4]int{} {
		for i, n := range p.Reuse {
			if n > 0 {
				p.Reuse[i]--
			}
		}
		p.CD = p.Reuse
	}
	if p.Flare > 0 {
		p.Flare--
	}
	if p.Barrier > 0 {
		p.Barrier--
	}
	if p.SectorScan > 0 {
		p.SectorScan--
		if p.SectorScan == 0 {
			z.reveal(p)
		}
	}
	if p.calibrate > 0 {
		p.calibrate--
	}
	p.Cooldown = max(p.cooldown-1, 0)
	if a := p.stats.Equipment; a != nil && a.plan.main() >= 0 {
		p.Cooldown = max(p.Cooldown, int(p.Rack.Switches.Cycles[a.plan.main()]))
	}
	z.checkContacts(p, true)
}

// Fire control is independent from motion. Range, visibility, docking
// and protection are rechecked by the sector for every firing cycle.
func (z *sector) tracking(p *pilot) {
	if a := p.stats.Equipment; a != nil {
		z.channelCycles(p, a.plan)
		return
	}
	if p.Fire == "" || p.Docked || p.crossing() {
		return
	}
	e := z.objects[p.Fire]
	if e == nil || !z.canAttack(p, e) || !z.hasFix(p, e) {
		p.cease(p.Fire)
		p.notice("交战目标已失效")
		return
	}
	if p.Action == "slip" || p.Action == "align" || p.cooldown > 0 || distance(&p.ship, e) > p.AttackRange+1e-6 {
		return
	}
	z.startCycle(p, e)
}

// Keep one broadcast interval of visual events. A sector can't accumulate
// unbounded history when congested. Clients suppress duplicates by sequence.
func (z *sector) layerImpact(a, b *Entity, kind string, n int, applied healthBands) {
	z.sequence++
	// A hidden ship may be hit by a pulse. No positional flash is public
	// until it breaks cloak or loses its hull.
	if (kind == "pulse" || kind == "nova") && b.Kind == "player" {
		if q := z.players[b.ID]; q != nil && q.masked() && (ringDevice(product(z.salvo.unit)) || dropBay(product(z.salvo.unit)) || flakGun(product(z.salvo.unit))) {
			z.report(a, b, kind, applied)
			return
		}
	}
	if len(z.effects) >= 96 {
		copy(z.effects, z.effects[1:])
		z.effects = z.effects[:95]
	}
	z.effects = append(z.effects, Impact{
		Seq: z.sequence, Source: a.ID, Victim: b.ID, Amount: n, Effect: kind, Parts: applied,
		X: math.Round(b.X*100) / 100, Y: math.Round(b.Y*100) / 100,
		Z: math.Round(b.Z*100) / 100, ticks: 5,
	})
	if kind == "pulse" && ringDevice(product(z.salvo.unit)) {
		z.effects[len(z.effects)-1].Ring = z.salvo.unit
	}
	z.report(a, b, kind, applied)
}
func (z *sector) ageImpacts() {
	i := 0
	for _, e := range z.effects {
		e.ticks--
		if e.ticks <= 0 {
			continue
		}
		z.effects[i] = e
		i++
	}
	clear(z.effects[i:])
	z.effects = z.effects[:i]
}
