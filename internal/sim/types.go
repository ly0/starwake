// Package sim implements the authoritative shared world. Transport owns sessions.
package sim

const SectorCount = 4096
const SectorLimit = 128
const TickMS = 200

// Command is a requested action. The connection supplies the pilot ID.
// The full wire format is in docs/gameplay.md. Value is the destination
// sector for jump or the unit count for trade, give, transfer, buy and sell.
// For offer, X is the quantity and Value the unit price. For trade, Y must
// match the listing price so a repriced order cannot fill silently.
type Command struct {
	Formation WingPlan         `json:"formation,omitzero"`
	Wings     []wingSelection  `json:"wings,omitempty"`
	Charge    int              `json:"charge,omitempty"`
	Pins      *locationRequest `json:"pins,omitempty"`
	Party     []string         `json:"-"` // Supplied only by the transport's current roster.
	Work      *workRequest     `json:"work,omitempty"`
	Parcel    *parcelRequest   `json:"parcel,omitempty"`
	Mills     []millOrder      `json:"mills,omitempty"`
	Press     *pressRequest    `json:"press,omitempty"`
	Parts     [][2]int         `json:"parts,omitempty"`
	Trade     int64            `json:"trade,omitempty"`
	Training  *trainingBid     `json:"training,omitempty"`
	Fitting   *fittingBid      `json:"fitting,omitempty"`
	Stow      *StowPlan        `json:"stow,omitempty"`
	Refit     *RefitBid        `json:"refit,omitempty"`
	RangeKM   int              `json:"rangeKm,omitempty"`
	Lane      int              `json:"lane,omitempty"`
	Pulse     int              `json:"pulse,omitempty"`
	RunID     int64            `json:"runId,omitempty"`
	Origin    int              `json:"origin,omitempty"`
	Mode      string           `json:"mode,omitempty"`
	Note      string           `json:"note,omitempty"`
	Item      int              `json:"item,omitempty"`
	Slot      int              `json:"slot,omitempty"`
	Price     int              `json:"price,omitempty"`
	Ref       int64            `json:"ref,omitempty"`
	Op        string           `json:"op"`
	Target    string           `json:"target,omitempty"`
	Targets   []string         `json:"targets,omitempty"` // Ordered local sensor selection, never an attack.
	X         float64          `json:"x,omitempty"`
	Y         float64          `json:"y,omitempty"`
	Z         float64          `json:"z,omitempty"`
	Value     int              `json:"value,omitempty"`
}

type Entity struct {
	aux        *stationCell  // per-hull NPC bus, never copied into the wire format
	Silo       *siphonReport `json:"silo,omitempty"`
	Chain      *linkDisplay  `json:"chain,omitempty"`
	peakShield int
	framesLost int
	// Only gates have a transit boundary. The entity coordinates and
	// collision meshes always retain the real centre in kilometre space.
	RimM      int      `json:"rimM,omitempty"`
	Principal string   `json:"principal,omitempty"`
	Immortal  bool     `json:"immortal,omitempty"`
	Machinery string   `json:"machinery,omitempty"` // Visible plant only. No fittings or fuel totals.
	Flag      string   `json:"flag,omitempty"`
	Wake      wake     `json:"wake,omitzero"`
	Touch     [3]int32 `json:"touch,omitzero"` // Coarse 10 m cell. Only during a deflection.
	Face      heading  `json:"face,omitzero"`
	Fire      string   `json:"fire,omitempty"`
	Barrier   bool     `json:"barrier,omitempty"`
	Flare     bool     `json:"flare,omitempty"`
	Lifetime  int      `json:"ttl,omitempty"`
	Class     int      `json:"class,omitempty"`
	Livery    int      `json:"livery,omitempty"`
	Variant   int      `json:"variant,omitempty"`
	Badge     string   `json:"badge,omitempty"`
	Docked    bool     `json:"docked,omitempty"`
	Offer     int      `json:"offer,omitempty"`
	Units     int      `json:"units,omitempty"`
	ID        string   `json:"id"`
	Name      string   `json:"name"`
	Kind      string   `json:"kind"` // station, pirate, guard, trader, asteroid, gate, player
	X         float64  `json:"x"`    // km
	Y         float64  `json:"y"`
	Z         float64  `json:"z,omitempty"` // km above the local traffic plane
	HP        int      `json:"hp,omitempty"`
	MaxHP     int      `json:"maxHp,omitempty"`
	Shield    int      `json:"shield,omitempty"`
	Action    string   `json:"action,omitempty"`
	Target    string   `json:"target,omitempty"`
}

type SectorInfo struct {
	Family   *nebularFamily `json:"family,omitempty"`
	Orbit    int            `json:"orbit,omitempty"`
	ID       int            `json:"id"`       // 0 is home
	Name     string         `json:"name"`     // home 曙光星系
	Security float64        `json:"security"` // e.g. 0.9 home, <0.5 PvP
}

