package sim

import (
	"fmt"
	"math"
	"slices"
	"sort"
)

// The entrance remains in shared space while the expedition is running.
// A squadmate has to fly to the same trace. A member cannot replace a
// lost participant, re-enter after exiting, or renew the launch clock.
type wakeReport struct {
	ID    int64      `json:"id"`
	Name  string     `json:"name"`
	Host  string     `json:"host"`
	Size  int        `json:"size"`
	Seats int        `json:"seats"`
	Point [3]float64 `json:"point"`
	Gap   float64    `json:"gap"`
	Until int64      `json:"until"`
}
type trailMessage struct {
	Ref      int64   `json:"ref"`
	Stage    int     `json:"stage"`
	Parts    int     `json:"parts"`
	Tier     int     `json:"tier"`
	Class    int     `json:"size"`
	Start    string  `json:"from,omitempty"`
	Security float64 `json:"security"`
	Low      float64 `json:"low"`
	Route    []int   `json:"route,omitempty"`
	Jumps    int     `json:"jumps"`
	Goal     string  `json:"goal"`
	Ready    bool    `json:"ready,omitempty"`
	Name     string  `json:"name"`
	Sector   int     `json:"sector"`
	Code     string  `json:"code"`
	Until    int64   `json:"until"`
}

func (s surveySite) gap(p *pilot) float64 {
	return p.position().sub(axis3{s.Pad[0], s.Pad[1], s.Pad[2]}).length()
}
func (s surveySite) tickets() int {
	return s.Capacity - len(s.Crew) + slicesCount(s.Crew[:], "")
}
func slicesCount(v []string, key string) int {
	n := 0
	for _, x := range v {
		if x == key {
			n++
		}
	}
	return n
}
func (p *pilot) apertureSeats() int {
	// Admission follows ship class, not rig size. Tactical destroyers
	// may join a pair. A modular strategic cruiser cannot enter.
	if p.Active < 0 || p.Active >= hullCount {
		return 0
	}
	if p.Active < legacyShips {
		return [legacyShips]int{3, 3, 0, 3, 2, 0, 1, 0}[p.Active]
	}
	switch codex.Hulls[p.Active].Line {
	case "KF", "KR", "PF", "IN", "AF", "LF", "WF", "FB":
		return 3
	case "DS", "TS", "CD", "ID":
		return 2
	case "CL", "CA", "LL", "HX", "RE", "IC":
		return 1
	}
	return 0
}
func (z *sector) lineRules() (int, int) {
	x := int(math.Round(z.info.Security * 10))
	if x >= 9 {
		return 0, 7
	}
	return 6, min(7, 12-x)
}
func (z *sector) launchClear(p *pilot, now int64) string {
	if p.apertureSeats() == 0 {
		return "此舰型无深渊通行资质"
	}
	if p.Docked || p.receiving() || p.crossing() || p.Action == "slip" || p.Action == "spool" || p.Action == "jump" {
		return "请出港并结束当前航程"
	}
	if p.PendingTrace > now || p.Law.Weapons > now || p.Law.Criminal > now {
		return "请等待交战、刑事及玩家追踪计时结束"
	}
	if p.Manifest != 0 || p.Task.Units != 0 || p.ship.Units > 0 {
		return "请先交付托运货物或结束运输任务"
	}
	way := z.info.Orbit
	if sealedWay(way) || farKind(way) == abyss || farKind(way) == mooringArc || farKind(way) == moored {
		return "请离开死亡空间和建筑锚地"
	}
	if z.port.Kind == "station" || z.gate.Kind == "gate" {
		return "与星门、空间站或移动基地保持至少 1,000 km，建议跃迁至行星或深空航标"
	}
	for _, e := range z.objects {
		if e.Kind == "depot" || e.Kind == "station" || e.Kind == "gate" {
			return "附近 1,000 km 内有星门、空间站或移动基地"
		}
	}
	return ""
}
func (h *clearingHouse) travelLog(q *surveySheet, p *pilot, finish bool, now int64) {
	z := p.grid
	q.Hold = max(p.PendingTrace, p.Law.Weapons, p.Law.Criminal)
	q.Ward = p.homePort()
	q.Seats = p.apertureSeats()
	q.Limit, q.FlagAt = z.lineRules()
	q.Clearance = z.launchClear(p, now)
	for id, n := range p.Load {
		if v := product(id); v != nil && (v.Branch == "filament" || v.Branch == "kit" || v.Branch == "prize") {
			q.Payload.add(id, n)
		}
	}
	if farKind(q.Site) == abyss {
		return
	}
	for _, s := range h.Sites {
		if !s.live(now) {
			continue
		}
		if s.hasClue() && s.Owner == p.ID && s.occupied() {
			q.Paths = append(q.Paths, s.trailReport())
		}
		if farKind(s.Way) != abyss || s.Realm != q.Realm {
			continue
		}
		if s.Origin == q.Site {
			q.Traces = append(q.Traces, wakeReport{s.ID, s.title(), s.Owner, s.Capacity, s.tickets(), s.Pad, s.gap(p), s.Until})
		} else if p.instrument("tracker") {
			s.Way = farWay(s.Realm, trace, int(s.ID), 0)
			q.Rows = append(q.Rows, p.scanRow(s, finish))
		}
	}
	calculateLegs(q)
	sort.Slice(q.Paths, func(i, j int) bool {
		if q.Paths[i].Until == q.Paths[j].Until {
			return q.Paths[i].Ref < q.Paths[j].Ref
		}
		return q.Paths[i].Until < q.Paths[j].Until
	})
	sort.Slice(q.Traces, func(i, j int) bool { return q.Traces[i].ID < q.Traces[j].ID })
}
func (z *sector) followTrace(p *pilot, s surveySite) string {
	if !z.pathAllowed(p, s.Origin) || !z.departSignal(p, s.Origin, 0) {
		return "当前无法追踪深渊余迹"
	}
	p.Fix = &bookmark{s.Origin, z.info.ID, "深渊余迹", s.Pad[0], s.Pad[1], s.Pad[2]}
	z.aimDeparture(p, 0)
	return ""
}
func (w *World) openAbyss(p *pilot, c Command, now int64) string {
	z, h := p.grid, &w.hub
	if fail := z.launchClear(p, now); fail != "" {
		return fail
	}
	if c.Work == nil || c.Work.Mode != "accept" {
		return "请确认 20 分钟时限及舰船、货物和植入体损失风险"
	}
	slots := p.apertureSeats()
	if slots > 1 && !slices.Contains(c.Party, p.ID) {
		return "护卫舰和驱逐舰即使单人进入也需要先创建舰队"
	}
	limit, flagAt := z.lineRules()
	var s surveySite
	if c.Mode == "abyss" {
		v := product(c.Work.Node)
		if v == nil || v.Branch != "filament" || p.Load[v.ID] < slots {
			return fmt.Sprintf("货舱内需要 %d 根同型号引线", slots)
		}
		grade := v.n("grade")
		if grade > limit {
			return "此安等只允许开启 T0 深渊"
		}
		if grade >= flagAt && !p.allowRisk(suspect) {
			return "当前安等会触发嫌疑标记，交战保护已拦截"
		}
		for _, other := range h.Sites {
			if other.Realm == z.realm() && farKind(other.Way) == abyss && other.live(now) && other.Origin == z.info.Orbit {
				return "1,000 km 内已有深渊余迹"
			}
		}
		s = h.createSite(z.realm(), abyss, grade, now)
		s.Weather = v.n("weather")
		s.Owner = p.ID
		s.Origin = z.info.Orbit
		s.Capacity = slots
		s.Pad = [3]float64{p.ship.X, p.ship.Y, p.ship.Z}
		before := p.holdSpace(p.Load)
		p.Load.add(v.ID, -slots)
		p.Freight += p.holdSpace(p.Load) - before
	} else {
		s = h.stage(z.realm(), farWay(z.realm(), abyss, int(c.Ref), 0))
		if s.ID != c.Ref || !s.live(now) || s.Origin != z.info.Orbit || s.Capacity != slots || s.tickets() <= 0 || s.gap(p) > 5 || slices.Contains(s.Crew[:], p.ID) {
			return "余迹过期、距离超过 5 km 或舰型与席位不匹配"
		}
		if !slices.Contains(c.Party, s.Owner) {
			return "仅发起人的当前舰队可以进入"
		}
		if s.Tier >= flagAt && !p.allowRisk(suspect) {
			return "当前安等会触发嫌疑标记，交战保护已拦截"
		}
	}
	if s.Tier >= flagAt {
		p.Law.Suspect = now + felonySeconds
	}
	s.Crew[s.Capacity-s.tickets()] = p.ID
	h.setSite(s)
	w.shiftRealm(p, mouth{s.Realm, s.Way}, 0)
	entry := driftIn(p.ID, s.Way)
	p.ship.X, p.ship.Y, p.ship.Z = entry.x, entry.y, entry.z
	p.notice(fmt.Sprintf("%s · 剩余 %d 秒 · 三层共用时限", s.title(), s.Until-now))
	return ""
}
func (w *World) abyssStep(p *pilot, c Command, s surveySite, now int64) string {
	level := s.ordinal(p.grid.info.Orbit)
	if p.position().length() > 5 {
		return "请接近导管至 5 km 内"
	}
	if level < 3 {
		if c.Mode != "step" || !p.grid.rideRail(p, 0) {
			return "下一层导管暂不可用"
		}
		return ""
	}
	if c.Mode != "exit" {
		return "三层已全部通过，请启动返航门"
	}
	w.shiftRealm(p, mouth{s.Realm, s.Origin}, 0)
	p.ship.X, p.ship.Y, p.ship.Z = s.Pad[0], s.Pad[1], s.Pad[2]
	p.notice("已返回深渊余迹 · " + realmName(s.Realm))
	return ""
}
func (z *sector) setSurge(s surveySite) { z.surge = 1 + s.Weather + 5*s.Tier + 100*s.penalty() }

