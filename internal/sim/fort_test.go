package sim

import (
	"encoding/json"
	"math"
	"testing"
	"time"
)

func dockPair(t *testing.T, w *World, ids []string, stage string) (*pilot, *pilot, *stead) {
	t.Helper()
	system := 1090
	if stage == "wallGuard" {
		system = 0
		for system < SectorCount && (geo.Stars[system].Security < .5 || schoolSpace(system)) {
			system++
		}
		if system == SectorCount {
			t.Fatal("no unrestricted high-security sector")
		}
	}
	p, b := dictorPair(t, w, ids, system, 36, 0, true)
	if stage == "pierDuty" {
		readyDictor(t, w, b, 6, 0)
	} else if stage == "rippleBlind" {
		readyDictor(t, w, b, 13, 0)
	} else if stage != "wallGuard" {
		readyDictor(t, w, b, 156, 0)
	} else {
		readyDictor(t, w, b, 48, 0)
	}
	h := &w.hub
	if stage == "wallAccess" {
		found(t, w, p, "VGT")
	}
	x := openHaven(t, w, p).clone()
	x.Title = "归潮堡"
	x.Policy = "public"
	if stage == "wallAccess" {
		x.Corporation = p.guild()
	}
	for i, id := range []int{5393, 5395, 5398} {
		hp := hardpoint{Item: id, On: !(id == 5395 && stage == "wallGuard")}
		if hp.On && stage != "wallStore" {
			hp.Clip = wallMagazine{Charge: []int{8325, 8329, 8327}[i], Units: []int{9, 3, 7}[i], Stamp: x.Rev + 1}
		}
		x.Parts = append(x.Parts, hp)
	}
	x.Parts = append(x.Parts, hardpoint{Item: 5372, On: true}, hardpoint{Item: 5389, On: true})
	if _, why := x.calculate(); why != "" {
		t.Fatal("fitting", why)
	}
	for i := siegeFirst; i <= siegeLast; i++ {
		n := 125
		if i >= 8329 {
			n = 12
		}
		x.Locker.add(i, n)
	}
	h.publishYard(x)
	for _, q := range []*pilot{p, b} {
		w.Command(q.ID, Command{Op: "undock"})
		orderCitadel(w, q, x)
		untilMoored(t, w, q, x)
	}
	if stage != "wallStore" && stage != "wallAccess" {
		systemsAway(t, w, b, 50, 37)
		shoreRange(b, x, 14.5)
		b.castLoose()
	}
	return p, b, x
}
func wallWorld(t *testing.T, stage string) (*World, *pilot, *pilot, *stead, *int64) {
	t.Helper()
	w := New()
	now := justiceClock(w)
	*now = time.Now().Unix()
	p, b, x := dockPair(t, w, []string{"controller", "ranger"}, stage)
	return w, p, b, x, now
}
func deckWatch(p *pilot) Command { return Command{Op: "gunnery", Mode: "claim", Ref: p.Citadel} }
func chair(t *testing.T, w *World, p *pilot) *deckStatus {
	t.Helper()
	v := p.grid.deckReading(p, w.now(), w.gateTime())
	if v == nil || v.Session == 0 {
		t.Fatal("missing deck", v, p.notices)
	}
	return v
}
func wallBid(t *testing.T, w *World, p *pilot, mode string, i int, id string) Command {
	t.Helper()
	v := chair(t, w, p)
	c := Command{Op: "gunnery", Ref: v.Post, RunID: v.Session, Trade: int64(v.Sequence), Mode: mode, Target: id}
	if i >= 0 {
		r := v.Racks[i]
		c.Slot, c.Item, c.Charge, c.Value, c.Price = r.Slot, r.Mount, r.Clip.Charge, r.Clip.Units, r.Clip.Stamp
	}
	return c
}
func TestWallWatch(t *testing.T) {
	w, p, b, x, now := wallWorld(t, "wall")
	z := p.grid
	if b.grid != z || b.sheltered() {
		t.Fatal("target protected", b.Tether, b.PortClock)
	}
	w.Command(p.ID, deckWatch(p))
	v := chair(t, w, p)
	if v.Spec.Locks != 9 || v.Spec.Resolution != 50 || v.Spec.Distance != 460000 || v.Spec.Study != 5 || len(v.Racks) != 3 || v.Racks[1].Delay != 33600 || v.Racks[1].Volley != 3080 || v.Stock[8324] != 125 {
		t.Fatal("spec", v.Spec, v.Racks, v.Stock)
	}
	seen := false
	w.Tick(func(id string, b []byte) {
		var item struct {
			DefenseDeck *deckStatus `json:"defenseDeck"`
		}
		if json.Unmarshal(b, &item) == nil && item.DefenseDeck != nil {
			if id != p.ID || item.DefenseDeck.Session != v.Session {
				t.Fatal("private payload", id)
			}
			seen = true
		}
	})
	if !seen {
		t.Fatal("no data")
	}
	w.Command(p.ID, wallBid(t, w, p, "lock", -1, b.ID))
	d := z.fireDecks[x.ID]
	fix := d.contact(b.ID)
	if fix == nil || fix.Left != acquisitionTicks(50, z.signature(&b.ship)) || fix.Left <= 1 {
		t.Fatal("acquiring", fix, p.notices)
	}
	n := fix.Left
	bid := wallBid(t, w, p, "once", 0, b.ID)
	w.Command(p.ID, bid)
	steps(w, n-1)
	if d.contact(b.ID) == nil || d.contact(b.ID).Left != 1 || len(z.wallFlights) != 0 {
		t.Fatal("early or dropped", d.locks, p.notices)
	}
	w.Tick(nil)
	if d.contact(b.ID).Left != 0 {
		t.Fatal("no fix")
	}
	before := b.Shield + b.Hull
	w.Command(p.ID, bid)
	w.Command(p.ID, bid)
	if len(z.wallFlights) != 1 || w.loadedGrids.Load() != 1 || chair(t, w, p).Racks[0].Clip.Units != 8 {
		t.Fatal("one debit", p.notices)
	}
	out := z.ordnanceWarnings()
	if len(out) != 1 || out[0].Sender != postID(x.ID) || out[0].Weapon != 8325 || out[0].Mark != b.ID {
		t.Fatal(out)
	}
	for range 5 {
		w.Tick(nil)
	}
	if b.Shield+b.Hull != before {
		t.Fatal("early hit")
	}
	for range 5 {
		w.Tick(nil)
	}
	if b.Shield+b.Hull >= before || w.loadedGrids.Load() != 0 || len(z.wallFlights) != 0 {
		t.Fatal("no damage", before, b.Shield+b.Hull, b.notices)
	}
	*now += 3
	w.Command(p.ID, wallBid(t, w, p, "repeat", 1, b.ID))
	if len(d.repeats) != 1 || len(z.wallFlights) != 1 {
		t.Fatal("repeat", d.repeats, p.notices)
	}
	initial := b.Shield + b.Hull
	w.Command(p.ID, wallBid(t, w, p, "release", -1, ""))
	if z.fireDecks[x.ID] != nil || len(z.wallFlights) != 1 {
		t.Fatal("handoff")
	}
	steps(w, 30)
	if len(z.wallFlights) != 0 || b.Shield+b.Hull >= initial {
		t.Fatal("no guided hit", initial, b.Shield, b.Hull)
	}
}
func TestWallAmmo(t *testing.T) {
	w, p, q, _, now := wallWorld(t, "wallStore")
	z := p.grid
	w.Command(q.ID, deckWatch(q))
	if len(z.fireDecks) > 0 || z.deckReading(q, *now, w.gateTime()) != nil {
		t.Fatal("legacy public guest gained military access")
	}
	w.Command(p.ID, deckWatch(p))
	v := chair(t, w, p)
	c := wallBid(t, w, p, "load", 1, "")
	c.Origin = 8325
	w.Command(p.ID, c)
	if chair(t, w, p).Sequence != v.Sequence {
		t.Fatal("wrong ammo")
	}
	c.Origin = 8330
	w.Command(p.ID, c)
	v = chair(t, w, p)
	if r := v.Racks[1]; r.Clip.Charge != 8330 || r.Clip.Units != 4 || r.Loading != 60000 || v.Stock[8330] != 8 {
		t.Fatal(r, v.Stock, p.notices)
	}
	*now += 59
	w.Command(p.ID, wallBid(t, w, p, "unload", 1, ""))
	if chair(t, w, p).Racks[1].Clip.Units != 4 {
		t.Fatal("early unload")
	}
	w = checkpointPress(t, w, now)
	p = w.registry[p.ID]
	if len(p.grid.fireDecks) > 0 {
		t.Fatal("session survived")
	}
	w.Tick(nil)
	w.Command(p.ID, deckWatch(p))
	if r := chair(t, w, p).Racks[1]; r.Loading != 1000 || r.Clip.Units != 4 {
		t.Fatal("reload after restart", r)
	}
	*now++
	c = wallBid(t, w, p, "load", 1, "")
	c.Origin = 8329
	w.Command(p.ID, c)
	v = chair(t, w, p)
	if v.Stock[8329] != 8 || v.Stock[8330] != 12 || v.Racks[1].Loading != 60000 {
		t.Fatal("swap", v.Racks, v.Stock)
	}
	*now += 60
	w.Command(p.ID, wallBid(t, w, p, "unload", 1, ""))
	v = chair(t, w, p)
	if v.Stock[8329] != 12 || v.Stock[8330] != 12 || v.Racks[1].Clip.Units != 0 {
		t.Fatal("unload", v.Racks, v.Stock)
	}
}

