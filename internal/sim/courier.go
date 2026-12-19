package sim

import (
	"cmp"
	"slices"
)

// Ports is absent on accepted contracts written before station addressing.
// Port zero (Lan Harbour) is a valid origin and recipient, never a wildcard.
// These records are immutable once attached to a pilot or a checkpoint.
type courierPorts struct {
	From   int   `json:"from"`
	To     int   `json:"to"`
	Ticket int64 `json:"ticket,omitempty"`
}

func (a assignment) validEndpoints(serial int64) bool {
	q := a.Ports
	if q == nil {
		return true
	}
	return a.Event == "deliver" && q.From != q.To && validPort(q.From) && validPort(q.To) &&
		q.From%SectorCount == a.Origin && q.To%SectorCount == a.Dest &&
		q.Ticket >= 0 && q.Ticket <= serial
}

func (a assignment) receipt() int64 {
	if a.Ports != nil && a.Ports.Ticket > 0 {
		return a.Ports.Ticket
	}
	return a.Until
}

func (a assignment) confirmed(c Command) bool {
	if a.Ports == nil {
		return c.Mode == ""
	}
	if c.Mode == "ports" {
		return c.Origin == a.Ports.From+1 && c.Slot == a.Ports.To+1 && c.Price > 0 && c.Price <= a.Pay
	}
	// Old pilots can still request the two original hub-to-hub offers.
	// A stale command cannot silently buy an outer-port or local run.
	return c.Mode == "" && c.Origin == 0 && c.Slot == 0 && c.Item < 2 &&
		a.Ports.From == a.Origin && a.Ports.To == a.Dest
}

// Order the dispatch board by the actual station offsets. Flight awards
// are priced with the starter hull so pilots see the same public quote.
func mailStops(id, origin int, outer bool) []int {
	var stops []int
	for i, w := range geo.Stars[id].Ways {
		if w[5] != 0 && i != origin && (!outer || i != 0) {
			stops = append(stops, i)
		}
	}
	slices.SortFunc(stops, func(i, j int) int {
		if d := cmp.Compare(orbitAU(id, origin, i), orbitAU(id, origin, j)); d != 0 {
			return d
		}
		return cmp.Compare(i, j)
	})
	return stops
}

func (z *sector) courierOffers(list []assignment, route SectorInfo, now int64) []assignment {
	from := z.berth()
	id, origin := from%SectorCount, from/SectorCount
	// Retain the six original positions on the board. Both express
	// classes deliver to a designated central station.
	for i := range list {
		if list[i].Event == "deliver" {
			list[i].Ports = &courierPorts{From: from, To: list[i].Dest}
		}
	}
	for _, way := range mailStops(id, origin, false) {
		agent := 4
		switch geo.Stars[id].Ways[way][5] {
		case 2, 3:
			agent = 1
		case 4:
			agent = 5
		case 5:
			agent = 0
		case 6:
			agent = 6
		}
		ticks := spoolTicks + timetableTicks(id, origin, way, 0)
		list = append(list, assignment{
			Ports: &courierPorts{From: from, To: id + way*SectorCount},
			Event: "deliver", Agent: agent, Origin: id, Dest: id, Units: 12, Cost: 625, Required: 1,
			Pay: 650 + 15*ticks, Until: now + 600,
		})
	}
	// Offer the closest *outlying* berth from the receiving gate. This
	// makes the final warp matter even for two runs through the same gate.
	other := route.ID
	back := gateGrid(other, id)
	out := mailStops(other, back, true)
	if len(out) > 0 {
		dest := out[0]
		ticks := 2*spoolTicks + timetableTicks(id, origin, gateGrid(id, other), 0) + timetableTicks(other, back, dest, 0)
		pay := 3650 + 18*ticks
		if route.Security < .5 {
			pay += 6200
		}
		list = append(list, assignment{
			Ports: &courierPorts{From: from, To: other + dest*SectorCount},
			Event: "deliver", Agent: 5, Origin: id, Dest: other, Units: 34, Cost: 1620, Required: 1,
			Pay: pay, Until: now + 1200,
		})
	}
	return list
}
