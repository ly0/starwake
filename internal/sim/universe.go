package sim

import (
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"slices"
	"sync"
)

// Global transactions take locks in this order: membership, current sector,
// finally hub. A hub transaction never locks another sector or changes live
// properties of another pilot. Deliver offline assets to holding accounts.
type ledger struct {
	SiegeSchool  *siegeMission               `json:"siegeSchool,omitempty"`
	BattleSchool bool                        `json:"battleSchool,omitempty"`
	SurveySchool bool                        `json:"surveySchool,omitempty"`
	Districts    map[int]*planetDistrict     `json:"districts,omitempty"`
	ReactionLog  reactionLedger              `json:"reactionLog,omitempty"`
	PrismBank    map[int64]prismDeposit      `json:"refractions,omitempty"`
	Probes       map[int64]freeProbe         `json:"probes,omitempty"`
	Verdicts     []verdict                   `json:"campaignHistory,omitempty"`
	Campaigns    map[int64]*siege            `json:"sieges,omitempty"`
	Claims       map[int64]*claimWork        `json:"claims,omitempty"`
	Watches      map[int]*sectorWatch        `json:"watches,omitempty"`
	Permits      permissionSet               `json:"permits,omitzero"`
	Conversions  map[int]portConversion      `json:"conversions,omitempty"`
	Battles      map[areaID]*operationRecord `json:"battles,omitempty"`
	Fronts       map[int]*operationFront     `json:"fronts,omitempty"`
	Awards       map[string]int              `json:"campaignAwards,omitempty"`
	FireEdition  int                         `json:"fireEdition,omitempty"`
	FleetEdition int                         `json:"fleetEdition,omitempty"`
	Wrecks       map[int64]*flightWreck      `json:"shipWrecks,omitempty"`
	Losses       map[string][]*lossLog       `json:"losses,omitempty"`
	BerthCargo   map[string][]berthParcel    `json:"berthCargo,omitempty"`
	Adrift       map[int64]*adriftHull       `json:"adrift,omitempty"`
	Folders      map[int64]*locationBook     `json:"folders,omitempty"`
	Readers      map[string]map[int64]bool   `json:"readers,omitempty"`
	Airwaves     map[int]fieldStrength       `json:"airwaves,omitempty"`
	Yards        map[int64]*stead            `json:"yards,omitempty"`
	Ruins        map[int64]portRuin          `json:"ruins,omitempty"`
	Safety       map[int64]safetyLot         `json:"safety,omitempty"`
	Tunnels      map[int]tunnel              `json:"tunnels,omitempty"`
	Sites        map[areaID]surveySite       `json:"sites,omitempty"`
	Podium       podium                      `json:"podium,omitempty"`
	Packages     map[int64]waybill           `json:"packages,omitempty"`
	Network      society                     `json:"society"`
	Serial       int64                       `json:"serial"`
	Markets      markets                     `json:"markets"`
}
type clearingHouse struct {
	optics       *prismIndex
	nets         netIndex
	alarms       []siloAlarm
	thefts       map[int64]*raidBeam
	nextWatch    int64
	nextAlliance int64
	opRegions    map[int]map[areaID]struct{}
	opSlots      map[operationSlot]areaID
	opPrune      int64
	promoted     fieldIndex
	routes       freightIndex
	names        map[string]string
	sync.Mutex
	ledger
}

func (h *clearingHouse) next() int64 { h.Serial++; return h.Serial }