type Impact struct {
	Wreck  string      `json:"wreck,omitempty"`
	Ring   int         `json:"ring,omitempty"`
	Burst  *fireZone   `json:"burst,omitempty"`
	Parts  healthBands `json:"parts,omitzero"`
	Seq    uint64      `json:"seq"`
	Source string      `json:"source"`
	Victim string      `json:"victim"`
	Amount int         `json:"amount"`
	Effect string      `json:"effect"`
	X      float64     `json:"x"`
	Y      float64     `json:"y"`
	Z      float64     `json:"z,omitempty"`
	ticks  int
}

// A public field describes visible machinery only. A spectator cannot
// recover the fitting, cargo, destination, roster or target from this.
type hullField struct {
	Left   int    `json:"left,omitempty"`
	Target string `json:"target,omitempty"`
	Tuned  bool   `json:"tuned,omitempty"`
	Ship   string `json:"ship"`
	Kind   string `json:"kind"`
	Charge int    `json:"charge,omitempty"` // percentage of micro jump spool
	Radius int    `json:"radius,omitempty"` // actual projected radius in m
}
type Scene struct {
	Armada        *fleetReport         `json:"armada,omitempty"`
	Siege         *siegeReport         `json:"siege,omitempty"`
	Nodes         []nodeSignal         `json:"nodes,omitempty"`
	Fields        []hullField          `json:"fields,omitempty"`
	Hazards       []fireZone           `json:"hazards,omitempty"`
	Tethers       map[string]shoreLink `json:"tethers,omitempty"`
	Local         []localPilot         `json:"local,omitempty"`
	localRevision uint64
	Navigation    *navNotice     `json:"navigation,omitempty"`
	Watch         *watchReading  `json:"watch,omitempty"`
	Flashes       []gateFlash    `json:"flashes,omitempty"`
	Signals       []resonance    `json:"signals,omitempty"`
	Cuts          []orePulse     `json:"cuts,omitempty"`
	Rescue        *rescueStatus  `json:"rescue,omitempty"`
	Lights        []FoldLight    `json:"lights,omitempty"`
	Pulses        []GatePulse    `json:"pulses,omitempty"`
	Lines         []*packetLine  `json:"lines,omitempty"`
	Reception     map[string]int `json:"reception,omitempty"`
	Weather       *plasmaWeather `json:"weather,omitempty"`
	Traffic       []int          `json:"traffic,omitempty"`
	Sampled       int64          `json:"sampled"`
	Type          string         `json:"type"` // "scene"
	Frame         uint64         `json:"frame"`
	Zone          *territory     `json:"zone,omitempty"`
	Sector        SectorInfo     `json:"sector"`
	Neighbors     []SectorInfo   `json:"neighbors"`
	Entities      []Entity       `json:"entities"`
	Price         int            `json:"price"` // ore sell per unit
	Skims         []Skim         `json:"skims,omitempty"`
	Effects       []Impact       `json:"effects,omitempty"`
	Reef          int            `json:"reef,omitempty"`
	Rift          *raidState     `json:"rift,omitempty"`
	Convoy        *crossing      `json:"convoy,omitempty"`
}

// A short-lived, private receipt for a requested arrival range. The
// coordinates in millimetres describe the actual transfer, before any
// subsequent simulation step, including collision or sublight braking.
type emergenceFix struct {
	Frame  uint64   `json:"frame"`
	System int      `json:"system"`
	From   int      `json:"from"`
	To     int      `json:"to"`
	KM     int      `json:"km"`
	Lane   int      `json:"lane"`
	Hub    string   `json:"hub"`
	Point  [3]int32 `json:"point"`
}

