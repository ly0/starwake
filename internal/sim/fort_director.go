package sim

import (
	"fmt"
	"math"
	"slices"
	"strings"
)

// A gunnery station belongs to one structure, unlike the mobile fighter
// command link. Its scan jobs, repeats and handoff generation never migrate
// into the pilot's own vessel or into the next operator's session.
type fireDeck struct {
	post    int64
	helm    *pilot
	token   int64
	edits   uint64
	locks   []sensorContact
	repeats map[int]wallTrigger
}
type wallTrigger struct {
	mount, ammo, stamp int
	id                 string
	subject            *Entity
}
type wallTrack struct {
	Channel     int              `json:"channel,omitempty"`
	Strength    float64          `json:"strength,omitempty"`
	Projections []projectionRead `json:"projections,omitempty"`
	Arc         []string         `json:"arc,omitempty"`
	Capital     bool             `json:"capital,omitempty"`
	InField     bool             `json:"inField,omitempty"`
	Powered     bool             `json:"powered,omitempty"`
	ID          string           `json:"id"`
	Reason      string           `json:"reason,omitempty"`
	Range       int              `json:"range"`
	Signature   int              `json:"sig"`
	Speed       int              `json:"speed"`
	Total       int              `json:"total"`
	Left        int              `json:"left"` // -1 if unassigned
}
type wallUnit struct {
	Beam      *activeReading `json:"beam,omitempty"`
	Extent    int            `json:"extent,omitempty"`
	Cost      int            `json:"cost,omitempty"`
	Rounds    int            `json:"rounds,omitempty"`
	Radius    int            `json:"radius,omitempty"`
	Exposed   int            `json:"exposed,omitempty"`
	Sheltered int            `json:"sheltered,omitempty"`
	Slot      int            `json:"slot"`
	Mount     int            `json:"mount"`
	Block     string         `json:"block,omitempty"`
	Clip      wallMagazine   `json:"clip"`
	Capacity  int            `json:"capacity"`
	Delay     int            `json:"delay"`
	Next      int            `json:"next,omitempty"`
	Loading   int            `json:"loading,omitempty"`
	Target    string         `json:"target,omitempty"`
	Volley    int            `json:"volley"`
}
type deckStatus struct {
	Hangar    *hangarRead `json:"hangar,omitempty"`
	Sail      *portBoard  `json:"sail,omitempty"`
	Post      int64       `json:"post"`
	Host      string      `json:"host"`
	Helm      string      `json:"helm,omitempty"`
	Manager   bool        `json:"manager,omitempty"`
	Incumbent string      `json:"incumbent,omitempty"`
	Watch     int64       `json:"watch,omitempty"`
	Session   int64       `json:"session,omitempty"`
	Sequence  uint64      `json:"sequence,omitempty"`
	Reason    string      `json:"reason,omitempty"`
	Spec      *wallSpec   `json:"spec,omitempty"`
	Stock     stockpile   `json:"stock,omitempty"`
	Racks     []wallUnit  `json:"racks,omitempty"`
	Contacts  []wallTrack `json:"contacts,omitempty"`
}

