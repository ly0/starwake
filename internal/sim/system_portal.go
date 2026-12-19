package sim

import (
	"cmp"
	"crypto/sha256"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"math"
	"slices"
)

const (
	bridgeKM  = 2.5
	conduitKM = 10.
)

type groupConsent struct {
	pilot      string
	from       *sector
	hull, host int
	until      int64
}
type fleetService struct {
	Ref         int64  `json:"ref,omitempty"`
	Pilot       string `json:"pilot"`
	Name        string `json:"name"`
	Hull        int    `json:"hull"`
	System      int    `json:"system"`
	Near        bool   `json:"near,omitempty"`
	Range       int    `json:"range"`
	Unit        int    `json:"unit,omitempty"`
	Key         int64  `json:"key,omitempty"`
	Slot        int    `json:"slot,omitempty"`
	End         int    `json:"end,omitempty"`
	Seconds     int    `json:"seconds,omitempty"`
	Route       int64  `json:"route,omitempty"`
	Destination string `json:"destination,omitempty"`
	Fuel        int    `json:"fuel,omitempty"`
	Cost        int    `json:"cost,omitempty"`
	Capacity    int    `json:"capacity,omitempty"`
	Limit       int    `json:"limit,omitempty"`
	Ready       int    `json:"ready,omitempty"`
	Permitted   int64  `json:"permitted,omitempty"`
	Reason      string `json:"reason,omitempty"`
}
type fleetDesk struct {
	Bays         []sharedService `json:"bays,omitempty"`
	Access       int             `json:"access,omitempty"`
	Permissions  int             `json:"permissions,omitempty"`
	Token        int64           `json:"token,omitempty"`
	Type         string          `json:"type"`
	System       int             `json:"system"`
	Orbit        int             `json:"orbit"`
	Hull         int             `json:"hull"`
	At           int64           `json:"at"`
	Fuel         int             `json:"fuel"`
	Available    int             `json:"available"`
	Destinations beaconDesk      `json:"destinations"`
	Options      []fleetService  `json:"options,omitempty"`
	Conduits     []fleetService  `json:"conduits,omitempty"`
	Seats        []string        `json:"seats,omitempty"`
	Active       []string        `json:"active,omitempty"`
}

func fleetTransit(op string) bool {
	switch op {
	case "bayUse", "bayOpen", "fleetServices", "bridgeRide", "commandJump", "systemClone", "compress":
		return true
	}
	return false
}

func (p *pilot) liveDevice(role string) *systemRun {
	if p.systems != nil {
		for i := range p.systems.slots {
			r := &p.systems.slots[i]
			if r.Left > 0 && !r.Cold {
				a := product(r.ID)
				if a.Role == role || a.Branch == role {
					return r
				}
			}
		}
	}
	return nil
}

func (p *pilot) canBoardFlag(bit int) bool {
	if p.inCapsule() || p.Active < 0 || p.Active >= hullCount {
		return false
	}
	if p.Active < legacyShips {
		switch bit {
		case 0, 2:
			return !jumpHull(p.Active)
		case 1, 3:
			return p.Active == 2
		case 4, 5:
			return covertJump(p.Active)
		}
		return false
	}
	return p.cell(8)&(1<<bit) != 0
}
func (p *pilot) hasMounted(role string) bool {
	for i := range firstRig {
		if a := p.systemAt(i); a != nil && a.Role == role {
			return true
		}
	}
	return false
}
func (p *pilot) conduitSeat() (int, int) {
	if p.inCapsule() || p.cell(9) == 0 {
		return 0, 0
	}
	switch codex.Hulls[p.Active].Line {
	case "CV", "CC", "SC", "XC":
		return 2, adjusted(p.cell(9)+5*p.subject(178), p.trait("conduit"))
	case "CI":
		if p.hasMounted("industryBridge") {
			return 3, p.cell(9)
		}
	case "BO":
		return 4, p.cell(9)
	}
	return 0, 0
}
func (p *pilot) isotopes() int {
	v := p.cell(12)
	if v < saltStart || v >= saltStart+4 {
		return 0
	}
	return p.Engine.Tanks[p.Active][v-saltStart] + p.Load[v]
}
func (p *pilot) consumeSalt(n int) {
	k := p.cell(12)
	tank := &p.Engine.Tanks[p.Active][k-saltStart]
	from := min(n, *tank)
	*tank -= from
	if n > from {
		before := p.holdSpace(p.Load)
		p.Load = p.Load.copy()
		p.Load.add(k, from-n)
		p.Freight += p.holdSpace(p.Load) - before
	}
	p.dirty()
}
func (z *sector) checkPortal(p *pilot, a *article, r *systemRun, c Command) string {
	if p.foldHeld() || p.dockLocked() || p.veiled() || p.SlingMS > 0 || p.receiving() || sealedWay(z.info.Orbit) || z.separate() {
		return "当前环境或航行状态限制舰队设施"
	}
	if a.Role == "cloneLine" {
		if p.cell(11) < 1 {
			return "本舰没有克隆舱位"
		}
		return ""
	}
	if !slices.Contains(c.Party, p.ID) || len(c.Party) < 2 {
		return "开启通道前请加入舰队"
	}
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	t := workTx{party: c.Party, p: p, z: z, h: h, now: z.world.now()}
	x := h.Yards[c.Trade]
	if !t.mayLocate(x) {
		return "引导信标不可用"
	}
	d := t.signalRoute(x, p.signalOptions(true))
	if d.Reason != "" {
		return d.Reason
	}
	if p.cell(12) < saltStart {
		return "请核对通道燃料"
	}
	r.Gate = x.ID
	r.System = x.Realm
	return ""
}