type Self struct {
	// The compact transport identifies the private record by this first field.
	Type         string           `json:"type"` // "self"
	Picket       *incomingLock    `json:"picket,omitempty"`
	Descent      *descentView     `json:"descent,omitempty"`
	Footprint    fieldStamp       `json:"footprint,omitzero"`
	DefenseDeck  *deckStatus      `json:"defenseDeck,omitempty"`
	Systems      *systemView      `json:"systems,omitempty"`
	Waves        *waveReport      `json:"waves,omitempty"`
	PodDeadline  int64            `json:"podDeadline,omitempty"`
	DockEntry    *dockEntry       `json:"dockEntry,omitempty"`
	Tether       tetherReading    `json:"tether,omitzero"`
	Citadel      int64            `json:"citadel,omitempty"`
	Pier         pierAdvice       `json:"pier,omitzero"`
	DockName     string           `json:"dockName,omitempty"`
	Shuttle      passengerTrip    `json:"shuttle,omitzero"`
	Reclaim      *[]salvageRing   `json:"reclaim,omitempty"`
	Distortion   signalEffects    `json:"distortion,omitzero"`
	PrismBeacon  beaconNotice     `json:"prismBeacon,omitzero"`
	Selene       moonReading      `json:"selene,omitzero"`
	Crystal      crystalReading   `json:"crystal,omitzero"`
	Reagent      siphonLock       `json:"reagent,omitzero"`
	Antenna      postProgress     `json:"antenna,omitzero"`
	Optics       opticalState     `json:"optics,omitzero"`
	SlingMS      int              `json:"slingMS,omitempty"`
	CellFraction float64          `json:"cellFraction,omitempty"`
	Incoming     *[]contactNotice `json:"incoming,omitempty"`
	Rack         battery          `json:"rack,omitzero"`
	Combat       monitor          `json:"combat,omitzero"`
	Safety       safetyLevel      `json:"safety,omitempty"`
	Law          justice          `json:"law,omitzero"`
	Invite       challenge        `json:"invite,omitzero"`
	Duty         watch            `json:"duty,omitzero"`
	OreBay       oreGauge         `json:"oreBay,omitzero"`
	Mining       miningCycle      `json:"mining,omitzero"`
	Sensors      sensorBank       `json:"sensors,omitzero"`
	Claim        claimBand        `json:"claim,omitzero"`
	Manifest     int64            `json:"manifest,omitempty"`
	Sealed       int              `json:"sealed,omitempty"`
	Arrival      int64            `json:"arrival,omitempty"`
	Comms        uint32           `json:"comms,omitempty"`
	Revision     uint64           `json:"rev,omitempty"`
	Class        int              `json:"class,omitempty"`
	Freight      int              `json:"freight,omitempty"`
	Fire         string           `json:"fire,omitempty"`
	AttackRange  float64          `json:"reach,omitempty"`
	Cooldown     int              `json:"cooldown,omitempty"`
	CD           [4]int           `json:"cd,omitzero"`
	Signal       int              `json:"signal,omitempty"`
	Sync         int              `json:"sync,omitempty"`
	ScanTotal    int              `json:"scanTotal,omitempty"`
	Flare        int              `json:"flare,omitempty"`
	Barrier      int              `json:"barrier,omitempty"`

	// Requested radius for orbit / hold, or beacon range during a manual
	// spool / cross. The normal course transition clears this private field.
	OrbitKM   int       `json:"orbitKm,omitempty"`
	GateMode  string    `json:"gateMode,omitempty"`
	GateWait  int       `json:"gateWait,omitempty"`
	PortClock portClock `json:"portClock,omitzero"`
	Change    handover  `json:"change,omitzero"`
	Lane      int       `json:"lane,omitempty"`
	// The point is a private, immutable copy of a confirmed logbook entry.
	// Never put player-created names or local coordinates in Target or Entity.
	Wing         *Wing           `json:"wing,omitempty"`
	Drop         *WingSeat       `json:"drop,omitempty"`
	Interdiction netReading      `json:"interdiction,omitzero"`
	Inbound      *inboundFlight  `json:"inbound,omitempty"`
	Emergence    *emergenceFix   `json:"emergence,omitempty"`
	Fix          *bookmark       `json:"fix,omitempty"`
	TaskTime     int             `json:"taskTime,omitempty"`
	SectorScan   int             `json:"sectorScan,omitempty"`
	Alignment    *alignment      `json:"alignment,omitempty"`
	Phase        float64         `json:"phase,omitempty"` // fraction of the current alignment or slip, reset at each transition
	Boost        int             `json:"boost"`
	BoostTicks   int             `json:"boostTicks,omitempty"`
	LightRun     *harbourReading `json:"lightRun,omitempty"`
	Helm         helmReading     `json:"helm,omitzero"`
	ID           string          `json:"id"`
	Credits      int             `json:"credits"`
	Cargo        int             `json:"cargo"`
	Capacity     int             `json:"capacity"`
	Breach       int             `json:"breach,omitempty"`
	Hull         int             `json:"hull"`
	MaxHull      int             `json:"maxHull"`
	Shield       int             `json:"shield"`
	MaxShield    int             `json:"maxShield"`
	Energy       int             `json:"energy"` // max 100
	Speed        int             `json:"speed"`  // m/s
	MaxSpeed     int             `json:"maxSpeed"`
	Level        int             `json:"level"`
	Fit          int             `json:"fit"`
	Blueprints   int             `json:"blueprints"` // bit i unlocks fitting i
	Action       string          `json:"action"`
	Target       string          `json:"target"`
	Docked       bool            `json:"docked"`
	Mission      string          `json:"mission"`
	Progress     int             `json:"progress"`
	Goal         int             `json:"goal"`
	Reward       int             `json:"reward"`
	Pilotage     *Pilotage       `json:"pilotage,omitempty"`
}

type Notice struct {
	Type string `json:"type"` // "notice"
	Text string `json:"text"`
}