func newDeck(z *sector, p *pilot) *fireDeck {
	return &fireDeck{post: p.Citadel, helm: p, token: int64(z.world.launchSeq.Add(1)), edits: 1, repeats: map[int]wallTrigger{}}
}
func (z *sector) releaseDeck(d *fireDeck, why string) {
	if d == nil || z.fireDecks[d.post] != d {
		return
	}
	z.handBack(d)
	delete(z.fireDecks, d.post)
	p := d.helm
	if p != nil && p.grid == z && z.players[p.ID] == p {
		p.fresh = true
		p.DefenseDeck = nil
		if why != "" {
			p.notice(why)
		}
	}
}
func (z *sector) leaveDeck(p *pilot) {
	for _, d := range z.fireDecks {
		if d.helm == p {
			z.releaseDeck(d, "")
		}
	}
}
func (z *sector) deckBlock(h *clearingHouse, x *stead, p *pilot, now int64) string {
	if p == nil || p.grid != z || !p.Docked || z.players[p.ID] != p || p.hospital != 0 || x == nil || p.Citadel == 0 || p.Citadel != x.ID || !x.matchesBerth(p.sector, z.info.Orbit, now) || !x.gunner(h, p.ID) {
		return "请停入拥有驻港火控权限的建筑"
	}
	if !x.built(now) || x.model().n("radarRes") == 0 || z.posts[x.ID] == nil {
		return "建筑尚未投运"
	}
	if !x.warm() {
		return "至少一项建筑服务需要供能"
	}
	if x.Retirement > 0 || x.received(now) {
		return "建筑已开始撤收"
	}
	if z.commandPost == x.ID && z.operator != "" {
		return "城防中队仍由站外操作员控制"
	}
	return ""
}
func (z *sector) wallVisible(e *Entity) bool {
	return z.wallPresent(e, false)
}
func (z *sector) wallPresent(e *Entity, area bool) bool {
	if e == nil || z.objects[e.ID] != e || e.Action == "slip" || e.Docked || e.MaxHP > 0 && e.HP <= 0 {
		return false
	}
	switch e.Kind {
	case "player":
		p := z.players[e.ID]
		return p != nil && e == &p.ship && !p.Docked && (area || !p.masked()) && !p.crossing() && p.Action != "slip" && p.Hull > 0
	case "drone", "vacant", "trader", "guard", "pirate", "warden", "raider", bombKind:
		return true
	}
	return false
}

