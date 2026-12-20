package sim

import (
	"encoding/json"
	"math"
	"testing"
	"time"
)

func arcPair(t *testing.T, w *World, ids []string, stage string) (*pilot, *pilot, *stead) {
	t.Helper()
	mode := "wall"
	if stage == "arcCivil" {
		mode = "pierDuty"
	}
	if stage == "arcLaw" {
		mode = "wallGuard"
	}
	p, b, post := dockPair(t, w, ids, mode)
	x := post.clone()
	x.Title = "归潮堡 · 天弧阵列"
	x.Parts = x.Parts[:1]
	x.Parts = append(x.Parts,
		hardpoint{Item: arcUnit, On: stage != "arcLaw"},
		hardpoint{Item: 5385, On: stage != "arcLaw"},
		hardpoint{Item: 5372, On: true},
		hardpoint{Item: 5389, On: true})
	if stage != "arcBasic" {
		x.Parts = append(x.Parts, hardpoint{Item: 5468, On: true})
	}
	if stage != "arcLaw" {
		x.Parts[2].Clip = wallMagazine{Charge: flakID, Units: 1000, Stamp: x.Rev + 1}
	}
	if _, why := x.calculate(); why != "" {
		t.Fatal(why)
	}
	w.hub.publishYard(x)
	if stage == "arcChain" {
		for i := 1; i <= 4; i++ {
			arcDrift(t, b, 156, axis3{14 * float64(i), float64(i%2) * 4, -float64(i%2) * 3})
		}
	}
	return p, b, x
}
func arcDrift(t *testing.T, p *pilot, k int, offset axis3) *Entity {
	t.Helper()
	z := p.grid
	h := &z.world.hub
	if h.Adrift == nil {
		h.Adrift = make(map[int64]*adriftHull)
	}
	ship := codex.Hulls[k]
	n := h.next()
	at := flightCenter(&p.ship).add(offset)
	e := Entity{ID: emptyShipID(n), Principal: p.ID, Name: ship.Name + " · 待接管", Kind: "vacant", Class: k, HP: ship.Armor, MaxHP: ship.Armor, Shield: ship.Shield, RimM: (ship.RadiusMM + 999) / 1000, X: at.x, Y: at.y, Z: at.z}
	a := &adriftHull{Serial: n, Frame: retainedHull{Hull: k, Serial: 1}, System: p.sector, Orbit: z.info.Orbit, Stamp: z.world.gateTime(), Body: e, Charge: 100}
	if !a.valid(n, h.names) {
		t.Fatal("drifting hull", n)
	}
	h.Adrift[n] = a
	z.attachVacant(a)
	return &a.Body
}
func arcWorld(t *testing.T, stage string) (*World, *pilot, *pilot, *stead) {
	t.Helper()
	w := New()
	*justiceClock(w) = time.Now().Unix()
	p, b, x := arcPair(t, w, []string{"controller", "sailor"}, stage)
	w.Command(p.ID, deckWatch(p))
	return w, p, b, x
}
func arcAcquire(t *testing.T, w *World, p, b *pilot, x *stead) {
	t.Helper()
	w.Command(p.ID, wallBid(t, w, p, "lock", -1, b.ID))
	contact := p.grid.fireDecks[x.ID].contact(b.ID)
	if contact == nil || contact.Left <= 0 {
		t.Fatal("lock", contact, p.notices)
	}
	w.Command(p.ID, wallBid(t, w, p, "ignite", 0, b.ID))
	if len(p.grid.arcs) > 0 {
		t.Fatal("instant")
	}
	steps(w, contact.Left)
}
func TestArcDischarge(t *testing.T) {
	w, p, b, x := arcWorld(t, "arcChain")
	z := p.grid
	v := chair(t, w, p)
	if v.Spec.ArcStudy != 5 || v.Spec.ArcCount != 10 || v.Spec.ArcRig != 5468 || math.Abs(v.Spec.ArcRetain-.91) > 1e-8 || v.Spec.Locks != 14 || v.Spec.Resolution != 140 || v.Spec.Distance != 542800 || v.Racks[0].Cost != 160000 || v.Racks[0].Delay != 540000 || v.Racks[0].Volley != 4000000 || v.Racks[1].Cost != 940 || v.Racks[1].Radius != z.posts[x.ID].RimM+24600 {
		t.Fatal(v.Spec, v.Racks)
	}
	arcAcquire(t, w, p, b, x)
	for _, k := range []string{"repeat", "once", "scatter"} {
		w.Command(p.ID, wallBid(t, w, p, k, 0, b.ID))
	}
	w.Command(p.ID, wallBid(t, w, p, "ignite", 1, b.ID))
	if len(z.arcs) != 0 || chair(t, w, p).Spec.Energy != v.Spec.Energy {
		t.Fatal("wrong mode")
	}
	bid := wallBid(t, w, p, "ignite", 0, b.ID)
	w.Command(p.ID, bid)
	w.Command(p.ID, bid)
	if len(z.arcs) != 1 || chair(t, w, p).Spec.Energy != v.Spec.Energy-160000 || !z.ballistic.Load() {
		t.Fatal("payment", chair(t, w, p).Spec, p.notices)
	}
	if a := z.ordnanceWarnings(); len(a) != 1 || a[0].Shape != "fortArc" || a[0].Mark != b.ID || a[0].FuseMS != 13750 || a[0].Remain != 69 || a[0].Radius != 20000 || len(a[0].Arc) != 5 || a[0].Arc[0] != b.ID {
		t.Fatal(a)
	}
	before := b.Shield + b.Hull
	w.Command(p.ID, wallBid(t, w, p, "release", -1, ""))
	steps(w, 68)
	if b.Hull+b.Shield != before || len(z.arcs) != 1 || z.arcs[0].left != 150 {
		t.Fatal("early", z.arcs, b.Hull, b.Shield, p.notices)
	}
	w.Tick(nil)
	if b.Shield+b.Hull >= before || !b.inCapsule() || len(z.arcs) != 0 || len(z.vacant) != 0 || z.ballistic.Load() {
		t.Fatal(b.Hull, b.Shield, b.inCapsule(), len(z.arcs), len(z.vacant), p.notices)
	}
	n := 0
	var last [3]int32
	for _, e := range z.effects {
		s := e.Burst
		if s == nil || s.Shape != "arcHit" {
			continue
		}
		if s.Delay != n || n > 0 && s.From != last || n == 0 && s.Mark != b.ID {
			t.Fatal(n, s)
		}
		last = s.To
		n++
	}
	records := w.hub.Losses[b.ID]
	if len(records) != 5 {
		t.Fatal("losses", len(records))
	}
	for _, r := range records {
		if len(r.Sources) == 0 || r.Sources[0].Pilot != p.ID || r.Sources[0].Kind != "habitat" || r.Sources[0].Name != x.Title {
			t.Fatal("liability", r.Sources)
		}
	}
	_, image := w.Checkpoint()
	if err := New().Restore(image, w.hub.names); err != nil {
		t.Fatal(err)
	}
	if n != 5 {
		t.Fatal("strike count", n)
	}
	w.Command(p.ID, deckWatch(p))
	if chair(t, w, p).Racks[0].Next <= 0 {
		t.Fatal("seat switch bypass")
	}
}
func TestArcBoundary(t *testing.T) {
	_, p, b, _ := arcWorld(t, "arcBasic")
	z := p.grid
	same := arcDrift(t, b, 156, axis3{})
	same.Z = b.ship.Z + 20 + same.rim() + b.ship.rim()
	near := arcDrift(t, b, 156, axis3{6, 0, 0})
	now := z.world.now()
	first := z.arcPath(&b.ship, 2, now)
	if len(first) != 2 || first[1].target != near {
		t.Fatal("closer tie", first)
	}
	near.Immortal = true
	if a := z.arcPath(&b.ship, 2, now); len(a) != 2 || a[1].target != same {
		t.Fatal("boundary", a)
	}
	same.Z += .00001
	if a := z.arcPath(&b.ship, 10, now); len(a) != 1 {
		t.Fatal("past boundary", a)
	}
	heavy := 156
	for i, h := range codex.Hulls {
		if capital(i) && h.Drive.Mass > codex.Hulls[heavy].Drive.Mass {
			heavy = i
		}
	}
	titan := arcDrift(t, b, heavy, axis3{-17, 0, 0})
	near.Immortal = false
	if a := z.arcPath(&b.ship, 2, now); heavy == 156 || len(a) != 2 || a[1].target != titan {
		t.Fatal("mass", a)
	}
}
func TestArcGuards(t *testing.T) {
	for _, stage := range []string{"arcLaw", "arcCivil", "arcBasic", "arcOut", "arcDock", "arcVeil", "arcMoor", "arcWarp"} {
		t.Run(stage, func(t *testing.T) {
			w, p, b, x := arcWorld(t, stage)
			z := p.grid
			v := chair(t, w, p)
			if stage == "arcLaw" {
				if v.Racks[0].Block == "" || x.wallRestriction(product(arcUnit)) == "" {
					t.Fatal("security")
				}
				return
			}
			arcAcquire(t, w, p, b, x)
			w.Command(p.ID, wallBid(t, w, p, "ignite", 0, b.ID))
			if stage == "arcCivil" {
				if len(z.arcs) > 0 || chair(t, w, p).Spec.Energy != v.Spec.Energy {
					t.Fatal("subcapital")
				}
				return
			}
			if len(z.arcs) != 1 {
				t.Fatal("no start", p.notices)
			}
			switch stage {
			case "arcBasic":
				if v.Spec.ArcCount != 5 || v.Spec.ArcRetain != .85 {
					t.Fatal("base rig")
				}
				z.detachLock(&b.ship)
			case "arcOut":
				shoreRange(b, x, 600)
			case "arcVeil":
				b.Optics.Device = 1
			case "arcMoor":
				b.Tether.Active = true
			case "arcWarp":
				b.Action = "slip"
			case "arcDock":
				b.Docked = true
			}
			z.advanceArcs()
			if len(z.arcs) != 0 || chair(t, w, p).Racks[0].Next <= 0 || chair(t, w, p).Spec.Energy != v.Spec.Energy-160000 {
				t.Fatal("unsafe loss", p.notices)
			}
		})
	}
}
func TestArcPersistence(t *testing.T) {
	w, p, b, x := arcWorld(t, "arcChain")
	arcAcquire(t, w, p, b, x)
	w.Command(p.ID, wallBid(t, w, p, "ignite", 0, b.ID))
	_, shared := w.Checkpoint()
	var l ledger
	if err := json.Unmarshal(shared, &l); err != nil || l.FireEdition != fireEdition {
		t.Fatal(err, l.FireEdition)
	}
	v := l.Yards[x.ID]
	old, modern := v.layersAt(0), v.hullLayers()
	if old[2] <= modern[2] || v.Parts[1].Clip.Cycle <= w.gateTime() {
		t.Fatal("legacy", old, modern)
	}
	l.FireEdition = 0
	v.Wounds[2] = old[2] - 1
	data, _ := json.Marshal(l)
	q := New()
	if err := q.Restore(data, w.hub.names); err != nil {
		t.Fatal(err)
	}
	a := q.hub.Yards[x.ID]
	if a.Wounds[2] != modern[2]-1 || a.Parts[1].Clip != v.Parts[1].Clip || q.hub.FireEdition != fireEdition {
		t.Fatal("migration", a.Wounds, v.Wounds)
	}
	v.Wounds[2] = old[2] + 1
	data, _ = json.Marshal(l)
	if err := New().Restore(data, w.hub.names); err == nil {
		t.Fatal("invalid old damage")
	}
	l.FireEdition = fireEdition + 1
	data, _ = json.Marshal(l)
	if err := New().Restore(data, w.hub.names); err == nil {
		t.Fatal("future edition")
	}
}

