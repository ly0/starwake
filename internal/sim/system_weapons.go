package sim

import (
	"fmt"
	"math"
	"slices"
)

// Geometry is fixed by the host at ignition. An area weapon can miss a
// moving ship. A focused strike needs both the original hull and a lock.
type fireZone struct {
	Arc    []string  `json:"arc,omitempty"`
	FuseMS int       `json:"fuseMS,omitempty"`
	Mark   string    `json:"mark,omitempty"`
	Half   int       `json:"half,omitempty"`
	Drain  int       `json:"drain,omitempty"`
	Warmup int       `json:"warmup"`
	Shape  string    `json:"shape"`
	Sender string    `json:"sender"`
	Weapon int       `json:"weapon"`
	Key    int64     `json:"key"`
	From   [3]int32  `json:"from"`
	To     [3]int32  `json:"to"`
	Next   *[3]int32 `json:"next,omitempty"`
	Delay  int       `json:"delay,omitempty"`
	Remain int       `json:"remain,omitempty"`
	Radius int       `json:"radius,omitempty"`
}

const coneHalfAngle = math.Pi / 6 // local choice for the unspecific cone width

func (a *article) early(k string) int { return systemSteps(int(a.factor(k))) }
func (a *article) windup() int {
	return max(a.early("damageDelayDuration"), a.early("doomsdayWarningDuration"))
}
func (a *article) radiusM() int {
	return max(int(a.factor("doomsdayDamageRadius")), int(a.factor("doomsdayAOERange")))
}
func (p *pilot) remoteRate() float64 {
	if p.systems != nil && p.systems.snare > 0 {
		return .5
	}
	return 1
}
func (r *systemRun) zone(p *pilot, a *article) fireZone {
	age := r.Length - r.Left - a.windup()
	v := fireZone{Sender: p.ID, Weapon: r.ID, Key: r.Key, Delay: r.Delay, Warmup: a.windup(), Remain: max(0, a.early("doomsdayDamageDuration")-max(0, age)), From: millimetres(r.start), To: millimetres(r.tip(a, age)), Radius: a.radiusM(), Shape: a.Role}
	if age <= 0 {
		v.Drain = int(a.factor("doomsdayEnergyNeutRadius"))
	}
	switch a.Role {
	case "sweep":
		next := millimetres(r.start.add(r.end.mul(.001 * a.Stats["reachM"])))
		v.Next = &next
	case "daystar":
		v.Mark = r.Target
		v.To = millimetres(r.start.add(separationVector(&p.ship, r.source)))
	case "cone":
		v.Half = int(math.Round(coneHalfAngle * 180 / math.Pi))
	}
	if a.Branch == "remotePulse" {
		v.Shape = "pulse"
	}
	return v
}

