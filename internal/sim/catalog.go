package sim

import (
	"bytes"
	_ "embed"
	"encoding/json"
	"fmt"
)

// Balance and strings have one source, consumed directly by the shipyard,
// client tooltips, simulation and tests. Server-side code owns all effects.
//
//go:embed catalog.json
var catalogue []byte

const (
	legacyShips = 8
	hullCount   = 214
	goodsCount  = 18
	moduleCount = 21
	skillCount  = 21
	sockets     = 6
	skillCap    = 5
	ore         = 0
	titanium    = 1
	ice         = 2
	iridium     = 3
	salvage     = 4
	starKey     = 5
	cell        = 14
	sealant     = 15
	relic       = 16
	anchor      = 17
)

type hullSpec struct {
	Code, Role, Group, Line, Grade                                        string
	Length, Pack, Volume, Capital, Yard                                   int
	FighterBay, Tubes, CargoAux, Hangar, Infrastructure, MiningHold       int
	IndustrialPayload, BubbleImmune                                       bool
	FighterTypes                                                          [3]int
	Jump                                                                  float64
	JumpCost, Fuel                                                        int
	Beam, Height                                                          float64
	RadiusMM                                                              int
	Freighter, NoLock                                                     bool
	Receiver                                                              receiver
	Drive                                                                 hullDrive
	Name, Family                                                          string
	Price, Speed, Armor, Shield, Hold, Power, Damage, Mine, Scan, Sockets int
	Range                                                                 float64
}
type goodsSpec struct {
	Name     string
	Base     int
	Tradable bool
}
type moduleEffect struct {
	Speed, Hold, Armor, Shield, Damage, Mine, Scan, Regen, Repair, Ability int
	Range                                                                  float64
}
type moduleSpec struct {
	Drive       mobilityMod
	Name        string
	Cost, Power int
	Effects     moduleEffect
}
type skillSpec struct {
	TrainingFactor int
	Starter        bool
	Prerequisites  [][2]int
	Name           string
	Price, Seconds int
}
type recipe struct {
	Kind                          string
	Product, Units, Cost, Seconds int
	Inputs                        map[int]int
}
type objective struct {
	Title, Event                 string
	Agent, Qty, Reward, Standing int
}
type locale struct {
	Name, Industry, Station, Patrol, Trader, Climate string
	Globe, Supply, Demand, PortClass                 int
}
type surfaceSpec struct {
	Building       string
	Resource, Rate [3]int
	Feed           [2]int
	Sites          [12]string
}
type outpostSpec struct {
	Price, Glass, Capacity, Charge, MaxFuel int
	BaseSeconds                             [3]int
	Columns                                 [3]struct {
		Name                 string
		Parts, Amount, Price int
	}
}
type medalSpec struct{ Goal int }

const workshopCount = 6

type catalog struct {
	PressPlans []*pressPlan
	Workshops  []struct{ Name, Brand, Icon, Color string }
	Agents     []struct{ Network, Name string }
	Frames     []frameSpec
	Hardware   []partSpec
	Emitters   []emitterSpec
	Lenses     []lensSpec
	Rescue     rescueRules
	Orbits     []orbitSpec
	Radiation  []radiation
	Honors     []medalSpec
	Paints     []paintSpec
	Accord     accordSpec
	ConvoyPath []waypoint
	Convoys    []convoyPlan
	Surfaces   []surfaceSpec
	Outpost    outpostSpec
	Hulls      []hullSpec
	Goods      []goodsSpec
	Modules    []moduleSpec
	Skills     []skillSpec
	Recipes    []recipe
	Campaign   []objective
	Sectors    []locale
}

var codex catalog

