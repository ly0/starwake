package sim

import (
	"bytes"
	"encoding/json"
	"math"
	"testing"
)

func shoreFixture(t *testing.T) (*World, *int64, *pilot, *stead) {
	t.Helper()
	w := New()
	clock := justiceClock(w)
	p := slotPilot(t, w, "shelter", 1, 0)
	x := openHaven(t, w, p)
	w.Command(p.ID, Command{Op: "undock"})
	orderCitadel(w, p, x)
	untilMoored(t, w, p, x)
	if p.Tether != (tetherReading{}) {
		t.Fatal("tether in hangar")
	}
	w.Command(p.ID, Command{Op: "undock"})
	if !p.Tether.Active || p.PortClock.Guard != portGuardTicks || p.PortClock.Hold != handoffTicks {
		t.Fatal("concurrent guard and berth tether", p.Tether, p.PortClock)
	}
	steps(w, p.PortClock.Guard)
	if !p.Tether.Active || p.Tether.Source != postID(x.ID) || p.Tether.Gap < 500 || p.Tether.Gap > 750 || p.Docked {
		t.Fatal("departure", p.Tether, p.notices)
	}
	return w, clock, p, x
}

func shoreRange(p *pilot, x *stead, km float64) {
	// Use height to make a flattened distance check visibly incorrect.
	dir := axis3{0, .60, .80}
	delta := dir.mul(x.rim() + p.ship.rim() + km)
	p.ship.X, p.ship.Y, p.ship.Z = x.Pad[0]+delta.x, x.Pad[1]+delta.y, x.Pad[2]+delta.z
}
func shoreOrder(p *pilot, op, id string) Command {
	return Command{Op: op, Target: id, Origin: p.sector + 1, Item: p.grid.info.Orbit}
}

func TestTetherFireControl(t *testing.T) {
	w, _, p, x := shoreFixture(t)
	z := p.grid
	q := onSurvey(t, w, "visitor", 1, x.Way)
	shoreRange(p, x, 8)
	shoreRange(q, x, 12)
	w.Tick(nil)
	if q.Tether.Active || q.Tether.Block != "access" || p.Tether.Gap != 8000 || !p.sheltered() {
		t.Fatal("permissions", p.Tether, q.Tether)
	}
	if z.scannable(q, &p.ship) || z.canAttack(q, &p.ship) {
		t.Fatal("attackable through protection")
	}
	w.Command(q.ID, shoreOrder(q, "lock", p.ID))
	if q.contactFor(p.ID) != nil {
		t.Fatal("offensive lock")
	}
	w.Command(p.ID, shoreOrder(p, "lock", "bad"))
	if !p.Tether.Active {
		t.Fatal("refused order broke link")
	}
	old := p.Hull + p.Shield
	z.hitPilot(p, old+200, &q.ship)
	z.hitPilotWith(p, 123, &q.ship, &q.ship, "nova")
	z.effectCraft(product(6713), &p.ship, "displace", 80, w.frame, 1)
	if p.Hull+p.Shield != old || p.haze.Held > 0 || p.regenDelay != 0 || p.Docked {
		t.Fatal("damage or disruption leaked through")
	}
	w.Command(p.ID, shoreOrder(p, "lock", q.ID))
	if p.Tether.Active || p.Tether.Block != "lock" || p.contactFor(q.ID) == nil || p.contactFor(q.ID).Left == 0 {
		t.Fatal("order must break beam at lock start", p.Tether, p.notices)
	}
	if !z.scannable(q, &p.ship) {
		t.Fatal("target still sheltered")
	}
	w.Command(q.ID, shoreOrder(q, "lock", p.ID))
	if q.contactFor(p.ID) == nil {
		t.Fatal("could not get track")
	}
	z.scheduleEffect(q, &p.ship, tideDrive, old+10, 1)
	w.Command(p.ID, shoreOrder(p, "unlock", q.ID))
	if !p.Tether.Active {
		t.Fatal("unlock didn't retether")
	}
	for range 20 {
		w.Tick(nil)
	}
	if q.contactFor(p.ID) != nil || len(z.transitEffects) != 0 || q.Combat.Queued != 0 || p.Hull+p.Shield != old || p.Docked {
		t.Fatal("old lock or queued attack survived protection")
	}
	shoreRange(p, x, 10)
	w.Tick(nil)
	if !p.Tether.Active || p.Tether.Gap != 10000 {
		t.Fatal("range boundary", p.Tether)
	}
	shoreRange(p, x, 10.002)
	w.Tick(nil)
	if p.sheltered() || p.Tether.Block != "range" || p.Tether.Gap != 10002 {
		t.Fatal("escaped protection", p.Tether)
	}
	z.hitPilot(p, 40, &q.ship)
	if p.Hull+p.Shield >= old {
		t.Fatal("damage failed outside")
	}
	shoreRange(p, x, 9.5)
	w.Tick(nil)
	if !p.Tether.Active || !p.Tether.Repair || !z.scannable(q, z.objects[postID(x.ID)]) {
		t.Fatal("bad return", p.Tether)
	}
	shoreRange(p, x, 50)
	w.Tick(nil)
	if p.Tether != (tetherReading{}) {
		t.Fatal("outside panel", p.Tether)
	}
}

