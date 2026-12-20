package sim

import (
	"bytes"
	"encoding/json"
	"math"
	"testing"
)

func TestElevatedGateApproach(t *testing.T) {
	w := New()
	p := ringPilot(t, w, 0, 16, "above", "s3")
	west := ringPilot(t, w, 0, 16, "below", "")
	east := ringPilot(t, w, 16, 0, "beyond", "s3")
	gate := &west.grid.gate
	w.Command(p.ID, Command{Op: "move", X: gate.X, Y: gate.Y, Z: 8})
	steps(w, 45)
	if p.ship.X != gate.X || p.ship.Y != gate.Y || p.ship.Z != 8 || p.Action != "idle" {
		t.Fatal("failed to reach zenith", p.ship)
	}
	before := w.frame
	w.Command(p.ID, Command{Op: "jump", Origin: 1, Value: 16, Target: gate.ID})
	last := 0
	for starterDistance(last+1) < 8-gate.rim()-gateUseKM {
		last++
	}
	steps(w, last)
	if p.grid != west.grid || math.Abs(centerDistance(&p.ship, gate)-(8-starterDistance(last))) > 1e-8 || p.Action != "jump" {
		t.Fatal("jumped on projected overlap", p.ship)
	}
	w.Tick(nil)
	if p.grid != east.grid || p.entry.Pad == 0 || math.Abs(distance(&p.ship, &east.grid.gate)-12) > 1e-8 || !p.receiving() {
		t.Fatal("failed spherical reception", p.ship)
	}
	found := false
	for _, fx := range west.grid.pulses {
		if fx.Ship != p.ID {
			continue
		}
		if fx.X != gate.X || fx.Y != gate.Y || fx.Z != math.Round((2.5+gate.rim())*100)/100 || fx.KM != 2.5 || fx.Arriving {
			t.Fatal("wrong height in departure pulse", fx)
		}
		found = true
	}
	if !found {
		t.Fatal("missing handover cue")
	}
	t.Logf("directly above gate, from 8 km to entry in %d ticks, receiver distance %.1f km", w.frame-before, distance(&p.ship, &east.grid.gate))
}
func TestElevatedDockAndPilot(t *testing.T) {
	r := berth(t)
	p := r.p
	r.do(Command{Op: "undock"})
	start := p.ship
	r.do(Command{Op: "move", Mode: "height", Origin: 1, Z: 7.2, X: 12, Y: 23})
	steps(r.World, 20)
	if p.Action != "move" || p.ship.Z >= 7.2 || p.ship.Z <= 0 {
		t.Fatal("ascent lacks braking", p.ship)
	}
	steps(r.World, 20)
	if p.ship.X != start.X || p.ship.Y != start.Y || math.Abs(p.ship.Z-7.2) > 1e-7 || p.Action != "idle" {
		t.Fatal("ascent drift", p.ship)
	}
	for _, bad := range []Command{{Op: "move", Z: math.NaN()}, {Op: "move", Z: localLimitKM + .01}, {Op: "move", Z: -localLimitKM - .01}, {Op: "move", Origin: 2, Z: 3}, {Op: "move", Origin: 1, Item: 18, Z: -1}, {Op: "move", Mode: "else"}} {
		r.do(bad)
		if p.Action != "idle" {
			t.Fatal("bad vector accepted", bad)
		}
	}
	r.do(Command{Op: "move", Mode: "level", X: -7, Y: 5})
	steps(r.World, 20)
	if distance(&p.ship, &r.z.port) != 7.2 {
		t.Fatal("level move", p.ship)
	}
	r.do(Command{Op: "bookmark", Mode: "add", Note: "上空"})
	data := r.World.Save(p.ID)
	if !bytes.Contains(data, []byte(`"Z":7.2`)) {
		t.Fatal("save missing height")
	}
	r.reload(t, 1)
	p = r.p
	if len(p.Markers) != 1 || p.Markers[0].Z != 7.2 || p.ship.Z != 7.2 {
		t.Fatal("rejoin lost height", p.ship, p.Markers)
	}
	fix := r.z.surveyFix(p)
	if fix != (fieldFix{1, 0, 0, 720}) || !fix.valid(0) {
		t.Fatal("elevation not captured", fix)
	}
	fresh, _ := json.Marshal(fix)
	old, _ := json.Marshal(fieldFix{1, 1, 1})
	if string(fresh) != "[1,0,0,720]" || string(old) != "[1,1,1]" || (fieldFix{1, 3000, 0, -3000}).valid(0) {
		t.Fatal("bad sensor contract", string(fresh), string(old))
	}
	r.do(Command{Op: "dock"})
	// Check descent to the outer turn, the level run and every step,
	// including the final handover. A transfer at the old 1 km trigger
	// would have zeroed both in one step while still near cruise.
	slowing, inside := false, false
	for i := 1; i <= 110 && !p.Docked; i++ {
		start, v, m := p.position(), p.velocity, p.drive()
		r.Tick(nil)
		checkFreeBerthingStep(t, p, m, start, v)
		if p.ship.Z > start.z+1e-9 || p.ship.Z < -1e-9 {
			t.Fatalf("reversed on vertical approach at tick %d: %v", i, p.position())
		}
		if i == 25 {
			// At five seconds the helm must still be heading for the
			// outer turn on a straight 7.2 km by 3.024 km diagonal.
			out := r.z.solid().outbound()
			want := flightCenter(&r.z.port).add(out.mul(3.024 * (1 - p.ship.Z/7.2)))
			want.z = p.ship.Z
			if !p.berthStatus().Lead || math.Abs(p.ship.Z-3.2017783079) > 1e-6 || p.position().sub(want).length() > 1e-6 {
				t.Fatalf("unexpected side approach at five seconds: %v", p.position())
			}
		}
		if p.velocity.length() < v.length() {
			slowing = true
		}
		if !p.Docked && distance(&p.ship, &r.z.port) <= 1 {
			if !slowing {
				t.Fatal("late braking")
			}
			inside = true
		}
	}
	if !p.Docked || p.ship.Z != 0 || !inside || p.Speed != 0 {
		t.Fatal("side approach did not finish at rest", p.ship, p.Speed)
	}
}