func (z *sector) openPortal(p *pilot, a *article, r *systemRun) {
	for _, q := range z.pilots {
		if q == p || !slices.Contains(r.party, q.ID) {
			continue
		}
		info := a.Name + " 已开放"
		if r.Gate > 0 {
			info += " · " + realmName(r.System)
		}
		q.notice(p.ship.Name + " · " + info)
		q.fresh = true
	}
	if a.Role == "cloneLine" {
		z.impact(&p.ship, &p.ship, "clone", 0)
	} else {
		z.impact(&p.ship, &p.ship, "portal", 0)
	}
}

func (p *pilot) riderLimit(now int64) string {
	z := p.grid
	if p.Docked || p.Hull <= 0 || p.inCapsule() || p.veiled() || p.masked() || p.crossing() || p.Action == "slip" || p.Action == "spool" || p.SlingMS != 0 || p.GateWait > 0 || sealedWay(z.info.Orbit) || z.separate() {
		return "请离港并脱离当前航程或保护"
	}
	if p.foldHeld() || p.dockLocked() || p.Law.Weapons > now || p.Law.pending(now) {
		return "交战、追缉或舰载系统限制跳跃"
	}
	if p.practice != nil || p.launch != nil || p.run != nil || p.Manifest != 0 || p.Sealed > 0 || p.Shuttle.Total > 0 || len(p.air) > 0 || p.winglets != nil {
		return "请先结束任务航行或收回中队"
	}
	if p.Engine.Cool > now {
		return "跳跃仍在冷却中"
	}
	for _, f := range z.posts {
		if f.protect > 0 && distance(&p.ship, &f.Entity) <= f.protect {
			return "牵滞场内无法跳跃"
		}
	}
	return ""
}
func (p *pilot) permitsRide(q *pilot, party []string) bool {
	return p != nil && q != nil && p != q && slices.Contains(party, q.ID) && slices.Contains(party, p.ID)
}

