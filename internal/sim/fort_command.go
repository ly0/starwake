package sim

import (
	"math"
)

type tubeRead struct {
	Slot      int         `json:"slot"`
	Model     int         `json:"model,omitempty"`
	Count     int         `json:"count,omitempty"`
	Live      string      `json:"live,omitempty"`
	Flight    int64       `json:"flight,omitempty"`
	Mark      string      `json:"mark,omitempty"`
	Mode      string      `json:"mode,omitempty"`
	Home      int         `json:"home,omitempty"`
	Range     int         `json:"range,omitempty"`
	Speed     int         `json:"speed,omitempty"`
	Shield    int         `json:"shield,omitempty"`
	Frame     int         `json:"frame,omitempty"`
	MaxFrame  int         `json:"maxFrame,omitempty"`
	MaxShield int         `json:"maxShield,omitempty"`
	Drive     int         `json:"drive,omitempty"`
	Boost     int         `json:"boost,omitempty"`
	Rest      int         `json:"rest,omitempty"`
	Reload    int         `json:"reload,omitempty"`
	Rounds    int         `json:"rounds,omitempty"`
	Stock     int         `json:"stock,omitempty"`
	Next      int         `json:"next,omitempty"`
	Damage    int         `json:"damage,omitempty"`
	Envelope  airEnvelope `json:"envelope,omitzero"`
	Note      string      `json:"note,omitempty"`
}
type hangarRead struct {
	stationStock
	Tubes []tubeRead `json:"tubes"`
}

