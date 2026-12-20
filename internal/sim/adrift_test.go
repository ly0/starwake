package sim

import (
	"encoding/json"
	"math"
	"sync"
	"testing"
)

func ejectOrder(p *pilot) Command {
	return Command{Op: "eject", Item: p.Active, Origin: p.sector + 1, Value: p.grid.info.Orbit, Mode: "space"}
}
func enterOrder(p *pilot, v *adriftHull) Command {
	return Command{Op: "boardEmpty", Target: v.Body.ID, Item: v.Frame.Hull, Origin: p.sector + 1, Value: p.grid.info.Orbit, Mode: "space"}
}
func unpilot(t *testing.T, w *World, p *pilot) *adriftHull {
	t.Helper()
	steps(w, p.PortClock.Hold)
	w.Command(p.ID, ejectOrder(p))
	if !p.inCapsule() || p.Escape == nil || p.Escape.Mode != "eject" || p.grid.vacant[p.Escape.HullRef] == nil {
		t.Fatal("ejection", p.Active, p.Action, p.notices)
	}
	return p.grid.vacant[p.Escape.HullRef]
}
func TestCapsuleEjectResumeReboard(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "titan", 1, 0)
	p.deliverHull(192)
	w.Command(p.ID, Command{Op: "board", Item: 192})
	w.Command(p.ID, Command{Op: "undock"})
	steps(w, p.PortClock.Hold)
	p.Cargo = 7
	p.adjust(ice, 3)
	p.Engine.Tanks[192][3] = 12
	p.Shield -= 21
	p.Hull -= 5
	p.ship.X, p.ship.Y, p.ship.Z = 22., 13., 7.
	p.velocityAt(axis3{.05, 0, 0})
	fit := p.Equipment.Ships[192]
	at := p.position()
	v := unpilot(t, w, p)
	if p.owns(192) || p.Equipment.Ships[192] != "" || p.Engine.Tanks[192] != [4]int{} || p.loaded() != 0 || p.Docked || p.Speed != 0 || v.Frame.Fit != fit || v.Body.Class != 192 || v.Body.X != at.x || v.Hold.Ore != 7 || v.Hold.Goods[ice] != 3 || v.Hold.Fuel[3] != 12 || distance(&p.ship, &v.Body) > 0.1 {
		t.Fatal("ejection custody", p.notices, p.position(), v.Body, v.Hold.Ore)
	}
	w.Command(p.ID, enterOrder(p, v))
	if !p.inCapsule() || p.grid.vacant[v.Body.ID] == nil {
		t.Fatal("bypassed session timer")
	}
	w.Tick(nil)
	if v.Body.X <= at.x || v.Drift[0] >= .05 || v.Drift[0] <= 0 || v.Body.Y != at.y {
		t.Fatal("coast", v.Body, v.Drift)
	}
	w = checkpointPress(t, w, now)
	p = w.registry[p.ID]
	v = p.grid.vacant[v.Body.ID]
	if v == nil || !p.inCapsule() || p.grid.objects[v.Body.ID] != &v.Body || v.Frame.Fit != fit {
		t.Fatal("retained hull")
	}
	*now += 11
	w.Command(p.ID, enterOrder(p, v))
	if p.Active != 192 || p.Docked || p.Equipment.Ships[192] != fit || !p.owns(192) || p.Engine.Tanks[192][3] != 12 || p.Cargo != 7 || p.Items[ice] != 3 || p.Freight != 3 || p.Hull != p.MaxHull-5 || p.Shield != p.MaxShield-21 || p.ship.X != v.Body.X || p.Speed == 0 || len(w.hub.Adrift) != 0 || len(p.grid.vacant) != 0 {
		t.Fatal("reboarding", p.notices, p.Active, p.Speed, p.Hull, p.Shield, p.loaded(), p.Engine.Tanks[192])
	}
	w.Command(p.ID, ejectOrder(p))
	if p.inCapsule() {
		t.Fatal("replacement bypassed transfer")
	}
	checkpointPress(t, w, now)
}