func TestFortBallisticProof(t *testing.T) {
	if k, hit := wallContact(axis3{}, axis3{1, 0, 0}, axis3{.5, 1, 0}, axis3{0, -2, 0}, .11); !hit || math.Abs(k-(.5-.11/math.Sqrt(5))) > 1e-9 {
		t.Fatal(k, hit)
	}
	if _, hit := wallContact(axis3{}, axis3{1, 0, 0}, axis3{.5, 1, .2}, axis3{0, -2, 0}, .11); hit {
		t.Fatal("3D")
	}
	for id := 5332; id <= 5345; id++ {
		x := &stead{Item: id, Realm: 1090}
		for a := 5393; a <= 5398; a++ {
			rack := product(a)
			denied := x.model().n("size") == 2 && rack.Role == "picket"
			if (x.wallRestriction(rack) != "") != denied {
				t.Fatal("hull matrix", id, a)
			}
			for b := siegeFirst; b <= siegeLast; b++ {
				n := wallCapacity(rack, product(b))
				if (n > 0) != (product(b).n("family") == rack.n("family")) {
					t.Fatal(a, b)
				}
				if n > 0 {
					full := []int{66, 50, 4, 3, 40, 30}[a-5393]
					if n != full {
						t.Fatal(n, full)
					}
				}
			}
		}
	}
}

