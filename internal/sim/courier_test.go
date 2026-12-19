package sim

import (
	"encoding/json"
	"testing"
)

func courierBoard(t *testing.T, r *rig) []assignment {
	t.Helper()
	var v brief
	if err := json.Unmarshal(r.Details(r.p.ID, Command{}), &v); err != nil {
		t.Fatal(err)
	}
	return v.Offers
}

func takeMail(r *rig, a assignment, i int) Command {
	return Command{Op: "contract", Item: i, Value: a.Origin, Mode: "ports", Ref: r.now / 1200, Origin: a.Ports.From + 1, Slot: a.Ports.To + 1, Price: a.Pay}
}

func dockForMail(t *testing.T, r *rig, way int) {
	t.Helper()
	if r.p.Docked {
		r.do(Command{Op: "undock"})
	}
	id := r.p.sector
	r.do(Command{Op: "dock", Mode: "port", Origin: id + 1, Item: r.p.grid.info.Orbit, Value: way})
	steps(r.World, 275)
	if !r.p.Docked || r.p.berth() != id+SectorCount*way {
		t.Fatal("failed to dock", id, way, r.p.sector, r.p.grid.info.Orbit, r.p.Action)
	}
}

func TestCourierAcrossMoonAndBack(t *testing.T) {
	r := berth(t)
	r.p.Chapter = 10
	initial := r.p.Credits
	b := courierBoard(t, r)
	a := b[6]
	if len(b) != 12 || a.Ports.From != 0 || a.Ports.To != 18*SectorCount || a.Pay != 1085 {
		t.Fatal(len(b), a, a.Ports)
	}
	accept := takeMail(r, a, 6)
	for _, edit := range []func(*Command){
		func(c *Command) { c.Mode = "" }, func(c *Command) { c.Slot = 1 }, func(c *Command) { c.Origin++ }, func(c *Command) { c.Price++ },
		func(c *Command) { c.Ref-- }, func(c *Command) { c.Item++ }, func(c *Command) { c.Price = 0 }, func(c *Command) { c.Value++ },
	} {
		stale := accept
		edit(&stale)
		r.do(stale)
		if r.p.Task.Event != "" || r.p.Freight != 0 || r.p.Credits != initial {
			t.Fatal("modified job accepted", stale)
		}
	}
	r.do(accept)
	r.do(accept)
	q := r.p.Task
	if q.Ports == nil || q.Ports.Ticket != 1 || r.p.Freight != 12 || r.p.Credits != initial-a.Cost {
		t.Fatal("acceptance", q)
	}
	done := Command{Op: "deliver", Ref: q.receipt()}
	r.do(done)
	dockForMail(t, r, 5)
	r.reload(t, 52)
	if r.p.Task.Ports == nil || *q.Ports != *r.p.Task.Ports || r.p.berth() != SectorCount*5 {
		t.Fatal("lost docket or address")
	}
	r.do(done)
	if r.p.Task.Event == "" || r.p.Freight != 12 || r.p.Credits != initial-a.Cost || r.p.History.Couriers != 0 {
		t.Fatal("delivery at wrong port")
	}
	dockForMail(t, r, 18)
	r.do(Command{Op: "deliver", Ref: q.Until})
	if r.p.Freight != 12 {
		t.Fatal("accepted the due time as the serial")
	}
	r.do(done)
	r.do(done)
	if r.p.Task.Event != "" || r.p.Freight != 0 || r.p.Credits != initial+a.Pay || r.p.Achieved != 1 || r.p.History.Couriers != 1 {
		t.Fatal("delivery", r.p.Credits, r.p.Task, r.p.Freight)
	}
	r.do(accept)
	if r.p.Task.Event != "" {
		t.Fatal("accepted previous port quotation")
	}
	back := courierBoard(t, r)[6]
	if back.Ports.From != 18*SectorCount || back.Ports.To != 0 {
		t.Fatal("zero-port recipient", back)
	}
	r.do(takeMail(r, back, 6))
	ticket := r.p.Task.receipt()
	if ticket == done.Ref {
		t.Fatal("serial reused")
	}
	dockForMail(t, r, 0)
	r.do(done)
	if r.p.Task.Event == "" {
		t.Fatal("earlier receipt signed changed contract")
	}
	r.do(Command{Op: "deliver", Ref: ticket})
	if r.p.Freight != 0 || r.p.Credits != initial+a.Pay+back.Pay || r.p.History.Couriers != 2 {
		t.Fatal("round trip", r.p.Task, r.p.Freight)
	}
}

func TestCourierInterstellar(t *testing.T) {
	r := berth(t)
	initial := r.p.Credits
	b := courierBoard(t, r)
	n := len(b) - 1
	a := b[n]
	if a.Dest != 16 || a.Ports.To != 16+18*SectorCount {
		t.Fatal("outer dock", a, a.Ports)
	}
	r.do(takeMail(r, a, n))
	done := Command{Op: "deliver", Ref: r.p.Task.receipt()}
	r.order("undock", 0, 0)
	r.order("jump", 0, 16)
	steps(r.World, 185)
	if r.p.sector != 16 || r.p.grid.info.Orbit != 28 {
		t.Fatal("arrival gate", r.p.sector, r.p.grid.info.Orbit)
	}
	r.do(done)
	dockForMail(t, r, 0)
	r.do(done)
	if r.p.Task.Event == "" || r.p.Credits != initial-a.Cost || r.p.Freight != 34 {
		t.Fatal("central station accepted outer port parcel")
	}
	dockForMail(t, r, 18)
	r.reload(t, 4)
	r.do(done)
	if r.p.Task.Event != "" || r.p.Credits != initial+a.Pay || r.p.Freight != 0 || r.p.History.Couriers != 1 {
		t.Fatal("outer station delivery", r.p.Task, r.p.Freight)
	}
}

