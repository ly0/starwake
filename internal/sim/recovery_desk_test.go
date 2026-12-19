package sim

import (
	"maps"
	"testing"
)

func recoveryTrip(t *testing.T) (*World, *pilot, *pilot, surveySite, *int64) {
	t.Helper()
	w := New()
	now := justiceClock(w)
	a := slotPilot(t, w, "sieve", 0, 0)
	b := slotPilot(t, w, "clasp", 0, 0)
	for _, p := range []*pilot{a, b} {
		req := workRequest{Action: "rackMount", Page: "survey", Mode: "buy", Slot: 2}
		for _, wrong := range []int{firstTool + 1, firstTool + 2, firstTool + 3} {
			denyDeck(t, w, p, wrong, req)
		}
		old := p.Credits
		doDeck(t, w, p, firstTool, req)
		if p.Credits != old-33264 || p.reclaimer(2) == nil || p.baseRecovery(p.reclaimer(2)) != 15 {
			t.Fatal("fit", p.Credits, p.Equipment.Instruments[0])
		}
		p.grid.command(p, Command{Op: "undock"})
	}
	s := landmark(t, w, 6)
	w.shiftRealm(a, mouth{s.Realm, s.Way}, 4)
	w.shiftRealm(b, mouth{s.Realm, s.Way}, 5)
	steps(w, 18)
	return w, a, b, s, now
}
func alongsideWreck(p *pilot, v *site, gap float64) {
	p.ship.X, p.ship.Y, p.ship.Z = v.X, v.Y, v.Z+gap
	p.stop()
	p.velocity = axis3{}
}
func TestRecoverShared(t *testing.T) {
	w, a, b, s, now := recoveryTrip(t)
	z := a.grid
	r := z.space.raid
	if r == nil || len(r.units) < 2 {
		t.Fatal("first wave")
	}
	e := &r.units[0].Entity
	n := e.HP
	z.hitInvader(a, e, n-1)
	z.hitInvader(b, e, 1000)
	key := z.space.finds[0].ID
	if z.space.finds[0].Principal != a.ID {
		t.Fatal("last hit stole claim")
	}
	w = deckReload(t, w)
	a, b = w.registry[a.ID], w.registry[b.ID]
	z = a.grid
	steps(w, 18)
	if z.space.raid == nil || z.space.raid.Remaining != len(r.units)-1 || len(z.space.finds) != 1 {
		t.Fatal("partial wave regenerated", z.space.raid, len(z.space.finds))
	}
	v := z.find(key)
	if v == nil || v.expiry != *now+wreckLifetime {
		t.Fatal("lost record", key)
	}
	take := Command{Mode: "takeWreck", Target: key, Ref: s.ID}
	alongsideWreck(b, v, 2.505)
	q := sounding(t, w, b, take, false)
	if q.Recovery == nil || len(q.Recovery.Entries) != 1 || q.Recovery.Entries[0].Cargo != nil {
		t.Fatal("remote loot", q.Recovery)
	}
	alongsideWreck(b, v, 2.499)
	q = sounding(t, w, b, take, false)
	item := q.Recovery.Entries[0]
	if item.Access != "other" || !item.Inside || len(item.Cargo) < 1 {
		t.Fatal(item)
	}
	share := take
	share.Mode = "freeWreck"
	sounding(t, w, b, share, false)
	sounding(t, w, a, share, true)
	b.Cargo += b.room()
	sounding(t, w, b, take, false)
	b.Cargo = 0
	clone := w.Freeze()
	sounding(t, w, b, take, true)
	if !maps.Equal(item.Cargo, b.Load) || v.Livery&1 != 0 || v.Livery&2 == 0 {
		t.Fatal("cargo not transferred", b.Load)
	}
	alongsideWreck(a, v, 1.2)
	sounding(t, w, a, take, false)
	sounding(t, w, b, take, false)
	_, shared := clone()
	w2 := New()
	if err := w2.Restore(shared, map[string]string{a.ID: a.ship.Name, b.ID: b.ship.Name}); err != nil {
		t.Fatal(err)
	}
	lot, _ := w2.hub.stage(s.Realm, s.Way).recordAt(0)
	if lot.Taken || !lot.Released {
		t.Fatal("mutable snapshot")
	}
	w = deckReload(t, w)
	steps(w, 2)
	if w.registry[b.ID].grid.find(key).Livery&1 != 0 {
		t.Fatal("loot reissued")
	}
}

