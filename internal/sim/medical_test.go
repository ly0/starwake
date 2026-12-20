package sim

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestCapsuleCombatLossAndMedicalWard(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "lost-ship", 1, 0)
	q := slotPilot(t, w, "hunter", 1, 0)
	p.deliverHull(192)
	w.Command(p.ID, Command{Op: "board", Item: 192})
	p.Engine.Tanks[192][1] = 42
	ward := 0
	if p.homePort() != ward {
		t.Fatal("unexpected school", p.homePort())
	}
	p.Cargo = 17
	p.adjust(ice, 11)
	p.Ranks[0] = 4
	p.setStats()
	p.restore()
	w.Command(p.ID, Command{Op: "undock"})
	steps(w, p.PortClock.Guard)
	w.Command(q.ID, Command{Op: "undock"})
	z := p.grid
	pos := p.position()
	before := p.Credits
	q.Sensors.Tracks[0] = sensorContact{ID: p.ID, ref: &p.ship}
	q.Fire, q.Sensors.Fire = p.ID, p.ID
	if !z.hitPilot(p, 1000000, &q.ship) {
		t.Fatal("no ship loss", p.Hull, p.Tether)
	}
	if p.Docked || !p.inCapsule() || p.grid != z || p.History.Losses != 1 || p.PodDeaths != 0 || p.owns(192) || !p.owns(0) || p.Berths[0] != 2 || p.Equipment.Ships[192] != "" || p.Engine.Tanks[192] != [4]int{} || p.loaded() != 0 || q.Cargo != 0 || len(w.hub.Wrecks) != 1 || p.Escape == nil || p.Escape.Record == 0 || p.Escape.Mode != "loss" {
		t.Fatal("ship to pod", p.Docked, p.Active, p.notices, q.Cargo, p.Escape)
	}
	distance := p.position().sub(pos).length()
	want := float64((codex.Hulls[192].RadiusMM+999)/1000+65) / 1000
	if distance < want-.00001 || distance > want+.00001 || p.flightSpace().body.occupied(p.position(), p.flightSpace().radius) {
		t.Fatal("capsule separation", distance, want)
	}
	if p.Hull != 306 || p.Breach != 0 || p.Shield != 63 || q.Fire != "" || q.contactFor(p.ID) != nil {
		t.Fatal("carry-over damage or lock", p.Hull, q.Fire)
	}
	a := w.hub.Markets.Investors[p.ID].Vaults[ward]
	if a.Items[ice] != 6 || a.Items[ore] != 9 {
		t.Fatal("recovery", a.Items)
	}
	w = checkpointPress(t, w, now)
	p, q = w.registry[p.ID], w.registry[q.ID]
	z = p.grid
	if p.Docked || !p.inCapsule() || p.History.Losses != 1 || p.Escape.Mode != "loss" {
		t.Fatal("checkpoint")
	}
	if !z.hitPilot(p, 1000000, &q.ship) || p.hospital != ward+1 || !p.Docked {
		t.Fatal("pod loss", p.hospital, p.notices)
	}
	if p.Escape.Mode != "medical" || p.PodDeaths != 1 || p.History.Losses != 1 || p.Ranks[0] != 4 || p.Credits != before {
		t.Fatal("medical receipt")
	}
	var data profile
	if err := json.Unmarshal(w.Save(p.ID), &data); err != nil || !data.Docked || data.Sector != ward || data.Career.Active != capsuleClass {
		t.Fatal("checkpoint before transfer", err, data.Sector)
	}
	w.Tick(nil)
	if !p.Docked || p.hospital != 0 || p.sector != ward || p.berth() != ward || p.grid == z || p.grid.players[p.ID] != p || z.players[p.ID] != nil || p.Hull != 306 {
		t.Fatal("ward transfer", p.sector, p.hospital, p.berth())
	}
	w = checkpointPress(t, w, now)
	p = w.registry[p.ID]
	if !p.inCapsule() || p.Berths[0] != 2 || !p.Docked || p.berth() != ward || p.Ranks[0] != 4 || p.Credits != before {
		t.Fatal("medical reload")
	}
}
func TestCapsuleSchoolReplacement(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "cadet", 1, 0)
	w.Command(p.ID, Command{Op: "undock"})
	steps(w, p.PortClock.Guard)
	p.Insured = true
	p.adjust(ice, 9)
	z := p.grid
	if !z.hitPilot(p, 50000, &z.crew[0].Entity) || !p.inCapsule() || p.owns(0) || !p.NoStarter || p.loaded() != 0 || p.Insured || !p.Escape.Insured || p.Escape.Saved != 9 || p.Escape.Lost != 0 {
		t.Fatal("loss", p.notices)
	}
	w = checkpointPress(t, w, now)
	p = w.registry[p.ID]
	req := Command{Op: "starter", Origin: 2, Mode: "school"}
	w.Command(p.ID, req)
	if p.owns(0) {
		t.Fatal("free starter outside")
	}
	if p.handoffLeft() != 50 || p.Change.Cause != "loss" || p.grid.held(p, "transferOrbit", *now) || p.grid.held(p, "slip", *now) {
		t.Fatal("capsule should be able to warp, not dock or jump during transfer")
	}
	gate := &p.grid.port
	exit := flightCenter(gate).add(p.grid.solid().outbound().mul(gate.rim() + .6))
	p.ship.X, p.ship.Y, p.ship.Z = exit.x, exit.y, exit.z
	p.rest()
	*now += 9
	w.Command(p.ID, Command{Op: "dock"})
	if p.Docked || p.Action != "idle" {
		t.Fatal("premature dock")
	}
	*now++
	if p.handoffLeft() != 0 {
		t.Fatal("transfer lasted more than 10 s")
	}
	w.Command(p.ID, Command{Op: "dock"})
	w.Tick(nil)
	if !p.Docked || p.PortClock.Hold != 50 {
		t.Fatal("physical admission", p.notices, p.Action, p.PortClock)
	}
	w.Command(p.ID, req)
	if p.owns(0) {
		t.Fatal("free starter during arrival")
	}
	steps(w, handoffTicks)
	w.Command(p.ID, req)
	if !p.owns(0) || p.NoStarter || p.Berths[0] != 2 || p.Equipment.Ships[0] == "" {
		t.Fatal("no replacement", p.notices)
	}
	order := p.Equipment.Order
	w.Command(p.ID, req)
	if p.Equipment.Order != order {
		t.Fatal("duplicate replacement")
	}
	w.Command(p.ID, Command{Op: "board", Item: 0})
	if p.Active != 0 || p.Berths[0] != 0 || !p.Docked {
		t.Fatal("board", p.notices)
	}
	checkpointPress(t, w, now)
}
func TestCapsuleMedicalCloneLossOnly(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "implanted", 1, 0)
	for i := range p.Ranks {
		p.Ranks[i] = 5
	}
	// A separate jump clone and a transferable training booster must survive.
	p.Institute = newFaculty(*now)
	p.Institute.Implants[9] = 5599
	p.Institute.Serial = 1
	p.Institute.Clones = []bodyDouble{{ID: 1, Port: 3}}
	p.Institute.Doses = []activeDose{{Item: 6581, Until: *now + 2000}}
	p.syncImplants()
	w.Command(p.ID, leaveAt(p))
	if !p.inCapsule() {
		t.Fatal(p.notices)
	}
	*now += 11
	w.Command(p.ID, Command{Op: "undock"})
	steps(w, p.PortClock.Guard)
	if !p.grid.hitPilot(p, 900, &p.grid.crew[0].Entity) {
		t.Fatal("hit")
	}
	steps(w, 2)
	if p.Institute.Implants[9] != 0 || len(p.Institute.Clones) != 1 || p.Institute.Clones[0].Port != 3 || len(p.Institute.Doses) != 1 || p.Escape.Implants != 1 || p.Ranks[0] != 5 || p.PodDeaths != 1 || p.History.Losses != 0 || !strings.Contains(strings.Join(p.notices, ""), "复苏") {
		t.Fatal("clone", p.notices, p.Escape)
	}
	checkpointPress(t, w, now)
}

