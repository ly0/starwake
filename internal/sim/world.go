package sim

import (
	"encoding/json"
	"errors"
	"math"
	"runtime"
	"sync"
	"sync/atomic"
	"time"
)

// World serves one interconnected map and is safe for concurrent callers.
// mu protects membership. Commands and simulation steps hold the read side
// plus one sector lock. While committing a flight, the single step worker
// for that star may also sample traffic under one peer grid lock.
// Membership changes only under exclusive ownership,
// so a jump never has to hold two sector locks or tick one pilot twice.
type World struct {
	flightSchool bool // isolated flight-only exercise, set before the first join
	impulses     map[mouth][]catchField
	hasNodes     atomic.Bool
	launchSeq    atomic.Uint64
	loadedGrids  atomic.Int64
	hub          clearingHouse
	persist      atomic.Pointer[CaptureTimes]
	mu           sync.RWMutex
	step         sync.Mutex
	registry     map[string]*pilot
	sectors      []sector
	nextHome     int
	schoolNext   int
	frame        uint64
	sampled      int64
	millis       func() int64
	now          func() int64
}

type sector struct {
	biota             *biosphere
	flightMap         *descentChart
	hoist             *Entity
	parcels           *surfaceDistrict
	fireDecks         map[int64]*fireDeck
	patrols           []*guardWing
	wallFlights       []*wallFlight
	arcs              []*arcShot
	projections       []*towerLink
	ripples           []*rippleShot
	wakes             []*rippleField
	shocks            []rippleHit
	wallPulses        []wallPulse
	carriers          map[*pilot]bool
	nodes             map[int64]*Entity
	focused           map[*Entity]focusLock
	probeActors       map[int64]*probeActor
	ballistic         atomic.Bool
	ordnance          map[string]*shellFlight
	washed            map[*Entity]uint64
	linkNode          *Entity
	district          *Entity
	coldStore         *Entity
	linkTicket        int64
	armada            *schoolBattle
	assault           *siegeBattle
	battle            *operationGrid
	portShips         *portFleet
	resuming          *portFleet
	resting           []restingShift
	radiating         bool
	spectra           map[*Entity]*signalField
	vacant            map[string]*adriftHull
	salvo             fireSolution
	yardsReady        bool
	navigation        *navNotice
	strata            moonReading
	prismBeacon       beaconNotice
	lode              crystalReading
	charging          map[int64]int64
	antenna           postProgress
	pickets           [3]*orbitalPicket
	ruins             map[int64]*Entity
	posts             map[int64]*yardActor
	defenseSlots      [4]int
	operator          string
	commandPost       int64
	surge             int
	riftBeacon        *Entity
	secondaryCloud    *Entity
	apertureUntil     uint64 // anonymous displacement at the throat, in simulation ticks
	shelf             *pocketStage
	pocketID          int64
	enclaveForm       int
	quietAfter        int64
	locals            []localPilot
	localRevision     uint64
	flashes           []gateFlash
	visibilityChanged bool
	policeActive      atomic.Int32 // system total on root, also read by out-of-tick aid commands
	policeHere        int          // active pursuers under this grid lock
	watchExpires      atomic.Int64 // latest expiry of public standby units in this system
	watch             *localWatch
	transitEffects    []pendingEffect
	launchFrame       uint64
	sortieSequence    int64       // grid-local identifier for one flight, including relinks
	requested         atomic.Bool // only the root is polled after its last occupied grid
	// Only the home grid owns these entries. Population is the combined
	// count, so an orbit is never a second copy of a busy system.
	weather    *plasmaWeather
	cells      *Entity
	drift      int
	outer      [orbitCount - 1]*sector
	deep       map[int]*sector // occupied midcourse volumes, under World.mu
	population int
	rescue     *distress
	convoy     *escortRoute
	stream     sectorStream
	concourse  *sectorStream // lazily allocated, shared by occupants of this station
	quayHalls  map[int64]*quayHall
	border     *territory
	relay      Entity
	world      *World
	sequence   uint64
	keels      []keelBody
	skims      []Skim
	effects    []Impact
	pulses     []GatePulse
	lights     []FoldLight
	lastWatch  int64
	space      expedition
	sync.Mutex
	info              SectorInfo
	neighbors         []SectorInfo
	basePrice, demand int
	pilots            []*pilot
	// A populated sector contains at most SectorLimit players. One immutable
	// shared packet covers everyone in the sector, never the entire universe.
	players    map[string]*pilot
	objects    map[string]*Entity
	port, gate Entity
	rocks      []deposit
	field      *mineralField
	crew       [4]npc
	liners     []*Entity
	apronLanes *apronSchedule
	entities   []Entity
	fresh      bool
}

type pilot struct {
	nearFlight   *nearFlight
	atlas        map[int]fieldReport
	tapped       int64
	convoyAccept *groupConsent
	systems      *shipController
	systemSerial int64
	lastLeap     uint64
	service      mobileBayAccess
	standby      []*systemView
	emitters     *waveRack
	field        *signalField
	waveSerial   int64
	incoming     battleTrace
	battle       *battleBatch
	repairPulse  int
	linkedPrism  int64
	lastLook     int64
	sling        slingRun
	air          map[int]*sortie
	haze         disruption
	PendingTrace int64
	hospital     int
	feed         probeFeed
	sleeves      compactCases
	survey       *surveyFlight
	sampling     surveyDesk
	lattice      *decipher
	intakes      intakeTimers
	intakeAt     [8]uint8
	salvagers    *salvageTimers
	coneAfter    uint64
	weatherBand  int
	mind         neuralEffects
	production   []printJob // owner-only view. No random results before delivery.
	printCargo   int
	localFlag    string      // Last published system-wide temporary flag.
	offGrid      atomic.Bool // Mirrors receiving state for reads outside the grid lock.
	privateScope *sectorStream
	circuits     [channelCount]channelRun
	winglets     *flightGroup
	reachBase    float64
	detected     []contactNotice
	displayUntil uint64
	consent      string
	linkRisk     string
	sentry       bool
	escortGuard  *npc
	reliefAt     int64
	inviter      *pilot
	challengeAt  int64
	departure    departureTrack
	lights       int32
	keel         *keelReading
	contact      [3]int32
	pass         localPass
	bumps        uint64
	courseAxis   axis3
	demand       axis3
	throttle     int
	guide        thrustRamp
	launch       *pilotBoat
	bound        int64 // one-shot consent, cleared on any change of course
	wingChoice   WingPlan
	wingNumber   int // 1..FleetLimit, zero for the legacy close formation
	turn         steering
	face         heading
	listen       *sweepRequest
	listenAfter  uint64
	formation    formationRef
	arm          axis3
	approachSet  bool
	alongside    bool // entered the dock order already at rest, valid for its first step only
	burn         manoeuvre
	velocity     axis3 // local km/s, never supplied by a client
	motionAt     int64 // civil milliseconds at the most recent flight step
	orbitNormal  axis3
	orbitLift    float64 // km along the station's approach axis, zero for a great circle
	// Running clocks belong to connected pilots only. Best times are saved.
	practice      *harbourLane
	trialRequest  int64 // last accepted request for this connection, even after an immediate abort
	run           *raceRun
	sensingStar   int
	entry         reception
	handoffUntil  int64
	portUntil     int64
	changeUntil   int64
	grid          *sector
	voyage        transit
	approachNet   netOrder
	journalFrozen bool
	lastPaint     int64
	compact       bool
	smallOwner    bool
	lastCut       uint64
	miningSerial  int64
	miningTTL     int
	dictionary    uint32
	inConcourse   bool // dictionary belongs to the station rather than the exterior
	concourseKey  int64
	insignia      atomic.Pointer[banner]
	updates       atomic.Uint32
	career
	stats       telemetry
	energyCycle int
	remainderGJ float64
	boostHot    bool
	difficulty  int
	calibrate   int
	Self
	ship                 Entity
	sector               int
	dest                 int
	point, slipEnd       Entity
	hoistRun             bool
	slipStandOff         float64
	slipDock             int64
	blockedCount         int
	cooldown, regenDelay int
	slipTicks            int
	contract             int
	landing              landingStart
	calls                *portBook
	withdrawn            *inboundFlight
	notices              []string
	fresh                bool
	last                 Self
	lastPacket           []byte
}

