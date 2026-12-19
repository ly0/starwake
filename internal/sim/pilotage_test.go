package sim

import (
	"encoding/json"
	"fmt"
	"math"
	"sync"
	"testing"
)

func askLaunch(w *World, p *pilot, mode string, to int) Command {
	c := Command{Op: "pilotage", Mode: mode, Origin: p.sector + 1, Item: p.grid.info.Orbit, Value: to}
	if p.Pilotage != nil {
		c.Target = p.Pilotage.Boat
	}
	w.Command(p.ID, c)
	return c
}

func TestPilotageStationsAndGates(t *testing.T) {
	w := New()
	p := join(t, w, "sailor", 0)
	p.smallOwner = true
	p.grid.dock(p)
	start := p.grid
	departure := gateGrid(0, 16)
	receiver := gateGrid(16, 0)
	view := map[int]*pilot{}
	for i, address := range [][2]int{{0, 0}, {0, departure}, {16, receiver}, {16, 18}} {
		q := join(t, w, fmt.Sprintf("observer-%d", i), address[0])
		if address[1] != 0 {
			transfer(t, w, q, address[1])
		}
		view[i] = q
	}
	if p.launch != nil || p.Pilotage != nil {
		t.Fatal("unrequested")
	}
	// Wrong side / stale state must never cause even an undock.
	askLaunch(w, p, "launch", departure)
	askLaunch(w, p, "undock", 2)
	if !p.Docked || p.launch != nil {
		t.Fatal("ineligible request consumed")
	}
	c := askLaunch(w, p, "undock", departure)
	if p.launch == nil || p.Docked || p.bound != launchConsent || p.Pilotage.Phase != "rally" {
		t.Fatal(p.notices, p.Pilotage)
	}
	boat := p.launch
	w.Command(p.ID, c)
	if p.launch != boat {
		t.Fatal("stale invitation replaced active launch")
	}
	assertWatching := func(at int) {
		t.Helper()
		var count int
		for i, q := range view {
			z := q.grid
			// Force a plain JSON publication in this grid, just as an
			// ordinary observer would see it on a due frame.
			var scene Scene
			z.publish(func(id string, data []byte) {
				if id != q.ID {
					return
				}
				var typ struct {
					Type string `json:"type"`
				}
				if json.Unmarshal(data, &typ) == nil && typ.Type == "scene" {
					if err := json.Unmarshal(data, &scene); err != nil {
						t.Fatal(err)
					}
				}
			}, true)
			if len(scene.Entities) == 0 {
				t.Fatal("no observer frame", i)
			}
			for _, e := range scene.Entities {
				if e.ID != boat.ID {
					continue
				}
				if e.Kind != "trader" || e.Variant != launchVariant || e.Class != launchClass || !e.Face.valid() || i != at {
					t.Fatalf("wrong public craft or grid %d %d %+v", i, at, e)
				}
				count++
			}
		}
		if count != 1 {
			t.Fatal("duplicate or missing launch", count, at)
		}
	}
	assertWatching(0)
	runLeg := func(i, from, to int) {
		t.Helper()
		origin := p.grid
		if p.Pilotage == nil || p.Pilotage.Phase != "rally" || p.voyage.To != to || p.launch != boat {
			t.Fatal(p.Pilotage, p.notices)
		}
		stage := p.Pilotage.Ticks
		steps(w, stage-1)
		if p.Action != "standby" || p.Energy < foldCost(p.sector, from, to, p.Class) || distance(&boat.Entity, &boat.rally) > .001 {
			t.Fatal("rendezvous", p.Action, p.Pilotage)
		}
		steps(w, 1)
		if !p.crossing() || p.Pilotage.Phase != "cross" || p.Wing == nil || p.Wing.Seats[1].Pilot != boat.ID || origin.objects[boat.ID] != nil || boat.Action != "cross" || boat.Target != p.Target {
			t.Fatal("departure", p.Pilotage, p.notices)
		}
		if p.Energy != 100-foldCost(p.sector, from, to, p.Class) {
			t.Fatal("charge", p.Energy)
		}
		ends := []axis3{origin.pilotTrack(p).at(1), origin.launchTrack(p).at(1)}
		askLaunch(w, p, "release", 0)
		steps(w, p.voyage.Frames-1)
		if p.grid != origin || p.launch != boat {
			t.Fatal("early handover")
		}
		steps(w, 1)
		if p.grid == origin || p.grid.info.Orbit != to || p.Action != "idle" || p.Pilotage == nil || p.Pilotage.Phase != "lead" || p.Wing != nil || p.launch != boat || p.grid.objects[boat.ID] != &boat.Entity || origin.objects[boat.ID] != nil {
			t.Fatal("arrival", p.Pilotage, p.notices)
		}
		hub := p.grid.launchHub()
		for k, e := range []*Entity{&p.ship, &boat.Entity} {
			d := distance(e, hub)
			if math.Abs(d-gateDropKM) > 1e-7 {
				t.Fatal("dropped at", d)
			}
			measured := waySpace(p.sector, to).add(offsetAtGrid(axis3{e.X, e.Y, e.Z}, hub))
			if measured.sub(ends[k]).length() > 1e-5 {
				t.Fatal("position discontinuity")
			}
		}
		assertWatching(i)
		if i == 1 {
			askLaunch(w, p, "jump", 16)
		} else {
			askLaunch(w, p, "dock", to)
		}
		if p.Action != "idle" {
			t.Fatal("authority before hand signal")
		}
		// Occupied arrival slots can turn the launch's last leg into a
		// detour. Check every coasting frame, including the original seven
		// seconds and at least one frame after the advertised hand signal.
		lead := p.Pilotage.Ticks
		if lead <= 0 || lead+1 >= launchWait {
			t.Fatalf("invalid lead at %d: %d ticks", to, lead)
		}
		for n := 1; n <= max(35, lead+1); n++ {
			steps(w, 1)
			a := p.Pilotage
			if a == nil || a.Phase != "lead" || a.Ticks != max(0, lead-n) || p.launch != boat {
				t.Fatalf("lead at %d frame %d/%d: %+v", to, n, lead, a)
			}
			seconds := float64(n*TickMS) / 1000
			coast := gateDropKM - .18*(1-math.Exp(-seconds/1.8))
			if p.Action != "idle" || p.Docked || p.grid.info.Orbit != to || math.Abs(distance(&p.ship, hub)-coast) > .001 {
				t.Fatalf("uncommanded service at %d frame %d/%d: %s, %.6f km, expected %.6f", to, n, lead, p.Action, distance(&p.ship, hub), coast)
			}
			if n >= lead && (boat.Action != "idle" || distance(&boat.Entity, hub) > gateUseKM) {
				t.Fatalf("late launch at %d frame %d/%d: %s, %.6f km", to, n, lead, boat.Action, distance(&boat.Entity, hub))
			}
		}
	}
	runLeg(1, 0, departure)
	if start.objects[boat.ID] != nil {
		t.Fatal("launch left at the station")
	}
	assertWatching(1)
	old := p.grid
	askLaunch(w, p, "jump", 1)
	if p.Action != "idle" {
		t.Fatal("wrong side")
	}
	askLaunch(w, p, "jump", 16)
	for n := 0; p.grid == old && n < 50; n++ {
		if distance(&p.ship, &old.gate) <= gateUseKM {
			t.Fatal("uncommitted gate")
		}
		steps(w, 1)
	}
	if p.grid.info.Orbit != receiver || p.sector != 16 || p.launch != boat || p.Pilotage.Phase != "entry" || !p.receiving() {
		t.Fatal("receiving", p.Pilotage, p.notices)
	}
	for _, e := range []*Entity{&p.ship, &boat.Entity} {
		if math.Abs(distance(e, &p.grid.gate)-gateArrivalKM) > 1e-6 {
			t.Fatal("reception", e)
		}
		for i, z := range []*sector{old, p.grid} {
			count := 0
			for _, pulse := range z.pulses {
				if pulse.Ship != e.ID {
					continue
				}
				count++
				if pulse.Arriving != (i == 1) || (i == 0 && pulse.KM > 2.5) || (i == 1 && pulse.KM != 12) {
					t.Fatal("receipt", pulse)
				}
			}
			if i == 1 && e == &p.ship {
				if count != 0 || len(z.flashes) != 1 || z.flashes[0].Count != 1 {
					t.Fatal("private arrival, public activation", count, z.flashes)
				}
			} else if count != 1 {
				t.Fatal("gate effects", count, i, e.ID)
			}
		}
	}
	assertWatching(2)
	w.Command(p.ID, c)
	if !p.receiving() {
		t.Fatal("stale undock spent protection")
	}
	askLaunch(w, p, "launch", 18)
	if p.receiving() {
		t.Fatal("departure with shielding")
	}
	runLeg(3, receiver, 18)
	assertWatching(3)
	askLaunch(w, p, "dock", 18)
	requireBerth(t, w, 70, p)
	if !p.Docked || p.launch != nil || p.Pilotage != nil || p.grid.objects[boat.ID] != nil || p.grid.info.Orbit != 18 {
		t.Fatal("berth", p.Pilotage, p.notices)
	}
	t.Log("four witnesses, two orbital transits, one explicit gate transfer and one final berth")
}

