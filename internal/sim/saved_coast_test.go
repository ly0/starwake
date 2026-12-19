package sim

import (
	"bytes"
	"encoding/json"
	"fmt"
	"math"
	"testing"
)

func coastClock(w *World) *int64 {
	ms := w.gateTime()
	w.now = func() int64 { return ms / 1000 }
	w.millis = func() int64 { return ms }
	return &ms
}

// Reference flight uses the gameplay stepper one tick at a time. This
// deliberately does not use the multi-tick integration shortcut.
func checkCoast(t *testing.T, p *pilot, want, velocity axis3) {
	t.Helper()
	if gap := p.position().sub(want).length(); !(gap < 1e-8) {
		t.Fatalf("drift error %.7f m at %+v, expected %+v", gap*1000, p.position(), want)
	}
	if gap := p.velocity.sub(velocity).length(); !(gap < 1e-10) || p.Speed != int(math.Round(velocity.length()*1000)) {
		t.Fatalf("velocity error %g m/s, got %+v (%d), want %+v", gap*1000, p.velocity, p.Speed, velocity)
	}
	if p.Action != "idle" || p.Target != "" || p.demand != (axis3{}) || p.BoostTicks != 0 || p.Rack.Switches.Drive != 0 || p.lights != 0 {
		t.Fatalf("order replayed after rejoin %s %s %+v", p.Action, p.Target, p.demand)
	}
}

func TestSavedCoast(t *testing.T) {
	w, p, _ := systemHull(t, 156)
	ms := coastClock(w)
	id := p.ID
	systemsAway(t, w, p, -46, 48)
	origin := p.position()
	v := axis3{.158, -.085, .037}
	p.velocityAt(v)
	p.Action = "cruise"
	p.demand = axis3{.091, .102, -.02}
	p.BoostTicks = 17
	f := p.flightSpace()
	m := p.stats.Drive.cruise(false)
	at := *ms
	snapshot := w.Save(id)
	if !bytes.Equal(snapshot, w.Leave(id)) || !bytes.Contains(snapshot, []byte(`"coast"`)) {
		t.Fatal("checkpoint and clean disconnect differ")
	}
	for _, delay := range []int64{-3275, 0, 1, 199, 200, 207, 1250, 7421, 11000, 90122, 126923, 31536000000} {
		*ms = at + delay
		pos, speed := origin, v
		for n := int64(1); n <= delay/TickMS && speed != (axis3{}); n++ {
			step := f.step(pos, speed, m, axis3{})
			pos, speed = step.pos, step.v
		}
		if err := w.JoinClient(id, id, -1, snapshot, "s3", 167); err != nil {
			t.Fatalf("%d ms: %v", delay, err)
		}
		p = w.registry[id]
		checkCoast(t, p, pos, speed)
		if speed != (axis3{}) && p.helmReading().Motion != millimetresPerSecond(speed) {
			t.Fatal("first owner sample missing velocity")
		}
		next := w.Leave(id)
		if bytes.Contains(next, []byte(`"coast":`)) != (speed != (axis3{})) {
			t.Fatal("settled record persisted", delay)
		}
	}
	// A profile with no vector, including one saved by a previous build,
	// retains the original position even decades later.
	var old profile
	if err := json.Unmarshal(snapshot, &old); err != nil {
		t.Fatal(err)
	}
	old.Coast = savedCoast{}
	if err := w.Join(id, id, -1, old.encode()); err != nil {
		t.Fatal(err)
	}
	checkCoast(t, w.registry[id], origin, axis3{})
}

func TestSavedCoastRecontacts(t *testing.T) {
	w, p, _ := systemHull(t, 156)
	ms := coastClock(w)
	systemsAway(t, w, p, -48, 50)
	origin := p.position()
	v := axis3{.133, .032, -.009}
	p.velocityAt(v)
	m := p.drive()
	id := p.ID
	// A second close must not advance the first interval again.
	for _, steps := range []int64{5, 13, 2, 25, 221, 41, 3200, 1234} {
		state := w.Leave(id)
		*ms += steps * TickMS
		if err := w.Join(id, id, -1, state); err != nil {
			t.Fatal(err)
		}
		for ; steps > 0; steps-- {
			leg := p.flightSpace().step(origin, v, m, axis3{})
			origin, v = leg.pos, leg.v
		}
		p = w.registry[id]
		checkCoast(t, p, origin, v)
	}
}

