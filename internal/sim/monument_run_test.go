package sim

import (
	"math"
	"testing"
)

func TestMonumentFlights(t *testing.T) {
	// Check the regular training charts and the more restrictive case of
	// the A-01 cargo terminal being built at the same time. A local course
	// alone cannot validate the orbital leg or clear the freight rim.
	designs := make(map[string]bool)
	for key, drill := range trainingFields {
		b, _ := bodyAt(drill.realm, drill.body)
		c := flightChart(b)
		school := c.monuments(monumentStates{}, true)
		if !c.solid() {
			if len(school) != 0 {
				t.Fatal(key, "surface installations without a floor")
			}
			continue
		}
		if len(school) != 9 {
			t.Fatal(key, "incomplete demonstration", len(school))
		}
		for _, m := range school {
			if m.Ancient || m.Stage != liveSite || len(m.Parts) == 0 || m.Name == "" {
				t.Fatal(key, "missing operating design", m.Index)
			}
			designs[m.Name] = true
		}
		c.Terminal = freightTerminal(c)
		for kind := 1; kind <= 3; kind++ {
			c.Ports = &landingPermit{Built: 7, Open: 7}
			codes := monumentStates{}
			for i := range codes {
				codes[i] = uint8(4*liveSite + kind)
			}
			c.Monuments = c.monuments(codes, false)
			if c.Moon {
				if len(c.Monuments) != 0 {
					t.Fatal("private teaching port leaked onto a moon")
				}
				c.Ports = nil
				c.Monuments = school
				if kind > 1 {
					continue
				}
			}
			for _, m := range c.Monuments {
				area := (m.Index - 1) / 3
				pad := c.Sites[area]
				e := &nearFlight{world: c}
				e.At, e.Height = c.Home, c.Start
				e.leg("depart", c.Home, floatOrbit, 30)
				e.Vista, e.Target, e.Auto = m.Index, area, true
				e.guide(nil)
				if e.Focus != m.Entry || e.Focus.At == m.At {
					t.Fatal("target is not the safe gate")
				}
				for j := 0; j < 465 && e.Legs > 0; j++ {
					e.flyLeg(nil, 12)
					e.guide(nil)
				}
				if e.run == nil || e.Phase != "air" || e.Circuit != 1 || e.Vista != m.Index {
					t.Fatal(key, m.Name, m.Index, "orbital approach", e.Message)
				}
				if e.beginCircuit() != "" || e.Circuit != -1 {
					t.Fatal("pause")
				}
				for range 10 {
					e.circuitTick()
				}
				if e.run == nil || e.run.along != 0 || e.beginCircuit() != "" {
					t.Fatal("pause drift")
				}
				var legs int
				for j := 0; j < 9000 && e.run != nil; j++ {
					legs |= 1 << e.Circuit
					if !e.circuitTick() || math.IsNaN(e.Height+e.Yaw+e.Pitch+e.Bank) {
						t.Fatal(key, m.Index, "lost control", j)
					}
				}
				gap, _ := e.At.fix(pad.At, c.Radius)
				if e.Vista != 0 || e.Circuit != 0 || e.Circuited || e.Auto || e.GroundSpeed != 0 || gap > 1 || legs != 510 {
					t.Fatalf("%s %d %s gap %.1f legs %b %s", key, m.Index, m.Name, gap, legs, e.Message)
				}
				e.Skids = 86
				if e.visit(0) == "" || e.visit(10) == "" || e.visit(m.Index) != "" || e.run == nil {
					t.Fatal(key, m.Index, "could not start from the district")
				}
				e.armBrake()
				if e.Vista != 0 || e.Circuit != 0 || e.run != nil || e.Auto {
					t.Fatal("manual takeover left a tour pending")
				}
			}
		}
	}
	if len(designs) != 18 {
		t.Fatal("missing terrain designs", len(designs))
	}
}

func TestMonumentRidge(t *testing.T) {
	// The mountain beyond the final condenser rib stands over two
	// kilometres above the valley. The inbound slope must fit under it.
	b, _ := bodyAt(3550, 10)
	c := flightChart(b)
	c.Ports = &landingPermit{Built: 7, Open: 7}
	c.Terminal = freightTerminal(c)
	c.Monuments = c.monuments(monumentStates{4: liveSite*4 + 2}, false)
	m := c.monument(5)
	if m == nil || m.visitRun(c, m.local(c, m.Entry.At, m.Entry.H)) == nil {
		t.Fatal("obstructed entry in mountain valley")
	}
}

