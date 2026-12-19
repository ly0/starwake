package sim

import (
	"encoding/json"
	"fmt"
	"math"
	"math/rand"
	"testing"
)

func TestOperationLaneVolumes(t *testing.T) {
	a := operationLane{axis3{x: -4}, axis3{x: 4}, .5}
	for i, x := range []struct {
		b   operationLane
		hit bool
	}{
		{operationLane{axis3{y: -4}, axis3{y: 4}, .5}, true},
		{operationLane{axis3{y: -4, z: 1.061}, axis3{y: 4, z: 1.061}, .5}, false},
		{operationLane{axis3{y: -4, z: 1.059}, axis3{y: 4, z: 1.059}, .5}, true},
		{operationLane{axis3{x: -1, y: 1}, axis3{x: 10, y: 1}, .5}, true},
		{operationLane{axis3{x: 6}, axis3{x: 10}, .5}, false},
		{operationLane{axis3{}, axis3{}, .5}, true},
		{operationLane{axis3{x: 5.061}, axis3{x: 5.061}, .5}, false},
		{operationLane{axis3{x: 5.059}, axis3{x: 5.059}, .5}, true},
	} {
		if a.meets(x.b) != x.hit || x.b.meets(a) != x.hit {
			t.Fatalf("case %d", i)
		}
	}
}

func TestOperationBeaconSpeedBoundary(t *testing.T) {
	w, p, now := shipwright(t, 1)
	opArmPilot(t, w, p, 156, 3, 0)
	w.Command(p.ID, Command{Op: "undock"})
	g := operationStart(t, w, p, opAnalysis)
	opNear(p, g.ally)
	*now += 60
	link := opTask(g, "link", g.ally)
	for _, x := range []struct {
		v     axis3
		ready bool
	}{
		{axis3{x: .001499}, false}, {axis3{z: .0010001}, false},
		{axis3{y: .00095, z: .00035}, false}, {axis3{x: .000999}, true}, {axis3{z: .001}, true},
	} {
		p.velocityAt(x.v)
		q := runOrder(t, w, p, Command{Mode: "list"})
		if q.LinkReady != x.ready {
			t.Fatal("board disagrees", x)
		}
		var status struct {
			LinkReady bool `json:"linkReady"`
		}
		if err := json.Unmarshal(w.Command(p.ID, Command{Op: "operations", Mode: "status", Ref: g.record.ID}), &status); err != nil || status.LinkReady != x.ready {
			t.Fatal("status disagrees", x, status, err)
		}
		if !x.ready {
			rejectOrder(t, w, p, link)
		}
	}
	if q := runOrder(t, w, p, link); q.LinkReady || !q.Local.Keyed {
		t.Fatal("link status")
	}
}

// Establish the launch checkpoint in port. The clock, flight, release,
// contact and braking path use ordinary commands and physics.
func TestOperationFormationArrival(t *testing.T) {
	for _, scenario := range []struct {
		name           string
		rangeKM, later int
	}{
		{"together", 0, 0}, {"reinforcement", 0, 8}, {"offset", 10, 0},
	} {
		t.Run(scenario.name, func(t *testing.T) {
			w, lead, now := shipwright(t, 1)
			const size = 16
			team := [size]*pilot{lead}
			for i := range team {
				if i > 0 {
					p := slotPilot(t, w, fmt.Sprintf("audit%02d", i), 1, 0)
					p.Institute, p.Ranks = lead.Institute, lead.Ranks
					team[i] = p
				}
				opArmPilot(t, w, team[i], 156, 3, 0)
			}
			w.hub.Fronts = map[int]*operationFront{geo.Stars[1].Group: {ID: w.hub.next(), Began: *now, Until: *now + 86400, Cleared: 4}}
			launch := func(p *pilot) int {
				w.Command(p.ID, Command{Op: "undock"})
				q := runOrder(t, w, p, Command{Mode: "list"})
				entry := q.Rows[opMother-1]
				r := runOrder(t, w, p, Command{Mode: "launch", Value: opMother, Ref: entry.Ref, RunID: q.Front.ID, RangeKM: scenario.rangeKM})
				return r.Rows[opMother-1].Way
			}
			to := launch(lead)
			for i := 1; i < size-scenario.later; i++ {
				if launch(team[i]) != to {
					t.Fatal("split field")
				}
			}
			var seat [size]*WingSeat
			var landed [size]bool
			first, all, arrivals := -1, -1, 0
			minGap, maxRadius := math.Inf(1), 0.
			for frame := 0; frame < 4600; frame++ {
				w.Tick(nil)
				if frame%5 == 4 {
					*now++
				}
				if scenario.later > 0 && first >= 0 && frame == first+15 {
					for _, p := range team[size-scenario.later:] {
						if launch(p) != to {
							t.Fatal("reinforcements lost site")
						}
					}
				}
				for i, p := range team {
					if p.crossing() {
						if p.Drop == nil || p.Drop.Pilot != p.ID {
							t.Fatal("missing assigned endpoint", i)
						}
						if seat[i] != nil && *seat[i] != *p.Drop {
							t.Fatal("endpoint moved", i)
						}
						s := *p.Drop
						seat[i] = &s
						continue
					}
					if p.grid.info.Orbit != to {
						continue
					}
					if !landed[i] {
						if seat[i] == nil || p.position().sub(seat[i].point()).length() > 1e-7 {
							t.Fatal("arrival discontinuity", i, p.position(), seat[i])
						}
						if scenario.rangeKM > 0 {
							d := p.position().length() - p.ship.rim() - float64(operationMarkerM)/1000
							if math.Abs(d-float64(scenario.rangeKM)) > 1e-7 {
								t.Fatal("requested range lost", i, d)
							}
						}
						if first < 0 {
							first = frame
						}
						landed[i] = true
						arrivals++
						if arrivals == size {
							all = frame
						}
					}
					at := p.position()
					maxRadius = max(maxRadius, at.length())
					if at.length() < approachRadius(&p.ship)+float64(operationMarkerM)/1000+.0599 {
						t.Fatalf("hit centre beacon pilot %d at %d, distance %.5f", i, frame, at.length())
					}
					for j, q := range team[:i] {
						if !landed[j] {
							continue
						}
						gap := at.sub(q.position()).length() - approachRadius(&p.ship) - approachRadius(&q.ship)
						minGap = min(minGap, gap)
						if gap < .0599 {
							t.Fatalf("overlap %d/%d at frame %d, gap %.3fm", i, j, frame, gap*1000)
						}
					}
				}
				if all >= 0 && frame >= all+1200 {
					break
				}
			}
			if arrivals != size || maxRadius > opPayKM {
				for i, p := range team {
					if !landed[i] {
						t.Logf("grounded %d action=%s target=%s pos=%v pilot=%v align=%v ticks=%d seat=%v notes=%v", i, p.Action, p.Target, p.position(), p.velocity, p.turn, p.slipTicks, seat[i], p.notices)
					}
				}
				t.Fatal("formation", arrivals, maxRadius)
			}
			t.Logf("team %d start %d last %d hull %.3f km min %.3f m outer %.3f km", arrivals, first, all, approachRadius(&lead.ship), minGap*1000, maxRadius)
		})
	}
}