func TestSavedCoastMass(t *testing.T) {
	for _, tc := range []struct{ id, hull int }{{7619, 156}, {7620, 156}, {7621, 180}, {7622, 180}, {7623, 151}, {7624, 151}, {7625, 150}, {7626, 150}, {7627, 152}, {7628, 152}} {
		t.Run(fmt.Sprint(tc.id), func(t *testing.T) {
			w, p, _ := systemHull(t, tc.hull)
			mountSystem(t, w, p, 0, tc.id)
			fuel, units, _ := p.systemBill(product(tc.id), 0)
			supplyShip(t, p, fuel, units*2)
			systemsAway(t, w, p, -50, 49)
			id := p.ID
			ms := coastClock(w)
			at := *ms
			c := launchDevice(p, 0)
			c.Pulse = 2
			run := fireDevice(t, w, p, c)
			length := run.Left
			left := min(run.Left, 85)
			run.Left = left
			p.broadcast(product(7703), 37, 1.25)
			origin := p.position()
			v := axis3{.053, -.029, .017}
			p.velocityAt(v)
			f := p.flightSpace()
			snapshot := w.Leave(id)
			var payload profile
			if err := json.Unmarshal(snapshot, &payload); err != nil {
				t.Fatal(err)
			}
			if payload.Devices == nil || payload.Devices.At != at || payload.Coast.At != at || len(payload.Devices.Buffs) != 1 {
				t.Fatal("cycle or clock")
			}
			for _, elapsed := range []int{0, 1, 8, 36, 37, 38, left - 1, left, left + 1, length + 501, 20000} {
				pos, speed := origin, v
				for step := 1; step <= elapsed && speed != (axis3{}); step++ {
					d := p.stats.Drive
					if step < left {
						d.Mass *= 10
					}
					if step < 37 {
						d.Inertia *= 1 - .06*1.25
					}
					leg := f.step(pos, speed, d.cruise(false), axis3{})
					pos, speed = leg.pos, leg.v
				}
				*ms = at + int64(elapsed)*TickMS + 19
				if err := w.Join(id, id, -1, snapshot); err != nil {
					t.Fatalf("elapsed %d: %v", elapsed, err)
				}
				q := w.registry[id]
				checkCoast(t, q, pos, speed)
				if q.Load[fuel] != p.Load[fuel] {
					t.Fatal("repeated fuel debit")
				}
				current := q.ballast(q.stats.Drive)
				if elapsed < left {
					if current.ID != tc.id || current.Ticks != left-elapsed-1 || q.systems.slots[0].Repeat {
						t.Fatal("remaining steps", elapsed, current)
					}
				} else if current.ID != 0 {
					t.Fatal("expired drive", current)
				}
				w.Leave(id)
			}
		})
	}
}

func TestSavedCoastContact(t *testing.T) {
	w, p, _ := systemHull(t, 156)
	ms := coastClock(w)
	systemsAway(t, w, p, -44, 45)
	f := p.flightSpace()
	s := f.body
	start := s.center.add(axis3{35, 19, -7})
	dir := s.center.add(s.world(vertexAt(s.model.faces, s.model.unit))).sub(start)
	hit := s.cast(start, dir, f.radius)
	if !hit.hit() {
		t.Fatal("solid")
	}
	touch := start.add(dir.mul(hit.fraction))
	m := p.drive()
	for _, test := range []struct{ pos, v axis3 }{
		{touch.sub(dir.direction().mul(.43)), dir.direction().mul(.123)},
		{axis3{f.edgeLimit() - .014, 46, 1}, axis3{.143, -.067, .014}},
	} {
		pos, v := test.pos, test.v
		p.ship.X, p.ship.Y, p.ship.Z = pos.x, pos.y, pos.z
		p.velocityAt(v)
		var contacted bool
		for _, steps := range []int{1, 3, 9, 7, 11, 104, 213, 1400} {
			data := w.Leave(p.ID)
			*ms += int64(steps) * TickMS
			for i := 0; i < steps; i++ {
				leg := f.step(pos, v, m, axis3{})
				contacted = contacted || leg.contacts > 0 || leg.edge
				pos, v = leg.pos, leg.v
			}
			if err := w.Join(p.ID, p.ID, -1, data); err != nil {
				t.Fatal(err)
			}
			p = w.registry[p.ID]
			checkCoast(t, p, pos, v)
			if !f.holds(pos) || s.occupied(pos, f.radius) {
				t.Fatal("embedded recovery")
			}
		}
		if !contacted {
			t.Fatal("no collision")
		}
	}
}