type profile struct {
	SurveyAtlas                                 *surveyAtlas  `json:"surveyAtlas,omitempty"`
	Coast                                       savedCoast    `json:"coast,omitzero"`
	ResidualGJ                                  float64       `json:"residualGJ,omitempty"`
	SystemSerial                                int64         `json:"deviceSequence,omitempty"`
	Standby                                     []*systemView `json:"standby,omitempty"`
	Devices                                     *systemView   `json:"shipSystems,omitempty"`
	FleetEdition                                int           `json:"fleetEdition,omitempty"`
	PortCalls                                   *portBook     `json:"portCalls,omitempty"`
	ProbeFeed                                   probeFeed     `json:"probeFeed,omitzero"`
	Sleeves                                     compactCases  `json:"probeSleeves,omitzero"`
	HoldEdition                                 int           `json:"holdEdition,omitempty"`
	Optics                                      opticalState  `json:"optics,omitzero"`
	PendingTrace                                int64         `json:"traceUntil,omitempty"`
	Safety                                      safetyLevel   `json:"Safety,omitempty"`
	Rack                                        battery       `json:"Rack,omitzero"`
	Jam                                         int           `json:"Jam,omitempty"`
	Law                                         justice       `json:"Law,omitzero"`
	Face                                        heading       `json:"face,omitzero"`
	Z                                           float64       `json:"Z,omitempty"`
	Change                                      changeRecord  `json:"change,omitzero"`
	PortWindow                                  portRecord    `json:"PortWindow,omitzero"`
	Handoff                                     handoff       `json:"Handoff,omitzero"`
	Entry                                       reception     `json:"Entry,omitzero"`
	Orbit                                       int           `json:"Orbit,omitempty"`
	Citadel                                     int64         `json:"citadel,omitempty"`
	Career                                      *career       `json:"Career,omitempty"`
	Version                                     int
	Sector                                      int
	X, Y                                        float64
	Breach                                      int `json:"breach,omitempty"`
	Credits, Level, Cargo, Hull, Shield, Energy int
	Fit, Blueprints                             int
	Docked                                      bool
	Contract, Progress                          int
	Active                                      bool
	RegenDelay, Cooldown                        int
}

func New() *World {
	portLibrary() // expand the shared static meshes before accepting pilots
	w := &World{millis: func() int64 { return time.Now().UnixMilli() }, now: func() int64 { return time.Now().Unix() }, registry: make(map[string]*pilot), sectors: make([]sector, SectorCount)}
	w.hub.FleetEdition = fleetEdition
	w.hub.FireEdition = fireEdition
	w.hub.names = make(map[string]string)
	w.hub.Network.prepare()
	w.hub.routes = newFreightIndex()
	for i := range w.sectors {
		z := &w.sectors[i]
		z.world = w
		s := &geo.Stars[i]
		z.info = SectorInfo{ID: i, Name: s.Name, Security: s.Security}
		z.basePrice = 105 + ((i*47 + 23) % 65)
		if z.info.Security < .5 {
			z.basePrice += 24
		}
	}
	for i, s := range geo.Stars {
		z := &w.sectors[i]
		for _, dest := range s.Links {
			z.neighbors = append(z.neighbors, w.sectors[dest].info)
		}
	}
	return w
}

func (w *World) home() int {
	// Keep the first pilots together. Once home is populated, distribute
	// arrivals across the same interconnected map, without creating copies.
	if w.sectors[0].population < 24 {
		return 0
	}
	for i := 0; i < SectorCount; i++ {
		w.nextHome = (w.nextHome + 1) % SectorCount
		if w.sectors[w.nextHome].population < SectorLimit {
			return w.nextHome
		}
	}
	return -1
}

// Join restores a server-owned profile or creates a fresh pilot. A sector
// of -1 automatically assigns a starting sector to a fresh pilot.
func (w *World) Join(id, name string, index int, saved []byte) error {
	return w.JoinSession(id, name, index, saved, "")
}

// JoinSession negotiates an immutable per-session encoding before the first publish.
func (w *World) JoinSession(id, name string, index int, saved []byte, format string) error {
	return w.JoinClient(id, name, index, saved, format, 0)
}

// JoinClient gives a new pilot on the slot-aware client a complete
// civilian fitting. Never silently rewrite an existing pilot's loadout.
func (w *World) JoinClient(id, name string, index int, saved []byte, format string, clientBuild int) error {
	return w.join(id, name, index, saved, format, clientBuild, nil)
}

