package sim

import (
	"encoding/json"
	"math"
	"slices"
	"testing"
	"time"
)

var trimItems = []int{5371, 5370, 5373, 5372, 5375, 5374, 5382, 5381, 5384, 5383, 5388, 5387, 5391, 5389, 5392, 5390}

func trimPair(t *testing.T, w *World, ids []string, stage string) (*pilot, *pilot, *stead) {
	t.Helper()
	if stage == "trimDock" {
		p, b := dictorPair(t, w, ids, 1090, 36, 0, true)
		x := openHaven(t, w, p).clone()
		x.Title = "望潮港 · 舰装试验站"
		for _, id := range trimItems {
			acquire(t, w, p, id, 2)
		}
		for _, id := range []int{5469, 5485, 5393, 5395} {
			acquire(t, w, p, id, 1)
		}
		w.hub.publishYard(x)
		return p, b, x
	}
	p, b, post := dockPair(t, w, ids, "wall")
	x := post.clone()
	x.Title = "望潮港 · 舰装试验站"
	for _, id := range []int{5390, 5392, 5387, 5469, 5485} {
		x.Parts = append(x.Parts, hardpoint{On: true, Item: id})
	}
	if _, why := x.calculate(); why != "" {
		t.Fatal(why)
	}
	w.hub.publishYard(x)
	shoreRange(b, x, 128)
	return p, b, x
}

func trimWorld(t *testing.T, scene string) (*World, *pilot, *pilot, *stead) {
	t.Helper()
	w := New()
	*justiceClock(w) = time.Now().Unix()
	p, b, x := trimPair(t, w, []string{"fitter", "mate"}, scene)
	return w, p, b, x
}

func TestTrimGradesAndTransactions(t *testing.T) {
	w, p, b, base := trimWorld(t, "trimDock")
	fit := workRequest{Action: "yardFit", Page: "stead", Ticket: base.ID}
	for _, id := range trimItems {
		a := product(id)
		if !engineeringPanel(a) || a.Art != id || a.n("tech") != a.Tier {
			t.Fatal(id, a)
		}
		denyDeck(t, w, b, id, fit)
		cmd, v := deckPreview(t, w, p, id, fit)
		if cmd.Target == "" || v.Quote.Plant == nil {
			t.Fatal(id, v.Quote)
		}
		before, after := v.Quote.Plant.Before, v.Quote.Plant.After
		if after.CPU-before.CPU != a.n("cpu") || after.MW-before.MW != a.n("mw") || len(w.hub.Yards[base.ID].Parts) != 1 {
			t.Fatal("preview", id, before, after)
		}
		switch id {
		case 5370, 5371:
			if after.Cap != map[int]int{5370: 60500, 5371: 59400}[id] {
				t.Fatal(id, after)
			}
		case 5383, 5384:
			if after.Grid != map[int]int{5383: 5520000, 5384: 5280000}[id] {
				t.Fatal(id, after)
			}
		case 5374, 5375:
			if after.Charge-before.Charge != a.n("cell") || after.Peak <= before.Peak {
				t.Fatal(id, after)
			}
		case 5381, 5382:
			if after.Refill != int(math.Round(float64(before.Refill)*a.Stats["cellTime"])) || after.Peak <= before.Peak {
				t.Fatal(id, after)
			}
		case 5387, 5388:
			if after.Armor != map[int]int{5387: 31050000, 5388: 29700000}[id] {
				t.Fatal(id, after)
			}
		case 5372, 5373:
			if after.Fire.Resolution != map[int]int{5372: 50, 5373: 48}[id] || after.Fire.Distance != map[int]int{5372: 460000, 5373: 448000}[id] || after.Fire.Locks != 7+a.n("extra") {
				t.Fatal(id, after)
			}
		case 5389, 5391:
			nearOptic(t, after.Fire.Gain/before.Fire.Gain, a.Stats["amp"])
			nearOptic(t, after.Fire.Period, a.Stats["speed"])
		case 5390, 5392:
			nearOptic(t, after.Fire.Gain, before.Fire.Gain)
			nearOptic(t, after.Fire.Trim.Cloud, 1+a.Stats["cloudPct"]/100)
		}
		doDeck(t, w, p, id, fit)
		x := w.hub.Yards[base.ID]
		u, why := x.calculate()
		if why != "" || u.Cap != after.Cap || u.Grid != after.Grid || x.hullLayers()[1] != after.Armor || u.Gain <= 0 || u.Speed <= 0 {
			t.Fatal(id, u, why)
		}
		req := fit
		req.Node = 1
		req.Action = "yardDisable"
		doDeck(t, w, p, id, req)
		y := w.hub.Yards[base.ID]
		off, _ := y.calculate()
		if off.Cap != before.Cap || off.Grid != before.Grid || y.hullLayers()[1] != before.Armor || y.wallParameters(p, w.now()).Trim != nil {
			t.Fatal(id, off)
		}
		req.Action = "yardEnable"
		doDeck(t, w, p, id, req)
		req.Action = "yardRemove"
		doDeck(t, w, p, id, req)
	}
}

