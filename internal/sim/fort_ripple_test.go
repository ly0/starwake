package sim

import (
	"math"
	"testing"
	"time"
)

func ripplePair(t *testing.T, w *World, ids []string, stage string) (*pilot, *pilot, *stead) {
	t.Helper()
	mode := "wall"
	if stage == "rippleBlind" {
		mode = stage
	}
	if stage == "rippleGuard" {
		mode = "wallGuard"
	}
	p, b, x := dockPair(t, w, ids, mode)
	y := x.clone()
	y.Title = "霁海湾 · 束流阵地"
	y.Parts = y.Parts[:1]
	devices := []int{5366, 5365, 5367}
	switch stage {
	case "rippleBubble":
		devices = []int{5364, 5369, 5358}
	case "rippleDamp":
		devices = []int{5368, 5367, 5369}
	case "rippleBlind":
		devices = []int{5369, 5368, 5367}
		if b.sensorStrength() > 10 {
			t.Fatal("unreliable jam fixture")
		}
	case "rippleDrain":
		devices = []int{5363, 5365, 5366}
	}
	for _, k := range devices {
		y.Parts = append(y.Parts, hardpoint{Item: k, On: stage != "rippleGuard"})
	}
	if _, why := y.calculate(); why != "" {
		t.Fatal(why)
	}
	w.hub.publishYard(y)
	return p, b, y
}
func rippleWorld(t *testing.T, stage string) (*World, *pilot, *pilot, *stead, *int64) {
	t.Helper()
	w := New()
	now := justiceClock(w)
	*now = time.Now().Unix()
	p, b, x := ripplePair(t, w, []string{"controller", "sailor"}, stage)
	w.Command(p.ID, deckWatch(p))
	return w, p, b, x, now
}
func sendRipple(t *testing.T, w *World, p *pilot, n int, at axis3) Command {
	t.Helper()
	c := wallBid(t, w, p, "ripple", n, "")
	c.Pulse, c.X, c.Y, c.Z = 1, at.x, at.y, at.z
	w.Command(p.ID, c)
	return c
}
func TestRipplePoint(t *testing.T) {
	w, p, b, x, now := rippleWorld(t, "rippleWeb")
	z := p.grid
	v := chair(t, w, p)
	if len(v.Racks) != 3 || v.Racks[0].Cost != 18000 || v.Racks[0].Delay != 120000 || v.Racks[1].Cost != 12000 {
		t.Fatal(v.Racks)
	}
	base := &z.posts[x.ID].Entity
	if x.layersAt(1)[0] <= x.hullLayers()[0] {
		t.Fatal("legacy shielding")
	}
	for _, pos := range []axis3{{math.NaN(), 0, 0}, {math.Inf(1), 0, 0}, {0, -math.Inf(1), 0}, flightCenter(base).add(axis3{0, 0, 300.001 + base.rim()})} {
		sendRipple(t, w, p, 0, pos)
	}
	bad := wallBid(t, w, p, "ripple", 0, "")
	w.Command(p.ID, bad)
	bad.Pulse, bad.Target = 1, b.ID
	w.Command(p.ID, bad)
	w.Command(p.ID, wallBid(t, w, p, "repeat", 0, b.ID))
	if len(z.ripples) != 0 || chair(t, w, p).Spec.Energy != v.Spec.Energy {
		t.Fatal("consent")
	}
	at := b.position()
	c := sendRipple(t, w, p, 0, at)
	w.Command(p.ID, c)
	if len(z.ripples) != 1 || len(z.fireDecks[x.ID].locks) != 0 || w.loadedGrids.Load() != 1 {
		t.Fatal("point", len(z.ripples), p.notices)
	}
	if y := chair(t, w, p); y.Spec.Energy != v.Spec.Energy-18000 || y.Racks[0].Next != 120000 {
		t.Fatal("payment", y)
	}
	f := z.ordnanceWarnings()
	if len(f) != 1 || f[0].Shape != "ripple" || f[0].Warmup != 100 || f[0].Radius != 10000 || f[0].To != millimetres(at) || f[0].Mark != "" {
		t.Fatal(f)
	}
	steps(w, 99)
	if b.field != nil || z.ordnanceWarnings()[0].FuseMS != 200 {
		t.Fatal("early")
	}
	b.ship.Z += 10.01 + b.ship.rim()
	steps(w, 1)
	if b.field != nil || len(z.ripples) > 0 || w.loadedGrids.Load() != 0 {
		t.Fatal("chased", b.field)
	}
	b.ship.Z = at.z
	steps(w, 1)
	if b.field != nil {
		t.Fatal("late hit")
	}
	*now += 120
	sendRipple(t, w, p, 0, b.position())
	z.leaveDeck(p)
	steps(w, 100)
	if b.field == nil || math.Abs(b.field.web-.45) > 1e-8 || b.field.in[0].Effect != "rippleWeb" || b.field.in[0].Left != 200 || b.field.in[0].Span != 200 {
		t.Fatal(b.field)
	}
	b.ship.X += 27
	steps(w, 199)
	if b.field == nil || b.field.in[0].Left != 1 {
		t.Fatal("lost early")
	}
	steps(w, 1)
	if b.field != nil || len(z.shocks) != 0 {
		t.Fatal("stale debuff")
	}
}
func TestRippleWake(t *testing.T) {
	w, p, b, x, now := rippleWorld(t, "rippleBubble")
	z := p.grid
	at := b.position()
	sendRipple(t, w, p, 0, at)
	steps(w, 99)
	pre := netOrder{book: w.hub.nets.routes(), at: *now}
	if z.insideNet(b, *now) || len(z.wakes) != 0 {
		t.Fatal("premature")
	}
	steps(w, 1)
	if !z.insideNet(b, *now) || len(z.wakes) != 1 || z.wakes[0].left != 300 || b.scrambled() || w.loadedGrids.Load() != 1 {
		t.Fatal("field", z.wakes, p.notices)
	}
	key := mouth{z.realm(), z.info.Orbit}
	if _, n := pre.crossing(key, at, axis3{1, 0, 0}, 250); n != nil {
		t.Fatal("retroactive")
	}
	nowOrder := netOrder{book: w.hub.nets.routes(), at: *now}
	if end, n := nowOrder.crossing(key, at, axis3{1, 0, 0}, 250); n == nil || n.Shift != -10000 || n.Item != 5364 || end.sub(at).length() != 10 {
		t.Fatal("drag", n)
	}
	if v := z.readNet(b, *now); v.Depth != 1 || v.Margin != (-10000) || v.Source == "" {
		t.Fatal("report", v)
	}
	original := b.Active
	for n, h := range codex.Hulls {
		if h.BubbleImmune {
			b.Active = n
			break
		}
	}
	if b.Active == original || z.insideNet(b, *now) {
		t.Fatal("native bypass")
	}
	b.Active = original
	b.ship.X = at.x + 10.001
	if z.insideNet(b, *now) {
		t.Fatal("outside")
	}
	b.ship.X = at.x + 10
	if !z.insideNet(b, *now) {
		t.Fatal("edge")
	}
	if f := z.ordnanceWarnings(); len(f) != 1 || f[0].Shape != "rippleField" || f[0].Radius != 10000 {
		t.Fatal(f)
	}
	y := w.hub.Yards[x.ID].clone()
	y.Parts[1].On = false
	w.hub.publishYard(y)
	steps(w, 299)
	if !z.insideNet(b, *now) || len(z.wakes) != 1 {
		t.Fatal("field tethered")
	}
	steps(w, 1)
	if z.insideNet(b, *now) || len(z.wakes) > 0 || w.loadedGrids.Load() != 0 || len(z.nodes) > 0 {
		t.Fatal("orphaned wake")
	}
}
func TestRippleShocks(t *testing.T) {
	w, p, b, x, _ := rippleWorld(t, "rippleDamp")
	z := p.grid
	at := b.position()
	for i := 0; i < 3; i++ {
		sendRipple(t, w, p, i, at)
	}
	if len(z.ripples) != 3 {
		t.Fatal(p.notices)
	}
	steps(w, 100)
	f := b.field
	if f == nil || f.count < 2 || math.Abs(f.lock-.64) > 1e-8 || math.Abs(f.launchers-.78) > 1e-8 || math.Abs(f.turrets-.6) > 1e-8 || math.Abs(f.disruption.radiusFactor-1.28) > 1e-8 {
		t.Fatal("effects", f)
	}
	if len(z.shocks) > 3 {
		t.Fatal(z.shocks)
	}
	z.detachLock(&b.ship)
	steps(w, 1)
	if b.field != nil || len(z.shocks) != 0 {
		t.Fatal("ejected pod retained pulse")
	}
	if y := w.hub.Yards[x.ID]; y.Parts[1].Clip.Stamp == 0 {
		t.Fatal("clock")
	}
}
func TestRippleDrain(t *testing.T) {
	w, p, b, x, _ := rippleWorld(t, "rippleDrain")
	z := p.grid
	for i := 0; i < 3; i++ {
		sendRipple(t, w, p, i, b.position())
	}
	if len(z.ripples) != 3 {
		t.Fatal(p.notices)
	}
	y := w.hub.Yards[x.ID].clone()
	y.Parts[3].On = false
	w.hub.publishYard(y)
	steps(w, 99)
	if len(z.ripples) != 2 || b.Energy != 100 || b.field != nil {
		t.Fatal("warmup", b.Energy, b.field, p.notices)
	}
	steps(w, 1)
	if b.Energy >= 100 || b.field == nil || b.field.web != 1 || b.field.size != 1.5 {
		t.Fatal("neutralize", b.Energy, b.field)
	}
	var amount int
	for _, fx := range z.effects {
		if fx.Effect == "siphon" && fx.Victim == b.ID {
			amount += fx.Amount
		}
	}
	if amount != 4000 {
		t.Fatal("applied GJ", amount, z.effects)
	}
}
func TestRippleLaw(t *testing.T) {
	w, p, b, x, _ := rippleWorld(t, "rippleGuard")
	for i := 0; i < 3; i++ {
		sendRipple(t, w, p, i, b.position())
	}
	if len(p.grid.ripples) != 0 {
		t.Fatal("high sec")
	}
	test := x.clone()
	for k := 5363; k <= 5369; k++ {
		if !rippleMount(product(k)) || test.wallRestriction(product(k)) == "" {
			t.Fatal(k)
		}
	}
	for n, v := range geo.Stars {
		if v.Security <= 0 || v.Security >= .5 {
			continue
		}
		test.Realm = n
		for k := 5363; k <= 5369; k++ {
			if (test.wallRestriction(product(k)) == "") == (k == 5364) {
				t.Fatal("low", n, k)
			}
		}
		return
	}
	t.Fatal("missing lowsec")
}

