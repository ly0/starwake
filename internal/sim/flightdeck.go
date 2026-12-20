package sim

import (
	"encoding/json"
	"fmt"
	"math"
	"slices"
)

type craftBay struct {
	Sequence int       `json:"seq"`
	Units    []airUnit `json:"units,omitempty"`
}
type airUnit struct {
	Spent  int     `json:"spent,omitempty"`
	Engine int64   `json:"engine,omitempty"`
	Relay  int64   `json:"relay,omitempty"`
	Serial int     `json:"serial"`
	Model  int     `json:"model"`
	Ship   int     `json:"ship"`
	Count  int     `json:"count"`
	Wing   int     `json:"wing,omitempty"`
	Wear   float64 `json:"wear,omitempty"`   // fraction of one raw hit point
	Lost   int     `json:"damage,omitempty"` // non-regenerating, on the lead member
	Shield int     `json:"shield"`
	Rest   int64   `json:"rest,omitempty"`
	Moor   *stray  `json:"moor,omitempty"`
}
type stray struct {
	System int        `json:"system"`
	Orbit  int        `json:"orbit"`
	Until  int64      `json:"until"`
	Point  [3]float64 `json:"point"`
}
type sortie struct {
	flightID       int64
	destination    axis3
	chargeFraction float64
	departure      axis3
	departureTicks int
	berth          axis3
	recovery       *recoveryLeg
	returnAlign    bool
	post           int64
	tube           int
	lastLeap       uint64
	align          axis3
	shifting       bool
	effectAt       uint64
	npc
	mode      string
	mark      *Entity
	agreement string
	haul      int
	amount    int
	attempts  uint32
	boost     uint64
	next      uint64
}
type hangarSpec struct {
	Posts     [4]int  `json:"posts"`
	Classes   [3]int  `json:"classes"`
	Ordinary  int     `json:"room"`
	Band      float64 `json:"band"`
	Utility   int     `json:"utility"`
	Capital   int     `json:"capital"`
	Tubes     int     `json:"tubes"`
	Structure int     `json:"structure"`
	Reserve   int     `json:"reserve"`
	Control   int     `json:"control"`
	Reach     int     `json:"reach"`
}
type yardTally struct {
	Posts     [4]int  `json:"posts"`
	Classes   [3]int  `json:"classes"`
	Room      int     `json:"room"`
	Utility   int     `json:"utility"`
	Capital   int     `json:"capital"`
	Structure int     `json:"structure"`
	Air       int     `json:"air"`
	Band      float64 `json:"band"`
	Tubes     int     `json:"tubes"`
}

