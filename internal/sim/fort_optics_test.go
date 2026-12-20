package sim

import (
	"encoding/json"
	"math"
	"slices"
	"strings"
	"testing"
	"time"
)

var opticalTypes = [17][2]int{{5473, 5455}, {5474, 5456}, {5475, 5457}, {5477, 5460}, {5476, 5458}, {5478, 5461}, {5472, 5459}, {5471, 5454}, {5483, 5466}, {5480, 5463}, {5481, 5464}, {5482, 5465}, {5484, 5467}, {5479, 5462}, {5486, 5469}, {5487, 5470}, {5485, 5468}}

func opticsPair(t *testing.T, w *World, ids []string, stage string) (*pilot, *pilot, *stead) {
	t.Helper()
	var p, b *pilot
	var post *stead
	if stage == "opticsDock" {
		p, b = dictorPair(t, w, ids, 1090, 36, 0, true)
		post = openHaven(t, w, p)
	} else {
		p, b, post = dockPair(t, w, ids, "wall")
	}
	x := post.clone()
	x.Title = "栖霞湾 · 火控试验台"
	for _, i := range []int{5376, 5350, 5360, 5358} {
		x.Parts = append(x.Parts, hardpoint{Item: i, On: true})
	}
	if stage == "opticsRange" {
		for _, i := range []int{5469, 5470, 5485} {
			x.Parts = append(x.Parts, hardpoint{Item: i, On: true})
		}
		shoreRange(b, x, 128)
	}
	if _, why := x.calculate(); why != "" {
		t.Fatal(why)
	}
	w.hub.publishYard(x)
	if stage == "opticsDock" {
		for _, i := range []int{5469, 5470, 5485, 5486, 5468} {
			acquire(t, w, p, i, 1)
		}
	}
	return p, b, x
}
func opticWorld(t *testing.T, stage string) (*World, *pilot, *pilot, *stead) {
	w := New()
	*justiceClock(w) = time.Now().Unix()
	p, b, x := opticsPair(t, w, []string{"navigator", "second"}, stage)
	return w, p, b, x
}
func TestOpticsMarket(t *testing.T) {
	w, p, b, x := opticWorld(t, "opticsDock")
	req := workRequest{Action: "yardFit", Page: "stead", Ticket: x.ID}
	denyDeck(t, w, b, 5469, req)
	p.Ranks[17] = 0
	denyDeck(t, w, p, 5469, req)
	p.Ranks[17] = 5
	doDeck(t, w, p, 5469, req)
	denyDeck(t, w, p, 5486, req)
	doDeck(t, w, p, 5470, req)
	denyDeck(t, w, p, 5468, req)
	doDeck(t, w, p, 5485, req)
	x = w.hub.Yards[x.ID]
	y, why := x.calculate()
	if why != "" || y.Calibration != 400 || y.Used[5] != 3 {
		t.Fatal(y, why)
	}
	req.Node = len(x.Parts) - 3
	req.Action = "yardDisable"
	denyDeck(t, w, p, 5469, req)
	req.Action = "yardRemove"
	doDeck(t, w, p, 5469, req)
	req.Action = "yardFit"
	denyDeck(t, w, p, 5469, req) // destroyed, never returned to the hangar
	doDeck(t, w, p, 5486, req)
	active := w.hub.Yards[x.ID].wallParameters(p, w.now())
	if !slices.Equal(active.Optics.Items, []int{5470, 5485, 5486}) {
		t.Fatal(active)
	}
}

func TestOpticLicences(t *testing.T) {
	p := &pilot{}
	for d, pair := range opticalTypes {
		for j, id := range pair {
			a := product(id)
			if !combatRig(a) || a.ID != id || a.Art != id || a.Tier != j+1 || a.n("domain") != d+1 || a.n("cal") != 100+50*j || a.n("max") != 1 || strings.Contains(a.Name, "防护协调") {
				t.Fatal(id, a)
			}
			for hull := 5332; hull <= 5345; hull++ {
				if !(&stead{Item: hull}).fixed() {
					continue
				}
				x := &stead{Item: hull, Parts: []hardpoint{{Item: id, On: true}}}
				size := product(hull).n("size")
				off := size != a.n("size")
				u, why := x.calculate()
				if (why != "") != off {
					t.Fatal(id, hull, size, why)
				}
				if off {
					continue
				}
				if u.Calibration != a.n("cal") || u.Used[5] != 1 {
					t.Fatal(u)
				}
				normal := (&stead{Item: hull}).hullLayers()
				if x.hullLayers() != normal {
					t.Fatal("phantom HP", id)
				}
				x.Parts[0].On = false
				if _, why = x.calculate(); why == "" {
					t.Fatal("offline", id)
				}
				x.Parts[0].On = true
				x.Parts[0].Done = 101
				if x.wallParameters(p, 100).Optics != nil {
					t.Fatal("not yet ready")
				}
				x.Parts = append(x.Parts, hardpoint{Item: pair[1-j], On: true})
				if _, why = x.calculate(); why == "" {
					t.Fatal("cross grade", id)
				}
			}
		}
	}
}

