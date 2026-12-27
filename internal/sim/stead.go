package sim

import (
	"fmt"
	"maps"
	"math"
	"slices"
	"unicode/utf8"
)

// Immutable after publication. The hub only replaces pointers. Snapshots can
// encode a busy shipyard concurrently with the next delivery or fuel tick.
const (
	anchorWeek  = 7 * 86400
	coldLimit   = 7 * 86400
	refineryDay = 86400
)

type stead struct {
	CarriedCPU  int                  `json:"carriedCPU,omitempty"`
	ArmorDatum  armorDatum           `json:"armorDatum,omitzero"`
	Hangar      *stationHangar       `json:"hangar,omitempty"`
	Bank        stationCell          `json:"bank,omitzero"`
	PrismLoads  map[string]int       `json:"prismLoads,omitempty"`
	Azimuth     int                  `json:"azimuth,omitempty"`
	Radio       radioService         `json:"radio,omitzero"`
	Drive       relayDrive           `json:"drive,omitzero"`
	Silo        siloClock            `json:"silo,omitzero"`
	InTrust     bool                 `json:"inTrust,omitempty"`
	Transport   *workforcePlan       `json:"transport,omitempty"`
	Profile     int64                `json:"profile,omitempty"`
	Pump        *lunarPump           `json:"pump,omitempty"`
	Lunar       *lunarOperation      `json:"lunar,omitempty"`
	Den         outpost              `json:"lease,omitzero"`
	Uses        int                  `json:"uses,omitempty"`
	Indoor      bool                 `json:"indoor,omitempty"`
	AutoLock    bool                 `json:"autoLock,omitempty"`
	Seals       stockpile            `json:"seals,omitempty"`
	Register    []bookEntry          `json:"register,omitempty"`
	Field       monitorSite          `json:"field,omitzero"`
	Connected   bool                 `json:"connected,omitempty"`
	Secured     int                  `json:"secured,omitempty"`
	Surplus     int                  `json:"surplus,omitempty"`
	Turn        int64                `json:"turn,omitempty"`
	Stalls      []floorOrder         `json:"stalls,omitempty"`
	ID          int64                `json:"id"`
	Rev         int                  `json:"rev"`
	Realm       int                  `json:"realm"`
	Way         int                  `json:"way"`
	Planet      int                  `json:"planet"`
	Pad         [3]float64           `json:"pad"`
	Item        int                  `json:"item"`
	Title       string               `json:"title"`
	Owner       string               `json:"owner"`
	Corporation int64                `json:"corp,omitempty"`
	Policy      string               `json:"policy"`
	Fee         int                  `json:"fee"`
	Guests      map[string]int       `json:"guests,omitempty"`
	Born        int64                `json:"born"`
	Finish      int64                `json:"finish"`
	Ready       int64                `json:"ready,omitempty"`
	Retirement  int64                `json:"retire,omitempty"`
	MaxAge      int64                `json:"decay,omitempty"`
	Kernel      int                  `json:"kernel,omitempty"`
	Parts       []hardpoint          `json:"parts,omitempty"`
	Fuel        int                  `json:"fuel"`
	FuelMix     fuelLedger           `json:"fuelMix,omitzero"`
	PaidTo      int64                `json:"paid,omitempty"`
	Cold        int64                `json:"cold,omitempty"`
	Locker      stockpile            `json:"locker,omitempty"`
	Vault       map[string]stockpile `json:"vault,omitempty"`
	Jobs        []factoryJob         `json:"jobs,omitempty"`
	Cultivation int64                `json:"cultivation,omitempty"`
	Picked      int64                `json:"picked,omitempty"`
	Bridge      int64                `json:"bridge,omitempty"`
	Shell       shellState           `json:"shell,omitzero"`
	Wounds      [3]int               `json:"wounds,omitzero"`
	Recover     int64                `json:"recover,omitempty"`
	Reinforced  int64                `json:"reinforced,omitempty"`
	Pulse       int64                `json:"pulse,omitempty"`
	Applied     int                  `json:"applied,omitempty"`
	Shift       defenseShift         `json:"hourChange,omitzero"`
	Timer       int                  `json:"timer"`
}
type hardpoint struct {
	Clip wallMagazine `json:"clip,omitzero"`
	// External shortages suspend demand without revoking the initial charge.
	// Arrears denotes a suspended upgrade that skipped the current hourly bill.
	Cut     string `json:"cut,omitempty"`
	Arrears bool   `json:"arrears,omitempty"`
	Item    int    `json:"item"`
	On      bool   `json:"on"`
	Done    int64  `json:"done,omitempty"`
}
type factoryJob struct {
	Blueprint int64  `json:"blueprint,omitempty"`
	Private   bool   `json:"private,omitempty"`
	ID        int64  `json:"id"`
	User      string `json:"user"`
	Product   int    `json:"product"`
	Units     int    `json:"units"`
	Service   string `json:"service"`
	Since     int64  `json:"since"`
	Until     int64  `json:"until"`
	Pause     int64  `json:"pause,omitempty"`
}

