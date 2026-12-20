package sim

import (
	"fmt"
	"math"
)

// Homecoming is part of a single sector, not an instanced arena. Only the
// schedule and the merchant's telemetry are public. Slots and scores stay
// server-owned across disconnects until this particular crossing ends.
type convoyPlan struct {
	Name, Call, Brief                              string
	Agent, Goods, Amount, Reward, Need, HP, Shield int
}
type waypoint struct {
	Name string     `json:"name"`
	X    float64    `json:"x"`
	Y    float64    `json:"y"`
	Z    float64    `json:"z,omitempty"`
	Via  [3]float64 `json:"via,omitzero"`
}
type crossing struct {
	Arrival  *pierConvoy `json:"arrival,omitempty"`
	ID       string      `json:"id"`
	Name     string      `json:"name"`
	Level    int         `json:"level"`
	Phase    string      `json:"phase"`
	Ready    int         `json:"ready,omitempty"`
	Time     int         `json:"time"`
	Leg      int         `json:"leg"`
	Progress int         `json:"progress"`
	Wave     int         `json:"wave,omitempty"`
	Threats  int         `json:"threats,omitempty"`
	Pilots   int         `json:"pilots"`
	Capacity int         `json:"capacity"`
	Path     []waypoint  `json:"path"`
	Turned   bool        `json:"turned,omitempty"`
}
type watch struct {
	Joined bool `json:"joined"`
	Points int  `json:"points"`
	Link   int  `json:"link"`
	Paid   int  `json:"paid,omitempty"`
}
type watchEntry struct {
	watch
	stationWing [5]int // subset of Points by launch tube, never added twice
	berth       int
}
type escortRoute struct {
	post int64
	axis axis3
	helm npcHelm
	crossing
	vessel            Entity
	foes              []*npc
	records           map[string]*watchEntry
	deadline          int64
	length, travelled float64
}

func (z *sector) convoyView() *crossing {
	if z.convoy != nil {
		v := z.convoy.crossing
		if v.Arrival != nil {
			// The manifest is immutable for a wave. Replacing it on the next
			// tick must not change a previously captured network snapshot.
			m := *v.Arrival
			v.Arrival = &m
		}
		return &v
	}
	return nil
}
func (z *sector) duty(id string) watch {
	if z.convoy != nil {
		if state := z.convoy.records[id]; state != nil {
			return state.watch
		}
	}
	return watch{}
}
func (c *escortRoute) ended() bool { return c.Phase == "safe" || c.Phase == "lost" }
func (c *escortRoute) join(id string) *watchEntry {
	if a := c.records[id]; a != nil {
		return a
	}
	if len(c.records) >= SectorLimit*2 {
		return nil
	}
	a := &watchEntry{watch: watch{Joined: true}, berth: len(c.records)}
	c.records[id] = a
	return a
}

func (z *sector) callConvoy(p *pilot, req Command, now int64) {
	if z.info.Orbit != 0 {
		p.notice("护航班次从中心港启航")
		return
	}
	if z.convoy != nil || req.Item < 1 || req.Item > len(codex.Convoys) || req.Origin != z.info.ID {
		p.notice("航班已变更，请核对当前星系的航行计划")
		return
	}
	plan := codex.Convoys[req.Item-1]
	if !p.Docked || p.History.Convoys < plan.Need {
		p.notice("请先停靠星港，完成足够的护航航次")
		return
	}
	// Use a world-wide sequence for references, so stale requests after a
	// jump cannot accidentally enlist in an unrelated flight.
	h := &z.world.hub
	h.Lock()
	id := fmt.Sprintf("convoy-%x", h.next())
	for z.objects[id] != nil {
		id = fmt.Sprintf("convoy-%x", h.next())
	}
	h.Unlock()
	c := &escortRoute{crossing: crossing{ID: id, Name: plan.Name, Level: req.Item, Phase: "ready", Ready: 60,
		Time: 1500, Capacity: plan.Shield, Pilots: 1,
		Path: append([]waypoint(nil), codex.ConvoyPath...)},
		vessel:  Entity{ID: id, Name: plan.Call, Kind: "trader", Variant: 1, Action: "idle", HP: plan.HP, MaxHP: plan.HP, Shield: plan.Shield, X: z.port.X, Y: z.port.Y},
		records: make(map[string]*watchEntry), deadline: now + 360}
	if !z.plotConvoy(c) {
		p.notice("本次货运路线暂时无法通过，请稍后重试")
		return
	}
	c.join(p.ID)
	z.convoy = c
	z.objects[id] = &c.vessel
	z.announce(plan.Call + " 请求护航 · 12 秒后启航，打开任务中心的航路护航加入")
}