func (w *World) join(id, name string, index int, saved []byte, format string, clientBuild int, choice *EnrollmentChoice) error {
	compact := format == "s1" || format == "s2" || format == "s3"
	w.mu.Lock()
	defer w.mu.Unlock()
	if id == "" || w.registry[id] != nil {
		return errors.New("舰长编号无效或已在线")
	}
	p := &pilot{face: initialHeading, smallOwner: format == "s3", compact: compact, Self: Self{Type: "self", ID: id, Level: 1, Blueprints: 1, Credits: 28500, Energy: 100, Action: "idle"}, ship: Entity{ID: id, Name: name, Kind: "player"}}
	if len(saved) == 0 && clientBuild >= 138 {
		p.setEquipment(civilianFitting(0, 0))
		p.dirty()
	}
	p.setStats()
	p.Hull, p.Shield = p.MaxHull, p.MaxShield
	p.accept()
	orbit := 0
	var savedHull, savedShield int
	var coast savedCoast
	var stopped *systemView
	var rejoinedAt int64
	var lastFlight *flightSave
	if len(saved) > 0 {
		var s profile
		if err := json.Unmarshal(saved, &s); err != nil || !s.readFleet() || s.Version != 1 || s.Sector < 0 || s.Sector >= SectorCount ||
			s.Level < 1 || s.Level > 10 || s.Credits < 0 || s.Credits > maxBalance || s.Contract < 0 || s.Contract >= len(contracts) ||
			!fitsChart(s.Sector, s.Orbit, s.X, s.Y, s.Z) || s.Docked && s.Citadel == 0 && s.Z != 0 {
			return errors.New("航行档案无效")
		}
		if s.SurveyAtlas != nil {
			if !s.SurveyAtlas.valid() {
				return errors.New("近地考察记录无效")
			}
			p.atlas, lastFlight = s.SurveyAtlas.Entries, s.SurveyAtlas.Flying
		}
		// Older version 1 profiles omit both fields and keep the standard fit.
		s.Blueprints |= 1
		if s.Blueprints < 0 || s.Blueprints >= 1<<len(fittings) || s.Fit < 0 || s.Fit >= len(fittings) || s.Blueprints&(1<<s.Fit) == 0 {
			return errors.New("舰船装配档案无效")
		}
		p.Fit, p.Blueprints = s.Fit, s.Blueprints
		if !s.PortCalls.valid() {
			return errors.New("到港记录无效")
		}
		p.calls = s.PortCalls
		if s.Career != nil {
			if !s.Career.valid() {
				return errors.New("生涯档案无效")
			}
			p.career = *s.Career
			p.mind = p.Institute.effects()
			p.Freight = p.Prisms.space() + p.Task.Units + p.Books.Hold.total() + p.Equipment.cargoSpace() + p.Crates.space() + p.Load.space()
			for _, n := range p.Items {
				p.Freight += n
			}
			p.dirty()
		}
		if s.Safety > safetyOff {
			return errors.New("交战保护档案无效")
		}
		p.Safety = s.Safety
		if !s.Law.valid(id) {
			return errors.New("治安计时档案无效")
		}
		if !s.Rack.valid(p) || s.Jam < 0 || s.Jam > longestJam() {
			return errors.New("主回路档案无效")
		}
		p.Rack = s.Rack
		if !p.validEquipment() || !p.validLockers() {
			return errors.New("装配档案无效")
		}
		p.Rack.Switches.Drive = 0 // transient thrust ends when leaving the grid
		p.Combat.Jam = s.Jam
		if s.PendingTrace < 0 || s.PendingTrace > 1<<52 {
			return errors.New("交战追踪计时无效")
		}
		p.PendingTrace = s.PendingTrace
		p.Law = s.Law
		p.Law.expire(w.now())
		if !validPosition(s.Sector, s.Orbit) || s.Docked && s.Citadel == 0 && !hasStation(s.Sector, s.Orbit) || s.Citadel != 0 && (!s.Docked || !validShipBerth(s.Sector+s.Orbit*SectorCount+1, s.Citadel)) {
			return errors.New("轨道位置无效")
		}
		w.restoreCitadels(p, &s)
		p.entry = s.Entry
		if !p.restoreHandoff(s.Handoff, w.gateTime()) {
			return errors.New("星门交接计时无效")
		}
		orbit = s.Orbit
		index = s.Sector
		p.ship.X, p.ship.Y, p.ship.Z = s.X, s.Y, s.Z
		if s.Face != (heading{}) {
			if !s.Face.valid() {
				return errors.New("航向数据无效")
			}
			p.face = s.Face
		}
		p.Level, p.Credits, p.Energy = s.Level, s.Credits, clamp(s.Energy, 0, 100)
		p.setStats()
		if !(s.ResidualGJ >= 0 && s.ResidualGJ < 1) {
			return errors.New("电容余量无效")
		}
		if p.Energy < 100 && p.systemEquipped() {
			p.remainderGJ = s.ResidualGJ
		}
		if !p.fitsFeed(s.ProbeFeed) {
			return errors.New("探针装填档案无效")
		}
		p.feed = s.ProbeFeed
		if s.HoldEdition == 0 && !s.Docked {
			p.primeTube()
		}
		if !p.unpackOldHold(&s) || s.Cargo < 0 || s.Cargo > p.Capacity-p.Freight {
			return errors.New("货舱档案无效")
		}
		savedHull, savedShield = s.Hull, s.Shield
		p.Breach = max(0, s.Breach)
		p.Cargo, p.Hull, p.Shield = s.Cargo, clamp(s.Hull, 1, p.MaxHull), clamp(s.Shield, 0, p.MaxShield)
		p.cooldown, p.regenDelay = clamp(s.Cooldown, 0, 10), clamp(s.RegenDelay, 0, 30)
		p.contract = s.Contract
		p.Mission, p.Goal, p.Reward = "", 0, 0
		if s.Active {
			p.accept()
			p.Progress = clamp(s.Progress, 0, p.Goal)
		}
		if s.Docked {
			p.Docked = true
			p.Action = "docked"
		}
		rejoinedAt = w.gateTime()
		if !p.resumeStandby(s.SystemSerial, s.Standby, rejoinedAt) || !p.resumeSystems(s.Devices, rejoinedAt) {
			return errors.New("舰载系统计时无效")
		}
		if !s.Coast.valid(&s) {
			return errors.New("滑行记录无效")
		}
		coast, stopped = s.Coast, s.Devices
		if !p.restoreOptics(s.Optics, rejoinedAt) {
			return errors.New("光隐计时无效")
		}
		if !p.restoreChange(s.Change, rejoinedAt) {
			return errors.New("驾驶员交接记录无效")
		}
		if !p.resumePortClock(s.PortWindow, rejoinedAt) {
			return errors.New("出入港计时无效")
		}
		p.advanceJobs(w.now())
		p.CD = p.Reuse
	} else if choice != nil {
		index = w.schoolPort()
		if index < 0 {
			return errors.New("归航学区泊位已满，请稍后重试")
		}
		p.registerAt(*choice, index, w.now(), false)
	} else if index == -1 {
		index = w.home()
	}
	if index < 0 || index >= SectorCount {
		return errors.New("星系编号无效或航道已满")
	}
	z := &w.sectors[index]
	if z.population >= SectorLimit {
		return errors.New("该星系交通繁忙，请稍后再试")
	}
	if z.objects == nil {
		z.init()
	}
	if p.entry != (reception{}) && p.entry.Passage == 0 && p.entry.Relay == 0 && exitAt(index, orbit) < 0 {
		dest, ok := legacyGate(index, orbit, &p.ship)
		if !ok {
			return errors.New("旧星门位置无效")
		}
		orbit = gateGrid(index, dest)
		z = z.arrival(orbit)
		z.setApproach(p, gateArrivalKM)
	} else {
		z = z.arrival(orbit)
	}
	// A saved berth belongs to the port, even when its exterior has moved.
	if p.Docked && p.Citadel != 0 {
		z.resumeCitadel(p)
	} else if p.Docked {
		p.ship.X, p.ship.Y, p.ship.Z = z.port.X, z.port.Y, z.port.Z
	}
	if !z.resumeArrival(p) {
		return errors.New("离门状态无效")
	}
	if z.objects[id] != nil {
		return errors.New("此编号已占用")
	}
	if len(saved) == 0 {
		if z.info.Security < .5 {
			p.ship.X, p.ship.Y = z.port.X+1, z.port.Y-1
		}
		// Break up fleets on arrival while keeping the first pilot at origin.
		n := len(z.pilots)
		if n > 0 {
			a := float64(n) * 2.399963
			r := .3 * math.Sqrt(float64(n))
			if z.info.Security < .5 {
				r = min(r, 2)
			}
			p.ship.X += math.Cos(a) * r
			p.ship.Y += math.Sin(a) * r
		}
	}
	w.hub.Lock()
	w.hub.Markets.prints(p.ID).sync(p, w.now())
	if p.room() < 0 || len(p.Jobs)+p.productionLines() > jobLimit {
		w.hub.Unlock()
		return errors.New("随舰蓝图或生产线超出上限")
	}
	if !w.restoreManifest(p, w.now()) {
		w.hub.Unlock()
		return errors.New("封装货舱超出舰船容量")
	}
	if farAddress(orbit) {
		p.grid = z
		if farKind(orbit) == abyss {
			s := w.hub.stage(z.realm(), orbit)
			if s.ID != 0 && s.live(w.now()) {
				z.setSurge(s)
			}
		}
		p.setStats()
		// A clone can have more effective hull or shield in its local weather.
		// Clamp the recorded absolute values only after applying that weather.
		if len(saved) > 0 {
			p.Hull, p.Shield = clamp(savedHull, 1, p.MaxHull), clamp(savedShield, 0, p.MaxShield)
		}
	}
	p.normalizeBreach()
	w.hub.names[id] = name
	w.label(p)
	// Publish a resumed pilot only with the current berth permissions.
	// A peer can submit a lock before either pilot receives a first frame.
	now := w.now()
	if !p.Docked && dockGrid(orbit) {
		// Another object in this grid does not imply that the citadel or
		// a local disruption field has been synchronized yet.
		for id, x := range w.hub.Yards {
			if x.Realm == z.info.ID && x.Way == orbit && z.posts[id] == nil && !x.Indoor && !x.expired(now) {
				z.syncPost(x, now)
			}
		}
	}
	w.hub.collectVacancies(p)
	if farKind(orbit) == operationField {
		w.hub.resumeOperationLink(z, p, now)
	}
	w.hub.Unlock()
	w.registry[id] = p
	z.add(p)
	p.clearSavedFix()
	p.resumeCoast(coast, stopped, rejoinedAt)
	p.recoverPulseTemperature(stopped, rejoinedAt)
	z.resumeDescent(p, lastFlight, now)
	z.refreshTether(p, now)
	return nil
}

