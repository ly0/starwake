package sim

import (
	"fmt"
	"maps"
	"slices"
)

// Cargo on Self remains the original star sand counter for v1 clients. Items
// holds other commodities. Freight includes sealed courier consignments too.
type inventory [goodsCount]int
type loadout [sockets]int

type courseWork struct {
	Skill int   `json:"skill"`
	Rank  int   `json:"rank"`
	Start int64 `json:"start"`
	End   int64 `json:"end"`
	Cost  int   `json:"cost"`
}
type industryJob struct {
	Physical bool  `json:"physical,omitempty"`
	ID       int64 `json:"id"`
	Recipe   int   `json:"recipe"`
	Count    int   `json:"count"`
	Dock     int   `json:"dock"`
	Start    int64 `json:"start"`
	End      int64 `json:"end"`
	Ready    bool  `json:"ready"`
}
type entry struct {
	At      int64  `json:"at"`
	Sector  int    `json:"sector"`
	Label   string `json:"label"`
	Delta   int    `json:"delta"`
	Balance int    `json:"balance"`
}
type record struct {
	Harvested  int `json:"harvested,omitempty"`
	Convoys    int `json:"convoys,omitempty"`
	Shipments  int `json:"shipments,omitempty"`
	Mined      int `json:"mined"`
	Defeats    int `json:"defeats"`
	Sorties    int `json:"sorties"`
	Losses     int `json:"losses"`
	Battles    int `json:"battles"`
	Scans      int `json:"scans"`
	Recoveries int `json:"recoveries"`
	Salvages   int `json:"salvages"`
	Jumps      int `json:"jumps"`
	Sold       int `json:"sold"`
	Produced   int `json:"produced"`
	Couriers   int `json:"couriers"`
	Assists    int `json:"assists"`
}
type assignment struct {
	Ports    *courierPorts `json:"ports,omitempty"`
	Event    string        `json:"event"`
	Agent    int           `json:"agent"`
	Origin   int           `json:"origin"`
	Dest     int           `json:"dest"`
	Units    int           `json:"units"`
	Cost     int           `json:"cost"`
	Required int           `json:"required"`
	Count    int           `json:"count"`
	Pay      int           `json:"pay"`
	Until    int64         `json:"until"`
}

