package sim

import (
	"math"
	"slices"
)

// The numbers address published buff collections, *not* item ids.
// The same payload from several ships does not stack. Duration and
// strength are captured when the wave intersects a receiving hull.
var orderAttributes = [4][3]string{
	{"warfareBuff1ID", "warfareBuff1Multiplier", "warfareBuff1Value"},
	{"warfareBuff2ID", "warfareBuff2Multiplier", "warfareBuff2Value"},
	{"warfareBuff3ID", "warfareBuff3Multiplier", "warfareBuff3Value"},
	{"warfareBuff4ID", "warfareBuff4Multiplier", "warfareBuff4Value"},
}

func (b fleetBoost) effect(id int) float64 {
	a := product(b.ID)
	for _, attr := range orderAttributes {
		if int(a.factor(attr[0])) == id {
			return (a.factor(attr[1]) + a.factor(attr[2])) * b.Scale
		}
	}
	return 0
}

func (p *pilot) fleetValue(id int) float64 {
	if p.systems == nil {
		return 0
	}
	v := 0.
	for _, b := range p.systems.buffs {
		if x := b.effect(id); math.Abs(x) > math.Abs(v) {
			v = x
		}
	}
	return v
}
func (p *pilot) pulseFactor(id int) float64 {
	if p.systems == nil {
		return 1
	}
	return max(.01, 1+.01*p.fleetValue(id))
}
func (p *pilot) fieldRatio(role, name string) float64 {
	k := 1.
	if role == "castDisrupt" && p.field != nil && p.field.disruption != nil {
		k = p.field.disruption.ratio(name)
	}
	if p.systems != nil {
		for _, b := range p.systems.buffs {
			if a := product(b.ID); a.Role == role {
				return k * max(.01, 1+.01*a.factor(name)*b.Scale)
			}
		}
	}
	return k
}
func (p *pilot) signalScale(role string) float64 {
	if p.systems == nil {
		return 1
	}
	key := "sensorDampenerResistanceBonus"
	if role == "castDisrupt" || role == "shear" || role == "decoy" {
		key = "weaponDisruptionResistanceBonus"
	}
	ratio := p.pulseFactor(19)
	for _, kind := range []string{"fortify", "triage", "core"} {
		ratio *= p.running(kind).ratio(key)
	}
	return ratio
}
func (p *pilot) waveRangeScale(a *article) float64 {
	if p.systems == nil {
		return 1
	}
	switch a.Role {
	case "shackle", "interdict", "web":
		return p.pulseFactor(21)
	case "illuminate", "dampen", "shear", "decoy", "jammer":
		return p.pulseFactor(17)
	}
	return 1
}
func (p *pilot) permittedOrder(q *pilot, a *article, r *systemRun, now int64) bool {
	if q == p {
		return true
	}
	if q.Hull <= 0 || q.Docked || q.Action == "slip" || q.veiled() || q.crossing() || q.sheltered() || q.inCapsule() {
		return false
	}
	if a.Role == "weather" {
		return q.fieldEffect("weather") == nil
	}
	if !slices.Contains(r.party, p.ID) || !slices.Contains(r.party, q.ID) {
		return false
	}
	if a.Role == "shelter" && !miningHull(q.Active) {
		return false
	}
	// Do not carry a criminal flag through an implicit group command.
	return p.grid.assistanceRisk(p, q, now) == ""
}
func miningHull(i int) bool {
	if i < 0 || i >= hullCount {
		return false
	}
	switch codex.Hulls[i].Line {
	case "MB", "IT", "CI":
		return true
	}
	return i == 2 || i == 5
}
func (p *pilot) broadcastStats(a *article, r *systemRun) (payload *article, reach float64, steps int, power float64) {
	reach = .001 * a.Stats["reachM"]
	payload, steps, power = a, r.Length, 1
	if a.Branch != "commandHead" {
		return
	}
	payload = product(r.Charge)
	core := p.running("core")
	reach *= 1 + .01*float64(p.cell(7))
	reach *= core.ratio("industrialCoreBonusCommandBurstRange")
	for _, i := range []int{84, 159, 160} {
		reach *= 1 + .06*float64(p.subject(i))
	}
	topic := map[string]int{"armorOrder": 85, "scanOrder": 87, "mineOrder": 88, "shieldOrder": 90, "speedOrder": 91}[a.Role]
	bonus := 1 + .01*harbors.Systems.Wing[p.Active][a.Role]*float64(p.subject(211))
	bonus *= p.trait(a.Role)
	steps = int(math.Ceil(float64(a.early("buffDuration"))*(1+.10*float64(p.subject(topic)))*bonus - 1e-9))
	power *= bonus
	if a.Role == "mineOrder" {
		power *= core.ratio("industrialCoreBonusMiningBurstStrength")
		reach *= p.trait("mineRadius")
	}
	return
}

