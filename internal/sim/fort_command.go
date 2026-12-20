package sim

import (
	"fmt"
	"math"
)

type tubeRead struct {
	Screen    int         `json:"screen,omitempty"`
	Shift     int         `json:"shift,omitempty"`
	Berth     int         `json:"berth,omitempty"`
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
	Scores [5]int     `json:"scores,omitzero"`
	Tubes  []tubeRead `json:"tubes"`
}

func (z *sector) flightRead(x *stead, d *fireDeck, now int64) *hangarRead {
	stock := x.stationStock()
	if stock == nil {
		return nil
	}
	state := &hangarRead{stationStock: *stock}
	if c := z.convoy; c != nil && c.post == x.ID {
		if a := c.records[d.helm.ID]; a != nil {
			state.Scores = a.stationWing
		}
	}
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
				if f.screen != nil {
					line.Screen, line.Berth = f.screen.level, f.screen.berth
					line.Shift = int(math.Round(f.screen.at.sub(flightCenter(&f.Entity)).length() * 1000))
				}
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

// One revision binds all selected tubes to this particular pilot and deck.
// Flight is zero only for a loaded, still-docked squadron.
type wingSelection struct {
	Slot   int   `json:"slot"`
	Model  int   `json:"model"`
	Flight int64 `json:"flight"`
}

func (z *sector) flightOrder(h *clearingHouse, x *stead, d *fireDeck, c Command, now int64) string {
	i := c.Slot
	capacity := x.wingSlots()[0]
	if i < 0 || i >= capacity {
		return "无效的城防发射管"
	}
	if c.Wings != nil {
		switch c.Mode {
		case "tubeLaunch", "tubeRecall", "tubeHold", "tubeOrbit", "tubeMove", "tubeEngage", "tubeBurst", "tubeSpecial", "tubeScreen":
		default:
			return "装管、卸管和全体指令不能附带选组"
		}
		if len(c.Wings) < 2 || len(c.Wings) > capacity || c.Wings[0] != (wingSelection{Slot: i, Model: c.Item, Flight: int64(c.Value)}) {
			return "请核对中队选择和主发射管"
		}
	}
	switch c.Mode {
	case "tubeLoad", "tubeUnload":
		next := x.clone()
		if why := next.crewTube(i, c.Item, c.Origin, c.Mode == "tubeLoad", now); why != "" {
			return why
		}
		if !next.checkHangar() {
			return "管位分配无效"
		}
		h.publishYard(next)
		return ""
	case "tubeRecallAll":
		z.handBack(d)
		return ""
	case "tubeAll":
		next := x.clone()
		if why := z.sendPatrol(next, d, 0, now); why != "" {
			return why
		}
		h.publishYard(next)
		return ""
	}
	selected := c.Wings
	if selected == nil {
		selected = []wingSelection{{i, c.Item, int64(c.Value)}}
	}
	var tubes uint
	var issue []func()
	var saved *stead
	if c.Mode == "tubeBurst" {
		saved = x.clone()
	}
	for _, key := range selected {
		n := key.Slot
		if n < 0 || n >= capacity || tubes&(1<<n) != 0 {
			return "请选择不同的有效发射管"
		}
		tubes |= 1 << n
		if x.Hangar == nil || !stationCraft(product(key.Model)) || x.Hangar.Tubes[n].Model != key.Model {
			return fmt.Sprintf("%02d 号管 · 请核对管内中队", n+1)
		}
		if c.Mode == "tubeLaunch" {
			if key.Flight != 0 || x.Hangar.abroad(n) || x.Hangar.Tubes[n].Rest > now {
				return fmt.Sprintf("%02d 号管 · 请先完成回收和整备", n+1)
			}
			continue
		}
		f := z.onPatrol(x.ID, n)
		if f == nil || f.Variant != key.Model || key.Flight != f.flightID || z.objects[f.ID] != &f.Entity || !x.Hangar.abroad(n) {
			return fmt.Sprintf("%02d 号管 · 请重新选择当前架次", n+1)
		}
		apply, why := z.prepareWingOrder(x, d, f, c, now, saved)
		if why != "" {
			return fmt.Sprintf("%02d 号管 · %s", n+1, why)
		}
		issue = append(issue, apply)
	}
	if c.Mode == "tubeLaunch" {
		next := x.clone()
		if why := z.sendPatrol(next, d, tubes, now); why != "" {
			return why
		}
		h.publishYard(next)
		return ""
	}
	for _, apply := range issue {
		apply()
	}
	if saved != nil {
		h.publishYard(saved)
	}
	return ""
}

// Validate against the actual Entity pointers. Interference, target locks,
// collision checks and sensor links all use pointer identity. There must
// be no mutation before every selected pilot order has passed validation.
func (z *sector) prepareWingOrder(x *stead, d *fireDeck, f *guardWing, c Command, now int64, saved *stead) (func(), string) {
	if f.mode == "recall" || f.watch != d.token || f.recovery != nil {
		return nil, "中队正在回收"
	}
	v := product(f.Variant)
	switch c.Mode {
	case "tubeRecall":
		return f.returnHome, ""
	case "tubeScreen":
		return z.planScreen(x, d, f, c, now)
	case "tubeEngage":
		mark := z.objects[c.Target]
		if why := z.stationTrack(d, mark, now); why != "" {
			return nil, why
		}
		return func() {
			if f.mark != mark {
				f.link = patrolLink{}
				f.secondary = false
				f.shifting = false
			}
			f.mode, f.Target, f.mark = "engage", mark.ID, mark
		}, ""
	case "tubeHold", "tubeOrbit", "tubeMove":
		var at axis3
		if c.Mode == "tubeMove" {
			offset := axis3{c.X, c.Y, c.Z}
			at = flightCenter(&f.Entity).add(offset)
			space := z.trafficSpace(&f.Entity)
			if !(offset.length() >= .005) || !space.holds(at) || !z.openVector(nil, &f.sortie, &z.posts[x.ID].Entity, space, at) || space.body.inPlating(at) {
				return nil, "航点不足 5 米、落在建筑内或超出航区"
			}
		}
		return func() {
			f.screen = nil
			f.holdFire()
			switch c.Mode {
			case "tubeMove":
				f.destination, f.mode = at, "vector"
			case "tubeHold":
				f.mode = "hold"
			}
		}, ""
	case "tubeBurst":
		if f.next > z.world.frame || f.unit.Engine > now || v.fleetMode() == 0 {
			return nil, "中队推进尚未就绪"
		}
		if z.scramWing(&f.sortie) && v.fleetMode() != 2 {
			return nil, "扰频中不能启动推进"
		}
		if v.fleetMode() == 3 && (z.stationTrack(d, f.mark, now) != "" || f.mode != "engage" || farKind(z.info.Orbit) == abyss) {
			return nil, "先指派一个有效目标再沿方位短跳"
		}
		return func() {
			f.powerOn(&f.unit, v, z.world.frame, now)
			saved.Hangar.Tubes[f.tube-1] = f.unit
		}, ""
	case "tubeSpecial":
		if f.mark == nil || f.mark.ID != c.Target {
			return nil, "中队行动目标已变化"
		}
		if why := z.specialBlock(d, f, now); why != "" {
			return nil, why
		}
		// Defer resolution until the combat step, outside the clearing-house lock.
		return func() { f.secondary = true }, ""
	}
	return nil, "未知城防飞行指令"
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
