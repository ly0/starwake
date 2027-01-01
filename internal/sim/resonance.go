package sim

import "math"

// The public launch fixes let an observer join in the middle of a crossing.
// The private effect owns both references. A new ship reusing the same id
// on another grid or after a reconnect can never inherit a pending hit.
type resonance struct {
	Unit  int        `json:"unit,omitempty"`
	Seq   uint64     `json:"seq"`
	Ship  string     `json:"ship"`
	Mark  string     `json:"mark"`
	Start uint64     `json:"start"`
	End   uint64     `json:"end"`
	From  [3]float64 `json:"from"`
	// One projected step in grid kilometres, regenerated from the current
	// line of sight. A snapshot never exposes the private fire solution.
	Step [3]float64 `json:"step,omitzero"`
}
type pendingEffect struct {
	intercepted int // cumulative projectile structure damage
	rocket      *heavyRocket
	solution    fireSolution
	resonance
	sender   *pilot
	target   *Entity
	phase    int
	strength int
}

func (z *sector) signalsInFlight() []resonance {
	var events []resonance
	for _, v := range z.transitEffects {
		if v.phase == tideDrive && v.sender != nil && v.target != nil {
			wave := v.resonance
			if v.rocket != nil {
				mark := z.movingMark(v.target)
				at := axis3{v.target.X, v.target.Y, v.target.Z}.add(mark.v.mul(flightStep))
				delta, _, _ := v.rocket.flightStep(at, v.target.rim())
				wave.Step = [3]float64{delta.x, delta.y, delta.z}
			}
			events = append(events, wave)
		}
	}
	if b := z.assault; b != nil {
		for _, shot := range b.salvos {
			if z.objects[shot.Ship] != nil && z.objects[shot.Mark] != nil {
				events = append(events, shot.resonance)
			}
		}
	}
	if b := z.armada; b != nil {
		for _, v := range b.salvos {
			if z.objects[v.Ship] != nil && z.objects[v.Mark] != nil {
				events = append(events, v)
			}
		}
	}
	return events
}
func (z *sector) scheduleEffect(p *pilot, e *Entity, phase, damage, ticks int) {
	frame := z.world.frame
	if phase == tideDrive {
		ticks = p.transitFrames(ticks)
	}
	z.sequence++
	flight := resonance{
		Seq: z.sequence, Ship: p.ID, Mark: e.ID, Start: frame, End: frame + uint64(ticks),
		From: [3]float64{p.ship.X, p.ship.Y, p.ship.Z},
	}
	z.transitEffects = append(z.transitEffects, pendingEffect{solution: z.salvo, resonance: flight, sender: p, target: e, phase: phase, strength: damage})
	p.Combat.Queued++
	z.fresh = true
}
func (z *sector) cancelEffects(p *pilot) {
	for i := range z.transitEffects {
		x := &z.transitEffects[i]
		if x.sender == p || x.target == &p.ship {
			if x.sender != nil {
				x.sender.Combat.Queued = max(0, x.sender.Combat.Queued-1)
			}
			*x = pendingEffect{}
		}
	}
	p.Combat.Queued = 0
}
func (z *sector) advanceEffects(frame uint64) {
	// Collect due work first: an impact may itself cause a rescue and
	// cancel another event on this grid.
	var due []pendingEffect
	next := z.transitEffects[:0]
	for _, x := range z.transitEffects {
		p, e := x.sender, x.target
		if p == nil {
			continue
		}
		if z.players[x.Ship] != p || z.objects[x.Mark] != e || !z.scannable(p, e) {
			p.Combat.Queued = max(0, p.Combat.Queued-1)
		} else if x.rocket != nil && x.rocketInFlight(frame) || x.rocket == nil && frame < x.End {
			next = append(next, x)
		} else {
			p.Combat.Queued = max(0, p.Combat.Queued-1)
			due = append(due, x)
		}
	}
	clear(z.transitEffects[len(next):])
	z.transitEffects = next
	for _, x := range due {
		p, e := x.sender, x.target
		if z.players[x.Ship] != p || z.objects[x.Mark] != e || !z.scannable(p, e) {
			continue
		}
		if x.rocket != nil {
			z.detonate(&x)
			continue
		}
		z.deliver(x.solution, p, &p.ship, e, x.phase, x.strength)
	}
	for _, p := range z.pilots {
		if p.winglets != nil {
			z.flyGroup(p, frame)
		}
	}
}