func TestTetherReasons(t *testing.T) {
	w, clock, p, x := shoreFixture(t)
	z := p.grid
	expect := func(s string) {
		t.Helper()
		z.refreshTether(p, *clock)
		if p.Tether.Active != (s == "") || p.Tether.Block != s {
			t.Fatalf("want %q got %+v", s, p.Tether)
		}
	}
	p.Law.Weapons = *clock + 60
	expect("weapons")
	*clock += 59
	expect("weapons")
	*clock++
	expect("")
	p.haze.Held = 2
	expect("held")
	p.haze.Held = 0
	expect("")
	p.RelayKey.Fixed = *clock + 2
	expect("control")
	p.RelayKey.Fixed = 0
	expect("")
	p.air = map[int]*sortie{3: {npc: npc{Entity: Entity{Variant: 6713}}}}
	expect("fighter")
	p.air[3].Variant = 6598
	expect("")
	p.air = nil
	sec := z.info.Security
	z.info.Security = .8
	p.Law.Standing = -299
	expect("")
	p.Law.Standing = -300
	expect("pursuit")
	p.Law.Standing = 0
	z.info.Security = sec
	old := w.hub.Yards[x.ID]
	// A disabled service alone is not abandonment. The 7 day grace is
	// measured from the actual loss of power, not the pilot's arrival.
	fresh := old.clone()
	fresh.Parts = nil
	fresh.PaidTo = 0
	*clock += coldLimit
	fresh.Cold = *clock - coldLimit + 1
	w.hub.Yards[x.ID] = fresh
	expect("")
	*clock++
	expect("offline")
	fresh.Cold = 0
	fresh.Kernel = 0
	expect("offline")
	fresh.Kernel = old.Kernel
	fresh.Owner = "guest"
	expect("access")
	fresh.Policy = "public"
	expect("")
	fresh.Retirement = *clock + 300
	expect("offline")
	fresh.Retirement = 0
	fresh.Guests = map[string]int{p.ID: -1}
	expect("access")
	w.hub.Yards[x.ID] = old
	expect("")
	delete(w.hub.Yards, x.ID)
	z.refreshTether(p, *clock)
	if p.sheltered() {
		t.Fatal("phantom after deletion")
	}
}
func TestTetherService(t *testing.T) {
	w, clock, p, x := shoreFixture(t)
	z := p.grid
	toggle := func(mode string) {
		w.Command(p.ID, Command{Op: "switchgear", Mode: mode, Item: z.info.Orbit, Origin: p.sector + 1, Ref: p.Equipment.Order, Slot: 0, Target: p.Equipment.Ships[p.Active]})
	}
	toggle("offline")
	gear, _ := parseEquipment(p.Equipment.Ships[p.Active])
	if gear.Slots[0] < offline {
		t.Fatal("unable to disable module", p.notices)
	}
	shoreRange(p, x, 12)
	w.Tick(nil)
	p.Shield, p.Energy, p.Hull = 0, 0, p.MaxHull/4
	p.Equipment.Wear[p.Active][0] = 100
	if !p.equipmentCondition() {
		t.Fatal("invalid disabled gear")
	}
	p.Bay.Units = []airUnit{
		{Serial: 1, Ship: p.Active, Model: 6598, Count: 1, Lost: 5},
		{Serial: 2, Ship: p.Active, Model: 6598, Count: 1, Lost: 5, Moor: &stray{}},
		{Serial: 3, Ship: p.Active, Model: 6598, Count: 1, Lost: 5},
		{Serial: 4, Ship: 7, Model: 6598, Count: 1, Lost: 5},
	}
	p.air = map[int]*sortie{3: {npc: npc{Entity: Entity{Variant: 6598}}}}
	before := p.Equipment.Ships[p.Active]
	credits, order := p.Credits, p.Equipment.Order
	bat := p.Rack
	shoreRange(p, x, 4)
	for range 200 {
		z.refreshTether(p, *clock)
	}
	if !p.Tether.Repair || !p.Tether.Active || p.Energy != 0 || p.Equipment.Wear[p.Active][0] != 100 {
		t.Fatal("repair on command", p.Tether)
	}
	for range 4 {
		p.serviceShore()
	}
	if p.Shield != 0 || p.Energy != 0 {
		t.Fatal("early repair")
	}
	p.serviceShore()
	if p.Energy != 5 || p.Shield == 0 || p.Equipment.Wear[p.Active][0] != 96 {
		t.Fatal("first pulse", p.Energy, p.Shield, p.Equipment.Wear[p.Active])
	}
	for range 150 {
		z.refreshTether(p, *clock)
		p.serviceShore()
	}
	if p.Tether.Repair || p.Hull != p.MaxHull || p.Shield != p.MaxShield || p.Energy != 100 || p.Equipment.Wear[p.Active][0] != 0 || p.Equipment.Order <= order || p.Equipment.Ships[p.Active] != before || p.Rack != bat || p.Credits != credits {
		t.Fatal("repair altered fit, funds or rack", p.Tether)
	}
	if u := p.Bay.Units[0]; u.Lost != 0 || u.Shield != u.shieldMax() {
		t.Fatal("docked craft not repaired")
	}
	for _, u := range p.Bay.Units[1:] {
		if u.Lost != 5 || u.Shield > 0 {
			t.Fatal("repaired remote craft", u)
		}
	}
	p.Energy = 71
	for range 10 {
		z.refreshTether(p, *clock)
		p.serviceShore()
	}
	if p.Energy != 71 || p.Tether.Repair {
		t.Fatal("unlimited free charge")
	}
	shoreRange(p, x, 19)
	z.refreshTether(p, *clock)
	shoreRange(p, x, 1)
	z.refreshTether(p, *clock)
	if !p.Tether.Repair {
		t.Fatal("link failed to rearm")
	}
	p.air = nil
	p.Bay.Units = nil
	for range 30 {
		w.Tick(nil)
	}
	toggle("online")
	gear, _ = parseEquipment(p.Equipment.Ships[p.Active])
	if gear.Slots[0] >= offline || !p.equipmentCondition() || p.Energy != 5 || !p.Tether.Active {
		t.Fatal("reactivation after burn", p.Energy, p.notices)
	}
}

