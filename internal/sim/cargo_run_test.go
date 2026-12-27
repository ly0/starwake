package sim

import (
	"math"
	"testing"
)

func harborStart(c *descentChart) *nearFlight {
	e := &nearFlight{world: c}
	e.stage("air")
	e.At = c.Home
	e.Height = c.Sites[0].H + deckRise + footHeight + 86
	e.Yaw = c.Terminal.Bearing
	(&sector{}).landingRadio(e)
	return e
}

func TestCargoFlight(t *testing.T) {
	c := tidalChart(t)
	e := harborStart(c)
	if why := e.beginCircuit(); why != "" {
		t.Fatal(why)
	}
	run := e.run
	t.Log("route metres", run.path[len(run.path)-1].length, "samples", len(run.path))
	defer func() {
		if t.Failed() {
			t.Log("at", run.cursor, run.along, e.At, e.Circuit, e.Message)
		}
	}()
	var seen int
	var maxspeed, vert, peak, bank, accel, turn, low float64
	low = math.Inf(1)
	z := &sector{}
	for e.run != nil && e.Tick < 4230 {
		e.Tick++
		prev := e.landerState
		if !e.circuitTick() {
			t.Fatal("no route")
		}
		if e.Circuit != 0 {
			seen |= 1 << e.Circuit
		}
		z.landingRadio(e)
		if c.terminalHit(prev.At, prev.Height, e.At, e.Height) || e.Skids < 42 {
			t.Fatalf("hit %d h=%.3f", e.Tick, e.Skids)
		}
		maxspeed = max(maxspeed, e.GroundSpeed)
		peak = max(peak, e.Height)
		bank = max(bank, math.Abs(e.Bank))
		low = min(low, e.Skids)
		vert = max(vert, math.Abs(e.VSpeed))
		turn = max(turn, math.Abs(wrapped(e.Yaw-prev.Yaw))/flightStep)
		accel = max(accel, math.Abs(e.VSpeed-prev.VSpeed)/flightStep)
	}
	t.Log("seconds", float64(e.Tick)*flightStep, "lanes", seen, "speed", maxspeed, "vert", vert, "peak", peak, "roll", bank, "turn", turn, "low", low, "vertical accel", accel)
	if e.Auto || !e.Circuited || e.Circuit != 0 || e.Tick > 4000 || e.Tick < 1100 || seen != 510 || peak < 3500 || maxspeed > 125 || vert > 67 || bank > .5 || turn > .65 {
		t.Fatal("flight envelope")
	}
	if d, _ := e.At.fix(c.Home, c.Radius); d > .01 || e.GroundSpeed != 0 || e.Phase != "air" {
		t.Fatal("handoff", d)
	}
}

func TestCargoControl(t *testing.T) {
	c := tidalChart(t)
	e := harborStart(c)
	z := &sector{}
	toggle := func() {
		t.Helper()
		if why := z.groundOrder(e, Command{Mode: "circuit"}); why != "" {
			t.Fatal(why)
		}
	}
	tick := func(n int) {
		for range n {
			e.Tick++
			if !e.circuitTick() {
				e.pilotage()
			}
			e.guide(nil)
			z.landingRadio(e)
		}
	}
	e.Yaw = wrapped(e.Yaw + math.Pi - .04)
	toggle()
	tick(185)
	if e.GroundSpeed < 30 {
		t.Fatal("not underway")
	}
	toggle()
	tick(38)
	before := e.At
	tick(30)
	if !e.Auto || e.Circuit >= 0 || e.Speed != 0 || e.At != before {
		t.Fatal("station keeping", e.Speed, e.run == nil, e.Auto, e.Circuit, e.At, before, e.Skids, e.Message)
	}
	toggle()
	tick(27)
	if e.GroundSpeed < 23 || !e.Auto || e.Circuit <= 0 {
		t.Fatal("no resume")
	}
	here := e.At
	e.controls(rightBit)
	tick(1)
	d, _ := here.fix(e.At, c.Radius)
	if e.Circuited || d > 29 || e.Circuit != 0 || e.Auto || e.Side < 4 || e.run != nil {
		t.Fatal("no immediate pilot takeover", d, e.Side)
	}
	if why := e.beginCircuit(); why == "" {
		t.Fatal("restart away from apron")
	}
	e = harborStart(c)
	e.stage("ground")
	e.Height = c.Sites[0].H + deckRise + footHeight
	z.landingRadio(e)
	toggle()
	for range 16 {
		e.flyLeg(nil, 0)
		z.landingRadio(e)
	}
	if e.Phase != "air" || e.Circuit == 0 {
		t.Fatal("ground departure", e.Message)
	}
	tick(25)
	z.groundOrder(e, Command{Mode: "brake"})
	if e.Auto || e.run != nil || e.Circuit != 0 {
		t.Fatal("brake")
	}
	e = harborStart(c)
	toggle()
	tick(130)
	z.groundOrder(e, Command{Mode: "orbit"})
	if e.run != nil || e.Circuit != 0 || e.Phase == "air" {
		t.Fatal("orbit")
	}
	e = harborStart(c)
	c.Ports.Built = 0
	if e.beginCircuit() == "" || e.Auto {
		t.Fatal("unbuilt")
	}
}

func TestCargoTerrains(t *testing.T) {
	seen := 0
	for star := 0; star < 48 && seen != 189; star++ {
		for i := 1; i <= 12; i++ {
			r := [2]int{star, i}
			b, ok := bodyAt(r[0], r[1])
			if !ok || b.Moon != 0 || b.Terrain == 6 || b.Terrain == 1 || seen&(1<<b.Terrain) != 0 {
				continue
			}
			seen |= 1 << b.Terrain
			c := flightChart(b)
			c.Terminal = freightTerminal(c)
			c.Ports = &landingPermit{Built: 1, Open: 1}
			if c.Terminal == nil {
				t.Fatal(r)
			}
			e := harborStart(c)
			if why := e.beginCircuit(); why != "" {
				t.Errorf("blocked %v datum %.1f reason %s", r, c.Terminal.Datum, why)
				continue
			}
			for range 3400 {
				if e.run == nil {
					break
				}
				e.Tick++
				e.circuitTick()
			}
			d, _ := e.At.fix(c.Home, c.Radius)
			t.Log("terrain", c.Terrain, "ticks", e.Tick, "return", d)
			if e.run != nil || d > .01 || e.Tick < 1100 {
				t.Errorf("did not complete %v, tick %d", r, e.Tick)
			}
		}
	}
	if seen != 189 {
		t.Fatal("climates", seen)
	}
}