// Relative motion affects how much of a signal couples to a contact.
// The starter pulse has a fixed response within its envelope. Other
// profiles trade coherence, arrival time, reserve stock and capacitor.
func (z *sector) coupling(p *pilot, e *Entity, phase int) float64 {
	v := z.movingMark(e).v
	relative := v.sub(p.velocity)
	span := separationVector(&p.ship, e)
	reach := p.AttackRange
	if p.stats.Equipment != nil {
		reach = p.slotReach(phase)
	}
	rangeFraction := span.length() / max(1, reach)
	sideways := relative.cross(span.direction()).length() / (z.trackingFactor(&p.ship) * (1 - .5*p.skyShift(3)))
	size := float64(max(12, z.signature(e)))
	eff := p.emitterFactor(phase)
	if phase == tideDrive {
		size *= eff / p.fieldRatio("castDisrupt", "aoeCloudSizeBonus")
	} else {
		sideways /= eff
	}
	switch phase {
	case prismDrive:
		band := max(0, rangeFraction-.65) / .35
		return max(.12, 1/(1+band*band+.7*math.Pow(sideways*42/size, 2)))
	case tideDrive:
		return max(.2, min(1, .46+size/(105*(1+p.skyShift(3))))/(1+.23*v.length()*38/(size*(1+p.skyShift(2))*p.fieldRatio("castDisrupt", "aoeVelocityBonus"))))
	case shardDrive:
		return max(.33, 1-.52*math.Pow(rangeFraction, 3)) * attenuatedTracking(eff, sideways, size)
	case hushDrive:
		return max(.52, 1-.36*rangeFraction)
	}
	return attenuatedTracking(eff, sideways, size)
}
func (z *sector) damp(p *pilot, e *Entity) {
	if q := z.players[e.ID]; q != nil {
		q.Energy = max(0, q.Energy-q.moduleCost(adjusted(12, 1+p.skyShift(1))))
		q.Combat.Jam = max(q.Combat.Jam, 15)
		q.fresh = true
		return
	}
	inhibit := func(a *npc) {
		if &a.Entity == e {
			a.cooldown = max(12, a.cooldown)
		}
	}
	for i := range z.crew {
		inhibit(&z.crew[i])
	}
	if c := z.convoy; c != nil {
		for _, a := range c.foes {
			inhibit(a)
		}
	}
	if r := z.space.raid; r != nil {
		for i := range r.units {
			if &r.units[i].Entity == e {
				r.units[i].cooldown = max(12, r.units[i].cooldown)
			}
		}
	}
}
func (z *sector) applyResonance(p *pilot, source, e *Entity, phase, base int) {
	if !z.scannable(p, e) {
		return
	}
	_, immune := z.disposition(e, z.world.now())
	if immune {
		z.resolveCivil(p, e, 0, "immune", source)
		return
	}
	applied := z.coupling(p, e, phase)
	if phase == hushDrive {
		z.damp(p, e)
	}
	shield := e.Shield
	if q := z.players[e.ID]; q != nil {
		shield = q.Shield
	}
	// Two defence layers respond differently to crystal and tidal excitation.
	strength := float64(base) * applied
	if phase == prismDrive && shield > 0 || phase == tideDrive && shield <= 0 {
		strength *= 1.18
	}
	dmg := max(1, int(math.Round(strength)))
	if z.battle != nil {
		dmg = z.battle.applyResistance(e, operationEmitters[phase], dmg)
	}
	label := codex.Emitters[phase].Effect
	z.salvo.base, z.salvo.efficiency = base, int(math.Round(applied*100))
	z.weaponHit(p, source, e, dmg, label, applied)
}

