package sim

// A protected installation, a criminal-response unit and ordinary ships
// have different damage models. Legality is always evaluated by commitCycle
// first, even for an activation with no subsequent hull damage.
const (
	officerShield = 300
	reliefSeconds = 12
)

func responseHull(e *Entity) bool {
	return e.Kind == "guard" && e.Variant == officerVariant && e.Flag == "police"
}

// These values balance our small-scale simulation. Publicly visible shield
// losses never reset a case, push back the response clock or end its watch.
func (z *sector) chargeOfficer(a *npc) {
	if a.Shield >= officerShield {
		return
	}
	if a.recovery > 0 {
		a.recovery--
		return
	}
	a.Shield = min(officerShield, a.Shield+12)
	z.fresh = true
}

func (z *sector) officerOnGrid(e *Entity) (*npc, *pilot) {
	if z.watch != nil && &z.watch.hull.Entity == e {
		return z.watch.hull, nil
	}
	if q := z.players[e.Target]; q != nil && q.escortGuard != nil && &q.escortGuard.Entity == e {
		return q.escortGuard, q
	}
	return nil, nil
}

func (z *sector) hitResponse(p *pilot, e *Entity, damage int, label string, source *Entity) {
	unit, _ := z.officerOnGrid(e)
	if unit == nil || z.objects[e.ID] != e {
		p.Combat.Last = 0
		p.cease(e.ID)
		return
	}
	// 80% resistance, nearest point. The service core is not destructible.
	loss := min(e.Shield, max(1, (damage+2)/5))
	e.Shield -= loss
	unit.recovery = 5
	p.Combat.Last = loss
	if loss == 0 {
		label = "immune"
	}
	e.peakShield = officerShield
	z.layerImpact(source, e, label, loss, healthBands{loss, 0, 0})
	if e.Shield == 0 {
		p.stopAt(e.ID)
		p.notice("执法舰护盾已耗尽 · 舰体受保护，追缉继续")
	}
	z.fresh = true
}

// Local harbour boats and faction marshals are real, destructible NPCs.
// The system retains its right to dispatch a replacement. Do not recycle
// the old object, contacts, follow orders or already detached effects.
func (z *sector) retireOfficer(e *Entity) {
	_, q := z.officerOnGrid(e)
	if q == nil || responseHull(e) || z.objects[e.ID] != e {
		return
	}
	local := q.sentry
	z.dismissPatrol(q)
	q.sentry = local
	q.reliefAt = z.world.now() + reliefSeconds
	for _, observer := range z.pilots {
		observer.cease(e.ID)
	}
	z.impact(e, e, "shatter", 0)
	z.announce(e.Name + " 失联 · 辖区将调派替补")
	z.fresh, z.visibilityChanged = true, true
}