func TestCourierCancellationAndLegacy(t *testing.T) {
	r := berth(t)
	initial := r.p.Credits
	a := courierBoard(t, r)[6]
	start := takeMail(r, a, 6)
	r.do(start)
	cancel := Command{Op: "abandon", Ref: r.p.Task.receipt()}
	r.do(cancel)
	r.do(start)
	r.do(cancel)
	if r.p.Freight != 12 || r.p.Credits != initial-2*a.Cost || r.p.Task.Ports.Ticket != 2 {
		t.Fatal("cancel same second")
	}
	r.reload(t, 601)
	if r.p.Task.Event != "" || r.p.Freight != 0 || r.p.Credits != initial-2*a.Cost {
		t.Fatal("expired parcel")
	}
	// Recreate the pre-address save schema without a ports field.
	a = courierBoard(t, r)[0]
	a.Ports = nil
	r.p.Task = a
	r.p.Freight = a.Units
	r.p.Credits -= a.Cost
	r.p.dirty()
	r.reload(t, 5)
	r.order("undock", 0, 0)
	r.order("jump", 0, a.Dest)
	steps(r.World, 210)
	dockForMail(t, r, 18)
	r.do(Command{Op: "deliver", Ref: a.Until})
	if r.p.Task.Event != "" || r.p.Credits != initial-2*625+a.Pay || r.p.Freight != 0 {
		t.Fatal("legacy sector contract changed", a, r.p.Credits)
	}
}

func TestCourierStarChart(t *testing.T) {
	r := berth(t)
	var ports, local, outer int
	for id, s := range geo.Stars {
		n := 0
		for i := range s.Ways {
			if hasStation(id, i) {
				n++
			}
		}
		for i := range s.Ways {
			if !hasStation(id, i) {
				continue
			}
			ports++
			z := &sector{info: SectorInfo{ID: id, Orbit: i}, port: Entity{Kind: "station"}, neighbors: r.sectors[id].neighbors}
			from := id + SectorCount*i
			b := z.offers(r.now, false)
			bonus := z.offers(r.now, true)
			if len(b) != 6+n || len(b) != len(bonus) {
				t.Fatalf("system %d orbit %d: %d offers for %d stations", id, i, len(b), n)
			}
			seen := map[int]bool{}
			last := 0.
			for idx, a := range b {
				if a.Event != "deliver" {
					if a.Ports != nil || bonus[idx].Pay != a.Pay {
						t.Fatal("work order under subsidy", a)
					}
					continue
				}
				pair := a.Ports
				if pair == nil || !a.validEndpoints(0) || pair.From != from || !a.confirmed(takeMail(r, a, idx)) || bonus[idx].Pay != a.Pay*5/4 {
					t.Fatal("invalid offer", id, i, a, pair)
				}
				if a.Origin == a.Dest {
					to := pair.To / SectorCount
					d := orbitAU(id, i, to)
					if seen[to] || d < last || d <= 0 || idx < 6 || to == i {
						t.Fatal("short haul", id, i, pair)
					}
					last = d
					seen[to] = true
					local++
				} else {
					if gateGrid(id, a.Dest) < 0 || gateGrid(a.Dest, id) < 0 {
						t.Fatal("missing physical connection", id, i, pair)
					}
					if idx == len(b)-1 {
						landing := pair.To / SectorCount
						outbound := gateGrid(a.Dest, id)
						if landing == 0 || a.Dest != b[0].Dest {
							t.Fatal("invalid outer harbour", id, i, pair)
						}
						for j := 1; j < len(geo.Stars[a.Dest].Ways); j++ {
							if hasStation(a.Dest, j) && orbitAU(a.Dest, outbound, j) < orbitAU(a.Dest, outbound, landing) {
								t.Fatal("closer option omitted", id, i, pair)
							}
						}
						outer++
					}
				}
			}
			if len(seen) != n-1 {
				t.Fatal("incomplete postal network", id, i, n, seen)
			}
		}
	}
	t.Logf("%d berths, %d directed local deliveries and %d outer routes", ports, local, outer)
	if ports != 15206 || outer != ports {
		t.Fatal("missing home port or linked outer route")
	}
}

func TestCourierAddressValidation(t *testing.T) {
	r := berth(t)
	a := courierBoard(t, r)[6]
	for _, q := range []courierPorts{
		{To: -1}, {To: 0}, {To: 34 * SectorCount}, {To: 1}, {From: 1, To: 18 * SectorCount},
		{From: 0, To: 18 * SectorCount, Ticket: 8},
	} {
		a.Ports = &q
		if a.validEndpoints(7) {
			t.Fatal("invalid saved address", q)
		}
	}
	a.Ports = &courierPorts{To: 18 * SectorCount}
	a.Event = "mine"
	if a.validEndpoints(7) {
		t.Fatal("non-freight address accepted")
	}
}