func TestElevatedCircumnavigation(t *testing.T) {
	w := New()
	p := ringPilot(t, w, 0, 16, "loop", "s3")
	e := &p.grid.gate
	for _, start := range []axis3{{4, 0, 3}, {0, 0, -5}, {3, 4, 0}} {
		start = start.mul((5 + e.rim()) / 5)
		p.rest()
		p.ship.X, p.ship.Y, p.ship.Z = e.X+start.x, e.Y+start.y, e.Z+start.z
		w.Command(p.ID, Command{Op: "orbit", Target: e.ID, Value: 5})
		minZ, maxZ := 10., -10.
		for i := 1; i <= 320; i++ {
			prev := p.ship
			w.Tick(nil)
			if math.Abs(distance(&p.ship, e)-5) > .01 || distance(&p.ship, &prev) > .36000001 || math.IsNaN(p.ship.Z) || (i > 120 && math.Abs(distance(&p.ship, e)-5) > 1e-6) {
				t.Fatal("bad inclined orbit", i, p.ship)
			}
			if i <= 120 {
				continue
			}
			minZ = min(minZ, p.ship.Z)
			maxZ = max(maxZ, p.ship.Z)
		}
		if math.Abs(maxZ-math.Abs(start.z)) > .005 || math.Abs(minZ+math.Abs(start.z)) > .005 {
			t.Fatal("did not sustain inclination", start, minZ, maxZ)
		}
		p.rest()
		p.ship.X, p.ship.Y, p.ship.Z = e.X+start.x, e.Y+start.y, e.Z+start.z
		w.Command(p.ID, Command{Op: "hold", Target: e.ID, Value: 8})
		steps(w, 30)
		if math.Abs(p.ship.Z-start.z*(8+e.rim())/(5+e.rim())) > .000001 || math.Abs(distance(&p.ship, e)-8) > 1e-7 {
			t.Fatal("hold changed bearing", p.ship)
		}
	}
}
func TestElevatedSlipAndScenes(t *testing.T) {
	w := New()
	p := ringPilot(t, w, 0, 16, "slip", "s3")
	plain := ringPilot(t, w, 0, 16, "observer", "")
	line := findLine(0, 16)
	// During the second inspection the pilot is back at Z=0 but the
	// scheduled carrier is already on its inclined approach.
	start := line.next(0, 1780000000000/TickMS) + int64(line.Span[castOff]+line.Span[outboundLeg])
	duration := alignTicks + flightEnvelope((160-p.grid.gate.rim()-2-starterDistance(alignTicks))*1000, geo.WarpSpeed[p.Class], 1800).Ticks
	w.millis = func() int64 { return (start + int64(w.frame) - int64(duration) - 4) * TickMS }
	e := &p.grid.gate
	p.ship.X, p.ship.Y, p.ship.Z = e.X, e.Y, -160
	w.Command(p.ID, Command{Op: "slip", Target: e.ID})
	steps(w, duration-1)
	if p.Action != "slip" || p.ship.Z >= -(2+e.rim()) {
		t.Fatal("vertical slip too short", p.ship)
	}
	inspect := func(z float64) {
		t.Helper()
		var wire []byte
		var scene Scene
		w.Tick(func(id string, b []byte) {
			if id == p.ID && IsStreamFrame(b) {
				wire = b
			}
			if id == plain.ID {
				var sc Scene
				if json.Unmarshal(b, &sc) == nil && sc.Type == "scene" {
					scene = sc
				}
			}
		})
		if len(wire) == 0 || scene.Frame != w.frame {
			t.Fatal("observers failed", w.frame, len(wire), scene.Frame)
		}
		// Compare every sparse index to the independent JSON observer.
		// A level pilot can share the gate with an elevated liner.
		found := false
		var heights [][2]int
		for i, ent := range scene.Entities {
			if ent.ID == p.ID {
				found = true
				if ent.Z != z {
					t.Fatal("pilot altitude", ent.Z, z)
				}
			}
			if ent.Z != 0 {
				heights = append(heights, [2]int{i, int(math.Round(ent.Z * 100))})
			}
		}
		if !found {
			t.Fatal("pilot absent")
		}
		if z == 0 && len(heights) == 0 {
			t.Fatal("test must include the elevated packet ship")
		}
		key := []byte(`"heights":`)
		pos := bytes.LastIndex(wire, key)
		if len(heights) == 0 {
			if pos >= 0 {
				t.Fatal("nonempty altitude extension on flat grid")
			}
		} else {
			expected, _ := json.Marshal(heights)
			if pos < 0 || !bytes.HasPrefix(wire[pos+len(key):], expected) {
				t.Fatal("altitude table", string(expected))
			}
		}
	}
	inspect(-math.Round((2+e.rim())*100) / 100)
	if p.Action != "idle" || math.Abs(distance(&p.ship, e)-2) > 1e-7 {
		t.Fatal("bad slip arrival", p.ship)
	}
	w.Command(p.ID, Command{Op: "move", Mode: "height"})
	steps(w, 24)
	inspect(0)
	w.Command(p.ID, Command{Op: "move", X: -48, Y: 48, Z: -48})
	steps(w, 270)
	inspect(-48)
	if p.Action != "idle" || p.ship.X != -48 || p.ship.Y != 48 || p.ship.Z != -48 {
		t.Fatal("boundary", p.ship)
	}
	if err := w.Join(p.ID, p.ID, 0, w.Leave(p.ID)); err != nil {
		t.Fatal(err)
	}
}

