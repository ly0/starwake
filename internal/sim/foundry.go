package sim

import (
	"errors"
	"fmt"
	"slices"
)

// Foundry is a private three-ship exercise. No account IDs, assets,
// clock or command queues are shared with another classroom or live space.
type Foundry struct {
	world *World
	crew  [3]*pilot
	party []string
	state Lesson
	desk  MillReport
	due   [3]uint64
}

type MillCargo struct {
	Seat   int   `json:"seat"`
	Item   int   `json:"item"`
	Units  int   `json:"units"`
	Packed int   `json:"packed"`
	Litres int64 `json:"litres"`
}
type MillReport struct {
	Platform int         `json:"platform"`
	Unit     [3]int      `json:"unit"`
	Active   [3]bool     `json:"active"`
	Range    int         `json:"range"`
	Distance [3]int      `json:"distance"`
	Fuel     int         `json:"fuel"`
	PerCycle int         `json:"perCycle"`
	Orders   []MillCargo `json:"orders"`
	Saved    int64       `json:"saved"`
}

func NewFoundry(hull int, mining bool, feed int) (*Foundry, error) {
	if hull < 150 || hull > 155 {
		return nil, errors.New("请从演练机库选择工业舰")
	}
	if feed == 0 {
		feed = upperAir
	}
	if feed != upperAir && feed != ice && feed != lunarFeed && feed != rainbowStone {
		return nil, errors.New("请选择机库提供的副原料")
	}
	c := &Foundry{world: New(), state: Lesson{Type: "lesson", Phase: "core"}}
	c.state.Crew = [3]Cadet{
		{"t0000000000000001", "星槎学员", hull},
		{"t0000000000000002", "流金", 144},
		{"t0000000000000003", "冷萤", 145},
	}
	if mining {
		c.desk.Platform = 1
		c.state.Crew[0].Hull = 144
		c.state.Crew[1].Hull = hull
	}
	provider := c.desk.Platform
	u := &c.desk.Unit
	u[0] = 7627
	switch hull {
	case 150:
		u[0] = 7625
	case 151:
		u[0] = 7623
	}
	for slot, item := range []int{ore, feed} {
		role, _ := pressRecipe(item)
		for _, id := range byBranch["millHead"] {
			a := product(id)
			if a.Role == role && slices.Contains(a.Flight.Ships, hull) {
				u[slot+1] = id
				break
			}
		}
		if u[slot+1] == 0 {
			return nil, errors.New("所选工业舰无法同时处理这两种原料")
		}
	}
	for seat, row := range c.state.Crew {
		rack := meterRack{}
		loc := axis3{-56, 52, 8}
		if seat == provider {
			rack = meterRack{u[0], u[1], u[2]}
			loc = axis3{-72, 46, 6}
		}
		if seat == 2 {
			loc = axis3{-34, 80, -4}
		}
		p, err := exerciseHull(c.world, row, rack, loc)
		if err != nil {
			return nil, err
		}
		c.crew[seat] = p
		c.party = append(c.party, p.ID)
		if seat != provider {
			p.Institute.Injected[fleetCompression] = false
			p.Institute.Points[fleetCompression] = 0
		}
	}
	host := c.crew[provider]
	_, c.desk.PerCycle, _ = host.systemBill(product(u[0]), 0)
	c.desk.Range = host.millReach(product(u[1]))
	// Each consignment stays aboard its owner. Only the training setup
	// supplies materials. The course can never credit a finished product.
	for seat, p := range c.crew {
		lots := [][2]int{{ore, 84}, {titanium, 16}, {feed, 8}}
		switch {
		case seat == 0:
		case seat == provider:
			continue
		case mining:
			lots = lots[:2]
		case seat == 1:
			lots = lots[:2]
		default:
			lots = lots[2:]
		}
		for _, line := range lots {
			item, n := line[0], line[1]
			if !p.dedicatedStore(item) || !p.storeMined(item, n) {
				return nil, fmt.Errorf("无法将 %d 装入 %s 的矿物舱", item, p.ship.Name)
			}
			_, to := pressRecipe(item)
			c.desk.Orders = append(c.desk.Orders, MillCargo{Seat: seat, Item: item, Units: n, Litres: (pressLitres(item) - pressLitres(to)) * int64(n)})
		}
		p.dirty()
	}
	c.state.Total = len(c.desk.Orders)
	if mining {
		for slot := range u {
			if !c.activate(slot) {
				return nil, fmt.Errorf("演练舰无法启动 %s · %v", product(u[slot]).Name, host.notices)
			}
		}
	}
	c.Evaluate()
	return c, nil
}
func (c *Foundry) World() *World { return c.world }
func (c *Foundry) Lesson() Lesson {
	snap := c.state
	board := c.desk
	board.Orders = slices.Clone(c.desk.Orders)
	snap.Foundry = &board
	return snap
}
func (c *Foundry) activate(slot int) bool {
	p := c.crew[c.desk.Platform]
	a := product(c.desk.Unit[slot])
	c.world.Command(p.ID, Command{Op: "systemCycle", Origin: p.sector + 1, Item: p.grid.info.Orbit, Ref: p.Equipment.Order, Slot: slot, Value: a.ID, Pulse: 2, Party: c.party})
	return p.running(a.Role) != nil
}
func (c *Foundry) settle(seat int) {
	if seat == 0 || seat == c.desk.Platform {
		return
	}
	q := c.crew[c.desk.Platform]
	p := c.crew[seat]
	var jobs []millOrder
	for _, order := range c.desk.Orders {
		if order.Seat != seat || order.Packed == order.Units {
			continue
		}
		role, _ := pressRecipe(order.Item)
		slot := 1
		if role != "pressRock" {
			slot = 2
		}
		if !c.desk.Active[slot] {
			c.due[seat] = 0
			return
		}
		if len(jobs) == 0 || jobs[len(jobs)-1].Slot != slot {
			jobs = append(jobs, millOrder{Target: q.ID, Slot: slot, RunID: q.systems.slots[slot].Key})
		}
		current := &jobs[len(jobs)-1]
		current.Lots = append(current.Lots, [2]int{order.Item, order.Units - order.Packed})
	}
	if len(jobs) == 0 {
		return
	}
	// Wait for the fleet member to prepare a shipment. Re-read every run
	// key before sending. Range, power, storage and membership checks all
	// go through orderTransit, exactly as for the student.
	if c.due[seat] == 0 {
		c.due[seat] = c.world.frame + uint64(8+seat*6)
	}
	if c.world.frame < c.due[seat] {
		return
	}
	c.due[seat] = 0
	c.world.Command(p.ID, Command{Op: "compress", Value: p.Active, Origin: p.sector + 1, Item: p.grid.info.Orbit, Mode: "hold", Mills: jobs, Party: c.party})
}
func (c *Foundry) Evaluate() {
	if c.state.Phase == "saved" {
		return
	}
	d := &c.desk
	host := c.crew[d.Platform]
	for i, id := range d.Unit {
		d.Active[i] = host.running(product(id).Role) != nil
	}
	d.Fuel = host.Load[product(d.Unit[0]).n("fuelItem")]
	for seat, p := range c.crew {
		d.Distance[seat] = pressMetres(host, p)
	}
	for seat := 1; seat < len(c.crew); seat++ {
		c.settle(seat)
	}
	c.state.Completed, d.Saved = 0, 0
	mine, needRock, needFeed := false, false, false
	for i := range d.Orders {
		line := &d.Orders[i]
		role, to := pressRecipe(line.Item)
		p := c.crew[line.Seat]
		line.Packed = min(line.Units, p.minedUnits(to), max(0, line.Units-p.minedUnits(line.Item)))
		d.Saved += line.Litres * int64(line.Packed) / int64(line.Units)
		if line.Packed == line.Units {
			c.state.Completed++
			continue
		}
		if line.Seat == 0 {
			mine = true
		}
		if role == "pressRock" {
			needRock = true
		} else {
			needFeed = true
		}
	}
	switch {
	case c.state.Completed == c.state.Total:
		c.state.Phase = "saved"
	case !d.Active[0]:
		c.state.Phase = "core"
	case needRock && !d.Active[1]:
		c.state.Phase = "ore"
	case needFeed && !d.Active[2]:
		c.state.Phase = "feed"
	case mine:
		c.state.Phase = "pack"
	default:
		c.state.Phase = "wait"
	}
}