func (t *workTx) bridgePass(q *pilot, r *systemRun) (draft fleetService) {
	p := t.p
	if q == nil || q == p || r == nil || !q.permitsRide(p, t.party) || q.grid != t.z || q.Docked || q.veiled() || r.Left < 1 || r.Cold || r.Gate < 1 || q.systemAt(r.Slot) != product(r.ID) {
		draft.Reason = "该舰队通道已失效"
		return
	}
	a := product(r.ID)
	bit := 0
	if a.Role == "industryBridge" {
		bit = 1
	} else if a.Role != "bridge" {
		draft.Reason = "通道类型不匹配"
		return
	}
	draft.Route = r.Gate
	draft.Destination = realmName(r.System)
	draft.End = r.System
	if !p.canBoardFlag(bit) {
		draft.Reason = "此舰型不能通过该通道"
		return
	}
	if why := p.riderLimit(t.now); why != "" {
		draft.Reason = why
		return
	}
	if distance(&q.ship, &p.ship) > bridgeKM {
		draft.Reason = "请靠近到 2.5 km 内"
		return
	}
	x := t.h.Yards[r.Gate]
	own := *t
	own.p = q
	if !own.mayLocate(x) || x.Realm != r.System || q.systems.snare > 0 || q.systems.exhaust > 0 {
		draft.Reason = "信标离线或通道受阻"
		return
	}
	if t.z.world.sectors[x.Realm].population >= SectorLimit {
		draft.Reason = "目的地繁忙"
		return
	}
	ly := heliocentric(p.sector, x.Realm).length() / lightYearKM
	b := q.signalOptions(true)
	if ly > b.Span {
		draft.Reason = "超出当前引擎范围"
		return
	}
	draft.Fuel = q.cell(12)
	if draft.Fuel < saltStart || draft.Fuel >= saltStart+4 {
		draft.Reason = "通道燃料类型无效"
		return
	}
	draft.Cost = max(1, int(math.Ceil(float64(p.launchMass())*a.factor("jumpPortalConsumptionMassFactor")*float64(b.Rates[draft.Fuel-saltStart])*ly)))
	if q.isotopes() < draft.Cost {
		draft.Reason = "通道方的燃料不足"
	}
	return
}
func (w *World) deployVia(q *pilot, x *stead, now, cool, wear int64) {
	q.Engine.Cool = now + cool
	q.Engine.Fatigue = now + wear
	q.convoyAccept = nil
	q.suspendSystems()
	w.shiftRealm(q, mouth{x.Realm, x.Way}, 5)
	pad := axis3{x.Pad[0], x.Pad[1], x.Pad[2]}
	end := q.position().add(pad)
	if !q.grid.inside(end.x, end.y, end.z) {
		end = pad.add(pad.direction().mul(-5))
	}
	q.ship.X, q.ship.Y, q.ship.Z = end.x, end.y, end.z
	q.clearSavedFix()
	q.grid.syncPost(x, now)
	q.guardJump(now)
	q.notice(fmt.Sprintf("已通过舰队通道 · 冷却 %d 秒", cool))
}
func (t *workTx) ride(c Command) string {
	p := t.p
	q := t.z.players[c.Target]
	if q == nil || q.systems == nil || c.Slot < 0 || c.Slot >= firstRig {
		return "通道已关闭"
	}
	r := &q.systems.slots[c.Slot]
	if r.Key != c.RunID || r.Gate != c.Trade || c.RunID <= 0 {
		return "通道轮次已更改"
	}
	v := t.bridgePass(q, r)
	if v.Reason != "" {
		return v.Reason
	}
	if c.Price != v.Cost {
		return "舰体质量或燃料用量已变，请重新确认"
	}
	x := t.h.Yards[v.Route]
	ly := heliocentric(p.sector, x.Realm).length() / lightYearKM
	cd, fatigue := jumpClocks(p.Engine.Fatigue-t.now, ly)
	q.consumeSalt(v.Cost)
	q.notice(fmt.Sprintf("%s 已通过通道，消耗 %s × %d", p.ship.Name, product(v.Fuel).Name, v.Cost))
	t.z.world.deployVia(p, x, t.now, cd, fatigue)
	return ""
}

// A fresh affirmative action on each passenger's connection is required.
// Pull no unconsenting fleet members through a conduit. A transfer,
// refit, timeout, docking or a lost fleet role invalidates the consent.
func (p *pilot) wantsRide(q *pilot, now int64) bool {
	a := p.convoyAccept
	return a != nil && q != nil && a.pilot == q.ID && a.hull == p.Active && a.host == q.Active && p.grid == q.grid && p.grid == a.from && now < a.until
}
func (t *workTx) eligibleRiders() (out []*pilot) {
	p := t.p
	bit, n := p.conduitSeat()
	if n == 0 {
		return nil
	}
	for _, q := range t.z.pilots {
		if !q.permitsRide(p, t.party) || !q.wantsRide(p, t.now) || !q.canBoardFlag(bit) || q.riderLimit(t.now) != "" || distance(&p.ship, &q.ship) > conduitKM {
			continue
		}
		out = append(out, q)
	}
	slices.SortFunc(out, func(l, r *pilot) int {
		if v := cmp.Compare(l.convoyAccept.until, r.convoyAccept.until); v != 0 {
			return v
		}
		return cmp.Compare(l.ID, r.ID)
	})
	return out[:min(n, len(out))]
}

