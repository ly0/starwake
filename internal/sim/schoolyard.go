package sim

import (
	"encoding/json"
	"fmt"
	"time"
)

// Build a rehearsal in a fresh universe. This function takes neither a
// World nor a save path. Only the offline launcher can obtain its output.
// It cannot grant items or alter time on the multiplayer listeners.
type Rehearsal struct {
	Course string            `json:"course"`
	IDs    []string          `json:"pilotIds"`
	Names  []string          `json:"pilotNames"`
	Data   []json.RawMessage `json:"states"`
	Ledger json.RawMessage   `json:"universe"`
	Stops  []trainingStop    `json:"stops"`
}

type trainingStop struct {
	Sector   int            `json:"sector"`
	System   string         `json:"system"`
	Guild    string         `json:"guild"`
	Planet   int            `json:"planet"`
	Hub      int64          `json:"hub"`
	Fort     int64          `json:"fort,omitempty"`
	Gate     int64          `json:"gate,omitempty"`
	Light    int64          `json:"light,omitempty"`
	Arrays   []int64        `json:"arrays,omitempty"`
	Lab      *labAssignment `json:"lab,omitempty"`
	Landing  *surveyClass   `json:"landing,omitempty"`
	Approach int            `json:"approach,omitempty"`
}

type harborClass struct {
	*World
	now        int64
	passengers []*pilot
	syllabus   Rehearsal
}

func (r *harborClass) station(i int, goods stockpile) {
	p := r.passengers[i]
	bay := r.hub.Markets.account(p.ID).at(p.berth())
	for kind, n := range goods {
		bay.addTraded(kind, n)
	}
}

// All placements, fits and activations go through their normal two-phase
// orders. Never hand-author a ready structure, a quoted price or a timer.
func (r *harborClass) order(i, kind int, req workRequest) (int64, error) {
	p := r.passengers[i]
	if req.Page == "" {
		req.Page = "stead"
	}
	var view workView
	data := r.Details(p.ID, Command{Mode: "workshop", Item: kind, Work: &req})
	if err := json.Unmarshal(data, &view); err != nil || view.Quote == nil {
		return 0, fmt.Errorf("training read %d %s", kind, req.Action)
	}
	if view.Quote.Key == "" {
		return 0, fmt.Errorf("training preview %d %s: %s", kind, req.Action, view.Quote.Blocked)
	}
	cmd := Command{Op: "workshop", Item: kind, Work: &req, Target: view.Quote.Key, Ref: view.Ref + 1, Origin: view.Port + 1}
	var result workView
	if err := json.Unmarshal(r.Command(p.ID, cmd), &result); err != nil || result.Done != req.Action || result.Ref != view.Ref+1 {
		return 0, fmt.Errorf("training order %d %s: %s", kind, req.Action, result.Message)
	}
	return r.hub.Serial, nil
}

func (r *harborClass) register(star int, name, tag, guild string) error {
	id := fmt.Sprintf("u%016x", 0x2260000+star)
	encoded, err := json.Marshal(profile{Version: 1, Active: true, Sector: star, Level: 1, Hull: 100, Shield: 100, Energy: 100, Credits: 15000000000})
	if err != nil {
		return err
	}
	if err := r.Join(id, name, -1, encoded); err != nil {
		return err
	}
	p := r.registry[id]
	p.grid.dock(p)
	p.Institute = p.academyCopy(r.now)
	for k, c := range harbors.Courses {
		if c.Bridge == 0 {
			p.Institute.Injected[k] = true
			p.Institute.Points[k] = courseThreshold(k, 5)
		}
	}
	for i := range p.Ranks {
		p.Ranks[i] = 5
	}
	if err := r.fit(p, fittedShip{Primary: 1, Slots: [equipmentSlots]uint8{0: 21, 1: 27, 8: 32, 16: 33}}); err != nil {
		return err
	}
	return r.found(p, name, tag, guild)
}
func (r *harborClass) fit(p *pilot, kit fittedShip) error {
	bill, reason := p.priceFitting(kit)
	r.Command(p.ID, Command{Op: "outfit", Origin: p.grid.berth() + 1, Target: kit.encode(), Price: bill.cost, Ref: p.Equipment.Order,
		Fitting: &fittingBid{Current: p.installedKey(p.Active), Destination: p.installedKey(kit.Hull), Battery: p.Rack.Order, Destroy: bill.destroy}})
	if p.installedKey(p.Active) != kit.encode() {
		return fmt.Errorf("training loadout %s, hull %d/%d: %s", p.ship.Name, p.Active, kit.Hull, reason)
	}
	return nil
}
func (r *harborClass) found(p *pilot, name, tag, guild string) error {
	id, star := p.ID, p.sector
	r.Command(id, Command{Op: "guild", Mode: "create", Target: tag, Note: guild})
	corp := r.hub.Network.member(id)
	if corp == nil {
		return fmt.Errorf("training founding %s", guild)
	}
	corp.Bank = 4000000000
	r.passengers = append(r.passengers, p)
	r.syllabus.Stops = append(r.syllabus.Stops, trainingStop{Sector: star, System: realmName(star), Guild: corp.Name})
	r.syllabus.IDs = append(r.syllabus.IDs, id)
	r.syllabus.Names = append(r.syllabus.Names, name)
	return nil
}