func TestRecoveryCycle(t *testing.T) {
	w, a, b, s, _ := recoveryTrip(t)
	z := a.grid
	beatSurvey(t, w, a)
	steps(w, 2)
	v := z.space.finds[0]
	cmd := Command{Mode: "stripWreck", Ref: s.ID, Target: v.ID, Slot: 2, Value: 1}
	f, _ := w.hub.stage(s.Realm, s.Way).recordAt(v.recovered.Index)
	if f.access() != 0 || v.Variant != 1 {
		t.Fatal(f)
	}
	alongsideWreck(a, v, 4.99)
	sounding(t, w, a, cmd, false)
	fixCraft(t, w, a, &v.Entity)
	alongsideWreck(a, v, 5.01)
	sounding(t, w, a, cmd, false)
	alongsideWreck(a, v, 4.99)
	a.Energy = 0
	sounding(t, w, a, cmd, false)
	a.Energy = 90
	q := sounding(t, w, a, cmd, true)
	if a.Energy != 70 || len(q.Recovery.Tools) != 1 || q.Recovery.Tools[0].Seconds != 10 {
		t.Fatal("first charge", a.Energy, q.Recovery)
	}
	sounding(t, w, a, cmd, false)
	steps(w, 49)
	if a.salvagers[2].due != z.launchFrame+1 || !z.hasFix(a, &v.Entity) {
		t.Fatal("duration")
	}
	alongsideWreck(a, v, 5.01)
	steps(w, 1)
	if a.salvagers != nil || z.find(v.ID) == nil {
		t.Fatal("range cancelled")
	}
	alongsideWreck(a, v, 2.2)
	seed := int(pilotPhase(a.ID)) + int(v.recovered.Site)*191 + v.recovered.Index*107 + 2*1937
	for i := 0; i < 500; i++ {
		if !recoveredOn(seed, z.launchFrame+50, 15) && recoveredOn(seed, z.launchFrame+100, 15) {
			break
		}
		steps(w, 1)
	}
	before := a.Items[salvage]
	sounding(t, w, a, cmd, true)
	steps(w, 50)
	if a.salvagers == nil || a.salvagers[2].attempts != 1 || a.Items[salvage] != before {
		t.Fatal("failed cycle")
	}
	steps(w, 49)
	if z.find(v.ID) == nil {
		t.Fatal("early loot")
	}
	steps(w, 1)
	if z.find(v.ID) != nil || a.Items[salvage] != before+f.Scrap || a.salvagers != nil || z.hasFix(a, &v.Entity) {
		t.Fatal("salvage", a.Items[salvage], f.Scrap, a.notices)
	}
	crate, ok := w.hub.stage(s.Realm, s.Way).recordAt(f.Index)
	if !ok || !crate.Packed || crate.Claim != a.ID || crate.Rest != f.Rest {
		t.Fatal("unclaimed cargo", crate)
	}
	key := z.localID(s.canisterID(crate))
	w = deckReload(t, w)
	a, b = w.registry[a.ID], w.registry[b.ID]
	z = a.grid
	steps(w, 3)
	box := z.find(key)
	if box == nil || box.Kind != "flotsam" || z.find(v.ID) != nil {
		t.Fatal("lost canister")
	}
	alongsideWreck(b, box, 1.1)
	sounding(t, w, a, cmd, false)
	sounding(t, w, b, Command{Mode: "stripWreck", Ref: s.ID, Target: key, Slot: 2, Value: 1}, false)
	take := Command{Mode: "takeWreck", Ref: s.ID, Target: key}
	sounding(t, w, b, take, false)
	take.Value = 1
	sounding(t, w, b, take, true)
	sounding(t, w, b, take, false)
	if !maps.Equal(b.Load, f.Contents) || z.find(key) != nil {
		t.Fatal("contents", b.Load)
	}
	if _, ok = w.hub.stage(s.Realm, s.Way).recordAt(f.Index); ok {
		t.Fatal("stale record")
	}
	w = deckReload(t, w)
	steps(w, 3)
	if z = w.registry[a.ID].grid; z.find(key) != nil || z.find(v.ID) != nil {
		t.Fatal("revived canister")
	}
}