// Different rim sizes can force one member inside the taper of a crowded
// station mouth. A clear starting point alone does not clear the full burn.
// The seeds reproduce different assignments of hulls to departure positions.
func TestOperationMixedDeparture(t *testing.T) {
	hulls := [...]int{166, 157, 171, 163, 160, 168, 159, 158, 156, 161, 162, 164, 165, 167, 169, 170}
	for _, seed := range []int64{0, 1, 3, 4, 5, 9, 10, 12} {
		t.Run(fmt.Sprintf("order%d", seed), func(t *testing.T) {
			w, lead, now := shipwright(t, 1)
			var team [len(hulls)]*pilot
			for i, hull := range hulls {
				p := lead
				if i != 0 {
					p = slotPilot(t, w, fmt.Sprintf("escort%d", i), lead.sector, 0)
					p.Institute, p.Ranks = lead.Institute, lead.Ranks
				}
				opArmPilot(t, w, p, hull, 0, 0)
				team[i] = p
			}
			w.hub.Fronts = map[int]*operationFront{geo.Stars[1].Group: {ID: w.hub.next(), Began: *now, Until: *now + 86400, Cleared: 4}}
			order := rand.New(rand.NewSource(seed)).Perm(len(team))
			if seed == 0 {
				// The leader undocks last after the escorts have all issued
				// their departures in the same server frame.
				for i := range order {
					order[i] = (i + 1) % len(team)
				}
			}
			for _, i := range order {
				w.Command(team[i].ID, Command{Op: "undock"})
			}
			for _, p := range team {
				origin := p.position()
				board := runOrder(t, w, p, Command{Mode: "list"})
				runOrder(t, w, p, Command{Mode: "launch", Value: opMother, Ref: board.Rows[opMother-1].Ref, RunID: board.Front.ID})
				if p.Action != "spool" || p.position() != origin || p.velocity != (axis3{}) {
					t.Fatal("departure must start at the undock point, at rest", p.Active, p.Action)
				}
			}
			var left [len(team)]bool
			remaining := len(team)
			for frame := 0; frame < 1950 && remaining > 0; frame++ {
				w.Tick(nil)
				if frame%5 == 4 {
					*now++
				}
				for i, p := range team {
					if left[i] {
						continue
					}
					if p.bumps > 0 || !p.crossing() && p.Action != "spool" {
						t.Fatalf("hull %d interrupted at tick %d, action %s, contacts %d, notices %v", p.Active, frame, p.Action, p.bumps, p.notices)
					}
					if p.crossing() {
						left[i] = true
						remaining--
					}
				}
			}
			if remaining != 0 {
				t.Fatalf("%d of %d ships still in the home grid", remaining, len(team))
			}
		})
	}
}
