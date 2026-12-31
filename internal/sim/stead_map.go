package sim

import (
	"fmt"
	"math"
	"slices"
)

func sublunar(id, no int) int {
	if !planetOK(id, no) || id >= SectorCount {
		return 0
	}
	s := geo.Stars[id]
	for way := 5 + s.Planets; way < 5+len(s.Bodies); way++ {
		if s.Ways[way][2] == no && s.Ways[way][3] > 0 {
			return way
		}
	}
	return 0
}
func hasSublunar(id, no int) bool { return moonCensus(id, no) > 0 }

// Older orbits must retain their address and sky on restore. The first
// three bits only encoded planets I–VIII. The fourth selects a moon.
func moorBody(way int) int {
	if stellarWay(way) {
		return 0
	}
	n := 1 + (way>>8)&7
	if (way>>3)&31 == outerMooring {
		n += 8
	}
	return n
}

// Bits in the grid address make it possible to recover the same chart point
// on both sides without exposing or retaining a list of removed structures.
func anchorageAt(id, way int) axis3 {
	seed := (way >> 8) & (tokenMod - 1)
	no := moorBody(way)
	if !planetOK(id, no) {
		return waySpace(id, 4)
	}
	base := 4 + no
	if seed&8 != 0 {
		if t := sublunar(id, no); t != 0 {
			base = t
		}
	}
	angle := float64(seed>>4%360) * math.Pi / 180
	radius := float64(24000 + riftMix(seed, id)%96000)
	return waySpace(id, base).add(axis3{math.Cos(angle) * radius, math.Sin(angle) * radius, float64(13000 + riftMix(id, seed)%83000)})
}
func (h *clearingHouse) placeStead(x *stead, now int64) bool {
	grid := geo.Stars[hostStar(x.Realm)]
	salt := int(riftMix(int(pilotPhase(x.Owner)), x.Item+x.Planet))
	mask := x.Planet - 1
	stride, tag := 16, moored
	if x.Realm >= SectorCount {
		stride = 32
	} else if x.Planet > 8 {
		tag = outerMooring
		mask -= 8
	}
	if x.starbase() || x.model().Role == "derrick" || x.model().Branch == "foundry" {
		mask |= stride / 2
	}
trials:
	for i := 0; i < 512; i++ {
		seed := ((salt+i*479)%(tokenMod/stride))*stride + mask
		x.Way = farWay(x.Realm, tag, seed, 0)
		pt := x.dot()
		if x.Realm < SectorCount {
			for way := range grid.Ways {
				if gap := pt.sub(waySpace(x.Realm, way)).length(); gap < 2048 || x.Item == relayItem && exitAt(x.Realm, way) >= 0 && x.plotDot().sub(waySpace(x.Realm, way)).length() < 100000+x.rim()+float64(gateRim(x.Realm, exitAt(x.Realm, way)))/1000 {
					continue trials
				}
			}
		}
		for _, f := range h.Yards {
			if f.Indoor || x.Realm != f.Realm || f.expired(now) {
				continue
			}
			if x.Way == f.Way || pt.sub(f.dot()).length() < 2048 {
				continue trials
			}
		}
		return true
	}
	return false
}
func (h *clearingHouse) newSiteCheck(x *stead, now int64) string {
	owned, local, sameType := 0, 0, 0
	v := x.model()
	for _, f := range h.Yards {
		if f.expired(now) || f.Indoor {
			continue
		}
		// Existing sites survive an upgrade. Any existing registration
		// blocks a second launch, even during anchoring or recovery.
		if x.Item == sovereignCitadel && f.Item == x.Item {
			return "星髓天垒全服只能同时锚定一座"
		}
		if x.Corporation == f.Corporation && (x.Corporation != 0 || x.mobile() && f.Owner == x.Owner) {
			owned++
		}
		if f.Realm != x.Realm {
			continue
		}
		local++
		if x.mobile() {
			if x.managedDen() && f.ID == x.Den.Host {
				continue
			}
			if x.Way == f.Way {
				gap := x.dot().sub(f.dot()).length()
				if f.Item == jurisdictionHub && gap-x.rim()-f.rim() < 40 {
					return "请在辖区中枢外缘 40 km 以外部署"
				}
				if gap < 5 || !f.mobile() && gap < 40 {
					return "附近已有部署设施，请保持足够间隔"
				}
				if f.model().Role == v.Role && gap < float64(v.Placement.Gap) {
					return fmt.Sprintf("同类设施至少间隔 %d km", v.Placement.Gap)
				}
			}
			continue
		}
		if f.Planet == x.Planet {
			if v.Branch == "orbit" && f.model().Branch == "orbit" {
				return "该行星已经设有海关"
			}
			if x.lunarSeat() && f.lunarSeat() && x.starbase() == f.starbase() && x.satellite() == f.satellite() {
				return "该卫星的专用泊位已被占用"
			}
		}
		if x.signalTower() && f.Item == x.Item {
			sameType++
			if x.Item == jammerItem && sameType >= 3 {
				return "每个星系最多部署三座静默防线，现已满额"
			}
			if x.Item == beaconItem {
				return "每个星系只能部署一座固定引导塔"
			}
		}
		if f.model().Role == v.Role && (v.Role == "hub" || v.Role == "claim" || v.Role == "passage") {
			return "此星系已有同类唯一设施"
		}
	}
	if owned >= 128 || local >= 512 {
		return "当前设施登记数量已满"
	}
	return ""
}
func (h *clearingHouse) dismissPost(x *stead, at ...int64) {
	if x.Item == 6833 {
		for _, sat := range h.Yards {
			if sat.Den.Host == x.ID {
				v := sat.clone()
				v.Den.Detached = true
				h.publishYard(v)
			}
		}
	}
	h.lostDossiers(x)
	h.nets.publish(h.Yards[x.ID], nil)
	delete(h.Yards, x.ID)
	delete(h.Claims, x.ID)
	delete(h.Campaigns, x.ID)
	if f := h.Network.Frontier[x.Realm]; f != nil && f.Nexus == x.ID {
		delete(h.Network.Frontier, x.Realm)
	}
	if x.Item == 5129 {
		if len(at) > 0 {
			h.dropRadios(x.Realm, at[0], allNets)
		}
		if x.logistics() && len(at) > 0 {
			h.cutRelays(x.Realm, at[0])
		}
		h.nextWatch = 0
		if len(at) > 0 {
			h.refreshDefense(at[0])
		} else if d := h.Watches[x.Realm]; d != nil {
			h.refreshDefense(d.At)
		}
	}
	if y := h.Yards[x.Bridge]; y != nil && y.Bridge == x.ID {
		a := y.clone()
		a.Bridge = 0
		h.publishYard(a)
	}
}