func TestFortHandOver(t *testing.T) {
	w, p, q, x, now := wallWorld(t, "wallAccess")
	z := p.grid
	h := &w.hub
	if p.guild() == 0 || x.Corporation != p.guild() {
		t.Fatal("corporate fixture")
	}
	d := newPassDesk(t, w, p)
	if len(d.f.Services[gunneryAccess]) != 0 {
		t.Fatal("default gunnery")
	}
	d.member(pilotKey(q.ID), 1)
	d.grant("dock", 0)
	y := h.Yards[x.ID].clone()
	y.Profile = d.f.ID
	h.publishYard(y)
	if y.gunner(h, q.ID) || !y.gunner(h, p.ID) {
		t.Fatal("management")
	}
	d.grant(gunneryAccess, 0)
	w.Command(q.ID, deckWatch(q))
	ex := chair(t, w, q)
	w.Command(p.ID, deckWatch(p))
	status := z.deckReading(p, *now, w.gateTime())
	if status.Session != 0 || status.Watch != ex.Session || status.Incumbent != q.ID || status.Stock != nil {
		t.Fatal("manager", status)
	}
	reclaim := Command{Op: "gunnery", Mode: "relieve", Ref: x.ID, RunID: status.Watch, Target: status.Incumbent}
	w.Command(p.ID, reclaim)
	if chair(t, w, p).Session == ex.Session {
		t.Fatal("token did not change")
	}
	w.Command(p.ID, wallBid(t, w, p, "release", -1, ""))
	w.Command(q.ID, deckWatch(q))
	current := chair(t, w, q)
	w.Command(p.ID, reclaim)
	if chair(t, w, q).Session != current.Session {
		t.Fatal("replayed relief")
	}
	d.member(pilotKey(q.ID), -1)
	w.Command(q.ID, Command{Op: "gunnery", Mode: "lock", Trade: 1, Target: p.ID, Ref: x.ID, RunID: current.Session})
	if len(z.fireDecks[x.ID].locks) > 0 {
		t.Fatal("revoked session")
	}
	w.Tick(nil)
	if z.fireDecks[x.ID] != nil {
		t.Fatal("chair remained")
	}
}