func TestCapsuleClaimAndLocking(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "owner", 1, 0)
	q := slotPilot(t, w, "salvor", 1, 0)
	r := slotPilot(t, w, "spotter", 1, 0)
	w.Command(q.ID, leaveAt(q))
	*now += 11
	for _, a := range []*pilot{p, q, r} {
		w.Command(a.ID, Command{Op: "undock"})
		a.ship.X, a.ship.Y, a.ship.Z = 8., 8., 8.
	}
	v := unpilot(t, w, p)
	*now += 11
	order := enterOrder(q, v)
	q.ship.X += boardingKM + q.ship.rim() + v.Body.rim() + .001
	w.Command(q.ID, order)
	if !q.inCapsule() {
		t.Fatal("accepted more than 6500 m")
	}
	q.ship.X -= .001
	if math.Abs(distance(&q.ship, &v.Body)-boardingKM) > 1e-6 {
		t.Fatal("geometry")
	}
	r.Sensors.Tracks[0] = sensorContact{ID: v.Body.ID, ref: &v.Body}
	if !r.grid.hasFix(r, &v.Body) {
		t.Fatal("lock missing")
	}
	w.Command(q.ID, order)
	if !q.inCapsule() {
		t.Fatal("locked by a third party")
	}
	w.Command(p.ID, order)
	if p.Active != 0 || p.NoStarter || p.grid.objects[v.Body.ID] != nil || r.contactFor(v.Body.ID) != nil {
		t.Fatal("previous pilot unable to take locked hull", p.notices)
	}
	*now += 11
	v = unpilot(t, w, p)
	w.Command(q.ID, enterOrder(q, v))
	if !p.inCapsule() || !p.NoStarter || q.inCapsule() || q.Active != 0 || len(q.Lockers) != 1 || q.Lockers[0].Port != 1 || len(q.grid.vacant) != 0 {
		t.Fatal("foreign ownership", q.notices, p.Active, q.Active, len(q.Lockers))
	}
	checkpointPress(t, w, now)
}
func TestCapsuleRejectAndDestroy(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "pilot", 1, 0)
	q := slotPilot(t, w, "rival", 1, 0)
	z := p.grid
	reject := func(c Command) {
		t.Helper()
		p.notices = nil
		w.Command(p.ID, c)
		if p.inCapsule() || len(z.vacant) > 0 || p.NoStarter {
			t.Fatal("unexpected ejection", c)
		}
	}
	reject(ejectOrder(p))
	w.Command(p.ID, Command{Op: "undock"})
	w.Command(q.ID, Command{Op: "undock"})
	order := ejectOrder(p)
	c := order
	c.Mode = ""
	reject(c)
	c = order
	c.Origin++
	reject(c)
	c = order
	c.Value++
	reject(c)
	c = order
	c.Item++
	reject(c)
	p.Law.Weapons = *now + 5
	reject(order)
	p.Law.Weapons = 0
	p.Law.Intercept = (*now + 7) * 1000
	reject(order)
	p.Law.Intercept = 0
	p.Manifest = 7
	p.Arrival = *now + 4
	reject(order)
	p.Manifest, p.Arrival = 0, 0
	v := unpilot(t, w, p)
	if z.liability(q, &v.Body, *now) == forbidden || !z.scannable(q, &v.Body) {
		t.Fatal("cannot shoot")
	}
	z.resolveCivil(q, &v.Body, 100000, "pulse", &q.ship)
	if len(w.hub.Adrift) != 0 || z.objects[v.Body.ID] != nil || !p.inCapsule() || p.Hull != 306 {
		t.Fatal("abandoned hull removal")
	}
	checkpointPress(t, w, now)
}
func TestCapsuleRaceAndCorruptRestore(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "first", 1, 0)
	q := slotPilot(t, w, "second", 1, 0)
	r := slotPilot(t, w, "third", 1, 0)
	p.deliverHull(1)
	p.equip(Command{Op: "board", Item: 1}, *now, 0)
	w.Command(q.ID, leaveAt(q))
	w.Command(r.ID, leaveAt(r))
	*now += 11
	for _, a := range []*pilot{p, q, r} {
		w.Command(a.ID, Command{Op: "undock"})
		a.ship.X, a.ship.Y, a.ship.Z = 10., 10., 10.
	}
	v := unpilot(t, w, p)
	freeze := w.Freeze()
	var wg sync.WaitGroup
	for _, a := range []*pilot{q, r} {
		wg.Add(1)
		go func(b *pilot) { defer wg.Done(); w.Command(b.ID, enterOrder(b, v)) }(a)
	}
	wg.Wait()
	if q.owns(1) == r.owns(1) || len(w.hub.Adrift) > 0 || p.owns(1) {
		t.Fatal("claim race", q.notices, r.notices)
	}
	_, before := freeze()
	if err := New().Restore(before, w.hub.names); err != nil {
		t.Fatal("detached image", err)
	}
	var l ledger
	if err := json.Unmarshal(before, &l); err != nil || l.Adrift[v.Serial] == nil {
		t.Fatal("missing snapshot", err)
	}
	for _, bad := range []func(*adriftHull){
		func(k *adriftHull) { k.Body.HP = 0 }, func(k *adriftHull) { k.Frame.Hull++ }, func(k *adriftHull) { k.Body.Principal = "unknown" }, func(k *adriftHull) { k.Hold.Ore = -5 }, func(k *adriftHull) { k.Orbit = -1 }, func(k *adriftHull) { k.Frame.Fit = "bad" }, func(k *adriftHull) { k.Drift[0] = 10000 }} {
		x := *l.Adrift[v.Serial]
		bad(&x)
		if x.valid(v.Serial, w.hub.names) {
			t.Fatal("accepted invalid custody")
		}
	}
	checkpointPress(t, w, now)
}