func validSector(n int) bool { return n >= 0 && n < SectorCount }
func (l *ledger) validate(known map[string]string) error {
	if !l.ReactionLog.valid() {
		return errors.New("反应工时档案损坏")
	}
	if l.FireEdition < 0 || l.FireEdition > fireEdition {
		return errors.New("驻港火控版本不兼容")
	}
	if err := l.checkConversions(); err != nil {
		return err
	}
	if err := l.validateOperations(known); err != nil {
		return err
	}
	if e := l.validFolders(known); e != nil {
		return e
	}
	for id, a := range l.Airwaves {
		if !validSector(id) || a.Drift < 0 || a.Drift > 1<<52 {
			return errors.New("干扰计时异常")
		}
		for _, n := range a.Influence {
			if n < 0 || n > 100 {
				return errors.New("影响力记录异常")
			}
		}
	}
	occupied := map[int64]bool{}
	counts := map[string]int{}
	for id, x := range l.Yards {
		if x != nil && x.managedDen() && !x.Den.Detached {
			counts[x.Owner]++
			if occupied[x.Den.Host] || counts[x.Owner] > 5 {
				return errors.New("invalid outpost allocation")
			}
			occupied[x.Den.Host] = true
		}
		if !x.validate(id, l, known) {
			return fmt.Errorf("invalid station %d", id)
		}
		if x.Bridge != 0 {
			if y := l.Yards[x.Bridge]; y == nil || y.Bridge != id || x.Bridge == id {
				return errors.New("invalid bridge")
			}
		}
	}
	for id, r := range l.Ruins {
		if id < 1 || id > l.Serial || l.Yards[id] != nil || !r.valid() {
			return errors.New("invalid port ruin")
		}
	}
	for id, x := range l.Safety {
		if !x.matchesRuin(l) {
			return errors.New("invalid port salvage")
		}
		if id != x.ID || id < 1 || id > l.Serial || known[x.Owner] == "" || x.Corporation != 0 && (x.Free || l.Network.Charters[x.Corporation] == nil) || !knownRealm(x.Realm) || !validPosition(hostStar(x.Realm), x.Way) || !x.Sealed.valid(maxDeposit) || len(x.Sealed) == 0 && x.Piece.Serial == 0 || x.Drop <= 0 || x.Drop > 1<<52 {
			return errors.New("invalid escrow")
		}
	}
	for lane, x := range l.Tunnels {
		if !x.valid(lane, l.Serial) {
			return errors.New("invalid passage")
		}
	}
	for k, s := range l.Sites {
		if !s.valid(k, l, known) {
			return errors.New("invalid discovery")
		}
	}
	if !l.Podium.valid(known) {
		return errors.New("invalid flight records")
	}
	if l.Serial < 0 || l.Serial > 1<<52 {
		return errors.New("invalid world sequence")
	}
	if err := l.Network.validate(known); err != nil {
		return err
	}
	if err := l.validateDistricts(); err != nil {
		return err
	}
	if err := l.validatePermissions(known); err != nil {
		return err
	}
	if err := l.Network.validateAlliances(l.Serial); err != nil {
		return err
	}
	if err := l.checkMandates(); err != nil {
		return err
	}
	if err := l.validateDefense(); err != nil {
		return err
	}
	m := l.Markets
	tickets := make(map[int64]string)
	if err := l.validateCampaigns(tickets); err != nil {
		return err
	}
	if err := l.checkBerthCargo(known, tickets); err != nil {
		return err
	}
	if err := l.checkFreeProbes(known, tickets); err != nil {
		return err
	}
	if err := l.checkWrecks(known, tickets); err != nil {
		return err
	}
	if err := l.checkAbandoned(known, tickets); err != nil {
		return err
	}
	for i, v := range m.Venues {
		if !validPort(i) || v == nil || len(v.Orders) > venueLimit || v.At < 0 {
			return fmt.Errorf("invalid venue %d", i)
		}
		for _, until := range v.Facilities {
			if until < 0 || until > 1<<52 {
				return errors.New("invalid port project")
			}
		}
		for _, n := range v.Flow {
			if n < -600 || n > 1200 {
				return errors.New("invalid commodity pressure")
			}
		}
		for _, tape := range v.Activity {
			if len(tape) > 80 {
				return errors.New("oversized tape")
			}
			for _, t := range tape {
				if t.Price < 1 || t.Price > maxUnitPrice || t.Volume <= 0 || t.Volume > maxOrderSize {
					return errors.New("invalid print")
				}
			}
		}
		for part, tape := range v.PartActivity {
			if !(tradablePart(part) || part >= parcelOffset-partOffset && isParcel(part-(parcelOffset-partOffset)) || part >= articleStart-partOffset && product(part+partOffset) != nil) || len(tape) > 80 {
				return errors.New("invalid equipment history")
			}
			for _, t := range tape {
				if t.Price < 1 || t.Price > unitCap(part+partOffset) || t.Volume <= 0 || t.Volume > maxOrderSize {
					return errors.New("invalid equipment fill")
				}
			}
		}
		for _, o := range v.Orders {
			if o == nil || known[o.Owner] == "" || o.ID < 1 || o.ID > l.Serial || tickets[o.ID] != "" || o.Units < 1 || o.Units > maxOrderSize ||
				!marketItem(o.Item) || o.Price <= 0 || o.Price > unitCap(o.Item) ||
				o.Issued < 0 || o.Issued >= o.Expires || o.Side != "buy" && o.Side != "sell" || m.Investors[o.Owner] == nil {
				return errors.New("invalid open order")
			}
			where, ok := m.Investors[o.Owner].Open[o.ID]
			if !ok || where != i {
				return errors.New("missing order index")
			}
			tickets[o.ID] = o.Owner
		}
	}
	for id, a := range m.Investors {
		if known[id] == "" || a == nil || a.Proceeds < 0 || a.Proceeds > maxExcess+maxListings*maxOrderSize*tradeCeiling ||
			a.Deals < 0 || a.Deals > maxEquipmentOrder || a.Vaults == nil || a.Open == nil || len(a.Open) > maxListings || len(a.Tape) > 48 || !a.Lot.valid() || !a.landsValid() {
			return errors.New("invalid clearing account")
		}
		for ticket, guest := range a.Vacated {
			if guest == id || known[guest] == "" || ticket < 1 || ticket > l.Serial {
				return errors.New("invalid mobile berth cancellation")
			}
		}
		for i, b := range a.Vaults {
			if !validPort(i) || b == nil || !b.Kits.stationInventory() {
				return errors.New("invalid warehouse")
			}
			for k, n := range b.Parcels {
				if n < 0 || n > maxDeposit+maxListings*maxOrderSize || n != 0 && !isParcel(k) {
					return errors.New("invalid packaged stock")
				}
			}
			for k, n := range b.Parts {
				if n < 0 || n > maxDeposit+maxListings*maxOrderSize || (n != 0 && !tradablePart(k)) {
					return errors.New("invalid hangar stock")
				}
			}
			for _, n := range b.Items {
				if n < 0 || n > maxDeposit+maxListings*maxOrderSize {
					return errors.New("invalid warehouse stock")
				}
			}
		}
		for ref := range a.Open {
			if tickets[ref] != id {
				return errors.New("bad order ownership")
			}
		}
	}
	if err := l.checkPrismBank(known, tickets); err != nil {
		return err
	}
	if err := l.validateDeeds(tickets, known); err != nil {
		return err
	}
	return l.validatePress(tickets)
}