func TestRippleJammerExpiry(t *testing.T) {
	w, p, b, x, now := rippleWorld(t, "rippleBubble")
	z := p.grid
	burst := rippleShot{base: z.posts[x.ID].Entity, post: x.ID, helm: p.ID, at: b.position(), item: 5369}
	chance := 10 / z.waveStrength(&b.ship)
	if chance <= 0 || chance >= 1 {
		t.Fatal("expected two possible outcomes", chance)
	}
	frame := w.frame
	find := func(hit bool) int64 {
		for i := 1; i < 10000; i++ {
			if (waveRoll(burst.base.ID, b.ID, i, frame) < chance) == hit {
				return int64(i)
			}
		}
		t.Fatal("no test sample")
		return -1
	}
	burst.serial = find(false)
	if z.hitRipple(&burst, &b.ship, frame, *now, p) || len(z.shocks) > 0 {
		t.Fatal("miss applied")
	}
	burst.serial = find(true)
	if !z.hitRipple(&burst, &b.ship, frame, *now, nil) {
		t.Fatal("jam failed after operator left")
	}
	z.advanceSignals(frame, *now)
	if b.canSense(burst.base.ID) || b.canSense("unrelated") || len(z.shocks) != 1 || w.loadedGrids.Load() != 1 {
		t.Fatal("burst allowed counterlock")
	}
	report := z.readSignals(b)
	if !report.Blind || !report.Jammed || report.In[0].Left != 200 || report.In[0].Effect != "rippleJammer" {
		t.Fatal(report)
	}
	// A simultaneous directed jammer must not re-enable its own lock.
	b.field.jams = append(b.field.jams, "progress")
	if b.canSense("progress") {
		t.Fatal("directed beam bypassed blackout")
	}
	frame += 16
	burst.serial = find(true)
	if !z.hitRipple(&burst, &b.ship, frame, *now, p) || len(z.shocks) != 1 {
		t.Fatal("duplicate jam")
	}
	if z.hitRipple(&rippleShot{base: burst.base, item: 5369, serial: find(false)}, &b.ship, frame, *now, p) {
		t.Fatal("unfavorable draw")
	}
	z.advanceSignals(frame+199, *now)
	if b.canSense(burst.base.ID) || b.field.in[0].Left != 1 {
		t.Fatal("bad renewal")
	}
	z.advanceSignals(frame+200, *now)
	if !b.canSense(burst.base.ID) || len(z.shocks) > 0 || w.loadedGrids.Load() != 0 {
		t.Fatal("lingering jam")
	}
	b.applyField(&signalField{jams: []string{"beam"}})
	if !b.canSense("beam") || b.canSense("other") {
		t.Fatal("directed jam lost counterlock")
	}
}

