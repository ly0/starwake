package sim

import (
	"fmt"
	"math"
)

const (
	bomberRack   = 8310
	bomberRackII = 8311
	defenseTube  = 8312
	arcBomb      = 8313
	scatterBomb  = 8316
	hushBomb     = 8317
	voidBomb     = 8318
	needleBomb   = 8319
	catcher      = 8320
	bombKind     = "bomb"
	catchKind    = "defender"
	bombStudy    = 284
	catchStudy   = 285
	stealthStudy = 286
)

func dropBay(a *article) bool { return a != nil && a.Branch == "bombBay" }
func flightRound(i int) bool  { return i >= arcBomb && i <= catcher }
func flightPair(a, b *article) bool {
	return dropBay(a) && b != nil && flightRound(b.ID) && b.Branch == "bombRound" && b.Flight != nil &&
		(a.ID == defenseTube) == (b.ID == catcher)
}

// Reactivation is booked on the firing tick. A later level-up must not
// invalidate an active older (longer) cooldown in a pilot save.
func (p *pilot) launchCooldown(a *article) int {
	delay := a.factor("moduleReactivationDelay")
	if a.ID != defenseTube {
		delay *= 1 - .10*float64(p.subject(bombStudy))
	} else if p.Active >= 48 && p.Active < 52 {
		delay *= .5
	}
	return systemSteps(int(math.Round(delay)))
}

func (p *pilot) savedCooldown(a *article) int {
	if dropBay(a) && a.ID != defenseTube {
		return a.early("moduleReactivationDelay")
	}
	return p.systemCooldown(a)
}

func (p *pilot) bombBonus(id int) float64 {
	if p.Active < 36 || p.Active > 39 || id < arcBomb || id > scatterBomb {
		return 1
	}
	if id != arcBomb+[4]int{0, 3, 1, 2}[p.Active-36] {
		return 1
	}
	return 1 + .05*float64(p.subject(stealthStudy))
}
func (p *pilot) roundSpeed(b *article) int {
	n := b.n("velocity")
	if b.ID == catcher {
		return n * (10 + p.subject(catchStudy)) / 10
	}
	return n
}
func (p *pilot) firingLine() axis3 {
	if p.face.valid() {
		return p.face.vector().direction()
	}
	return p.velocity.direction()
}

type releaseReport struct {
	Speed      int      `json:"speed"`
	Fuse       int      `json:"fuse"`
	Radius     int      `json:"radius"`
	Bonus      int      `json:"bonus"`
	Count      int      `json:"count"`
	Metres     int      `json:"metres"`
	Minimum    int      `json:"minimum"`
	Projection [3]int32 `json:"projection"`
}

func (z *sector) priceDrop(p *pilot, a *article, v *systemReadout, i int) {
	q := p.magazine(i)
	b := product(q.ID)
	v.Gun = &gunSolution{chamberLoad: q, Reload: a.early("reloadTime"), Capacity: roundsIn(a, b), Steps: p.systemLength(a)}
	r := &releaseReport{Minimum: int(a.factor("minVelocityActivationLimit"))}
	v.Release = r
	if flightPair(a, b) {
		r.Fuse, r.Speed, r.Radius = b.n("durationMS"), p.roundSpeed(b), b.n("radiusM")
		r.Bonus = int(math.Round(100 * (p.bombBonus(b.ID) - 1)))
		r.Metres = r.Speed * r.Fuse / 1000
		v.Reach, v.Delay = r.Metres, systemSteps(r.Fuse)
		if b.ID == catcher {
			r.Count = len(z.defenseCandidates(p.position(), float64(r.Metres)/1000))
		} else {
			r.Projection = millimetres(p.position().add(p.firingLine().mul(float64(r.Metres) / 1000)))
		}
	}
	if v.Block == "" && !p.Docked {
		v.Block = z.checkDrop(p, Command{Slot: i, Pulse: 1, Charge: q.ID, Price: q.Units}, a)
	}
}

func (z *sector) checkDrop(p *pilot, c Command, a *article) string {
	if c.Target != "" || c.Mode != "" || c.Note != "" || c.Pulse != 1 || c.RunID != 0 || len(c.Party) != 0 || c.Trade != 0 {
		return "发射器只接受本舰单次发射，不指定锁定目标"
	}
	if a.ID != defenseTube {
		if !z.mobileAllowed() {
			return "炸弹仅可在零安或虫洞航区投放"
		}
		if p.velocity.length()*1000+1e-9 < a.factor("minVelocityActivationLimit") || p.firingLine().length() < .999 {
			return "先将舰首对准投放方向，加速到至少 1 m/s"
		}
	}
	if !fitsChart(z.info.ID, z.info.Orbit, p.ship.X, p.ship.Y, p.ship.Z) {
		return "请回到本地航区再发射"
	}
	if p.systems != nil {
		for i, r := range p.systems.slots {
			if i != c.Slot && dropBay(product(r.ID)) && r.Left+r.Cool > 0 {
				return "发射器仍在重启，不能通过换槽提前发射"
			}
		}
	}
	q := p.magazine(c.Slot)
	if !flightPair(a, product(q.ID)) || q.Units < 1 {
		return "请先装入匹配弹药"
	}
	if q.ID != c.Charge || c.Price != q.Units || q.Wear != 0 {
		return "弹种或余量已经改变，请重新确认"
	}
	return p.unmet(product(q.ID).Need)
}

func (z *sector) releaseShot(p *pilot, a *article, r *systemRun) {
	b := product(r.Charge)
	from := p.position()
	speed := float64(p.roundSpeed(b)) / 1000
	ms := b.n("durationMS")
	kind := bombKind
	dir := p.firingLine()
	mark := ""
	if b.ID == catcher {
		kind = catchKind
		list := z.defenseCandidates(from, speed*float64(ms)/1000)
		if len(list) == 0 {
			p.notice("搜索结束 · 范围内没有炸弹 · 未消耗导弹，发射器正常冷却")
			return
		}
		// Search is non-selective. Two defenders can independently acquire
		// the same friendly or hostile bomb, even while another is unopposed.
		target := list[int(waveRoll(p.ID, "counter", r.Slot, z.world.frame)*float64(len(list)))%len(list)]
		mark = target.ID
		dir = target.point.sub(from).direction()
	}
	p.spendRound(r.Slot, b, 0)
	p.Law.Weapons = max(p.Law.Weapons, z.world.now()+weaponsSeconds)
	z.spawnRound(p, r, b, kind, mark, from, dir.mul(speed), ms)
	p.notice(fmt.Sprintf("%s已发射 · %.1f 秒 · 弹舱余量 %d", b.Name, float64(ms)/1000, p.magazine(r.Slot).Units))
}
