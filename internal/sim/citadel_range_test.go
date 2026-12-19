package sim

import (
	"math"
	"testing"
)

func TestCitadelStandOffGeometry(t *testing.T) {
	w := New()
	justiceClock(w)
	p := slotPilot(t, w, "wall-test", 1, 0)
	x := openHaven(t, w, p)
	ranges := []int{10, 20, 30, 50, 70, 100}
	for i := 0; i < vehicleCount; i++ {
		p.Active = i
		p.setStats()
		for _, km := range ranges {
			p.grid.launchFrame++
			f, at := p.grid.citadelAim(p, x, false, km)
			if f == nil || at == nil || f.Order != 0 || f.Dock || f.Stand != km || f.Kind != "citadel" || !inVolume(at.X, at.Y, at.Z) {
				t.Fatal("unsafe exit", i, km, f, at)
			}
			d := axis3{at.X, at.Y, at.Z}.sub(axis3{x.Pad[0], x.Pad[1], x.Pad[2]}).length() - x.rim()
			drift := p.stats.Drive.cruise(false).tau * f.Exit * .001
			if d-approachRadius(&p.ship)-drift < .15-1e-8 ||
				math.Abs(float64(f.Gap)/1000-d+p.ship.rim()) > .000501 ||
				math.Abs(float64(f.Gap-km*1000)) > 2500 || f.Port.ID != postID(x.ID) {
				t.Fatal("range vs surface, clearance", i, km, f.Gap, d, drift)
			}
			if invalid, _ := p.grid.citadelAim(p, x, true, km); invalid != nil {
				t.Fatal("stand-off scheduled automatic docking")
			}
		}
	}
	for _, from := range []axis3{{1, 0, 0}, {0, -1, 0}, {0, 0, 1}, {0, 0, -1}} {
		b, ok := standBearing(axis3{}, from, 270, 4, closeEnvelope)
		if !ok || b.dot(from) < .55 || math.Abs(b.length()-1) > .000001 || max(math.Abs(b.x), math.Abs(b.y), math.Abs(b.z))*270 > closeEnvelope-6.5 {
			t.Fatalf("bad projection %+v -> %+v", from, b)
		}
	}
	if _, ok := standBearing(axis3{}, axis3{1, 0, 0}, 400, 0, closeEnvelope); ok {
		t.Fatal("impossible radius accepted on a compact grid")
	}
	if _, ok := standBearing(axis3{}, axis3{1, 0, 0}, 400, 0, localLimitKM); !ok {
		t.Fatal("extended diagonal unnecessarily rejected")
	}
	if _, ok := standBearing(axis3{}, axis3{1, 0, 0}, localLimitKM*math.Sqrt(3), 0, localLimitKM); ok {
		t.Fatal("no space for the ship on the extended diagonal")
	}
}

func TestCitadelStandOffCommand(t *testing.T) {
	for _, km := range []int{10, 30, 100} {
		w := New()
		justiceClock(w)
		p := slotPilot(t, w, "stand-flight", 1, 0)
		x := openHaven(t, w, p)
		p.deliverHull(152)
		w.Command(p.ID, Command{Op: "board", Item: 152})
		w.Command(p.ID, Command{Op: "undock"})
		orderCitadel(w, p, x)
		old, fix := p.Inbound, p.Fix
		for _, bad := range []int{-20, 1, 9, 101, 999999} {
			sounding(t, w, p, Command{Mode: "yard", Ref: x.ID, RangeKM: bad}, false)
			if p.Inbound != old || p.Fix != fix || old == nil || !old.Dock || p.voyage.After != "citadel" {
				t.Fatal("failed selection changed active order")
			}
		}
		req := Command{Mode: "yard", Ref: x.ID, RangeKM: km}
		sounding(t, w, p, req, true)
		f, mark := p.Inbound, p.Fix
		if p.Action != "spool" || f == nil || mark == nil || f.Dock || f.Order != 0 || f.Stand != km || p.voyage.After != "" || p.voyage.Citadel != 0 {
			t.Fatal("intent", p.Action, f, mark, p.voyage)
		}
		for i := 0; i < 1600 && !p.crossing(); i++ {
			w.Tick(nil)
		}
		if !p.crossing() || f != p.Inbound || mark != p.Fix || p.voyage.Frames != f.Ticks {
			t.Fatal("flight changed during alignment", p.Action, p.notices)
		}
		for i := 0; i < f.Ticks; i++ {
			w.Tick(nil)
		}
		if p.grid.info.Orbit != x.Way || p.Action != "idle" || p.Docked || p.Inbound != nil || p.Fix != nil || p.position().sub(axis3{mark.X, mark.Y, mark.Z}).length() > .00001 || math.Abs(p.velocity.length()*1000-f.Exit) > .00001 {
			t.Fatal("exit", km, p.Action, p.position(), *mark, p.notices)
		}
		sounding(t, w, p, req, false)
		for i := 0; i < 1000; i++ {
			w.Tick(nil)
		}
		gap := p.position().sub(axis3{x.Pad[0], x.Pad[1], x.Pad[2]}).length() - x.rim() - p.ship.rim()
		if p.Docked || p.Action != "idle" || p.Speed > 1 || gap <= citadelCaptureKM || p.voyage.After != "" || p.DockEntry != nil {
			t.Fatal("unrequested approach", km, p.Speed, p.Action, gap)
		}
	}
}

func TestCitadelStandOffInterdicted(t *testing.T) {
	w := New()
	justiceClock(w)
	p := slotPilot(t, w, "direct-door", 1, 0)
	x := openHaven(t, w, p)
	w.Command(p.ID, Command{Op: "undock"})
	p.field = &signalField{points: 1}
	cmd := Command{Mode: "yard", Ref: x.ID, RangeKM: 50}
	energy := p.Energy
	for _, k := range []int{50, 0} {
		cmd.RangeKM = k
		out := sounding(t, w, p, cmd, false)
		if out.Status != p.heldReason() || p.Inbound != nil || p.Fix != nil || p.Energy != energy {
			t.Fatal("yard ignored core", out.Status, p.notices)
		}
	}
	w.Command(p.ID, Command{Op: "dock", Mode: "citadel", Ref: x.ID, Origin: p.sector + 1, Item: p.grid.info.Orbit})
	if p.Fix != nil || p.Inbound != nil || p.Energy != energy {
		t.Fatal("dock shortcut ignored core")
	}
	p.field = nil
	sounding(t, w, p, Command{Mode: "yard", Ref: x.ID, RangeKM: 50}, true)
	if p.Inbound == nil || p.Inbound.Stand != 50 || p.Inbound.Dock {
		t.Fatal("course blocked after release", p.notices)
	}
}