type career struct {
	Prisms        prismPack                `json:"prisms,omitempty"`
	Recon         reconArchive             `json:"recon,omitempty"`
	ServiceLog    operationLog             `json:"serviceLog,omitzero"`
	Magazines     map[int]gunDeck          `json:"magazines,omitempty"`
	Cutters       map[int]cuttingTray      `json:"cutters,omitempty"`
	Vats          map[int]map[string]int64 `json:"vats,omitempty"`
	Escape        *escapeReport            `json:"escape,omitempty"`
	PodDeaths     int                      `json:"podDeaths,omitempty"`
	NoStarter     bool                     `json:"noStarter,omitempty"`
	LastShip      int                      `json:"lastShip,omitempty"`
	TransferUntil int64                    `json:"transferUntil,omitempty"`
	Fleet         shipRoster               `json:"fleet,omitzero"`
	Decks         map[int]*shipDeck        `json:"decks,omitempty"`
	Lockers       []retainedHull           `json:"lockers,omitempty"`
	ReleaseSilo   int64                    `json:"releaseSilo,omitempty"`
	RelayKey      fieldAccess              `json:"relayKey,omitzero"`
	Engine        jumpReserve              `json:"engine,omitzero"`
	Truss         stockpile                `json:"truss,omitempty"`
	Bay           craftBay                 `json:"bay,omitzero"`
	Passbook      []soundingNote           `json:"passbook,omitempty"`
	Polar         []polarRecord            `json:"polar,omitempty"`
	Readings      []fixRecord              `json:"readings,omitempty"`
	Load          stockpile                `json:"load,omitempty"`
	Institute     *faculty                 `json:"institute,omitempty"`
	Registry      *register                `json:"registry,omitempty"`
	Quays         [hullCount]int64         `json:"quays,omitzero"`  // Persistent facility identities, independent of reusable map coordinates.
	Berths        [hullCount]int           `json:"berths,omitzero"` // Parked hulls use station+1. A zero slot is active or unassigned on a legacy save.
	Crates        parcelHold               `json:"crates,omitzero"`
	Equipment     equipmentStore           `json:"equipment,omitzero"`
	Designs       []shipDesign             `json:"designs,omitempty"`
	NextDesign    int64                    `json:"nextDesign,omitempty"`
	Rescue        rescueLog                `json:"rescue,omitzero"`
	Relay         relayPlan                `json:"relay,omitzero"`
	Relays        []uint32                 `json:"relays,omitempty"`
	Travel        *travelBook              `json:"travel,omitempty"`
	LightsBook    harbourBook              `json:"lightsBook,omitzero"`
	Times         map[int]raceTime         `json:"times,omitempty"`
	Exposure      openPlate                `json:"exposure,omitzero"`
	Plates        []plate                  `json:"plates,omitempty"`
	Charts        []uint32                 `json:"charts,omitempty"`
	SolarReady    int64                    `json:"solarReady,omitempty"`
	Paints        [hullCount]uint8         `json:"paints,omitzero"`
	Accord        accord                   `json:"accord,omitzero"`
	Outposts      []installation           `json:"outposts,omitempty"`
	Owned         int                      `json:"owned"`
	Active        int                      `json:"active"`
	Devices       int                      `json:"devices"`
	Installed     [hullCount]loadout       `json:"installed"`
	Ranks         [skillCount]int          `json:"ranks"`
	Books         skillLibrary             `json:"books,omitzero"`
	Study         []courseWork             `json:"study,omitempty"`
	Packets       []consignment            `json:"packets,omitempty"`
	Jobs          []industryJob            `json:"jobs,omitempty"`
	Serial        int64                    `json:"serial"`
	Items         inventory                `json:"items"`
	Journal       []entry                  `json:"journal,omitempty"`
	Chapter       int                      `json:"chapter"`
	Achieved      int                      `json:"achieved"`
	Standing      int                      `json:"standing"`
	History       record                   `json:"history"`
	Task          assignment               `json:"task"`
	Emblem        int                      `json:"emblem"`
	Title         int                      `json:"title"`
	Reserve       int                      `json:"reserve"`
	Insured       bool                     `json:"insured"`
	Reuse         [4]int                   `json:"reuse"`
	Markers       []bookmark               `json:"markers,omitempty"`
}

type bookmark struct {
	Orbit int     `json:"orbit,omitempty"`
	ID    int     `json:"id"`
	Name  string  `json:"name"`
	X     float64 `json:"x"`
	Y     float64 `json:"y"`
	Z     float64 `json:"z,omitempty"`
}

type telemetry struct {
	Equipment *fittedData `json:"equipment,omitempty"`
	Receiver  receiver    `json:"receiver"`
	Drive     handling    `json:"drive"`
	Draw      int         `json:"draw"`
	Output    int         `json:"output"`
	Damage    int         `json:"damage"`
	Mine      int         `json:"mine"`
	Scan      int         `json:"scan"`
	Repair    int         `json:"repair"`
	Energy    int         `json:"energy"`
	Link      int         `json:"link"`
	Abilities int         `json:"abilities"`
}

const (
	journalLimit  = 60
	skillLimit    = 150
	jobLimit      = 3
	bookmarkLimit = 32
)

func (p *pilot) copyCareer() *career {
	if p.Revision == 0 {
		return nil
	}
	c := p.career
	p.preserveAir(&c)
	c.Prisms = slices.Clone(c.Prisms)
	c.Lockers = slices.Clone(c.Lockers) // Immutable sealed frames have immutable wing lists.
	c.Passbook = slices.Clone(c.Passbook)
	c.Polar = slices.Clone(c.Polar)
	c.Readings = slices.Clone(c.Readings)
	c.Load = c.Load.copy()
	c.Truss = c.Truss.copy()
	c.Decks = maps.Clone(c.Decks)
	c.Institute = c.Institute.copy()
	if c.Registry != nil {
		r := *c.Registry
		c.Registry = &r
	}
	c.Times = maps.Clone(c.Times)
	c.Designs = slices.Clone(c.Designs)
	c.Packets = slices.Clone(c.Packets)
	c.Jobs = slices.Clone(c.Jobs)
	c.Study = slices.Clone(c.Study)
	c.Books.Depots = maps.Clone(c.Books.Depots)
	// Stored plan contents are immutable. The enclosing list can be edited.
	c.Books.Plans = slices.Clone(c.Books.Plans)
	// Journals are append-only until full. A snapshot shares its current
	// prefix. The only destructive operation (dropping the oldest entry)
	// detaches below, even if more than one snapshot is being encoded.
	if len(c.Journal) > 0 {
		p.journalFrozen = true
	}
	c.Charts = slices.Clone(c.Charts)
	c.Relays = slices.Clone(c.Relays)
	c.Plates = slices.Clone(c.Plates)
	c.Markers = slices.Clone(c.Markers)
	c.Recon = slices.Clone(c.Recon) // Each completed observation is immutable.
	c.Outposts = slices.Clone(c.Outposts)
	return &c
}