func TestWallSafety(t *testing.T) {
	w, p, q, x, now := wallWorld(t, "wallGuard")
	z := p.grid
	if z.info.Security < .5 {
		t.Fatal(z.info)
	}
	w.Command(p.ID, deckWatch(p))
	v := chair(t, w, p)
	if v.Racks[1].Block == "" {
		t.Fatal("high security")
	}
	w.Command(p.ID, wallBid(t, w, p, "lock", -1, q.ID))
	steps(w, z.fireDecks[x.ID].contact(q.ID).Left)
	c := wallBid(t, w, p, "repeat", 0, q.ID)
	w.Command(p.ID, c)
	if len(z.wallFlights) > 0 || chair(t, w, p).Racks[0].Clip.Units != 9 {
		t.Fatal("shooting innocent pilot")
	}
	q.Law.Suspect = *now + 10
	w.Command(p.ID, c)
	if len(z.wallFlights) != 1 {
		t.Fatal("legal target", p.notices)
	}
	*now += 11
	w.Tick(nil)
	if !z.wallFlights[0].detached || len(z.fireDecks[x.ID].repeats) != 0 {
		t.Fatal("safety did not interrupt")
	}
}

func TestWallBlindFlight(t *testing.T) {
	w, p, q, x, _ := wallWorld(t, "wall")
	z := p.grid
	w.Command(p.ID, deckWatch(p))
	w.Command(p.ID, wallBid(t, w, p, "lock", -1, q.ID))
	steps(w, z.fireDecks[x.ID].contact(q.ID).Left)
	w.Command(p.ID, wallBid(t, w, p, "once", 1, q.ID))
	z.detachLock(&q.ship)
	before := q.Shield + q.Hull
	for range 1999 {
		z.advanceOrdnance()
	}
	if len(z.wallFlights) != 1 || z.wallFlights[0].life != 200 || !z.wallFlights[0].detached || z.ordnanceWarnings()[0].Mark != "" {
		t.Fatal("drift duration", len(z.wallFlights))
	}
	z.advanceOrdnance()
	if len(z.wallFlights) != 0 || before != q.Shield+q.Hull || w.loadedGrids.Load() != 0 {
		t.Fatal("detonated despite losing address")
	}
}
func TestWallRepeat(t *testing.T) {
	w, p, q, x, now := wallWorld(t, "wall")
	z := p.grid
	w.Command(p.ID, deckWatch(p))
	w.Command(p.ID, wallBid(t, w, p, "lock", -1, q.ID))
	steps(w, z.fireDecks[x.ID].contact(q.ID).Left)
	c := wallBid(t, w, p, "repeat", 0, q.ID)
	results := make(chan struct{}, 12)
	for i := 0; i < cap(results); i++ {
		go func() { w.Command(p.ID, c); results <- struct{}{} }()
	}
	for range cap(results) {
		<-results
	}
	if chair(t, w, p).Racks[0].Clip.Units != 8 || len(z.wallFlights) != 1 {
		t.Fatal("concurrent release")
	}
	for range 9 {
		*now += 3
		z.advanceDecks()
	}
	v := chair(t, w, p)
	if r := v.Racks[0]; r.Clip.Units != 66 || r.Loading != 10000 || v.Stock[8325] != 59 || r.Target != q.ID {
		t.Fatal(r, v.Stock)
	}
	*now += 10
	z.advanceDecks()
	if chair(t, w, p).Racks[0].Clip.Units != 65 || len(z.wallFlights) != 10 {
		t.Fatal("refire")
	}
	z.detachLock(&q.ship)
	if len(z.fireDecks[x.ID].repeats) > 0 {
		t.Fatal("capsule")
	}
}