// A successful discharge is a separate event. An interrupted lock or
// missing snapshot cannot be mistaken for a shot by a remote renderer.
// Neither the flare nor its target metadata contributes damage.
func (z *sector) discharge(p *pilot, a *article, r *systemRun) {
	v := r.zone(p, a)
	z.impact(&p.ship, &p.ship, "discharge", 0)
	z.effects[len(z.effects)-1].Burst = &v
}
func (z *sector) activeFields() (hazards []fireZone, fields []hullField) {
	hazards = z.ordnanceWarnings()
	for _, b := range z.projections {
		post := z.posts[b.deck.post]
		if post != nil && b.hit && b.until > z.world.frame && z.wallVisible(b.target) && z.fireDecks[b.deck.post] == b.deck {
			fields = append(fields, hullField{Kind: b.beam.Role, Ship: post.ID, Target: b.target.ID, Left: int(b.until - z.world.frame)})
		}
	}
	for _, p := range z.pilots {
		if p.Docked || p.Hull <= 0 || p.systems == nil || p.masked() || p.crossing() || p.Action == "slip" {
			continue
		}
		for i := range p.systems.slots {
			r := &p.systems.slots[i]
			if r.ID == 0 || r.Cold || r.Left == 0 {
				continue
			}
			a := product(r.ID)
			switch a.Role {
			case linkRole:
				if r.source != nil && z.objects[r.Target] == r.source && z.hasFix(p, r.source) {
					fields = append(fields, hullField{Ship: p.ID, Kind: a.Role, Target: r.Target, Charge: 100 * (r.Length - r.Left) / max(1, r.Length), Tuned: r.Tuned})
				}
			case fieldRole:
				fields = append(fields, hullField{Ship: p.ID, Kind: fieldMode(r.Charge), Target: r.Target, Left: r.Left, Radius: p.fieldReach(a, r.Charge), Charge: 100 * (r.Length - r.Left) / max(1, r.Length)})
			case massRole:
				fields = append(fields, hullField{Ship: p.ID, Kind: massRole, Left: r.Left, Charge: 100 * (r.Length - r.Left) / max(1, r.Length)})
			case "bridge", "industryBridge", "core", "cloneLine", "fortify", "triage", "shelter":
				fields = append(fields, hullField{Ship: p.ID, Kind: a.Role})
			case "leapDrive", "leapField":
				fields = append(fields, hullField{Ship: p.ID, Kind: a.Role, Radius: int(a.factor("mjfgRadius")), Charge: 100 * (r.Length - r.Left) / max(1, r.Length)})
			default:
				if a.Branch != "solar" && a.Branch != "pike" && a.Branch != "remotePulse" {
					continue
				}
				if a.Role == "daystar" && !z.hasFix(p, r.source) {
					continue
				}
				hazards = append(hazards, r.zone(p, a))
			}
		}
	}
	if z.world != nil && len(z.posts)+len(z.probeActors) > 0 {
		now, tick := z.world.now(), z.world.hub.nets.tick.Load()
		for _, f := range z.localProbeFields() {
			q := z.beaconFor(f)
			if q == nil {
				continue
			}
			if f.ProbeEnd > tick {
				a := product(f.Item)
				kind := "interdiction"
				if f.Item == washSphere {
					kind = "stasisWave"
				}
				left := int(f.ProbeEnd - tick)
				fields = append(fields, hullField{Kind: kind, Ship: q.ID, Radius: a.n("radiusM"), Left: left, Charge: 100 - left*100/probeTicks(f.Item)})
			} else if f.ProbeEnd == 0 && f.active(now) {
				fields = append(fields, hullField{Kind: "interdiction", Ship: q.ID, Radius: int(math.Round(1000 * f.Radius))})
			}
		}
	}
	return hazards, fields
}

func (z *sector) checkHeavy(p *pilot, a *article, r *systemRun, c Command) string {
	if z.info.Security >= .5 || p.invulnerable() {
		return "此处不能激活投射武器"
	}
	if p.ewarMuted() && a.Branch == "remotePulse" {
		return "感应阵列运行时不能启用电子投射"
	}
	if c.Mode != "" && ((c.Mode != suspect && c.Mode != criminal) || !p.Safety.permits(c.Mode)) {
		return "交战授权与安全等级不符"
	}
	r.start = p.position()
	d := axis3{c.X, c.Y, c.Z}
	if math.IsNaN(d.length()) || d.length() > 2000 {
		return "请重新指定武器落点"
	}
	e := z.objects[c.Target]
	if c.Target != "" {
		if !z.scannable(p, e) {
			return "瞄准参考目标已离开"
		}
		d = separationVector(&p.ship, e)
		if a.Role == "daystar" {
			return z.aimDaystar(p, e, r)
		}
	} else if a.Role == "daystar" {
		return daystarTargets
	}
	if d.length() < .001 {
		d = p.face.vector()
	}
	r.axis = d.direction()
	if a.Branch == "remotePulse" {
		if a.Role == "castHold" && z.info.Security > 0 {
			return "跃迁干扰场仅限零安或虫洞空间"
		}
		if c.Target == "" && c.X == 0 && c.Y == 0 && c.Z == 0 {
			return "请指定脉冲中心"
		}
		if d.length() > .001*a.Stats["reachM"] {
			return "脉冲中心超出投射距离"
		}
		r.end = r.start.add(d)
		if !p.flightSpace().holds(r.end) {
			return "脉冲中心在航区外"
		}
	}
	if a.Role == "sweep" {
		finish := z.objects[c.Note]
		if c.Note == "" || !z.scannable(p, finish) || finish == e {
			return "扫掠器需要两个不同的定位目标"
		}
		r.end = separationVector(&p.ship, finish).direction()
		if r.axis.dot(r.end) < -0.9999 {
			return "两个端点近乎相反，请重新选择扫掠方向"
		}
	}
	return ""
}