func (z *sector) add(p *pilot) {
	z.syncProbes()
	if p.systems != nil && p.systems.wash > 0 && !p.Docked {
		z.applyWash(&p.ship, z.world.hub.nets.tick.Load()+uint64(p.systems.wash))
	}
	if len(p.sampling.rows) > 0 {
		p.sampling.update(z.world.now(), z.realm(), p.Docked || farKind(z.info.Orbit) == abyss, p)
	}
	if p.survey != nil && p.survey.Realm != z.realm() {
		p.survey = nil
	}
	if z.watch != nil {
		z.clearExpiredWatch(z.world.millis())
	}
	z.world.sectors[z.info.ID].population++
	z.attendance(p, true)
	p.offGrid.Store(p.masked())
	p.grid = z
	if schoolSpace(z.info.ID) {
		p.Safety = safetyFull
		p.Invite = challenge{}
		p.inviter = nil
	}
	z.pilots = append(z.pilots, p)
	z.objects[p.ID], z.players[p.ID] = &p.ship, p
	p.dictionary = 0
	p.sector, p.fresh, z.fresh = z.info.ID, true, true
}

func (z *sector) remove(p *pilot) {
	z.leaveDeck(p)
	z.detachLock(&p.ship)
	z.unlinkCarrier(p)
	p.service = mobileBayAccess{}
	p.convoyAccept = nil
	p.PodDeadline = 0
	p.castLoose()
	// Losing a required source breaks continuity even if someone else plugs
	// in before the next one-second site tick. Surplus may cover the loss.
	if p.linkedPrism != 0 && z.lode.Provider == p.linkedPrism {
		z.lode.Power = max(0, z.lode.Power-p.phaseFeed())
		if z.lode.Power < 100 {
			delete(z.charging, p.linkedPrism)
			z.lode.Charging = 0
		}
	}
	p.linkedPrism = 0
	p.PrismBeacon = beaconNotice{}
	p.Crystal = crystalReading{}
	p.Selene = moonReading{}
	if len(z.pilots) == 1 {
		z.biota = nil
		z.flightMap = nil
		z.parcels = nil
		z.charging = nil
	}
	z.standDown(p)
	if z.operator == p.ID {
		z.operator = ""
	}
	delete(z.washed, &p.ship)
	p.haze = disruption{}
	p.resetSignals()
	if len(z.pilots) == 1 {
		z.spectra = nil
		z.projections = nil
		z.radiating = false
	}
	p.lattice = nil
	p.intakes = intakeTimers{}
	p.salvagers = nil
	p.weatherBand = 0
	p.Incoming = nil
	p.detected = nil
	z.withdrawGroup(p)
	z.cancelEffects(p)
	z.dismissPatrol(p)
	p.inviter, p.Invite = nil, challenge{}
	p.listen = nil
	p.practice = nil
	for i, u := range z.pilots {
		if u == p {
			n := len(z.pilots) - 1
			z.pilots[i], z.pilots[n] = z.pilots[n], nil
			z.pilots = z.pilots[:n]
			z.world.sectors[z.info.ID].population--
			z.attendance(p, false)
			break
		}
	}
	if p.launch != nil {
		delete(z.objects, p.launch.ID)
	}
	delete(z.objects, p.ID)
	delete(z.players, p.ID)
	if z.rescue != nil {
		z.leaveRescue(p.ID)
	}
	if midAddress(z.info.Orbit) && len(z.pilots) == 0 && len(z.vacant) == 0 && z.space.hulks == 0 {
		z.world.sectors[z.info.ID].closeGrid(z)
	}
}

