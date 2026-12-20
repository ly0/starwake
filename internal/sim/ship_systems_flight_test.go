package sim

import (
	"encoding/json"
	"fmt"
	"math"
	"testing"
)

func systemsAway(t *testing.T, w *World, p *pilot, x, y float64) {
	t.Helper()
	if p.Docked {
		w.Command(p.ID, Command{Op: "undock"})
	}
	if p.Docked {
		t.Fatalf("remained in hangar %d %v", p.Active, p.notices)
	}
	// Age just this pilot's handoff before placing it at combat range.
	// Joining a wing must not advance other pilots' orders or timers.
	p.agePortClock(w.gateTime(), p.PortClock.Hold)
	p.unmoor()
	p.course("move", "")
	p.stop()
	p.rest()
	p.ship.X, p.ship.Y, p.ship.Z = x, y, 0
	p.face = p.face.turned(axis3{1, 0, 0})
	p.restore()
}
func systemsMate(t *testing.T, w *World, p *pilot, id string, hull int, dist float64) *pilot {
	t.Helper()
	q := slotPilot(t, w, id, p.sector, p.grid.info.Orbit)
	q.Credits = maxBalance / 2
	q.Institute = p.Institute.copy()
	q.Ranks = p.Ranks
	if hull > 0 {
		q.deliverHull(hull)
		w.Command(q.ID, Command{Op: "board", Item: hull})
	}
	if q.Active != hull {
		t.Fatal("crew", q.Active, hull, q.notices)
	}
	q.setEquipment(fittedShip{Hull: hull, Core: q.Fit})
	q.setStats()
	systemsAway(t, w, q, p.ship.X+dist, p.ship.Y)
	return q
}
func supplyShip(t *testing.T, p *pilot, k, n int) {
	t.Helper()
	if n <= 0 {
		return
	}
	if k >= saltStart && k < saltStart+4 {
		p.Engine.Tanks[p.Active][k-saltStart] += n
	} else {
		before := p.holdSpace(p.Load)
		p.Load = p.Load.copy()
		p.Load.add(k, n)
		p.Freight += p.holdSpace(p.Load) - before
	}
	p.dirty()
}
func launchDevice(p *pilot, slot int) Command {
	return Command{Op: "systemCycle", Origin: p.sector + 1, Item: p.grid.info.Orbit, Ref: p.Equipment.Order, Slot: slot, Value: p.Equipment.Instruments[p.Active][slot], Pulse: 1}
}
func fireDevice(t *testing.T, w *World, p *pilot, c Command) *systemRun {
	t.Helper()
	w.Command(p.ID, c)
	if p.systems == nil || p.systems.slots[c.Slot].ID != c.Value || p.systems.slots[c.Slot].Left <= 0 {
		t.Fatal("activation", c.Value, "security", p.grid.info.Security, p.notices)
	}
	return &p.systems.slots[c.Slot]
}
func targetDevice(t *testing.T, w *World, p *pilot, e *Entity) {
	t.Helper()
	z := p.grid
	w.Command(p.ID, Command{Op: "lock", Origin: p.sector + 1, Item: z.info.Orbit, Target: e.ID})
	c := p.contactFor(e.ID)
	if c == nil || c.Left < 1 || c.Waiting || z.hasFix(p, e) {
		t.Fatal("no acquisition time", p.notices, c)
	}
	steps(w, c.Left+1)
	if !z.hasFix(p, e) {
		t.Fatal("target unavailable", e.ID, p.notices)
	}
}
func TestShipSystemsBattery(t *testing.T) {
	w, p, now := systemHull(t, 156)
	mountSystem(t, w, p, 0, 7619)
	systemsAway(t, w, p, 0, 58)
	c := launchDevice(p, 0)
	w.Command(p.ID, c)
	if p.systems != nil {
		t.Fatal("no fuel")
	}
	supplyShip(t, p, 7689, 250)
	c.Ref--
	w.Command(p.ID, c)
	if p.Load[7689] != 250 || p.systems != nil {
		t.Fatal("stale order")
	}
	c.Ref++
	c.Pulse = 2
	r := fireDevice(t, w, p, c)
	if p.Load[7689] != 125 || r.Left != 1500 || !p.anchored() || !p.shiftLocked() || !p.noRemote() || !r.Repeat || !p.jamShield() {
		t.Fatal("siege", r, p.Load)
	}
	w.Command(p.ID, c)
	if p.Load[7689] != 125 {
		t.Fatal("double debit")
	}
	copy := p.controlView(false)
	w.Command(p.ID, Command{Op: "cruise", X: 1})
	w.Command(p.ID, Command{Op: "dock"})
	steps(w, 10)
	if p.Docked || p.Speed != 0 || p.Action != "idle" || r.Left != 1490 || copy.Runs[0].Left != 1500 {
		t.Fatalf("anchor moved or snapshot mutated: %d %s %+v", p.Speed, p.Action, r)
	}
	c.RunID = r.Key + 9
	c.Pulse = 3
	w.Command(p.ID, c)
	if !r.Repeat {
		t.Fatal("cancel replay")
	}
	c.RunID = r.Key
	w.Command(p.ID, c)
	if r.Repeat || r.Left != 1490 {
		t.Fatal("cancel must finish cycle")
	}
	state := w.Leave(p.ID)
	*now += 10
	if err := w.Join(p.ID, p.ID, -1, state); err != nil {
		t.Fatal("rejoin siege", err)
	}
	p = w.registry[p.ID]
	if p.running("fortify") == nil || p.Load[7689] != 125 || p.systems.slots[0].Left != 1440 {
		t.Fatal("cycle was not restored", p.controlView(false), p.Load)
	}
	steps(w, 1440)
	if p.systems != nil || p.Load[7689] != 125 {
		t.Fatal("clearing", p.controlView(false))
	}
	c = launchDevice(p, 0)
	fireDevice(t, w, p, c)
	saved := w.Leave(p.ID)
	*now += 400
	if err := w.Join(p.ID, p.ID, -1, saved); err != nil || w.registry[p.ID].systems != nil {
		t.Fatal("offline clock", err)
	}
}
func TestShipSystemsRepair(t *testing.T) {
	w, p, _ := systemHull(t, 180)
	mountSystem(t, w, p, 0, 7621)
	mountSystem(t, w, p, 1, 7639)
	mountSystem(t, w, p, 2, 7640)
	supplyShip(t, p, 7689, 250)
	systemsAway(t, w, p, -10, 60)
	q := systemsMate(t, w, p, "patient", 156, 12)
	z := p.grid
	base := p.scanResolution()
	r := fireDevice(t, w, p, launchDevice(p, 0))
	if p.channelLimit() != 11 || p.scanResolution() != base*10 || !p.ewarMuted() {
		t.Fatal("triage", p.channelLimit(), p.scanResolution())
	}
	q.Shield = 1
	q.regenDelay = 100
	c := launchDevice(p, 1)
	c.Target = q.ID
	c.Mode = z.assistanceRisk(p, q, w.now())
	before := p.Energy
	w.Command(p.ID, c)
	if p.Energy != before || p.systems.slots[1].ID != 0 {
		t.Fatal("before lock")
	}
	targetDevice(t, w, p, &q.ship)
	h := q.Shield
	x := fireDevice(t, w, p, c)
	if x.Length != 25 || q.Shield <= h || p.Energy >= before {
		t.Fatal("boost and charge", x.Length, q.Shield, h, p.Energy)
	}
	q.Hull -= 1000
	y := launchDevice(p, 2)
	y.Target = q.ID
	y.Mode = c.Mode
	yr := fireDevice(t, w, p, y)
	h = q.Hull
	steps(w, yr.Length-1)
	if q.Hull != h {
		t.Fatal("premature armour")
	}
	steps(w, 1)
	if q.Hull <= h {
		t.Fatal("armour completion")
	}
	q.controller().snare = 5
	if q.remoteRate() != .5 || !q.foldHeld() {
		t.Fatal("lance suppression")
	}
	q.controller().snare = 0
	p.Sensors.Tracks[9] = p.Sensors.Tracks[0]
	p.Sensors.Tracks[0] = sensorContact{}
	r.Left = 1
	steps(w, 1)
	if p.channelLimit() != 7 || p.contactFor(q.ID) != nil {
		t.Fatal("lost channels")
	}
}
func TestShipSystemsLeap(t *testing.T) {
	for _, field := range []bool{false, true} {
		t.Run(fmt.Sprint(field), func(t *testing.T) {
			w, p, _ := systemHull(t, 172)
			id := 7632
			if field {
				id = 7633
			}
			mountSystem(t, w, p, 8, id)
			systemsAway(t, w, p, -60, 65)
			q := systemsMate(t, w, p, "peer", 156, 6)
			x := systemsMate(t, w, p, "away", 8, 13)
			start := p.position()
			at := q.position()
			far := x.position()
			c := launchDevice(p, 8)
			c.Party = []string{p.ID, q.ID, x.ID}
			r := fireDevice(t, w, p, c)
			if r.Length <= 1 || r.Cool <= 0 || p.Energy >= 100 || p.sizeFactor() != 2.5 {
				t.Fatal(r)
			}
			steps(w, r.Length-1)
			_, f := p.grid.activeFields()
			if len(f) != 1 || f[0].Ship != p.ID || f[0].Kind != product(id).Role || f[0].Charge < 90 || f[0].Charge >= 100 || field != (f[0].Radius == 10000) {
				t.Fatalf("spool cue %#v", f)
			}
			if p.position() != start || q.position() != at {
				t.Fatal("premature jump")
			}
			steps(w, 1)
			if math.Abs(p.position().sub(start).length()-250) > 1e-6 || p.scrambled() != field || q.scrambled() != field || x.position() != far || r.Left != 0 || r.Cool == 0 {
				t.Fatal("completion", p.position(), p.notices, r)
			}
			if _, f := p.grid.activeFields(); len(f) != 0 {
				t.Fatal("stale jump cue", f)
			}
			if field != (math.Abs(q.position().sub(at).length()-250) < 1e-6) {
				t.Fatal("range", at, q.position())
			}
			if field && (q.systems.arrest != systemSteps(5000) || p.systems.arrest != q.systems.arrest) {
				t.Fatal("pilot iteration order reduced a timer")
			}
			n := p.Energy
			w.Command(p.ID, c)
			if p.Energy != n || r.Left != 0 {
				t.Fatal("cooldown bypass")
			}
			steps(w, 25)
			if p.scrambled() || q.scrambled() {
				t.Fatal("post-jump arrest not cleared")
			}
		})
	}
}
func TestShipSystemsScram(t *testing.T) {
	w, p, _ := systemHull(t, 172)
	mountSystem(t, w, p, 8, 7632)
	systemsAway(t, w, p, 144, 36)
	c := launchDevice(p, 8)
	w.Command(p.ID, c)
	if p.Energy != 100 || p.systems != nil {
		t.Fatal("boundary")
	}
	p.ship.X = -40
	r := fireDevice(t, w, p, c)
	p.systems.arrest = r.Left + 3
	steps(w, r.Left)
	if p.ship.X != -40 || r.Cool < 1 {
		t.Fatal("scrammed")
	}
}