func TestRippleReacquireSeat(t *testing.T) {
	w, p, b, x, now := rippleWorld(t, "rippleWeb")
	z := p.grid
	stale := sendRipple(t, w, p, 0, b.position())
	first := chair(t, w, p)
	z.leaveDeck(p)
	w.Command(p.ID, deckWatch(p))
	next := chair(t, w, p)
	if first.Session == next.Session || next.Racks[0].Next != 120000 {
		t.Fatal(next)
	}
	w.Command(p.ID, stale)
	if len(z.ripples) != 1 || first.Spec.Energy != chair(t, w, p).Spec.Energy {
		t.Fatal("paid twice")
	}
	steps(w, 100)
	if b.field == nil || math.Abs(b.field.web-.45) > 1e-8 || len(z.shocks) != 1 {
		t.Fatal(b.field)
	}
	// A new field of the same type renews the old one. A focused web from
	// another emitter is stacked separately, with its own penalty.
	frame := w.frame + 50
	f := &rippleShot{base: z.posts[x.ID].Entity, item: 5366}
	if !z.hitRipple(f, &b.ship, frame, *now, p) || len(z.shocks) != 1 {
		t.Fatal("duplicate slow")
	}
	direct := &signalField{pull: []float64{.65}}
	mixed := z.shockSignals(frame, map[*Entity]*signalField{&b.ship: direct})[&b.ship]
	mixed.combine()
	if len(mixed.pull) != 2 || mixed.web <= .35*.45 || mixed.web >= .35 {
		t.Fatal("lost stacking", mixed)
	}
	z.advanceSignals(frame+199, *now)
	if b.field == nil || b.field.in[0].Left != 1 {
		t.Fatal("expired on handover")
	}
	z.advanceSignals(frame+200, *now)
	if b.field != nil || w.loadedGrids.Load() != 0 {
		t.Fatal("stale")
	}
}