func hangarAt(i int, fit string) hangarSpec {
	if i == capsuleClass {
		return hangarSpec{}
	}
	f := codex.Frames[i]
	h := codex.Hulls[i]
	bay := hangarSpec{Ordinary: f.Bay, Band: float64(f.Bandwidth), Capital: h.FighterBay, Tubes: h.Tubes, Classes: h.FighterTypes}
	switch i {
	case 2:
		bay.Utility = 5500
		bay.Band = 125
	case 6:
		bay.Ordinary = 125
		bay.Band = 75
	case 7:
		bay.Ordinary = 250
		bay.Band = 125
		bay.Capital = 72000
		bay.Tubes = 3
		bay.Classes = [3]int{3, 3, 3}
	}
	// Citadel wings are held in transit cradles and require an authorized
	// station controller before launch. They cannot be launched by a hull.
	bay.Structure = 96000
	if v, ok := parseEquipment(fit); ok && v.Slots[droneSlot] != 0 {
		bay.Reserve = 15
	}
	return bay
}
func (p *pilot) hangarLimits() hangarSpec {
	if p.inCapsule() {
		return hangarSpec{}
	}
	b := hangarAt(p.Active, p.Equipment.Ships[p.Active])
	if a := p.Equipment.Instruments[p.Active].nullifier(); a != nil {
		b.Band *= screenStat(p.Active, a, "dronePenalty")
	}
	if p.grid != nil && p.grid.canProject(p) {
		b.Posts = p.grid.defenseSlots
	}
	b.Control = min(5, p.subject(12))
	b.Reach = 20 + 5*p.subject(51) + 3*p.subject(0)
	b.Reach = adjusted(b.Reach, p.mind.mult("wingReach"))
	return b
}
func (u airUnit) hitpoints() int {
	v := product(u.Model)
	return max(1, v.n("hp")+v.n("armor"))
}
func (u airUnit) body() int      { return u.hitpoints()*u.Count - u.Lost }
func (u airUnit) shieldMax() int { return product(u.Model).n("shield") * u.Count }
func (s *yardTally) include(v *article, n, hull int, live bool) {
	capacity := ((v.Volume + 999) / 1000) * n
	switch {
	case v.Branch == "fighter":
		if v.n("bay") == 1 {
			s.Structure += capacity
		} else {
			s.Capital += capacity
		}
		if live {
			s.useTube(v)
		}
	case hull == 2 && v.Branch == "harvest":
		s.Utility += capacity
	default:
		s.Room += capacity
	}
	if live && v.Branch != "fighter" {
		s.Band += float64(v.n("bw") * n)
		s.Air += n
	}
}
func (s yardTally) fits(b hangarSpec) bool {
	return s.Room+b.Reserve <= b.Ordinary && s.Utility <= b.Utility && s.Capital <= b.Capital && s.Structure <= b.Structure
}
func (p *pilot) bayUsage(hull int) yardTally {
	var r yardTally
	for _, u := range p.Bay.Units {
		if u.Ship == hull {
			r.include(product(u.Model), u.Count, hull, p.air[u.Serial] != nil)
		}
	}
	return r
}
func (b craftBay) valid(c *career) bool {
	if b.Sequence < 0 || b.Sequence > 1<<30 || len(b.Units) > 288 {
		return false
	}
	var loads [hullCount]yardTally
	last := 0
	for _, u := range b.Units {
		v := product(u.Model)
		if u.Spent < 0 || u.Spent > ratesOf(u.Model).stock {
			return false
		}
		if u.Serial <= last || u.Serial > b.Sequence || u.Ship < 0 || u.Ship >= hullCount || !c.owns(u.Ship) || v == nil || v.Group != "drone" || u.Count < 1 || u.Count > max(1, v.n("count")) || u.Wing < 0 || u.Wing > 8 || !(u.Wear >= 0 && u.Wear < 1) || u.Lost < 0 || u.Lost >= u.hitpoints() || u.Shield < 0 || u.Shield > u.shieldMax() || u.Rest < 0 || u.Rest > 1<<52 || u.Engine < 0 || u.Engine > 1<<52 || u.Relay < 0 || u.Relay > 1<<52 || (u.Relay > 0 || u.Engine > 0) && v.Branch != "fighter" {
			return false
		}
		last = u.Serial
		if k := u.Moor; k != nil && (!validSector(k.System) || !validPosition(k.System, k.Orbit) || k.Until <= 0 || k.Until > 1<<52 || !fitsChart(k.System, k.Orbit, k.Point[0], k.Point[1], k.Point[2])) {
			return false
		}
		loads[u.Ship].include(v, u.Count, u.Ship, false)
	}
	for i, val := range loads {
		if !val.fits(hangarAt(i, c.Equipment.Ships[i])) {
			return false
		}
	}
	return true
}
func (p *pilot) unit(serial int) *airUnit {
	i := slices.IndexFunc(p.Bay.Units, func(a airUnit) bool { return a.Serial == serial })
	if i < 0 {
		return nil
	}
	return &p.Bay.Units[i]
}
func (p *pilot) ditchCraft(serial int) {
	p.Bay.Units = slices.DeleteFunc(p.Bay.Units, func(x airUnit) bool { return x.Serial == serial })
	delete(p.air, serial)
	p.dirty()
}
func (p *pilot) unrigWings(hull int) {
	for _, u := range p.Bay.Units {
		if u.Ship == hull {
			if x := p.air[u.Serial]; x != nil {
				delete(p.grid.objects, x.ID)
				delete(p.air, u.Serial)
			}
		}
	}
	p.Bay.Units = slices.DeleteFunc(p.Bay.Units, func(x airUnit) bool { return x.Ship == hull })
	p.dirty()
}
func (t *workTx) bayPlan() string {
	r, p, v, q := t.req, t.p, t.item, t.q
	bay := p.hangarLimits()
	field := t.local < 0
	if field && r.Action == "bayRepair" {
		return "请回空间站维修机体"
	}
	if field && (r.Action == "bayIn" || r.Action == "bayFill") && r.Mode != "cargo" {
		return "现场仅能从随舰货舱调入机体"
	}
	switch r.Action {
	case "bayIn":
		if v == nil || v.Group != "drone" || r.Count < 1 || r.Count > 50 || r.Slot < 0 || r.Slot > 8 {
			return "请选择无人机、数量和编组"
		}
		n, unit := r.Count, 1
		if v.Branch == "fighter" {
			unit = n
			if n > v.n("count") {
				return "超过单个中队的满编数量"
			}
			n = 1
		}
		if len(p.Bay.Units)+n > 288 || p.Bay.Sequence > 1<<30-n {
			return "编组名册已满"
		}
		space := p.bayUsage(p.Active)
		space.include(v, r.Count, p.Active, false)
		if !space.fits(bay) {
			return "专用机库或无人机舱容积不足"
		}
		if r.Mode == "cargo" {
			q.Cargo = stockpile{v.ID: -r.Count}
		} else {
			q.Changes = stockpile{v.ID: -r.Count}
		}
		q.Label = fmt.Sprintf("装入机库 · %s × %d", v.Name, r.Count)
		if !p.alliedType(v, r.Slot) {
			return "同一编组只能放入同类无人机"
		}
		q.Warning = p.unmet(v.Need)
		if v.n("bay") == 1 {
			q.Warning = "城防中队只能在获准操控的驻港建筑附近出动"
		}
		t.apply = func(_ *holding) {
			for range n {
				p.Bay.Sequence++
				a := airUnit{Serial: p.Bay.Sequence, Model: v.ID, Count: unit, Wing: r.Slot, Ship: p.Active}
				a.Shield = a.shieldMax()
				p.Bay.Units = append(p.Bay.Units, a)
			}
		}
	case "bayOut", "bayRepair", "bayGroup", "bayCut", "bayFill":
		u := p.unit(r.Node)
		if u == nil || u.Ship != p.Active || u.Model != t.view.Item || v == nil {
			return "机库内容已变更"
		}
		switch r.Action {
		case "bayFill":
			if v.Branch != "fighter" || u.Moor != nil || p.air[u.Serial] != nil || u.Rest > t.now || r.Count <= 0 || r.Count > v.n("count")-u.Count {
				return "请在整备结束后选择可补入中队的同型号机体"
			}
			space := p.bayUsage(p.Active)
			space.include(v, r.Count, p.Active, false)
			if !space.fits(bay) {
				return "机库容积不足"
			}
			if r.Mode == "cargo" {
				q.Cargo = stockpile{v.ID: -r.Count}
			} else {
				q.Changes = stockpile{v.ID: -r.Count}
			}
			q.Label = fmt.Sprintf("补充中队 · %s × %d", v.Name, r.Count)
			t.apply = func(_ *holding) { u.Count += r.Count; u.Shield += r.Count * v.n("shield") }
		case "bayGroup":
			if r.Slot < 0 || r.Slot > 8 || u.Wing == r.Slot {
				return "请选择其他编组"
			}
			if !p.alliedType(v, r.Slot) {
				return "同一编组只能放入同类无人机"
			}
			q.Label = "更改无人机编组"
			t.apply = func(_ *holding) { u.Wing = r.Slot }
		case "bayCut":
			if u.Moor == nil || p.air[u.Serial] != nil {
				return "只可放弃已失联的无人机"
			}
			q.Label = "注销失联机体"
			q.Warning = "无法撤销，失联机体无法再接回"
			t.apply = func(_ *holding) { p.ditchCraft(r.Node) }
		default:
			if u.Moor != nil || p.air[u.Serial] != nil || u.Rest > t.now || u.Engine > t.now || u.Relay > t.now {
				return "机体仍在外勤或整备中"
			}
			if r.Action == "bayRepair" {
				if u.Lost == 0 && u.Wear == 0 && u.Shield == u.shieldMax() {
					return "机体状态完好"
				}
				q.Label = "恢复机体与护盾"
				q.Charge = max(1, v.Price*u.Lost/max(1, u.hitpoints())/10)
				t.apply = func(_ *holding) { u.Lost = 0; u.Wear = 0; u.Shield = u.shieldMax() }
			} else {
				if u.Lost != 0 || u.Wear != 0 {
					return "请先修复机身损伤再重新包装"
				}
				if field {
					q.Label = "打包并移至随舰货舱"
					q.Cargo = stockpile{u.Model: u.Count}
				} else {
					q.Label = "打包并移至本站仓库"
					q.Changes = stockpile{u.Model: u.Count}
				}
				t.apply = func(_ *holding) { p.ditchCraft(r.Node) }
			}
		}
	default:
		return "未知机库事务"
	}
	return ""
}

