package sim

import (
	"bytes"
	"encoding/json"
	"math"
	"testing"
)

func TestBearingScale(t *testing.T) {
	for _, v := range []struct {
		vec  axis3
		want heading
	}{
		{axis3{0, 1, 0}, heading{36000, 0}},
		{axis3{1, 0, 0}, heading{9000, 0}},
		{axis3{-1, -1, 0}, heading{22500, 0}},
		{axis3{0, 0, 1}, heading{400, 9000}},
		{axis3{0, 0, -1}, heading{400, -9000}},
		{axis3{1, 0, 1}, heading{9000, 4500}},
	} {
		if q := (heading{400, 0}).turned(v.vec); q != v.want {
			t.Fatal(v, q)
		}
	}
	for az := -18000; az <= 18000; az += 43 {
		for el := -9000; el <= 9000; el += 179 {
			u := heading{az, el}.vector()
			h := initialHeading.turned(u)
			if !h.valid() || h.vector().sub(u).length() > .00014 {
				t.Fatal(az, el, h)
			}
			other := h.turned(u.mul(-1))
			for _, tick := range []float64{.1, .5, .8} {
				axis := h.toward(other, tick)
				if math.Abs(axis.vector().dot(h.vector())-math.Cos(math.Pi*tick)) > .00015 {
					t.Fatal("half turn", h, other, tick, axis)
				}
			}
		}
	}
	if q := (heading{35000, 0}).toward(heading{1000, 0}, .5); q != (heading{36000, 0}) {
		t.Fatal("north", q)
	}
}

func TestStandbyCourse(t *testing.T) {
	w := New()
	p := join(t, w, "pilot", 0)
	join(t, w, "witness", 0)
	gate := gateGrid(0, 16)
	cmd := Command{Op: "standby", Origin: 1, Value: gate}
	depart := cmd
	depart.Op = "transferOrbit"
	here := p.ship
	energy := p.Energy
	w.Command(p.ID, cmd)
	if p.Action != "standby" || p.Target != wayTarget(gate) {
		t.Fatal(p.Self)
	}
	track := p.grid.pilotTrack(p)
	off := track.at(1 / track.to.sub(track.from).length()).sub(track.from)
	want := axis3{off.x, -off.y, off.z}.direction()
	var seen int
	for j := 1; j <= readyTicks+30; j++ {
		var scenes []Scene
		w.Tick(func(id string, b []byte) {
			if id != "witness" || !bytes.Contains(b, []byte(`"type":"scene"`)) {
				return
			}
			var s Scene
			if err := json.Unmarshal(b, &s); err != nil {
				t.Fatal(err)
			}
			scenes = append(scenes, s)
		})
		if len(scenes) != 1 {
			t.Fatal(j, len(scenes))
		}
		for _, s := range scenes {
			for _, obj := range s.Entities {
				if obj.ID == p.ID {
					if obj.Face != p.face || obj.Action != "standby" {
						t.Fatal("observer", j, obj, p.face)
					}
					seen++
				}
			}
		}
		if j == 4 {
			w.Command(p.ID, cmd)
		} // repeated inputs must not reset the preparation
		secs := float64(j) / 5
		speed := 1.8 * (1 - math.Exp(-secs/1.8))
		km := 1.8 * (secs - speed)
		moved := separationVector(&here, &p.ship)
		if p.Energy != energy || p.Speed != int(math.Round(speed*1000)) || math.Abs(moved.length()-km) > 1e-8 || moved.direction().sub(want).length() > .00018 || p.grid.info.Orbit != 0 || p.Action != "standby" || p.Alignment == nil || p.Alignment.Left != max(0, 13-j) {
			t.Fatal("prealignment did not advance along tangent", j, speed, km, p.Speed, moved, p.Alignment)
		}
		if p.Phase != float64(min(j, readyTicks))/readyTicks {
			t.Fatal(j, p.Phase)
		}
	}
	if seen != readyTicks+30 || p.face.vector().sub(want).length() > .00018 {
		t.Fatal("tangent", want, p.face, seen)
	}
	w.Command(p.ID, depart)
	if p.Action != "spool" || p.slipTicks != readyTicks || p.Energy != energy {
		t.Fatal("not primed")
	}
	w.Tick(nil)
	if !p.crossing() || p.Energy != energy-foldCost(0, 0, gate, p.Class) {
		t.Fatal(p.Self)
	}
	steps(w, p.voyage.Frames)
	if p.grid.info.Orbit != gate || p.Action != "idle" {
		t.Fatal("arrival")
	}
	want = foldDirection(track, true).direction()
	if p.face.vector().sub(want).length() > .00015 {
		t.Fatal("inbound", want, p.face)
	}
	wantFace := p.face
	saved := w.Leave(p.ID)
	if err := w.Join("pilot", "pilot", 0, saved); err != nil || w.registry["pilot"].face != wantFace {
		t.Fatal("direction", err)
	}
}

