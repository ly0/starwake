package sim

import (
	"math"
	"testing"
)

func TestDriveCircleProfile(t *testing.T) {
	w := New()
	p := ringPilot(t, w, 0, 16, "circular", "s3")
	// Isolate the kinematics from the metal ring around an actual gate.
	// A 1 km orbit around that device can require a different radius.
	// TestSiteRings covers physical captures and that automatic adjustment.
	e := &Entity{Kind: "beacon", X: 50, Y: 50}
	for id := range codex.Hulls {
		p.Active = id
		p.setStats()
		d := p.drive()
		for _, r := range []int{1, 2, 5, 10, 24} {
			p.stop()
			p.rest()
			p.ship.X, p.ship.Y, p.ship.Z = e.X+float64(r)+p.ship.rim(), e.Y, 0
			p.OrbitKM = r
			peak := 0.
			for tick := 1; tick <= max(1000, int(20*d.tau/flightStep)); tick++ {
				p.circle(d, e)
				radius := distance(&p.ship, e)
				peak = max(peak, math.Abs(radius-float64(r)))
			}
			if peak > .03 || math.Abs(distance(&p.ship, e)-float64(r)) > 1e-6 || p.velocity.length() >= d.limit || p.velocity.length() < d.limit*.1 {
				t.Fatal("uncontrolled orbit", id, r, peak, distance(&p.ship, e), p.velocity)
			}
			t.Logf("id=%d orbit=%d peak %.6f stable %.6f speed %.2f%%", id, r, peak, distance(&p.ship, e)-float64(r), 100*p.velocity.length()/d.limit)
		}
	}
}

func starterDistance(ticks int) float64 {
	t := float64(ticks) * .2
	return 1.8 * (t - 1.8*(1-math.Exp(-t/1.8)))
}

func TestNpcManeuvers(t *testing.T) {
	// A tender, courier and heavy cargo ship must use their own response
	// curves, arrive on the announced tick and be at rest at handoff.
	for class, h := range codex.Hulls {
		for _, metres := range []int{1, 73, 500, 4500, 6320, 13300, 27000, 119000} {
			km := float64(metres) / 1000
			m := npcDrive(class, float64(h.Speed))
			for _, radius := range []float64{0, 1.48} {
				a, b := Entity{}, Entity{Z: km + radius}
				var drive npcHelm
				ticks := m.arrivalTicks(km)
				for tick := 1; tick <= ticks; tick++ {
					old := drive.velocity
					moved, done := drive.berth(&a, &b, m, radius)
					if done != (tick == ticks) || moved < 0 || moved > flightStep*m.limit+1e-9 || a.X != 0 || a.Y != 0 {
						t.Fatal(class, km, radius, tick, ticks, a.Z, drive.velocity, done)
					}
					if drive.velocity.sub(old).length() > 2*m.limit*(-math.Expm1(-flightStep/m.tau))+1e-7 {
						t.Fatal("unbounded response", class, km, tick, old, drive.velocity)
					}
				}
				if drive.velocity.length() != 0 || math.Abs(a.Z-km) > 1e-8 {
					t.Fatal("missed berth", class, km, radius, a.Z)
				}
			}
		}
	}
}