func (p *pilot) profile() profile {
	orbit := 0
	if p.grid != nil && (!p.Docked || p.Citadel != 0 || p.grid.port.Kind == "station") {
		orbit = p.grid.info.Orbit
	}
	id := p.sector
	if p.hospital > 0 && p.Docked && validPort(p.hospital-1) {
		id, orbit = (p.hospital-1)%SectorCount, (p.hospital-1)/SectorCount
	}
	devices := p.controlView(true)
	return profile{SurveyAtlas: p.packField(), Coast: p.captureCoast(devices), ResidualGJ: p.storedCharge(), SystemSerial: p.systemSerial, Standby: p.savedStandby(), Devices: devices, FleetEdition: fleetEdition, PortCalls: p.calls, Citadel: p.Citadel, ProbeFeed: p.feed, Sleeves: p.sleeves, HoldEdition: 1, Optics: p.Optics, PendingTrace: p.PendingTrace, Safety: p.Safety, Rack: p.Rack, Jam: p.Combat.Jam, Law: p.Law, Face: p.face, Entry: p.entry, PortWindow: p.savePortClock(), Change: changeRecord{p.Change, p.changeUntil}, Handoff: handoff{p.GateWait, p.handoffUntil}, Orbit: orbit, Career: p.copyCareer(), Version: 1, Sector: id, X: p.ship.X, Y: p.ship.Y, Z: p.ship.Z, Level: p.Level, Credits: p.Credits,
		Fit: p.Fit, Blueprints: p.Blueprints,
		Cargo: p.Cargo, Hull: p.Hull, Breach: p.condition().missing(frameBand), Shield: p.Shield, Energy: p.Energy, Docked: p.Docked, Contract: p.contract, Progress: p.Progress,
		Active: p.Mission != "", RegenDelay: p.regenDelay, Cooldown: p.cooldown}
}

func (s profile) encode() []byte {
	b, _ := json.Marshal(s)
	return b
}

func (w *World) Leave(id string) []byte {
	w.mu.Lock()
	defer w.mu.Unlock()
	p := w.registry[id]
	if p == nil {
		return nil
	}
	p.checkReader(w.now(), true)
	p.grid.interruptTheft(p, w.now())
	p.grid.remove(p)
	delete(w.registry, id)
	return p.profile().encode()
}

func (w *World) Save(id string) []byte {
	w.mu.RLock()
	defer w.mu.RUnlock()
	p := w.registry[id]
	if p == nil {
		return nil
	}
	z := p.grid
	z.Lock()
	defer z.Unlock()
	return p.profile().encode()
}

func (w *World) Sector(id string) int {
	w.mu.RLock()
	defer w.mu.RUnlock()
	if p := w.registry[id]; p != nil {
		return p.sector
	}
	return -1
}

func (w *World) Neighbors(id string) []string {
	w.mu.RLock()
	defer w.mu.RUnlock()
	p := w.registry[id]
	if p == nil {
		return nil
	}
	z := p.grid
	ids := make([]string, 0, len(z.pilots))
	for _, u := range z.pilots {
		ids = append(ids, u.ID)
	}
	return ids
}

func (w *World) Rename(id, name string) {
	w.mu.Lock()
	defer w.mu.Unlock()
	if p := w.registry[id]; p != nil {
		z := p.grid
		z.Lock()
		p.ship.Name = name
		z.attendance(p, true)
		w.hub.Lock()
		w.hub.names[id] = name
		w.hub.Unlock()
		z.Unlock()
	}
}

// A non-empty answer is private to the issuing connection. Most commands
// only change the next scene. Cargo transfers acknowledge a whole manifest.
func (w *World) Command(id string, c Command) []byte {
	if c.Op == "operations" {
		return w.operations(id, c)
	}
	if c.Op == "explore" {
		return w.explore(id, c)
	}
	var reply []byte
	if fleetTransit(c.Op) || c.Op == "workshop" && c.Work != nil && (c.Work.Action == "swap" || c.Work.Action == "retire" || c.Work.Action == "yardSignal") {
		w.mu.Lock()
		defer w.mu.Unlock()
	} else {
		w.mu.RLock()
		defer w.mu.RUnlock()
	}
	if p := w.registry[id]; p != nil {
		z := p.grid
		z.Lock()
		if p.hospital != 0 {
			z.Unlock()
			return nil
		}
		if c.Op == "descent" {
			reply = z.landingCommand(p, c, w.now())
			z.Unlock()
			return reply
		}
		if p.nearFlight != nil && c.Op != "systemReadings" && c.Op != "fireBands" && c.Op != "safety" {
			p.flightHeld()
			z.fresh = true
			z.Unlock()
			return nil
		}
		if c.Op == "fireBands" {
			reply = z.readBands(p, c)
			z.Unlock()
			return reply
		}
		if c.Op == "sweep" {
			z.requestSweep(p, c)
			z.Unlock()
			return nil
		}
		now := w.now()
		if p.workDue() {
			p.advanceJobs(now)
		}
		w.checkManifest(p, now)
		energy, cd := p.Energy, p.Reuse
		if c.Op == "systemReadings" {
			reply = z.readSystems(p, c.Target, now)
		} else if c.Op == "locations" {
			reply = z.locations(p, c, now, true)
		} else if c.Op == "safety" {
			z.changeSafety(p, c)
		} else if c.Op == "aidCheck" {
			reply = z.checkAssistance(p, c, now)
		} else if c.Op == "duel" {
			z.challengeOrder(p, c, now)
		} else if p.transferBlocked(c) || z.veilBlock(p, c) || z.restricted(p, c) || z.held(p, c.Op, now) {
			// Reject before any command can cancel the existing course.
		} else if p.Shuttle.Total > 0 && !(c.Op == "shuttle" && c.Mode == "cancel") {
			p.notice("客运途中，请等候抵达或取消行程")
		} else if c.Op == "gunnery" {
			p.fresh = true
			if why := z.deckOrder(p, c, now); why != "" {
				p.notice(why)
			}
		} else if p.capsuleBlocks(c, now) {
			// Reject before a station service can resolve a ship-only order.
		} else if c.Op == "gunFeed" {
			if why := p.feedGuns(c, now); why != "" {
				p.notice(why)
			}
		} else if c.Op == "transferOrbit" && c.Mode == "campaign" {
			z.warFlight(p, c, now)
		} else if c.Op == "miningLens" {
			if why := p.sliceGlass(c, now); why != "" {
				p.notice(why)
			}
		} else if fleetTransit(c.Op) {
			reply = z.orderTransit(p, c, now)
		} else if c.Op == "podDestruct" {
			z.orderDestruction(p, c)
		} else if c.Op == "eject" || c.Op == "boardEmpty" {
			if reason := z.shipOrder(p, c, now); reason != "" {
				p.notice(reason)
			}
		} else if c.Op == "collectBerth" {
			if c.Ref > 0 && c.Mode == "hangar" && c.Origin == p.berth()+1 && c.Item == p.Active {
				p.collectBerthCargo(c.Ref)
			}
		} else if c.Op == "starter" {
			p.requestStarter(c, now)
		} else if c.Op == "leaveShip" {
			p.leaveShip(c, now)
		} else if c.Op == "shuttle" || c.Op == "passenger" {
			p.requestShuttle(c, now)
		} else if p.citadelBlock(c) {
			// Never resolve a dynamic hangar as the system's NPC market.
		} else if c.Op == "air" {
			reply = z.wingReply(p, c, now)
		} else if c.Op == "workshop" {
			reply = z.workbench(p, c, now, true)
		} else if c.Op == "parcel" {
			reply = z.parcelOrder(p, c, now)
		} else if c.Op == "press" {
			reply = z.pressOrder(p, c, now)
		} else if c.Op == "stow" {
			reply = z.stow(p, c, now)
		} else if !z.harbourCommand(p, c) && !z.raceCommand(p, c) && !z.transitCommand(p, c) && !z.packetCommand(p, c, now) && !z.haulCommand(p, c, now) && !z.careerCommand(p, c, now) && !z.tradeCommand(p, c, now) && !z.networkCommand(p, c, now) {
			z.command(p, c)
		}
		if p.practice != nil {
			p.checkThrust()
		}
		if p.launch != nil {
			z.checkLaunch(p, c.Op == "stop")
		}
		// The bypass coil starts without broadcasting a target or
		// giving up the pilot's post-transit protection.
		drained := energy != p.Energy && !p.screenOrder(c)
		if p.receiving() && (p.Action != "idle" || p.Fire != "" || p.Sensors.Fire != "" || p.Sensors.Link != "" || drained || cd != p.Reuse || p.SectorScan != 0) {
			p.unmoor()
		}
		if p.grid == z {
			if p.PortClock.Guard > 0 && (drained || cd != p.Reuse || p.SectorScan != 0) {
				p.uncover()
			}
			if p.Engine.Grace > 0 && (drained || cd != p.Reuse || p.SectorScan != 0) {
				p.releaseJump(now)
			}
			z.refreshTether(p, now)
		}
		p.checkReader(now, false)
		p.fresh, z.fresh = true, true
		z.Unlock()
	}
	return reply
}