func (z *sector) launchHeavy(p *pilot, a *article, r *systemRun) {
	r.Delay = a.windup()
	k := p.controller()
	k.anchor = max(k.anchor, a.early("doomsdayImmobilityDuration"))
	k.exhaust = max(k.exhaust, a.early("doomsdayNoJumpOrCloakDuration"))
	if k.anchor > 0 {
		p.stop()
		p.Boost, p.BoostTicks = 0, 0
		p.Rack.Switches.Drive = 0
		p.boostHot = false
	}
	now := z.world.now()
	p.Law.Weapons = max(p.Law.Weapons, now+weaponsSeconds)
	r.lastTick = -1
	if r.siege != nil {
		if d := z.fireDecks[r.siege.post]; d != nil && d.helm != nil {
			d.helm.notice(fmt.Sprintf("驻港火控预警 · %s 正瞄准 %s，%.1f 秒后释放 %s", p.ship.Name, r.source.Name, flightStep*float64(r.Delay), a.Name))
			d.helm.fresh = true
		}
	}
	for _, q := range z.pilots {
		if q == p || q.Docked || q.crossing() {
			continue
		}
		if a.Role == "daystar" && &q.ship != r.source {
			continue
		}
		if a.Role != "daystar" && !r.within(a, q.position(), 0, 3) && a.Role != "sweep" {
			continue
		}
		q.notice(fmt.Sprintf("武器预警 · %s 将在 %.1f 秒后释放 %s", p.ship.Name, flightStep*float64(r.Delay), a.Name))
		q.fresh = true
	}
	z.fresh = true
}

func (r *systemRun) tip(a *article, age int) axis3 {
	if a.Branch == "remotePulse" {
		return r.end
	}
	dir := r.axis
	if a.Role == "sweep" {
		span := max(1, a.early("doomsdayDamageDuration")-a.early("doomsdayDamageCycleTime"))
		f := max(0., min(1., float64(age)/float64(span)))
		// Uniform angular speed gives the same dwell at both ends.
		theta := dir.separation(r.end)
		if theta > 1e-6 {
			dir = dir.mul(math.Sin((1 - f) * theta)).add(r.end.mul(math.Sin(f * theta))).direction()
		}
	}
	return r.start.add(dir.mul(a.Stats["reachM"] * .001))
}
func (r *systemRun) within(a *article, at axis3, age int, margin float64) bool {
	tip := r.tip(a, age)
	radius := .001*float64(a.radiusM()) + margin
	if a.Branch == "remotePulse" {
		return at.sub(tip).length() <= radius
	}
	dir := tip.sub(r.start)
	delta := at.sub(r.start)
	unit := dir.direction()
	projected := delta.dot(unit)
	if projected < -margin || projected > dir.length()+margin {
		return false
	}
	if a.Role == "cone" {
		radius = margin + max(0., projected)*math.Tan(coneHalfAngle)
	}
	return delta.sub(unit.mul(projected)).length() <= radius
}
func (z *sector) signatureScale(e *Entity, required float64) float64 {
	if required <= 0 {
		return 1
	}
	return min(1., float64(z.signature(e))/required)
}

func (z *sector) capitalYield(p *pilot, a *article, e *Entity) (int, float64) {
	amount := a.factor("emDamage") + a.factor("explosiveDamage") + a.factor("thermalDamage") + a.factor("kineticDamage")
	if a.Branch == "solar" {
		amount *= 1 + .1*float64(p.subject(166))
	}
	if a.Branch == "pike" {
		amount *= 1 + .05*float64(p.subject(175))
	}
	scale := z.signatureScale(e, a.factor("signatureRadius"))
	n := max(1, int(math.Round(amount*scale)))
	if q := z.players[e.ID]; q != nil {
		n = q.localHealth(adjusted(n, q.weatherDamage(a)), -1)
	}
	return n, scale
}

func (z *sector) capitalDamage(p *pilot, a *article, e *Entity) {
	n, scale := z.capitalYield(p, a, e)
	z.weaponHit(p, &p.ship, e, n, "nova", scale)
}

