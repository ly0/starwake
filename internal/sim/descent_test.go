package sim

import (
	"bytes"
	"encoding/json"
	"math"
	"sync"
	"testing"
)

func flightCmd(p *pilot, mode string, value int) Command {
	a := Command{Op: "descent", Origin: p.sector + 1, Item: p.grid.info.Orbit, Mode: mode, Value: value}
	if p.nearFlight != nil {
		a.Ref = p.nearFlight.Ref
	}
	if mode == "launch" {
		a.Note = "acceptRisk"
		a.Value = p.Active
	}
	return a
}
func radio(w *World, p *pilot, mode string, v ...int) []byte {
	x := 0
	if len(v) > 0 {
		x = v[0]
	}
	return w.Command(p.ID, flightCmd(p, mode, x))
}
func aboveOrbit(t *testing.T, w *World, id string, index int) *pilot {
	t.Helper()
	p := join(t, w, id, 0)
	if p.Docked {
		w.Command(p.ID, Command{Op: "undock"})
	}
	b, ok := bodyAt(0, index)
	if !ok {
		t.Fatal(index)
	}
	transfer(t, w, p, b.orbit())
	return p
}
func rollOut(t *testing.T, w *World, p *pilot) *nearFlight {
	t.Helper()
	if res := radio(w, p, "launch"); p.nearFlight == nil || len(res) > 0 {
		t.Fatalf("launch %s %v %d %v", res, p.velocity, p.regenDelay, p.notices)
	}
	return p.nearFlight
}
func phaseBy(t *testing.T, w *World, p *pilot, phase string, ticks int) {
	t.Helper()
	for range ticks {
		if phase == "" && p.nearFlight == nil {
			return
		}
		if p.nearFlight != nil && p.nearFlight.Phase == phase {
			return
		}
		steps(w, 1)
	}
	if p.nearFlight == nil {
		if phase == "" {
			return
		}
		t.Fatal(phase, p.notices)
		return
	}
	if e := p.nearFlight; e.Phase != phase {
		t.Fatalf("expected %q, got %q, leg %d/%d, agl %.2f r %.2f %s %s", phase, e.Phase, e.Leg, e.Legs, e.Skids, e.Distance, e.Risk, e.Message)
	}
}
func TestDescentRevenue(t *testing.T) {
	w := New()
	w.hub.SurveySchool = true // Exercise the commissioned apron and its ground crew.
	p := aboveOrbit(t, w, "wader", 7)
	credits := p.Credits
	id := p.ID
	m := w.Command(id, flightCmd(p, "read", 0))
	if !bytes.Contains(m, []byte("descentChart")) || !json.Valid(m) {
		t.Fatalf("no plan %s", m)
	}
	e := rollOut(t, w, p)
	if e.world.Terrain != 7 || e.world.Start <= floatOrbit {
		t.Fatal(e.world.Name, e.world.Terrain, e.world.Start)
	}
	for i := 0; i < 30; i++ {
		prev := e.Height
		steps(w, 1)
		if e.Height >= prev || e.Height < floatOrbit {
			t.Fatal("pop in departure", i, e.Height)
		}
	}
	if e.Phase != "orbit" || e.Height != floatOrbit || e.Candidate != 3 {
		t.Fatal(e.landerState)
	}
	radio(w, p, "scan")
	steps(w, readFrames-1)
	if e.Seen.Seen != 0 || e.Reading != 3 {
		t.Fatal("instant reading", e.landerState)
	}
	steps(w, 1)
	if e.Seen.Seen != 1 || p.Credits != credits {
		t.Fatal("early payment", e.Seen)
	}
	radio(w, p, "course")
	phaseBy(t, w, p, "entry", 100)
	prev := e.Height
	for e.Phase == "entry" {
		steps(w, 1)
		if e.Height > prev+.6 || e.Height < e.Surface.Level || math.IsNaN(e.Speed) {
			t.Fatal(e.landerState)
		}
		prev = e.Height
	}
	if e.Phase != "air" || e.Distance > .001 || e.Risk != "" || e.Surface.Site != 0 {
		t.Fatal(e.landerState)
	}
	radio(w, p, "gear")
	steps(w, 5)
	if e.Gear <= 0 || e.Gear >= 1 || e.Phase != "settle" || e.Seen.Visits != 0 {
		t.Fatal("legs", e.landerState)
	}
	phaseBy(t, w, p, "ground", 20)
	if e.Skids != 0 || e.Seen.Ports != 1 || e.Seen.Visits != 1 || e.Gear != 1 {
		t.Fatal(e.landerState)
	}
	radio(w, p, "select", 8)
	radio(w, p, "scan")
	steps(w, readFrames)
	if e.Seen.Seen&32 == 0 {
		t.Fatal("first sample missing", e.landerState)
	}
	inv := e.world.tray()[0]
	if p.Load[inv.ID] != 0 {
		t.Fatal("teleported sample")
	}
	w = deckReload(t, w)
	p = w.registry[id]
	e = p.nearFlight
	if e == nil || e.Phase != "ground" || e.Seen.Seen != 33 || e.Reading != 0 || e.keys != 0 || e.Target != 8 {
		t.Fatal("deck restore", e)
	}
	radio(w, p, "return")
	phaseBy(t, w, p, "", 140)
	if p.Load[inv.ID] != inv.Units || p.Credits != credits+1450 || p.atlas[e.world.key()].Handed != 33 {
		t.Fatal("delivery", inv, p.Load[inv.ID], p.Credits, p.atlas)
	}
	radio(w, p, "return")
	w = deckReload(t, w)
	p = w.registry[id]
	if p.nearFlight != nil {
		t.Fatal("resumed after handover")
	}
	rollOut(t, w, p)
	steps(w, 30)
	radio(w, p, "direct")
	phaseBy(t, w, p, "air", 80)
	radio(w, p, "select", 8)
	radio(w, p, "scan")
	steps(w, readFrames)
	radio(w, p, "return")
	phaseBy(t, w, p, "", 160)
	if p.Load[inv.ID] != inv.Units || p.Credits != credits+1450 {
		t.Fatal("twice")
	}
	if dir := radio(w, p, "directory"); !bytes.Contains(dir, []byte(`"visits":1`)) {
		t.Fatal(string(dir))
	}
}
func TestDescentSharedOrbit(t *testing.T) {
	w := New()
	w.hub.SurveySchool = true // Exercise the commissioned apron and its ground crew.
	a := aboveOrbit(t, w, "egret", 3)
	b := aboveOrbit(t, w, "piper", 3)
	f := rollOut(t, w, a)
	g := rollOut(t, w, b)
	if a.grid != b.grid || a.grid.biota == nil || a.grid.info.Orbit != f.Way {
		t.Fatal("shared")
	}
	steps(w, 30)
	for _, p := range []*pilot{a, b} {
		radio(w, p, "direct")
	}
	steps(w, 76)
	z := a.grid
	if view := z.publicAir(a); len(view.Life) < 10 || len(view.Traffic) != 1 || view.Traffic[0].Name != "piper" {
		t.Fatal("other vehicles or life omitted")
	}
	owner := false
	w.Tick(func(id string, data []byte) {
		if id == a.ID && bytes.HasPrefix(data, []byte(`{"type":"self"`)) {
			var s Self
			if err := json.Unmarshal(data, &s); err != nil || s.Descent == nil || s.Descent.Ref != f.Ref {
				t.Error("lost owner flight", err)
			}
			owner = true
		}
	})
	if !owner {
		t.Fatal("no private packet")
	}
	radio(w, a, "gear")
	radio(w, b, "gear")
	if f.Phase != "settle" || g.Phase != "air" || g.Risk == "" {
		t.Fatal(f.Phase, g.Phase, g.Risk)
	}
	phaseBy(t, w, a, "ground", 19)
	w = deckReload(t, w)
	a = w.registry[a.ID]
	b = w.registry[b.ID]
	f, g = a.nearFlight, b.nearFlight
	if f == nil || g == nil || f.Phase != "ground" || g.Phase != "air" || a.grid != b.grid {
		t.Fatal("reloaded")
	}
	radio(w, a, "input", advanceBit)
	steps(w, 20)
	radio(w, b, "gear")
	phaseBy(t, w, b, "ground", 19)
	if f.Phase != "air" || g.Seen.Ports != 1 {
		t.Fatal(f.Phase, g.landerState)
	}
}
func TestDescentEligibility(t *testing.T) {
	w := New()
	p := join(t, w, "dark", 0)
	denied := func(c Command) {
		t.Helper()
		data := w.Command(p.ID, c)
		if p.nearFlight != nil || !bytes.Contains(data, []byte("descentDenied")) {
			t.Fatalf("accepted %+v %s", c, data)
		}
	}
	denied(flightCmd(p, "launch", 0))
	b, _ := bodyAt(0, 0)
	transfer(t, w, p, b.orbit())
	denied(flightCmd(p, "launch", 0))
	b, _ = bodyAt(0, 4)
	p.Energy = 100
	transfer(t, w, p, b.orbit())
	c := flightCmd(p, "launch", 0)
	c.Note = ""
	denied(c)
	c = flightCmd(p, "launch", 0)
	c.Item++
	denied(c)
	c = flightCmd(p, "launch", 0)
	c.Value++
	denied(c)
	p.regenDelay = 4
	denied(flightCmd(p, "launch", 0))
	steps(w, 5)
	e := rollOut(t, w, p)
	steps(w, 30)
	if e.world.solid() {
		t.Fatal("expected gas")
	}
	for _, mode := range []string{"direct", "gear", "point", "course"} {
		radio(w, p, mode)
		steps(w, 2)
		if e.Phase != "orbit" {
			t.Fatal("landed on gas", mode)
		}
	}
	from := p.grid.info.Orbit
	for _, c := range []Command{
		{Op: "transferOrbit", Value: 0, Origin: 1, Item: from},
		{Op: "eject", Value: from, Mode: "space", Origin: 1, Item: p.Active},
		{Op: "explore", Mode: "warp", Target: "void", Origin: 1, Item: from},
		{Op: "operations", Mode: "deploy"},
		{Op: "jump", Value: 1}, {Op: "attack", Target: "guard"},
	} {
		w.Command(p.ID, c)
		if p.Action != "idle" || p.inCapsule() || p.grid.info.Orbit != from || p.nearFlight != e {
			t.Fatal("second helm", c)
		}
	}
	c = flightCmd(p, "input", advanceBit)
	c.Ref++
	w.Command(p.ID, c)
	steps(w, 1)
	if e.keys != 0 || e.Speed != 0 {
		t.Fatal("old input")
	}
	hp := p.Hull + p.Shield
	p.grid.hitPilot(p, 16, &Entity{ID: "ambush", Name: "袭击者", Kind: "pirate"})
	if p.nearFlight != nil || p.Hull+p.Shield >= hp || p.Descent != nil {
		t.Fatal("no emergency cut")
	}
	denied(flightCmd(p, "launch", 0))
}
func TestDescentFlightManual(t *testing.T) {
	w := New()
	w.hub.SurveySchool = true // Exercise the commissioned apron and its ground crew.
	p := aboveOrbit(t, w, "geodesy", 5)
	e := rollOut(t, w, p)
	steps(w, 30)
	radio(w, p, "direct")
	steps(w, 15)
	radio(w, p, "brake")
	phaseBy(t, w, p, "orbit", 66)
	radio(w, p, "direct")
	phaseBy(t, w, p, "air", 76)
	start := e.At
	radio(w, p, "input", advanceBit)
	steps(w, 1)
	speed := e.Speed
	if speed <= 0 || speed > 16 {
		t.Fatal("thrust step", speed)
	}
	steps(w, 6)
	if e.keys != 0 || e.Speed <= speed || e.Speed >= 296 {
		t.Fatal("input not physical", e.Speed, e.keys)
	}
	radio(w, p, "brake")
	before := e.Speed
	steps(w, 1)
	if e.Speed == 0 || e.Speed >= before {
		t.Fatal("instant stop")
	}
	for i := 0; i < 60; i++ {
		if i%2 == 0 {
			radio(w, p, "input", advanceBit|boostBit|lowerBit)
		}
		steps(w, 1)
		if e.Phase != "air" || e.Height < e.Surface.Level+footHeight-.1 || math.IsNaN(e.Height) {
			t.Fatal(i, e.landerState)
		}
	}
	if r, _ := e.At.fix(start, e.world.Radius); r < 1820 || e.Heat < 42 {
		t.Fatal("no progress", r, e.Heat)
	}
	radio(w, p, "brake")
	steps(w, 20)
	radio(w, p, "select", 2)
	radio(w, p, "course")
	phaseBy(t, w, p, "entry", 190)
	phaseBy(t, w, p, "air", 77)
	if e.Distance > .05 || e.Surface.Site != 2 || e.Risk != "" {
		t.Fatal(e.landerState)
	}
	radio(w, p, "orbit")
	phaseBy(t, w, p, "orbit", 63)
	radio(w, p, "select", 7)
	radio(w, p, "course")
	steps(w, 125)
	if e.Distance > 1 || e.Phase != "orbit" {
		t.Fatal("signal", e.landerState)
	}
}
func TestDescentSnapshot(t *testing.T) {
	w := New()
	p := aboveOrbit(t, w, "jet", 7)
	e := rollOut(t, w, p)
	steps(w, 30)
	radio(w, p, "scan")
	before := p.profile()
	var wg sync.WaitGroup
	wg.Add(1)
	go func() {
		defer wg.Done()
		for range 25 {
			if !json.Valid(w.Save(p.ID)) {
				t.Error("bad snapshot")
			}
		}
	}()
	steps(w, 16)
	wg.Wait()
	if before.SurveyAtlas.Entries[e.world.key()].Seen != 0 || e.Seen.Seen == 0 {
		t.Fatal("torn cut")
	}
	u := *before.SurveyAtlas.Flying
	u.Height = 1e20
	before.SurveyAtlas.Flying = &u
	if before.SurveyAtlas.valid() {
		t.Fatal("unbounded altitude")
	}
}