func (z *sector) launchOrder(p *pilot, a *article, r *systemRun) {
	payload, reach, steps, power := p.broadcastStats(a, r)
	now := z.world.now()
	if a.Branch == "commandHead" {
		p.Law.Weapons = max(p.Law.Weapons, now+weaponsSeconds)
	}
	for _, q := range z.pilots {
		if centerDistance(&p.ship, &q.ship) > reach || !p.permittedOrder(q, a, r, now) {
			continue
		}
		q.broadcast(payload, steps, power)
		q.fresh = true
		if p != q {
			if a.Role != "weather" {
				p.Law.Weapons = max(p.Law.Weapons, q.Law.Weapons)
			}
			q.notice(payload.Name + " · " + p.ship.Name)
		}
	}
	z.impact(&p.ship, &p.ship, "command", int(math.Round(reach*1000)))
}
func (p *pilot) boostedHandling(d handling) handling {
	if p.systems == nil {
		return d
	}
	gain := p.fieldRatio("castWeb", "speedFactor") * p.pulseFactor(51)
	d.Inertia *= p.pulseFactor(60)
	burst := max(0, d.Peak-d.Cruise)
	d.Peak = adjusted(d.Cruise+int(math.Round(float64(burst)*p.pulseFactor(22))), gain)
	d.Cruise = adjusted(d.Cruise, gain)
	return p.reducedHandling(d)
}

func (p *pilot) systemReach(x float64) float64 {
	if p.systems == nil {
		return x
	}
	x *= p.fieldRatio("castDamp", "maxTargetRangeBonus") * p.pulseFactor(26)
	if a := p.running("integrated"); a != nil {
		x *= a.factor("maxTargetRangeMultiplier")
	}
	return x
}
func (p *pilot) strengthFactor() float64 {
	if p.systems == nil {
		return 1
	}
	return p.pulseFactor(18) * p.running("integrated").ratio("scanRadarStrengthPercent") * p.running("networked").ratio("scanRadarStrengthPercent")
}
func (p *pilot) scanFactor() float64 {
	if p.systems == nil {
		return 1
	}
	gain := p.fieldRatio("castDamp", "scanResolutionBonus") * p.pulseFactor(16)
	for _, role := range []string{"triage", "integrated", "networked", "core"} {
		if a := p.running(role); a != nil {
			gain *= a.ratio("scanResolutionBonus") * max(1., a.factor("scanResolutionMultiplier"))
		}
	}
	return gain
}
func (p *pilot) sizeFactor() float64 {
	if p.systems == nil {
		return 1
	}
	n := p.fieldRatio("castPaint", "signatureRadiusBonus") * p.pulseFactor(20) * p.pulseFactor(45)
	if a := p.running("foldKit"); a != nil {
		n *= a.ratio("signatureRadiusBonusPercent")
	}
	return n
}
func (p *pilot) emitterScale(phase int) float64 {
	if p.systems == nil && p.field == nil {
		return 1
	}
	if phase == tideDrive {
		return p.fieldRatio("castDisrupt", "missileVelocityBonus") * p.fieldRatio("castDisrupt", "explosionDelayBonus")
	}
	if phase == prismDrive || phase == flowDrive || phase == shardDrive {
		v := p.fieldRatio("castDisrupt", "maxRangeBonus")
		if phase != shardDrive {
			v *= p.pulseFactor(54)
		}
		return v
	}
	return 1
}