// Area fire and single-target attacks share the same authority over damage, losses and kill reports.
func (z *sector) weaponHit(p *pilot, source, e *Entity, dmg int, label string, applied float64) {
	p.Combat.Applied, p.Combat.Last, p.Combat.At = int(math.Round(applied*100)), dmg, z.world.frame
	if q := z.players[e.ID]; q != nil {
		p.Combat.Last = 0
		z.hitPilotWith(q, dmg, &p.ship, source, label)
		return
	}
	p.Combat.Last = min(dmg, e.Shield+e.HP)
	if e.Kind == "drone" {
		z.strikeKite(p, source, e, dmg, label)
		return
	}
	if z.resolveCivil(p, e, dmg, label, source) {
		return
	}
	z.impact(source, e, label, min(dmg, e.Shield+e.HP))
	switch e.Kind {
	case "pirate":
		if !z.hitCutterFrom(p, source, e, dmg) {
			z.finishPirate(e, dmg, p)
		}
	case "raider", "warden":
		z.hitInvader(p, e, dmg)
	}
}

func (z *sector) startCycle(p *pilot, e *Entity) {
	head, d, i := p.head(), p.emitter(), p.Active
	b := &p.Rack
	if a := p.stats.Equipment; a != nil && a.Group == 0 {
		p.holdFire()
		return
	}
	if b.Loading[i] > 0 || b.Tuning[i] > 0 || p.Energy < p.chargeCost() {
		return
	}
	if d.Magazine > 0 && b.Loaded[i] == 0 {
		if !p.startReload() {
			p.holdFire()
			if p.Action == "attack" {
				p.stop()
			}
			p.notice("备舱已空 · 请返港补给")
		}
		return
	}
	if !z.commitCycle(p, e, z.world.now()) {
		p.holdFire()
		if p.Action == "attack" {
			p.stop()
		}
		p.notice("许可已变更，已停火")
		return
	}
	units := p.firingUnits()
	hot := min(units, p.cycleHeat("emitter", head+firstHead, false))
	if hot > 0 {
		defer p.cycleHeat("emitter", head+firstHead, true)
	}
	p.displayUntil = z.world.frame + uint64(d.Cycle)
	p.cooldown, p.Cooldown, p.Energy = d.Cycle, d.Cycle, p.Energy-p.chargeCost()
	if d.Magazine > 0 && head != kiteDrive {
		b.Loaded[i] -= units
		if b.Loaded[i] == 0 {
			p.startReload()
		}
	}
	dmg := max(1, p.stats.Damage*d.Strength*p.lens().Strength/10000)
	dmg = dmg * (100*units + p.heatGain(15)*hot) / 100
	if p.Flare > 0 {
		dmg = dmg * 155 / 100
	}
	prior := z.salvo
	z.salvo = z.chamber(p, e, head, 0, hot)
	defer func() { z.salvo = prior }()
	if _, immune := z.disposition(e, z.world.now()); immune {
		z.resolveCivil(p, e, 0, "immune", &p.ship)
		return
	}
	switch head {
	case prismDrive:
		p.Combat.Focus = min(4, p.Combat.Focus+1)
		dmg = dmg * (100 + 24*(p.Combat.Focus-1)) / 100
	case tideDrive:
		delay := p.launcherDelay(head, distance(&p.ship, e))
		z.scheduleEffect(p, e, head, dmg, delay)
		return
	case shardDrive:
		unit := max(1, dmg/3)
		z.scheduleEffect(p, e, head, unit, 1)
		z.scheduleEffect(p, e, head, unit, 2)
		dmg = max(1, dmg-2*unit)
	case kiteDrive:
		z.launchGroup(p, e, dmg)
		return
	}
	z.applyResonance(p, &p.ship, e, head, dmg)
}