func (c *career) owns(i int) bool {
	if i < 0 || i >= hullCount {
		return false
	}
	if i < legacyShips {
		if i == 0 {
			return !c.NoStarter
		}
		return c.Owned&(1<<i) != 0
	}
	k := i - legacyShips
	return c.Fleet[k/32]&(1<<(k%32)) != 0
}
func (c *career) has(i int) bool {
	return i == 0 || (i > 0 && i < moduleCount && c.Devices&(1<<i) != 0)
}
func (c *career) loadoutPower(class int, slots loadout) (int, bool) {
	if !c.owns(class) {
		return 0, false
	}
	mask, draw := 0, 0
	for i, v := range slots {
		if v == 0 {
			continue
		}
		if i >= codex.Hulls[class].Sockets || !c.has(v) || mask&(1<<v) != 0 {
			return 0, false
		}
		mask |= 1 << v
		draw += codex.Modules[v].Power
	}
	return draw, draw <= codex.Hulls[class].Power+c.Ranks[9]*7
}

func (c *career) valid() bool {
	if !c.validPrisms() || !c.Recon.valid() || !c.ServiceLog.valid() {
		return false
	}
	if !c.Escape.valid() || c.PodDeaths < 0 || c.PodDeaths > maxBalance || c.NoStarter && c.Owned&1 != 0 || c.LastShip < 0 || c.LastShip > hullCount || c.TransferUntil < 0 || c.TransferUntil > 1<<52 || c.Active != capsuleClass && c.LastShip != 0 {
		return false
	}
	if c.ReleaseSilo < 0 || c.ReleaseSilo >= 1<<44 || !c.validVats() || !c.RelayKey.valid() || !c.validJumps() || !c.validTruss() || !c.validDecks() || !c.Bay.valid(c) || !c.validNotebook() || !checkReadings(c.Readings, c.Polar) || !c.Registry.valid() || !c.Load.valid(maxDeposit) || c.Load.space() > maxDeposit || !c.Institute.valid() {
		return false
	}
	if !c.validParcels() || !c.validLibrary() || !c.LightsBook.valid() || !c.validDesigns() || !c.Rescue.valid() || !c.validRelays() || !c.Travel.valid() || !c.validRaces() || !c.validPackets() || !c.validCharts() || !c.validPlates() || !c.Accord.valid(c.Chapter) || !c.validPaint() || !c.validOutposts() || c.History.Harvested < 0 || c.History.Convoys < 0 {
		return false
	}
	if c.Owned < 0 || c.Owned >= 1<<legacyShips || !c.Fleet.valid() || c.Devices < 0 || c.Devices >= 1<<moduleCount || c.Active != capsuleClass && !c.owns(c.Active) ||
		c.Chapter < 0 || c.Chapter > len(codex.Campaign) || c.Achieved < 0 || c.Standing < 0 ||
		len(c.Journal) > journalLimit || len(c.Study) > skillLimit || len(c.Jobs) > jobLimit || c.Serial < 0 || c.Reserve < 0 || c.Reserve > maxBalance ||
		len(c.Markers) > bookmarkLimit || c.Emblem < 0 || c.Emblem >= 9 || c.Title < 0 || c.Title >= len(titles) {
		return false
	}
	for _, v := range c.Ranks {
		if v < 0 || v > skillCap {
			return false
		}
	}
	for i, v := range c.Installed {
		if v == (loadout{}) {
			continue
		}
		if _, ok := c.loadoutPower(i, v); !ok {
			return false
		}
	}
	for i, n := range c.Items {
		if n < 0 || n > 10000 || (i == ore && n != 0) {
			return false
		}
	}
	for _, cd := range c.Reuse {
		if cd < 0 || cd > 300 {
			return false
		}
	}
	ranks := c.Ranks
	var previous int64
	for _, s := range c.Study {
		if s.Skill < 0 || s.Skill >= skillCount || s.Start < previous || s.End <= s.Start || s.Cost < 0 || s.Cost > 1000000 {
			return false
		}
		ranks[s.Skill]++
		if s.Rank != ranks[s.Skill] || s.Rank > skillCap || s.Cost == 0 && (!c.injected(s.Skill) || missingSkill(s.Skill, ranks) != "") {
			return false
		}
		previous = s.End
	}
	for _, j := range c.Jobs {
		if j.Recipe < 0 || j.Recipe >= len(codex.Recipes) || j.Count < 1 || j.Count > 25 || j.Start < 0 || j.End <= j.Start ||
			j.Physical && codex.Recipes[j.Recipe].Kind != "module" && codex.Recipes[j.Recipe].Kind != "ship" || !validPort(j.Dock) || j.ID < 1 || j.ID > c.Serial {
			return false
		}
	}
	for _, m := range c.Markers {
		if !validPosition(m.ID, m.Orbit) || len(m.Name) > 96 || !fitsChart(m.ID, m.Orbit, m.X, m.Y, m.Z) {
			return false
		}
	}
	a := c.Task
	if !a.validEndpoints(c.Serial) {
		return false
	}
	if a.Event != "" && (a.Origin < 0 || a.Origin >= SectorCount || a.Dest < 0 || a.Dest >= SectorCount || a.Agent < 0 || a.Agent >= 9 ||
		a.Count < 0 || a.Required < 1 || a.Units < 0 || a.Units > 1000 || a.Pay < 0 || a.Pay > 1e6 || a.Cost < 0 || a.Cost > 1e6 || a.Until <= 0) {
		return false
	}
	return true
}
func (p *pilot) dirty() { p.Revision++; p.fresh = true }
func (p *pilot) write(now int64, label string, amount int) {
	if len(p.Journal) == journalLimit {
		if p.journalFrozen {
			journal := make([]entry, journalLimit-1, journalLimit)
			copy(journal, p.Journal[1:])
			p.Journal = journal
			p.journalFrozen = false
		} else {
			p.Journal = slices.Delete(p.Journal, 0, 1)
		}
	}
	p.Journal = append(p.Journal, entry{now, p.sector, label, amount, p.Credits})
	p.dirty()
}
func (p *pilot) balance(i int) int {
	if i == ore {
		return p.Cargo
	}
	return p.Items[i]
}
func (p *pilot) available(i int) int {
	if i == ore {
		return p.Cargo - p.ship.Units
	}
	return p.Items[i]
}
func (p *pilot) loaded() int { return p.Cargo + p.Freight }
func (p *pilot) room() int   { return p.Capacity - p.loaded() }