// Structure safety is always green. Neither the gunner's personal limited
// engagements nor changing the safety on a parked ship release this interlock.
func (z *sector) wallRight(e *Entity, now int64) string {
	return z.wallPolicy(e, now, false)
}
func (z *sector) wallPolicy(e *Entity, now int64, area bool) string {
	if !z.wallPresent(e, area) {
		return "目标已离场"
	}
	if _, immune := z.disposition(e, now); immune || e.Immortal {
		return "目标受保护"
	}
	switch e.Kind {
	case "pirate", "raider", "warden", bombKind:
		return ""
	case "player", "drone":
		if z.stationWing(e) != nil {
			return "建筑城防中队 · 安全联锁"
		}
		p := z.principal(e)
		if p == nil || p.Docked && e.Kind == "player" || (!area && p.masked()) || p.crossing() || p.Action == "slip" {
			return "目标不可用"
		}
		if schoolSpace(z.info.ID) {
			return "学区保护"
		}
		if e.Kind == "player" && (p.sheltered() || p.invulnerable() || p.receiving()) {
			return "系泊或进出港保护"
		}
		if p.Law.tag(now) != "" {
			return ""
		}
	case "vacant":
		if schoolSpace(z.info.ID) {
			return "学区保护"
		}
	}
	if z.info.Security > 0 {
		return "完全保护 · 缺少合法交战许可"
	}
	return ""
}
func (d *fireDeck) contact(id string) *sensorContact {
	for i := range d.locks {
		if d.locks[i].ID == id {
			return &d.locks[i]
		}
	}
	return nil
}
func (d *fireDeck) clear(id string) {
	d.locks = slices.DeleteFunc(d.locks, func(t sensorContact) bool { return t.ID == id })
	for slot, q := range d.repeats {
		if q.id == id {
			delete(d.repeats, slot)
		}
	}
}
func (z *sector) updateWallLock(d *fireDeck, base *Entity, v wallSpec, step bool) {
	for i := 0; i < len(d.locks); {
		t := &d.locks[i]
		e := t.ref
		if i >= v.Locks || z.objects[t.ID] != e || !z.wallVisible(e) || distance(base, e)*1000 > float64(v.Distance) {
			d.clear(t.ID)
			continue
		}
		if step && t.Left > 0 {
			t.Left--
			if t.Left == 0 {
				d.helm.notice("驻港火控 · 已锁定 " + e.Name)
			}
		}
		i++
	}
}
func (z *sector) wallLock(d *fireDeck, base *Entity, v wallSpec, id string) string {
	if d.contact(id) != nil {
		return "已指派锁定通道"
	}
	if len(d.locks) >= v.Locks {
		return "建筑锁定通道已满"
	}
	e := z.objects[id]
	if !z.wallVisible(e) {
		return "请在港外选择可锁定的目标"
	}
	if distance(base, e)*1000 > float64(v.Distance) {
		return "超出建筑锁定范围"
	}
	sig := max(1, z.signature(e))
	n := acquisitionTicks(v.Resolution, sig)
	d.locks = append(d.locks, sensorContact{ref: e, ID: id, Left: n, Total: n, Signature: sig})
	return ""
}
func (z *sector) deckReading(p *pilot, now, ms int64) *deckStatus {
	if !p.Docked || p.Citadel == 0 {
		return nil
	}
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	x := h.Yards[p.Citadel]
	if x == nil || !x.matchesBerth(p.sector, z.info.Orbit, now) || !x.gunner(h, p.ID) {
		return nil
	}
	out := &deckStatus{Post: x.ID, Host: postID(x.ID), Manager: x.management(h, p.ID), Reason: z.deckBlock(h, x, p, now)}
	d := z.fireDecks[x.ID]
	if d == nil || out.Reason != "" {
		return out
	}
	out.Helm = d.helm.ship.Name
	if d.helm != p {
		if out.Manager {
			out.Watch = d.token
			out.Incumbent = d.helm.ID
		}
		return out
	}
	out.Session = d.token
	out.Sequence = d.edits
	v := x.wallParameters(p, now)
	v.meter(x, ms)
	out.Spec = &v
	out.Sail = z.portOffers(x, p, now)
	out.Hangar = z.flightRead(x, d, now)
	out.Stock = stockpile{}
	for i := siegeFirst; i <= lastWallCode; i++ {
		if wallStock(product(i)) && x.Locker[i] > 0 {
			out.Stock[i] = x.Locker[i]
		}
	}
	armedArc := false
	for i, r := range x.Parts {
		a := product(r.Item)
		if !wallRack(a) {
			continue
		}
		m := r.Clip
		q := wallUnit{Cost: v.cost(a), Slot: i, Mount: r.Item, Clip: m, Capacity: wallCapacity(a, product(m.Charge)), Delay: v.cycle(a),
			Next: int(max(0, m.Cycle-ms)), Loading: int(max(0, m.Reload-ms)), Volley: v.power(product(m.Charge))}
		if signalMount(a) {
			q.Volley = 0
			q.Beam = z.beamRead(d, i)
		}
		if arcGun(a) {
			q.Volley = 4 * a.n("band")
			armedArc = r.On && r.Done <= now && m.Cycle <= ms
		}
		if engineeringGun(a) {
			q.Volley = a.n("neutralGJ")
		}
		if why := x.wallRestriction(a); why != "" {
			q.Block = why
		} else if !r.On || r.Done > now {
			q.Block = "设备离线"
		}
		if rippleMount(a) && q.Block == "" {
			q.Block = x.duplicateRipple(i)
		}
		if fire, ok := d.repeats[i]; ok {
			q.Target = fire.id
		}
		out.Racks = append(out.Racks, q)
	}
	base := &z.posts[x.ID].Entity
	for _, e := range z.objects {
		if !z.wallVisible(e) {
			continue
		}
		row := wallTrack{Capital: z.arcMass(e) > 0, Powered: z.activeBus(e), ID: e.ID, Range: int(math.Round(distance(base, e) * 1000)), Signature: max(1, z.signature(e)), Speed: int(math.Round(z.movingMark(e).v.length() * 1000)), Left: -1, Reason: z.wallRight(e, now)}
		row.Total = acquisitionTicks(v.Resolution, row.Signature)
		if t := d.contact(e.ID); t != nil && t.ref == e {
			row.Left, row.Total = t.Left, t.Total
			if row.Left == 0 && row.Reason == "" {
				for _, unit := range out.Racks {
					if a := product(unit.Mount); signalMount(a) {
						if row.Channel == 0 && waveTarget(e, product(5351)) {
							row.Channel = z.waveChannel(e)
							row.Strength = waveNumber(z.waveStrength(e))
						}
						row.Projections = append(row.Projections, z.beamSolution(v, base, e, a, product(unit.Clip.Charge), unit.Slot))
					}
				}
			}
			if armedArc && row.Left == 0 && row.Capital && row.Reason == "" {
				row.Arc = z.arcForecast(e, v.ArcCount, now)
			}
		}
		out.Contacts = append(out.Contacts, row)
	}
	for i := range out.Racks {
		r := &out.Racks[i]
		z.rangeReport(out, product(r.Mount), r)
	}
	slices.SortFunc(out.Contacts, func(a, b wallTrack) int {
		if (a.Left < 0) != (b.Left < 0) {
			if a.Left >= 0 {
				return -1
			}
			return 1
		}
		if a.Range != b.Range {
			return a.Range - b.Range
		}
		return strings.Compare(a.ID, b.ID)
	})
	return out
}

