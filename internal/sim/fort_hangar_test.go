package sim

import (
	"encoding/json"
	"math"
	"reflect"
	"testing"
	"time"
)

func garrisonPair(t *testing.T, w *World, ids []string, stage string) (*pilot, *pilot, *stead) {
	t.Helper()
	if stage == "wingDepot" {
		a, b, post := opticsPair(t, w, ids, "opticsDock")
		x := post.clone()
		x.Title = "西堤 · 九号港"
		x.Locker.add(6791, 3)
		w.hub.publishYard(x)
		for _, id := range []int{6721, 6751, 6794, 6713} {
			acquire(t, w, a, id, 12)
		}
		return a, b, x
	}
	lobby := "wall"
	if stage == "wingRelief" {
		lobby = "wallAccess"
	}
	if stage == "wingCivil" {
		lobby = "wallGuard"
	}
	a, b, post := dockPair(t, w, ids, lobby)
	x := post.clone()
	x.Title = "西堤 · 九号港"
	x.Hangar = &stationHangar{Reserve: stockpile{6721: 14, 6725: 6, 6751: 15, 6794: 6, 6791: 3, 6792: 3, 6746: 6}}
	if stage == "wingRelief" {
		d := newPassDesk(t, w, a)
		d.member(pilotKey(b.ID), 1)
		d.grant("dock", 0)
		d.grant(gunneryAccess, 0)
		x.Profile = d.f.ID
	}
	if !x.checkHangar() {
		t.Fatal("invalid reserve")
	}
	w.hub.publishYard(x)
	if !b.Docked {
		stationMark(a.grid, b, x, 1, 11.7)
	}
	return a, b, x
}
func stationMark(z *sector, b *pilot, x *stead, tube int, km float64) {
	base := &z.posts[x.ID].Entity
	ray := launchLock(nil, base, tube, tube).out
	goal := flightCenter(base).add(ray.mul(approachRadius(base) + km + b.ship.rim()))
	b.ship.X, b.ship.Y, b.ship.Z = goal.x, goal.y, goal.z
}
func garrisonWorld(t *testing.T, stage string) (*World, *pilot, *pilot, *stead, *int64) {
	t.Helper()
	w := New()
	now := justiceClock(w)
	*now = time.Now().Unix()
	a, b, x := garrisonPair(t, w, []string{"operator", "escort"}, stage)
	return w, a, b, x, now
}
func tubeBid(t *testing.T, w *World, p *pilot, mode string, i, id, n int, aim string) Command {
	t.Helper()
	c := wallBid(t, w, p, mode, -1, aim)
	c.Slot, c.Item, c.Origin = i, id, n
	if f := p.grid.onPatrol(p.Citadel, i); f != nil {
		c.Value = int(f.flightID)
	}
	return c
}
func giveTube(t *testing.T, w *World, p *pilot, mode string, i, id, n int, aim string) {
	t.Helper()
	p.notices = nil
	v := tubeBid(t, w, p, mode, i, id, n, aim)
	w.Command(p.ID, v)
	if chair(t, w, p).Sequence != uint64(v.Trade)+1 {
		t.Fatal(mode, p.notices)
	}
}
func TestGarrisonAllocation(t *testing.T) {
	count := 0
	for id := 5332; id <= 5345; id++ {
		x := &stead{Item: id}
		s := x.stationStock()
		if s == nil {
			if id != 5341 && id != 5344 {
				t.Fatal(id)
			}
			continue
		}
		count++
		if s.Capacity < 200000 || s.Capacity > 500000 {
			t.Fatal(s)
		}
	}
	if count != 12 {
		t.Fatal(count)
	}
	x := &stead{Item: 5332, Hangar: &stationHangar{Reserve: stockpile{6751: 24, 6721: 6, 6794: 6}}}
	if !x.checkHangar() {
		t.Fatal(x)
	}
	if x.crewTube(1, 6721, 6, true, 10) == "" {
		t.Fatal("heavy in M")
	}
	if why := x.crewTube(0, 6794, 2, true, 10); why != "" {
		t.Fatal(why)
	}
	if why := x.crewTube(0, 6794, 1, true, 10); why != "" {
		t.Fatal(why)
	}
	if x.crewTube(1, 6794, 1, true, 10) == "" || x.crewTube(0, 6751, 1, true, 10) == "" || x.crewTube(3, 6751, 1, true, 10) == "" {
		t.Fatal("type cap or tube collision")
	}
	if x.Hangar.Tubes[0].Count != 3 || x.Hangar.Reserve[6794] != 3 || !x.checkHangar() {
		t.Fatal(x.Hangar)
	}
	prior := x.Hangar.clone()
	for i, corrupt := range []func(*stationHangar){
		func(b *stationHangar) { b.Flying = 2 }, func(b *stationHangar) { b.Tubes[0].Moor = &stray{} },
		func(b *stationHangar) { b.Tubes[0].Shield++ }, func(b *stationHangar) { b.Tubes[0].Serial = -1 },
		func(b *stationHangar) { b.Tubes[0].Wear = math.NaN() }, func(b *stationHangar) { b.Tubes[0].Count = 4 },
		func(b *stationHangar) { b.Reserve[6713] = 1 }, func(b *stationHangar) { b.Reserve[6751] = 125 },
	} {
		y := x.clone()
		corrupt(y.Hangar)
		if y.checkHangar() || !reflect.DeepEqual(prior, x.Hangar) {
			t.Fatal(i, y.Hangar)
		}
	}
}
func TestGarrisonHaulage(t *testing.T) {
	w, a, b, x, _ := garrisonWorld(t, "wingDepot")
	r := workRequest{Action: "yardWingIn", Ticket: x.ID, Page: "stead", Count: 6}
	denyDeck(t, w, b, 6721, r)
	denyDeck(t, w, a, 6713, r)
	doDeck(t, w, a, 6721, r)
	saved := w.hub.frozen()
	r.Mode, r.Count = "shared", 3
	doDeck(t, w, a, 6791, r)
	r.Action = "yardWingOut"
	denyDeck(t, w, a, 6751, r)
	doDeck(t, w, a, 6721, r)
	next := w.hub.Yards[x.ID]
	if next.Locker[6721] != 3 || next.Locker[6791] != 0 || next.Hangar.Reserve[6791] != 3 || next.Hangar.Reserve[6721] != 3 || !next.checkHangar() {
		t.Fatal(next)
	}
	if held := saved.Yards[x.ID]; held.Hangar.Reserve[6721] != 6 || held.Locker[6791] != 3 {
		t.Fatal("aliased snapshot")
	}
	r.Mode = ""
	doDeck(t, w, a, 6721, r)
	if w.hub.Yards[x.ID].Hangar.Reserve[6721] != 0 {
		t.Fatal("withdrawal")
	}
	denyDeck(t, w, a, 0, workRequest{Action: "yardRemoveAll", Ticket: x.ID, Page: "stead"})
}
func TestGarrisonWatch(t *testing.T) {
	w, a, b, x, now := garrisonWorld(t, "wingCombat")
	z := a.grid
	w.Command(a.ID, deckWatch(a))
	giveTube(t, w, a, "tubeLoad", 0, 6721, 6, "")
	launch := tubeBid(t, w, a, "tubeLaunch", 0, 6721, 0, "")
	w.Command(a.ID, launch)
	w.Command(a.ID, launch)
	if len(z.patrols) != 1 || !z.ballistic.Load() || len(a.air) > 0 {
		t.Fatal("launch", a.notices, len(z.patrols))
	}
	f := z.patrols[0]
	if math.Abs(f.departure.z) > .01 || f.Principal != postID(x.ID) || f.unit.Count != 6 || z.objects[f.ID] != &f.Entity {
		t.Fatal("rail", f)
	}
	if z.liability(b, &f.Entity, *now) != "" || !z.canAttack(b, &f.Entity) || z.signature(&f.Entity) != product(6721).n("radius") {
		t.Fatal("cannot address")
	}
	w.Command(a.ID, wallBid(t, w, a, "lock", -1, b.ID))
	fix := z.fireDecks[x.ID].contact(b.ID)
	if fix == nil {
		t.Fatal("lock", a.notices)
	}
	w.Command(a.ID, tubeBid(t, w, a, "tubeEngage", 0, 6721, 0, b.ID))
	if f.mark != nil || fix.Left == 0 {
		t.Fatal("instant")
	}
	steps(w, fix.Left+1)
	if why := z.stationTrack(z.fireDecks[x.ID], &b.ship, *now); why != "" {
		t.Fatal(why, b.Tether, z.fireDecks[x.ID].locks)
	}
	before := b.Shield + b.Hull
	giveTube(t, w, a, "tubeEngage", 0, 6721, 0, b.ID)
	steps(w, 2)
	if b.Shield+b.Hull >= before || f.mode != "engage" {
		t.Fatal("damage", before, b.Shield, b.Hull, f.mode, f.Action, b.notices, a.notices)
	}
	giveTube(t, w, a, "tubeSpecial", 0, 6721, 0, b.ID)
	steps(w, 1)
	if f.unit.Spent != 1 || f.unit.Relay <= *now {
		t.Fatal(f.unit)
	}
	w.Command(a.ID, tubeBid(t, w, a, "tubeSpecial", 0, 6721, 0, b.ID))
	steps(w, 1)
	if f.unit.Spent != 1 {
		t.Fatal("double special")
	}
	f.secondary = true
	w.Command(a.ID, wallBid(t, w, a, "cease", -1, ""))
	if f.secondary || f.mode != "circle" || f.mark != nil || f.Target != "" || z.fireDecks[x.ID].contact(b.ID) == nil {
		t.Fatal("cease failed to cancel only weapons", f.mode, f.Target)
	}
	giveTube(t, w, a, "tubeEngage", 0, 6721, 0, b.ID)
	beforeHP := f.HP
	z.strikeKite(b, &b.ship, &f.Entity, product(6721).n("shield")+f.unit.hitpoints()+15, "pulse")
	if f.unit.Count != 5 || f.HP >= beforeHP || w.hub.Yards[x.ID].Hangar.Tubes[0].Count != 5 {
		t.Fatal("loss", f.unit)
	}
	w.Command(a.ID, wallBid(t, w, a, "unlock", -1, b.ID))
	steps(w, 1)
	if f.mark != nil {
		t.Fatal("retained address")
	}
	giveTube(t, w, a, "tubeRecall", 0, 6721, 0, "")
	for i := 0; i < 2000 && len(z.patrols) > 0; i++ {
		w.Tick(nil)
	}
	if len(z.patrols) > 0 || z.objects[f.ID] != nil || z.ballistic.Load() {
		t.Fatal("recovery", distance(&f.Entity, &z.posts[x.ID].Entity), f.Action, f.helm.velocity)
	}
	b1 := chair(t, w, a).Hangar
	if b1.Tubes[0].Count != 5 || b1.Tubes[0].Rest <= 0 || b1.Used != x.stationStock().Used-3600 {
		t.Fatal(b1.Tubes, b1.Used, x.stationStock())
	}
	w.Command(a.ID, tubeBid(t, w, a, "tubeLaunch", 0, 6721, 0, ""))
	if len(z.patrols) != 0 {
		t.Fatal("bypass turnaround")
	}
	*now += int64(b1.Tubes[0].Rest) + 100
	giveTube(t, w, a, "tubeLoad", 0, 6721, 1, "")
	giveTube(t, w, a, "tubeUnload", 0, 6721, 6, "")
	if w.hub.Yards[x.ID].Hangar.Reserve[6721] != 13 {
		t.Fatal("bad accounting")
	}
}
func TestGarrisonRecovery(t *testing.T) {
	w, a, b, x, now := garrisonWorld(t, "wingRelief")
	z := a.grid
	w.Command(b.ID, deckWatch(b))
	for i, id := range []int{6751, 6721, 6794, 6725, 6791} {
		giveTube(t, w, b, "tubeLoad", i, id, 3, "")
	}
	giveTube(t, w, b, "tubeAll", 0, 0, 0, "")
	if len(z.patrols) != 5 {
		t.Fatal(b.notices)
	}
	steps(w, 8)
	snap := w.hub.frozen()
	data, err := json.Marshal(snap)
	if err != nil {
		t.Fatal(err)
	}
	restored := New()
	if err = restored.Restore(data, map[string]string{a.ID: a.ship.Name, b.ID: b.ship.Name}); err != nil {
		t.Fatal(err)
	}
	back := restored.hub.Yards[x.ID]
	if back.Hangar.Flying != 0 || back.Hangar.Tubes[0].Rest <= restored.now() || !back.checkHangar() {
		t.Fatal(back.Hangar)
	}
	if snap.Yards[x.ID].Hangar.Flying != 31 {
		t.Fatal("modified live flights")
	}
	s := z.deckReading(a, *now, w.gateTime())
	if s.Hangar != nil || s.Session != 0 || s.Watch == 0 {
		t.Fatal("seat privacy")
	}
	stale := tubeBid(t, w, b, "tubeOrbit", 0, 6751, 0, "")
	w.Command(a.ID, Command{Op: "gunnery", Mode: "relieve", Ref: x.ID, RunID: s.Watch, Target: b.ID})
	w.Command(b.ID, stale)
	for _, f := range z.patrols {
		if f.mode != "recall" || f.mark != nil || f.watch != 0 {
			t.Fatal("stale command")
		}
	}
	if z.deckReading(a, *now, w.gateTime()).Hangar == nil {
		t.Fatal("lost station inventory")
	}
	steps(w, 240)
	if len(z.patrols) > 0 || !w.hub.Yards[x.ID].checkHangar() {
		t.Fatal("handoff", len(z.patrols))
	}
}