func nearOptic(t *testing.T, got, want float64) {
	t.Helper()
	if !(math.Abs(got-want) < 1e-6) {
		t.Fatalf("received %f, want %f", got, want)
	}
}
func TestOpticsProjection(t *testing.T) {
	sectors := []int{-1, -1, -1, SectorCount}
	for i, s := range geo.Stars {
		k := 0
		if s.Security <= 0 {
			k = 2
		} else if s.Security < .5 {
			k = 1
		}
		if sectors[k] < 0 {
			sectors[k] = i
		}
	}
	for ix, sector := range sectors {
		if sector < 0 {
			t.Fatal(sectors)
		}
		g := 1.
		if ix != 0 {
			g = 1.2
		}
		for dom, pair := range opticalTypes {
			for j, id := range pair {
				m := product(id)
				x := &stead{Item: 5330 + m.n("size"), Realm: sector}
				p := &pilot{}
				base := x.wallParameters(p, 10)
				x.Parts = []hardpoint{{Item: id, On: true}}
				v := x.wallParameters(p, 10)
				v.Electronic = 5
				v.Engineering = 5
				d := dom + 1
				size := .3 + .05*float64(j)
				rate := func(set ...int) float64 {
					if slices.Contains(set, d) {
						return g * size
					}
					return 0
				}
				// Exact scope of every ammunition attribute. Never increase raw damage
				// or splash distance when reducing a bomb's application radius.
				for i := 8324; i <= 8330; i++ {
					b := product(i)
					z := base.trajectory(b)
					q := v.trajectory(b)
					if z.Duration != q.Duration || z.Exponent != q.Exponent || base.power(b) != v.power(b) {
						t.Fatal(id, i)
					}
					if i < 8329 {
						nearOptic(t, q.Velocity, z.Velocity*(1+rate(2, 9, 15)))
						nearOptic(t, q.Expansion, z.Expansion*(1+rate(1, 9, 15)))
						nearOptic(t, q.Blast, z.Blast)
					} else {
						nearOptic(t, q.Velocity, z.Velocity*(1+rate(12, 15)))
						nearOptic(t, q.Expansion, z.Expansion)
						nearOptic(t, q.Blast, z.Blast*(1-rate(12, 15)*(.2+.05*float64(j))/size))
					}
					nearOptic(t, q.Reach, q.Duration*q.Velocity)
				}
				for i := 5350; i < 5370; i++ {
					a := product(i)
					r, f := v.projection(a)
					effect, cut, skill := 0., 0., 1.
					if i <= 5355 || i >= 5360 && i <= 5362 {
						effect = rate(5, 11, 16)
						cut = rate(6, 11, 16)
					}
					if i >= 5356 && i <= 5362 {
						skill = .85
					}
					nearOptic(t, r, a.Stats["reach"]*(1+effect))
					nearOptic(t, f, a.Stats["lossM"]*(1+effect))
					if cost := v.cost(a); cost != int(math.Ceil(a.Stats["drawGJ"]*(1-cut)*skill-1e-8)) {
						t.Fatal(id, i, cost)
					}
				}
				for i := 5376; i <= 5380; i++ {
					a := product(i)
					r, f := v.projection(a)
					benefit := rate(3, 16)
					if d == 10 {
						benefit = .30 * g
					}
					nearOptic(t, r, a.Stats["reach"]*(1+benefit))
					nearOptic(t, f, a.Stats["lossM"]*(1+benefit))
					nearOptic(t, v.neutralScale(a, r+f, 120000), .5)
					nearOptic(t, v.neutralScale(a, r+3*f, 120000), 0)
					want := math.Ceil(a.Stats["drawGJ"]*.9*(1-rate(4, 10, 16)) - 1e-8)
					if v.cost(a) != int(want) {
						t.Fatal(id, i, want, v.cost(a))
					}
				}
				plus := 0
				if slices.Contains([]int{7, 14, 17}, d) {
					plus = 2 + j*3
				}
				if v.Locks != base.Locks+plus {
					t.Fatal(id, "lock count")
				}
				scan, reach := 1., 1.
				if slices.Contains([]int{8, 14, 17}, d) {
					scan += g * (1 + float64(j)*.5)
					reach += g * (.10 + float64(j)*.05)
				}
				nearOptic(t, float64(v.Resolution), math.Round(float64(base.Resolution)*scan))
				nearOptic(t, float64(v.Distance), min(490000, math.Round(float64(base.Distance)*reach)))
				nearOptic(t, v.FlakCost, 1-rate(13, 17))
				nearOptic(t, v.FlakReach, 1+rate(13, 17)*(5+float64(j))/size)
				if d != 17 && (v.ArcCount != base.ArcCount || v.ArcRetain != base.ArcRetain) {
					t.Fatal(id, "arc")
				}
			}
		}
	}
}