// Bind the quoted names to this lead and this destination. A different
// group of the same size has the same fuel bill, but is a different order.
// This is only a version stamp. Eligibility still comes from live state.
func (t *workTx) riderStamp(id int64, riders []*pilot) int64 {
	h := sha256.New()
	fmt.Fprintf(h, "%d/%q/%d/%d", id, t.p.ID, t.p.Active, t.p.Equipment.Order)
	for _, q := range riders {
		fmt.Fprintf(h, "/%q/%d/%d/%d", q.ID, q.Active, q.Equipment.Order, q.convoyAccept.until)
	}
	return int64(binary.BigEndian.Uint64(h.Sum(nil))>>13) + 1
}
func (t *workTx) draftConduit(d signalLink, riders []*pilot) fleetService {
	n := len(riders)
	p := t.p
	_, limit := p.conduitSeat()
	v := fleetService{Ref: t.riderStamp(d.ID, riders), Route: d.ID, End: d.Sector, Destination: d.Place, Cost: max(1, int(math.Ceil(d.Range*float64(p.cell(10))*(1-.1*float64(p.subject(110)))))), Fuel: p.cell(12), Limit: limit, Ready: n}
	switch {
	case d.Reason != "":
		v.Reason = d.Reason
	case limit < 1:
		v.Reason = "该舰型不支持集群跳跃"
	case n < 1:
		v.Reason = "等待 10 km 内的舰队成员同意同行"
	case p.isotopes() < v.Cost:
		v.Reason = "引擎燃料不足"
	case t.z.world.sectors[d.Sector].population+n+1 > SectorLimit:
		v.Reason = "目的地没有足够的舰队席位"
	}
	return v
}
func (t *workTx) groupRide(c Command) string {
	p, z := t.p, t.z
	if c.Mode == "cancel" {
		p.convoyAccept = nil
		p.notice("已撤销同行许可")
		return ""
	}
	if why := p.riderLimit(t.now); why != "" {
		return why
	}
	if c.Mode == "accept" {
		q := z.players[c.Target]
		if !p.permitsRide(q, t.party) || !z.scannable(p, &q.ship) || distance(&q.ship, &p.ship) > conduitKM {
			return "请靠近同舰队的引导舰至 10 km 内"
		}
		bit, n := q.conduitSeat()
		if n == 0 || !p.canBoardFlag(bit) {
			return "当前舰型不能随该引导舰跳跃"
		}
		p.convoyAccept = &groupConsent{pilot: q.ID, hull: p.Active, host: q.Active, from: z, until: t.now + 60}
		q.notice(p.ship.Name + " 已确认同行，许可有效 60 秒")
		p.notice("已同意随 " + q.ship.Name + " 集群跳跃 · 60 秒内可撤销")
		return ""
	}
	if c.Mode != "lead" {
		return "请指定同行方式"
	}
	x := t.h.Yards[c.Trade]
	if !t.mayLocate(x) {
		return "引导信标已失效"
	}
	b := p.signalOptions(true)
	d := t.signalRoute(x, b)
	riders := t.eligibleRiders()
	v := t.draftConduit(d, riders)
	if v.Reason != "" {
		return v.Reason
	}
	if v.Cost != c.Price || len(riders) != c.Pulse || c.Ref != v.Ref {
		return "燃料或同行人员已变化，请刷新并核对"
	}
	// All riders, the route, aggregate sector capacity, fuel and battery
	// were checked under the same world + ledger transaction.
	p.consumeSalt(v.Cost)
	p.Energy -= b.Charge
	for _, q := range riders {
		cd, wear := jumpClocks(q.Engine.Fatigue-t.now, d.Range)
		z.world.deployVia(q, x, t.now, cd, wear)
	}
	z.world.deployVia(p, x, t.now, d.Delay, d.Wear)
	return ""
}
func (t *workTx) fleetList() []byte {
	p, z := t.p, t.z
	d := fleetDesk{Type: "fleetServices", System: z.info.ID, Orbit: z.info.Orbit, Hull: p.Active, At: t.now, Fuel: p.cell(12), Available: p.isotopes()}
	t.listBays(&d)
	if jumpHull(p.Active) {
		d.Destinations = t.listBeacons()
	}
	if _, n := p.conduitSeat(); n > 0 {
		riders := t.eligibleRiders()
		for _, q := range riders {
			d.Active = append(d.Active, q.ship.Name)
		}
		for _, link := range d.Destinations.Routes {
			d.Conduits = append(d.Conduits, t.draftConduit(link, riders))
		}
	}
	for _, key := range t.party {
		q := z.world.registry[key]
		if !p.permitsRide(q, t.party) || q.Docked || q.veiled() || q.crossing() || q.Action == "slip" || q.Hull <= 0 {
			continue
		}
		near := q.grid == z
		base := fleetService{Pilot: q.ID, Name: q.ship.Name, Hull: q.Active, System: q.sector, Near: near}
		if near {
			base.Range = int(math.Round(distance(&p.ship, &q.ship) * 1000))
			if bit, n := q.conduitSeat(); n > 0 && p.canBoardFlag(bit) {
				v := base
				v.Limit = n
				if p.wantsRide(q, t.now) {
					v.Permitted = p.convoyAccept.until
				}
				if base.Range > 10000 {
					v.Reason = "距离须在 10 km 内"
				} else if v.Permitted == 0 {
					v.Reason = p.riderLimit(t.now)
				}
				d.Options = append(d.Options, v)
			}
		}
		if q.systems == nil {
			continue
		}
		for i := range q.systems.slots {
			r := &q.systems.slots[i]
			if r.Left == 0 || r.Cold {
				continue
			}
			v := base
			a := product(r.ID)
			switch {
			case a.Role == "cloneLine":
				v.Capacity = q.cell(11)
				v.Limit = len(q.Vats[q.Active])
				v.Ready = q.mobileSeat(p)
				if !near && v.Ready == 0 {
					continue
				}
			case !near:
				continue
			case a.Role == "bridge" || a.Role == "industryBridge":
				offer := t.bridgePass(q, r)
				v.Route, v.End, v.Destination = offer.Route, offer.End, offer.Destination
				v.Fuel, v.Cost, v.Reason = offer.Fuel, offer.Cost, offer.Reason
			case a.Branch == "millHead":
				if q.running("core") == nil {
					continue
				}
				v.Range = pressMetres(p, q)
				v.Limit = q.millReach(a)
			default:
				continue
			}
			v.Unit, v.Key, v.Slot, v.Seconds = r.ID, r.Key, i, (r.Left*TickMS+999)/1000
			d.Options = append(d.Options, v)
		}
	}
	if x := p.Vats[p.Active]; x != nil {
		for id := range x {
			d.Seats = append(d.Seats, id)
		}
		slices.Sort(d.Seats)
	}
	msg, _ := json.Marshal(d)
	return msg
}