func (z *sector) deckOrder(p *pilot, c Command, now int64) string {
	if c.Ref <= 0 || p.Citadel != c.Ref || !p.Docked || len(c.Mode) > 18 || len(c.Target) > 128 || c.Note != "" || len(c.Targets) > 0 || c.Work != nil {
		return "请先核对所在建筑"
	}
	h := &z.world.hub
	h.Lock()
	defer z.releasePulses()
	defer h.Unlock()
	if c.Wings != nil && !strings.HasPrefix(c.Mode, "tube") {
		return "选组只适用于中队飞行指令"
	}
	d := z.fireDecks[c.Ref]
	if c.Mode == "release" && d != nil && d.helm == p && d.token == c.RunID {
		z.releaseDeck(d, "已交还驻港火控")
		return ""
	}
	x := h.yard(c.Ref, now)
	if why := z.deckBlock(h, x, p, now); why != "" {
		return why
	}
	if d != nil && z.deckBlock(h, x, d.helm, now) != "" {
		z.releaseDeck(d, "火控授权已收回")
		d = nil
	}
	if c.Mode == "claim" || c.Mode == "relieve" {
		if c.Mode == "claim" && (c.RunID != 0 || c.Target != "") {
			return "请重新核对操作员"
		}
		if d != nil {
			if d.helm == p {
				return "已经接管"
			}
			if c.Mode != "relieve" || !x.management(h, p.ID) || c.Target != d.helm.ID || c.RunID != d.token {
				return "火控席位已经有人值守"
			}
			z.releaseDeck(d, "管理人员已接管驻港火控")
		} else if c.Mode != "claim" {
			return "原值守人员已离席，请重新接管"
		}
		if z.fireDecks == nil {
			z.fireDecks = map[int64]*fireDeck{}
		}
		z.fireDecks[c.Ref] = newDeck(z, p)
		p.notice("接管驻港火控 · " + x.Title)
		return ""
	}
	if d == nil || d.helm != p || c.RunID != d.token || c.Trade != int64(d.edits) {
		return "火控指令已过期，请重新核对"
	}
	base := &z.posts[x.ID].Entity
	v := x.wallParameters(p, now)
	z.updateWallLock(d, base, v, false)
	ms := z.world.gateTime()
	switch c.Mode {
	case "tubeLoad", "tubeUnload", "tubeLaunch", "tubeAll", "tubeRecall", "tubeRecallAll", "tubeHold", "tubeOrbit", "tubeBurst", "tubeScreen", "tubeEngage", "tubeMove", "tubeSpecial":
		if why := z.flightOrder(h, x, d, c, now); why != "" {
			return why
		}
	case "escort":
		if why := z.dispatchPier(h, x, p, c, now); why != "" {
			return why
		}
	case "lock":
		if why := z.wallLock(d, base, v, c.Target); why != "" {
			return why
		}
	case "unlock":
		if t := d.contact(c.Target); t == nil {
			return "未指派这个通道"
		}
		d.clear(c.Target)
	case "cease":
		clear(d.repeats)
		for _, f := range z.patrols {
			if f.post == d.post && f.watch == d.token && f.mode == "engage" {
				f.holdFire()
			}
		}
		p.notice("建筑武器和中队停止开火 · 在途弹药继续飞行")
	case "halt":
		if _, ok := d.repeats[c.Slot]; !ok {
			return "该机架未在连续发射"
		}
		delete(d.repeats, c.Slot)
	case "scatter", "scatterRepeat":
		if why := clipChanged(x, c); why != "" {
			return why
		}
		if c.Target != "" || c.Origin != 0 {
			return "点防御以建筑为中心，请核对范围"
		}
		if _, busy := d.repeats[c.Slot]; busy {
			return "请先停止连续发射"
		}
		if why := z.fireFlak(h, x, d, v, c.Slot, now, ms, c.Mode == "scatterRepeat"); why != "" {
			return why
		}
	case "ripple":
		if why := clipChanged(x, c); why != "" {
			return why
		}
		if c.Target != "" || c.Origin != 0 || c.Pulse != 1 || !rippleMount(product(c.Item)) {
			return "请确认空域投射坐标"
		}
		if why := z.startRipple(h, x, d, v, c, now, ms); why != "" {
			return why
		}
	case "ignite":
		if why := clipChanged(x, c); why != "" {
			return why
		}
		if c.Origin != 0 || !arcGun(product(c.Item)) {
			return "请选定城塞末日投射器"
		}
		t := d.contact(c.Target)
		if t == nil || t.Left != 0 || t.ref != z.objects[c.Target] {
			return "请等待建筑锁定完成"
		}
		if why := z.startArc(h, x, d, v, c.Slot, t.ref, now, ms); why != "" {
			return why
		}
	case "load", "unload", "once", "repeat":
		if why := clipChanged(x, c); why != "" {
			return why
		}
		if c.Mode == "load" || c.Mode == "unload" {
			if (c.Mode == "load") != (c.Origin > 0) || c.Origin < 0 {
				return "请选择装入或退回的弹种"
			}
			if _, busy := d.repeats[c.Slot]; busy {
				return "请先停止连续发射"
			}
			next := x.clone()
			if why := next.stowRounds(c.Slot, c.Origin, ms); why != "" {
				return why
			}
			h.publishYard(next)
			if signalMount(product(c.Item)) {
				if c.Origin > 0 {
					p.notice("驻港火控 · 已装入" + product(c.Origin).Name)
				} else {
					p.notice("驻港火控 · 脚本已退回公共储罐")
				}
			} else {
				p.notice(fmt.Sprintf("驻港火控 · 弹仓现有 %d 枚", next.Parts[c.Slot].Clip.Units))
			}
		} else {
			t := d.contact(c.Target)
			if t == nil || t.Left != 0 {
				return "请等待建筑锁定完成"
			}
			if _, busy := d.repeats[c.Slot]; busy {
				return "请先停止连续发射"
			}
			if why := z.fireWall(h, x, d, v, c.Slot, t.ref, now, ms, c.Mode == "repeat"); why != "" {
				return why
			}
		}
	default:
		return "无法识别火控指令"
	}
	d.edits++
	return ""
}

// An entity pointer and even the pilot id can survive a transition to a
// capsule. Invalidate in-flight and queued addresses before reusing either.
func (z *sector) detachLock(e *Entity) {
	for _, a := range z.pickets {
		if a != nil && a.target == e {
			a.target = nil
		}
	}
	if len(z.shocks) > 0 {
		z.shocks = slices.DeleteFunc(z.shocks, func(q rippleHit) bool { return e == q.target })
		if len(z.shocks) == 0 {
			z.setLoaded()
		}
	}
	z.projections = slices.DeleteFunc(z.projections, func(b *towerLink) bool { return b.target == e })
	for _, b := range z.arcs {
		if b.target == e {
			b.target = nil
		}
	}
	for _, d := range z.fireDecks {
		if t := d.contact(e.ID); t != nil && t.ref == e {
			d.clear(t.ID)
		}
	}
	for _, f := range z.wallFlights {
		if f.target == e {
			f.target = nil
			f.detached = true
		}
	}
}
