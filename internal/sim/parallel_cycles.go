package sim

import (
	"math/bits"
)

// Runs are transient, private sensor orders. One target and one consent
// per channel. The two legacy summary strings are never authorisations.
func (p *pilot) summarizeRuns() {
	if p.stats.Equipment == nil {
		return
	}
	p.Fire, p.Sensors.Fire, p.displayUntil, p.Combat.Focus = "", "", 0, 0
	for j, id := range p.Sensors.Runs {
		if id == "" {
			continue
		}
		track := p.contactFor(id)
		if track == nil {
			continue
		}
		if track.Left > 0 || track.Waiting {
			if p.Sensors.Fire == "" {
				p.Sensors.Fire = id
			}
		} else {
			if p.Fire == "" {
				p.Fire, p.displayUntil = id, p.circuits[j].visibleUntil
			}
			p.Combat.Focus = max(p.Combat.Focus, p.circuits[j].focus)
		}
	}
}
func (p *pilot) lit(id string, frame uint64) bool {
	if p.stats.Equipment == nil {
		return p.Fire == id && frame < p.displayUntil
	}
	for j, k := range p.Sensors.Runs {
		if k == id && frame < p.circuits[j].visibleUntil {
			return true
		}
	}
	return false
}
func (p *pilot) covering(e *Entity) bool {
	d := distance(&p.ship, e)
	if a := p.stats.Equipment; a != nil {
		for j, id := range p.Sensors.Runs {
			if id == e.ID && a.plan.kindAt(j) >= 0 && d <= p.slotReach(a.plan.kindAt(j))+.00001 {
				t := p.contactFor(e.ID)
				return t != nil && t.ref == e && !t.Waiting && t.Left == 0
			}
		}
		return false
	}
	return p.Fire == e.ID && d <= p.AttackRange+.00001
}
func (p *pilot) stopChannels(mask int) {
	for j := range p.Sensors.Runs {
		if mask&(1<<j) == 0 {
			continue
		}
		p.Sensors.Runs[j] = ""
		p.circuits[j] = channelRun{}
	}
	p.summarizeRuns()
	if a := p.stats.Equipment; a != nil && p.Action == "attack" && (a.plan.main() < 0 || p.Sensors.Runs[a.plan.main()] != p.Target) {
		p.stop()
	}
	p.fresh = true
}
func (p *pilot) stopAt(id string) {
	if p.stats.Equipment == nil {
		if p.Fire == id || p.Sensors.Fire == id {
			p.holdFire()
			if p.Action == "attack" {
				p.stop()
			}
		}
		return
	}
	mask := 0
	for j, target := range p.Sensors.Runs {
		if target == id {
			mask |= 1 << j
		}
	}
	if mask != 0 {
		p.stopChannels(mask)
	}
}
func (p *pilot) channelOrder(c Command) int {
	a := p.stats.Equipment
	if a == nil {
		return -1
	}
	j := a.plan.main()
	if c.Slot != 0 {
		if c.Op != "cycle" && c.Op != "cease" || c.Origin != p.sector+1 || c.Item != p.grid.info.Orbit || c.Ref != p.Equipment.Order || c.Note != p.Equipment.Ships[p.Active] {
			return -1
		}
		j = channel(c.Slot - 1)
	}
	if a.plan.kindAt(j) < 0 {
		return -1
	}
	return j
}
func (z *sector) runChannels(p *pilot, e *Entity, c Command, closeIn bool, risk string) bool {
	j := p.channelOrder(c)
	if j < 0 {
		p.notice("请核对槽位，选择已启用的交战装备")
		return false
	}
	if !z.acquire(p, e, closeIn) {
		return false
	}
	mask := p.Rack.Groups[p.Active].mask(j)
	for i := range p.Sensors.Runs {
		if mask&(1<<i) == 0 {
			continue
		}
		if p.Sensors.Runs[i] != e.ID {
			p.circuits[i] = channelRun{}
		}
		p.Sensors.Runs[i] = e.ID
		p.circuits[i].risk = risk
	}
	p.summarizeRuns()
	p.fresh = true
	return true
}
func (z *sector) channelCycles(p *pilot, v fittedShip) {
	if p.Docked || p.crossing() || p.Action == "slip" || p.Action == "align" || p.Fire == "" {
		return
	}
	done := 0
	for j := range channelCount {
		id := p.Sensors.Runs[j]
		if id == "" || done&(1<<j) != 0 {
			continue
		}
		mask := p.Rack.Groups[p.Active].mask(j)
		done |= mask
		e := z.objects[id]
		t := p.contactFor(id)
		k := v.kindAt(j)
		if k < 0 || t == nil || t.ref != e || e == nil || !z.canAttack(p, e) {
			p.stopChannels(mask)
			continue
		}
		if !z.hasFix(p, e) || distance(&p.ship, e) > p.slotReach(k)+1e-6 {
			continue
		}
		z.runGroup(p, v, j, mask, k, e)
		if p.Docked || p.stats.Equipment == nil || p.stats.Equipment.plan != v {
			break
		}
	}
	p.summarizeRuns()
}