func TestShipSystemsActivationReceipt(t *testing.T) {
	w, p, _ := systemHull(t, 172)
	mountSystem(t, w, p, 0, 7629)
	systemsAway(t, w, p, -30, 45)
	scan, reach, n := p.scanResolution(), p.radioReach(), p.sensorStrength()
	r := fireDevice(t, w, p, launchDevice(p, 0))
	if !p.shiftLocked() || p.anchored() || p.ewarMuted() || p.radioReach() != 12*reach || p.scanResolution() != 6*scan || math.Abs(p.sensorStrength()-n*1.5) > 1e-8 {
		t.Fatal("integrated sensor")
	}
	msg, err := json.Marshal(p.controlView(false))
	if err != nil {
		t.Fatal(err)
	}
	var v systemView
	if json.Unmarshal(msg, &v) != nil || len(v.Runs) != 1 || v.Runs[0].Key != r.Key {
		t.Fatal(string(msg))
	}
	r.Left = 1
	steps(w, 1)
	if p.shiftLocked() || p.scanResolution() != scan || p.sensorStrength() != n {
		t.Fatal("integrated release")
	}
}

func TestShipSystemsHullCooldown(t *testing.T) {
	w, p, now := systemHull(t, 172)
	mountSystem(t, w, p, 8, 7632)
	systemsAway(t, w, p, -60, 65)
	r := fireDevice(t, w, p, launchDevice(p, 8))
	steps(w, r.Length)
	n := r.Cool
	p.grid.dock(p)
	w.Command(p.ID, leaveAt(p))
	if !p.inCapsule() || p.systems != nil || len(p.standby) != 1 {
		t.Fatal("cold archive", p.notices)
	}
	// Invalid archives must not create live systems, reattach an old contact,
	// or direct a cooling timer onto another hull.
	for _, what := range []string{"duration", "cold", "serial", "class", "duplicate", "mount", "charge", "slot", "nil"} {
		v := *p.standby[0]
		x := v.Runs[0]
		recs := []*systemView{&v}
		switch what {
		case "duration":
			x.Cool++
		case "cold":
			x.Cold = false
		case "serial":
			x.Key++
		case "class":
			v.Hull = 8
		case "duplicate":
			recs = append(recs, &v)
		case "mount":
			x.ID = 7620
		case "charge":
			x.Charge = 7690
		case "slot":
			x.Slot = 16
		case "nil":
			recs[0] = nil
		}
		v.Runs = []runRecord{x}
		trial := pilot{}
		if trial.resumeStandby(p.systemSerial, recs, w.gateTime()) {
			t.Fatal("corrupt archive accepted", what)
		}
	}
	*now += 30
	w = deckReload(t, w)
	p = w.registry[p.ID]
	w.Command(p.ID, Command{Op: "board", Item: 172})
	if p.Active != 172 || p.systems == nil || p.systems.slots[8].Cool != n-150 || len(p.standby) != 0 || !p.systems.slots[8].Cold {
		t.Fatal("remount", p.notices, p.controlView(false))
	}
	*now += 10
	steps(w, 50)
	systemsAway(t, w, p, -60, 65)
	c := launchDevice(p, 8)
	w.Command(p.ID, c)
	if p.systems.slots[8].Left != 0 || p.Energy < 100 || p.systemSerial != r.Key {
		t.Fatal("cooldown bypass")
	}
	wait := p.systems.slots[8].Cool
	steps(w, wait)
	if p.systems != nil {
		t.Fatal("cooldown did not end")
	}
	if x := fireDevice(t, w, p, c); x.Key <= r.Key {
		t.Fatal("serial recycled")
	}
}