// Landing a hostile target inside the envelope must revoke the address
// before the next projectile, even while the seat keeps its sensor lock.
func TestGarrisonPerimeter(t *testing.T) {
	for _, trial := range []string{"wingCivil", "wingCombat"} {
		w, a, b, x, now := garrisonWorld(t, trial)
		z := a.grid
		if trial == "wingCombat" {
			stationMark(z, b, x, 1, 9.4)
		}
		w.Command(a.ID, deckWatch(a))
		giveTube(t, w, a, "tubeLoad", 0, 6751, 6, "")
		giveTube(t, w, a, "tubeLaunch", 0, 6751, 0, "")
		w.Command(a.ID, wallBid(t, w, a, "lock", -1, b.ID))
		d := z.fireDecks[x.ID]
		fix := d.contact(b.ID)
		if fix == nil {
			t.Fatal("missing guest", trial)
		}
		steps(w, fix.Left+2)
		if trial == "wingCombat" && !b.sheltered() {
			t.Fatal("did not tether", b.Tether)
		}
		if z.stationTrack(d, &b.ship, *now) == "" {
			t.Fatal("missing interlock", trial)
		}
		blocked := tubeBid(t, w, a, "tubeEngage", 0, 6751, 0, b.ID)
		w.Command(a.ID, blocked)
		if z.patrols[0].mark != nil || int64(d.edits) != blocked.Trade {
			t.Fatal("accepted", trial)
		}
		y := w.hub.Yards[x.ID].clone()
		for i := range y.Parts {
			if product(y.Parts[i].Item).Slot == 4 {
				y.Parts[i].On = false
			}
		}
		y.Cold = *now
		y.PaidTo = 0
		w.hub.publishYard(y)
		steps(w, 2)
		if z.fireDecks[x.ID] != nil || len(z.patrols) == 1 && z.patrols[0].mode != "recall" {
			t.Fatal("offline control")
		}
		steps(w, 260)
		if len(z.patrols) != 0 || w.hub.Yards[x.ID].Hangar.Flying != 0 {
			t.Fatal("no cold recovery", trial)
		}
	}
}