func init() {
	if err := json.Unmarshal(catalogue, &codex); err != nil {
		panic(err)
	}
	verifyEmitters()
	verifyHardware()
	verifyPressPlans()
	verifyBooks()
	if len(codex.Hulls) != hullCount || len(codex.Goods) != goodsCount || len(codex.Modules) != moduleCount ||
		len(codex.Skills) != skillCount || len(codex.Sectors) != 16 || len(codex.Campaign) == 0 {
		panic("catalog schema has changed")
	}
	if !codex.Rescue.valid() {
		panic("bad rescue plan")
	}
	if len(codex.Convoys) != 3 || len(codex.ConvoyPath) != 6 {
		panic("bad convoy count")
	}
	for _, v := range codex.Convoys {
		if v.Goods < 1 || v.Goods >= goodsCount || !codex.Goods[v.Goods].Tradable || v.Amount <= 0 || v.HP < 1 || v.Shield < 1 || v.Need < 0 || v.Reward < 1 {
			panic("bad convoy plan")
		}
	}
	for i, h := range codex.Hulls {
		slotless := h.NoLock && h.Damage == 0 && h.Sockets == 0 && h.Mine == 0 && h.Scan == 0
		if h.Receiver.Resolution <= 0 || h.Receiver.Range <= 0 || h.Receiver.Signature <= 0 || !h.Drive.valid() || (!slotless && (h.Sockets < 1 || h.Damage <= 0)) || h.Sockets > sockets || h.Speed <= 0 || h.Power <= 0 {
			panic(fmt.Sprintf("bad hull %d", i))
		}
	}
	for i, r := range codex.Recipes {
		if r.Units < 1 || r.Cost < 0 || r.Seconds <= 0 || r.Product < 0 || r.Product >= map[string]int{"good": goodsCount, "module": moduleCount, "ship": hullCount}[r.Kind] {
			panic(fmt.Sprintf("bad recipe %d", i))
		}
		for item, n := range r.Inputs {
			if item < 0 || item >= goodsCount || n < 1 {
				panic("bad input")
			}
		}
	}
	if len(codex.Surfaces) != 4 || codex.Outpost.Capacity < 1 || codex.Outpost.Charge < 1 {
		panic("bad outpost config")
	}
	for _, s := range codex.Sectors {
		if s.Globe < 0 || s.Globe >= len(codex.Surfaces) {
			panic("bad planet")
		}
	}
	for _, s := range codex.Surfaces {
		for i, id := range s.Resource {
			if id < 0 || id >= goodsCount || !codex.Goods[id].Tradable || s.Rate[i] < 1 || codex.Outpost.BaseSeconds[i] < 5 {
				panic("bad surface industry")
			}
		}
		if s.Feed[0] < 1 || s.Feed[1] < 1 {
			panic("bad processor inputs")
		}
	}
	if len(codex.Honors) != len(titles) {
		panic("bad medals")
	}
	for _, n := range codex.Honors {
		if n.Goal < 1 {
			panic("bad medal requirement")
		}
	}
	if codex.Honors[6].Goal != len(codex.Campaign) {
		panic("wrong story length")
	}
	codex.Accord.check()
	if len(codex.Orbits) != 5 || codex.Orbits[1].Ticks < 1 || codex.Orbits[4].Ticks < 1 || len(codex.Radiation) != 7 || codex.Orbits[0].Base <= 0 || codex.Orbits[0].Risk <= 0 {
		panic("invalid orbit table")
	}
	for _, r := range codex.Radiation {
		if r.Period <= r.Warning || r.Warning <= 0 || r.Damage <= 0 || r.Cells <= 0 || r.Drain < 0 || r.Hazard == "" {
			panic("invalid radiation table")
		}
	}
	checkPaints()
	var compact bytes.Buffer
	if err := json.Compact(&compact, catalogue); err != nil {
		panic(err)
	}
	catalogue = compact.Bytes()
}

// Catalog returns a read-only compressed representation for the local client.
func Catalog() []byte { return catalogue }

func (z *sector) locale() locale { return codex.Sectors[z.info.ID%len(codex.Sectors)] }
func (r recipe) name() string {
	switch r.Kind {
	case "good":
		return codex.Goods[r.Product].Name
	case "ship":
		return codex.Hulls[r.Product].Name
	default:
		return codex.Modules[r.Product].Name
	}
}