func (z *sector) flightRead(x *stead, d *fireDeck, now int64) *hangarRead {
	stock := x.stationStock()
	if stock == nil {
		return nil
	}
	state := &hangarRead{stationStock: *stock}
	for i := range stock.Limit[0] {
		line := tubeRead{Slot: i}
		if x.Hangar != nil && x.Hangar.Tubes[i].Model != 0 {
			u := readyWing(x.Hangar.Tubes[i], now)
			v := product(u.Model)
			line.Model, line.Count = u.Model, u.Count
			line.Shield, line.MaxShield = u.Shield, u.shieldMax()
			line.Frame, line.MaxFrame = u.body(), u.hitpoints()*u.Count
			line.Rest = int(max(0, u.Rest-now))
			line.Drive = int(max(0, u.Engine-now))
			line.Reload = int(max(0, u.Relay-now))
			line.Stock = ratesOf(u.Model).stock
			line.Rounds = line.Stock - u.Spent
			line.Envelope = z.workCurve(d.helm, v)
			punch := v.Stats["strength"]
			if punch == 0 {
				punch = v.Stats["burstBase"]
			}
			line.Damage = stationVolley(v, u.Count, punch, 1)
			if f := z.onPatrol(x.ID, i); f != nil {
				line.Live, line.Flight, line.Mode = f.ID, f.flightID, f.mode
				line.Speed = int(math.Round(f.helm.velocity.length() * 1000))
				line.Home = int(math.Round(distance(&z.posts[x.ID].Entity, &f.Entity) * 1000))
				line.Next = f.cooldown
				if f.effectAt > z.world.frame {
					line.Next = max(line.Next, int(f.effectAt-z.world.frame))
				}
				if f.boost > z.world.frame {
					line.Boost = int(f.boost - z.world.frame)
				}
				if f.recovery != nil {
					line.Mode = "slip"
				}
				if f.mark != nil && z.wallVisible(f.mark) {
					line.Mark = f.mark.ID
					line.Range = int(math.Round(distance(&f.Entity, f.mark) * 1000))
				}
				line.Note = z.specialBlock(d, f, now)
			}
		}
		state.Tubes = append(state.Tubes, line)
	}
	return state
}
func (z *sector) stationTrack(d *fireDeck, e *Entity, now int64) string {
	if d == nil || e == nil {
		return "请选择已完成锁定的目标"
	}
	t := d.contact(e.ID)
	if t == nil || t.ref != e || t.Left != 0 {
		return "请等待建筑锁定完成"
	}
	if e.Principal == postID(d.post) {
		return "本港中队受保护"
	}
	return z.wallRight(e, now)
}
func (z *sector) specialBlock(d *fireDeck, f *guardWing, now int64) string {
	a := product(f.Variant)
	if a.n("holdMs")+a.n("ringMs")+a.n("burstMs") == 0 {
		return "本型没有副指令"
	}
	if f.mode != "engage" || f.mark == nil {
		return "先派往一个锁定目标"
	}
	if why := z.stationTrack(d, f.mark, now); why != "" {
		return why
	}
	if f.unit.Relay > now || f.secondary {
		return "副指令正在冷却"
	}
	if n := ratesOf(a.ID).stock; n > 0 && f.unit.Spent >= n {
		return "副武器弹药用尽，请召回整备"
	}
	if why := f.blockedBy(z, f.mark); why != "" {
		return why
	}
	if distance(f.mark, &f.Entity) > z.workCurve(d.helm, a).Special+.001 {
		return "中队尚未进入作用范围"
	}
	return ""
}
func (z *sector) flightOrder(h *clearingHouse, x *stead, d *fireDeck, c Command, now int64) string {
	i := c.Slot
	if i < 0 || i >= x.model().n("tubes") {
		return "无效的城防发射管"
	}
	if c.Mode == "tubeLoad" || c.Mode == "tubeUnload" {
		next := x.clone()
		if why := next.crewTube(i, c.Item, c.Origin, c.Mode == "tubeLoad", now); why != "" {
			return why
		}
		if !next.checkHangar() {
			return "管位分配无效"
		}
		h.publishYard(next)
		return ""
	}
	if c.Mode == "tubeRecallAll" {
		z.handBack(d)
		return ""
	}
	all := c.Mode == "tubeAll"
	if !all && (!stationCraft(product(c.Item)) || x.Hangar == nil || x.Hangar.Tubes[i].Model != c.Item) {
		return "请核对管内中队"
	}
	if c.Mode == "tubeLaunch" || all {
		next := x.clone()
		if why := z.sendPatrol(next, d, i, all, now); why != "" {
			return why
		}
		h.publishYard(next)
		return ""
	}
	f := z.onPatrol(x.ID, i)
	if f == nil || f.Variant != c.Item || int64(c.Value) != f.flightID {
		return "请重新选择当前架次"
	}
	if c.Mode == "tubeRecall" {
		f.returnHome()
		return ""
	}
	if f.mode == "recall" || f.watch != d.token || f.recovery != nil {
		return "中队正在回收"
	}
	v := product(f.Variant)
	switch c.Mode {
	case "tubeEngage":
		mark := z.objects[c.Target]
		if why := z.stationTrack(d, mark, now); why != "" {
			return why
		}
		if f.mark != mark {
			f.link = patrolLink{}
			f.secondary = false
			f.shifting = false
		}
		f.mode, f.Target, f.mark = "engage", mark.ID, mark
	case "tubeHold", "tubeOrbit", "tubeMove":
		if c.Mode == "tubeMove" {
			offset := axis3{c.X, c.Y, c.Z}
			at := flightCenter(&f.Entity).add(offset)
			space := z.trafficSpace(&f.Entity)
			if !(offset.length() >= .005) || !space.holds(at) || !z.openVector(nil, &f.sortie, &z.posts[x.ID].Entity, space, at) || space.body.inPlating(at) {
				return "航点不足 5 米、落在建筑内或超出航区"
			}
			f.destination = at
			f.mode = "vector"
		} else if c.Mode == "tubeOrbit" {
			f.mode = "circle"
		} else {
			f.mode = "hold"
		}
		f.link = patrolLink{}
		f.Target, f.mark = "", nil
		f.secondary, f.shifting = false, false
	case "tubeBurst":
		if f.next > z.world.frame || f.unit.Engine > now || v.fleetMode() == 0 {
			return "中队推进尚未就绪"
		}
		if z.scramWing(&f.sortie) && v.fleetMode() != 2 {
			return "扰频中不能启动推进"
		}
		if v.fleetMode() == 3 && (z.stationTrack(d, f.mark, now) != "" || f.mode != "engage" || farKind(z.info.Orbit) == abyss) {
			return "先指派一个有效目标再沿方位短跳"
		}
		f.powerOn(&f.unit, v, z.world.frame, now)
		next := x.clone()
		next.Hangar.Tubes[i] = f.unit
		h.publishYard(next)
	case "tubeSpecial":
		if f.mark == nil || f.mark.ID != c.Target {
			return "中队行动目标已变化"
		}
		if why := z.specialBlock(d, f, now); why != "" {
			return why
		}
		// Defer resolution until the combat step, outside the clearing-house lock.
		f.secondary = true
	default:
		return "未知城防飞行指令"
	}
	return ""
}