func TestGarrisonVector(t *testing.T) {
	w, a, _, x, _ := garrisonWorld(t, "wingCombat")
	z := a.grid
	w.Command(a.ID, deckWatch(a))
	giveTube(t, w, a, "tubeLoad", 0, 6751, 8, "")
	giveTube(t, w, a, "tubeLaunch", 0, 6751, 0, "")
	f := z.patrols[0]
	order := tubeBid(t, w, a, "tubeMove", 0, 6751, 0, "")
	at := flightCenter(&f.Entity)
	home := &z.posts[x.ID].Entity
	delta := flightCenter(home).sub(at)
	order.X, order.Y, order.Z = delta.x, delta.y, delta.z
	w.Command(a.ID, order)
	if f.mode == "vector" {
		t.Fatal("inside structure")
	}
	order.X, order.Y, order.Z = 0, 0, 6
	w.Command(a.ID, order)
	if f.mode != "vector" {
		t.Fatal(a.notices)
	}
	steps(w, 90)
	if f.mode != "hold" || math.Abs(f.Z-at.z-6) > .001 || f.helm.velocity.length() > .001 {
		t.Fatal("did not brake", f.mode, f.Z-at.z, f.helm.velocity)
	}
	giveTube(t, w, a, "tubeBurst", 0, 6751, 0, "")
	if f.boost <= w.frame || f.unit.Engine <= w.now() {
		t.Fatal("no drive")
	}
	lane := f.berth.mul(home.rim() + 320)
	point := flightCenter(home).add(lane)
	f.X, f.Y, f.Z = point.x, point.y, point.z
	f.helm = npcHelm{}
	giveTube(t, w, a, "tubeRecall", 0, 6751, 0, "")
	jumped := false
	for i := 0; i < 1300 && len(z.patrols) > 0; i++ {
		w.Tick(nil)
		if f.Action == "slip" {
			jumped = true
		}
	}
	if !jumped || len(z.patrols) > 0 {
		t.Fatal(jumped, f.Action, f.helm.velocity, distance(home, &f.Entity))
	}
}
func TestGarrisonPatterns(t *testing.T) {
	w, a, b, x, now := garrisonWorld(t, "wingCombat")
	z := a.grid
	w.Command(a.ID, deckWatch(a))
	count := 0
	for k := 6713; k <= 6810; k++ {
		v := product(k)
		if !stationCraft(v) {
			continue
		}
		count++
		y := w.hub.Yards[x.ID].clone()
		y.Hangar = &stationHangar{Reserve: stockpile{k: v.n("count")}}
		w.hub.publishYard(y)
		giveTube(t, w, a, "tubeLoad", 0, k, v.n("count"), "")
		giveTube(t, w, a, "tubeLaunch", 0, k, 0, "")
		d := z.fireDecks[x.ID]
		if len(z.patrols) != 1 || z.onPatrol(x.ID, 0) == nil {
			t.Fatal(k)
		}
		f := z.patrols[0]
		d.locks = []sensorContact{{ID: b.ID, ref: &b.ship}}
		giveTube(t, w, a, "tubeEngage", 0, k, 0, b.ID)
		if v.fleetMode() != 0 {
			giveTube(t, w, a, "tubeBurst", 0, k, 0, "")
		}
		if ratesOf(k).stock > 0 {
			f.unit.Spent = ratesOf(k).stock
			if z.specialBlock(d, f, *now) != "副武器弹药用尽，请召回整备" {
				t.Fatal(k, z.specialBlock(d, f, *now))
			}
			f.unit.Spent = 0
		}
		if !w.hub.Yards[x.ID].checkHangar() {
			t.Fatal(k, "bad launch")
		}
		z.strikeKite(b, &b.ship, &f.Entity, 100000000, "pulse")
		if len(z.patrols) != 0 || !w.hub.Yards[x.ID].Hangar.empty() {
			t.Fatal("loss", k)
		}
	}
	if count != 41 {
		t.Fatal(count)
	}
}
func TestGarrisonSafety(t *testing.T) {
	w, a, _, x, now := garrisonWorld(t, "wingCombat")
	z := a.grid
	w.Command(a.ID, deckWatch(a))
	giveTube(t, w, a, "tubeLoad", 0, 6721, 4, "")
	giveTube(t, w, a, "tubeLoad", 1, 6751, 6, "")
	giveTube(t, w, a, "tubeLaunch", 0, 6721, 0, "")
	w.hub.evacuate(w.hub.Yards[x.ID], *now)
	z.removePost(x.ID)
	var stocked, airborne int
	for _, lot := range w.hub.Safety {
		stocked += lot.Sealed[6751]
		airborne += lot.Sealed[6721]
	}
	if stocked != 15 || airborne != 10 || len(z.patrols) > 0 || len(z.fireDecks) > 0 || z.ballistic.Load() {
		t.Fatal("duplicate loss", stocked, airborne)
	}
}