type yardCard struct {
	Siege       *linkDisplay `json:"siege,omitempty"`
	Scuttle     int64        `json:"scuttle,omitempty"`
	Chain       *linkDisplay `json:"chain,omitempty"`
	Profile     int64        `json:"profile,omitempty"`
	Caption     string       `json:"caption,omitempty"`
	Moon        int          `json:"moon,omitempty"`
	Attached    bool         `json:"attached,omitempty"`
	Indoor      bool         `json:"indoor,omitempty"`
	ID          int64        `json:"id"`
	Item        int          `json:"item"`
	Owner       string       `json:"owner"`
	Corporation int64        `json:"corp,omitempty"`
	Tag         string       `json:"tag,omitempty"`
	Banner      string       `json:"banner"`
	Title       string       `json:"title"`
	Realm       int          `json:"realm"`
	Name        string       `json:"name"`
	Way         int          `json:"way"`
	Planet      int          `json:"planet"`
	Mobile      bool         `json:"mobile"`
	Here        bool         `json:"here"`
	Gap         float64      `json:"distance"`
	Allowed     bool         `json:"allowed"`
	Admin       bool         `json:"admin"`
	Policy      string       `json:"policy"`
	Fee         int          `json:"fee"`
	Phase       string       `json:"phase"`
	Ready       bool         `json:"ready"`
	Warm        bool         `json:"warm"`
	Weld        int64        `json:"anchor"`
	Online      int64        `json:"online"`
	Left        int64        `json:"left,omitempty"`
	Frozen      int64        `json:"freeze,omitempty"`
	Layers      [3]int       `json:"layers"`
	Wounds      [3]int       `json:"wounds"`
	MobileRef   string       `json:"ref"`
}
type yardDetails struct {
	Console     *reactionConsole          `json:"console,omitempty"`
	Repair      *repairSurvey             `json:"repair,omitempty"`
	Radio       *radioSurvey              `json:"radio,omitempty"`
	Navigation  *navNotice                `json:"navigation,omitempty"`
	Transit     *relayCard                `json:"transit,omitempty"`
	Routes      []relayCard               `json:"routes,omitempty"`
	Headings    []relayDestination        `json:"headings,omitempty"`
	Silo        *siphonReport             `json:"silo,omitempty"`
	Raids       []raidLanding             `json:"raids,omitempty"`
	Schedules   []raidLanding             `json:"schedules,omitempty"`
	Mandate     *portMandate              `json:"mandate,omitempty"`
	Workforce   *crewWindow               `json:"workforce,omitempty"`
	Profiles    []permissionCard          `json:"profiles,omitempty"`
	Decisions   map[string]permitDecision `json:"decisions,omitempty"`
	Permissions []permitService           `json:"permissions,omitempty"`
	Records     []conversionRow           `json:"archives,omitempty"`
	Check       *siteSurvey               `json:"survey,omitempty"`
	Well        *wellWindow               `json:"well,omitempty"`
	Moon        *lunarTable               `json:"moon,omitempty"`
	Lease       *denChart                 `json:"lease,omitempty"`
	Job         *postProgress             `json:"progress,omitempty"`
	Field       fieldStrength             `json:"waves"`
	Key         fieldAccess               `json:"relayKey"`
	Beacons     beaconDesk                `json:"beacons"`
	RuinRoom    map[int]int               `json:"ruinRoom,omitempty"`
	Claims      []safetyLot               `json:"claims,omitempty"`
	List        []yardCard                `json:"list"`
	Current     *yardCard                 `json:"current,omitempty"`
	Settings    *stead                    `json:"settings,omitempty"`
	FitStores   bool                      `json:"fitStores,omitempty"`
	Private     stockpile                 `json:"private,omitempty"`
	Locker      stockpile                 `json:"locker,omitempty"`
	Jobs        []factoryJob              `json:"jobs,omitempty"`
	Load        *facilityLoad             `json:"stats,omitempty"`
	Storage     int                       `json:"storage"`
	Barge       stockpile                 `json:"barge"`
	Member      string                    `json:"member"`
	Level       int                       `json:"level"`
	Earliest    int64                     `json:"earliest"`
	Moons       []int                     `json:"moons"`
	Worlds      [][3]int                  `json:"worlds"`
	Broken      bool                      `json:"broken"`
	Supply      []worldFlux               `json:"supply,omitempty"`
	Disorder    int                       `json:"disorder,omitempty"`
	Overview    *hubBudget                `json:"budget,omitempty"`
	Customs     stockpile                 `json:"customs"`
	WellWait    int64                     `json:"wellWait,omitempty"`
	Sovereign   bool                      `json:"sovereign"`
	Chair       string                    `json:"chair,omitempty"`
	Here        int                       `json:"here"`
	System      int                       `json:"system"`
	Available   []string                  `json:"available,omitempty"`
	Flux        *worldFlux                `json:"flux,omitempty"`
	Rate        int                       `json:"rate,omitempty"`
	Destination string                    `json:"destination,omitempty"`
	Tech        *assemblyPlan             `json:"plan,omitempty"`
}

