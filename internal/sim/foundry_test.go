package sim

import (
	"fmt"
	"testing"
)

func TestFoundryCrews(t *testing.T) {
	for _, bad := range [][2]int{{-1, 0}, {0, 0}, {149, 0}, {156, 0}, {151, lunarFeed}, {151, ice}, {151, rainbowStone}, {152, -1}, {152, upperAir + 1}, {153, pressedGoods}} {
		if c, err := NewFoundry(bad[0], false, bad[1]); err == nil || c != nil {
			t.Fatal("invalid class", bad)
		}
	}
	lessons := 0
	for hull := 150; hull <= 155; hull++ {
		for _, feed := range []int{upperAir, lunarFeed, ice, rainbowStone} {
			if hull == 151 && feed != upperAir {
				continue
			}
			for _, mining := range []bool{false, true} {
				lessons++
				t.Run(fmt.Sprintf("%d-%d-%t", hull, feed, mining), func(t *testing.T) {
					c, err := NewFoundry(hull, mining, feed)
					if err != nil {
						t.Fatal(err)
					}
					w := c.World()
					host := c.crew[c.desk.Platform]
					a := c.crew[0]
					first := c.Lesson()
					maxRange := 216000
					if hull == 150 {
						maxRange = 124500
					} else if hull == 151 {
						maxRange = 66000
					}
					if first.Foundry.Range != maxRange || first.Completed != 0 || host.Active != hull || first.Foundry.Distance[2] >= maxRange || host.subject(fleetCompression) != 5 {
						t.Fatal("initial", first, c.desk)
					}
					if mining {
						if a.Active != 144 || first.Phase != "pack" || a.subject(fleetCompression) != 0 {
							t.Fatal("miner", first, c.desk)
						}
					} else {
						if first.Phase != "core" {
							t.Fatal(first)
						}
						w.Command(a.ID, launchDevice(a, 1))
						c.Evaluate()
						if c.Lesson().Phase != "core" {
							t.Fatal("core bypassed")
						}
						for i, next := range []string{"ore", "feed", "pack"} {
							fireDevice(t, w, host, launchDevice(host, i))
							c.Evaluate()
							if c.Lesson().Phase != next {
								t.Fatal(c.Lesson())
							}
						}
						if first.Foundry.Fuel-c.desk.Fuel != c.desk.PerCycle {
							t.Fatal("missing fuel debit")
						}
					}
					runs := host.systems.slots
					cmd := Command{Op: "compress", Value: a.Active, Origin: a.sector + 1, Item: a.grid.info.Orbit, Mode: "hold", Party: c.party,
						Mills: []millOrder{{Target: host.ID, Slot: 1, RunID: runs[1].Key, Lots: [][2]int{{ore, 84}, {titanium, 16}}},
							{Target: host.ID, Slot: 2, RunID: runs[2].Key, Lots: [][2]int{{feed, 9}}}}}
					w.Command(a.ID, cmd)
					c.Evaluate()
					if c.desk.Saved != 0 || c.Lesson().Completed != 0 {
						t.Fatal("invalid order counted")
					}
					cmd.Mills[1].Lots[0][1] = 8
					w.Command(a.ID, cmd)
					c.Evaluate()
					if c.Lesson().Completed != 3 || c.Lesson().Phase != "wait" {
						t.Fatal("await fleet", c.desk, a.notices)
					}
					// Even a valid key cannot submit the same cargo twice.
					saved := c.desk.Saved
					w.Command(a.ID, cmd)
					c.Evaluate()
					if c.desk.Saved != saved || saved <= 0 {
						t.Fatal("replayed receipt")
					}
					for i := 0; i < 35; i++ {
						w.Tick(nil)
						c.Evaluate()
					}
					r := c.Lesson()
					if r.Phase != "saved" || r.Completed != r.Total || r.Foundry.Saved <= saved {
						t.Fatal("unsettled", r, c.desk, c.crew[2].notices)
					}
					var total int64
					for _, line := range r.Foundry.Orders {
						p := c.crew[line.Seat]
						_, id := pressRecipe(line.Item)
						if p.minedUnits(line.Item) != 0 || p.minedUnits(id) != line.Units || line.Packed != line.Units {
							t.Fatal("incorrect shipment", line)
						}
						total += line.Litres
					}
					if total != r.Foundry.Saved || first.Foundry.Orders[0].Packed != 0 {
						t.Fatal("receipt changed")
					}
				})
			}
		}
	}
	if lessons != 42 {
		t.Fatal(lessons)
	}
}

// An instructor may finish a demonstration before letting the student
// submit anything. Keep the automatic platform working until the very
// end of the 12-minute classroom, across all core and compressor cycles.
func TestFoundryLateSubmission(t *testing.T) {
	for _, hull := range []int{150, 151, 152, 153, 154, 155} {
		t.Run(fmt.Sprint(hull), func(t *testing.T) {
			feed := []int{ice, upperAir, lunarFeed, rainbowStone, upperAir, ice}[hull-150]
			c, err := NewFoundry(hull, true, feed)
			if err != nil {
				t.Fatal(err)
			}
			w := c.World()
			provider := c.crew[1]
			p := c.crew[0]
			init := c.desk.Fuel
			for tick := 1; tick < 720000/TickMS-2; tick++ {
				w.Tick(nil)
				c.Evaluate()
				if c.state.Phase != "pack" || c.desk.Active != [3]bool{true, true, true} {
					t.Fatalf("tick %d phase %s slots %v fuel %d/%d notices %v", tick, c.state.Phase, c.desk.Active, c.desk.Fuel, init, provider.notices)
				}
			}
			if c.desk.Fuel != 0 || c.state.Completed != 2 {
				t.Fatalf("fuel balance %d partner done %d", c.desk.Fuel, c.state.Completed)
			}
			slots := provider.systems.slots
			cmd := Command{Op: "compress", Value: p.Active, Origin: p.sector + 1, Item: p.grid.info.Orbit, Mode: "hold", Party: c.party,
				Mills: []millOrder{{Target: provider.ID, Slot: 1, RunID: slots[1].Key, Lots: [][2]int{{ore, 84}, {titanium, 16}}},
					{Target: provider.ID, Slot: 2, RunID: slots[2].Key, Lots: [][2]int{{feed, 8}}}}}
			w.Command(p.ID, cmd)
			c.Evaluate()
			if c.state.Phase != "saved" || c.state.Completed != c.state.Total {
				t.Fatal(c.state, c.desk, p.notices)
			}
		})
	}
}