func TestTetherJumpClocks(t *testing.T) {
	w, clock, p, x := shoreFixture(t)
	p.guardJump(*clock)
	*clock += 11
	w = checkpointPress(t, w, clock)
	p = w.registry[p.ID]
	w.Tick(nil)
	if !p.sheltered() || p.Tether.Active || p.Tether.Guard != *clock+49 {
		t.Fatal("jump grace lost", p.Tether)
	}
	w.Command(p.ID, shoreOrder(p, "lock", postID(x.ID)))
	if p.sheltered() || p.Tether.Until != *clock+30 || p.Tether.Block != "delay" {
		t.Fatal("delayed link", p.Tether, p.notices)
	}
	w.Command(p.ID, shoreOrder(p, "unlock", postID(x.ID)))
	*clock += 29
	w = checkpointPress(t, w, clock)
	p = w.registry[p.ID]
	w.Tick(nil)
	if p.Tether.Active || p.Tether.Until != *clock+1 {
		t.Fatal("rejoin bypass", p.Tether)
	}
	*clock++
	w.Tick(nil)
	if !p.Tether.Active {
		t.Fatal("delay expired", p.Tether)
	}
	p.guardJump(*clock)
	*clock += 60
	w.Tick(nil)
	if p.sheltered() || p.Tether.Block != "delay" {
		t.Fatal("expired guard", p.Tether)
	}
	orderCitadel(w, p, x)
	untilMoored(t, w, p, x)
	if p.Tether != (tetherReading{}) || p.Engine.TetherAt <= *clock {
		t.Fatal("inhibition must allow docking", p.Tether)
	}
}

func TestTetherBroadcast(t *testing.T) {
	w, _, p, x := shoreFixture(t)
	q := onSurvey(t, w, "observer", p.sector, x.Way)
	shoreRange(q, x, 15)
	w.Tick(nil)
	q.compact = true
	p.compact = false
	emit := func(on bool) {
		t.Helper()
		p.grid.fresh = true
		var packed, raw bool
		w.Tick(func(id string, b []byte) {
			if id == q.ID && IsStreamFrame(b) {
				packed = true
				if bytes.Contains(b, []byte("\"tethers\"")) != on || bytes.Contains(b, []byte("\"block\"")) {
					t.Error("wrong external stream")
				}
			}
			if id == p.ID && bytes.HasPrefix(b, []byte("{")) {
				var m Scene
				if json.Unmarshal(b, &m) == nil && m.Type == "scene" {
					raw = true
					if (m.Tethers[p.ID].Source == postID(x.ID)) != on || len(m.Tethers) > 1 {
						t.Error("plain scene", m.Tethers)
					}
				}
			}
		})
		if !packed || !raw {
			t.Fatal("missing public scene", packed, raw)
		}
	}
	emit(true)
	if len(p.Self.packet(true)) == 0 || IsPackedSelf(p.Self.packet(true)) {
		t.Fatal("private extended fields lost")
	}
	if math.Abs(float64(p.Tether.Gap)/1000-distance(&p.ship, p.grid.objects[postID(x.ID)])) > .001 {
		t.Fatal("public range")
	}
	w.Command(p.ID, shoreOrder(p, "lock", postID(x.ID)))
	emit(false)
}

