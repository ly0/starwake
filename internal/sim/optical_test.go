package sim

import (
	"encoding/json"
	"math"
	"testing"
)

var shadowOn = Command{Mode: "shade", Value: 1}
var shadowOff = Command{Mode: "shade"}

func dressShade(t *testing.T, w *World, p *pilot, k int) {
	t.Helper()
	p.Ranks[14] = 5
	p.Institute = p.academyCopy(w.now())
	p.Institute.Bank += 9000000
	teachDeck(t, w, p, 83, 4)
	if product(k).n("concealed") == 1 {
		p.deliverHull(3)
		fitNow(t, w, p, fittedShip{Hull: 3})
	}
	doDeck(t, w, p, k, workRequest{Action: "rackMount", Slot: 2, Mode: "buy"})
	p.grid.command(p, Command{Op: "undock"})
	standAt(p, 49)
	p.Energy = 100
}
func TestOpticalTiming(t *testing.T) {
	w := New()
	tm := justiceClock(w)
	p := slotPilot(t, w, "wanderer", 0, 0)
	b := slotPilot(t, w, "eye", 0, 0)
	provideTrace(t, w, b)
	base := p.receiver()
	denyDeck(t, w, p, 7127, workRequest{Action: "rackDark", Slot: 2, Mode: "buy"})
	dressShade(t, w, p, 7117)
	if p.stats.Receiver.Resolution != int(math.Round(float64(base.Resolution)*.5)) {
		t.Fatal("resolution", p.stats.Receiver, base)
	}
	standAt(b, 56)
	z := p.grid
	if !z.acquire(b, &p.ship, false) {
		t.Fatal("lock attempt")
	}
	sounding(t, w, p, shadowOn, true)
	if b.contactFor(p.ID) != nil || !p.offGrid.Load() || z.scannable(b, &p.ship) || z.scannable(p, &b.ship) || p.receiving() || !p.veiled() {
		t.Fatal("stale returns", p.Optics)
	}
	if math.Abs(p.drive().limit-float64(p.MaxSpeed)/10000) > 1e-8 {
		t.Fatal(p.drive().limit, p.MaxSpeed)
	}
	w.Command(p.ID, Command{Op: "transferOrbit", Origin: 1, Value: 4})
	if p.Action != "idle" {
		t.Fatal("ordinary warp")
	}
	if got := readBeam(t, w, b, coneAt(b, 3600)); signals(got, "ship") != 0 {
		t.Fatal("beam", got)
	}
	if got := overShips(t, w, b, surveyPad(p, 0), tm); len(got) > 0 {
		t.Fatal("probe", got)
	}
	seen := map[string]bool{}
	p.compact = false
	b.compact = false
	w.Tick(func(id string, data []byte) {
		var u Scene
		if json.Unmarshal(data, &u) == nil && u.Type == "scene" {
			seen[id] = false
			for _, e := range u.Entities {
				if e.ID == p.ID {
					seen[id] = true
				}
			}
		}
	})
	if !seen[p.ID] || seen[b.ID] || len(seen) != 2 {
		t.Fatal("scene", seen)
	}
	w = deckReload(t, w)
	p, b = w.registry[p.ID], w.registry[b.ID]
	z = p.grid
	if !p.masked() || !p.offGrid.Load() {
		t.Fatal("resume")
	}
	sounding(t, w, p, shadowOff, true)
	if p.Optics.Calibrate != *tm*1000+18000 || p.Optics.Reactivate != *tm*1000+30000 || p.masked() || z.acquire(p, &b.ship, false) {
		t.Fatal("clock", p.Optics)
	}
	*tm += 18
	if !z.acquire(p, &b.ship, false) {
		t.Fatal("late calibration")
	}
	sounding(t, w, p, shadowOn, false)
	if !z.acquire(b, &p.ship, false) {
		t.Fatal("new lock")
	}
	steps(w, 120)
	*tm += 25
	if !z.hasFix(b, &p.ship) {
		t.Fatal("lock missing", p.position(), b.position())
	}
	sounding(t, w, p, shadowOn, false)
	b.clearSensors()
	standAt(b, 50.99)
	sounding(t, w, p, shadowOn, false)
	standAt(b, 51.01)
	sounding(t, w, p, shadowOn, true)
	standAt(b, 50.95)
	steps(w, 1)
	if p.masked() || p.Optics.Reactivate != *tm*1000+30000 {
		t.Fatal("proximity", p.Optics)
	}
	z.dock(p)
	doDeck(t, w, p, 7117, workRequest{Action: "rackOff", Slot: 2})
	if p.shade(true) != nil || p.receiver().Resolution != int(math.Round(float64(base.Resolution)*.5)) {
		t.Fatal("offline penalty")
	}
}
func TestOpticalTrip(t *testing.T) {
	w := New()
	justiceClock(w)
	p := slotPilot(t, w, "slipper", 0, 0)
	dressShade(t, w, p, 7127)
	sounding(t, w, p, shadowOn, true)
	toPlanet(t, w, p)
	if !p.veiled() || !p.offGrid.Load() || p.grid.info.Orbit != 4 {
		t.Fatal("voyage", p.Optics, p.grid.info.Orbit, p.position())
	}
}
func TestOpticalPulses(t *testing.T) {
	w := New()
	tm := justiceClock(w)
	p := slotPilot(t, w, "fox", 240, 0)
	b := slotPilot(t, w, "look", 240, 0)
	p.Credits = 10000000
	dressShade(t, w, p, 7117)
	b.Ranks[14] = 5
	b.Institute = b.academyCopy(w.now())
	b.Institute.Bank += 9000000
	teachDeck(t, w, b, 3, 3)
	x := openMoor(t, w, b, 5021)
	if x.Way == p.grid.info.Orbit {
		t.Fatal("same grid")
	}
	sounding(t, w, p, shadowOn, true)
	start := *tm
	*tm = x.Finish
	p.grid.inspectWakes(&w.hub, *tm)
	if !p.veiled() || p.lastLook != *tm {
		t.Fatal("too early")
	}
	for *tm+600 < x.MaxAge {
		*tm += 600
		hit := caughtLight(p.ID, x.ID, *tm)
		p.grid.inspectWakes(&w.hub, *tm)
		if p.veiled() == hit {
			t.Fatal("pulse", *tm-start, hit, p.Optics)
		}
		if hit {
			return
		}
	}
	t.Fatal("fixture has no visible return")
}
