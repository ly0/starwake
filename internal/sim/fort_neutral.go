package sim

import (
	"fmt"
	"math"
)

// Only active, powered craft have a bus that can be neutralised. Unpiloted
// hulls, probes and ordinance do not advertise a phantom energy reservoir.
func (z *sector) activeBus(e *Entity) bool {
	switch e.Kind {
	case "player":
		q := z.players[e.ID]
		return q != nil && !q.inCapsule() && shipBus(q) > 0
	case "pirate", "guard", "trader", "raider", "warden":
		return !responseHull(e) && e.HP > 0
	}
	return false
}
func shipBus(q *pilot) int {
	if n := q.cell(0); n > 0 {
		return n
	}
	if i := starterCell(q.Active); i >= legacyShips && i < hullCount {
		return harbors.Systems.Cells[i-legacyShips][0]
	}
	return 0
}

// NPCs use the same reservoirs as the corresponding playable frames. Small
// patrol and escort records which have no frame use the matching power plant
// for their original undistorted signature. Never resize it under a painter.
func (z *sector) auxiliaryPower(e *Entity) *stationCell {
	at := int64(z.world.frame+1) * TickMS
	if e.aux == nil {
		class := e.Class
		if class < legacyShips || class >= hullCount {
			switch n := z.unmarkedSize(e); {
			case n >= 350:
				class = 112
			case n >= 185:
				class = 84
			case n >= 90:
				class = 56
			case n >= 55:
				class = 44
			default:
				class = 8
			}
		}
		specs := harbors.Systems.Cells[class-legacyShips]
		e.aux = &stationCell{Capacity: specs[0], Period: specs[1], Charge: float64(specs[0]), At: at}
	} else {
		*e.aux = e.aux.at(at)
	}
	return e.aux
}

// Baseline draw is expressed in seconds at the plant's nominal flow.
// Movement and tracking continue while the next firing cycle awaits power.
func (z *sector) energize(e *Entity, seconds int) bool {
	b := z.auxiliaryPower(e)
	cost := math.Ceil(float64(seconds*b.Capacity*1000) / float64(b.Period))
	if b.Charge+1e-9 < cost {
		return false
	}
	b.Charge -= cost
	return true
}
func neutralFraction(a *article, meters float64, sig int) float64 {
	d := max(0, meters-a.Stats["reach"]) / a.Stats["lossM"]
	if d >= 3 {
		return 0
	}
	f := math.Exp2(-d * d)
	if n := a.n("filterM"); n > 0 {
		f *= min(1, float64(sig)/float64(n))
	}
	return f
}
func (z *sector) neutralize(base *Entity, p *pilot, a *article, e *Entity, amount int, now int64) {
	paid := 0
	if q := z.players[e.ID]; q != nil {
		unit := 100 / float64(shipBus(q))
		before := float64(q.Energy) + q.remainderGJ
		q.drainSystem(float64(amount) * unit)
		paid = int(math.Round((before - float64(q.Energy) - q.remainderGJ) / unit))
		if p != nil {
			p.PendingTrace = now + 900
		}
		q.PendingTrace = now + 900
		q.fresh = true
		q.notice(fmt.Sprintf("%s · 电容损失 %d GJ", base.Name, paid))
	} else {
		b := z.auxiliaryPower(e)
		after := max(0, b.Charge-float64(amount))
		paid = int(math.Round(b.Charge - after))
		b.Charge = after
	}
	if q := z.players[e.ID]; q != nil && q.masked() {
		return
	}
	z.impact(base, e, "siphon", paid)
	if p != nil && !rippleMount(a) {
		p.notice(fmt.Sprintf("%s · %s 实际损失 %d GJ · 本轮上限 %d GJ", a.Name, e.Name, paid, amount))
	}
}

func (z *sector) startDrain(h *clearingHouse, x *stead, d *fireDeck, v wallSpec, i int, e *Entity, now, ms int64, repeat bool) string {
	base := &z.posts[x.ID].Entity
	a := product(x.Parts[i].Item)
	if !z.activeBus(e) {
		return "目标没有可中和的电容"
	}
	rate := neutralFraction(a, distance(base, e)*1000, z.signature(e))
	if rate <= 0 {
		return "目标超出能量中和范围"
	}
	amount := int(math.Round(a.Stats["neutralGJ"] * rate))
	if amount <= 0 {
		return "目标信号过小，无法有效中和"
	}
	next := x.clone()
	if why := next.spendShell(i, ms, v); why != "" {
		return why
	}
	h.publishYard(next)
	if repeat {
		d.repeats[i] = wallTrigger{mount: a.ID, stamp: next.Parts[i].Clip.Stamp, subject: e, id: e.ID}
	}
	d.helm.Law.Weapons = max(d.helm.Law.Weapons, now+weaponsSeconds)
	z.neutralize(base, d.helm, a, e, amount, now)
	d.helm.fresh, z.fresh = true, true
	return ""
}