func (z *sector) convoyCommand(p *pilot, req Command, now int64) {
	if req.Mode == "call" {
		z.callConvoy(p, req, now)
		return
	}
	c := z.convoy
	if c == nil || c.ID != req.Target || c.ended() || now >= c.deadline {
		p.notice("该航班已经结束或离开当前星系")
		return
	}
	if p.Docked || p.crossing() || p.Action == "slip" || p.Action == "align" {
		p.notice("请先离港并结束滑跃")
		return
	}
	switch req.Mode {
	case "join":
		if c.join(p.ID) == nil {
			p.notice("护航名单已满")
			return
		}
		p.course("escort", c.ID)
		p.notice("已跟随 " + c.vessel.Name + " · 指定拦截目标或支援护盾以获得贡献")
	case "shield":
		if distance(&p.ship, &c.vessel) > 8 {
			p.notice("请靠近运输舰至 8 km 以内")
			return
		}
		if c.vessel.Shield >= c.Capacity {
			p.notice("运输舰护盾完好")
			return
		}
		if p.Energy < 20 {
			p.notice("需要 20 电容")
			return
		}
		a := c.join(p.ID)
		if a == nil {
			p.notice("护航名单已满")
			return
		}
		if a.Link > 0 {
			p.notice("护盾传输仍在冷却")
			return
		}
		a.Link = 30
		p.Energy -= 20
		z.boostConvoy(p, 36)
	default:
		p.notice("未知护航请求")
	}
}
func (z *sector) boostConvoy(p *pilot, amount int) {
	c := z.convoy
	n := min(amount, c.Capacity-c.vessel.Shield)
	if n <= 0 {
		return
	}
	c.vessel.Shield += n
	if a := c.join(p.ID); a != nil {
		a.Points += n * 2
	}
	z.impact(&p.ship, &c.vessel, "link", n)
	p.progress("assist", 1)
	p.notice(fmt.Sprintf("护盾传输 · %s +%d", c.vessel.Name, n))
}

func (z *sector) followConvoy(p *pilot, m envelope) {
	c := z.convoy
	if c == nil || c.ended() || c.ID != p.Target || c.records[p.ID] == nil {
		p.stop()
		return
	}
	// Stable slots avoid a permanent pile of escorts inside the freighter.
	k := c.records[p.ID].berth
	angle := float64(k)*2.399963229728653 + .48
	r := 1.42 + float64(k%13)*.225
	if c.Arrival != nil {
		// Stay on the outer half of the vessel on final approach. Even a large
		// escort must not be ordered below the transfer surface at the entrance.
		angle = math.Atan2(c.axis.y, c.axis.x) + 1.28*math.Sin(angle)
		r += c.vessel.rim() + p.ship.rim()
	}
	p.attain(m, p.escortPoint(&c.vessel, angle, r))
}
func (z *sector) drawConvoy(show func(Entity)) {
	if c := z.convoy; c != nil && !c.ended() {
		show(c.helm.visibleMotion(c.vessel))
		for _, e := range c.foes {
			if e.HP > 0 {
				show(e.helm.visibleMotion(e.Entity))
			}
		}
	}
}

func (z *sector) intercept(c *escortRoute) {
	c.Wave++
	c.Phase = "defend"
	c.vessel.Action, c.vessel.Target = "idle", ""
	c.foes = nil
	if c.post != 0 {
		z.pierInterception(c)
		return
	}
	extra := min(7, max(0, c.Pilots-1))
	n := 1 + (c.Level - 1) + (c.Wave-1)/2 + extra/2
	for i := 0; i < n; i++ {
		phase := math.Pi*2*float64(i)/float64(n) + float64(c.Leg)*1.91
		z.space.serial++
		id := fmt.Sprintf("cut-%x", z.space.serial)
		for z.objects[id] != nil {
			z.space.serial++
			id = fmt.Sprintf("cut-%x", z.space.serial)
		}
		variant := 1
		name := "灰烬截击者"
		life := 55 + 8*c.Wave + (c.Level-1)*39
		if i%3 == 2 || c.Wave == 3 && i == 0 {
			variant = 2
			name = "灰烬领航猎手"
			life += 35
		}
		life = life * (100 + extra*18) / 100
		e := Entity{ID: id, Name: name, Kind: "pirate", Variant: variant, Action: "attack", Target: c.ID,
			X: c.vessel.X + 7.5*math.Cos(phase), Y: c.vessel.Y + 7.5*math.Sin(phase),
			HP: life, MaxHP: life, Shield: 10 * c.Level}
		enemy := &npc{Entity: e, cooldown: 12 + i}
		c.foes = append(c.foes, enemy)
		z.objects[id] = &enemy.Entity
	}
	c.Threats = n
	z.announce(fmt.Sprintf("%s 遭遇拦截 · 第 %d / 3 波", c.vessel.Name, c.Wave))
}