func (z *sector) drainBurst(p, q *pilot, a *article, amount, signature float64) {
	if q == nil || amount <= 0 || q.invulnerable() {
		return
	}
	total := int(math.Round(amount * z.signatureScale(&q.ship, signature)))
	if total <= 0 {
		return
	}
	q.drainSystem(q.systemGJ(total))
	q.fresh = true
	z.impact(&p.ship, &q.ship, "siphon", total)
}
func (z *sector) castPulse(p, q *pilot, a *article, r *systemRun) {
	if q == nil || q.invulnerable() {
		return
	}
	if a.Role == "castDrain" {
		z.drainBurst(p, q, a, a.factor("energyNeutralizerAmount"), a.factor("doomsdayAOESignatureRadius"))
		return
	}
	scale := 1.
	if a.Role == "castWeb" {
		scale = p.trait("castWebStrength")
	}
	if a.Role == "castBlind" {
		if q.jamShield() || waveRoll(p.ID, q.ID, r.Slot, z.world.frame) >= a.factor("scanRadarStrengthBonus")/q.sensorStrength() {
			return
		}
		q.clearSensors()
	}
	if a.Role == "castDamp" || a.Role == "castDisrupt" {
		scale = q.signalScale(a.Role)
	}
	if scale <= 0 {
		return
	}
	q.broadcast(a, a.early("doomsdayAOEDuration"), scale)
	q.notice("受投射干扰 · " + a.Name)
	q.fresh = true
	z.impact(&p.ship, &q.ship, "jam", 0)
}

func (z *sector) advanceHeavy(p *pilot, a *article, r *systemRun, now int64) {
	if a.Role == "daystar" && (r.source == nil || z.objects[r.Target] != r.source || !z.hasFix(p, r.source)) {
		// Reacquiring the contact cannot resume a broken charge.
		r.Cold, r.Repeat, r.Delay = true, false, 0
		p.notice("定向末日中断 · 已丢失锁定")
		p.fresh, z.fresh = true, true
		return
	}
	if r.Delay > 0 {
		return
	}
	age := r.Length - r.Left - a.windup()
	duration := a.early("doomsdayDamageDuration")
	every := max(1, a.early("doomsdayDamageCycleTime"))
	if age < 0 || age == r.lastTick || age%every != 0 {
		return
	}
	r.lastTick = age
	if a.Role == "daystar" {
		r.Cold = true
		if r.siege != nil {
			z.strikeCitadel(p, a, r, now)
			return
		}
		e := r.source
		if !z.daystarHull(e) || !z.commitAuthorized(p, e, now, r.risk) {
			return
		}
		z.discharge(p, a, r)
		z.capitalDamage(p, a, e)
		return
	}
	if age == 0 {
		z.discharge(p, a, r)
		if a.Role == "castHold" {
			z.createWake(a.ID, r.end, a.radiusM(), a.early("doomsdayAOEDuration"))
			r.Cold = true
			return
		}
	}
	if a.Role == "castHold" {
		return
	}
	// Snapshot the candidates before applying losses. Newly ejected escape
	// capsules and wrecks cannot be hit by the same tick that created them.
	var ids []string
	for id, e := range z.objects {
		if e == nil || e == &p.ship || !z.scannable(p, e) {
			continue
		}
		if a.Branch == "remotePulse" && e.Kind != "player" {
			continue
		}
		switch e.Kind {
		case "player", "drone", "pirate", "warden", "raider", "trader", "guard", "habitat", "depot", "vacant":
		default:
			continue
		}
		ids = append(ids, id)
	}
	slices.Sort(ids)
	for _, id := range ids {
		e := z.objects[id]
		if !z.scannable(p, e) {
			continue
		}
		_, immune := z.disposition(e, now)
		if immune {
			continue
		}
		at := axis3{e.X, e.Y, e.Z}
		q := z.players[id]
		drain := age == 0 && q != nil && at.sub(r.start).length() <= a.factor("doomsdayEnergyNeutRadius")*.001 && a.factor("doomsdayEnergyNeutAmount") > 0
		strike := r.within(a, at, age, 0)
		if !(drain || strike) || !z.commitAuthorized(p, e, now, r.risk) {
			continue
		}
		if drain {
			z.drainBurst(p, q, a, a.factor("doomsdayEnergyNeutAmount"), a.factor("doomsdayEnergyNeutSignatureRadius"))
		}
		if !strike {
			continue
		}
		if a.Branch == "remotePulse" {
			z.castPulse(p, q, a, r)
			continue
		}
		if a.Role == "pike" && q != nil && !q.invulnerable() {
			k := q.controller()
			k.snare = max(k.snare, a.early("doomsdayAppliedDBuffDuration"))
			q.fresh = true
		}
		z.capitalDamage(p, a, e)
	}
	if age+every >= duration {
		r.Cold = true
	}
}