// Restore is only available during cold start. Invalid custody or missing
// pilot references fail closed so a subsequent save cannot erase the input.
func (w *World) Restore(shared json.RawMessage, known map[string]string) error {
	w.step.Lock()
	defer w.step.Unlock()
	w.mu.Lock()
	defer w.mu.Unlock()
	if len(w.registry) > 0 || w.frame != 0 {
		return errors.New("cannot restore live universe")
	}
	var l ledger
	if len(shared) > 0 {
		if err := json.Unmarshal(shared, &l); err != nil {
			return err
		}
		if !l.readFleet() {
			return errors.New("舰船档案版本不兼容")
		}
		if err := l.validate(known); err != nil {
			return err
		}
	}
	index, err := l.shippingIndex(known)
	if err != nil {
		return err
	}
	l.upgradeBatteries()
	l.berthWings(w.now())
	l.FleetEdition = fleetEdition
	l.freezeLegacyLand(w.now())
	w.hub.ledger = l
	w.hub.optics = nil
	w.hub.opSlots, w.hub.opPrune, w.hub.opRegions = nil, 0, nil
	w.hub.promoted = fieldIndex{}
	w.hub.nets.reset(l.Yards)
	w.hub.restoreProbes(w.gateTime())
	w.hub.routes = index
	w.hub.Network.prepare()
	w.hub.refitOldRelays()
	for id, name := range known {
		w.hub.names[id] = name
	}
	for i, f := range w.hub.Network.Frontier {
		if f.Nexus == 0 {
			w.sectors[i].border = f
		}
	}
	now := w.now()
	w.hub.nextWatch = 0
	w.hasNodes.Store(false)
	for _, s := range w.hub.Campaigns {
		if s.At != 0 {
			w.hasNodes.Store(true)
			break
		}
	}
	w.hub.nextAlliance = 0
	w.settleAlliances(now)
	for id, v := range l.Wrecks {
		if v.Lot.Expiry <= now {
			delete(l.Wrecks, id)
			continue
		}
		root := &w.sectors[v.System]
		if root.objects == nil {
			root.init()
		}
		root.arrival(v.Orbit).attachWreck(v, now)
	}
	for _, v := range l.Adrift {
		root := &w.sectors[v.System]
		if root.objects == nil {
			root.init()
		}
		root.arrival(v.Orbit).attachVacant(v)
	}
	return nil
}