func TestElevatedHuntAndRetreat(t *testing.T) {
	r := berth(t)
	p, z := r.p, r.z
	r.do(Command{Op: "undock"})
	r.elapse(30)
	drillAtBerth(t, z)
	a := &z.crew[0]
	p.ship.X, p.ship.Y, p.ship.Z = a.X, a.Y, 14
	z.hunt(a, 0, 0)
	if a.Target != "" || a.Z != 0 {
		t.Fatal("saw distant ship", a)
	}
	p.ship.X, p.ship.Y, p.ship.Z = a.X, a.Y, 9
	initial := p.Shield
	for i := 0; i < 10; i++ {
		z.hunt(a, 0, 0)
	}
	if a.Target != p.ID || p.Shield != initial || a.Z <= 0 || a.Z >= 2.9 {
		t.Fatal("premature strike", a, p.Shield)
	}
	for n := 0; n < 60 && p.Shield == initial; n++ {
		if distance(&p.ship, &a.Entity) <= 6 {
			t.Fatal("missed crossing", a.Z)
		}
		z.hunt(a, 0, 0)
	}
	if p.Shield >= initial || distance(&p.ship, &a.Entity) > 6 || a.Z < 3 {
		t.Fatal("no contact", a.Z, p.Shield)
	}
	high := a.Z
	z.wreck(&a.Entity)
	if site := z.space.finds[len(z.space.finds)-1]; site.Z != a.Z || z.effects[len(z.effects)-1].Z != math.Round(high*100)/100 {
		t.Fatal("debris fell out of plane", site, a)
	}
	p.ship.Z = 30
	z.hunt(a, 0, 0)
	if a.Target != "" || a.Z < high || a.Z > high+.29 {
		t.Fatal("lost momentum after changing direction", a.Z, high)
	}
	for range 40 {
		z.hunt(a, 0, 0)
	}
	if a.Z >= high || a.Target != "" {
		t.Fatal("patrol did not descend", a.Z)
	}
}

func TestElevatedLegacyField(t *testing.T) {
	var fix fieldFix
	for _, sample := range []string{`[1,3,2,-42]`, `[1,3,2]`} {
		if err := json.Unmarshal([]byte(sample), &fix); err != nil {
			t.Fatal(err)
		}
		if !fix.valid(0) {
			t.Fatal(sample)
		}
		if out, _ := json.Marshal(fix); string(out) != sample {
			t.Fatal(sample, fix)
		}
	}
}