// Penalties are rolled once from the expedition id. Rejoining the same
// cloud, a boost ending or changing a dose must never compound a modifier.
func (s surveySite) penalty() int {
	n := 30 + int(riftMix(int(s.ID), 83)%2)*20
	if s.Tier >= 4 {
		n += 20
	}
	return n
}
func (z *sector) climate() (weather, penalty int) {
	if z == nil || z.surge <= 0 {
		return -1, 0
	}
	return (z.surge - 1) % 5, z.surge / 100
}

// Retain the filled fraction on environmental changes only. Rounding
// down prevents obtaining free repairs by repeatedly crossing a boundary.
// An unchanged maximum (e.g. the next chamber) is always exact.
func (p *pilot) changeSky() {
	before := p.MaxHull
	shield := p.MaxShield
	actual, charge := p.Hull, p.Shield
	p.setStats()
	if before > 0 {
		p.Hull = clamp(actual*p.MaxHull/before, 1, p.MaxHull)
		p.normalizeBreach()
	}
	if shield > 0 {
		p.Shield = clamp(charge*p.MaxShield/shield, 0, p.MaxShield)
	}
}
func (p *pilot) tideChanges() {
	z := p.grid
	if z == nil || !z.separate() {
		return
	}
	t := &p.stats
	speed, reach, damage := 1., 1., 1.
	if kind, penalty := z.climate(); kind >= 0 {
		switch kind {
		case 0:
			t.Energy *= 2
		case 1:
			t.Receiver.Resolution = adjusted(t.Receiver.Resolution, 1.5)
		case 2:
			p.MaxHull = adjusted(p.MaxHull, 1.5)
		case 3:
			speed = 1.5
			reach = 1 - float64(penalty)*.01
		case 4:
			p.MaxShield = adjusted(p.MaxShield, 1.5)
		}
	} else if uncharted(z.info.Orbit) && farKind(z.info.Orbit) != abyss {
		effect, magnitude := nightField(z.realm())
		large := .01 * float64(magnitude)
		small := .005 * float64(magnitude)
		switch effect {
		case 1:
			p.MaxShield = adjusted(p.MaxShield, 1+large)
			t.Energy = adjusted(t.Energy, 1/(1-small))
			t.Receiver.Signature = adjusted(t.Receiver.Signature, 1+large)
		case 2:
			speed = 1 + large
			t.Drive.Inertia *= 1 + small
			t.Receiver.Range = adjusted(t.Receiver.Range, 1+large)
		case 3:
			damage = 1 + large
			t.Receiver.Range = adjusted(t.Receiver.Range, 1-small)
		case 4:
			t.Link = adjusted(t.Link, 1+large)
			t.Repair = adjusted(t.Repair, 1-small)
			t.Energy = adjusted(t.Energy, 1/(1+small))
		case 6:
			p.MaxHull = adjusted(p.MaxHull, 1+large)
			t.Receiver.Signature = adjusted(t.Receiver.Signature, 1-small)
			if codex.Frames[p.Active].Size == 1 {
				damage = 1 + 2*large
			}
		}
	}
	if p.weatherBand == mistSilver && farKind(z.info.Orbit) == abyss {
		speed *= 4
		t.Drive.Inertia *= .5
	}
	if damage != 1 {
		t.Damage = adjusted(t.Damage, damage)
	}
	if speed != 1 {
		t.Drive.Cruise = adjusted(t.Drive.Cruise, speed)
		t.Drive.Peak = adjusted(t.Drive.Peak, speed)
		p.MaxSpeed = t.Drive.Cruise
	}
	if reach != 1 {
		p.reachBase *= reach
		p.tuneReach()
	}
	p.Hull = min(p.Hull, p.MaxHull)
	p.Shield = min(p.Shield, p.MaxShield)
}
func (z *sector) abyssWeather(s surveySite, now int64) {
	old := z.surge
	z.setSurge(s)
	for _, p := range z.pilots {
		if old != z.surge {
			p.changeSky()
			p.dirty()
		}
		if p.Docked {
			continue
		}
		if !slices.Contains(s.Crew[:], p.ID) {
			z.dock(p)
			continue
		}
		if p.crossing() {
			continue
		}
		d := shellRadius - p.wallGap()
		if d >= shellRadius {
			p.regenDelay = 30
			hit := max(1, (p.MaxHull+p.MaxShield)*(4+min(20, int(d-65)))/100)
			edge := Entity{ID: "abyss-wall", Kind: "anomaly", Name: "深渊边界", X: p.ship.X, Y: p.ship.Y, Z: p.ship.Z}
			p.incoming.record(z.attackerStamp(&edge, "nova"), min(hit, p.Shield+p.Hull), now)
			z.impact(&edge, &p.ship, "nova", min(hit, p.Shield+p.Hull))
			if p.suffer(hit) {
				z.abyssLoss(p, now, &edge)
				continue
			}
			p.notice("已越过深渊边界 · 舰体正在消解，请立即回航")
		} else if d > 57 && now%5 == 0 {
			p.notice("接近 65 km 衰变边界")
		}
	}
}
func (z *sector) abyssFall(now int64) {
	for _, p := range z.pilots {
		if !p.Docked {
			z.sinkAbyss(p, now)
		}
	}
}

