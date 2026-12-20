package sim

import (
	"math"
	"testing"
)

func TestCitadelInboundCurve(t *testing.T) {
	if inboundCurve(149999, 1.5, 60) != nil {
		t.Fatal("short warp")
	}
	for _, distance := range []float64{150000, 2e6, kmAU * 1000 * 2.37412118, kmAU * 1000 * 72} {
		for _, k := range []float64{1.5, 3, 4, 5.2, 10} {
			for _, speed := range []float64{45, 72, 1800, 3900} {
				f := inboundCurve(distance, k, speed)
				if f == nil || f.Peak > k*kmAU*1000 || f.Entry != .75*speed || f.Exit != min(100., speed*.5) {
					t.Fatal("velocity bounds", f)
				}
				j := min(2., k/3)
				d := (f.Peak-f.Entry)/k + f.Coast*f.Peak + (f.Peak-f.Exit)/j
				duration := f.Rise + f.Coast + f.Fall
				if math.Abs(d-distance) > 1e-10*distance || math.Abs(f.Entry*math.Exp(f.Rise*k)/f.Peak-1) > 1e-12 || math.Abs(f.Peak*math.Exp(-j*f.Fall)-f.Exit) > 1e-9 || float64(f.Ticks)*.2+1e-10 < duration || float64(f.Ticks)*.2-duration > .20000001 {
					t.Fatal("curve", d, distance, f)
				}
				last := -1.
				for n := 0; n <= f.Ticks; n++ {
					u := f.fraction(float64(n)/float64(f.Ticks), distance)
					if !(u > last && u >= 0 && u <= 1) {
						t.Fatal("non-monotonic", f, n, last, u)
					}
					last = u
				}
				if last != 1 {
					t.Fatal("last sample", last)
				}
			}
		}
	}
}

func TestCitadelInboundAllHulls(t *testing.T) {
	w := New()
	justiceClock(w)
	p := slotPilot(t, w, "portcheck", 1, 0)
	x := openHaven(t, w, p)
	centre := axis3{x.Pad[0], x.Pad[1], x.Pad[2]}
	for i := 0; i < vehicleCount; i++ {
		p.Active = i
		p.setStats()
		gaps := map[int]bool{}
		for n := 0; n < 12; n++ {
			p.grid.launchFrame++
			p.grid.citadelInbound(p, x, n%2 == 0)
			f, at := p.Inbound, p.Fix
			if f == nil || at == nil || f.Port.ID != postID(x.ID) || f.Port.Variant != x.Item || f.Dock != (n%2 == 0) || f.Ticks != p.voyage.Frames || !inVolume(at.X, at.Y, at.Z) {
				t.Fatal("missing landing fix", i, f, at)
			}
			dist := axis3{at.X, at.Y, at.Z}.sub(centre).length()
			clear := dist - x.rim() - approachRadius(&p.ship)
			drift := p.stats.Drive.cruise(false).tau * f.Exit * .001
			if clear < .54-1e-8 || clear-drift < .15-1e-8 || clear > max(.54, drift-1)+citadelExitSpread+1e-8 ||
				math.Abs(dist-x.rim()-p.ship.rim()-float64(f.Gap)*.001) > .000501 {
				t.Fatal("unsafe stop", i, clear, drift, f.Gap)
			}
			gaps[f.Gap] = true
		}
		if len(gaps) < 4 {
			t.Fatal("invariant warp endpoint", i, gaps)
		}
	}
}

func TestCitadelInboundOrders(t *testing.T) {
	for _, mode := range []string{"hold", "dock", "abort", "cancel"} {
		t.Run(mode, func(t *testing.T) {
			w := New()
			justiceClock(w)
			p := slotPilot(t, w, "procession", 1, 0)
			x := openHaven(t, w, p)
			p.deliverHull(152)
			w.Command(p.ID, Command{Op: "board", Item: 152})
			w.Command(p.ID, Command{Op: "undock"})
			if mode == "hold" {
				sounding(t, w, p, Command{Mode: "yard", Ref: x.ID}, true)
			} else {
				orderCitadel(w, p, x)
			}
			leg := p.Inbound
			if leg == nil || p.Action != "spool" || leg.Dock != (mode != "hold") {
				t.Fatal("order", p.Action, leg)
			}
			if mode == "cancel" {
				w.Command(p.ID, Command{Op: "stop"})
				if p.Inbound != nil || p.Fix != nil || p.Action != "idle" {
					t.Fatal("cancel retained order", p.Action)
				}
				return
			}
			for n := 0; n < 1600 && !p.crossing(); n++ {
				w.Tick(nil)
			}
			if !p.crossing() || p.Inbound != leg {
				t.Fatal("did not enter warp", p.Action, p.notices)
			}
			for n := 0; n < leg.Ticks; n++ {
				if p.Docked || !p.crossing() || p.Inbound != leg || p.Phase != float64(n)/float64(leg.Ticks) {
					t.Fatal("warp terminated early", n, p.Action, p.Phase)
				}
				w.Tick(nil)
			}
			if p.Docked || p.Inbound != nil || p.Fix != nil || p.grid.info.Orbit != x.Way || math.Abs(p.velocity.length()*1000-leg.Exit) > .00001 || leg.Gap <= 1000 {
				t.Fatal("velocity or landing", p.Active, p.Action, p.Speed, leg)
			}
			if mode == "hold" && p.Action != "idle" || mode != "hold" && p.Action != "dock" {
				t.Fatal("arrival intent", p.Action)
			}
			if mode == "abort" {
				w.Command(p.ID, Command{Op: "stop"})
			}
			if mode == "dock" {
				begin := w.frame
				w.Tick(nil)
				if p.Docked || p.Action != "dock" || p.berthStatus().Phase == "" {
					t.Fatal("skipped approach", p.notices)
				}
				arriveAtMooring(t, w, p, x)
				r := p.DockEntry
				if r == nil || !r.Citadel || !r.Automatic || r.Ticks != w.frame-begin ||
					r.Gap != leg.Gap || r.Final > 1000 || r.Speed != int(math.Round(leg.Exit)) {
					t.Fatal("long approach not accounted for", r, leg.Gap, w.frame-begin)
				}
				return
			}
			for n := 0; n < 1200; n++ {
				w.Tick(nil)
			}
			dist := p.position().sub(axis3{x.Pad[0], x.Pad[1], x.Pad[2]}).length() - x.rim() - approachRadius(&p.ship)
			if p.Docked || p.Action != "idle" || dist <= .1 || p.Speed > 1 {
				t.Fatal("coasting", p.Action, dist, p.Speed)
			}
		})
	}
}

