package sim

import (
	"math"
	"strings"
	"testing"
)

// Exercise the real command boundary, including the formerly accepted 7 and
// 10 km values, and the different meaning of launch and arrival distance.
func TestPublicSlipBaseline(t *testing.T) {
	w := New()
	p := join(t, w, "surveyor", 0)
	z := p.grid
	anchor := &z.gate
	anchor.X, anchor.Y, anchor.Z = 0, 0, 0
	p.ship.X, p.ship.Y, p.ship.Z = 0, 0, 0
	p.course("orbit", "a1")
	p.OrbitKM = 5
	p.Fire, p.Sensors.Fire = "p1", "p1"
	p.velocity = axis3{x: .25, z: -.5}
	original := p.velocity
	for _, d := range []float64{0, 6.999, 7, 8, 10, 24, 48, 100, 149.99, math.Nextafter(150, 0)} {
		p.notices = nil
		p.ship.Z = d
		w.Command(p.ID, Command{Op: "slip", Target: anchor.ID, X: 180, Y: 180, Z: -160, Value: 180})
		if p.Action != "orbit" || p.Target != "a1" || p.OrbitKM != 5 || p.velocity != original || p.Energy != 100 || p.Fire != "p1" || p.Sensors.Fire != "p1" || p.Alignment != nil || !strings.Contains(strings.Join(p.notices, " "), "150 km") {
			t.Fatalf("rejected %.17g km affected pilot: %+v %q", d, p.Self, p.notices)
		}
	}
	p.holdFire()
	p.stop()
	p.rest()
	p.ship.X, p.ship.Y, p.ship.Z = 54, 72, 120 // sqrt(54² + 72² + 120²) = 150
	w.Command(p.ID, Command{Op: "slip", Target: anchor.ID})
	if p.Action != "align" || p.Energy != 100 {
		t.Fatal("150 km must permit alignment", p.Self)
	}
	steps(w, alignTicks-1)
	if p.Action != "align" || p.Energy != 100 || distance(&p.ship, anchor) >= 150 {
		t.Fatal("premature charge or no acceleration")
	}
	steps(w, 1)
	if p.Action != "slip" || p.Energy != 65 {
		t.Fatal("150 km is checked at request, not once more after acceleration", p.Self)
	}
	completeSlip(t, w, p)
	if p.Action != "idle" || math.Abs(distance(&p.ship, anchor)-2) > 1e-7 {
		t.Fatal("arrival standoff changed")
	}
}

func TestPublicSlipEligibleKinds(t *testing.T) {
	w := New()
	p := join(t, w, "surveyor", 0)
	z := p.grid
	p.ship.X, p.ship.Y, p.ship.Z = 0, 0, 0
	e := &Entity{ID: "land", HP: 1}
	z.objects[e.ID] = e
	for _, kind := range []string{"station", "gate", "beacon", "asteroid", "siphon", "ferry", "landmark", "echo", "breach"} {
		e.Kind = kind
		for _, d := range []float64{10, 149.999, 150, 172} {
			e.X = d
			w.Command(p.ID, Command{Op: "slip", Target: e.ID})
			if (p.Action == "align") != (d >= 150) || p.Energy != 100 {
				t.Fatalf("%s %.4f km: %s", kind, d, p.Action)
			}
			p.stop()
		}
	}
	for _, kind := range []string{"pirate", "player", "trader", "wreck", "asteroid"} {
		e.Kind, e.HP, e.X = kind, 0, 170
		w.Command(p.ID, Command{Op: "slip", Target: e.ID})
		if p.Action != "idle" {
			t.Fatalf("ineligible %q", kind)
		}
	}
}
