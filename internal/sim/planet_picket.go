package sim

import (
	"fmt"
	"math"
)

// A target is a particular ship in this approach grid. It is not a pilot
// name, so a pod, reconnect or ship swap must start a fresh acquisition.
type orbitalPicket struct {
	Entity
	station  int64
	owner    int64
	target   *Entity
	deadline int64
}
type incomingLock struct {
	Site int `json:"site"`
	Left int `json:"left"`
}

func (z *sector) ringThreat(p *pilot, now int64) *incomingLock {
	var out *incomingLock
	for i, a := range z.pickets {
		if a == nil || a.target != &p.ship {
			continue
		}
		left := int(max(0, a.deadline-now))
		if out == nil || left < out.Left {
			out = &incomingLock{i, left}
		}
	}
	for _, f := range z.wallFlights {
		if f.picketID != 0 && f.target == &p.ship && !f.detached {
			return &incomingLock{Site: f.picketSlot}
		}
	}
	return out
}

func (z *sector) removePicket(i int) {
	a := z.pickets[i]
	if a == nil {
		return
	}
	z.detachLock(&a.Entity)
	delete(z.objects, a.ID)
	z.pickets[i] = nil
	z.fresh = true
}
func (z *sector) placePicket(i int, d *planetDistrict, x *orbitalBattery, online bool, now int64) *orbitalPicket {
	a := z.pickets[i]
	if a == nil || a.station != x.ID {
		z.removePicket(i)
		// Offset from the starward arrival vector and from each other.
		theta := float64(i)*2*math.Pi/3 + .51
		a = &orbitalPicket{station: x.ID}
		a.Entity = Entity{ID: fmt.Sprintf("aegis-%d", x.ID), Kind: "habitat", Variant: ringRack,
			Name: fmt.Sprintf("%s · %c 轨防御台", outerName(d.Realm, d.Planet), 'A'+i),
			RimM: 180, X: 22 * math.Cos(theta), Y: 22 * math.Sin(theta), Z: float64(i-1)*4 + 2.5, MaxHP: ringHull}
		z.pickets[i] = a
		z.objects[a.ID] = &a.Entity
		z.fresh = true
	}
	if a.owner != d.Owner {
		a.owner = d.Owner
		a.target = nil
		a.deadline = 0
	}
	a.HP = min(ringHull, ringHull+ringShield-x.Wounds)
	a.Shield = max(0, ringShield-x.Wounds)
	a.peakShield = ringShield
	flag := "standby"
	switch {
	case !online:
		flag = "offline"
	case x.Ready > now:
		flag = "building"
	case x.active(now):
		flag = "armed"
	}
	// Flag is reserved for the legal disposition in the scene stream.
	if a.Machinery != flag {
		a.Machinery = flag
		a.Badge = map[string]string{"building": "施工", "offline": "失联", "standby": "待机", "armed": "布防"}[flag]
		z.fresh = true
	}
	return a
}

// Honor both diplomatic permissions and the regular green citadel
// interlock. A private duel is not a right for a corporation to intervene.
func (h *clearingHouse) foreignShip(d *planetDistrict, x *orbitalBattery, p *pilot, now int64) bool {
	if p == nil || p.inCapsule() || d == nil || d.Owner == 0 || x == nil || x.Mode == stayCold {
		return false
	}
	g := h.Network.member(p.ID)
	if h.permittedBy(d.Owner, g, leagueUse) {
		return false
	}
	if p.Law.tag(now) != "" {
		return true
	}
	return x.Mode == blockade && territorySecurity(d.Realm) <= 0 && !h.canBerth(d, g)
}
func (z *sector) picketRight(h *clearingHouse, d *planetDistrict, x *orbitalBattery, e *Entity, now int64) bool {
	return e != nil && e.Kind == "player" && z.wallRight(e, now) == "" && h.foreignShip(d, x, z.players[e.ID], now)
}

// A shot or a dent changes no title, slot or order. Retain the
// registration revision so commanders can actually stand down between
// salvos. Workbench commits still re-read current ammunition, cooldowns
// and repair costs. Always replace the value to preserve frozen saves.
func (h *clearingHouse) recordBattery(d *planetDistrict) {
	h.Districts[districtKey(d.Realm, d.Planet)] = d
}