// A short approach is legitimate when the exit is already in range. The
// instruction alone decides whether it becomes a docking request. Replay
// one departure tick so the three trials book exactly the same point.
func TestCitadelIdenticalInsideDrop(t *testing.T) {
	start := func() (*World, *pilot, *stead) {
		w := New()
		justiceClock(w)
		p := slotPilot(t, w, "measured-exit", 1, 0)
		x := openHaven(t, w, p)
		w.Command(p.ID, Command{Op: "undock"})
		return w, p, x
	}
	// Find a drop well clear of the 1 km boundary without relying on
	// the first random draw, or replacing a pilot's destination by hand.
	world, sample, port := start()
	delay := 0
	for ; delay < 1024; delay++ {
		sample.grid.citadelInbound(sample, port, true)
		if f := sample.Inbound; f != nil && f.Gap > 560 && f.Gap < 925 {
			break
		}
		sample.stop()
		world.Tick(nil)
	}
	if delay == 1024 {
		t.Fatal("no in-range sample")
	}
	fix, gap := *sample.Fix, sample.Inbound.Gap
	for _, mode := range []string{"dock", "stayOutside", "warpOnly"} {
		t.Run(mode, func(t *testing.T) {
			w, p, x := start()
			steps(w, delay)
			if mode == "warpOnly" {
				sounding(t, w, p, Command{Mode: "yard", Ref: x.ID}, true)
			} else {
				orderCitadel(w, p, x)
			}
			f := p.Inbound
			if p.Action != "spool" || f == nil || f.Gap != gap || p.Fix == nil || *p.Fix != fix {
				t.Fatal("changed endpoint", p.Action, p.Fix, f)
			}
			for i := 0; i < 1600 && p.Action == "spool"; i++ {
				w.Tick(nil)
			}
			want := mode == "dock"
			if mode == "stayOutside" {
				w.Command(p.ID, Command{Op: "stayOutside", Origin: p.sector + 1, Item: p.grid.info.Orbit, Value: p.voyage.To, Ref: f.Order})
			}
			if !p.crossing() || p.Inbound.Dock != want || *p.Fix != fix {
				t.Fatal("arrival instruction", p.Action, p.Inbound)
			}
			steps(w, f.Ticks)
			edge := p.position().sub(axis3{x.Pad[0], x.Pad[1], x.Pad[2]}).length() - x.rim() - p.ship.rim()
			if p.Docked || p.grid.info.Orbit != x.Way || int(math.Round(1000*edge)) != gap || math.Abs(p.velocity.length()*1000-f.Exit) > 1e-6 {
				t.Fatal("bad handoff", p.Action, edge, gap)
			}
			w.Tick(nil)
			if p.Docked != want {
				t.Fatal("incorrect in-range capture", p.Action, p.Docked)
			}
			if want {
				entry := p.DockEntry
				if entry == nil || !entry.Automatic || !entry.Citadel || entry.Gap != gap || entry.Speed != int(math.Round(f.Exit)) || entry.Ticks != 1 || entry.Final != gap {
					t.Fatalf("missing private dock entry at %d m: %+v", gap, entry)
				}
				t.Logf("capture %d m, speed %d m/s, approach %.1f s", entry.Final, entry.Speed, float64(entry.Ticks)*TickMS/1000)
			} else if p.DockEntry != nil || p.landing.target != "" {
				t.Fatal("unrequested docking report")
			}
			steps(w, 300)
			if p.DockEntry != nil {
				t.Fatal("expired report was retained")
			}
			if p.Docked != want || (!p.Docked && (p.Speed != 0 || p.Action != "idle")) {
				t.Fatal("after coast", p.Action, p.Speed)
			}
			t.Logf("gap %d m, exit %.1f m/s, flight %.1f s, docked %v", gap, f.Exit, float64(f.Ticks)/5, p.Docked)
		})
	}
}
