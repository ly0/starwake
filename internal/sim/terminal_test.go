package sim

import (
	"math"
	"testing"
)

func tidalChart(t *testing.T) *descentChart {
	t.Helper()
	b, ok := bodyAt(0, 3)
	if !ok {
		t.Fatal("missing charter sea")
	}
	c := flightChart(b)
	c.Terminal = freightTerminal(c)
	c.Ports = &landingPermit{Built: 1}
	return c
}

func TestTerminalEnvelopes(t *testing.T) {
	c := tidalChart(t)
	f := c.terminal()
	if f == nil || len(f.Parts) < 32 {
		t.Fatal("missing structure")
	}
	for _, b := range f.Parts {
		p := axis3{b.Center[0], b.Center[1], b.Center[2]}
		at, h := f.world(c, p)
		if f.local(c, at, h).sub(p).length() > 1e-6 {
			t.Fatal("frame drift", b.Kind)
		}
		for i, v := range b.axes {
			if math.Abs(v.length()-1) > 1e-10 || math.Abs(v.dot(b.axes[(i+1)%3])) > 1e-10 {
				t.Fatal("nonorthogonal", b.Kind)
			}
		}
		if f.sweep(p, p, flightSpan) != 0 {
			t.Fatal("unprotected centre", b.Kind)
		}
	}
	for i, row := range []struct {
		from, to axis3
		hit      bool
	}{
		{axis3{0, 225, 0}, axis3{0, 225, -5940}, false},
		{axis3{0, 384, -917}, axis3{0, 384, -2194}, true},
		{axis3{0, 384, -2194}, axis3{0, 384, -917}, true},
		{axis3{-2950, 222, -3260}, axis3{2950, 222, -3260}, false},
		{axis3{-2950, 222, -2585}, axis3{2950, 222, -2585}, true},
		{axis3{0, 225, -3260}, axis3{0, 682, -3260}, false},
		{axis3{0, 225, -3260}, axis3{0, 724, -3260}, true},
		{axis3{0, 377, 0}, axis3{0, 4555, 0}, false},
		{axis3{490, 607, -2910}, axis3{743, 609, -2033}, true},
		{axis3{0, 8055, -3600}, axis3{0, 8055, -2855}, true},
		{axis3{440, 1745, -3260}, axis3{440, 1745, -3230}, false},
		{axis3{735, 1000, -2560}, axis3{735, 1000, -2695}, false},
		{axis3{735, 1000, -2510}, axis3{735, 1000, -3110}, true},
		{axis3{0, 374, -1470}, axis3{0, 374, -1470}, true},
		// A wing can clear the top lip on this tangent, then contact
		// the projecting distillation pipes on the same pass lower down.
		{axis3{2128, 1110, -1920}, axis3{2128, 1110, -2990}, false},
		{axis3{2128, 654, -1920}, axis3{2128, 654, -2990}, true},
		{axis3{-2128, 1110, -1920}, axis3{-2128, 1110, -2990}, false},
		{axis3{-2128, 654, -2990}, axis3{-2128, 654, -1920}, true},
	} {
		a, h := f.world(c, row.from)
		b, k := f.world(c, row.to)
		if c.terminalHit(a, h, b, k) != row.hit {
			t.Errorf("sweep %d, hit should be %v", i, row.hit)
		}
	}
	for _, ports := range []*landingPermit{nil, {}, {Built: 6}} {
		c.Ports = ports
		if c.terminal() != nil {
			t.Fatal("phantom terminal")
		}
	}
}
func TestTerminalProduction(t *testing.T) {
	// Load the same disposable world as the flight school. Both the
	// circuit and its rehearsal delay must fit in real storage capacity.
	deck, err := NewRehearsal("tidal")
	if err != nil {
		t.Fatal(err)
	}
	names := map[string]string{}
	for i, k := range deck.IDs {
		names[k] = deck.Names[i]
	}
	w := New()
	if err := w.Restore(deck.Ledger, names); err != nil {
		t.Fatal(err)
	}
	c := tidalChart(t)
	d := w.hub.district(c.Realm, c.Body)
	_, s, m := d.lot(0)
	if s == nil || m == nil {
		t.Fatal("missing works at A-01")
	}
	v := m.spec(c.Realm, c.Body, siteGrid(c.Sites[0]))
	now := w.now()
	for sec := int64(0); sec <= 900; sec += 10 {
		load := m.skyline(c, 0, now+sec)
		if load&(1<<13) == 0 || load&(1<<12) == 0 {
			t.Fatalf("idle furnace at %d s, flags %d", sec, load)
		}
	}
	after := m.settle(v, now+900)
	before := m.settle(v, now)
	if before.Stock <= 0 || after.Stock <= before.Stock || after.Stock >= v.StoreLimit {
		t.Fatalf("output %d -> %d, storage %d", before.Stock, after.Stock, v.StoreLimit)
	}
	t.Logf("at login %d -> 15 minutes later %d / %d", before.Stock, after.Stock, v.StoreLimit)
}

func TestTerminalWellClearance(t *testing.T) {
	f := tidalChart(t).terminal()
	for _, hand := range []float64{-1, 1} {
		for i := range 48 {
			a := float64(i) * 2 * math.Pi / 48
			at := axis3{1840*hand + 257*math.Sin(a), 1308, -2540 + 257*math.Cos(a)}
			if f.sweep(at, at.add(axis3{0, 717, 0}), flightSpan) < 1 {
				t.Errorf("obstructed exhaust side %v at %v", hand, i)
			}
		}
	}
}