// Credit only shield actually restored and damage actually absorbed. Under
// no circumstances is an entire crossing credited for merely following.
func (z *sector) hitCutter(p *pilot, e *Entity, amount int) bool {
	return z.hitCutterFrom(p, nil, e, amount)
}
func (z *sector) hitCutterFrom(p *pilot, source, e *Entity, amount int) bool {
	c := z.convoy
	if c == nil || c.ended() || e.Variant == 0 || p == nil {
		return false
	}
	for _, u := range c.foes {
		if &u.Entity != e || e.HP <= 0 {
			continue
		}
		if a := c.join(p.ID); a != nil {
			value := min(amount, e.HP+e.Shield)
			a.Points += value
			// Only the currently controlled station aircraft can report here.
			// Neither player drones nor missiles are station-wing contributions.
			if f := z.stationWing(source); f != nil && f.post == c.post && f.tube > 0 && f.tube <= len(a.stationWing) {
				if d := z.fireDecks[c.post]; d != nil && d.helm == p && d.token == f.watch {
					a.stationWing[f.tube-1] += value
				}
			}
		}
		if absorb(&e.Shield, &e.HP, amount) {
			z.wreck(e)
			delete(z.objects, e.ID)
			c.Threats--
			for _, q := range z.pilots {
				if q == p || q.Fire == e.ID && distance(&q.ship, e) <= q.AttackRange+.00001 {
					q.commend(z.world.now(), 1200+600*clamp(e.Variant-1, 0, 2))
					q.progress("kill", 1)
				}
				q.cease(e.ID)
			}
		}
		return true
	}
	return false
}
func (z *sector) repel(c *escortRoute, frame uint64) {
	if c.post != 0 {
		z.pierDefense(c, frame)
		if c.ended() {
			return
		}
	} else {
		for i, u := range c.foes {
			if u.HP <= 0 {
				continue
			}
			if u.cooldown > 0 {
				u.cooldown--
			}
			angle := float64(frame%180)*math.Pi/90 + float64(i)*math.Pi*2/float64(len(c.foes))
			goal := Entity{X: c.vessel.X + 4.18*math.Cos(angle), Y: c.vessel.Y + 4.18*math.Sin(angle)}
			z.follow(u, &goal, npcDrive(1, 1950), 0)
			if u.cooldown != 0 || !z.npcAccepts(&u.Entity, c.vessel.ID) || distance(&u.Entity, &c.vessel) > z.npcReach(&u.Entity, 6.3) || !z.energize(&u.Entity, 2) {
				continue
			}
			u.cooldown = 7
			damage := z.npcHit(&u.Entity, 5*c.Level+3*u.Variant)
			z.impact(&u.Entity, &c.vessel, "pulse", min(c.vessel.HP+c.vessel.Shield, damage))
			if absorb(&c.vessel.Shield, &c.vessel.HP, damage) {
				z.wreck(&c.vessel)
				z.finishConvoy(c, false)
				return
			}
		}
	}
	if c.Threats == 0 {
		if c.Arrival != nil {
			c.Arrival.Raiders = nil
		}
		c.Phase = "travel"
		c.foes = nil
		z.announce("航道畅通 · " + c.vessel.Name + " 继续航行")
	}
}