func (r *harborClass) organize() error {
	for _, stop := range []struct {
		star              int
		pilot, tag, guild string
	}{{1090, "舟远", "NORI", "北辰航路署"}, {1346, "满江", "WIND", "谷风联合"}, {1202, "层帆", "GLOW", "灯海守望团"}} {
		if err := r.register(stop.star, stop.pilot, stop.tag, stop.guild); err != nil {
			return err
		}
	}
	chief := r.passengers[0]
	g := r.hub.Network.member(chief.ID)
	r.Command(chief.ID, Command{Op: "alliance", Ref: g.ID, Mode: "found", Target: "BEAM", Note: "岸灯航运共同体", Price: formationCost})
	a := r.hub.Network.Alliances[g.Alliance]
	if a == nil {
		return fmt.Errorf("training alliance")
	}
	for _, p := range r.passengers[1:] {
		other := r.hub.Network.member(p.ID)
		r.Command(p.ID, Command{Op: "alliance", Mode: "apply", Ref: other.ID, Trade: a.ID, RunID: a.Revision, Price: a.fee(), Note: "航路协作"})
		r.Command(chief.ID, Command{Op: "alliance", Mode: "accept", Ref: g.ID, Value: int(other.ID), Trade: a.ID, RunID: a.Revision, Price: a.fee()})
	}
	r.now += anchorWeek
	r.settleAlliances(r.now)
	for i, p := range r.passengers {
		f := r.hub.Network.member(p.ID)
		if f.Alliance != a.ID {
			return fmt.Errorf("training admission %d", i)
		}
		star := p.sector
		land := &territory{Sector: star, Owner: f.ID, Name: f.Tag}
		r.hub.Network.Frontier[star] = land
		r.sectors[star].border = land
		stop := &r.syllabus.Stops[i]
		r.station(i, stockpile{6833: numWorlds(star), jurisdictionHub: 1, relayItem: 1})
		for j := 1; j <= numWorlds(star); j++ {
			if climate(star, j) == 9 {
				continue
			}
			stop.Planet = j
			if i < 2 {
				if _, err := r.order(i, 6833, workRequest{Action: "yardDeploy", Mode: "public", Planet: j}); err != nil {
					return err
				}
			}
		}
		hub, err := r.order(i, jurisdictionHub, workRequest{Action: "yardDeploy", Mode: "corp", Planet: stop.Planet})
		if err != nil {
			return err
		}
		stop.Hub = hub
		if i == 2 {
			continue
		}
		gate, err := r.order(i, relayItem, workRequest{Action: "yardDeploy", Mode: "public", Planet: stop.Planet, Aim: []string{"潮汐引桥", "回声引桥"}[i], Node: r.passengers[1-i].sector + 1})
		if err != nil {
			return err
		}
		stop.Gate = gate
	}
	r.now += 2 * sovDay
	r.settleAlliances(r.now)
	home := r.syllabus.Stops[2]
	r.Command(chief.ID, Command{Op: "alliance", Mode: "capital", Ref: g.ID, Value: home.Sector, Item: int(home.Hub), Trade: a.ID, RunID: a.Revision, Price: a.fee()})
	r.now += 8 * sovDay
	r.settleAlliances(r.now)
	if a.Seat.Realm != home.Sector+1 {
		return fmt.Errorf("training alliance capital")
	}
	return nil
}