// Keep the instrument and the actual trigger on the same cost basis.
// The lens rounds per gun. The local field then applies once per volley.
func (p *pilot) volleyCost(k, units int) (emitterSpec, int) {
	d := p.modifyEmitter(k, codex.Emitters[k])
	return d, p.moduleCost((d.Draw*p.lens().Draw + 99) / 100 * units)
}

func (z *sector) runGroup(p *pilot, v fittedShip, j, mask, k int, e *Entity) {
	b := &p.Rack
	if b.Tuning[p.Active] > 0 {
		return
	}
	if p.weaponStrength(k) <= 0 {
		return
	}
	units := bits.OnesCount(uint(mask))
	d, cost := p.volleyCost(k, units)
	waiting := false
	for i := range channelCount {
		if mask&(1<<i) == 0 {
			continue
		}
		if b.Switches.Cycles[i] > 0 || p.Sensors.Runs[i] != e.ID || v.kindAt(i) != k {
			return
		}
		n, t := b.feed(v, i)
		if t > 0 {
			waiting = true
			continue
		}
		if d.Magazine > 0 && n == 0 {
			if !p.reloadChannel(v, i) {
				if k == kiteDrive && p.winglets != nil {
					return
				}
				p.stopChannels(mask)
				p.notice(d.Name + " · 备舱已空")
				return
			}
			waiting = true
		}
	}
	if waiting || p.Energy < cost {
		return
	}
	if !z.commitAuthorized(p, e, z.world.now(), p.circuits[j].risk) {
		p.stopChannels(mask)
		p.notice(d.Name + " · 许可已变更，已停火")
		return
	}
	p.Energy -= cost
	heatMask := mask & 255
	hot := p.maskHeat("emitter", k+firstHead, false, heatMask)
	if hot > 0 {
		defer p.maskHeat("emitter", k+firstHead, true, heatMask)
	}
	focus := 0
	for i := range channelCount {
		if mask&(1<<i) == 0 {
			continue
		}
		b.Switches.Cycles[i] = uint8(d.Cycle)
		x := &p.circuits[i]
		x.visibleUntil = z.world.frame + uint64(d.Cycle)
		if k == prismDrive {
			x.focus = min(4, x.focus+1)
			focus = x.focus
		}
		if i == v.main() {
			p.Cooldown = d.Cycle
		}
		if d.Magazine > 0 && k != kiteDrive {
			n, _ := b.feed(v, i)
			b.setFeed(v, i, n-1, 0)
			if n == 1 {
				p.reloadChannel(v, i)
			}
		}
	}
	damage := max(1, p.stats.Damage*d.Strength*p.lens().Strength/10000)
	damage = adjusted(damage*(100*units+p.heatGain(15)*hot)/100, p.weaponStrength(k))
	if p.Flare > 0 {
		damage = damage * 155 / 100
	}
	prior := z.salvo
	z.salvo = z.chamber(p, e, k, mask, hot)
	defer func() { z.salvo = prior }()
	if _, immune := z.disposition(e, z.world.now()); immune {
		z.resolveCivil(p, e, 0, "immune", &p.ship)
		return
	}
	switch k {
	case prismDrive:
		damage = damage * (100 + 24*(focus-1)) / 100
	case tideDrive:
		z.scheduleEffect(p, e, k, damage, p.launcherDelay(k, distance(&p.ship, e)))
		return
	case shardDrive:
		unit := max(1, damage/3)
		z.scheduleEffect(p, e, k, unit, 1)
		z.scheduleEffect(p, e, k, unit, 2)
		damage = max(1, damage-2*unit)
	case kiteDrive:
		z.launchGroup(p, e, damage)
		return
	}
	z.applyResonance(p, &p.ship, e, k, damage)
}