// Tick advances physics and broadcasts the current state. Sector workers
// may call send concurrently. The bytes are immutable. Do not reenter World
// from the callback, which runs under the sector and membership locks.
func (w *World) Tick(send func(string, []byte)) { w.Step(send, 1) }

// Step runs one 200 ms physics step. every controls network decimation only.
// Different sector phases spread the send load uniformly over time.
// The same callback restrictions apply as for Tick.
func (w *World) Step(send func(string, []byte), every int) {
	w.advanceStep(send, nil, every)
}

const StepLanes = 24

type LaneSet [StepLanes]func(string, []byte)

// StepBatched lets the transport collect immutable frames in disjoint
// lanes. The callbacks run before the membership lock is released, so a
// later reconnect will never inherit the old session's buffered packets.
func (w *World) StepBatched(lanes *LaneSet, every int) {
	w.advanceStep(nil, lanes, every)
}

func (w *World) advanceStep(send func(string, []byte), lanes *LaneSet, every int) {
	w.step.Lock()
	defer w.step.Unlock()
	w.frame++
	w.sampled = w.millis()
	if w.frame%25 == 0 {
		w.sweepWrecks()
	}
	every = max(every, 1)
	w.mu.RLock()
	w.ageProbes(w.frame)
	if w.frame%5 == 0 {
		w.hub.Lock()
		w.hub.expireRuins(w.now())
		w.settleAlliances(w.now())
		w.hub.Unlock()
	}
	if len(w.registry) == 0 && w.loadedGrids.Load() == 0 {
		w.settleCampaigns(w.now())
		w.mu.RUnlock()
		return
	}
	n := min(StepLanes, runtime.GOMAXPROCS(0), 1+len(w.registry)/512)
	var workers sync.WaitGroup
	jumps := make([][]*pilot, n)
	var idle [StepLanes][]*sector
	work := func(worker int) {
		push := send
		if lanes != nil {
			push = lanes[worker]
		}
		for start := worker * 16; start < SectorCount; start += n * 16 {
			for i := start; i < start+16; i++ {
				root := &w.sectors[i]
				due := (w.frame+uint64(i))%uint64(every) == 0
				root.simulate(w.frame, &jumps[worker], push, due)
				if root.population > len(root.pilots) || w.loadedGrids.Load() > 0 {
					for _, grid := range root.deep {
						watch := len(grid.pilots) == 0 && grid.ballistic.Load()
						grid.simulate(w.frame, &jumps[worker], push, due)
						if watch && !grid.ballistic.Load() {
							idle[worker] = append(idle[worker], grid)
						}
					}
					for _, grid := range root.outer {
						if grid != nil && (len(grid.pilots) > 0 || grid.ballistic.Load()) {
							grid.simulate(w.frame, &jumps[worker], push, due)
						}
					}
				}
				// Answer requests only after every occupied grid has advanced
				// to this frame. No grid or pilot is transferred before delivery.
				if root.requested.Swap(false) {
					root.answerSweeps(push)
				}
			}
		}
	}
	for i := 1; i < n; i++ {
		workers.Add(1)
		go func() { defer workers.Done(); work(i) }()
	}
	work(0)
	workers.Wait()
	if w.frame%5 == 0 {
		w.notifyOrbits()
	}
	w.settleCampaigns(w.now())
	w.mu.RUnlock()
	// A temporary grid can become vacant between release and detonation.
	// Retire it under the membership lock, after checking for a fresh arrival.
	for _, grids := range idle[:n] {
		if len(grids) == 0 {
			continue
		}
		w.mu.Lock()
		for _, z := range grids {
			root := &w.sectors[z.info.ID]
			if root.deep[z.info.Orbit] == z && midAddress(z.info.Orbit) && len(z.pilots) == 0 && len(z.vacant) == 0 && z.space.hulks == 0 {
				root.closeGrid(z)
			}
		}
		w.mu.Unlock()
	}
	for _, batch := range jumps {
		if len(batch) == 0 {
			continue
		}
		w.mu.Lock()
		for _, p := range batch {
			// A disconnect, retarget, or destruction can cancel a queued jump.
			if w.registry[p.ID] != p || w.completeShuttle(p) || w.transferOrbit(p) {
				continue
			}
			if p.Action != "jump" || p.handoffLeft() > 0 || p.Docked || p.grid.gateFor(p.dest) == nil || p.Target != p.grid.gate.ID || distance(&p.ship, &p.grid.gate) > gateUseKM+1e-6 {
				continue
			}
			if why := capitalEntry(p.Active, p.dest); why != "" {
				p.stop()
				p.notice(why)
				continue
			}
			from, to := p.grid, &w.sectors[p.dest]
			if to.population >= SectorLimit {
				p.stop()
				p.notice("目的地航道已满")
				continue
			}
			if to.objects == nil {
				to.init()
			}
			to = to.arrival(gateGrid(p.dest, p.sector))
			if to.gateFor(p.sector) == nil {
				p.stop()
				p.notice("对侧星门不可用")
				continue
			}
			// The simulation has already published frame N. The next
			// observable frame on both grids is N+1. Emit only after
			// every capacity and endpoint check has succeeded.
			frame := w.frame + 1
			if b := p.launch; b != nil {
				if p.Pilotage.Phase == "jump" && distance(&b.Entity, &from.gate) <= gateUseKM {
					from.launchJump(p, frame, false)
				} else {
					from.dismiss(p, false)
				}
			}
			from.lightGate(frame, w.sampled, p.ID, p.ship.X, p.ship.Y, p.ship.Z, p.Class, false, false)
			from.remove(p)
			to.add(p)
			p.endCombat()
			p.stop()
			p.rest()
			to.receive(p)
			if p.launch != nil {
				to.launchJump(p, frame, true)
			}
			p.recordPassage(from, to, w.sampled)
			to.trialArrival(p, from)
			to.lightReceiver(frame, w.sampled)
			p.dirty()
			p.progress("jump", 1)
			p.notice("已抵达 " + to.info.Name)
		}
		w.mu.Unlock()
	}
}