// Called only after whole-operation checks, including any ore reservation.
func (p *pilot) adjust(i, qty int) {
	if i == ore {
		p.Cargo += qty
	} else {
		p.Items[i] += qty
		p.Freight += qty
	}
	p.dirty()
}

func (p *pilot) capacityFor(fit int) int {
	if p.inCapsule() {
		return 0
	}
	if v, ok := parseEquipment(p.Equipment.Ships[p.Active]); ok {
		v.Core = fit
		return p.fittedNumbers(v).hold
	}
	return p.holdWith(p.Active, fit, p.Installed[p.Active])
}

func (p *pilot) holdWith(class, fit int, parts loadout) int {
	total := p.trainedHold(class) + (p.Level-1)*20 + fittings[fit].hold + 18*p.Ranks[1]
	for _, id := range parts {
		total += codex.Modules[id].Effects.Hold
	}
	return total
}

func (p *pilot) setStats() {
	p.changeSystemHull()
	p.resetTube()
	defer func() {
		if p.mind.mult("warp") != 1 {
			p.stats.Drive.Warp = p.flightSpec().Rate
		}
	}()
	if p.inCapsule() {
		p.capsuleStats()
		return
	}
	defer p.tideChanges()
	if len(p.mind) != 0 {
		defer p.applyNeuralStats()
	}
	p.Class, p.ship.Class = p.Active, p.Active
	// Use the physical extent for surface distances. Founding hulls retain
	// their published reference point, including saved race and gate times.
	p.ship.RimM = (codex.Hulls[p.Active].RadiusMM + 999) / 1000
	p.ship.Livery = int(p.Paints[p.Active])
	if v, ok := parseEquipment(p.Equipment.Ships[p.Active]); ok {
		p.setFittedStats(v)
		return
	}
	h := codex.Hulls[p.Class]
	r := p.Ranks
	p.Capacity = p.capacityFor(p.Fit)
	p.MaxSpeed = h.Speed + (p.Level-1)*100 + fittings[p.Fit].speed + 80*r[0]
	p.MaxHull = h.Armor + (p.Level-1)*20 + 15*r[3]
	p.MaxShield = h.Shield + (p.Level-1)*20 + fittings[p.Fit].shield + 14*r[2]
	p.AttackRange = h.Range + float64(r[5])*.5
	p.stats = telemetry{
		Output: h.Power + 7*r[9], Damage: h.Damage + 4*(p.Level-1) + fittings[p.Fit].attack + 2*r[4],
		Mine: h.Mine + (p.Level-1)/2 + fittings[p.Fit].mining + r[6], Scan: h.Scan,
		Repair: 35 + 4*r[3], Link: 42 + 5*r[10], Energy: 5,
	}
	for _, i := range p.Installed[p.Class] {
		if i == 0 {
			continue
		}
		m := codex.Modules[i]
		e := m.Effects
		p.stats.Draw += m.Power
		p.MaxHull += e.Armor
		p.MaxShield += e.Shield
		p.MaxSpeed += e.Speed
		p.AttackRange += e.Range
		p.stats.Damage += e.Damage
		p.stats.Mine += e.Mine
		p.stats.Scan += e.Scan
		p.stats.Repair += e.Repair
		p.stats.Link += e.Repair
		p.stats.Energy += e.Regen * 2
		if e.Ability > 0 {
			p.stats.Abilities |= 1 << e.Ability
		}
	}
	p.reachBase = p.AttackRange
	p.tuneReach()
	p.stats.Receiver = p.receiver()
	p.stats.Drive = p.handling(h)
	p.MaxSpeed = p.stats.Drive.Cruise
	if p.Class == 6 {
		p.stats.Abilities |= 1 << 3
		p.stats.Link += 20
	}
}