// World.Command takes the exclusive world lock for these operations,
// then source grid, then ledger. A successful handover is visible on
// exactly one grid. No cross-sector mutation is attempted by tick workers.
func (z *sector) orderTransit(p *pilot, c Command, now int64) []byte {
	if c.Op == "bayUse" || c.Op == "bayOpen" {
		if c.Origin != z.info.ID+1 || c.Item != z.info.Orbit || c.Value != p.Active {
			p.notice("舰体或航区已变更")
			return nil
		}
		if issue := z.orderBay(p, c, now); issue != "" {
			p.notice(issue)
		}
		return nil
	}
	h := &z.world.hub
	h.Lock()
	defer h.Unlock()
	tx := workTx{party: c.Party, p: p, z: z, h: h, now: now}
	if c.Op == "fleetServices" {
		return tx.fleetList()
	}
	if c.Origin != z.info.ID+1 || c.Item != z.info.Orbit || c.Value != p.Active {
		p.notice("舰体或航区已更新，请重选服务")
		return nil
	}
	issue := ""
	switch c.Op {
	case "bridgeRide":
		issue = tx.ride(c)
	case "commandJump":
		issue = tx.groupRide(c)
	case "systemClone":
		issue = tx.jumpToBay(c)
	case "compress":
		issue = tx.runPress(c)
	}
	if issue != "" {
		p.notice(issue)
	}
	return nil
}