func (z *sector) finishConvoy(c *escortRoute, success bool) {
	if c.ended() {
		return
	}
	now := z.world.now()
	plan := codex.Convoys[c.Level-1]
	if c.Arrival != nil {
		plan.Reward = c.Arrival.Reward
		c.Arrival.Raiders = nil
	}
	c.Phase, c.Time, c.Threats, c.Ready = "lost", 125, 0, 0
	c.deadline = now + 25
	delete(z.objects, c.ID)
	for _, e := range c.foes {
		delete(z.objects, e.ID)
	}
	if success {
		c.Phase, c.Progress = "safe", 1000
		h := &z.world.hub
		h.Lock()
		v := h.Markets.exchange(z.info.ID, now)
		v.Flow[plan.Goods] = max(-600, v.Flow[plan.Goods]-plan.Amount)
		h.Unlock()
		z.announce(c.vessel.Name + " 已入港 · " + codex.Goods[plan.Goods].Name + " 补给送达")
	} else {
		z.announce(c.vessel.Name + " 未能按时抵达星港，航班终止")
	}
	total := 0
	eligible := func(p *pilot) bool {
		a := c.records[p.ID]
		return a != nil && a.Points >= 18 && z.escortPresent(c, p)
	}
	for _, p := range z.pilots {
		if eligible(p) {
			total += c.records[p.ID].Points
		}
	}
	for _, p := range z.pilots {
		p.cease(c.ID)
		if p.Target == c.ID && p.Action == "escort" {
			p.stop()
		}
		for _, e := range c.foes {
			p.cease(e.ID)
		}
		a := c.records[p.ID]
		if !success || a == nil {
			continue
		}
		if !eligible(p) {
			if c.Arrival != nil {
				p.notice("接应结算需 18 点贡献，抵港时值守本港火控，或在 14 km 内显形护航")
			} else {
				p.notice("护航结算需 18 点贡献，抵港时在 14 km 内且处于飞行状态")
			}
			continue
		}
		a.Paid = min(maxBalance-p.Credits, plan.Reward/2+plan.Reward*a.Points/(2*total))
		p.Credits += a.Paid
		p.Standing += 10 * c.Level
		p.write(now, "航路护航 · "+c.Name, a.Paid)
		p.progress("convoy", 1)
		p.notice(fmt.Sprintf("护航成功 · 贡献 %d，酬金 +%d CR", a.Points, a.Paid))
	}
	c.foes = nil
	z.fresh = true
}

func (z *sector) runConvoy(frame uint64) {
	c := z.convoy
	if c == nil {
		return
	}
	c.Time--
	now := z.world.now()
	if c.ended() {
		if c.Time <= 0 || now >= c.deadline {
			z.convoy = nil
			z.fresh = true
		}
		return
	}
	if c.Time <= 0 || now >= c.deadline || c.post != 0 && !z.inboundClear(c, now) {
		z.finishConvoy(c, false)
		return
	}
	c.Pilots = 0
	for _, r := range c.records {
		if r.Link > 0 {
			r.Link--
		}
	}
	for _, p := range z.pilots {
		if c.records[p.ID] != nil && z.escortPresent(c, p) {
			c.Pilots++
		}
	}
	switch c.Phase {
	case "ready":
		c.Ready--
		if c.Ready > 0 {
			return
		}
		c.Phase = "travel"
		if c.Arrival != nil {
			z.announce(c.vessel.Name + " 进入进场航线 · " + c.Path[1].Name)
		} else {
			z.announce(c.vessel.Name + " 离港，第一站 · " + c.Path[1].Name)
		}
	case "travel":
		dest := c.Path[c.Leg+1]
		c.vessel.Action = "approach"
		if c.Leg == 2 {
			c.vessel.Target = z.gate.ID
		} else if c.Leg == 4 {
			c.vessel.Target = z.port.ID
		} else {
			c.vessel.Target = ""
		}
		point := dest.point()
		via := dest.Via != ([3]float64{}) && !c.Turned
		if via {
			point = axis3{dest.Via[0], dest.Via[1], dest.Via[2]}
		}
		moved, arrived := z.guideConvoy(c, point)
		c.travelled += moved
		c.Progress = min(999, int(c.travelled*1000/c.length))
		if !arrived {
			return
		}
		if via {
			c.Turned = true
			return
		}
		c.Turned = false
		c.Leg++
		switch c.Leg {
		case 1, 2, 4:
			z.intercept(c)
		case 3:
			if c.Arrival != nil {
				z.announce("检疫扫描完成 · 注意侧港可能伏击，请检查近防范围")
			} else {
				z.announce("引航标补给已接收 · 请护送 " + c.vessel.Name + " 安全返航")
			}
		case 5:
			z.finishConvoy(c, true)
		}
	case "defend":
		z.repel(c, frame)
	}
}