func TestOpticMigration(t *testing.T) {
	w, _, _, x := opticWorld(t, "opticsRange")
	_, raw := w.Checkpoint()
	var l ledger
	if err := json.Unmarshal(raw, &l); err != nil {
		t.Fatal(err)
	}
	l.FireEdition = 2
	y := l.Yards[x.ID]
	before, after := y.layersAt(2), y.hullLayers()
	if before[0] <= after[0] || before[1] <= after[1] || before[2] != after[2] {
		t.Fatal(before, after)
	}
	y.Wounds = [3]int{before[0] / 2, before[1] - 1, 9}
	raw, _ = json.Marshal(l)
	live := New()
	if err := live.Restore(raw, w.hub.names); err != nil {
		t.Fatal(err)
	}
	q := live.hub.Yards[y.ID]
	if q.Wounds != ([3]int{after[0] / 2, after[1] - 1, 9}) || !slices.Equal(q.Parts, y.Parts) {
		t.Fatal(q.Wounds, before, after)
	}
	y.Wounds[1] = before[1] + 1
	raw, _ = json.Marshal(l)
	if err := New().Restore(raw, w.hub.names); err == nil {
		t.Fatal("overdamage")
	}
	_, raw = live.Checkpoint()
	again := New()
	if err := again.Restore(raw, w.hub.names); err != nil || again.hub.Yards[x.ID].Wounds != q.Wounds {
		t.Fatal("not idempotent", err)
	}
}

func TestOpticsAtRange(t *testing.T) {
	w, p, b, x := opticWorld(t, "opticsRange")
	w.Command(p.ID, deckWatch(p))
	z := p.grid
	w.Command(p.ID, wallBid(t, w, p, "lock", -1, b.ID))
	contact := z.fireDecks[x.ID].contact(b.ID)
	if contact == nil || contact.Left <= 0 {
		t.Fatal(p.notices)
	}
	steps(w, contact.Left)
	target := chair(t, w, p)
	if target.Spec.Distance != 490000 || target.Spec.Resolution != 107 || target.Spec.Locks != 11 || len(target.Spec.Optics.Items) != 3 {
		t.Fatal(target.Spec)
	}
	cost := 0
	for _, idx := range []int{0, 1, 2, 3, 4} {
		cost += target.Racks[idx].Cost
		w.Command(p.ID, wallBid(t, w, p, "once", idx, b.ID))
	}
	if len(z.wallFlights) != 3 || len(z.projections) != 1 {
		t.Fatal("not armed", p.notices)
	}
	led := w.hub.Yards[x.ID].Bank
	nearOptic(t, led.Charge, float64(target.Spec.Energy-cost))
	if cost != 522+279 {
		t.Fatal(cost, target.Racks)
	}
	if z.projections[0].beam.Scale >= 1 || z.projections[0].beam.Reach != 127800 {
		t.Fatal(z.projections[0].beam)
	}
	nearOptic(t, z.projections[0].beam.Scale, math.Exp2(-math.Pow(200./255600., 2)))
	for _, f := range z.wallFlights {
		shot := f.shot
		a := product(f.solution.charge)
		nearOptic(t, shot.Velocity, a.Stats["velocity"]*1.42)
		if a.Role == "siegeBomb" {
			nearOptic(t, shot.Blast, 70)
			if f.warning().Radius != 20000 {
				t.Fatal("splash radius")
			}
		} else {
			nearOptic(t, shot.Expansion, a.Stats["expansion"]*1.42)
		}
		nearOptic(t, shot.yieldAt(25, 400), math.Min(1., math.Min(25/shot.Blast, math.Pow((25/shot.Blast)*shot.Expansion/400, shot.Exponent))))
	}
	f := z.wallFlights[0]
	w.Command(p.ID, wallBid(t, w, p, "release", -1, ""))
	saved := f.shot
	start := f.position
	oldHP := b.Shield + b.Hull
	// Losing a seat cannot change the values of the rounds already launched.
	steps(w, 1)
	nearOptic(t, start.sub(f.position).length(), saved.Velocity*.0002)
	if z.fireDecks[x.ID] != nil {
		t.Fatal("still on duty")
	}
	steps(w, 60)
	if b.Shield+b.Hull >= oldHP || f.shot.Velocity != saved.Velocity {
		t.Fatal("released missile", b.notices)
	}
}

func TestOpticPrivacy(t *testing.T) {
	w, p, b, x := opticWorld(t, "opticsRange")
	for _, q := range []*pilot{p, b} {
		_, view := deckPreview(t, w, q, x.Item, workRequest{Page: "stead", Ticket: x.ID})
		data, _ := json.Marshal(view)
		var decoded map[string]any
		if json.Unmarshal(data, &decoded) != nil || decoded == nil {
			t.Fatal("view")
		}
		if strings.Contains(string(data), "missileSpeedPct") != (p == q) {
			t.Fatal("scope", q.ID, string(data[:min(650, len(data))]))
		}
	}
}
