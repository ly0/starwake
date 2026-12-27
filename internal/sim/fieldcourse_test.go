package sim

import (
	"math"
	"testing"
)

func flightArrives(t *testing.T, w *World, p *pilot, phase string, frames int) {
	t.Helper()
	for range frames {
		e := p.nearFlight
		if e == nil {
			t.Fatal("flight stopped")
		}
		if e.Phase == phase && !e.Auto && e.Legs == 0 {
			return
		}
		steps(w, 1)
		if !e.At.good() || math.IsNaN(e.Height) || math.IsNaN(e.Yaw) || math.IsInf(e.Speed, 0) {
			t.Fatal("invalid course", e.landerState)
		}
		if e.upGround() && e.Skids < -.67 {
			t.Fatal("ground impact", e.landerState)
		}
	}
	e := p.nearFlight
	t.Fatalf("no %s at target %d %s (%d) speed %.1f vertical %.1f distance %.1f agl %.1f auto %t", phase, e.Target, e.Phase, e.Tick, e.Speed, e.VSpeed, e.Distance, e.Skids, e.Auto)
}

func TestDescentEntireSurvey(t *testing.T) {
	for _, index := range []int{1, 3, 5, 7, 10, 11} {
		t.Run(string(rune('A'+index)), func(t *testing.T) {
			w := New()
			w.hub.SurveySchool = true // Full survey course with all three teaching ports.
			p := aboveOrbit(t, w, "traveller", index)
			order := flightCmd(p, "launch", 0)
			order.Slot = 3
			order.Pulse = 1
			w.Command(p.ID, order)
			e := p.nearFlight
			if e == nil || !e.Auto || e.Target != 3 {
				t.Fatal("initial autoguidance")
			}
			before := p.Credits
			for slot := 3; slot <= 12; slot++ {
				at := "orbit"
				if slot >= 8 {
					at = "air"
				}
				if slot > 3 {
					radio(w, p, "select", slot)
					radio(w, p, "course")
				}
				flightArrives(t, w, p, at, 417)
				if e.Target != slot || e.Err != "" || e.Candidate != slot || e.Range > withinField(slot) {
					t.Fatalf("cannot read %d %d %.1f agl %.1f %s", slot, e.Candidate, e.Range, e.Skids, e.Err)
				}
				radio(w, p, "scan")
				steps(w, readFrames)
				if e.Seen.Seen != 1<<(slot-2)-1 || p.Credits != before {
					t.Fatal("incorrect research handover", e.Seen)
				}
			}
			for i := 0; i <= 2; i++ {
				radio(w, p, "select", i)
				radio(w, p, "course")
				flightArrives(t, w, p, "air", 423)
				radio(w, p, "gear")
				phaseBy(t, w, p, "ground", 52)
				if e.Seen.Visits != i+1 || e.Surface.Site != i {
					t.Fatal(e.landerState)
				}
			}
			radio(w, p, "return")
			phaseBy(t, w, p, "", 214)
			report := p.atlas[e.world.key()]
			if report.Ports != 7 || report.Handed != 1023 || p.Credits != before+9750 {
				t.Fatal("missing final handover", report, p.Credits-before)
			}
			for _, meta := range e.world.tray() {
				if p.Load[meta.ID] != meta.Units {
					t.Fatal(meta, p.Load[meta.ID])
				}
			}
			t.Logf("%s terrain %d %d frames complete", e.world.Name, e.world.Terrain, e.Tick)
		})
	}
}
func TestDescentFreeLanding(t *testing.T) {
	w := New()
	p := aboveOrbit(t, w, "windward", 7)
	e := rollOut(t, w, p)
	steps(w, 30)
	c := e.world
	// Near the real apron, outside both the pad and the tower exclusion areas.
	var pos globePoint
	for n := range 400 {
		a := float64(n) * 2.4
		q := c.Home.offsetMeters(83*math.Sin(a), 83*math.Cos(a), c.Radius)
		valid := true
		for heading := range 8 {
			v := c.surveyLanding(q, float64(heading)*math.Pi/4)
			if v.Block != "" || v.Site >= 0 {
				valid = false
				break
			}
		}
		if valid {
			pos = q
			break
		}
	}
	if pos == (globePoint{}) {
		t.Fatal("no clearing at home")
	}
	a := flightCmd(p, "point", 0)
	a.X = 1.66
	w.Command(p.ID, a)
	if e.Target == markSlot {
		t.Fatal("impossible latitude")
	}
	a.X, a.Y = pos[0], pos[1]
	w.Command(p.ID, a)
	radio(w, p, "course")
	flightArrives(t, w, p, "air", 273)
	if e.Target != markSlot || e.Risk != "" || e.Surface.Site >= 0 {
		t.Fatal("bad wild fix", e.landerState)
	}
	radio(w, p, "gear")
	phaseBy(t, w, p, "ground", 31)
	if !e.Seen.FieldSet || e.Seen.Field != pos || e.Seen.Ports != 0 {
		t.Fatal("field not saved", e.Seen.Field, pos)
	}
	radio(w, p, "return")
	phaseBy(t, w, p, "", 165)
	w = deckReload(t, w)
	p = w.registry[p.ID]
	e = rollOut(t, w, p)
	steps(w, 30)
	radio(w, p, "select", fieldSlot)
	if e.Target != fieldSlot || e.Focus.At != pos {
		t.Fatal("cannot revisit", e.landerState)
	}
}
func TestDescentDelayedHandIn(t *testing.T) {
	w := New()
	p := aboveOrbit(t, w, "full", 7)
	e := rollOut(t, w, p)
	steps(w, 30)
	radio(w, p, "scan")
	steps(w, 13)
	radio(w, p, "direct")
	steps(w, 76)
	radio(w, p, "select", coreSlot)
	radio(w, p, "scan")
	steps(w, 13)
	inv := e.world.tray()[0]
	if e.Seen.Seen != 33 {
		t.Fatal(e.Seen)
	}
	p.Cargo += p.room()
	balance := p.Credits
	radio(w, p, "return")
	phaseBy(t, w, p, "", 153)
	f := p.atlas[e.world.key()]
	if f.Handed != 1 || f.Seen != 33 || p.Load[inv.ID] != 0 || p.Credits != balance+1450 {
		t.Fatal("paid into a full hold", f, p.Load, p.Credits)
	}
	p.Cargo = 0
	w = deckReload(t, w)
	p = w.registry[p.ID]
	rollOut(t, w, p)
	steps(w, 34)
	radio(w, p, "return")
	phaseBy(t, w, p, "", 80)
	if p.atlas[e.world.key()].Handed != 33 || p.Load[inv.ID] != inv.Units || p.Credits != balance+1450 {
		t.Fatal("partial payment duplicated or lost")
	}
}
func TestDescentPoles(t *testing.T) {
	w := New()
	p := aboveOrbit(t, w, "meridian", 3)
	e := rollOut(t, w, p)
	steps(w, 30)
	for _, q := range []globePoint{{math.Pi / 2, 1}, {-1.56, -math.Pi}, {-math.Pi / 2, 0}, {1.557, math.Pi - .0001}, {.61, -math.Pi + .0001}} {
		c := flightCmd(p, "point", 0)
		c.X, c.Y = q[0], q[1]
		w.Command(p.ID, c)
		radio(w, p, "course")
		flightArrives(t, w, p, "air", 298)
		if r, _ := e.At.fix(q, e.world.Radius); r > .1 {
			t.Fatal("wrong hemisphere", r, q, e.At)
		}
		radio(w, p, "orbit")
		phaseBy(t, w, p, "orbit", 67)
	}
	e.At = globePoint{math.Pi/2 - 1e-6, 1}
	e.Yaw = 0
	radio(w, p, "input", advanceBit)
	steps(w, 7)
	if math.Abs(math.Abs(e.Yaw)-math.Pi) > .001 || e.At[0] >= math.Pi/2-.00001 {
		t.Fatal("failed pole crossing", e.At, e.Yaw)
	}
}