func (p *pilot) equip(c Command, now int64, premium int) {
	if !p.Docked {
		p.notice("在港内才能操作船坞")
		return
	}
	i := c.Item
	switch c.Op {
	case "purchase":
		if i <= 0 || i >= hullCount || p.owns(i) || p.building("ship", i) {
			p.notice("已拥有、在建或舰型无效")
			return
		}
		if why := p.purchaseBerth(i, now); why != "" {
			p.notice(why)
			return
		}
		if i == 7 {
			p.notice("焚星的核心只能通过工业台合成")
			return
		}
		h := codex.Hulls[i]
		if p.Credits < h.Price {
			p.notice("舰船采购资金不足")
			return
		}
		p.Credits -= h.Price
		p.deliverHull(i)
		p.progress("commission", 1)
		p.write(now, "采购 · "+h.Name, -h.Price)
		p.notice(h.Name + " 已交付至机库，可立即换乘")
	case "board":
		if !p.owns(i) || p.Class == i {
			p.notice("请选择机库内的其他舰船")
			return
		}
		if !p.here(i) {
			p.notice("舰船停在" + whereShip(p.Berths[i]-1) + "，请前往换乘")
			return
		}
		oldCore := p.Fit
		p.Active = i
		if v, ok := parseEquipment(p.Equipment.Ships[i]); ok {
			p.Fit = v.Core
		}
		if p.capacityFor(p.Fit) < p.loaded() {
			p.Active, p.Fit = p.Class, oldCore
			p.notice("目标舰船舱位不足，请先存入仓库")
			return
		}
		if p.Class == capsuleClass {
			p.vehicleHandover("board", now)
		}
		p.parkHull(p.Class, i)
		p.setStats()
		p.restore()
		p.dirty()
		p.notice("已换乘 " + codex.Hulls[i].Name)
		p.collectBerthCargo(0)
	case "device":
		if p.equipped(p.Active) {
			p.notice("请在装备市场按件采购")
			return
		}
		if i <= 0 || i >= moduleCount || p.has(i) || p.building("module", i) {
			p.notice("已有此设备授权或在生产中")
			return
		}
		m := codex.Modules[i]
		if m.Cost == 0 {
			p.notice("稀有设备需要自行生产")
			return
		}
		if p.Credits < m.Cost {
			p.notice("余额不足")
			return
		}
		p.Credits -= m.Cost
		p.Devices |= 1 << i
		p.write(now, "设备授权 · "+m.Name, -m.Cost)
		p.notice("已解锁 " + m.Name + "，请装入插槽")
	case "install":
		if p.equipped(p.Active) {
			p.notice("请在装配窗口选择对应槽位")
			return
		}
		if !p.has(i) || c.Slot < 0 || c.Slot >= codex.Hulls[p.Class].Sockets {
			p.notice("请先取得该设备并选中可用插槽")
			return
		}
		old := p.Installed[p.Class]
		next := old
		next[c.Slot] = i
		if _, ok := p.loadoutPower(p.Class, next); !ok {
			p.notice("功率不足或同舰安装了重复设备")
			return
		}
		p.Installed[p.Class] = next
		if p.capacityFor(p.Fit) < p.loaded() {
			p.Installed[p.Class] = old
			p.notice("拆除后舱位不足，请先卸货")
			return
		}
		p.setStats()
		p.restore()
		p.dirty()
		if i == 0 {
			p.notice("设备已卸下")
		} else {
			p.notice("已安装 " + codex.Modules[i].Name)
		}
	case "insurance":
		if c.Price > 0 && premium > c.Price {
			p.notice("互助基金已到期，请重新核对保费")
			p.dirty()
			return
		}
		if p.Insured || p.Credits < premium {
			p.notice("保单已生效或余额不足")
			return
		}
		p.Credits -= premium
		p.Insured = true
		p.write(now, "星海互助货运险", -premium)
		p.notice("本次航行保单已生效，持续至下次舰毁")
	}
}