func (r *harborClass) commission() error {
	supply := pickArticle("stores", "fuel")
	for i, stop := range r.syllabus.Stops[:2] {
		r.station(i, stockpile{logisticsNet: 1, 7084: 6460, supply: 34000})
		if _, err := r.order(i, supply, workRequest{Action: "yardFuel", Ticket: stop.Gate, Count: 34000}); err != nil {
			return err
		}
		if _, err := r.order(i, 7084, workRequest{Action: "yardKeep", Ticket: stop.Hub, Mode: "shared", Count: 6460}); err != nil {
			return err
		}
		if _, err := r.order(i, logisticsNet, workRequest{Action: "yardFit", Ticket: stop.Hub}); err != nil {
			return err
		}
		if _, err := r.order(i, logisticsNet, workRequest{Action: "yardEnable", Ticket: stop.Hub}); err != nil {
			return err
		}
		if _, err := r.order(i, conduit, workRequest{Action: "yardEnable", Ticket: stop.Gate}); err != nil {
			return err
		}
	}
	return nil
}
func (r *harborClass) radioSet() error {
	s := &r.syllabus.Stops[0]
	ref := r.hub.Yards[s.Gate]
	pads := [][3]int{{344000, 180000, 24000}, {-602000, 220000, 30000}, {12000, -698000, 242000}, {-712000, -435000, -170000}}
	for i, tag := range []string{"长风引导塔", "海雾一号", "海雾二号", "海雾三号"} {
		kind := jammerItem
		if i == 0 {
			kind = beaconItem
		}
		pt := pads[i]
		id, err := r.order(0, kind, workRequest{Action: "yardDeploy", Mode: "public", Planet: s.Planet, Aim: tag, Slot: 19,
			Site: &sitePlan{Ref: ref.ID, Way: ref.Way, East: pt[0], North: pt[1], Up: pt[2], Bearing: (34 + 90*i) % 360}})
		if err != nil {
			return err
		}
		if i == 0 {
			s.Light = id
		} else {
			s.Arrays = append(s.Arrays, id)
		}
	}
	r.now += relayAnchor + 1
	fuel := pickArticle("stores", "fuel")
	for _, ticket := range append([]int64{s.Light}, s.Arrays...) {
		if _, err := r.order(0, fuel, workRequest{Action: "yardFuel", Ticket: ticket, Count: 24000}); err != nil {
			return err
		}
	}
	if _, err := r.order(0, 7083, workRequest{Action: "yardKeep", Mode: "shared", Ticket: s.Hub, Count: 200000}); err != nil {
		return err
	}
	for i, kind := range []int{beaconGrid, jammerGrid} {
		if _, err := r.order(0, kind, workRequest{Action: "yardFit", Ticket: s.Hub}); err != nil {
			return err
		}
		if _, err := r.order(0, kind, workRequest{Action: "yardEnable", Ticket: s.Hub, Node: i + 1}); err != nil {
			return err
		}
	}
	if _, err := r.order(0, beaconSystem, workRequest{Action: "yardEnable", Ticket: s.Light}); err != nil {
		return err
	}
	return nil
}
func (r *harborClass) board(i, ship int) {
	p := r.passengers[i]
	p.equip(Command{Op: "purchase", Item: ship}, r.now, 0)
	p.equip(Command{Op: "board", Item: ship}, r.now, 0)
}
func (r *harborClass) launch(i int, stop int64, position axis3) {
	p := r.passengers[i]
	p.grid.command(p, Command{Op: "undock"})
	f := r.hub.Yards[stop]
	r.shiftRealm(p, mouth{f.Realm, f.Way}, 2)
	// Launch places the team at the remote exercise site.
	p.clearPortClock()
	at := f.plotCenter().add(position)
	p.ship.X, p.ship.Y, p.ship.Z = at.x, at.y, at.z
	p.rest()
	p.stop()
}