func TestTrimStacksAndExclusions(t *testing.T) {
	w, p, _, x := trimWorld(t, "trimLive")
	v := x.wallParameters(p, w.now())
	if v.Distance != 490000 || v.Trim.RawRange != 507975 || v.Resolution != 107 || v.Locks != 11 {
		t.Fatal(v, v.Trim)
	}
	second := math.Exp(-math.Pow(1/2.67, 2))
	third := math.Exp(-math.Pow(2/2.67, 2))
	for id := siegeFirst; id <= siegeLast; id++ {
		b := product(id)
		s := v.trajectory(b)
		if id >= 8329 {
			nearOptic(t, s.Velocity, b.Stats["velocity"]*(1+v.Optics.Boost["bombSpeedPct"]/100))
			nearOptic(t, s.Blast, b.Stats["explosionRadius"]*(1+v.Optics.Boost["bombRadiusPct"]/100))
			nearOptic(t, s.Duration, b.Stats["durationMS"]*.001)
			if v.power(b) != int(math.Round(4.4*b.Stats["band"])) {
				t.Fatal(id, v.power(b))
			}
			continue
		}
		nearOptic(t, s.Velocity, b.Stats["velocity"]*1.42*(1+.06*second)*(1+.045*third))
		nearOptic(t, s.Expansion, b.Stats["expansion"]*(1+v.Optics.Boost["blastSpeedPct"]/100)*(1+.06*second)*(1+.044*third))
		nearOptic(t, s.Duration, math.Round(b.Stats["durationMS"]*1.06*(1+.045*second))/1000)
		nearOptic(t, s.Blast, b.Stats["explosionRadius"]*.94*(1-.044*second))
		nearOptic(t, s.Reach, s.Duration*s.Velocity)
	}
	if v.cycle(product(5395)) != 33600 || v.cycle(product(5393)) != 2148 || v.cycle(product(5397)) != 10740 {
		t.Fatal(v)
	}
	y := x.clone()
	slices.Reverse(y.Parts)
	rev := y.wallParameters(p, w.now())
	if rev.trajectory(product(8325)) != v.trajectory(product(8325)) || rev.Distance != v.Distance {
		t.Fatal("slot order changed effects")
	}
	y.Parts = nil
	for _, i := range []int{5370, 5371, 5383, 5384, 5373} {
		y.Parts = append(y.Parts, hardpoint{Item: i, On: true})
	}
	u, why := y.calculate()
	if why != "" || u.Cap != 65340 || u.Grid != 6072000 {
		t.Fatal(u, why)
	}
}

func TestTrimInFlight(t *testing.T) {
	w, p, b, x := trimWorld(t, "trimLive")
	z := p.grid
	w.Command(p.ID, deckWatch(p))
	w.Command(p.ID, wallBid(t, w, p, "lock", -1, b.ID))
	c := z.fireDecks[x.ID].contact(b.ID)
	if c == nil {
		t.Fatal("lock failed")
	}
	steps(w, c.Left)
	w.Command(p.ID, wallBid(t, w, p, "once", 0, b.ID))
	if len(z.wallFlights) != 1 {
		t.Fatal(p.notices)
	}
	f := z.wallFlights[0]
	shot := f.shot
	if f.life != int(math.Round(shot.Duration*1000)) || f.life <= 105000 || shot.Blast >= 200 || shot.Velocity < 15000 {
		t.Fatal(shot, f.life)
	}
	y := w.hub.Yards[x.ID].clone()
	for i, r := range y.Parts {
		if r.Item == 5390 || r.Item == 5392 {
			y.Parts[i].On = false
		}
	}
	w.hub.publishYard(y)
	if next := y.wallParameters(p, w.now()); next.Trim.Velocity != 1.42 || next.Trim.Cloud != 1 || next.Trim.Duration != 1 {
		t.Fatal(next.Trim)
	}
	life := f.life
	steps(w, 1)
	if f.life != life-TickMS || f.shot != shot {
		t.Fatal("refit rewrote an in-flight round")
	}
}