func TestArcSkillAndEnvelope(t *testing.T) {
	w, p, b, x := arcWorld(t, "arcChain")
	z := p.grid
	accepted := 0
	for i, h := range codex.Hulls {
		e := Entity{Kind: "vacant", Class: i}
		if z.arcMass(&e) > 0 {
			accepted++
			if h.Freighter || h.Capital == 0 {
				t.Fatal(i, h.Name)
			}
		} else if h.Capital > 0 {
			t.Fatal("skipped", i)
		}
	}
	if accepted != 48 {
		t.Fatal(accepted)
	}
	y := x.clone()
	y.Parts[len(y.Parts)-1].Item = 5485
	for k := 0; k <= 5; k++ {
		p.Institute.Points[arcCourse] = courseThreshold(arcCourse, k)
		v := y.wallParameters(p, w.now())
		if v.ArcCount != 8 || v.Locks != 11 || v.Resolution != 110 || v.Distance != 515200 || math.Abs(v.ArcRetain-.874) > 1e-9 ||
			v.cost(product(arcUnit)) != 160000 || v.cycle(product(arcUnit)) != 600000-k*12000 ||
			v.cost(product(5385)) != 1037 || v.flakRange(product(5385)) != 21000 {
			t.Fatal(k, v)
		}
	}
	y.Realm = 0
	for geo.Stars[y.Realm].Security < .5 {
		y.Realm++
	}
	high := y.wallParameters(p, w.now())
	if high.Resolution != 100 || high.Distance != 506000 || high.ArcCount != 8 || high.Locks != 11 || math.Abs(high.ArcRetain-.87) > 1e-9 {
		t.Fatal(high)
	}
	// Recheck after moving contact. A newly moved mass must never be hit
	// solely because it appeared on the confirmation sheet.
	arcAcquire(t, w, p, b, x)
	if t0 := chair(t, w, p); len(t0.Contacts[0].Arc) != 5 {
		t.Fatal(t0.Contacts[0])
	}
	w.Command(p.ID, wallBid(t, w, p, "ignite", 0, b.ID))
	for _, v := range z.vacant {
		v.Body.X += 52
	}
	if len(z.arcs) != 1 || len(z.ordnanceWarnings()[0].Arc) != 1 {
		t.Fatal("static forecast")
	}
	steps(w, 69)
	if !b.inCapsule() || len(z.vacant) != 4 {
		t.Fatal("impact selection changed", len(z.vacant))
	}
}
func TestArcRigFlakPayment(t *testing.T) {
	w, p, b, x := arcWorld(t, "arcBasic")
	y := x.clone()
	y.Parts = append(y.Parts, hardpoint{Item: 5468, On: true})
	w.hub.publishYard(y)
	shoreRange(b, y, 24.6)
	h := b.Shield + b.Hull
	v := chair(t, w, p)
	if v.Racks[1].Extent != 24600 {
		t.Fatal("range", v.Racks[1])
	}
	w.Command(p.ID, wallBid(t, w, p, "scatter", 1, ""))
	if b.Shield+b.Hull >= h || v.Spec.Energy-chair(t, w, p).Spec.Energy != 940 {
		t.Fatal(b.Shield, b.Hull, p.notices)
	}
}