func (z *sector) sweepPickets(h *clearingHouse, now int64) {
	if farKind(z.info.Orbit) != observationOrbit {
		return
	}
	b, ok := bodyOrbit(z.info.ID, z.info.Orbit)
	if !ok || b.Moon != 0 || b.Index < 1 || h.SurveySchool {
		return
	}
	d := h.district(b.Realm, b.Planet)
	z.serviceLift(b, d, now)
	if d == nil {
		for i := range z.pickets {
			z.removePicket(i)
		}
		return
	}
	active := false
	for i, x := range d.Batteries {
		if x == nil {
			z.removePicket(i)
		} else {
			active = true
		}
	}
	if !active {
		return
	}
	powered := d.poweredBy(h.planetAnchor(d.Realm, d.Planet), now)
	for i, x := range d.Batteries {
		if x == nil {
			continue
		}
		a := z.placePicket(i, d, x, powered, now)
		if !powered || !x.active(now) {
			a.target = nil
			continue
		}
		if a.target != nil && (distance(&a.Entity, a.target) > ringRange || !z.picketRight(h, d, x, a.target, now)) {
			a.target = nil
		}
		if a.target == nil {
			nearest := float64(ringRange)
			var victim *pilot
			for _, p := range z.pilots {
				gap := distance(&a.Entity, &p.ship)
				if gap > nearest || gap == nearest && victim != nil && p.ID >= victim.ID || !z.picketRight(h, d, x, &p.ship, now) {
					continue
				}
				victim, nearest = p, gap
			}
			if victim == nil {
				continue
			}
			a.target = &victim.ship
			a.deadline = max(x.Next, now+ringWarning)
			victim.notice(fmt.Sprintf("%s 正在锁定母舰 · %d 秒后开火，请立即撤离临空轨道", a.Name, a.deadline-now))
			victim.fresh = true
			z.fresh = true
			continue
		}
		if now < max(a.deadline, x.Next) {
			continue
		}
		// Debit one cartridge against the current ledger. Let the normal
		// flight integrator handle motion, counterfire, resistance and hull loss.
		v := wallSpec{Period: 1, Gain: 1}
		rack, round := product(ringRack), product(ringRound)
		shot := v.trajectory(round)
		if distance(&a.Entity, a.target)*1000 > shot.Reach {
			a.target = nil
			continue
		}
		next, clip := *d, *x
		clip.Ammo--
		clip.Next = now + int64((v.cycle(rack)+999)/1000)
		clip.Hot = now + ringQuiet
		next.Batteries[i] = &clip
		h.recordBattery(&next)
		d = &next
		f := z.wallRound(&a.Entity, a.target, rack.ID, round, shot, v.power(round), "")
		f.picketID, f.picketSlot, f.picketOwner = x.ID, i, d.Owner
		if clip.Ammo == 0 {
			a.target = nil
		}
	}
}

// A missile already in space may lose guidance but is never refunded.
// Recheck power, owner and current permissions, including just before hit.
func (z *sector) guidedPicket(f *wallFlight, e *Entity, now int64) bool {
	if f.picketID == 0 {
		return true
	}
	b, ok := bodyOrbit(z.info.ID, z.info.Orbit)
	if !ok || b.Moon != 0 {
		return false
	}
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	d := h.district(b.Realm, b.Planet)
	if d == nil || d.Owner != f.picketOwner {
		return false
	}
	x := d.Batteries[f.picketSlot]
	return x != nil && x.ID == f.picketID && d.poweredBy(h.planetAnchor(d.Realm, d.Planet), now) &&
		h.foreignShip(d, x, z.players[e.ID], now)
}

func (z *sector) damagePicket(i int, p *pilot, n int, source *Entity, label string) {
	a := z.pickets[i]
	if a == nil || n <= 0 {
		return
	}
	b, ok := bodyOrbit(z.info.ID, z.info.Orbit)
	if !ok {
		return
	}
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	d := h.district(b.Realm, b.Planet)
	if d == nil {
		return
	}
	prev := d.Batteries[i]
	if prev == nil || prev.ID != a.station {
		return
	}
	x, next := *prev, *d
	now := z.world.now()
	damage := min(n, ringHull+ringShield-x.Wounds)
	z.impact(source, &a.Entity, label, damage)
	x.Wounds += damage
	x.Hot = now + ringQuiet
	next.Batteries[i] = &x
	if x.Wounds >= ringHull+ringShield {
		z.impact(source, &a.Entity, "shatter", 0)
		z.announce(a.Name + " 已被摧毁")
		if owner := h.Network.Charters[d.Owner]; owner != nil {
			owner.note(now, z.info.ID, a.Name+" 已被摧毁", 0)
		}
		if p != nil {
			p.stopAt(a.ID)
		}
		z.removePicket(i)
		next.Batteries[i] = nil
	} else {
		z.placePicket(i, d, &x, d.poweredBy(h.planetAnchor(d.Realm, d.Planet), now), now)
	}
	if next.Batteries[i] == nil {
		h.publishDistrict(&next)
	} else {
		h.recordBattery(&next)
	}
	z.fresh = true
}