func TestStandbyBinding(t *testing.T) {
	w := New()
	p := join(t, w, "pilot", 0)
	cmd := Command{Op: "standby", Origin: 1, Value: gateGrid(0, 16)}
	for _, bad := range []Command{
		{Op: "standby", Origin: 1, Value: 0},
		{Op: "standby", Origin: 2, Value: cmd.Value},
		{Op: "standby", Origin: 1, Item: 1, Value: cmd.Value},
		{Op: "standby", Origin: 1, Value: 33832974},
		{Op: "standby", Origin: 1, Value: cmd.Value, RangeKM: 4},
	} {
		w.Command(p.ID, bad)
		if p.Action != "idle" {
			t.Fatal("malformed", bad)
		}
	}
	depart := cmd
	depart.Op = "transferOrbit"
	for _, n := range []int{0, 1, 6, 9, readyTicks, 30} {
		w.Command(p.ID, cmd)
		steps(w, n)
		w.Command(p.ID, depart)
		if p.slipTicks != min(n, readyTicks) {
			t.Fatal(n, p.slipTicks)
		}
		w.Command(p.ID, Command{Op: "stop"})
	}
	w.Command(p.ID, cmd)
	steps(w, readyTicks)
	w.Command(p.ID, Command{Op: "dock"})
	if p.Action == "standby" {
		t.Fatal("not interrupted")
	}
	w.Command(p.ID, depart)
	if p.slipTicks != 0 {
		t.Fatal("preparation survived another action")
	}
	w.Command(p.ID, cmd)
	steps(w, readyTicks)
	other := depart
	other.Value = 1
	w.Command(p.ID, other)
	if p.Action != "spool" || p.slipTicks != 0 {
		t.Fatal("wrong destination")
	}
	w.Command(p.ID, cmd)
	steps(w, readyTicks)
	p.Energy = 0
	w.Command(p.ID, depart)
	if p.Action != "standby" || p.Energy != 0 {
		t.Fatal("skipped energy requirement")
	}
	s := w.Leave(p.ID)
	if err := w.Join("p", "p", 0, s); err != nil {
		t.Fatal(err)
	}
	p = w.registry["p"]
	if p.Action != "idle" || p.slipTicks != 0 || p.Phase != 0 {
		t.Fatal("primed after reconnect")
	}
	p.run = &raceRun{}
	w.Command(p.ID, cmd)
	if p.Action == "standby" {
		t.Fatal("race bypass")
	}
	p.run = nil
}