func TestShipSystemsFieldPrivacy(t *testing.T) {
	w, p, _ := systemHull(t, 152)
	mountSystem(t, w, p, 0, 7636)
	supplyShip(t, p, 7688, 2)
	systemsAway(t, w, p, -27, 68)
	r := fireDevice(t, w, p, launchDevice(p, 0))
	r.party = []string{"internal fleet record"}
	r.Gate = 7403962
	z := p.grid
	_, f := z.activeFields()
	if len(f) != 1 || f[0].Ship != p.ID || f[0].Kind != "cloneLine" {
		t.Fatalf("absent %v", f)
	}
	encoded, _ := json.Marshal(f[0])
	var public map[string]any
	if json.Unmarshal(encoded, &public) != nil || len(public) != 2 || public["ship"] != p.ID || public["kind"] != "cloneLine" {
		t.Fatal("leaked information", public)
	}
	silent := func() {
		t.Helper()
		if h, view := z.activeFields(); len(h) != 0 || len(view) != 0 {
			t.Fatalf("hidden field %v %v", h, view)
		}
	}
	p.Docked = true
	silent()
	p.Docked = false
	p.Optics.Device = 1
	silent()
	p.Optics.Device = 0
	p.Action = "slip"
	silent()
	p.Action = "idle"
	r.Cold = true
	silent()
	r.Cold = false
	r.Left = 0
	silent()
	if len(f) != 1 || f[0].Ship != p.ID || f[0].Kind != "cloneLine" {
		t.Fatal("public record changed")
	}
}