func TestSavedCoastRejectsInvalid(t *testing.T) {
	w, p, _ := systemHull(t, 156)
	systemsAway(t, w, p, -46, 48)
	p.velocityAt(axis3{x: .059})
	clean := p.profile()
	var attempts = []savedCoast{
		{At: -1, Velocity: [3]float64{0, .2}},
		{At: 1<<52 + 1, Velocity: [3]float64{-.04}},
		{At: 65},
		{At: 65, Velocity: [3]float64{0, 0, -1001}},
	}
	w.Leave(p.ID)
	for _, entry := range attempts {
		corrupted := clean
		corrupted.Coast = entry
		if w.Join(p.ID, p.ID, -1, corrupted.encode()) == nil || w.registry[p.ID] != nil {
			t.Fatal("bad coast accepted", entry)
		}
	}
	for _, invalid := range []profile{{Docked: true}, {Entry: reception{Steps: 1}}, {Devices: &systemView{At: clean.Coast.At + 1}}} {
		if clean.Coast.valid(&invalid) {
			t.Fatal("inconsistent state")
		}
	}
	for _, bad := range []float64{math.NaN(), math.Inf(-1), math.Inf(1)} {
		c := clean.Coast
		c.Velocity[0] = bad
		if c.valid(&clean) {
			t.Fatal("invalid component")
		}
	}
	for _, act := range []string{"cross", "slip"} {
		p.Action = act
		if p.captureCoast(nil) != (savedCoast{}) {
			t.Fatal("warp velocity saved")
		}
	}
	p.Action = "idle"
	p.SlingMS = 4
	if p.captureCoast(nil) != (savedCoast{}) {
		t.Fatal("sling velocity saved")
	}
	p.SlingMS = 0
	p.Docked = true
	if p.captureCoast(nil) != (savedCoast{}) {
		t.Fatal("hangar velocity saved")
	}
}

func TestSavedCoastClock(t *testing.T) {
	w, p, _ := systemHull(t, 156)
	mountSystem(t, w, p, 0, 7619)
	supplyShip(t, p, 7689, 125)
	systemsAway(t, w, p, -44, 44)
	ms := coastClock(w)
	p.velocityAt(axis3{.04, -.01, .009})
	fireDevice(t, w, p, launchDevice(p, 0))
	w.Tick(nil)
	at := *ms
	reference := w.Save(p.ID)
	*ms += 113
	for i := 0; i < 4; i++ {
		rows, _ := w.Checkpoint()
		if !bytes.Equal(reference, rows[p.ID]) {
			t.Fatal("same tick produced a new time origin", i)
		}
		*ms += 8
	}
	if !bytes.Equal(reference, w.Leave(p.ID)) {
		t.Fatal("disconnect at a later instant of the same step")
	}
	*ms = at + 4*TickMS
	if err := w.Join(p.ID, p.ID, -1, reference); err != nil {
		t.Fatal(err)
	}
	q := w.registry[p.ID]
	a := q.profile()
	if a.Coast.At != *ms || a.Devices.At != *ms || p.systems.slots[0].Left-q.systems.slots[0].Left != 4 {
		t.Fatal("rejoin and module clocks diverged")
	}
	*ms += TickMS
	w.Tick(nil)
	if b := q.profile(); b.Coast.At != *ms || b.Devices.At != *ms {
		t.Fatal("motion clock did not advance")
	}
}