func TestGarrisonLink(t *testing.T) {
	w, a, b, x, now := garrisonWorld(t, "wingCombat")
	z := a.grid
	y := x.clone()
	y.Hangar.Reserve.add(6793, 3)
	w.hub.publishYard(y)
	w.Command(a.ID, deckWatch(a))
	for i, k := range []int{6791, 6792, 6793, 6794, 6751} {
		giveTube(t, w, a, "tubeLoad", i, k, product(k).n("count"), "")
	}
	giveTube(t, w, a, "tubeAll", 0, 0, 0, "")
	d, e := z.fireDecks[x.ID], &b.ship
	d.locks = []sensorContact{{ID: e.ID, ref: e}}
	b.Energy = 100
	for i, f := range z.patrols {
		f.X, f.Y, f.Z = e.X+e.rim()+1, e.Y, e.Z
		giveTube(t, w, a, "tubeEngage", i, f.Variant, 0, e.ID)
		if i == 4 {
			giveTube(t, w, a, "tubeSpecial", i, f.Variant, 0, e.ID)
		}
		z.patrolFire(d, f, product(f.Variant), w.frame, *now)
	}
	if b.Energy < 90 || float64(b.Energy)+b.remainderGJ >= 100 {
		t.Fatal("capacitor should lose 80 GJ, not 80 percent", b.Energy, b.remainderGJ, shipBus(b))
	}
	jam := z.patrols[2]
	for i := 0; i < 1000 && jam.link.kind == ""; i++ {
		w.frame++
		z.stationEffect(d, jam, product(jam.Variant), e, "jam", 50, *now)
	}
	if jam.link.kind != "jammer" {
		t.Fatal("no jam")
	}
	// Probe the full overlap even on a long miss streak.
	for _, f := range z.patrols {
		if f.link.kind != "" {
			f.link.until = w.frame + 1 + uint64(f.link.span)
		}
	}
	z.advanceSignals(w.frame+1, *now)
	if b.field == nil || b.field.web >= .85 || b.pointPressure() != 2 || !b.canSense(jam.ID) || b.canSense(z.patrols[0].ID) {
		t.Fatal("effects", b.field, b.pointPressure(), z.patrols[4].link)
	}
	giveTube(t, w, a, "tubeHold", 2, jam.Variant, 0, "")
	z.advanceSignals(w.frame+2, *now)
	if !b.canSense(z.patrols[0].ID) || b.pointPressure() != 2 {
		t.Fatal("lost other beams")
	}
	w.Command(a.ID, wallBid(t, w, a, "cease", -1, ""))
	z.advanceSignals(w.frame+3, *now)
	if b.field != nil || b.pointPressure() != 0 {
		t.Fatal("stale projection", b.field)
	}
}