func TestCapsuleEmergencyReturn(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "marooned", 1, 0)
	p.Institute = newFaculty(*now)
	p.Institute.Implants[9] = 5599
	for i := range p.Ranks {
		p.Ranks[i] = 5
	}
	p.syncImplants()
	w.Command(p.ID, leaveAt(p))
	*now += 11
	arm := Command{Op: "podDestruct", Mode: "space", Note: "loseCurrentBody", Slot: 1, Ref: 1, Item: capsuleClass, Origin: 2}
	cancel := Command{Op: "podDestruct", Mode: "cancel"}
	w.Command(p.ID, arm)
	if p.PodDeadline != 0 {
		t.Fatal("armed in dock")
	}
	w.Command(p.ID, Command{Op: "undock"})
	steps(w, p.PortClock.Guard)
	for _, bad := range []func(*Command){func(c *Command) { c.Item = 0 }, func(c *Command) { c.Note = "" }, func(c *Command) { c.Slot = 0 }, func(c *Command) { c.Ref = 3 }, func(c *Command) { c.Origin = 1 }, func(c *Command) { c.Value = 9 }} {
		c := arm
		bad(&c)
		w.Command(p.ID, c)
		if p.PodDeadline != 0 {
			t.Fatal("stale confirmation", c)
		}
	}
	w.Command(p.ID, arm)
	if p.PodDeadline != *now*1000+120000 {
		t.Fatal("not armed", p.notices, p.PodDeadline)
	}
	*now += 8
	w.Command(p.ID, arm)
	if p.PodDeadline != *now*1000+112000 {
		t.Fatal("duplicate restarted the timer")
	}
	w.Command(p.ID, cancel)
	if p.PodDeadline != 0 {
		t.Fatal("explicit cancellation failed")
	}
	w.Command(p.ID, arm)
	p.course("move", "")
	w.Tick(nil)
	if p.PodDeadline == 0 || p.Docked {
		t.Fatal("manual flight broke countdown")
	}
	p.course("align", "station")
	if p.PodDeadline != 0 {
		t.Fatal("alignment did not cancel")
	}
	p.stop()
	w.Command(p.ID, arm)
	w = checkpointPress(t, w, now)
	p = w.registry[p.ID]
	if p.PodDeadline != 0 || p.PodDeaths != 0 || p.Institute.Implants[9] == 0 {
		t.Fatal("timer survived logout")
	}
	w.Command(p.ID, arm)
	*now += 119
	w.Tick(nil)
	if p.Docked || p.PodDeadline == 0 || !p.inCapsule() || p.PodDeaths != 0 {
		t.Fatal("premature loss", p.notices)
	}
	*now++
	w.Tick(nil)
	if !p.Docked || p.PodDeadline != 0 || p.PodDeaths != 1 || p.Institute.Implants[9] != 0 || p.berth() != 0 || p.Escape.Implants != 1 || p.Escape.Cause != "太空舱自毁" || p.History.Losses != 0 || !p.owns(0) || p.Berths[0] != 2 {
		t.Fatal("wrong recovery", p.Escape, p.notices)
	}
	steps(w, 10)
	if p.PodDeaths != 1 {
		t.Fatal("second trigger")
	}
	checkpointPress(t, w, now)
}