type craftReading struct {
	Stock       int           `json:"stock,omitempty"`
	Rearm       int           `json:"rearm,omitempty"`
	DriveCycle  int           `json:"driveCycle,omitempty"`
	Blocked     string        `json:"blocked,omitempty"`
	Prepared    bool          `json:"prepared,omitempty"`
	FlightID    int64         `json:"flightId,omitempty"`
	Destination *[3]float64   `json:"destination,omitempty"`
	Remaining   float64       `json:"remaining,omitempty"`
	LaunchTicks int           `json:"launchTicks,omitempty"`
	ReturnTicks int           `json:"returnTicks,omitempty"`
	ReturnStage string        `json:"returnStage,omitempty"`
	Tube        int           `json:"tube,omitempty"`
	Platform    string        `json:"platform,omitempty"`
	Profile     sortieProfile `json:"profile"`
	RangePlan   airEnvelope   `json:"curve"`
	DriveLeft   int           `json:"driveLeft,omitempty"`
	Working     int           `json:"working,omitempty"`
	LinkGap     float64       `json:"linkGap,omitempty"`
	Apply       int           `json:"apply,omitempty"`
	CanCue      string        `json:"cueReason,omitempty"`
	airUnit
	Label   string  `json:"label"`
	Vessel  string  `json:"vessel,omitempty"`
	Order   string  `json:"order,omitempty"`
	Mark    string  `json:"target,omitempty"`
	Range   float64 `json:"gap"`
	Hull    int     `json:"body"`
	MaxHP   int     `json:"max"`
	Maximum int     `json:"maxShield"`
	Ready   string  `json:"ready,omitempty"`
	Cycle   int     `json:"cycle,omitempty"`
	Units   int     `json:"units,omitempty"`
	Burst   int     `json:"burst,omitempty"`
}
type wingStatus struct {
	Type    string         `json:"type"`
	Target  string         `json:"target,omitempty"`
	Mission string         `json:"mission,omitempty"`
	At      int64          `json:"at"`
	Allow   hangarSpec     `json:"allow"`
	Load    yardTally      `json:"load"`
	Crew    []craftReading `json:"crew"`
	Done    string         `json:"done,omitempty"`
	Problem string         `json:"problem,omitempty"`
	System  int            `json:"system"`
	Way     int            `json:"way"`
	Ship    int            `json:"ship"`
	Risk    string         `json:"risk,omitempty"`
}