func TestOutboundPrivate(t *testing.T) {
	w := New()
	p := join(t, w, "sender", 0)
	join(t, w, "sightseer", 0)
	if err := w.JoinSession("compact", "compact", 0, nil, "s3"); err != nil {
		t.Fatal(err)
	}
	point := bookmark{Orbit: 33832974, X: -.42, Y: .59, Z: 2.56, Name: "隐匿坐标"}
	p.Markers = []bookmark{point}
	w.Command(p.ID, backToMark(point, 0, 0))
	for i := 0; i < spoolTicks+4; i++ {
		owner, guest, small := false, false, false
		w.Tick(func(id string, b []byte) {
			if id == p.ID {
				if bytes.Contains(b, []byte("way-33832974")) {
					owner = true
				}
				return
			}
			if bytes.Contains(b, []byte("33832974")) || bytes.Contains(b, []byte(point.Name)) {
				t.Errorf("private waypoint in %s", id)
			}
			if id == "compact" && IsStreamFrame(b) {
				small = true
			}
			if id == "sightseer" && bytes.Contains(b, []byte(`"type":"scene"`)) {
				guest = true
			}
		})
		if !owner || !guest || !small {
			t.Fatal("missing packets", owner, guest, small)
		}
	}
}

func TestAttitudeThroughDeparture(t *testing.T) {
	w := New()
	p := join(t, w, "rudder", 0)
	check := func(n axis3) {
		t.Helper()
		if p.face.vector().sub(n.direction()).length() > .00016 {
			t.Fatal(p.Action, p.face, n)
		}
	}
	z := p.grid
	z.dock(p)
	standby := Command{Op: "standby", Origin: 1, Value: gateGrid(0, 16)}
	w.Command(p.ID, standby)
	if !p.Docked || p.Action == "standby" {
		t.Fatal("turned inside hangar")
	}
	w.Command(p.ID, Command{Op: "undock"})
	if p.Docked || p.grid != z {
		t.Fatal("departure")
	}
	check(separationVector(&z.port, &p.ship))
	target := axis3{2.12, 3.55, .37}
	w.Command(p.ID, Command{Op: "move", Origin: 1, X: p.ship.X + target.x, Y: p.ship.Y + target.y, Z: p.ship.Z + target.z})
	steps(w, 5)
	check(target)
	w.Command(p.ID, standby)
	steps(w, 4)
	if p.Action != "standby" {
		t.Fatal(p.Action)
	}
	next := Command{Op: "move", Origin: 1, X: p.ship.X, Y: p.ship.Y, Z: p.ship.Z - 1}
	old, initial := p.velocity, p.position()
	w.Command(p.ID, next)
	if p.velocity != old {
		t.Fatal("instant turn")
	}
	steps(w, 1)
	check(p.position().sub(initial))
	if p.velocity.dot(old) <= 0 {
		t.Fatal("turn lost momentum")
	}
	for i := 0; i < 74 && p.Action == "move"; i++ {
		w.Tick(nil)
	}
	if p.Speed != 0 || p.position().sub(axis3{next.X, next.Y, next.Z}).length() > 1e-7 {
		t.Fatal("arrival", p.ship, p.Speed)
	}
	saved := p.face
	steps(w, 5)
	if p.Action != "idle" || p.face != saved || p.slipTicks != 0 {
		t.Fatal("turn on stopping", p.Self, p.face, saved)
	}
	w.Command(p.ID, standby)
	steps(w, readyTicks)
	exit := p.face
	to := standby.Value
	w.Command(p.ID, Command{Op: "arrivalOrbit", Origin: 1, Value: to, RangeKM: 27})
	if p.slipTicks != readyTicks {
		t.Fatal("new landing lost common exit vector")
	}
	track := z.pilotTrack(p)
	steps(w, 1)
	if p.face != exit || !p.crossing() {
		t.Fatal("cross", p.face, exit)
	}
	steps(w, p.voyage.Frames)
	if p.grid.info.Orbit != to || p.Action != "idle" {
		t.Fatal(p.Self)
	}
	check(foldDirection(track, true))
	check(separationVector(&p.ship, &p.grid.gate))
	w.Command(p.ID, Command{Op: "jump", Value: 16})
	for i := 0; i < 320 && p.sector == 0; i++ {
		w.Tick(nil)
	}
	if p.sector != 16 || p.grid.info.Orbit != gateGrid(16, 0) {
		t.Fatal("receiving side", p.Self)
	}
	check(separationVector(&p.grid.gate, &p.ship))
}