// Copy small shared records eagerly. A market snapshot only duplicates the
// indexes. Mutable access to orders, inventory and price history goes through
// markets.account and markets.exchange, which detach a page on first write.
func copyMap[K comparable, T any](input map[K]*T) map[K]*T {
	if input == nil {
		return nil
	}
	result := make(map[K]*T, len(input))
	for key, v := range input {
		item := *v
		result[key] = &item
	}
	return result
}

func (h *clearingHouse) frozen() ledger {
	l := h.ledger
	l.ReactionLog = h.ReactionLog.copy()
	l.Permits.freeze()
	l.Watches = copyMap(l.Watches)
	for _, d := range l.Watches {
		d.Ports = slices.Clone(d.Ports)
	}
	l.Claims = copyMap(l.Claims)
	l.freezeCampaigns()
	l.Conversions = maps.Clone(l.Conversions)
	l.BerthCargo = maps.Clone(l.BerthCargo) // Cargo bundles are immutable after sealing.
	l.Adrift = copyMap(l.Adrift)
	l.Wrecks = maps.Clone(l.Wrecks)
	l.Probes = h.savedProbes()
	l.Losses = maps.Clone(l.Losses)
	l.Podium = maps.Clone(l.Podium)
	l.Folders = maps.Clone(l.Folders)
	l.Readers = maps.Clone(l.Readers)
	l.Tunnels = cloneTunnels(l.Tunnels)
	l.Sites = maps.Clone(l.Sites)
	// Battle and front records are immutable once published to the ledger.
	l.Battles = maps.Clone(l.Battles)
	l.Fronts = maps.Clone(l.Fronts)
	l.Awards = maps.Clone(l.Awards)
	l.Airwaves = maps.Clone(l.Airwaves)
	l.Yards = maps.Clone(l.Yards)
	l.Districts = maps.Clone(l.Districts)
	l.Safety = maps.Clone(l.Safety)
	l.Ruins = maps.Clone(l.Ruins)
	l.PrismBank = maps.Clone(l.PrismBank)
	l.Packages = maps.Clone(l.Packages)
	m := &l.Markets
	m.Venues = maps.Clone(m.Venues)
	m.Investors = maps.Clone(m.Investors)
	h.Markets.epoch++
	s := &l.Network
	s.freezeAlliances()
	s.Rosters = maps.Clone(s.Rosters)
	s.Charters = copyMap(s.Charters)
	s.Personal = copyMap(s.Personal)
	s.Frontier = copyMap(s.Frontier)
	for _, g := range s.Charters {
		g.Members = maps.Clone(g.Members)
		g.Applications = slices.Clone(g.Applications)
		g.Records = slices.Clone(g.Records)
	}
	for _, a := range s.Personal {
		a.Letters = slices.Clone(a.Letters)
		a.Muted = slices.Clone(a.Muted)
		a.Contacts = slices.Clone(a.Contacts)
		a.Marks = maps.Clone(a.Marks)
	}
	return l
}

func (l *ledger) encode() json.RawMessage {
	b, err := json.Marshal(l)
	if err != nil {
		panic(err)
	}
	return b
}