func TestRecoveryExpiryAndLoss(t *testing.T) {
	w, a, _, s, clock := recoveryTrip(t)
	z := a.grid
	beatSurvey(t, w, a)
	steps(w, 2)
	v := z.space.finds[0]
	damagedID := v.ID
	if !z.resolveCivil(a, &v.Entity, 22, "impact", &a.ship) || v.HP != 8 {
		t.Fatal("indestructible wreck")
	}
	w = deckReload(t, w)
	steps(w, 6)
	a = w.registry[a.ID]
	z = a.grid
	v = z.find(damagedID)
	if v == nil || v.HP != 8 {
		t.Fatal("damage not saved")
	}
	if !z.resolveCivil(a, &v.Entity, 9, "impact", &a.ship) || z.find(damagedID) != nil {
		t.Fatal("survived")
	}
	survivor := z.space.finds[0].ID
	current := w.hub.stage(s.Realm, s.Way)
	current.Until = *clock + 60
	w.hub.setSite(current)
	*clock += 61
	w.hub.sitesIn(s.Realm, a.ID, *clock)
	w = deckReload(t, w)
	steps(w, 7)
	a = w.registry[a.ID]
	z = a.grid
	if v = z.find(survivor); v == nil || z.find(damagedID) != nil || z.enclaveForm != 0 {
		t.Fatal("site aftermath", len(z.space.finds))
	}
	alongsideWreck(a, v, 2)
	take := Command{Mode: "takeWreck", Ref: s.ID, Target: v.ID}
	*clock = v.expiry
	sounding(t, w, a, take, false)
	steps(w, 7)
	w.hub.sitesIn(s.Realm, a.ID, *clock)
	if w.hub.stage(s.Realm, s.Way).ID != 0 || len(z.space.finds) != 0 {
		t.Fatal("site not recycled")
	}
}
func TestRecoveryDrone(t *testing.T) {
	w := New()
	justiceClock(w)
	a := slotPilot(t, w, "oystercatcher", 0, 0)
	a.Credits = maxBalance / 2
	a.installFaculty(a.academyCopy(w.now()))
	a.Institute.Bank = 100000
	teachDeck(t, w, a, 12, 4)
	teachDeck(t, w, a, 38, 2)
	airframe(t, w, a, 6710, 1)
	a.grid.command(a, Command{Op: "undock"})
	s := landmark(t, w, 6)
	w.shiftRealm(a, mouth{s.Realm, s.Way}, 4)
	steps(w, 17)
	z := a.grid
	beatSurvey(t, w, a)
	steps(w, 3)
	v := z.space.finds[0]
	for _, x := range z.space.finds {
		if x.Variant == 1 {
			if f, _ := w.hub.stage(s.Realm, s.Way).recordAt(x.recovered.Index); f.Scrap > 0 {
				v = x
				break
			}
		}
	}
	f, _ := w.hub.stage(s.Realm, s.Way).recordAt(v.recovered.Index)
	if f.Scrap == 0 || recoveryDroneChance(a, product(6710), v.Variant) != 9 {
		t.Fatal("sample", f)
	}
	alongsideWreck(a, v, 2)
	airOrder(t, w, a, Command{Mode: "launch", Slot: 1}, true)
	work := Command{Mode: "work", Slot: 1, Target: v.ID}
	airOrder(t, w, a, work, false)
	fixCraft(t, w, a, &v.Entity)
	airOrder(t, w, a, work, true)
	before := a.Items[salvage]
	steps(w, 49)
	if z.find(v.ID) == nil {
		t.Fatal("instant salvage")
	}
	for i := 0; i < 6000 && len(a.air) > 0; i++ {
		steps(w, 1)
	}
	box, ok := w.hub.stage(s.Realm, s.Way).recordAt(v.recovered.Index)
	if !ok || !box.Packed || z.find(v.ID) != nil || a.Items[salvage] != before+f.Scrap || len(a.air) > 0 {
		t.Fatal("drone haul", a.Items[salvage], f.Scrap, box, a.notices)
	}
}