func TestPilotageCancel(t *testing.T) {
	w := New()
	p := join(t, w, "skipper", 0)
	z := p.grid
	to := gateGrid(0, 16)
	for _, cancel := range []string{"stop", "release", "move", "dock", "destroy", "logout", "power"} {
		p.stop()
		p.Energy = 100
		p.ship.X, p.ship.Y, p.ship.Z = 0, 0, 0
		askLaunch(w, p, "launch", to)
		if p.launch == nil {
			t.Fatal(cancel, p.Pilotage, p.notices)
		}
		id := p.launch.ID
		steps(w, launchMinimum-1)
		if err := w.EnrolWing(p.ID, ConvoyLeg{Ref: 8, System: 0, From: 0, To: to}); err == nil {
			t.Fatal("double manifest")
		}
		switch cancel {
		case "release":
			askLaunch(w, p, cancel, 0)
		case "destroy":
			z.dock(p)
			w.Command(p.ID, Command{Op: "undock"})
		case "logout":
			saved := w.Leave(p.ID)
			if err := w.Join(p.ID, "skipper", 0, saved); err != nil {
				t.Fatal(err)
			}
			p = w.registry[p.ID]
		case "power":
			p.Energy = 0
		default:
			w.Command(p.ID, Command{Op: cancel, X: 3})
		}
		steps(w, 2)
		if z.objects[id] != nil || p.launch != nil || p.Pilotage != nil || p.Wing != nil || p.bound != 0 || p.crossing() {
			t.Fatal("stale", cancel, p.Action, p.Pilotage)
		}
	}
	p.ship.X, p.ship.Y, p.ship.Z = 45, 45, 0
	askLaunch(w, p, "launch", to)
	if p.launch != nil {
		t.Fatal("invitation outside apron")
	}
}

func TestPilotageSteps(t *testing.T) {
	w := New()
	p := join(t, w, "connector", 0)
	var g sync.WaitGroup
	g.Add(2)
	go func() { defer g.Done(); steps(w, 240) }()
	go func() {
		defer g.Done()
		for i := 0; i < 80; i++ {
			w.Command(p.ID, Command{Op: "pilotage", Mode: "launch", Origin: 1, Value: gateGrid(0, 16)})
			w.Command(p.ID, Command{Op: "stop"})
		}
	}()
	g.Wait()
}