// The first packet of a resumed character may be a command by another
// pilot. Exercise both a cold world and an already occupied grid without
// letting a single simulation step disguise a late initialization.
func TestTetherBeforeFirstFrame(t *testing.T) {
	w, clock, p, x := shoreFixture(t)
	id, name := p.ID, p.ship.Name
	w = checkpointPress(t, w, clock)
	p = w.registry[id]
	if !p.sheltered() || p.Tether.Source != postID(x.ID) {
		t.Fatal("unprotected cold join", p.Tether)
	}
	q := onSurvey(t, w, "incoming", 1, x.Way)
	shoreRange(p, x, 3)
	shoreRange(q, x, 11)
	saved := w.Leave(id)
	rejoin := func(expect bool) {
		t.Helper()
		if err := w.Join(id, name, -1, saved); err != nil {
			t.Fatal(err)
		}
		p = w.registry[id]
		if p.sheltered() != expect {
			t.Fatal("stale permission", expect, p.Tether)
		}
		w.Command(q.ID, shoreOrder(q, "lock", id))
		if (q.contactFor(id) == nil) != expect {
			t.Fatal("first lock", expect, q.notices)
		}
	}
	rejoin(true)
	saved = w.Leave(id)
	// The first snapshot may already contain an unrelated post, while a
	// newly registered berth is still waiting for the next yard update.
	grid := q.grid
	grid.removePost(x.ID)
	neighbour := x.clone()
	neighbour.ID += 1000
	neighbour.Pad[0] += 400
	grid.syncPost(neighbour, *clock)
	rejoin(true)
	grid.removePost(neighbour.ID)
	saved = w.Leave(id)
	other := w.hub.Yards[x.ID].clone()
	other.Owner = q.ID
	w.hub.publishYard(other)
	rejoin(false)
}

// Management commands originate on a different grid. A rename follows the
// station ID, but a new access policy must take effect without a relog.
func TestTetherCorporateChanges(t *testing.T) {
	w := New()
	clock := justiceClock(w)
	boss := slotPilot(t, w, "chair", 1, 0)
	p := slotPilot(t, w, "delegate", 1, 0)
	g := found(t, w, boss, "SEA")
	admitCorporateMember(t, w, boss, p)
	x := openHaven(t, w, boss).clone()
	x.Corporation, x.Policy = g.ID, "corp"
	w.hub.publishYard(x)
	w.Command(p.ID, Command{Op: "undock"})
	orderCitadel(w, p, x)
	untilMoored(t, w, p, x)
	w.Command(p.ID, Command{Op: "undock"})
	if !p.Tether.Active {
		t.Fatal("undock", p.Tether)
	}
	old := p.Tether.Source
	doDeck(t, w, boss, 0, workRequest{Action: "yardRename", Ticket: x.ID, Aim: "外堤"})
	for range 5 {
		w.Tick(nil)
	}
	if !p.Tether.Active || p.Tether.Source != old || p.grid.objects[old].Name != "外堤" {
		t.Fatal("renaming broke the line", p.Tether)
	}
	block := func(slot int) {
		doDeck(t, w, boss, 0, workRequest{Action: "yardGuest", Ticket: x.ID, Aim: p.ID, Slot: slot})
	}
	block(-1)
	w.Tick(nil)
	if p.Tether.Active || p.Tether.Block != "access" {
		t.Fatal("ban ignored", p.Tether)
	}
	block(0)
	w.Tick(nil)
	if !p.Tether.Active {
		t.Fatal("restored access", p.Tether)
	}
	saved := w.Leave(p.ID)
	block(-1)
	if err := w.Join(p.ID, p.ship.Name, -1, saved); err != nil {
		t.Fatal(err)
	}
	p = w.registry[p.ID]
	if p.Tether.Active || p.Tether.Block != "access" {
		t.Fatal("stale admission", p.Tether)
	}
	*clock++
	block(0)
	w.Tick(nil)
	if !p.Tether.Active || p.Tether.Source != old {
		t.Fatal("no attachment", p.Tether)
	}
}
