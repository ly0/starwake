package sim

import (
	"math"
	"os"
	"testing"
)

// Run as part of the flight checks. Compare the two true curved near
// fields as well as the much longer straight middle, in kilometres.
func TestPilotageLaneEnvelope(t *testing.T) {
	if os.Getenv("STARWAKE_LAUNCH_LANES") == "" {
		t.Skip("survey available with STARWAKE_LAUNCH_LANES=1")
	}
	count, bad, samples := 0, 0, 0
	minimum := math.Inf(1)
	var worst string
	var w [3]int
	var u float64
	z := &sector{}
	for id, star := range geo.Stars {
		for from := range star.Ways {
			gate := exitAt(id, from) >= 0
			if !gate && !hasStation(id, from) {
				continue
			}
			z.info = SectorInfo{ID: id, Orbit: from}
			z.port, z.gate = Entity{}, Entity{}
			hub := radialAnchor(id, from)
			p := &pilot{Self: Self{ID: "witness"}}
			if gate {
				hub.Kind = "gate"
				z.gate = hub
				p.ship.X, p.ship.Y = arrivalPoint(p.ID, &hub, gateArrivalKM)
			} else {
				hub.Kind = "station"
				z.port = hub
				p.ship.X, p.ship.Y = hub.X+1, hub.Y-1
			}
			for to := range star.Ways {
				if from == to || !hasStation(id, to) && exitAt(id, to) < 0 {
					continue
				}
				l := ConvoyLeg{1, id, from, to}
				a := l.seat(p.ID, 0)
				b := pilotBoat{Entity: Entity{ID: "pilot"}, group: &Wing{Seats: []WingSeat{a, {}}}}
				b.Entity = z.launchRally(p, l, &b)
				seat := b.group.Seats[1]
				one := z.trackBetween(&p.ship, to, axis3{a.X, a.Y, a.Z})
				two := z.trackBetween(&b.Entity, to, axis3{seat.X, seat.Y, seat.Z})
				km := one.to.sub(one.from).length()
				found := false
				check := func(x float64, where string) {
					d := one.at(x).sub(two.at(x)).length()
					samples++
					if d < minimum {
						minimum = d
						w = [3]int{id, from, to}
						u = x
						worst = where
					}
					found = found || d < .55
				}
				for j := 0; j <= 64; j++ {
					f := math.Pow(24001, float64(j)/64)*.1 - .1
					check(f/km, "outer")
					check(1-f/km, "inner")
				}
				// The central segment is a linear interpolation between the two
				// offsets. Evaluate the exact minimizer analytically too.
				d0 := one.from.sub(two.from)
				delta := one.to.sub(two.to).sub(d0)
				if delta.length() > 1e-9 {
					check(max(0., min(1., -d0.dot(delta)/delta.dot(delta))), "middle")
				}
				if found {
					bad++
				}
				count++
			}
		}
	}
	t.Log("legs", count, "samples", samples, "under 550 m", bad, "min km", minimum, "worst", w, worst, u)
	if bad > 0 {
		t.Fatal("separation")
	}
}