func TestTerminalPilotage(t *testing.T) {
	c := tidalChart(t)
	f := c.terminal()
	z := &sector{}
	for i, start := range []axis3{{0, 196, -600}, {0, 390, -806}, {780, 479, -1900}, {0, 370, -3260}} {
		e := &nearFlight{world: c}
		e.At, e.Height = f.world(c, start)
		e.stage("air")
		e.Yaw = f.Bearing
		z.landingRadio(e)
		stop := false
		for range 72 {
			a, h := e.At, e.Height
			e.Tick++
			if i == 3 {
				e.controls(raiseBit)
			} else {
				e.controls(advanceBit | boostBit)
			}
			e.pilotage()
			z.landingRadio(e)
			if c.terminalHit(a, h, e.At, e.Height) {
				t.Fatal("tunnelled", i, e.Tick)
			}
			if e.Throttle == 0 && e.VSpeed == 0 && e.Speed == 0 {
				stop = true
				break
			}
		}
		at := f.local(c, e.At, e.Height)
		if i == 0 {
			if stop || at.z > -5350 {
				t.Errorf("through run blocked %v", at)
			}
		} else {
			if !stop {
				t.Errorf("no brake at wall %d %v", i, at)
			}
			for j := range 20 {
				e.Tick++
				if i == 3 {
					e.controls(lowerBit)
				} else {
					e.controls(reverseBit)
				}
				e.pilotage()
				z.landingRadio(e)
				if c.terminalHit(e.At, e.Height, e.At, e.Height) {
					t.Fatal("stuck", i, j)
				}
			}
			if f.local(c, e.At, e.Height).sub(at).length() < 68 {
				t.Errorf("no way back %d", i)
			}
		}
	}
}
func TestTerminalOrbitClearance(t *testing.T) {
	c := tidalChart(t)
	f := c.terminal()
	for _, start := range []axis3{{0, 212, -1500}, {0, 467, -3260}, {-465, 1701, -3260}, {105, 321, -5020}} {
		e := &nearFlight{world: c}
		e.At, e.Height = f.world(c, start)
		e.Yaw = f.Bearing
		e.stage("air")
		e.rise()
		if e.Phase != "lift" || e.to == e.At {
			t.Fatalf("no egress %v %v", start, e.Phase)
		}
		for range 302 {
			a, h := e.At, e.Height
			e.flyLeg(nil, 0)
			if c.terminalHit(a, h, e.At, e.Height) || e.Phase == "air" {
				t.Fatal("blocked climb", start)
			}
			if e.Phase == "orbit" {
				break
			}
		}
		if e.Phase != "orbit" {
			t.Fatal("stranded", start)
		}
	}
}
func TestTerminalCommission(t *testing.T) {
	w, p, clock := fleetOwner(t)
	u := aboveOrbit(t, w, "explorer", 3)
	e := rollOut(t, w, u)
	c := e.world
	if c.terminal() != nil || c.Terminal == nil {
		t.Fatal("unbuilt")
	}
	e.stage("air")
	e.At, e.Height = c.Terminal.world(c, axis3{0, 377, -1500})
	x := customsLanding(t, w, p, clock, 3)
	openLanding(t, w, p, clock, x, 0)
	steps(w, 5)
	if !e.construction || e.world.terminal() != nil {
		t.Fatal("bridge formed around pilot")
	}
	e.At, e.Height = c.Terminal.world(c, axis3{0, 159, -1150})
	steps(w, 5)
	if e.construction || e.world.terminal() == nil {
		t.Fatal("failed to commission after exit")
	}
	// A disabled berth must not let a visitor fly through the building.
	e.world.Ports.Open = 0
	e.At, e.Height = c.Terminal.world(c, axis3{0, 377, -915})
	e.leg("entry", c.Sites[0].At, 400, 10)
	e.to, e.goal = c.Terminal.world(c, axis3{0, 377, -1900})
	e.span, e.course = e.At.fix(e.to, c.Radius)
	for i := 0; i < 10 && e.Phase == "entry"; i++ {
		e.flyLeg(u, *clock)
	}
	if e.Phase != "air" || e.Height < 300 || c.Terminal.local(c, e.At, e.Height).z < -1400 {
		t.Fatal("guided entry through deck")
	}
}

func TestTerminalFarApproach(t *testing.T) {
	for _, q := range [][2]int{{0, 1}, {0, 2}, {0, 3}, {0, 5}, {0, 7}, {1, 2}} {
		b, _ := bodyAt(q[0], q[1])
		c := flightChart(b)
		c.Terminal = freightTerminal(c)
		c.Ports = &landingPermit{Built: 1, Open: 1}
		f := c.Terminal
		for i := 0; i < 10; i++ {
			e := &nearFlight{world: c}
			e.At = c.Home.offsetMeters(float64(i-4)*38400, float64(i%3-1)*151000, c.Radius)
			e.Yaw = float64(i) * .81
			e.Height = floatOrbit
			e.stage("orbit")
			e.Auto = true
			e.guide(nil)
			e.orbitalRoute()
			for tick := 0; tick < 240 && (e.Phase == "entry" || e.Phase == "coast"); tick++ {
				at, h := e.At, e.Height
				e.flyLeg(nil, 0)
				if c.terminalHit(at, h, e.At, e.Height) {
					t.Fatal("intercept", q, i, tick)
				}
			}
			if d, _ := e.At.fix(c.Home, c.Radius); e.Phase != "air" || d > .04 || math.Abs(wrapped(e.Yaw-f.Bearing)) > .07 {
				t.Fatal("wrong approach", q, i, e.Phase, e.Message, f.local(c, e.At, e.Height))
			}
		}
	}
}