func TestCapsuleExplicitDamageConsent(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "worn", 1, 0)
	w.Command(p.ID, Command{Op: "undock"})
	steps(w, p.PortClock.Hold)
	request := ejectOrder(p)
	stale := request
	stale.Note = "abandonDamaged"
	w.Command(p.ID, stale)
	if p.inCapsule() || len(p.grid.vacant) > 0 {
		t.Fatal("stale consent accepted after repairs")
	}
	p.MaxHull = codex.Hulls[0].Armor + 10
	p.Hull = 10
	w.Command(p.ID, request)
	if p.inCapsule() || p.History.Losses > 0 || !p.owns(0) {
		t.Fatal("destroyed hull without a specific warning")
	}
	w.Command(p.ID, stale)
	if !p.inCapsule() || !p.NoStarter || p.History.Losses != 1 || p.Escape == nil || p.Escape.Mode != "loss" || p.PodDeaths != 0 || len(p.grid.vacant) != 0 || p.TransferUntil != *now+10 {
		t.Fatal("damaged hull did not disintegrate", p.notices)
	}
	checkpointPress(t, w, now)
}

func TestCapsuleBlueprintCustody(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "issuer", 1, 0)
	q := slotPilot(t, w, "collector", 1, 0)
	w.Command(q.ID, leaveAt(q))
	*now += 11
	for _, a := range []*pilot{p, q} {
		w.Command(a.ID, Command{Op: "undock"})
		a.ship.X, a.ship.Y, a.ship.Z = 21, 23, 7
	}
	h := &w.hub
	id := h.next()
	a := h.Markets.account(p.ID)
	a.Press = &printStore{Ref: 1, Blueprints: []blueprint{{ID: id, Port: printHold, Item: 77, ME: 4, TE: 10}}}
	a.Press.sync(p, *now)
	if p.printCargo != 1 || p.loaded() != 1 {
		t.Fatal("test drawing")
	}
	v := unpilot(t, w, p)
	if len(v.Hold.Plates) != 1 || v.Hold.Plates[0].ID != id || p.loaded() != 0 || p.printCargo != 0 || len(a.Press.Blueprints) != 0 {
		t.Fatal("departed without transferring copy")
	}
	old := p.ID
	src := w.Leave(old)
	w = checkpointPress(t, w, now)
	if err := w.Join(old, w.hub.names[old], -1, src); err != nil {
		t.Fatal(err)
	}
	p, q = w.registry[old], w.registry[q.ID]
	v = q.grid.vacant[v.Body.ID]
	if v == nil || p.loaded() != 0 || p.owns(0) || p.printCargo != 0 {
		t.Fatal("missing ship after disconnect")
	}
	w.Command(q.ID, enterOrder(q, v))
	if !q.owns(0) || q.inCapsule() || q.printCargo != 1 || q.loaded() != 1 || len(w.hub.Adrift) != 0 {
		t.Fatal(q.notices, q.printCargo, q.loaded())
	}
	w = checkpointPress(t, w, now)
	p, q = w.registry[old], w.registry[q.ID]
	if p.printCargo != 0 || q.printCargo != 1 || q.loaded() != 1 || w.hub.Markets.prints(p.ID).sheet(id) != nil || w.hub.Markets.prints(q.ID).sheet(id) == nil {
		t.Fatal("copies after sale")
	}
	z := q.grid
	z.hitPilot(q, 1000000, &p.ship)
	w = checkpointPress(t, w, now)
	q = w.registry[q.ID]
	b := w.hub.Markets.prints(q.ID).sheet(id)
	if q.loaded() != 0 || q.printCargo != 0 || b == nil || b.Port != q.homePort() || b.ME != 4 || b.TE != 10 || q.Escape.Saved != 1 {
		t.Fatal("missing recovered drawing", b, q.Escape)
	}
}
func TestCapsuleLowSecurityAggression(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := join(t, w, "watcher", 1)
	q := join(t, w, "victim", 1)
	z := p.grid
	p.ship.X, q.ship.X = -20, -18
	if z.liability(p, &q.ship, *now) != suspect {
		t.Fatal("expected ordinary low-security target")
	}
	v := unpilot(t, w, q)
	if z.liability(p, &q.ship, *now) != criminal || z.liability(p, &v.Body, *now) != suspect {
		t.Fatal("low security", z.liability(p, &q.ship, *now), z.liability(p, &v.Body, *now))
	}
	setSafetyForTest(t, p, safetyPartial)
	w.Command(p.ID, actionOn(p, &q.ship, suspect))
	if p.contactFor(q.ID) != nil || p.Fire != "" || p.Sensors.Fire != "" {
		t.Fatal("stale ship attack accepted")
	}
	q.Law.Criminal = *now + 60
	if z.liability(p, &q.ship, *now) != "" {
		t.Fatal("criminal capsule should be a legal target")
	}
}