func (p *pilot) airReport(now int64) wingStatus {
	z := p.grid
	q := wingStatus{Type: "wingStatus", At: now, Allow: p.hangarLimits(), Load: p.bayUsage(p.Active), Ship: p.Active, System: p.sector, Way: z.info.Orbit}
	queue := q.Load
	for _, u := range p.Bay.Units {
		if u.Ship != p.Active {
			continue
		}
		v := product(u.Model)
		x := craftReading{RangePlan: z.workCurve(p, v), airUnit: u, Label: v.Name, Hull: u.body(), MaxHP: u.hitpoints() * u.Count, Maximum: u.shieldMax(), Ready: p.unmet(v.Need)}
		if v.Branch == "fighter" {
			x.Prepared = queue.prepare(v, &u, q.Allow, p.air[u.Serial] != nil, x.Ready, now)
			spec := ratesOf(u.Model)
			x.Stock, x.Rearm, x.DriveCycle = spec.stock, spec.rearm, spec.drive
		}
		x.Profile = z.wingProfile(p, &u, v, x.RangePlan)
		if d := p.air[u.Serial]; d != nil {
			x.Vessel = d.ID
			x.Tube = d.tube
			x.Platform = z.airHost(p, d).ID
			x.Order = d.mode
			if d.tube > 0 {
				x.FlightID = d.flightID
				if d.mode == "vector" {
					end := d.destination
					x.Destination = &[3]float64{end.x, end.y, end.z}
					x.Remaining = end.sub(flightCenter(&d.Entity)).length()
				}
			}
			if d.mode == "circle" {
				x.LaunchTicks = d.departureTicks
			}
			if d.mode == "recall" && d.tube != 0 {
				x.ReturnStage = "approach"
				switch {
				case d.recovery != nil:
					x.ReturnStage = "slip"
					x.ReturnTicks = d.recovery.curve.Ticks - d.recovery.step
				case d.returnAlign || distance(&d.Entity, z.airHost(p, d)) > recoveryRange+1e-9:
					if z.inhibitedFlight(d) {
						x.ReturnStage = "blocked"
					} else {
						x.ReturnStage = "align"
					}
				}
			}
			x.Range = distance(&d.Entity, z.airHost(p, d))
			x.Mark = d.Target
			x.Cycle = d.cooldown
			x.Units = d.amount
			if d.boost > z.world.frame {
				x.DriveLeft = int(d.boost - z.world.frame)
			}
			if u.Engine > now {
				x.Burst = int((u.Engine - now) * 5)
			}
			if d.mark != nil && z.objects[d.mark.ID] == d.mark {
				x.LinkGap = distance(&d.Entity, d.mark)
				x.Apply = int(math.Round(100 * z.efficiency(d, d.mark, v, x.RangePlan)))
			}
			if d.effectAt > z.world.frame {
				x.Working = int(d.effectAt - z.world.frame)
			}
			if v.Branch == "fighter" {
				x.Blocked = d.blockedBy(z, d.mark)
				x.CanCue = z.canRelay(p, &u, d, v, now)
			}
			if d.next > z.world.frame {
				x.Burst = max(x.Burst, int(d.next-z.world.frame))
			}
		}
		q.Crew = append(q.Crew, x)
	}
	return q
}
func (z *sector) wingReply(p *pilot, c Command, now int64) []byte {
	var failure string
	if c.Mode != "" && c.Mode != "query" {
		switch {
		case c.Origin != p.sector+1 || c.Item != z.info.Orbit || c.Value != p.Active:
			failure = "舰船或航区已变更"
		case p.Docked || p.crossing() || p.Action == "slip" || p.Action == "spool":
			failure = "离港并完成当前航程后再操作"
		default:
			failure = z.orderCraft(p, c, now)
		}
	}
	q := p.airReport(now)
	q.Target, q.Mission = c.Target, c.Note
	if e := z.objects[c.Target]; e != nil {
		if c.Note == "assist" && z.fieldActor(e) != nil {
			q.Risk = ""
		} else if c.Note == "assist" && z.players[e.ID] != nil {
			q.Risk = z.assistanceRisk(p, z.players[e.ID], now)
		} else {
			q.Risk = z.liability(p, e, now)
		}
	}
	q.Problem = failure
	if failure != "" {
		p.notice(failure)
	} else {
		q.Done = c.Mode
	}
	data, _ := json.Marshal(q)
	return data
}
func (s *sortie) location(z *sector, now int64) *stray {
	return &stray{System: z.info.ID, Orbit: z.info.Orbit, Until: now + 2*3600, Point: [3]float64{z.clamp(s.X), z.clamp(s.Y), z.clamp(s.Z)}}
}
func (p *pilot) preserveAir(c *career) {
	c.Bay.Units = slices.Clone(p.Bay.Units)
	if len(p.air) > 0 {
		now := p.grid.world.now()
		for i := range c.Bay.Units {
			u := &c.Bay.Units[i]
			if d := p.air[u.Serial]; d != nil {
				u.Moor = d.location(p.grid, now)
			}
		}
	}
}
func (z *sector) standDown(p *pilot) {
	if len(p.air) == 0 {
		return
	}
	for no, d := range p.air {
		if u := p.unit(no); u != nil {
			if distance(&d.Entity, z.airHost(p, d)) <= 2.5 && d.amount == 0 {
				u.Moor = nil
				u.refuel(z.world.now())
			} else {
				u.Moor = d.location(z, z.world.now())
				p.notice(product(u.Model).Name + " 失去链路 · 两小时内可返回同一航区接回")
			}
		}
		delete(z.objects, d.ID)
	}
	p.air = nil
	p.dirty()
	z.fresh = true
}