func TestFortGuardRails(t *testing.T) {
	w, p, q, x, now := wallWorld(t, "wall")
	z, h := p.grid, &w.hub
	w.Command(p.ID, deckWatch(p))
	d := z.fireDecks[x.ID]
	base := &z.posts[x.ID].Entity
	v := chair(t, w, p)
	shoreRange(q, x, float64(v.Spec.Distance)*.001+.001)
	w.Command(p.ID, wallBid(t, w, p, "lock", -1, q.ID))
	if d.contact(q.ID) != nil {
		t.Fatal("one metre out")
	}
	shoreRange(q, x, float64(v.Spec.Distance)*.001-.001)
	w.Command(p.ID, wallBid(t, w, p, "lock", -1, q.ID))
	if d.contact(q.ID) == nil {
		t.Fatal("one metre in", distance(base, &q.ship))
	}
	q.Action = "slip"
	z.advanceDecks()
	if d.contact(q.ID) != nil {
		t.Fatal("warp")
	}
	q.Action = "idle"
	shoreRange(q, x, 11)
	w.Command(p.ID, wallBid(t, w, p, "lock", -1, q.ID))
	steps(w, d.contact(q.ID).Left)
	w.Command(p.ID, wallBid(t, w, p, "repeat", 0, q.ID))
	if len(z.wallFlights) != 1 {
		t.Fatal("no flight")
	}
	f := z.wallFlights[0]
	if n := z.cutOrdnance(f.position.add(axis3{0, 0, 1.001}), 1, [4]float64{4000000}); n != 0 || f.shellHP != 4000000 {
		t.Fatal("outside blast")
	}
	if n := z.cutOrdnance(f.position.add(axis3{0, 0, 1}), 1, [4]float64{999999, 1, 1e6, 1e6}); n != 0 || f.shellHP != 1e6 {
		t.Fatal("partial", n, f.shellHP)
	}
	if n := z.cutOrdnance(f.position, 1, [4]float64{1e6}); n != 1 || len(z.ordnanceWarnings()) > 0 || w.loadedGrids.Load() != 0 {
		t.Fatal("destroyed casing", n)
	}
	y := h.Yards[x.ID].clone()
	y.Parts[0].On = false
	h.publishYard(y)
	*now += 10
	z.advanceDecks()
	if z.fireDecks[x.ID] != nil || len(z.wallFlights) != 0 || z.deckReading(p, *now, w.gateTime()).Reason == "" {
		t.Fatal("no power")
	}
}

func TestWallSplash(t *testing.T) {
	w, p, q, x, now := wallWorld(t, "wall")
	z := p.grid
	w.Command(p.ID, deckWatch(p))
	w.Command(p.ID, wallBid(t, w, p, "lock", -1, q.ID))
	steps(w, z.fireDecks[x.ID].contact(q.ID).Left)
	w.Command(p.ID, wallBid(t, w, p, "once", 1, q.ID))
	if len(z.wallFlights) != 1 {
		t.Fatal("no flight")
	}
	f := z.wallFlights[0]
	f.position = flightCenter(&q.ship)
	// Use independent ship bodies so a bad radial filter can't hide behind a
	// change to the victim's own state. Test the outer hull on the Z axis.
	add := func(id string, d float64, immune bool) *Entity {
		e := &Entity{ID: id, Kind: "pirate", RimM: 100, Immortal: immune, HP: 10000, MaxHP: 10000, X: f.position.x, Y: f.position.y, Z: f.position.z + d}
		z.objects[id] = e
		return e
	}
	inner, edge, out, protected := add("inner", 2, false), add("edge", 20.10, false), add("away", 20.101, false), add("immune", 12, true)
	z.wallImpact(f, &q.ship, *now)
	if inner.HP == 10000 || edge.HP != inner.HP || out.HP != 10000 || protected.HP != 10000 {
		t.Fatal(inner.HP, edge.HP, out.HP, protected.HP)
	}
}

func TestWallStampBounds(t *testing.T) {
	r := hardpoint{Item: 5395, Clip: wallMagazine{Charge: 8329, Units: 4, Stamp: 2}}
	if !r.magazineOK() {
		t.Fatal("valid")
	}
	for _, m := range []wallMagazine{{Stamp: 1, Units: 3}, {Stamp: 1, Charge: 8324}, {Units: 5, Charge: 8329, Stamp: 1}, {Stamp: -1}, {Charge: 8329, Stamp: 1, Cycle: -1}} {
		r.Clip = m
		if r.magazineOK() {
			t.Fatal(m)
		}
	}
	w, p, q, x, _ := wallWorld(t, "wall")
	w.Command(p.ID, deckWatch(p))
	c := wallBid(t, w, p, "unload", 0, "")
	z := p.grid
	for _, field := range []string{"slot", "item", "price", "charge", "value", "session", "owner"} {
		stale := c
		who := p.ID
		switch field {
		case "slot":
			stale.Slot = 255
		case "item":
			stale.Item++
		case "price":
			stale.Price++
		case "charge":
			stale.Charge++
		case "value":
			stale.Value++
		case "session":
			stale.RunID++
		case "owner":
			who = q.ID
		}
		w.Command(who, stale)
		if chair(t, w, p).Racks[0].Clip.Units != 9 || z.fireDecks[x.ID].edits != 1 {
			t.Fatal(field)
		}
	}
	w.Command(p.ID, c)
	if chair(t, w, p).Stock[8325] != 134 {
		t.Fatal("debit")
	}
	w.Command(p.ID, c)
	if chair(t, w, p).Stock[8325] != 134 {
		t.Fatal("replay")
	}
}