func TestTrimLegacyMigration(t *testing.T) {
	w, _, _, x := trimWorld(t, "trimDock")
	_, raw := w.Checkpoint()
	var l ledger
	if err := json.Unmarshal(raw, &l); err != nil {
		t.Fatal(err)
	}
	l.FireEdition = 3
	y := l.Yards[x.ID]
	y.Item, y.Kernel, y.Parts = 5332, 5416, nil
	for _, id := range []int{5407, 5370, 5389, 5389, 5360, 5360, 5360, 5360, 5393, 5393} {
		y.Parts = append(y.Parts, hardpoint{Item: id, On: true})
	}
	if _, why := y.calculateAt(3); why != "" {
		t.Fatal("invalid legacy layout", why)
	}
	if _, why := y.calculate(); why == "" {
		t.Fatal("expected excess")
	}
	raw, _ = json.Marshal(l)
	live := New()
	if err := live.Restore(raw, w.hub.names); err != nil {
		t.Fatal(err)
	}
	q := live.hub.Yards[x.ID]
	u, why := q.calculate()
	if why != "" || u.Cap != 26400 || u.CPU != 26700 || q.CarriedCPU != 300 || u.Carry != 300 || !slices.Equal(q.Parts, y.Parts) {
		t.Fatal(why, u, q.CarriedCPU)
	}
	_, raw = live.Checkpoint()
	again := New()
	if err := again.Restore(raw, w.hub.names); err != nil {
		t.Fatal(err)
	}
	q = q.clone()
	q.CarriedCPU++
	if q.validTrim(4) {
		t.Fatal("excess allowance")
	}
	q.CarriedCPU--
	q.Parts[2].On = false
	live.hub.publishYard(q)
	if q.CarriedCPU != 0 {
		t.Fatal(q)
	}
	q = q.clone()
	q.Parts[2].On = true
	if _, why := q.calculate(); why == "" {
		t.Fatal("reused old margin")
	}
	y.Item, y.Kernel = 5334, 5422
	y.Parts = []hardpoint{{Item: 5406, On: true}, {Item: 5387, On: true}, {Item: 5388, On: true}}
	y.Wounds[1] = y.layersAt(3)[1] / 2
	raw, _ = json.Marshal(l)
	live = New()
	if err := live.Restore(raw, w.hub.names); err != nil {
		t.Fatal(err)
	}
	q = live.hub.Yards[x.ID].clone()
	old := q.hullLayers()[1]
	if old != int(math.Round(27000000*1.15*(1+.1*math.Exp(-1/(2.67*2.67))))) || q.Wounds[1] != (old+1)/2 {
		t.Fatal(old, q.Wounds)
	}
	for _, loss := range []int{1, old/3 + 17, old - 1, old} {
		q.Wounds[1] = loss
		q.Parts[1].On = false
		q.refitArmor(old)
		if !q.validTrim(fireEdition) || q.Wounds[1] < 1 {
			t.Fatal(loss, q)
		}
		n := q.hullLayers()[1]
		q.Parts[1].On = true
		q.refitArmor(n)
		if q.Wounds[1] != loss {
			t.Fatal("wound drift", q.Wounds[1], loss)
		}
	}
}

func TestTrimEnvelope(t *testing.T) {
	w, p, b, x := trimWorld(t, "trimLive")
	w.Command(p.ID, deckWatch(p))
	d := p.grid.fireDecks[x.ID]
	for _, km := range []float64{490.001, 489.999} {
		shoreRange(b, x, km)
		w.Command(p.ID, wallBid(t, w, p, "lock", -1, b.ID))
		current := d.contact(b.ID)
		if (current != nil) != (km < 490) {
			t.Fatal(km, current, p.notices)
		}
	}
	c := d.contact(b.ID)
	if c.Left != acquisitionTicks(107, max(1, p.grid.signature(&b.ship))) {
		t.Fatal(c)
	}
	steps(w, c.Left)
	if c.Left != 0 {
		t.Fatal(c)
	}
	shoreRange(b, x, 490.001)
	steps(w, 1)
	if d.contact(b.ID) != nil {
		t.Fatal("outward contact stayed locked")
	}
}

func TestTrimSignedProjection(t *testing.T) {
	w, p, _, x := trimWorld(t, "trimDock")
	req := workRequest{Action: "yardFit", Page: "stead", Ticket: x.ID}
	cmd, v := deckPreview(t, w, p, 5390, req)
	if v.Quote.Blocked != "" || v.Quote.Plant == nil || cmd.Target == "" {
		t.Fatal(v.Quote)
	}
	// Simulate another authorized officer changing the guidance stack after the dialog opened.
	y := x.clone()
	y.Parts = append(y.Parts, hardpoint{Item: 5392, On: true})
	w.hub.publishYard(y)
	var out workView
	if err := json.Unmarshal(w.Command(p.ID, cmd), &out); err != nil || out.Done != "" || len(w.hub.Yards[x.ID].Parts) != 2 {
		t.Fatal(err, out.Done)
	}
	doDeck(t, w, p, 5390, req)
	if len(w.hub.Yards[x.ID].Parts) != 3 {
		t.Fatal("requoted fit was lost")
	}
}