// Short durations are presented relative to this UTC clock. Seconds are
// kept as int64 so a closed browser is never necessary to finish a job.
func (p *pilot) workDue() bool {
	return len(p.Bay.Units) != 0 || p.Institute.active() || len(p.production) != 0 || len(p.Outposts) != 0 || len(p.Study) != 0 || len(p.Jobs) != 0 || p.Task.Event != ""
}
func (p *pilot) advanceJobs(now int64) {
	p.bayClock(now)
	p.academicTime(now)
	p.advanceOutposts(now)
	p.productionNotices(now)
	for p.Books.Paused == 0 && len(p.Study) > 0 && p.Study[0].End <= now {
		s := p.Study[0]
		p.Study = slices.Delete(p.Study, 0, 1)
		p.Ranks[s.Skill] = s.Rank
		p.Books.Progress[s.Skill] = 0
		p.Books.Order++
		p.setStats()
		if p.Docked {
			p.restore()
		}
		p.notice(fmt.Sprintf("研习完成 · %s %d 级", codex.Skills[s.Skill].Name, s.Rank))
		p.dirty()
	}
	for i := range p.Jobs {
		j := &p.Jobs[i]
		if j.End <= now && !j.Ready {
			j.Ready = true
			p.dirty()
			p.notice(codex.Recipes[j.Recipe].name() + " 生产完成，请回原港取件")
		}
	}
	if p.Task.Event != "" && p.Task.Until <= now {
		p.Freight -= p.Task.Units
		p.Task = assignment{}
		p.write(now, "委托到期 · 已结清", 0)
		p.notice("时限委托已到期，未返还抵押")
	}
}
func (p *pilot) building(kind string, id int) bool {
	for _, job := range p.Jobs {
		r := codex.Recipes[job.Recipe]
		if !job.Physical && r.Kind == kind && r.Product == id {
			return true
		}
	}
	return false
}
func (p *pilot) produce(i, n int, now int64, shared bool, quoted int) {
	p.makeProduct(i, n, now, shared, quoted, false)
}
func (p *pilot) makeProduct(i, n int, now int64, shared bool, quoted int, pack bool) {
	if !p.Docked || i < 0 || i >= len(codex.Recipes) || n < 1 || n > 25 || len(p.Jobs)+p.productionLines() >= jobLimit {
		p.notice("请停靠后选择有效蓝图、批次及空余生产线")
		return
	}
	r := codex.Recipes[i]
	if r.Kind == "ship" {
		if constructionKeel(r.Product) {
			p.notice("请在船台图匣中核对材料并下单")
			return
		}
		if why := berthRule(r.Product, p.berth()); why != "" {
			p.notice(why)
			return
		}
	}
	if r.Kind == "ship" && r.Product == 7 && shelterAddress(p.berth()) {
		p.notice("沉舟海不提供旗舰生产服务")
		return
	}
	if pack && r.Kind != "ship" {
		p.notice("请重新选择舰船制造蓝图")
		return
	}
	physical := r.Kind == "module" && p.equipped(p.Active) || pack
	if r.Kind != "good" && !physical && (n != 1 || p.building(r.Kind, r.Product) || r.Kind == "ship" && p.owns(r.Product) || r.Kind == "module" && p.has(r.Product)) {
		p.notice("设备与舰船限生产一份，授权不可重复")
		return
	}
	scale := 100
	if shared {
		scale = 80
	}
	if p.specialty() == 2 && r.Kind == "good" {
		scale = scale * 80 / 100
	}
	if p.specialty() == 3 && r.Kind != "good" {
		scale = scale * 75 / 100
	}
	seconds := (r.Seconds*n*(100-7*p.Ranks[7])*scale + 9999) / 10000
	if quoted > 0 && seconds > quoted {
		p.notice("生产用时已更新，请再次核对")
		p.dirty()
		return
	}
	price := n * r.Cost
	if p.Credits < price {
		p.notice("加工费不足")
		return
	}
	for v, qty := range r.Inputs {
		if p.minedUnits(v) < qty*n {
			p.notice(codex.Goods[v].Name + " 可用数量不足")
			return
		}
	}
	for v, qty := range r.Inputs {
		p.takeInputs(v, qty*n)
	}
	p.Credits -= price
	p.Serial++

	p.Jobs = append(p.Jobs, industryJob{physical, p.Serial, i, n, p.berth(), now, now + int64(seconds), false})
	p.write(now, "工业台 · "+r.name(), -price)
	p.notice(fmt.Sprintf("%s 已排产，预计 %d 秒完成", r.name(), seconds))
}
func (p *pilot) collect(id int64, now int64) {
	for i, j := range p.Jobs {
		if j.ID != id {
			continue
		}
		if !p.Docked || p.berth() != j.Dock {
			p.notice("请返回下单的空间站")
			return
		}
		if !j.Ready || now < j.End {
			p.notice("生产尚未完成")
			return
		}
		r := codex.Recipes[j.Recipe]
		qty := j.Count * r.Units
		switch r.Kind {
		case "ship":
			if j.Physical || p.owns(r.Product) {
				if !p.deliverHullStock(r.Product, qty, now) {
					p.notice("本港包装舰船仓库已满")
					return
				}
			} else {
				p.deliverHull(r.Product)
				p.progress("commission", 1)
			}
		case "module":
			if j.Physical {
				if !p.deliverParts(r.Product, qty, now) {
					p.notice("本港装备机库已满")
					return
				}
			} else {
				p.Devices |= 1 << r.Product
			}
		case "good":
			if p.room() < qty {
				p.notice("货舱不足，请先卸货")
				return
			}
			p.adjust(r.Product, qty)
		}
		p.Jobs = slices.Delete(p.Jobs, i, i+1)
		p.progress("forge", j.Count)
		p.write(now, fmt.Sprintf("交付 · %s × %d", r.name(), qty), 0)
		if j.Physical && r.Kind == "ship" {
			p.notice(fmt.Sprintf("%s × %d 已打包入库，按 B 查看舰船市场", r.name(), qty))
		} else {
			p.notice("已接收 " + r.name())
		}
		return
	}
	p.notice("订单已结清或不存在")
}