func NewRehearsal(course string) (Rehearsal, error) {
	var radio, watch, mill bool
	var lead int64
	switch course {
	case "tidal", "picket", "charter", "quarry", "frontier", "cast", "contract", "relay":
	case "dew", "cordon", "armada", "titan":
	case "cask":
		lead = labLead
	case "salvage", "furnace", "slipway", "retort":
		mill = true
		lead = shipwrightLead
	case "watch", "arc", "signal", "ripple", "undertow", "sortie", "aircover", "refit":
		watch = true
		lead = watchLead
	case "sweep", "silence", "break", "balance", "approach":
		radio = true
		lead = relayAnchor + 1
		if course == "break" {
			lead += 305
		}
	default:
		if _, field := trainingFields[course]; !field {
			return Rehearsal{}, fmt.Errorf("unknown rehearsal")
		}
	}
	r := &harborClass{World: New(), now: time.Now().Unix() - anchorWeek - 10*sovDay - lead - 3, syllabus: Rehearsal{Course: course}}
	r.World.now = func() int64 { return r.now }
	r.World.millis = func() int64 { return r.now * 1000 }
	if course == "titan" {
		if err := r.enterSiege(); err != nil {
			return Rehearsal{}, err
		}
		return r.packClass()
	}
	if course == "armada" {
		if err := r.enterBattle(); err != nil {
			return Rehearsal{}, err
		}
		return r.packClass()
	}
	if course == "frontier" || course == "quarry" || course == "charter" || course == "picket" || course == "tidal" {
		if err := r.pioneer(); err != nil {
			return Rehearsal{}, err
		}
		return r.packClass()
	}
	// The course is generated into its own sealed, disposable universe.
	r.hub.SurveySchool = true
	if err := r.organize(); err != nil {
		return Rehearsal{}, err
	}
	if mill {
		if err := r.openShipyard(); err != nil {
			return Rehearsal{}, err
		}
	}
	if watch {
		if err := r.raiseWatch(); err != nil {
			return Rehearsal{}, err
		}
	}
	if err := r.commission(); err != nil {
		return Rehearsal{}, err
	}
	r.station(0, stockpile{jammerItem: 3, beaconItem: 1, pickArticle("stores", "fuel"): 135000, 7083: 200000, beaconGrid: 1, jammerGrid: 1})
	if radio {
		if err := r.radioSet(); err != nil {
			return Rehearsal{}, err
		}
	}
	if _, field := trainingFields[course]; field {
		if err := r.enterSurveyOrbit(course); err != nil {
			return Rehearsal{}, err
		}
	}
	chapter := &r.syllabus
	stop := chapter.Stops[0]
	p := r.passengers[0]
	switch course {
	case "watch", "arc", "signal", "ripple", "undertow", "sortie", "aircover", "refit":
		if err := r.joinWatch(); err != nil {
			return Rehearsal{}, err
		}
	case "dew", "cordon", "cask":
		if err := r.enterLab(); err != nil {
			return Rehearsal{}, err
		}
	case "cast":
		r.board(0, 5)
		if _, err := r.order(0, beaconItem, workRequest{Action: "yardLoad", Count: 1}); err != nil {
			return Rehearsal{}, err
		}
		p.grid.command(p, Command{Op: "undock"})
		if p.Active != 5 || p.Docked || p.Truss[beaconItem] != 1 {
			return Rehearsal{}, fmt.Errorf("training cargo")
		}
	case "relay":
		gate := r.hub.Yards[stop.Gate]
		r.launch(0, stop.Gate, axis3{x: gate.rim() + p.ship.rim() + 1.25})
	case "approach":
		r.launch(0, stop.Light, axis3{-1150.32, 370.16, 382.37})
	case "sweep":
		r.board(0, 3)
		if err := r.fit(p, fittedShip{Hull: 3}); err != nil {
			return Rehearsal{}, err
		}
		r.station(0, stockpile{7091: 1, 7085: 1, 7088: 1})
		for slot, item := range []int{7091, 7085, 7088} {
			if _, err := r.order(0, item, workRequest{Page: "survey", Action: "rackMount", Mode: "vault", Slot: 8 + slot}); err != nil {
				return Rehearsal{}, err
			}
		}
		r.launch(0, stop.Hub, axis3{x: r.hub.Yards[stop.Hub].rim() + p.ship.rim() + 2})
	case "break":
		if _, err := r.order(0, jammerSystem, workRequest{Action: "yardEnable", Ticket: stop.Arrays[0]}); err != nil {
			return Rehearsal{}, err
		}
		r.now += 305
		r.hub.radioStatus(p.sector, r.now)
	}
	return r.packClass()
}

func (r *harborClass) packClass() (Rehearsal, error) {
	chapter := &r.syllabus
	course := chapter.Course
	for range 6 {
		r.Tick(nil)
	}
	// Deploy the lines only once a seat occupies the exercise grid.
	if course == "armada" {
		r.hub.BattleSchool = true
	}
	data, shared := r.Checkpoint()
	for _, pilot := range r.passengers {
		if len(data[pilot.ID]) == 0 {
			return Rehearsal{}, fmt.Errorf("incomplete training pilot")
		}
		chapter.Data = append(chapter.Data, data[pilot.ID])
	}
	chapter.Ledger = shared
	// Chrome always occupies the first seat. Leave stops in route order.
	if course == "undertow" || course == "titan" {
		chapter.IDs[0], chapter.IDs[1] = chapter.IDs[1], chapter.IDs[0]
		chapter.Names[0], chapter.Names[1] = chapter.Names[1], chapter.Names[0]
		chapter.Data[0], chapter.Data[1] = chapter.Data[1], chapter.Data[0]
	}
	return *chapter, nil
}
