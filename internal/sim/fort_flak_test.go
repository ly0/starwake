package sim

import (
	"encoding/json"
	"math"
	"strings"
	"testing"
	"time"
)

func gunRingPair(t *testing.T, w *World, ids []string, stage string) (*pilot, *pilot, *stead) {
	t.Helper()
	base := "wall"
	if stage == "flakSafe" {
		base = "wallGuard"
	}
	p, b, post := dockPair(t, w, ids, base)
	x := post.clone()
	x.Title = "归潮堡 · 环卫甲板"
	x.Policy = "private"
	x.Parts = x.Parts[:1]
	x.Parts = append(x.Parts,
		hardpoint{Item: 5385, On: stage != "flakSafe"},
		hardpoint{Item: 5377, On: true},
		hardpoint{Item: 5376, On: true},
		hardpoint{Item: 5393, On: true, Clip: wallMagazine{Charge: 8325, Units: 9, Stamp: x.Rev + 1}},
		hardpoint{Item: 5374, On: true},
		hardpoint{Item: 5381, On: true},
		hardpoint{Item: 5372, On: true},
		hardpoint{Item: 5389, On: true})
	if stage != "flakStore" && stage != "flakSafe" {
		x.Parts[1].Clip = wallMagazine{Charge: flakID, Units: 1000, Stamp: x.Rev + 1}
	}
	x.Locker.add(flakID, 2300)
	if _, why := x.calculate(); why != "" {
		t.Fatal("exchange", why)
	}
	if stage == "flakDry" || stage == "flakHalf" {
		x.Bank = x.readStationCell(w.gateTime())
		x.Bank.Charge = 500
		if stage == "flakHalf" {
			x.Bank.Charge = 165625
		}
	}
	w.hub.publishYard(x)
	shoreRange(b, x, 2.7)
	b.castLoose()
	return p, b, x
}
func gunRing(t *testing.T, stage string) (*World, *pilot, *pilot, *stead, *int64) {
	w := New()
	now := justiceClock(w)
	*now = time.Now().Unix()
	p, b, x := gunRingPair(t, w, []string{"ring", "ship"}, stage)
	w.Command(p.ID, deckWatch(p))
	return w, p, b, x, now
}
func TestFlakBoundary(t *testing.T) {
	w, p, q, x, now := gunRing(t, "flak")
	z := p.grid
	base := &z.posts[x.ID].Entity
	v := chair(t, w, p)
	f := v.Racks[0]
	if f.Capacity != 1000 || f.Radius != base.RimM+3000 || f.Rounds != 5 || f.Volley != 1250 || f.Cost != 1620 || f.Exposed < 1 || f.Delay != 12000 || v.Stock[flakID] != 2300 || v.Spec.Energy != 662500 || v.Spec.Engineering != 5 || v.Spec.Refill != 6336000 || v.Racks[1].Delay != 30000 || v.Racks[1].Cost != 5400 || v.Racks[2].Cost != 900 {
		t.Fatal(f, v.Spec, v.Racks, v.Stock)
	}
	h := q.Hull + q.Shield
	shoreRange(q, x, 3.00001)
	w.Command(p.ID, wallBid(t, w, p, "scatter", 0, q.ID))
	w.Command(p.ID, wallBid(t, w, p, "repeat", 0, q.ID))
	w.Command(p.ID, wallBid(t, w, p, "scatter", 1, ""))
	if chair(t, w, p).Sequence != 1 {
		t.Fatal("unsafe fallback")
	}
	w.Command(p.ID, wallBid(t, w, p, "scatter", 0, ""))
	if q.Hull+q.Shield != h || chair(t, w, p).Spec.Energy != 662500-1620 {
		t.Fatal("outside", h, q.Hull, q.Shield, p.notices)
	}
	*now += 12
	shoreRange(q, x, 3)
	c := wallBid(t, w, p, "scatter", 0, "")
	w.Command(p.ID, c)
	w.Command(p.ID, c)
	if q.Hull+q.Shield >= h || q.PendingTrace != *now+900 || p.Law.Weapons <= *now || chair(t, w, p).Racks[0].Clip.Units != 600 || len(z.wallPulses) != 0 {
		t.Fatal("boundary", h, q.Hull, q.Shield, p.notices)
	}
	if b := z.effects[len(z.effects)-1].Burst; b == nil || b.Weapon != 5385 || b.Shape != "flak" || b.Radius != base.RimM+3000 || b.From != millimetres(flightCenter(base)) {
		t.Fatal("pulse", b)
	}
	w.Command(p.ID, wallBid(t, w, p, "release", -1, ""))
	w.Command(p.ID, deckWatch(p))
	if r := chair(t, w, p).Racks[0]; r.Next != 12000 || r.Clip.Units != 600 {
		t.Fatal("reclaim", r)
	}
	w.Command(p.ID, wallBid(t, w, p, "scatter", 0, ""))
	if chair(t, w, p).Racks[0].Clip.Units != 600 {
		t.Fatal("early repeat")
	}
}
func TestFlakStorageAndRecovery(t *testing.T) {
	w, p, q, x, clock := gunRing(t, "flakStore")
	shoreRange(q, x, 15)
	load := wallBid(t, w, p, "load", 0, "")
	load.Origin = 8325
	w.Command(p.ID, load)
	if chair(t, w, p).Sequence != 1 {
		t.Fatal("allowed attack missile")
	}
	load.Origin = flakID
	w.Command(p.ID, load)
	v := chair(t, w, p)
	if v.Racks[0].Loading != 180000 || v.Stock[flakID] != 1300 || v.Racks[0].Clip.Units != 1000 {
		t.Fatal("load", v.Racks, v.Stock, p.notices)
	}
	*clock += 179
	w.Command(p.ID, wallBid(t, w, p, "scatter", 0, ""))
	if chair(t, w, p).Racks[0].Loading != 1000 || chair(t, w, p).Racks[0].Clip.Units != 1000 {
		t.Fatal("fired during load")
	}
	*clock++
	w.Command(p.ID, wallBid(t, w, p, "scatterRepeat", 0, ""))
	for i := 1; i <= 5; i++ {
		*clock += 12
		w.Tick(nil)
		v = chair(t, w, p)
		r := v.Racks[0]
		if r.Target != postID(x.ID) || i < 5 && r.Clip.Units != 1000-(i+1)*200 || i == 5 && (r.Loading != 180000 || v.Stock[flakID] != 300 || r.Clip.Units != 1000) {
			t.Fatal("repeat", i, r, p.notices)
		}
	}
	sample := w.hub.Yards[x.ID].Bank
	if !w.hub.Yards[x.ID].validStationCell() || v.Spec.Energy >= v.Spec.Capacity || v.Spec.Flow <= 0 {
		t.Fatal("meter", v.Spec)
	}
	w = checkpointPress(t, w, clock)
	p = w.registry[p.ID]
	*clock += 73
	w.Tick(nil)
	w.Command(p.ID, deckWatch(p))
	v = chair(t, w, p)
	if v.Racks[0].Loading != 107000 || v.Racks[0].Target != "" || v.Spec.Energy != int(sample.at(*clock*1000).Charge) {
		t.Fatal("reload persistence", v.Racks, v.Spec)
	}
}
func TestHarborPowerCurve(t *testing.T) {
	for id := 5332; id <= 5345; id++ {
		x := &stead{Item: id, Realm: 1090}
		b := x.readStationCell(1000)
		if b.Capacity < 100000 || b.Period < 3600000 || b.Charge != float64(b.Capacity) || b.flow() != 0 {
			t.Fatal(id, b)
		}
		b.Charge *= .25
		peak := 2500 * float64(b.Capacity) / float64(b.Period)
		if math.Abs(b.flow()-peak) > 1e-10 || math.Abs(b.at(7000).at(14000).Charge-b.at(14000).Charge) > 1e-6 {
			t.Fatal("time composition", b)
		}
		x.Bank = b
		at := b.at(19000)
		x.Parts = []hardpoint{{Item: 5374, On: true}, {Item: 5375, On: true}, {Item: 5381, On: true}, {Item: 5382, On: true}}
		x.refitStationCell(at)
		if x.Bank.Charge != at.Charge || x.Bank.Capacity != b.Capacity+112500 || x.Bank.Period != b.Period*792/1000 || !x.validStationCell() {
			t.Fatal("refit created charge", x.Bank, b)
		}
		x.Parts = nil
		x.refitStationCell(x.Bank)
		if x.Bank != at || !x.validStationCell() {
			t.Fatal("detach", x.Bank, at)
		}
		x.Bank.Charge = math.NaN()
		if x.validStationCell() {
			t.Fatal("bad save")
		}
		for _, k := range []int{5385, 5386} {
			a := product(k)
			if (x.wallRestriction(a) != "") != (x.model().n("size") == 2) || wallCapacity(a, product(flakID)) != a.n("storage") || wallCapacity(a, product(8324)) != 0 {
				t.Fatal("family", id, k)
			}
		}
	}
}
func TestFlakInsufficientAndSafety(t *testing.T) {
	w, p, q, x, _ := gunRing(t, "flakDry")
	base := w.hub.Yards[x.ID]
	w.Command(p.ID, wallBid(t, w, p, "scatterRepeat", 0, ""))
	if w.hub.Yards[x.ID] != base || chair(t, w, p).Sequence != 1 {
		t.Fatal("dry consumed")
	}
	n := base.clone()
	n.Bank = stationCell{}
	n.Parts[1].Clip.Units = 199
	w.hub.publishYard(n)
	w.Command(p.ID, wallBid(t, w, p, "scatter", 0, ""))
	if w.hub.Yards[x.ID] != n {
		t.Fatal("partial round")
	}
	n = n.clone()
	n.Parts[1].Clip.Units = 200
	w.hub.publishYard(n)
	q.Tether.Active = true
	h := q.Hull + q.Shield
	w.Command(p.ID, wallBid(t, w, p, "scatter", 0, ""))
	if q.Hull+q.Shield != h || chair(t, w, p).Racks[0].Clip.Units != 0 {
		t.Fatal("tether")
	}
	w, p, _, x, _ = gunRing(t, "flakSafe")
	if x.wallRestriction(product(5386)) == "" || !strings.Contains(chair(t, w, p).Racks[0].Block, "高安") {
		t.Fatal("high security")
	}
}
func TestGantryNeutral(t *testing.T) {
	w, p, q, x, now := gunRing(t, "flak")
	z := p.grid
	if !z.activeBus(&q.ship) {
		t.Fatal("no ship power")
	}
	for k := 5376; k <= 5380; k++ {
		a := product(k)
		for i, want := range []float64{1, .5, .0625, 0} {
			reach := a.Stats["reach"] + float64(i)*a.Stats["lossM"]
			if neutralFraction(a, reach, 15000) != want {
				t.Fatal("falloff", k, i)
			}
			if a.n("filterM") > 0 && neutralFraction(a, reach, 7500) != want*.5 {
				t.Fatal("resolution", k, i)
			}
		}
	}
	w.Command(p.ID, wallBid(t, w, p, "once", 1, q.ID))
	if chair(t, w, p).Sequence != 1 {
		t.Fatal("no lock")
	}
	w.Command(p.ID, wallBid(t, w, p, "lock", -1, q.ID))
	steps(w, z.fireDecks[x.ID].contact(q.ID).Left)
	q.Energy = 100
	q.remainderGJ = 0
	a := product(5377)
	amt := int(math.Round(neutralFraction(a, 2700, z.signature(&q.ship)) * a.Stats["neutralGJ"]))
	w.Command(p.ID, wallBid(t, w, p, "repeat", 1, q.ID))
	v := chair(t, w, p)
	if math.Abs(float64(q.Energy)+q.remainderGJ-(100-q.systemGJ(amt))) > 1e-8 || v.Racks[1].Next != 30000 || v.Spec.Energy != 662500-5400 || v.Racks[1].Target != q.ID || v.Racks[1].Clip.Charge != 0 {
		t.Fatal("neut", q.Energy, q.remainderGJ, amt, v.Racks, v.Spec, p.notices)
	}
	*now += 30
	w.Tick(nil)
	if chair(t, w, p).Racks[1].Next != 30000 || q.Energy > 80 {
		t.Fatal("no repeat", q.Energy, p.notices)
	}
	q.Energy = 1
	q.remainderGJ = 0
	w.Command(p.ID, wallBid(t, w, p, "once", 2, q.ID))
	if q.Energy != 0 || z.effects[len(z.effects)-1].Amount != 600 {
		t.Fatal("overdraw", q.Energy, z.effects[len(z.effects)-1])
	}
	shoreRange(q, x, 420)
	*now += 30
	w.Tick(nil)
	if chair(t, w, p).Racks[1].Target == "" {
		t.Fatal("unexpected drop")
	}
	shoreRange(q, x, 470)
	*now += 30
	w.Tick(nil)
	if chair(t, w, p).Racks[1].Target != "" {
		t.Fatal("missed drop")
	}
	if !w.hub.Yards[x.ID].validStationCell() {
		t.Fatal("invalid cell")
	}
	w = checkpointPress(t, w, now)
	if w.hub.Yards[x.ID].Parts[2].Clip.Cycle == 0 {
		t.Fatal("lost cooldown")
	}
}
func TestFlakSilent(t *testing.T) {
	w, p, q, _, _ := gunRing(t, "flak")
	z := p.grid
	q.Optics.Device = 1
	if !q.masked() {
		t.Fatal("cloak")
	}
	h := q.Hull + q.Shield
	seq := z.sequence
	w.Command(p.ID, wallBid(t, w, p, "scatter", 0, ""))
	if q.Hull+q.Shield >= h || !q.masked() {
		t.Fatal("area did not penetrate cloak", p.notices)
	}
	for _, fx := range z.effects {
		if fx.Seq > seq && fx.Victim == q.ID {
			t.Fatal("position leak")
		}
	}
	v, _ := json.Marshal(chair(t, w, p))
	if strings.Contains(string(v), q.ID) {
		t.Fatal("radar leak", string(v))
	}
	if p.battle != nil {
		b, _ := json.Marshal(p.battle)
		if strings.Contains(string(b), q.ID) {
			t.Fatal("journal leak", string(b))
		}
	}
}
func TestGantryAuxiliary(t *testing.T) {
	w, p, _, _, now := gunRing(t, "flak")
	z := p.grid
	e := &Entity{Kind: "raider", ID: "test", Name: "袭击舰", HP: 200, MaxHP: 200}
	base := &z.posts[p.Citadel].Entity
	if !z.activeBus(e) || !z.energize(e, 3) {
		t.Fatal("npc")
	}
	z.neutralize(base, p, product(5376), e, 1800, *now)
	if z.energize(e, 2) || e.aux.Charge != 0 {
		t.Fatal("fired on empty", e.aux)
	}
	w.frame += 300
	if !z.energize(e, 2) || e.aux.Charge <= 0 {
		t.Fatal("never recovered", e.aux)
	}
	if z.activeBus(&Entity{Kind: "vacant"}) {
		t.Fatal("abandoned ship")
	}
}
