package sim

import (
	"math"
	"strconv"
)

// The two lower bands still add up to Hull, the value in old saves and
// on every legacy stream. Damage to the frame survives an armour repair.
// A save without a breach starts with its undamaged points at the centre.
type healthBands [3]int

const (
	shieldBand = iota
	armorBand
	frameBand
)

type condition struct {
	Left healthBands `json:"left"`
	Max  healthBands `json:"max"`
}

func (b healthBands) sum() int { return b[0] + b[1] + b[2] }
func (b healthBands) take(amount int) (cost healthBands) {
	for i, n := range b {
		cost[i] = min(max(0, amount), max(0, n))
		amount -= cost[i]
	}
	return
}
func (c condition) missing(i int) int { return max(0, c.Max[i]-c.Left[i]) }

// Fixed internal bulkheads belong to the bare hull. Skill levels, plates,
// armour bonuses and rigs change the outer plating, never the frame size.
func frameCapacity(class, maximum int) int {
	if class == capsuleClass {
		return min(capsuleFrame, maximum)
	}
	if maximum <= 1 {
		return max(0, maximum)
	}
	base, percent := maximum, 40
	if class >= 0 && class < len(codex.Hulls) {
		base = codex.Hulls[class].Armor
		switch codex.Frames[class].Role {
		case "armor":
			percent = 35
		case "shield", "hold":
			percent = 50
		}
	}
	return clamp((base*percent+50)/100, 1, maximum-1)
}
func defence(shield, limit, hull, maximum, frame, breach int) condition {
	hull = clamp(hull, 0, maximum)
	// Legacy and damaged saves must never gain HP from clamping. A living
	// ship keeps at least one point of structure even when readjusting a fit.
	floor := 0
	if hull > 0 {
		floor = 1
	}
	inner := clamp(frame-breach, max(floor, hull-(maximum-frame)), min(hull, frame))
	return condition{Left: healthBands{max(0, shield), hull - inner, inner}, Max: healthBands{max(limit, shield), maximum - frame, frame}}
}
func (p *pilot) condition() condition {
	return defence(p.Shield, p.MaxShield, p.Hull, p.MaxHull, frameCapacity(p.Class, p.MaxHull), p.Breach)
}
func (p *pilot) normalizeBreach() { p.Breach = p.condition().missing(frameBand) }
func (p *pilot) mend(index, n int) int {
	if n <= 0 || p.Hull <= 0 {
		return 0
	}
	c := p.condition()
	amount := min(n, c.missing(index))
	p.Breach = c.missing(frameBand)
	switch index {
	case shieldBand:
		p.Shield += amount
	case armorBand:
		p.Hull += amount
	case frameBand:
		p.Hull += amount
		p.Breach -= amount
	}
	return amount
}

// Old saves may contain the cooldown of an instant repair. Only a paid
// pending patch can increase HP. Docking and destruction clear the rack.
func (z *sector) finishArmour(p *pilot, b *switchState) {
	amount := b.Patch
	b.Patch = 0
	if p.Docked || p.Hull <= 0 {
		return
	}
	n := p.mend(armorBand, amount)
	if n <= 0 {
		p.notice("维修周期结束 · 装甲完好")
		return
	}
	z.repairEffect(&p.ship, &p.ship, armorBand, n)
	p.notice("维修完成 · 装甲 +" + strconv.Itoa(n) + " HP")
}
func (p *pilot) overhaul(n int) healthBands {
	var repair healthBands
	repair[frameBand] = p.mend(frameBand, n)
	repair[armorBand] = p.mend(armorBand, n-repair[frameBand])
	return repair
}

// Carry the unused portion of the original input into the next layer.
// Rounding occurs at HP boundaries only. A shield or armour multiplier
// cannot also mitigate the part which passed through that layer.
func absorbBands(b healthBands, incoming int, scale [3]float64) (paid healthBands) {
	left := float64(max(0, incoming))
	for i, hp := range b {
		if hp <= 0 {
			continue
		}
		factor := max(.01, scale[i])
		potential := left * factor
		if potential <= float64(hp)+1e-9 {
			paid[i] = min(hp, int(math.Floor(potential+.500000001)))
			if incoming > 0 && paid.sum() == 0 {
				paid[i] = 1
			}
			return
		}
		paid[i] = hp
		left -= float64(hp) / factor
	}
	return
}
func (p *pilot) guardDamage(in int) int {
	if in <= 0 {
		return 0
	}
	if p.mind["resist"] != 0 {
		in = adjusted(in, p.mind.less("resist"))
	}
	if p.Barrier > 0 {
		in = (in + 1) / 2
	}
	return in
}