func TestMonumentClearance(t *testing.T) {
	b, _ := bodyAt(0, 3)
	c := flightChart(b)
	c.Terminal = freightTerminal(c)
	c.Ports = &landingPermit{Built: 1, Open: 0}
	c.Monuments = c.monuments(monumentStates{}, false)
	m := c.monument(1)
	if m == nil || !m.Ancient || m.Stage != ruinSite {
		t.Fatal("missing natural ruin")
	}
	e := &nearFlight{world: c}
	// A pin requests a safe hover and keeps the pilot in command.
	e.At, e.Height, e.Target, e.Mark, e.Auto = c.Home, floatOrbit, markSlot, m.Entry.At, true
	e.stage("orbit")
	e.guide(nil)
	e.orbitalRoute()
	for j := 0; j < 465 && e.Legs > 0; j++ {
		e.flyLeg(nil, 12)
		e.guide(nil)
	}
	if gap, _ := e.At.fix(m.Entry.At, c.Radius); gap > 1 || e.Height < m.Entry.H-.1 || e.Phase != "air" || e.run != nil || e.Vista != 0 || e.Auto {
		t.Fatal("pinned gate", gap, e.Height, e.Phase, e.Message)
	}
	e.At, e.Height = m.Entry.At, m.Entry.H
	e.stage("air")
	e.Skids = 115
	if why := e.visit(1); why != "" {
		t.Fatal("a closed port blocked wilderness", why)
	}
	e.armBrake()
	from, h := m.world(c, axis3{0, 645, 0})
	to, k := m.world(c, axis3{2000, 645, 0})
	if !c.terminalHit(from, h, to, k) || c.terminalHit(from, h, from, h) {
		t.Fatal("solid column or open passage")
	}
	e.At, e.Height = from, h
	if e.visit(1) == "" {
		t.Fatal("initiated inside the works")
	}
	e.stage("orbit")
	e.At, e.Height = c.Home, floatOrbit
	if e.visit(1) != "" || e.Legs == 0 || !e.Auto || e.visit(1) == "" {
		t.Fatal("orbital selection")
	}
}

func TestMonumentSeries(t *testing.T) {
	for key, drill := range trainingFields {
		b, _ := bodyAt(drill.realm, drill.body)
		c := flightChart(b)
		if !c.solid() {
			continue
		}
		c.Monuments = c.monuments(monumentStates{}, true)
		c.Terminal = freightTerminal(c)
		c.Ports = &landingPermit{Built: 7, Open: 7}
		for _, m := range c.Monuments {
			series := c.series(m.Index)
			if len(series) != 3 || series[0] != m.Index || series[2] == series[1] {
				t.Fatal("sequence", key, series)
			}
			e := &nearFlight{world: c}
			e.At, e.Height = m.Entry.At, m.Entry.H
			e.stage("air")
			e.Series = series
			if why := e.beginVisit(m.Index); why != "" {
				t.Fatal(key, m.Index, why)
			}
			if len(e.Series) != 3 {
				t.Fatal("route was lost")
			}
			pos := 0
			left := e.TourLeft
			if left < 60000 {
				t.Fatal("route only reported a single leg", left)
			}
			var slow int
			for j := 0; j < 18000 && e.run != nil; j++ {
				if !e.circuitTick() {
					t.Fatal("stop")
				}
				if e.TourLeft > left || e.TourLeft < 0 {
					t.Fatal("distance to go", e.TourLeft, left)
				}
				left = e.TourLeft
				if e.Vista == 0 {
					break
				}
				if e.Vista != series[pos] {
					pos++
					if pos > 2 || e.Vista != series[pos] || e.Circuit != 9 {
						t.Fatal("missed transfer", key, series, e.Vista, e.Circuit)
					}
				}
				if e.Circuit == 9 && e.GroundSpeed < 5 {
					slow++
				}
				if e.Circuit == 9 && (math.Abs(e.VSpeed) > 56 || e.GroundSpeed > 132) {
					t.Fatal("transfer jump", key, m.Index, e.GroundSpeed, e.VSpeed)
				}
			}
			pad := c.Sites[(m.Index-1)/3]
			gap, _ := e.At.fix(pad.At, c.Radius)
			if pos != 2 || gap > 1 || e.Auto || e.Vista != 0 || len(e.Series) != 0 || e.Circuit != 0 || e.TourLeft != 0 || slow != 0 {
				t.Fatal("incomplete flight", key, m.Index, pos, slow, gap, e.Message)
			}
		}
	}
}

func TestMonumentSeriesLaunch(t *testing.T) {
	w := New()
	p := aboveOrbit(t, w, "crew", 3)
	q := flightCmd(p, "launch", 0)
	q.Pulse = 2
	q.Lane = 1
	if len(w.Command(p.ID, q)) == 0 || p.nearFlight != nil {
		t.Fatal("only one ruin in this district")
	}
	w.hub.SurveySchool = true
	if raw := w.Command(p.ID, q); len(raw) != 0 || p.nearFlight == nil {
		t.Fatal("cannot launch", string(raw))
	}
	e := p.nearFlight
	for j := 0; j < 650 && e.Circuit == 0; j++ {
		steps(w, 1)
	}
	if e.Circuit != 1 || len(e.Series) != 3 {
		t.Fatal("lost route during descent", e.Circuit, e.Series)
	}
	e.armBrake()
	if len(e.Series) != 0 || e.Vista != 0 || e.run != nil || e.TourLeft != 0 {
		t.Fatal("route survived takeover")
	}
}