func stationVolley(v *article, n int, power, factor float64) int {
	return int(math.Round(.055 * float64(n) * power * factor / math.Sqrt(float64(max(1, v.n("count"))))))
}
func (z *sector) patrolFire(d *fireDeck, f *guardWing, a *article, frame uint64, now int64) {
	e := f.mark
	aux := f.secondary
	f.secondary = false
	if d == nil || z.stationTrack(d, e, now) != "" || f.blockedBy(z, e) != "" {
		return
	}
	dist := distance(&f.Entity, e)
	v := z.workCurve(d.helm, a)
	if aux {
		if why := z.specialBlock(d, f, now); why == "" {
			f.unit.Relay = now + int64((max(a.n("holdMs"), a.n("ringMs"), a.n("burstMs"))+999)/1000)
			if ratesOf(a.ID).stock > 0 {
				f.unit.Spent++
			}
			z.putPatrol(f, false)
			z.stationStrike(d, f, a, now, v, true)
		} else {
			d.helm.notice(why)
		}
	}
	if !v.reachable(a, dist) || z.stationTrack(d, e, now) != "" {
		return
	}
	f.Action = "attack"
	if v.Kind != "" && frame >= f.effectAt && dist <= v.Effect+v.AssistFade*2+.001 {
		f.effectAt = frame + uint64(v.Interval)
		odds := airAttenuation(dist, v.Effect, v.AssistFade)
		if float64(riftMix(int(frame)+int(f.post), f.tube)%10000) < 10000*odds {
			z.stationStrike(d, f, a, now, v, false)
		}
		return
	}
	if f.cooldown == 0 && (a.n("strength") > 0 || a.n("burstBase") > 0) && (v.Falloff > 0 || dist <= v.Optimal+.001) {
		f.cooldown = v.Total
		z.stationStrike(d, f, a, now, v, false)
	}
}
func (z *sector) stationStrike(d *fireDeck, f *guardWing, a *article, now int64, v airEnvelope, special bool) {
	p, e := d.helm, f.mark
	p.Law.Weapons = max(p.Law.Weapons, now+weaponsSeconds)
	p.fresh = true
	f.Action = "attack"
	effect, span := v.Kind, v.Interval
	power := a.Stats["strength"]
	if special {
		power = a.Stats["burstBase"]
		if a.n("holdMs") > 0 {
			effect, span = "tether", airFrames(a.n("holdMs"))
		}
		if a.n("ringMs") > 0 {
			power = a.Stats["strength"] * 3
		}
		v.Optimal, v.Limit = v.Special, v.Special
	} else if power == 0 {
		power = a.Stats["burstBase"]
	}
	if effect != "" {
		z.stationEffect(d, f, a, e, effect, span, now)
		return
	}
	eta := z.efficiency(&f.sortie, e, a, v)
	amount := stationVolley(a, f.unit.Count, power, eta)
	if amount == 0 {
		z.impact(&f.Entity, e, "echo", 0)
		return
	}
	previous := z.salvo
	defer func() { z.salvo = previous }()
	z.salvo = fireSolution{unit: a.ID, pilot: p.ID, to: e.ID, phase: kiteDrive, base: stationVolley(a, f.unit.Count, power, 1), efficiency: int(math.Round(100 * eta)), frame: z.world.frame}
	if z.battle != nil {
		amount = z.battle.applyResistance(e, wingSpectrum(a), amount)
	}
	if target := z.players[e.ID]; target != nil {
		target.PendingTrace, p.PendingTrace = now+900, now+900
		z.hitPilotWith(target, amount, &z.posts[f.post].Entity, &f.Entity, "pulse")
		return
	}
	z.weaponHit(p, &f.Entity, e, amount, "pulse", eta)
}
