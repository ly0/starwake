package sim

import (
	"maps"
	"slices"
)

// Each sector owns one moving slice. A carrier changes grid, moves or
// disconnects without taking the global ledger lock. Remote navigation sees
// immutable geometry only. A previous course never follows a moving beacon.
func (n *netIndex) setMoving(k mouth, fields []catchField) {
	for {
		old := n.moving.Load()
		next := netMap{}
		if old != nil {
			if slices.Equal((*old)[k], fields) {
				return
			}
			next = maps.Clone(*old)
		} else if len(fields) == 0 {
			return
		}
		if len(fields) == 0 {
			delete(next, k)
		} else {
			next[k] = slices.Clone(fields)
		}
		if n.moving.CompareAndSwap(old, &next) {
			return
		}
	}
}

// Only combine the two books at course commitment. Static deployables and
// probes are still saved by the ledger; no carrier is eligible for a save.
func (n *netIndex) routes() *netMap {
	base := n.current.Load()
	mobile := n.moving.Load()
	if mobile == nil || len(*mobile) == 0 {
		return base
	}
	if base == nil || len(*base) == 0 {
		return mobile
	}
	next := maps.Clone(*base)
	for k, v := range *mobile {
		next[k] = slices.Concat(next[k], v)
	}
	return &next
}
func (n *netIndex) volumes(k mouth) []catchField {
	base := n.fields(k.Realm, k.Way)
	if m := n.moving.Load(); m != nil && len((*m)[k]) != 0 {
		if len(base) == 0 {
			return (*m)[k]
		}
		return slices.Concat(base, (*m)[k])
	}
	return base
}

type focusLock struct {
	count   int
	brake   bool
	sources []waveSource
}

func (p *pilot) lockedField() focusLock {
	if p.grid == nil {
		return focusLock{}
	}
	return p.grid.focused[&p.ship]
}

func (p *pilot) quenching() bool { return p.running(massRole) != nil }

// Each energised coil alters displacement and thrust on this same physical
// ship. Never multiply the original inertia, teleport the hull, or zero its
// existing velocity. The ordinary helm integrates the new envelope.
func (p *pilot) reducedHandling(d handling) handling {
	if p.systems == nil {
		return d
	}
	mass, velocity, boost, thrust := 1., 1., 1., 1.
	for i := range p.systems.slots[:8] {
		r := &p.systems.slots[i]
		if r.ID != massLens || r.Left <= 0 || r.Cold {
			continue
		}
		a := product(r.ID)
		mass *= a.ratio("massBonusPercentage")
		velocity *= a.ratio("maxVelocityBonus")
		boost *= a.ratio("speedFactorBonus")
		thrust *= a.ratio("speedBoostFactorBonus")
	}
	if mass == 1 {
		return d
	}
	d.Mass, d.HotMass = adjusted(d.Mass, mass), adjusted(d.HotMass, mass)
	d.Cruise = adjusted(d.Cruise, velocity)
	d.Bonus *= boost
	d.Thrust = adjusted(d.Thrust, thrust)
	d.Peak = adjusted(d.Cruise, 1+d.Bonus*float64(d.Thrust)/float64(d.HotMass))
	return d
}

func (z *sector) unlinkCarrier(p *pilot) {
	if p.systems != nil {
		for i := range p.systems.slots[:8] {
			r := &p.systems.slots[i]
			if generator(product(r.ID)) || r.ID == massLens {
				r.Cold, r.Repeat, r.source = true, false, nil
			}
		}
	}
	if len(z.carriers) == 0 {
		return
	}
	delete(z.carriers, p)
	for q := range z.carriers {
		if q.systems == nil {
			continue
		}
		for i := range q.systems.slots[:8] {
			r := &q.systems.slots[i]
			if r.source == &p.ship && generator(product(r.ID)) {
				r.source = nil
				r.Cold = true
				r.Repeat = false
				q.fresh = true
			}
		}
	}
	z.refreshFields(z.world.now())
}

func (z *sector) refreshFields(now int64) {
	if len(z.carriers) == 0 && len(z.nodes) == 0 && len(z.focused) == 0 && len(z.wakes) == 0 {
		return
	}
	var fields []catchField
	var nodes map[int64]*Entity
	var next map[*Entity]focusLock
	// Iterate the sector order, not map order. Two simultaneous sources
	// should not exchange places on the receiver's instrument panel.
	for _, p := range z.pilots {
		if !z.carriers[p] {
			continue
		}
		if p.systems == nil || p.grid != z || p.Hull <= 0 || p.Docked || p.veiled() || p.crossing() || p.Action == "slip" {
			delete(z.carriers, p)
			continue
		}
		live := false
		for i := range p.systems.slots[:8] {
			r := &p.systems.slots[i]
			if r.ID == 0 || r.Left == 0 || r.Cold {
				continue
			}
			a := product(r.ID)
			if !generator(a) {
				continue
			}
			if p.systemAt(i) != a {
				r.Cold, r.Repeat = true, false
				continue
			}
			if r.Charge == 0 {
				if r.node >= 0 || !z.mobileAllowed() {
					r.Cold, r.Repeat = true, false
					continue
				}
				if nodes == nil {
					nodes = map[int64]*Entity{}
				}
				nodes[r.node] = &p.ship
				fields = append(fields, catchField{ID: r.node, Item: a.ID, Center: p.position(), Radius: float64(p.fieldReach(a, 0)) * .001})
			} else {
				if why := z.focusContact(p, a, r, now); why != "" || r.source == nil {
					r.Cold, r.Repeat = true, false
					r.source = nil
					p.fresh = true
					if why != "" {
						p.notice("聚焦中断 · " + why)
					}
					continue
				}
				if next == nil {
					next = map[*Entity]focusLock{}
				}
				hit := next[r.source]
				hit.count++
				hit.brake = hit.brake || r.Charge == focusBrake
				summary := signalField{in: hit.sources}
				summary.noteSource(waveSource{p.ID, p.ship.Name, fieldMode(r.Charge), r.Left, r.Length, 0})
				hit.sources = summary.in
				next[r.source] = hit
				if q := z.players[r.Target]; q != nil {
					p.PendingTrace, q.PendingTrace = now+900, now+900
				}
			}
			live = true
			p.Law.Weapons = max(p.Law.Weapons, now+weaponsSeconds)
		}
		if !live {
			delete(z.carriers, p)
		}
	}
	for _, f := range z.wakes {
		if nodes == nil {
			nodes = map[int64]*Entity{}
		}
		nodes[f.node] = &f.anchor
		fields = append(fields, catchField{ID: f.node, Item: f.item, Center: f.at, Radius: f.radius})
	}
	if len(fields)+len(z.nodes) > 0 {
		z.world.hub.nets.setMoving(mouth{z.realm(), z.info.Orbit}, fields)
		z.nodes = nodes
	}
	prev := z.focused
	z.focused = next
	for _, q := range z.pilots {
		a, b := prev[&q.ship], next[&q.ship]
		if b.count+a.count > 0 {
			q.fresh = true
			if b.count == 0 {
				q.notice("聚焦解除")
			} else if a.count == 0 || a.brake != b.brake {
				q.notice(q.heldReason())
				if b.brake {
					q.applyField(q.field)
				}
			}
		}
		if q.Action != "align" && q.Action != "spool" && q.Action != "standby" {
			continue
		}
		if b.count > 0 || len(fields) > 0 && !q.approachNet.screened && z.insideNet(q, now) {
			q.course("idle", "")
			if b.count == 0 {
				q.notice("随舰牵滞场打断了起跳")
			}
		}
	}
	z.fresh = true
}