func TestGarrisonCounterattack(t *testing.T) {
	w, a, _, x, now := garrisonWorld(t, "wingCombat")
	z := a.grid
	w.Command(a.ID, deckWatch(a))
	w.Command(a.ID, pierOrder(t, w, a, 1))
	if z.convoy == nil {
		t.Fatal(a.notices)
	}
	steps(w, 200)
	c := z.convoy
	if c.Wave != 1 || len(c.foes) < 1 {
		t.Fatal("no attack")
	}
	u := c.foes[0]
	giveTube(t, w, a, "tubeLoad", 0, 6794, 3, "")
	giveTube(t, w, a, "tubeLaunch", 0, 6794, 0, "")
	f, d := z.patrols[0], z.fireDecks[x.ID]
	f.X, f.Y, f.Z = u.X+1, u.Y, u.Z
	d.locks = []sensorContact{{ID: u.ID, ref: &u.Entity}}
	giveTube(t, w, a, "tubeEngage", 0, 6794, 0, u.ID)
	z.patrolFire(d, f, product(f.Variant), w.frame, *now)
	z.advanceSignals(w.frame+1, *now)
	if v := z.slowNPC(&u.Entity, envelope{limit: 1}); v.limit != .85 {
		t.Fatal("snare", v)
	}
	before, hp := f.Shield, c.vessel.Shield
	u.cooldown = 0
	z.pierDefense(c, w.frame)
	if u.Target != f.ID || f.Shield >= before || c.vessel.Shield != hp || w.hub.Yards[x.ID].Hangar.Tubes[0].Shield != f.Shield {
		t.Fatal("no counterattack", u.Target, f.Shield, before, hp)
	}
	giveTube(t, w, a, "tubeRecall", 0, 6794, 0, "")
	z.advanceSignals(w.frame+2, *now)
	if z.spectra[&u.Entity] != nil {
		t.Fatal("snare persisted")
	}
	z.pierDefense(c, w.frame+1)
	if u.Target != c.ID {
		t.Fatal("did not switch back")
	}
}