func TestRecoveryRecordIntegrity(t *testing.T) {
	w, a, b, s, now := recoveryTrip(t)
	z := a.grid
	beatSurvey(t, w, a)
	steps(w, 5)
	field := w.hub.stage(s.Realm, s.Way)
	n := len(field.Resting.Items)
	expected := 0
	for i := 1; i <= s.watchWaves(); i++ {
		expected += len(groupFor(s, s.Way).pattern(i))
	}
	if n != expected || len(z.space.finds) != expected || !field.validRecoveries(w.hub.names) {
		t.Fatal("lost wrecks", n)
	}
	for i, change := range []func(*recoveryLot){
		func(f *recoveryLot) { f.Index = 25 }, func(f *recoveryLot) { f.Claim = "not-registered" },
		func(f *recoveryLot) { f.Role = 9 }, func(f *recoveryLot) { f.Scrap++ },
		func(f *recoveryLot) { f.Contents = stockpile{firstCell: 300} },
		func(f *recoveryLot) { f.Packed = true; f.Taken = true }, func(f *recoveryLot) { f.HP = 31 },
	} {
		cp := field
		f := field.Resting.Items[0]
		cp.setRecord(f, *now)
		change(&cp.Resting.Items[n-1])
		if cp.validRecoveries(w.hub.names) {
			t.Fatal("corrupt record", i)
		}
	}
	for _, v := range z.space.finds {
		if v.Variant == 3 {
			alongsideWreck(a, v, 2.1)
			fixCraft(t, w, a, &v.Entity)
			c := Command{Mode: "stripWreck", Ref: s.ID, Target: v.ID, Slot: 2, Value: 1}
			sounding(t, w, a, c, false)
			alongsideWreck(b, v, 2.2)
			c.Mode = "takeWreck"
			c.Value = 0
			c.Party = []string{a.ID, b.ID}
			sounding(t, w, b, c, true)
			if len(b.Load) == 0 {
				t.Fatal("no party loot")
			}
			return
		}
	}
	t.Fatal("no heavy guard")
}