func (p *pilot) fittedPike() bool {
	if p.inCapsule() {
		return false
	}
	for _, k := range p.Equipment.Instruments[p.Active][:8] {
		if a := mounted(k); a != nil && a.Branch == "pike" {
			return true
		}
	}
	return false
}
func (p *pilot) miningRange() float64    { return collectionKM * p.pulseFactor(23) }
func (p *pilot) miningDraw(draw int) int { return adjusted(p.moduleCost(draw), p.pulseFactor(24)) }
func (p *pilot) maintenance(a *article) float64 {
	switch a.Role {
	case "bulkShield", "shieldRelay":
		return p.pulseFactor(11)
	case "bulkPlate", "armorRelay":
		return p.pulseFactor(14)
	}
	return 1
}

// The original health display uses shorter bars on all hulls. Translate
// HP from the industrial data once at the receiver, preserving fitting
// bonuses and the separation between the three damage bands.
func (p *pilot) localHealth(n int, band int) int {
	if p.Active < legacyShips || p.inCapsule() || n <= 0 {
		return n
	}
	h := codex.Hulls[p.Active]
	frame := frameCapacity(p.Active, h.Armor)
	effective := healthBands{h.Shield, h.Armor - frame, frame}
	nominal := healthBands{p.cell(5), p.cell(4), p.cell(6)}
	if band < 0 {
		return adjusted(n, float64(effective.sum())/float64(max(1, nominal.sum())))
	}
	if nominal[band] < 1 || effective[band] < 1 {
		return n
	}
	return adjusted(n, float64(effective[band])/float64(nominal[band]))
}
func (p *pilot) readSystemShield(band int) float64 {
	if p.systems == nil {
		return 1
	}
	if band == shieldBand {
		return p.pulseFactor(10) / (p.pulseFactor(12) * p.pulseFactor(48))
	}
	if band == armorBand {
		return p.pulseFactor(13) / (p.pulseFactor(15) * p.pulseFactor(42))
	}
	return 1
}

// Different spectra remain distinct when a phenomena generator is active.
func (p *pilot) weatherDamage(a *article) float64 {
	if p.systems == nil || p.fieldEffect("weather") == nil {
		return 1
	}
	total, weighted := 0., 0.
	for _, pair := range []struct {
		key            string
		strength, weak int
	}{
		{"emDamage", 49, 41}, {"explosiveDamage", 43, 47}, {"kineticDamage", 40, 50}, {"thermalDamage", 46, 44},
	} {
		n := a.factor(pair.key)
		weighted += n * p.pulseFactor(pair.strength) * p.pulseFactor(pair.weak)
		total += n
	}
	if total == 0 {
		return 1
	}
	return weighted / total
}

func (p *pilot) weaponStrength(k int) float64 {
	if p.invulnerable() {
		return 0
	}
	m := p.running("fortify")
	switch k {
	case tideDrive:
		return m.ratio("siegeMissileDamageBonus")
	case flowDrive, prismDrive, shardDrive:
		return m.ratio("siegeTurretDamageBonus")
	case kiteDrive:
		if p.running("triage") != nil {
			return 0
		}
	}
	return 1
}
func (p *pilot) modifyEmitter(k int, d emitterSpec) emitterSpec {
	if k == tideDrive {
		if m := p.running("fortify"); m != nil {
			d.Cycle = adjusted(d.Cycle, m.ratio("siegeLauncherROFBonus"))
		}
	}
	return d
}
func (p *pilot) launcherDelay(k int, km float64) int {
	speed := p.running("fortify").ratio("siegeTorpedoVelocityBonus") * p.fieldRatio("castDisrupt", "missileVelocityBonus")
	return clamp(3+int(math.Ceil(km*.55/speed)), 4, 36)
}