func (z *sector) publish(send func(string, []byte), due bool) {
	z.entities = z.entities[:0]
	due = due || z.visibilityChanged
	z.visibilityChanged = false
	now := z.world.now()
	normalize := func(e Entity) Entity {
		e.Flag, e.Immortal = z.disposition(&e, now)
		// A glancing contact may fall wholly between two regular
		// snapshots. Share this corner for any ship on this grid.
		if e.Wake[3]&glanced != 0 {
			due = true
		}
		// Quantize through an integer so JSON and the binary coordinates
		// agree even as moving ships cross the origin (-0 versus +0).
		if e.Z != 0 {
			e.Z = math.Round(e.Z*100) / 100
		}
		e.X, e.Y = float64(int(math.Round(e.X*100)))/100, float64(int(math.Round(e.Y*100)))/100
		return e
	}
	show := func(e Entity) { z.entities = append(z.entities, normalize(e)) }
	if z.port.Kind != "" {
		show(z.port)
	}
	if z.gate.Kind != "" {
		show(z.gate)
	}
	z.showPosts(show)
	z.showProbes(show)
	z.showOrdnance(show)
	if z.linkNode != nil {
		show(*z.linkNode)
	}
	for _, v := range z.vacant {
		show(v.Body)
	}
	if z.cells != nil {
		show(*z.cells)
	}
	if z.border != nil {
		z.relay.Badge = z.border.Name
		show(z.relay)
	}
	for i := range z.crew {
		if z.crew[i].HP > 0 {
			show(z.crew[i].helm.visibleMotion(z.crew[i].Entity))
		}
	}
	for i := range z.rocks {
		if z.rocks[i].HP > 0 {
			show(z.rocks[i].Entity)
		}
	}
	if z.armada != nil {
		z.armada.show(show)
	}
	if z.assault != nil {
		z.assault.show(show)
	}
	z.showPortShips(show)
	for _, a := range z.patrols {
		show(a.helm.visibleMotion(a.Entity))
	}
	for _, e := range z.liners {
		if e != nil {
			show(*e)
		}
	}
	var cuts []orePulse
	if f := z.field; f != nil && f.last.current(z.world.frame) {
		cuts = append(cuts, f.last)
	}
	var links map[string]shoreLink
	hasGuests := false
	for _, p := range z.pilots {
		// Rescue has restored the hull but has not yet committed its
		// membership change. The first visible dock belongs to the port.
		if p.Docked && p.Citadel == 0 && (z.port.Kind != "station" || p.hospital != 0) {
			continue
		}
		z.showGroup(p, show)
		if a := p.escortGuard; a != nil {
			show(a.helm.visibleMotion(a.Entity))
		}
		if m := p.Mining; m.Taken > 0 && (p.Sensors.Extracting || m.Result == "quota" || m.Result == "full") {
			cue := orePulse{Ship: p.ID, Rock: m.Target, At: p.lastCut, High: m.Cost == miningHighCost}
			if cue.current(z.world.frame) {
				cuts = append(cuts, cue)
			}
		}
		p.Comms = p.updates.Load()
		if p.Docked {
			if p.Citadel != 0 {
				z.addGuest(p.Citadel, normalize(p.flightEntity()))
			} else {
				hasGuests = true
			}
		} else if !p.masked() {
			if p.sheltered() {
				if links == nil {
					links = make(map[string]shoreLink)
				}
				links[p.ID] = shoreLink{Source: p.Tether.Source, Repair: p.Tether.Repair, Guard: p.Tether.Guard != 0, Departure: p.PortClock.Guard > 0}
			}
			show(p.flightEntity())
		}
		if p.launch != nil {
			show(p.launch.helm.visibleMotion(p.launch.Entity))
		}
	}
	var post *watchReading
	if z.watch != nil {
		a := z.watch.hull
		show(a.helm.visibleMotion(a.Entity))
		post = &z.watch.watchReading
	}
	z.drawSpace(show)
	z.drawConvoy(show)
	if r := z.rescue; r != nil {
		show(r.helm.visibleMotion(r.ship))
	}
	home := &z.world.sectors[z.info.ID]
	hazards, fields := z.activeFields()
	scene := Scene{Navigation: z.navigation, Nodes: z.nodeContacts(), Fields: fields, Hazards: hazards, Tethers: links, Reef: z.enclaveForm, Watch: post, Local: home.locals, localRevision: home.localRevision, Flashes: z.recentFlashes(z.world.frame), Signals: z.signalsInFlight(), Cuts: cuts, Rescue: z.rescueView(), Lights: z.foldLights(z.world.frame), Pulses: z.recentPulses(z.world.frame), Lines: sailings()[z.info.ID], Weather: z.weather, Traffic: z.traffic(), Convoy: z.convoyView(), Sampled: z.world.sampled, Frame: z.world.frame, Zone: z.sceneTerritory(), Effects: z.effects, Skims: z.skims, Rift: z.state(), Type: "scene", Sector: z.info, Neighbors: z.neighbors, Entities: z.entities, Price: z.price()}
	scene.Armada = z.armada.report()
	scene.Siege = z.assault.report(z)
	// Build the public portion first. Docked guests use a shared suffix,
	// never a separate copy for every guest. The exterior descriptor must
	// not advertise even a stale ship signature when a pilot enters port.
	if z.separate() {
		scene.Local = nil
		scene.Traffic = nil
		scene.Lines = nil
		scene.Neighbors = []SectorInfo{}
		scene.Flashes = nil
	}
	outside := len(z.entities)
	if hasGuests {
		for _, p := range z.pilots {
			if p.Docked {
				show(p.flightEntity())
			}
		}
		scene.Entities = z.entities[:outside:outside]
	} else {
		z.concourse = nil
	}
	space := sceneFeed{stream: &z.stream}
	station := sceneFeed{stream: z.concourse}
	for _, p := range z.pilots {
		if p.Docked && p.Citadel == 0 && (z.port.Kind != "station" || p.hospital != 0) {
			continue
		}
		if !due && !p.fresh && len(p.notices) == 0 && p.battle == nil {
			continue
		}
		if p.masked() {
			z.sendReception(send, p, scene, normalize)
		} else if p.Docked && p.Citadel != 0 {
			z.quayHalls[p.Citadel].publish(send, p, scene)
		} else if p.Docked {
			scene.Entities = z.entities
			station.publish(send, p, &scene)
			scene.Entities = z.entities[:outside:outside]
		} else {
			space.publish(send, p, &scene)
		}
		p.normalizeBreach()
		p.Pier = z.readDeparture(p)
		z.readDefence(p)
		p.CellFraction = 0
		if p.stats.Equipment != nil && p.Energy < 100 {
			p.CellFraction = p.remainderGJ
		}
		p.Duty = z.duty(p.ID)
		p.Claim = z.claimBand(p)
		p.Distortion = p.haze.report()
		p.DefenseDeck = z.deckReading(p, now, z.world.gateTime())
		p.Systems = p.controlView(false)
		p.Waves = z.readSignals(p)
		p.Reclaim = p.highRings(z.launchFrame)
		p.Antenna = z.postLive(p, z.world.now())
		p.Reagent = z.siloInfo(p, z.world.now())
		p.Interdiction = z.readNet(p, z.world.now())
		p.OreBay = p.mineralGauge()
		p.Crystal = z.lode
		p.Selene = z.moonCargo(p)
		p.PrismBeacon = z.prismBeacon
		if p.Crystal.First != 0 {
			p.Crystal.Held = p.minedUnits(rainbowStone)
			p.Crystal.Room = p.crystalRoom()
		}
		if p.linkedPrism > 0 && farKind(z.info.Orbit) == prismField {
			p.Crystal.Linked = p.linkedPrism
		}
		p.Descent = z.publicAir(p)
		p.Picket = nil
		if p.Descent == nil && farKind(z.info.Orbit) == observationOrbit {
			p.Picket = z.ringThreat(p, now)
		}
		p.Footprint = p.currentFootprint()
		p.Helm = p.helmReading()
		p.Tether.Work = p.shoreSchedule()
		if p.practice == nil {
			p.LightRun = nil
		} else if p.LightRun == nil || *p.LightRun != p.practice.harbourReading {
			sample := p.practice.harbourReading
			p.LightRun = &sample
		}
		if p.Self != p.last {
			p.last = p.Self
			p.lastPacket = p.Self.packet(p.smallOwner)
		}
		send(p.ID, p.lastPacket)
		p.dispatchBattle(send)
		for _, msg := range p.notices {
			data, _ := json.Marshal(Notice{Type: "notice", Text: msg})
			send(p.ID, data)
		}
		p.fresh = false
		p.notices = nil
	}
	z.finishHalls()
	z.concourse = station.stream
	z.fresh = false
}