// Launch rails for a capital hull and an operator's structure are separate
// resources. A light squad cannot occupy a heavy-only channel or vice versa.
func (x *stead) wingSlots() [4]int {
	v := x.model()
	return [4]int{v.n("tubes"), v.n("light"), v.n("support"), v.n("heavy")}
}
func (s *yardTally) useTube(v *article) {
	if v.n("bay") != 1 {
		s.Tubes++
		switch v.Role {
		case "light":
			s.Classes[0]++
		case "support":
			s.Classes[1]++
		case "heavy":
			s.Classes[2]++
		}
		return
	}
	s.Posts[0]++
	switch v.Role {
	case "light":
		s.Posts[1]++
	case "support":
		s.Posts[2]++
	case "heavy":
		s.Posts[3]++
	}
}
func (p *pilot) alliedType(a *article, slot int) bool {
	if slot == 0 {
		return true
	}
	for _, u := range p.Bay.Units {
		if u.Ship != p.Active || u.Wing != slot {
			continue
		}
		other := product(u.Model)
		if other.Branch != a.Branch || other.n("bay") != a.n("bay") {
			return false
		}
	}
	return true
}

func (u *airUnit) refuel(now int64) {
	if v := product(u.Model); v.Branch == "fighter" {
		// Repair the shields while the deck crew replenishes ammunition.
		u.Rest = now + int64(max(1, (v.n("refit")*u.Count+999)/1000, u.Spent*ratesOf(u.Model).rearm))
	}
}
func (p *pilot) bayClock(now int64) {
	for i := len(p.Bay.Units) - 1; i >= 0; i-- {
		u := &p.Bay.Units[i]
		if u.Engine > 0 && u.Engine <= now {
			u.Engine = 0
			p.dirty()
		}
		if u.Relay > 0 && u.Relay <= now {
			u.Relay = 0
			p.dirty()
		}
		if u.Moor != nil && u.Moor.Until <= now {
			p.notice(product(u.Model).Name + " · 失联超过两小时，已从名册移除")
			p.Bay.Units = slices.Delete(p.Bay.Units, i, i+1)
			p.dirty()
		} else if u.Rest != 0 && u.Rest <= now {
			u.Rest = 0
			u.Spent = 0
			u.Shield = u.shieldMax()
			p.dirty()
		}
	}
}
