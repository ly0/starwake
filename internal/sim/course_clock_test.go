package sim

import (
	"math"
	"testing"
)

// Binary search deliberately independent of the server tick predicate.
func nearestFlightSample(f *inboundFlight, au, goal float64) int {
	a, b := 0, f.Ticks
	at := func(i int) float64 { return f.fraction(float64(i)/float64(f.Ticks), au*kmAU*1000) }
	for b-a > 1 {
		m := (a + b) / 2
		if at(m) < goal {
			a = m
		} else {
			b = m
		}
	}
	if math.Abs(at(a)-goal) < math.Abs(at(b)-goal) {
		return a
	}
	return b
}
func TestTravelSample(t *testing.T) {
	f := nominalCourse(0, 0, 34, 0)
	if n := nearestFlightSample(f, orbitAU(0, 0, 34), .5); n >= f.Ticks/2 || n <= 0 {
		t.Fatal(n, f.Ticks)
	}
}

// Check the integrated velocity at each absolute local sample. Use the
// acceleration side even on the descent to avoid copying the solver's
// inverse remaining-distance branch.
func localSample(t testing.TB, f *inboundFlight, tick int) (float64, int) {
	t.Helper()
	if f == nil || f.Kind != "local" || f.Ticks < 1 || f.Coast > .000001 || f.Metres <= 0 {
		t.Fatal("invalid local clock", f)
	}
	tt := float64(tick) / float64(f.Ticks) * (f.Rise + f.Fall + f.Coast)
	v := f.Entry * math.Exp(f.Rate*min(tt, f.Rise))
	m := (v - f.Entry) / f.Rate
	if tt > f.Rise {
		j := min(2., f.Rate/3)
		speed := v * math.Exp(-j*max(0., tt-f.Rise-f.Coast))
		m += min(tt-f.Rise, f.Coast)*v + (v-speed)/j
		v = speed
	}
	return m / 1000, int(math.Round(v))
}

func completeSlip(t testing.TB, w *World, p *pilot) {
	t.Helper()
	for n := 0; n < 1200 && p.Action == "align"; n++ {
		w.Tick(nil)
	}
	if p.Action != "slip" || p.Inbound == nil || p.Inbound.Kind != "local" || p.Inbound.Ticks > 1200 || p.Inbound.Ticks <= p.slipTicks {
		t.Fatal("expected committed local flight", p.Self)
	}
	f := p.Inbound
	steps(w, f.Ticks-p.slipTicks-1)
	if p.Action != "slip" || p.Inbound != f {
		t.Fatal("premature handoff")
	}
	w.Tick(nil)
	if p.Action == "slip" || p.Inbound != nil || p.Speed != int(math.Round(f.Exit)) {
		t.Fatal("missing exit velocity", p.Speed, f.Exit)
	}
}

func TestStayOutside(t *testing.T) {
	for _, destination := range []string{"station", "citadel"} {
		for _, last := range []bool{false, true} {
			t.Run(destination+map[bool]string{true: "/last", false: "/first"}[last], func(t *testing.T) {
				w := New()
				justiceClock(w)
				system := 0
				if destination == "citadel" {
					system = 1
				}
				p := slotPilot(t, w, "coast", system, 0)
				if destination == "citadel" {
					x := openHaven(t, w, p)
					p.deliverHull(152)
					w.Command(p.ID, Command{Op: "board", Item: 152})
					w.Command(p.ID, Command{Op: "undock"})
					orderCitadel(w, p, x)
				} else {
					w.Command(p.ID, Command{Op: "undock"})
					w.Command(p.ID, Command{Op: "dock", Mode: "port", Origin: p.sector + 1, Item: p.grid.info.Orbit, Value: 18})
				}
				if p.Action != "spool" || p.Inbound == nil || p.Inbound.Kind != destination || !p.Inbound.Dock || p.Inbound.Order <= 0 {
					t.Fatal("unarmed", p.Action, p.sector, p.grid.info.Orbit, p.Inbound, p.notices)
				}
				c := Command{Op: "stayOutside", Origin: p.sector + 1, Item: p.grid.info.Orbit, Value: p.voyage.To, Ref: p.Inbound.Order}
				w.Command(p.ID, c)
				if !p.Inbound.Dock {
					t.Fatal("early command changed order")
				}
				for i := 0; i < 1600 && p.Action == "spool"; i++ {
					w.Tick(nil)
				}
				if !p.crossing() || p.Inbound.Order != c.Ref {
					t.Fatal("receipt changed", p.Action, p.Inbound, c.Ref)
				}
				if last {
					steps(w, p.Inbound.Ticks-1)
				}
				pre, prev := *p.Inbound, p.voyage
				ticks, charge, fix, anchor := p.slipTicks, p.Energy, p.Fix, p.grid.pilotTrack(p).at(1)
				for i := range 4 {
					bad := c
					switch i {
					case 0:
						bad.Ref++
					case 1:
						bad.Origin++
					case 2:
						bad.Item++
					case 3:
						bad.Value++
					}
					w.Command(p.ID, bad)
					if *p.Inbound != pre || p.voyage != prev {
						t.Fatal("stale receipt", i)
					}
				}
				w.Command(p.ID, c)
				w.Command(p.ID, c)
				prev.After, prev.Citadel = "", 0
				pre.Order, pre.Dock = 0, false
				if !p.crossing() || p.voyage != prev || *p.Inbound != pre || p.slipTicks != ticks || p.Energy != charge || p.Fix != fix || p.grid.pilotTrack(p).at(1) != anchor {
					t.Fatal("course changed", p.Action, p.Inbound, p.voyage)
				}
				steps(w, pre.Ticks-ticks)
				if p.Docked || p.Action != "idle" || p.Inbound != nil || p.grid.info.Orbit != c.Value || p.grid.chartPosition(&p.ship).sub(anchor).length() > .0001 || math.Abs(p.velocity.length()*1000-pre.Exit) > .001 {
					t.Fatal("invalid exit", p.Action, p.Speed)
				}
				w.Command(p.ID, c)
				steps(w, 65)
				if p.Docked || p.Action != "idle" || p.velocity.length()*1000 >= pre.Exit {
					t.Fatal("continued into port", p.Self)
				}
			})
		}
	}
}
