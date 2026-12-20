package sim

import (
	"fmt"
	"slices"
	"strings"
)

type wallPulse struct {
	operator *pilot
	base     Entity
	weapon   int
	reach    int
	now      int64
	serial   uint64
}

func (z *sector) fireFlak(h *clearingHouse, x *stead, d *fireDeck, v wallSpec, i int, now, ms int64, repeat bool) string {
	a := product(x.Parts[i].Item)
	if !flakGun(a) {
		return "此操作仅适用于点防御炮"
	}
	next := x.clone()
	if why := next.spendShell(i, ms, v); why != "" {
		return why
	}
	h.publishYard(next)
	p := d.helm
	base := z.posts[x.ID].Entity
	if repeat {
		d.repeats[i] = wallTrigger{mount: a.ID, ammo: flakID, stamp: next.Parts[i].Clip.Stamp, id: base.ID}
	}
	z.wallPulses = append(z.wallPulses, wallPulse{p, base, a.ID, v.flakRange(a), now, z.world.launchSeq.Add(1)})
	p.Law.Weapons = max(p.Law.Weapons, now+weaponsSeconds)
	p.fresh, z.fresh = true, true
	return ""
}

// The grid remains locked between the magazine commit and the pulse. The
// ledger must be free because losing a hull may itself move insured assets.
func (z *sector) releasePulses() {
	for _, pulse := range z.wallPulses {
		z.flakBurst(pulse)
	}
	clear(z.wallPulses)
	z.wallPulses = z.wallPulses[:0]
}
func (z *sector) flakBurst(b wallPulse) {
	base := &b.base
	a := product(b.weapon)
	p, now := b.operator, b.now
	center := flightCenter(base)
	radius := base.RimM + b.reach
	space := float64(radius) * .001
	at := millimetres(center)
	section := fireZone{Shape: "flak", Sender: base.ID, Weapon: a.ID, Key: int64(b.serial), From: at, To: at, Radius: radius}
	// Capture the target set before removing drones or launching capsules.
	var victims []*Entity
	for _, e := range z.objects {
		if e.Kind == bombKind || distance(base, e)*1000 > float64(b.reach)+1e-6 || z.wallPolicy(e, now, true) != "" {
			continue
		}
		victims = append(victims, e)
	}
	slices.SortFunc(victims, func(a, b *Entity) int { return strings.Compare(a.ID, b.ID) })
	damage := flakDamage(a)
	part := float64(damage) * .25
	probes := z.blastProbes(center, space, damage)
	missiles := z.interceptProjectiles(center, space, damage)
	missiles += z.cutOrdnance(center, space, [4]float64{part, part, part, part})
	prior := z.salvo
	defer func() { z.salvo = prior }()
	visible := 0
	for _, e := range victims {
		if z.objects[e.ID] != e || z.wallPolicy(e, now, true) != "" {
			continue
		}
		if z.wallVisible(e) {
			visible++
		}
		z.salvo = fireSolution{unit: a.ID, charge: flakID, pilot: p.ID, to: e.ID, phase: flowDrive, base: damage, efficiency: 100, frame: z.world.frame}
		z.wallDamage(p, base, e, damage, 1, now)
	}
	// Keep the operator's range flash even during a very full combat tick.
	z.impact(base, base, "discharge", 0)
	z.effects[len(z.effects)-1].Burst = &section
	p.notice(fmt.Sprintf("点防御 · 波及可见目标 %d · 拦截飞弹 %d · 命中探针 %d · 消耗 %d 发", visible, missiles, probes, wallCount(a)))
	z.fresh = true
}
func (z *sector) wallDamage(actor *pilot, base, e *Entity, dmg int, rate float64, now int64) {
	if z.battle != nil {
		dmg = z.battle.applyResistance(e, [4]float64{1, 1, 1, 1}, dmg)
	}
	if victim := z.players[e.ID]; victim != nil {
		victim.PendingTrace = now + 900
		if p := z.players[z.salvo.pilot]; p != nil && !victim.masked() {
			p.PendingTrace = now + 900
		}
		z.hitPilotWith(victim, dmg, base, base, "nova")
	} else {
		z.weaponHit(actor, base, e, dmg, "nova", rate)
	}
}

func (z *sector) rangeReport(v *deckStatus, a *article, r *wallUnit) {
	if !flakGun(a) {
		return
	}
	base := &z.posts[v.Post].Entity
	reach := v.Spec.flakRange(a)
	r.Extent = reach
	r.Radius = base.RimM + reach
	for i, t := range v.Contacts {
		e := z.objects[t.ID]
		if e != nil && e.Kind != bombKind && distance(base, e)*1000 <= float64(reach)+1e-6 {
			v.Contacts[i].InField = true
			if t.Reason == "" {
				r.Exposed++
			} else {
				r.Sheltered++
			}
		}
	}
	r.Volley = flakDamage(a)
	r.Capacity = wallCapacity(a, product(flakID))
	r.Rounds = r.Clip.Units / wallCount(a)
}