func (p *pilot) layerResponse() [3]float64 {
	scale := [3]float64{1 + .5*p.skyShift(6), 1 + .5*p.skyShift(1), 1}
	scale[0] *= p.readSystemShield(shieldBand)
	scale[1] *= p.readSystemShield(armorBand)
	if a := p.stats.Equipment; a != nil {
		scale[0] *= 1 - a.ShieldResistance*.01
		scale[1] *= 1 - a.HullResistance*.01
		scale[2] *= 1 - a.FrameResistance*.01
	} else {
		scale[0] *= p.trait("shieldLoss")
		scale[1] *= p.trait("armorLoss")
	}
	return scale
}

func (p *pilot) reducedHit(in int) int {
	if in <= 0 {
		return 0
	}
	return absorbBands(p.condition().Left, p.guardDamage(in), p.layerResponse()).sum()
}

// Damage which bypasses normal resistance checks (such as the edge of
// an abyss) still takes the exposed layers in the same order.
func (p *pilot) suffer(n int) bool {
	c := p.condition()
	loss := c.Left.take(n)
	p.Shield -= loss[shieldBand]
	p.Hull -= loss[armorBand] + loss[frameBand]
	p.Breach = c.missing(frameBand) + loss[frameBand]
	return p.Hull <= 0
}
func (z *sector) targetBands(e *Entity) condition {
	if e == nil {
		return condition{}
	}
	if p := z.players[e.ID]; p != nil && e == &p.ship {
		return p.condition()
	}
	if responseHull(e) {
		// The service core is protected. Only its exposed shield is a
		// destructible reserve. Showing armour here implies a false target.
		return defence(e.Shield, officerShield, 0, 0, 0, 0)
	}
	if e.Kind == "silo" {
		return defence(e.Shield, siloShield, 0, 0, 0, 0)
	}
	if e.Immortal {
		return condition{}
	}
	switch e.Kind {
	case bombKind:
		if f := z.ordnance[e.ID]; f != nil && e == &f.Entity {
			hp := product(e.Variant).n("hp")
			return defence(0, 0, e.HP, e.MaxHP, hp, max(0, hp-int(math.Ceil(f.hull))))
		}
		return condition{}
	case "habitat", "depot":
		for _, a := range z.pickets {
			if a != nil && e == &a.Entity {
				return defence(a.Shield, ringShield, a.HP, ringHull, ringHull, max(0, ringHull-a.HP))
			}
		}
		if x := z.postFor(e.ID); x != nil && e == &x.Entity {
			return x.plating
		}
	case "drone":
		if _, u, m := z.airborne(e); m != nil && u != nil {
			core := min(e.MaxHP, max(1, product(u.Model).n("hp")*u.Count))
			return defence(e.Shield, u.shieldMax(), e.HP, e.MaxHP, core, 0)
		}
	case "guard", "pirate", "trader", "raider", "warden":
	default:
		if e.Kind != "coffer" && e.Kind != "flotsam" && e.Kind != "wreck" {
			return condition{}
		}
		return defence(e.Shield, e.Shield, e.HP, e.MaxHP, e.MaxHP, 0)
	}
	total := max(e.MaxHP, e.HP)
	return defence(e.Shield, e.peakShield, e.HP, total, frameCapacity(-1, total), e.framesLost)
}

// Exact layer telemetry is restricted to pilots that completed acquisition.
// Never carry a late observation over a re-used contact ID.
func (z *sector) readDefence(p *pilot) {
	for i := range p.Sensors.Tracks {
		c := &p.Sensors.Tracks[i]
		c.Layers = condition{}
		if c.ID == "" || c.Left > 0 || c.Waiting || c.ref == nil || z.objects[c.ID] != c.ref || !z.hasFix(p, c.ref) {
			continue
		}
		c.Layers = z.targetBands(c.ref)
	}
}