// Snapshot takes a transaction-consistent cut of all active profiles. Copy
// only values while locked; JSON encoding must not pause physics or commands.
func (w *World) Snapshot() map[string][]byte { data, _ := w.Checkpoint(); return data }

type CaptureTimes struct {
	Profiles int64 `json:"profilesMs"`
	Ledger   int64 `json:"ledgerMs"`
	Encode   int64 `json:"encodeMs"`
}

func (w *World) CaptureTimes() *CaptureTimes                      { return w.persist.Load() }
func (w *World) Checkpoint() (map[string][]byte, json.RawMessage) { return w.Freeze()() }

// Freeze is the in-memory API for backups and comparisons. The live
// store calls Capture directly and writes individual rows to a bounded
// buffer instead of materializing a second copy of all profiles.
func (w *World) Freeze() func() (map[string][]byte, json.RawMessage) {
	image := w.Capture()
	return func() (map[string][]byte, json.RawMessage) {
		out := make(map[string][]byte, len(image.rows))
		for i := range image.rows {
			r := &image.rows[i]
			out[r.id] = r.data.encode()
		}
		result := image.ledger.encode()
		image.Finish()
		return out, result
	}
}

// Capture holds the membership lock while the cross-sector snapshot is
// taken. Slices that may change detach eagerly, journals and market books
// detach before a subsequent destructive write. No serialization or disk
// I/O takes place under the lock.
func (w *World) Capture() *Image {
	w.mu.RLock()
	size := len(w.registry)
	w.mu.RUnlock()
	rows := make([]pilotRow, size, size+128)
	w.mu.Lock()
	start := time.Now()
	if count := len(w.registry); count > cap(rows) {
		rows = make([]pilotRow, count)
	} else {
		rows = rows[:count]
	}
	n := min(8, runtime.GOMAXPROCS(0), 1+len(rows)/3000)
	var wg sync.WaitGroup
	// Each worker owns a disjoint range of rows, including sectors that
	// had a rapid change in membership before the write lock was taken.
	cursor := 0
	for worker := 0; worker < n; worker++ {
		lo, hi, offset := worker*SectorCount/n, (worker+1)*SectorCount/n, cursor
		for i := lo; i < hi; i++ {
			cursor += w.sectors[i].population
		}
		wg.Add(1)
		go func() {
			defer wg.Done()
			for i := lo; i < hi; i++ {
				w.sectors[i].eachPilot(func(p *pilot) {
					rows[offset] = pilotRow{id: p.ID, data: p.profile()}
					offset++
				})
			}
		}()
	}
	wg.Wait()
	taken := time.Now()
	w.hub.Lock()
	w.hub.refreshDefense(w.now())
	snapshot := w.hub.frozen()
	if len(snapshot.Probes) > 0 {
		// Live durations advance in simulation ticks. Only the gap between
		// checkpoints and restoration is measured on the civil clock.
		stamp := w.gateTime()
		for id, p := range snapshot.Probes {
			p.Ends = stamp + int64(p.Left)*TickMS
			snapshot.Probes[id] = p
		}
	}
	w.hub.Unlock()
	w.mu.Unlock()
	ready := time.Now()
	return &Image{rows: rows, ledger: snapshot, persist: &w.persist, start: start, taken: taken, ready: ready}
}