func (x *stead) public(h *clearingHouse, p *pilot, now int64) yardCard {
	z := p.grid
	c := yardCard{Indoor: x.Indoor, ID: x.ID, Item: x.Item, Title: x.Title, Owner: x.Owner, Banner: h.names[x.Owner], Realm: x.Realm, Name: realmName(x.Realm), Way: x.Way, Planet: x.Planet, Mobile: x.mobile(), Here: x.Realm == z.realm() && x.Way == z.info.Orbit, Gap: x.distance(z, p), Allowed: x.allows(h, p.ID), Admin: x.management(h, p.ID), Policy: x.Policy, Fee: x.Fee, Phase: x.phase(now), Ready: x.built(now), Warm: x.warm(), Weld: x.Finish, Online: x.Ready, Left: max(x.Retirement, x.MaxAge), Frozen: x.Reinforced, Layers: x.hullLayers(), Wounds: x.Wounds, MobileRef: postID(x.ID)}
	if x.Profile != 0 {
		c.Policy = "profile"
		if c.Admin {
			c.Profile = x.Profile
			c.Caption = h.Permits.Profiles[x.Profile].Name
		}
		c.Fee = 0
	}
	c.Moon = x.satellite()
	c.Attached = x.managedDen()
	if x.Indoor {
		c.Here = c.Here && p.Docked
		c.Gap = 0
		c.MobileRef = ""
	}
	if g := h.Network.Charters[x.Corporation]; g != nil {
		c.Corporation, c.Banner, c.Tag = g.ID, g.Name, g.Tag
	}
	if x.InTrust {
		c.Owner, c.Banner, c.Tag, c.Corporation = "", "中立托管", "", 0
		c.Chain = h.claimInfo(x, now)
		if a := z.posts[x.ID]; a != nil && a.Chain != nil {
			c.Chain = a.Chain
		}
	}
	if d := h.warGuard(x); d != nil {
		c.Siege = h.battleLink(d, h.Campaigns[x.ID], nil, now)
		if g := h.Network.member(p.ID); g != nil && g.Alliance == d.League {
			c.Scuttle = d.Scuttle
		}
	}
	return c
}
func postID(id int64) string { return fmt.Sprintf("yard-%x", id) }
func (t *workTx) listYards() {
	h, p, z, now := t.h, t.p, t.z, t.now
	v := yardDetails{Field: h.Airwaves[z.realm()], Key: p.RelayKey, Beacons: t.listBeacons(), Customs: officeParts(), Barge: p.Truss, Worlds: outerSystem(z.realm()), Broken: shattered(z.realm()), Here: z.info.Orbit, System: z.realm(), Chair: z.operator}
	t.relayDetails(&v)
	if t.req.Page == "stead" && t.req.Mode == "schedules" {
		v.Schedules = h.openings(now, p.ID, true)
		v.Raids = h.openings(now, p.ID, false)
	}
	if t.req.Page == "stead" && t.req.Action == "" && t.req.Mode == "archives" {
		v.Records = t.portRecords()
	}
	if t.req.Page == "stead" && t.req.Action == "" && (t.req.Mode == "anchorage" || t.req.Mode == "license") {
		v.Check = t.deploymentSurvey()
	}
	if g := h.Network.member(p.ID); g != nil {
		v.Member = g.Name
		v.Level = g.Members[p.ID]
		if v.Level >= 2 {
			v.Profiles = h.corporateProfiles(g)
		}
		v.Earliest = g.Founded + anchorWeek
		v.WellWait = h.anchorSeconds(&stead{Item: 5348, Realm: v.System, Corporation: g.ID}, now)
		if f := h.Network.Frontier[v.System]; f != nil && f.Owner == g.ID {
			v.Sovereign = true
		}
	}
	{
		for j := 1; j <= numWorlds(z.realm()); j++ {
			v.Supply = append(v.Supply, planetFlux(z.realm(), j))
			if hasSublunar(z.realm(), j) {
				v.Moons = append(v.Moons, j)
			}
		}
	}
	for id, f := range h.Yards {
		if f.expired(now) {
			continue
		}
		owned := f.management(h, p.ID)
		if f.Indoor && !owned && (!f.inRoom(t) || !f.canShare(h, p.ID)) {
			continue
		}
		if !owned && !(id == t.req.Ticket && (h.alliedHub(p, f) || f.Item == relayItem)) && !(!f.InTrust && f.Corporation != 0 && h.Network.Rosters[p.ID] == f.Corporation) && !f.hasCustody(p.ID) && (f.Realm != v.System || f.mobile() && !f.broadcast() && f.Way != z.info.Orbit) {
			continue
		}
		x := h.yard(id, now)
		card := x.public(h, p, now)
		v.List = append(v.List, card)
		if t.req.Ticket != id {
			continue
		}
		v.Current = &card
		if x.refinery() {
			c := t.reactionConsole(x)
			v.Console = &c
		}
		v.Repair = x.repairSurvey(p)
		if x.signalTower() {
			v.Radio = t.radioDesk(x)
		}
		if x.Item == relayItem {
			r := h.relayView(x, p, now)
			v.Transit = &r
			if owned && x.Drive.Bearing == 0 {
				v.Headings = h.headings(x.Realm, now)
			}
		}
		v.Mandate = h.portMandate(p, x, now)
		v.Silo = h.siloCard(x, p.ID, card.Here, now)
		if x.Profile != 0 {
			v.Decisions = map[string]permitDecision{}
			v.Permissions = permitServices
			for _, s := range permitServices {
				decision := x.access(h, p.ID, s.Key)
				if !owned {
					decision.List = 0
				}
				v.Decisions[s.Key] = decision
			}
		}
		if x.well() {
			v.Well = x.wellInfo(t, owned)
		}
		if x.refinery() {
			v.Moon = x.moonInfo(t, owned)
		}
		if x.broadcast() {
			d := x.reading()
			v.Job = &d
		}
		stats, _ := x.calculate()
		// Only a fitting administrator can inspect installed processors.
		if owned && x.fixed() && x.model().n("rigs") > 0 {
			panel := x.checkTrim(p, now, stats)
			stats.Plant = &panel.stationOutput
			stats.Fire = &panel.Fire
			stats.Signal = panel.Fire.Distance
		}
		v.Load = &stats
		v.Storage = x.room()
		for _, key := range []string{"forge", "yard", "drydock", "serum", "alloy", "polymer", "invent", "refine", "library", "exchange", "clones", "drill", "passage", "barrier", "beacon", "dock", "depot", "siphon", "extract"} {
			if x.service(key, now) {
				v.Available = append(v.Available, key)
			}
		}
		if twin := h.Yards[x.Bridge]; twin != nil && twin.Bridge == x.ID {
			v.Destination = realmName(twin.Realm) + " · " + twin.Title
		}
		if owned {
			if x.managedDen() && x.Owner == p.ID {
				v.Lease = h.denChart(x, now)
			}
			v.Rate = x.rate()
		}
		if x.model().Role == "anchor" {
			b := planetFlux(x.Realm, x.Planet)
			b.People, v.Disorder = h.headcount(x, now)
			v.Flux = &b
		}
		copy := *x
		copy.Shell = shellState{}
		if !owned && x.defendedClock() {
			copy.Timer = 0
			copy.Shift = defenseShift{}
		}
		if x.InTrust {
			copy.Owner, copy.Corporation = "", 0
		}
		copy.Den = outpost{}
		copy.Drive = relayDrive{Bearing: x.Drive.Bearing, Builtin: x.Drive.Builtin}
		copy.Lunar = nil
		copy.Pump = nil
		if !x.permitted(h, p.ID, "exchange") {
			copy.Stalls = slices.DeleteFunc(slices.Clone(copy.Stalls), func(o floorOrder) bool { return o.Pilot != p.ID })
		}
		copy.Vault = nil
		if !owned {
			copy.Hangar = nil
		}
		copy.Locker = nil
		copy.Jobs = nil
		if !owned {
			copy.Register = nil
			if x.canShare(h, p.ID) {
				v.Locker = x.Locker
			} else {
				copy.Seals = nil
				copy.AutoLock = false
			}
		}
		if !owned {
			if x.Profile != 0 {
				copy.Fee = 0
				copy.Profile = 0
				copy.Policy = "profile"
			}
			copy.Guests = nil
			copy.Fuel = 0
			copy.FuelMix = fuelLedger{}
			copy.Bank = stationCell{}
			copy.Parts = slices.DeleteFunc(slices.Clone(copy.Parts), func(m hardpoint) bool { return !m.On || product(m.Item).Branch != "service" })
		} else {
			v.Locker = x.Locker
		}
		if x.model().Role == "hub" {
			if owned {
				v.Overview = h.energyAccount(x, now)
				v.Overview.Fields = detectorPlans(x, now)
				if t.req.Mode == "workforce" || t.req.Action == "yardWorkforce" || slices.Contains([]string{"transit", "import", "export", "local"}, t.req.Mode) {
					v.Workforce = h.workforceWindow(x, h.workforceOwner(x), now)
				}
			} else {
				v.Load = nil
				copy.Parts = nil
				copy.Turn = 0
				copy.Transport = nil
			}
		}
		copy.Silo = siloClock{}
		if v.Silo == nil || !v.Silo.Authorized {
			copy.Secured = 0
		}
		if v.Silo == nil || !v.Silo.Authorized || !owned && !card.Here {
			copy.Surplus = 0
		}

		v.Settings = &copy
		v.FitStores = t.fitStores(x)
		v.Private = x.Vault[p.ID]
		for _, j := range x.Jobs {
			if j.User == p.ID || owned {
				if j.User != p.ID {
					j.Private = false
					j.Blueprint = 0
				}
				v.Jobs = append(v.Jobs, j)
			}
		}
		if t.item != nil {
			v.Tech = t.productionSheet(x, t.item, max(1, min(batchLimit(t.item), t.req.Count)))
			if v.Tech != nil {
				v.Tech.Desk = t.materialDesk(x, v.Tech)
			}
		}
	}
	slices.SortFunc(v.List, func(a, b yardCard) int {
		if a.Here != b.Here {
			if a.Here {
				return -1
			}
			return 1
		}
		if a.Admin != b.Admin {
			if a.Admin {
				return -1
			}
			return 1
		}
		return int(a.ID - b.ID)
	})
	for id, b := range h.Safety {
		if b.Free && b.Drop+wreckLifetime <= now {
			delete(h.Safety, id)
			continue
		}
		if !b.Free && b.entitled(h, p.ID) || b.Free && b.Realm == v.System && b.Way == v.Here {
			v.Claims = append(v.Claims, b)
			v.planRuinLoad(p, b)
		}
	}
	v.Navigation = h.radioStatus(v.System, now)
	t.view.Pages["stead"] = v
}
func (z *sector) callOnYard(p *pilot, id, now int64, km int) string {
	h := &z.world.hub
	x := h.yard(id, now)
	if x == nil || x.Indoor || x.Realm != z.realm() || x.expired(now) || x.received(now) || x.mobile() && !x.broadcast() && x.Owner != p.ID {
		return "设施已迁出或不在当前航区"
	}
	if x.Way != z.info.Orbit && !z.pathAllowed(p, x.Way) {
		return "当前没有可用航线"
	}
	if p.Docked || p.crossing() {
		return "请先离港并结束折航"
	}
	if km != 0 && (km < 10 || km > maxArrivalKM || x.citadelSize() == 0 || sealedWay(x.Way)) {
		return "城塞站外落距可选 10 至 100 km"
	}
	// Within an expanded grid, use the same alignment, cost and
	// obstruction check as an order from the selected-item controls.
	if !x.mobile() && x.Way == z.info.Orbit {
		target := z.objects[postID(id)]
		if target == nil {
			return "本地设施尚未同步，请重新选择"
		}
		if distance(&p.ship, target) >= slipMinKM {
			order := Command{Op: "slip", Target: target.ID, Origin: z.info.ID + 1, Item: z.info.Orbit, RangeKM: km}
			if z.veilBlock(p, order) || z.restricted(p, order) || z.held(p, order.Op, now) {
				return "本舰当前无法滑跃，请检查航行限制"
			}
			if p.Energy < slipCost {
				return "滑跃需要 35 点能量"
			}
			z.command(p, order)
			return ""
		}
		if km != 0 {
			return "滑跃至少需要 150 km，近距离请常规推进"
		}
		if x.citadelSize() == 0 {
			z.command(p, Command{Op: "approach", Target: target.ID})
			return ""
		}
	}
	mark := &bookmark{x.Way, p.sector, x.Title, x.Pad[0], x.Pad[1], x.Pad[2]}
	if x.citadelSize() != 0 {
		mark = x.apronMark(p)
	} else if !x.mobile() {
		// Cross-grid arrival must clear the installation's external surface.
		// Choose the near side of the actual fixture, not its parent orbit.
		at := x.plotCenter()
		ray := chartDirection(x.plotDot(), z.chartPosition(&p.ship))
		radius := 2 + x.rim() + p.ship.rim()
		point := at.add(ray.mul(radius))
		if !fitsChart(p.sector, x.Way, point.x, point.y, point.z) {
			point = at.add(at.direction().mul(-radius))
		}
		mark.X, mark.Y, mark.Z = point.x, point.y, point.z
	}
	if x.Way == z.info.Orbit {
		z.command(p, Command{Op: "move", Origin: p.sector + 1, Item: z.info.Orbit, X: mark.X, Y: mark.Y, Z: mark.Z})
		return ""
	}
	if p.foldHeld() {
		return p.heldReason()
	}
	if km > 0 {
		// Validate before touching any active flight. A failed request
		// cannot substitute a near-berth exit or cancel an accepted route.
		f, fix := z.citadelAim(p, x, false, km)
		if f == nil {
			return "该距离没有安全落点，请调整落距"
		}
		if z.crossingKM(p, x.Way, fix) < slipMinKM {
			return "折航需要至少 150 km，请选择更远的航点"
		}
		if !z.routeSignal(p, x.Way, 0) {
			return "当前不能前往设施"
		}
		p.setCitadelFix(f, fix)
		z.aimDeparture(p, 0)
		p.notice(fmt.Sprintf("仅折航 · %s · 距外缘 %d km · 留在站外", x.Title, km))
		return ""
	}
	if sealedWay(x.Way) {
		if !z.departSignal(p, farOrigin(x.Way), 0) {
			return "当前无法到达死亡空间入口"
		}
		p.notice("死亡空间干涉 · 设施航线已改道至入口")
		return ""
	}
	if !z.routeSignal(p, x.Way, 0) {
		return "当前不能前往设施"
	}
	if x.citadelSize() != 0 {
		z.citadelInbound(p, x, false)
		p.notice("仅折航 · " + x.Title + " · 抵达后留在城塞外")
	} else {
		p.Fix = mark
		p.notice("校准航向 · " + x.Title)
	}
	z.aimDeparture(p, 0)
	return ""
}