// Medical transfer is distinct from a normal return by a rescue vessel.
// There is no insurance refund for a closed abyss or rescue of its cargo.
func (z *sector) sinkAbyss(p *pilot, now int64) {
	z.abyssLoss(p, now, &Entity{Name: "深渊坍缩"})
}
func (z *sector) abyssLoss(p *pilot, now int64, attacker *Entity) {
	if p.Docked {
		return
	}
	z.impact(&p.ship, &p.ship, "shatter", 0)
	r := &escapeReport{At: now, Mode: "abyss", Hull: p.Active, Home: p.homePort(), Cause: attacker.Name}
	log := z.newLoss(p.ID, p.ship.Name, "abyss", p.Active, &p.incoming, attacker, now)
	log.implants(p)
	if !p.inCapsule() {
		p.progress("loss", 1)
		if p.Manifest != 0 {
			z.world.breakSeal(p, now)
		}
		if p.Task.Units > 0 {
			p.Task = assignment{}
		}
		r.Lost = p.loaded()
		d := p.looseCargo()
		if p.Active == 5 {
			d.Truss = p.Truss
		}
		z.breakDeck(log, &p.ship, p.Decks[p.Active])
		p.setDeck(p.Active, nil)
		log.unprotected(&d)
		if p.printCargo > 0 {
			log.Prints = p.printCargo
			log.PrintStatus = "lost"
		}
		if p.printCargo > 0 {
			h := &z.world.hub
			h.Lock()
			a := h.Markets.account(p.ID).Press
			if a != nil {
				a.Blueprints = slices.DeleteFunc(a.Blueprints, func(b blueprint) bool { return b.Port == printHold })
				a.Ref = min(a.Ref+1, maxEquipmentOrder)
			}
			h.Unlock()
			p.printCargo = 0
		}
		p.Insured = false
		p.Prisms = nil
		p.Load = nil
		p.Books.Hold = shelf{}
		p.Crates = parcelHold{}
		clear(p.Equipment.Cargo[:])
		p.Cargo, p.Freight = 0, 0
		p.Items = inventory{}
		if p.Active == 5 {
			p.Truss = nil
		}
		p.Rescue.Mask, p.Rescue.Port, p.Rescue.Incident = 0, 0, ""
		z.clearVehicle(p)
		fuel := p.Engine.Tanks[p.Active]
		log.equipment(p.detachVehicle(), fuel)
		p.write(now, "深渊损失 · "+codex.Hulls[r.Hull].Name, 0)
	}
	z.archiveLoss(log, p.position(), p.face)
	r.Record = log.ID
	z.activateMedical(p, r)

}
