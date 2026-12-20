package sim

import (
	"bytes"
	"encoding/json"
	"math"
	"slices"
	"testing"
	"time"
)

func signalPair(t *testing.T, w *World, ids []string, stage string) (*pilot, *pilot, *stead) {
	t.Helper()
	mode := "wall"
	if stage == "signalGuard" {
		mode = "wallGuard"
	}
	p, b, x := dockPair(t, w, ids, mode)
	y := x.clone()
	y.Title = "泊星湾 · 观测穹台"
	y.Parts = y.Parts[:1]
	units := []int{5360, 5356, 5358}
	switch stage {
	case "signalReach":
		units = []int{5350, 5351, 5352}
		shoreRange(b, y, 270)
	case "signalFocus":
		units = []int{5352, 5351, 5350}
	case "signalMixed":
		units = []int{5362, 5357, 5359}
	}
	for _, n := range units {
		y.Parts = append(y.Parts, hardpoint{Item: n, On: true})
	}
	for n := 8335; n <= 8339; n++ {
		y.Locker.add(n, 3)
	}
	if _, why := y.calculate(); why != "" {
		t.Fatal(why)
	}
	w.hub.publishYard(y)
	return p, b, y
}
func signalWorld(t *testing.T, stage string) (*World, *pilot, *pilot, *stead, *int64) {
	t.Helper()
	w := New()
	clock := justiceClock(w)
	*clock = time.Now().Unix()
	p, b, x := signalPair(t, w, []string{"controller", "sailor"}, stage)
	w.Command(p.ID, deckWatch(p))
	w.Command(p.ID, wallBid(t, w, p, "lock", -1, b.ID))
	fix := p.grid.fireDecks[x.ID].contact(b.ID)
	if fix == nil || fix.Left <= 0 {
		t.Fatal("lock", p.notices)
	}
	w.Command(p.ID, wallBid(t, w, p, "once", 0, b.ID))
	if len(p.grid.projections) > 0 {
		t.Fatal("premature activation")
	}
	steps(w, fix.Left)
	if t0 := p.grid.fireDecks[x.ID].contact(b.ID); t0 == nil || t0.Left != 0 {
		t.Fatal("no lock", t0)
	}
	return w, p, b, x, clock
}
func TestHarborSignalsInventory(t *testing.T) {
	if len(harbors.Sensors) != 206 || product(8340).n("course") != signalCourse || harbors.Courses[signalCourse].Item != 8340 {
		t.Fatal("catalogue")
	}
	for _, pair := range harbors.Sensors {
		if pair[0] < 1 || pair[0] > 4 || pair[1] < 1 {
			t.Fatal(pair)
		}
	}
	for i := 5350; i <= 5362; i++ {
		a := product(i)
		if !wallRack(a) || a.Slot != 2 || wallCount(a) != 0 || a.n("drawGJ") <= 0 || a.n("cycleMS") <= 0 {
			t.Fatal(a)
		}
		for n := 8335; n <= 8339; n++ {
			fits := (a.Role == "interdict" && n == 8339) || (a.Role == "jammer" && n != 8339)
			if (wallCapacity(a, product(n)) == 1) != fits {
				t.Fatal(i, n)
			}
			h := hardpoint{Item: i, On: true, Clip: wallMagazine{Charge: n, Units: 1, Stamp: 1}}
			if h.magazineOK() != fits {
				t.Fatal(i, n, "custody")
			}
			for _, q := range []int{0, 2} {
				h.Clip.Units = q
				if h.magazineOK() {
					t.Fatal(i, n, q)
				}
			}
		}
		for l := 0; l <= 5; l++ {
			v := wallSpec{Electronic: l, Engineering: 5, Period: .23}
			level := l
			if i < 5356 {
				level = 0
			}
			if v.cost(a) != int(math.Ceil(a.Stats["drawGJ"]*float64(100-3*level)/100)) || v.cycle(a) != a.n("cycleMS")+a.n("recastMS") {
				t.Fatal(i, l)
			}
		}
	}
}
func TestHarborSignalsScram(t *testing.T) {
	w, p, b, x, now := signalWorld(t, "signalRack")
	z := p.grid
	if v := chair(t, w, p); v.Spec.Electronic != 5 || len(v.Racks) != 3 || v.Racks[1].Cost != 4080 || v.Racks[1].Delay != 90000 || v.Stock[8339] != 3 {
		t.Fatal(v.Spec, v.Racks, v.Stock)
	}
	c := wallBid(t, w, p, "load", 1, "")
	c.Origin = 8338
	w.Command(p.ID, c)
	if w.hub.Yards[x.ID].Locker[8338] != 3 {
		t.Fatal("wrong family")
	}
	c = wallBid(t, w, p, "load", 1, "")
	c.Origin = 8339
	w.Command(p.ID, c)
	if y := w.hub.Yards[x.ID]; y.Locker[8339] != 2 || y.Parts[2].Clip.Units != 1 {
		t.Fatal("script", p.notices)
	}
	w.Command(p.ID, wallBid(t, w, p, "once", 1, b.ID))
	if len(z.projections) != 0 {
		t.Fatal("reload")
	}
	*now++
	shoreRange(b, x, 90.002)
	w.Command(p.ID, wallBid(t, w, p, "once", 1, b.ID))
	if len(z.projections) != 0 {
		t.Fatal("outside")
	}
	shoreRange(b, x, 90)
	w.Command(p.ID, wallBid(t, w, p, "repeat", 1, b.ID))
	w.Command(p.ID, wallBid(t, w, p, "once", 2, b.ID))
	steps(w, 1)
	if len(z.projections) != 2 || !b.foldHeld() || !b.scrambled() || b.field.points != 100 || b.field.web != .25 || p.Law.Weapons <= *now {
		t.Fatal("links", z.projections, b.field, p.notices)
	}
	if r := chair(t, w, p).Racks[1]; r.Beam == nil || r.Target != b.ID || r.Beam.Target != b.ID || r.Beam.Role != "shackle" || r.Beam.LeftMS != 30000 || r.Clip.Units != 1 {
		t.Fatal(r)
	}
	w.Command(p.ID, wallBid(t, w, p, "unload", 1, ""))
	if w.hub.Yards[x.ID].Locker[8339] != 2 {
		t.Fatal("stolen script")
	}
	_, fields := z.activeFields()
	if !slices.ContainsFunc(fields, func(f hullField) bool { return f.Kind == "shackle" && f.Target == b.ID && f.Ship == z.posts[x.ID].ID }) {
		t.Fatal(fields)
	}
	*now += 30
	steps(w, 1)
	if b.foldHeld() || b.scrambled() || len(z.projections) != 0 || chair(t, w, p).Racks[1].Next != 60000 {
		t.Fatal("recast")
	}
	shoreRange(b, x, 15)
	*now += 60
	steps(w, 2)
	if !b.scrambled() || w.hub.Yards[x.ID].Parts[2].Clip.Units != 1 {
		t.Fatal("repeat", p.notices)
	}
	w.Command(p.ID, wallBid(t, w, p, "halt", 1, ""))
	steps(w, 1)
	if !b.foldHeld() {
		t.Fatal("halt refunded a paid cycle")
	}
	w.Command(p.ID, wallBid(t, w, p, "unlock", -1, b.ID))
	steps(w, 1)
	if b.foldHeld() {
		t.Fatal("unlock")
	}
	*now += 90
	w.Command(p.ID, wallBid(t, w, p, "unload", 1, ""))
	if y := w.hub.Yards[x.ID]; y.Locker[8339] != 3 || y.Parts[2].Clip != (wallMagazine{}) {
		t.Fatal("return")
	}
	w.Command(p.ID, wallBid(t, w, p, "lock", -1, b.ID))
	steps(w, z.fireDecks[x.ID].contact(b.ID).Left)
	w.Command(p.ID, wallBid(t, w, p, "once", 1, b.ID))
	steps(w, 1)
	if !b.foldHeld() || b.scrambled() {
		t.Fatal("unscripted", p.notices, b.field)
	}
	z.detachLock(&b.ship)
	steps(w, 1)
	if b.foldHeld() {
		t.Fatal("inherited scram")
	}
}
func TestHarborSignalsDiminishing(t *testing.T) {
	w, p, b, x, _ := signalWorld(t, "signalFocus")
	z := p.grid
	for i := 0; i < 3; i++ {
		w.Command(p.ID, wallBid(t, w, p, "once", i, b.ID))
	}
	steps(w, 1)
	f := b.field
	if f == nil || f.count != 3 || len(f.in) != 3 {
		t.Fatal("overlap", p.notices, f)
	}
	for label, pair := range map[string][2]float64{
		"range": {f.turrets, .34}, "velocity": {f.launchers, .59}, "damp": {f.lock, .39}, "mark": {f.size, 1.72},
		"blast":  {b.fieldRatio("castDisrupt", "aoeCloudSizeBonus"), 1.55},
		"speed":  {b.fieldRatio("castDisrupt", "aoeVelocityBonus"), .45},
		"flight": {b.fieldRatio("castDisrupt", "explosionDelayBonus"), .67},
		"loss":   {b.fieldRatio("castDisrupt", "falloffBonus"), .34},
	} {
		if math.Abs(pair[0]-pair[1]) > 1e-8 {
			t.Fatal(label, pair)
		}
	}
	base := &z.posts[x.ID].Entity
	for _, k := range []int{5350, 5351, 5352, 5353, 5354, 5355, 5360, 5361, 5362} {
		a := product(k)
		for _, n := range []float64{0, 1, 2} {
			shoreRange(b, x, (a.Stats["reach"]+a.Stats["lossM"]*n)*.001)
			r := z.calculateBeam(base, &b.ship, a, nil, 1)
			if r.Block != "" || math.Abs(math.Exp2(-n*n)-r.Scale) > 1e-8 {
				t.Fatal(k, n, r)
			}
		}
	}
	z.leaveDeck(p)
	steps(w, 1)
	if b.field != nil || len(z.projections) != 0 {
		t.Fatal("left seat")
	}
}
func TestHarborSignalsChannel(t *testing.T) {
	for _, want := range []bool{true, false} {
		w, p, b, x, now := signalWorld(t, "signalMixed")
		z := p.grid
		base := &z.posts[x.ID].Entity
		e := &b.ship
		if z.waveChannel(e) != 4 || math.Abs(b.sensorStrength()-41*1.125) > .001 {
			t.Fatal("band", b.sensorStrength(), z.waveChannel(e))
		}
		for n := 8335; n <= 8338; n++ {
			r := z.calculateBeam(base, e, product(5362), product(n), 1)
			power := 19.5
			if n == 8338 {
				power = 78
			}
			if r.Power != power || math.Abs(r.Chance-min(1, power/b.sensorStrength())) > .0001 {
				t.Fatal(n, r)
			}
		}
		c := wallBid(t, w, p, "load", 0, "")
		c.Origin = 8335
		w.Command(p.ID, c)
		*now++
		for (waveRoll(base.ID, e.ID, 1, w.frame) < 19.5/b.sensorStrength()) != want {
			steps(w, 1)
		}
		w.Command(p.ID, wallBid(t, w, p, "once", 0, b.ID))
		steps(w, 6)
		r := chair(t, w, p).Racks[0]
		if r.Beam == nil || r.Beam.Hit != want || b.canSense("elsewhere") == want || !b.canSense(base.ID) {
			t.Fatal(r, b.field, p.notices)
		}
		out, _ := json.Marshal(z.readSignals(b))
		if bytes.Contains(out, []byte("8335")) || bytes.Contains(out, []byte("5362")) || bytes.Contains(out, []byte("chance")) {
			t.Fatal("script disclosure")
		}
		old := w.hub.Yards[x.ID].clone()
		old.Parts[1].Clip.Stamp++
		w.hub.publishYard(old)
		steps(w, 1)
		if !b.canSense("elsewhere") || len(z.projections) != 0 {
			t.Fatal("stale")
		}
	}
}
func TestHarborSignalsLaw(t *testing.T) {
	w, p, b, x, _ := signalWorld(t, "signalGuard")
	for i := 0; i < 3; i++ {
		w.Command(p.ID, wallBid(t, w, p, "once", i, b.ID))
	}
	steps(w, 1)
	if len(p.grid.projections) != 0 || b.field != nil || w.hub.Yards[x.ID].Parts[1].Clip.Cycle > 0 {
		t.Fatal("protected")
	}
}