func (x *stead) clone() *stead {
	y := *x
	if x.Transport != nil {
		plan := *x.Transport
		plan.Peers = slices.Clone(plan.Peers)
		y.Transport = &plan
	}
	y.Hangar = x.Hangar.clone()
	y.Parts = slices.Clone(x.Parts)
	y.Lunar = x.Lunar.copy()
	y.Pump = x.Pump.copy()
	y.Guests = maps.Clone(x.Guests)
	y.PrismLoads = maps.Clone(x.PrismLoads)
	y.Stalls = slices.Clone(x.Stalls)
	y.Jobs = slices.Clone(x.Jobs)
	y.Locker = x.Locker.copy()
	y.Seals = x.Seals.copy()
	y.Register = slices.Clone(x.Register)
	if x.Vault != nil {
		y.Vault = make(map[string]stockpile, len(x.Vault))
		for id, v := range x.Vault {
			y.Vault[id] = v.copy()
		}
	}
	return &y
}
func (h *clearingHouse) publishYard(x *stead) {
	x.scaleShell()
	x.reconcileTrim()
	if h.Yards == nil {
		h.Yards = map[int64]*stead{}
	}
	if prev := h.Yards[x.ID]; x.Item == 5129 && (prev == nil || x.Retirement != prev.Retirement || x.Corporation != prev.Corporation || x.Finish != prev.Finish) {
		h.nextWatch = 0
	}
	x.Rev++
	if prev := h.Yards[x.ID]; prev != nil && (x.Corporation != prev.Corporation || x.InTrust != prev.InTrust) {
		h.detachClaims(prev)
	}
	h.nets.publish(h.Yards[x.ID], x)
	h.Yards[x.ID] = x
}
func (x *stead) model() *article { return product(x.Item) }
func (x *stead) mobile() bool    { return x.model().Branch == "mobile" }
func (x *stead) coreType() int   { return x.model().n("key") }
func (x *stead) fixed() bool     { return x.coreType() != 0 }
func (x *stead) starbase() bool  { return x.model().Role == "tower" }
func (x *stead) regional() bool  { return x.model().Branch == "relay" }
func (x *stead) security() float64 {
	if x.Realm >= SectorCount {
		return -1
	}
	return geo.Stars[x.Realm].Security
}
func (v *article) deployable() bool {
	if v != nil && v.Branch == "orbit" {
		return true
	}
	if v == nil || v.Group != "base" {
		return false
	}
	switch v.Branch {
	case "frontier":
		return v.Role == "claim" || v.Role == "hub"
	case "moon":
		return v.Role == "tower"
	}
	return true
}
func (x *stead) received(now int64) bool { return x.Retirement > 0 && x.Retirement <= now }
func (x *stead) expired(now int64) bool  { return x.MaxAge != 0 && x.MaxAge <= now }
func (x *stead) built(now int64) bool {
	return !x.InTrust && now >= x.Finish && (x.model().Role != "customs" || x.Connected) && (!x.fixed() || x.Kernel != 0) && x.Ready <= now && !x.received(now) && !x.expired(now)
}
func (x *stead) warm() bool {
	if x.starbase() || x.Pump != nil {
		return x.PaidTo > 0
	}
	if !x.fixed() && !x.regional() {
		return true
	}
	for _, q := range x.Parts {
		if q.On && product(q.Item).Slot == 4 {
			return true
		}
	}
	return false
}
func (x *stead) stripped(now int64) bool {
	return x.fixed() && x.Cold > 0 && now-x.Cold >= coldLimit && !x.warm()
}
func (x *stead) phase(now int64) string {
	switch {
	case x.expired(now):
		return "失效"
	case x.received(now):
		return "等待回收"
	case x.Reinforced > now:
		return "强化防护"
	case x.Retirement > 0:
		return "解除锚定"
	case x.fieldService() && x.Reinforced != 0:
		return "结构暴露 · 待远修"
	case x.fixed() && now < x.Born+900:
		return "部署易损期"
	case now < x.Finish:
		return "锚定中"
	case x.InTrust:
		return "中立待接管"
	case x.model().Role == "customs" && !x.Connected:
		return "等待海关改造"
	case x.fixed() && x.Kernel == 0:
		return "等待核心"
	case x.Ready > now:
		return "核心启动中"
	case x.Recover > now:
		return "损伤修复中"
	case x.Radio.LiveAt > now:
		return "干扰预热中"
	case x.stripped(now):
		return "废弃"
	case !x.warm():
		return "低功率"
	case x.Indoor:
		return "站内存证柜"
	case x.mobile():
		return "已部署"
	default:
		return "正常运行"
	}
}
func (x *stead) management(h *clearingHouse, id string) bool {
	if x.InTrust {
		return false
	}
	if x.Corporation == 0 {
		return id == x.Owner
	}
	g := h.Network.member(id)
	return g != nil && g.ID == x.Corporation && g.Members[id] >= 2
}
func (x *stead) legacyAccess(h *clearingHouse, id string) bool {
	if x.management(h, id) {
		return true
	}
	if x.managedDen() {
		return false
	}
	if n := x.Guests[id]; n != 0 {
		return n == 1
	}
	if x.Policy == "public" {
		return true
	}
	g := h.Network.member(id)
	if x.kept() && x.Policy == "corp" {
		return g != nil && h.Network.member(x.Owner) == g
	}
	return x.Policy == "corp" && g != nil && x.Corporation != 0 && g.ID == x.Corporation
}
func (x *stead) has(role string, now int64) bool {
	if !x.built(now) || !x.warm() || role == "barrier" && x.Radio.LiveAt > now {
		return false
	}
	if x.model().Role == role && x.model().Branch != "relay" {
		return true
	}
	for _, m := range x.Parts {
		if m.On && m.Done <= now && product(m.Item).Role == role {
			return true
		}
	}
	return false
}
func (x *stead) fuelNeed(a *article, start bool) int {
	n := a.n("fuel")
	if n <= 0 {
		return 0
	}
	if start {
		n = max(n, a.n("startup"))
	}
	discount := 0
	switch x.model().Branch {
	case "haven":
		if a.Role == "clones" || a.Role == "exchange" {
			discount = x.model().n("discount")
		}
	case "works":
		if slices.Contains([]string{"library", "forge", "yard", "drydock", "invent"}, a.Role) {
			discount = x.model().n("discount")
		}
	case "foundry":
		if slices.Contains([]string{"drill", "refine", "alloy", "polymer", "serum"}, a.Role) {
			discount = x.model().n("discount")
		}
	}
	return max(1, (n*(100+discount)+99)/100)
}
func (x *stead) rate() int {
	if x.Pump != nil {
		if x.PaidTo != 0 {
			return x.model().n("autoFuel")
		}
		return 0
	}
	if x.starbase() {
		return x.model().n("fuel")
	}
	total := 0
	for _, part := range x.Parts {
		if a := product(part.Item); part.On && a.Slot == 4 {
			total += x.fuelNeed(a, false)
		}
	}
	return total
}
func (x *stead) powerOff(now int64) {
	x.settleMoon(now)
	if !x.starbase() {
		for i, m := range x.Parts {
			if product(m.Item).Slot == 4 {
				x.Parts[i].On = false
			}
		}
	}
	if x.Cold == 0 {
		x.Cold = now
	}
	x.Radio.LiveAt = 0
	x.PaidTo = 0
	x.scaleShell()
	x.pauseJobs(now)
}
func (x *stead) pauseJobs(now int64) {
	x.pauseMoon(now)
	for i := range x.Jobs {
		j := &x.Jobs[i]
		if j.Until <= now && j.Pause == 0 {
			continue
		}
		if x.service(j.Service, now) {
			if j.Pause != 0 {
				j.Until += max(int64(0), now-j.Pause)
				j.Pause = 0
			}
		} else if j.Pause == 0 {
			j.Pause = now
		}
	}
}
func (x *stead) advance(now int64) *stead {
	if x == nil {
		return nil
	}
	unpaid := x.PaidTo > 0 && x.PaidTo <= now
	recover := x.Recover > 0 && x.Recover <= now
	if !unpaid && !recover && !x.moonDue(now) && x.Shell.Expanded == x.poweredShell() && !x.clockReady(now) {
		return x
	}
	y := x.clone()
	y.scaleShell()
	if x.Pump != nil {
		y.pumpStep(now)
		y.settleHour(now)
		return y
	}
	if unpaid {
		n := y.rate()
		if n == 0 {
			y.PaidTo = 0
		} else {
			// The server integrates all elapsed hours, including offline time.
			due := int(1 + (now-y.PaidTo)/3600)
			used := min(y.Fuel/n, due)
			y.burnBlocks(used * n)
			y.PaidTo += int64(used) * 3600
			if used < due {
				y.powerOff(y.PaidTo)
			}
		}
	}
	y.settleMoon(now)
	if recover {
		y.Wounds = [3]int{}
		y.Shell.Excess = [2]uint8{}
		y.Recover = 0
		y.Reinforced = 0
	}
	y.settleHour(now)
	return y
}
func (h *clearingHouse) yard(id, now int64) *stead {
	x := h.Yards[id]
	if x == nil {
		return nil
	}
	if x.signalTower() {
		h.radioStatus(x.Realm, now)
		return h.Yards[id]
	}
	if x.Item == relayItem && x.warm() {
		if h.relaySupport(x, now) != "" && h.Yards[id].warm() {
			h.cutRelays(x.Realm, now)
		}
		x = h.Yards[id]
	}
	if x.buildingSupers() {
		// Settling the hub may already publish new versions of all its shipyards.
		if h.superYard(x.Realm, now) != "" && h.Yards[id].buildingSupers() {
			h.stopDrydocks(x.Realm, now)
		}
		x = h.Yards[id]
	}
	outage := now
	y := h.settleResources(x.settleFloor(now).advance(now), now, &outage)
	if x != y && x.managedDen() && x.Den.Tick != y.Den.Tick {
		h.meterGrid(x.Realm, now)
	}
	if x != y && x.heavyGrid() && (!y.heavyGrid() || outage < now) {
		h.stopDrydocks(x.Realm, outage)
	}
	if x != y && x.Item == jurisdictionHub {
		h.dropRadios(x.Realm, now, x.circuits()&^y.circuits())
	}
	if x != y && x.logistics() && !y.logistics() {
		h.cutRelays(x.Realm, now)
	}
	if x != y {
		h.publishYard(y)
	}
	return y
}
func (x *stead) room() int {
	v := x.model()
	if v.Branch == "orbit" {
		return 0
	}
	if v.Branch == "mobile" {
		return v.n("storage")
	}
	n := v.n("storage")
	if x.fixed() {
		n += 5000000
	}
	for _, q := range x.Parts {
		if q.On {
			n += product(q.Item).n("storage")
		}
	}
	return n
}
func (x *stead) hullLayers() [3]int { return x.layersAt(fireEdition) }
func (x *stead) layersAt(version int) [3]int {
	v := x.model()
	if v.Role == "customs" {
		if !x.Connected {
			return [3]int{10000, 1500, 10000}
		}
		return [3]int{10000000, 2500000, 2000000}
	}
	var plates []float64
	all := [3]int{v.n("shield"), v.n("armor"), max(100, v.n("hp"))}
	if x.poweredShell() {
		all[0] *= 4
		all[1] *= 4
	}
	for _, q := range x.Parts {
		if !q.On {
			continue
		}
		it := product(q.Item)
		// Versions 0–2 applied placeholder hit points to combat rigs. Keep
		// the old integer arithmetic only for validating and migrating saves.
		if version < 3 && it.Branch == "shield" && (version < 1 || !arcRig(it)) {
			l := it.n("domain") % 3
			all[l] += all[l] * min(40, max(1, it.n("bonus"))) / 100
		}
		if it.Role == "wall" || version < 2 && rippleMount(it) {
			all[0] += all[0] / 20
		}
		if it.Role == "shell" {
			if version >= 4 && engineeringPanel(it) {
				plates = append(plates, it.Stats["bulk"]/100)
			} else {
				all[1] += all[1] / 20
			}
		}
	}
	if len(plates) > 0 {
		all[1] = int(math.Round(float64(all[1]) * stacking(plates, 1)))
	}
	return all
}
func (x *stead) inRange(z *sector, p *pilot, limit float64) bool {
	if x.Indoor || p.Docked || p.masked() || p.crossing() || p.Action == "slip" || p.Action == "spool" || z.realm() != x.Realm || z.info.Orbit != x.Way {
		return false
	}
	return p.position().sub(axis3{x.Pad[0], x.Pad[1], x.Pad[2]}).length() <= limit+x.rim()+p.ship.rim()
}