func TestRecoveryBookmarkAfterSignalsExpire(t *testing.T) {
	w, a, b, s, clock := recoveryTrip(t)
	z := a.grid
	beatSurvey(t, w, a)
	steps(w, 4)
	v := z.space.finds[0]
	alongsideWreck(a, v, 1.81)
	sounding(t, w, a, Command{Mode: "save", Note: "回收点"}, true)
	m := a.Markers[len(a.Markers)-1]
	if m.Orbit != s.Way {
		t.Fatal(m)
	}
	for _, p := range []*pilot{a, b} {
		sounding(t, w, p, Command{Mode: "planet", Value: 1}, true)
	}
	outside := farWay(s.Realm, outerPlanet, 1, 0)
	finishReach(t, w, a, outside)
	if b.grid.info.Orbit != outside {
		finishReach(t, w, b, outside)
	}
	*clock += 3660
	q := sounding(t, w, a, Command{}, true)
	if q.Recovery != nil || q.Room != nil || w.hub.stage(s.Realm, s.Way).live(*clock) {
		t.Fatal("stale activity")
	}
	w = deckReload(t, w)
	a = w.registry[a.ID]
	steps(w, 48)
	w.Command(a.ID, backToMark(m, len(a.Markers)-1, outside))
	finishReach(t, w, a, s.Way)
	steps(w, 12)
	q = sounding(t, w, a, Command{}, true)
	if q.Room != nil || q.Recovery == nil || a.grid.enclaveForm != 0 || a.grid.space.raid != nil {
		t.Fatal("bookmarked location respawned", q.Room, q.Recovery)
	}
	old := a.grid.find(v.ID)
	if old == nil {
		t.Fatal("wreck no longer present")
	}
	if d := distance(&old.Entity, &a.ship); d > 2.5 {
		t.Fatal(d, m)
	}
	sounding(t, w, a, Command{Mode: "takeWreck", Ref: s.ID, Target: v.ID}, true)
}

func TestRecoveryTowAndRestart(t *testing.T) {
	w := New()
	now := justiceClock(w)
	a := slotPilot(t, w, "lighter", 0, 0)
	b := slotPilot(t, w, "barge", 0, 0)
	acquire(t, w, b, 5053, 1)
	doDeck(t, w, b, 5053, workRequest{Action: "load", Count: 1})
	s := landmark(t, w, 6)
	for i, p := range []*pilot{a, b} {
		p.grid.command(p, Command{Op: "undock"})
		w.shiftRealm(p, mouth{s.Realm, s.Way}, 4+float64(i))
	}
	steps(w, 18)
	z := a.grid
	beatSurvey(t, w, a)
	steps(w, 6)
	v := z.space.finds[0]
	alongsideWreck(b, v, 11)
	key := v.ID
	x := authorizeYard(t, w, b, 5053, workRequest{Action: "yardDeploy", Mode: "private"})
	before := [3]float64{v.X, v.Y, v.Z}
	*now = x.Finish + 1
	steps(w, 40)
	if before != [3]float64{v.X, v.Y, v.Z} || len(w.hub.Yards[x.ID].Locker) != 0 {
		t.Fatal("tractor stole a private wreck")
	}
	f, _ := w.hub.stage(s.Realm, s.Way).recordAt(v.recovered.Index)
	sounding(t, w, a, Command{Mode: "freeWreck", Ref: s.ID, Target: key}, true)
	*now += 3
	steps(w, 15)
	moved := [3]float64{v.X, v.Y, v.Z}
	if moved == before || distance(&v.Entity, &b.ship) > 9 {
		t.Fatal("not towing", v, b.ship)
	}
	w = deckReload(t, w)
	b = w.registry[b.ID]
	z = b.grid
	steps(w, 2)
	if v = z.find(key); v == nil || moved != [3]float64{v.X, v.Y, v.Z} {
		t.Fatal("lost tow", v, moved)
	}
	for i := 0; i < 10; i++ {
		*now++
		steps(w, 5)
	}
	if v = z.find(key); v == nil || v.Livery&1 != 0 || !maps.Equal(w.hub.Yards[x.ID].Locker, f.Contents) {
		t.Fatal("tractor incorrectly took frame or missed cargo", v, w.hub.Yards[x.ID])
	}
	w = deckReload(t, w)
	b = w.registry[b.ID]
	z = b.grid
	steps(w, 8)
	v = z.find(key)
	if v == nil || v.Livery&1 != 0 || !maps.Equal(w.hub.Yards[x.ID].Locker, f.Contents) {
		t.Fatal("repeat after recovery")
	}
	alongsideWreck(b, v, 1)
	sounding(t, w, b, Command{Mode: "takeWreck", Ref: s.ID, Target: key}, false)
}