// The item stat "radius" is dogma 552, the radar signature in metres.
// Only the physical radius sets the scale of a dockable installation.
func installationRadius(item int) int {
	index := item - 5332
	if index < 0 || index >= len(installationRadii) {
		return 0
	}
	return installationRadii[index]
}

func (x *stead) rim() float64 {
	// Physical radius in km. The sensor signature in territory.json
	// (4,000 metres) is independent of the district's 45 km envelope.
	if x.Item == jurisdictionHub {
		return districtRadiusM / 1000.
	}
	if x.well() {
		return 25
	}
	if x.Item == jammerItem {
		return 11
	}
	if x.Item == relayItem || x.Item == beaconItem {
		return 7
	}
	if x.mobile() {
		return .05
	}
	if x.portPlot() || x.citadelSize() != 0 {
		return float64(installationRadius(x.Item)) / 1000
	}
	if x.fixed() {
		return float64(x.model().n("size")) * 1.9
	}
	if x.starbase() {
		return float64(x.model().n("rim")) / 1000
	}
	return .65
}
func (x *stead) validate(id int64, l *ledger, known map[string]string) bool {
	if x == nil || !l.validWorkforce(x) {
		return false
	}
	if x.ID != id || id < 1 || id > l.Serial || x.Rev < 1 || x.Rev > 1<<52 || known[x.Owner] == "" || x.Corporation != 0 && l.Network.Charters[x.Corporation] == nil || x.Fee < 0 || x.Fee > 100 || x.Policy != "private" && x.Policy != "public" && x.Policy != "corp" || utf8.RuneCountInString(x.Title) > 30 || len(x.Title) == 0 || !x.model().deployable() || !knownRealm(x.Realm) || !validPosition(hostStar(x.Realm), x.Way) || realmOf(hostStar(x.Realm), x.Way) != x.Realm || !fitsChart(hostStar(x.Realm), x.Way, x.Pad[0], x.Pad[1], x.Pad[2]) || !x.accurateOrbit() || x.Planet < 0 || x.Planet > numWorlds(x.Realm) || !x.mobile() && (!stellarWay(x.Way) && !planetOK(x.Realm, x.Planet) || shattered(x.Realm)) || x.Born < 1 || x.Finish < x.Born || x.Timer < 0 || x.Timer >= 24 || x.Fuel < 0 || x.Fuel > maxDeposit || x.Applied < 0 || x.Applied > 1<<44 {
		return false
	}
	if !x.validGrades() || !x.validStationCell() || !x.validClock() || !x.validRadio() || !x.validRelay() || !x.validPump() || !x.soundMoon(known) || !x.signedLease(l) {
		return false
	}
	if x.Uses < 0 || x.Uses > 10 || x.Uses > 0 && (x.Item != 5033 || farKind(x.Way) != prismField) {
		return false
	}
	if !x.checkRecord(known) || !x.validField() || !x.validSilo() {
		return false
	}
	if x.Connected && x.model().Role != "customs" || x.Secured < 0 || x.Surplus < 0 {
		return false
	}
	if x.Secured > 0 || x.Surplus > 0 {
		if x.model().Role != "anchor" {
			return false
		}
		r := planetFlux(x.Realm, x.Planet)
		if x.Secured > r.Safe || x.Surplus > r.Free {
			return false
		}
	}
	for _, n := range []int64{x.Turn, x.Finish, x.Ready, x.Retirement, x.MaxAge, x.Recover, x.Reinforced, x.Pulse, x.Cold, x.PaidTo, x.Picked, x.Cultivation} {
		if n < 0 || n > 1<<52 {
			return false
		}
	}
	if x.Kernel != 0 {
		v := product(x.Kernel)
		if v == nil || v.Role != "heart" || v.n("key") != x.coreType() {
			return false
		}
	}
	if !x.checkHangar() || len(x.Guests) > 64 || len(x.Parts) > 256 || len(x.Jobs) > 128 || !x.Locker.valid(maxDeposit) || !x.Locker.fitsSavedRoom(x.room()) || len(x.Vault) > 256 {
		return false
	}
	for id, n := range x.Guests {
		if known[id] == "" || n != 1 && n != -1 {
			return false
		}
	}
	for _, q := range x.Parts {
		if product(q.Item) == nil || !q.validSupply(x) || !q.magazineOK() || q.Done < 0 || q.Done > 1<<52 {
			return false
		}
	}
	if !x.validTrim(l.FireEdition) {
		return false
	}
	for id, v := range x.Vault {
		if known[id] == "" || !v.valid(maxDeposit) || !x.tenantSize(id, true) {
			return false
		}
	}
	if len(x.Stalls) > 128 {
		return false
	}
	for _, b := range x.Stalls {
		if b.PostedFee < 0 || b.PostedFee > 10001 || b.Ref < 1 || b.Ref > l.Serial || b.Until <= 0 || b.Until > 1<<52 || b.Count < 1 || b.Count > maxOrderSize || b.Price < 1 || b.Price > tradeCeiling || known[b.Pilot] == "" || product(b.Item) == nil || !x.tenantSize(b.Pilot, true) {
			return false
		}
	}
	for _, j := range x.Jobs {
		if a := product(j.Product); a.isReaction() && (j.Service != a.Fabrication.Service || j.Units%a.Batch[1] != 0 || j.Units/a.Batch[1] > a.Batch[3]) {
			return false
		}
		if r, ok := harbors.Keels[j.Product]; ok {
			if j.Service != keelService(r.Hull) || j.Units%r.Units != 0 || j.Units/r.Units > keelRunCap(j.Product) {
				return false
			}
			if r.Hull != 0 && (j.Private || j.Units != 1 || x.citadelSize() == 0 || !x.factoryLaunch(r.Hull) && x.hangarRule(r.Hull) != "") {
				return false
			}
		}
		if j.ID < 1 || j.ID > l.Serial || j.Units <= 0 || j.Units > maxDeposit || product(j.Product) == nil || known[j.User] == "" || j.Since < 1 || j.Since > j.Until || j.Until > 1<<52 || j.Pause < 0 || j.Pause > j.Until || len(j.Service) > 24 {
			return false
		}
	}
	if x.Azimuth < 0 || x.Azimuth > 360 || x.Azimuth != 0 && (!x.rotatable() || !x.preciseOrbit()) || !x.validShell() {
		return false
	}
	for i, n := range x.layersAt(l.FireEdition) {
		if x.Wounds[i] < 0 || x.Wounds[i] > n {
			return false
		}
	}
	return true
}
func (x *stead) dot() axis3 {
	id := hostStar(x.Realm)
	anchor := radialAnchor(id, x.Way)
	return waySpace(id, x.Way).add(offsetAtGrid(axis3{x.Pad[0], x.Pad[1], x.Pad[2]}, &anchor))
}
func (x *stead) distance(z *sector, p *pilot) float64 {
	if z.realm() != x.Realm {
		return -1
	}
	if z.info.Orbit == x.Way {
		return math.Max(0, p.position().sub(axis3{x.Pad[0], x.Pad[1], x.Pad[2]}).length()-x.rim()-p.ship.rim())
	}
	return math.Max(0, z.chartPosition(&p.ship).sub(x.dot()).length()-x.rim()-p.ship.rim())
}
func (x *stead) fullname() string { return fmt.Sprintf("%s · %s", x.Title, realmName(x.Realm)) }
