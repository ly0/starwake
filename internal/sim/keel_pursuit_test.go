package sim

import (
	"math"
	"testing"
)

// Two actual exit headings on the White Hart gate. A pirate used to aim
// at a point inside the Titan and apply thrust on every subsequent contact.
func TestGatePursuitKeepsTitanClear(t *testing.T) {
	for _, at := range []axis3{{x: 2.438016464131312, y: -4.409693949578303}, {x: 2.0872844857276456, y: -4.646116492247737}} {
		w := New()
		now := int64(1780000000000)
		w.millis = func() int64 { return now }
		w.now = func() int64 { return now / 1000 }
		p := ringPilot(t, w, 1, 33, "carry", "s3")
		p.deliverHull(199)
		p.parkHull(p.Active, 199)
		p.Active = 199
		p.setStats()
		p.restore()
		z := p.grid
		beacon := radialAnchor(1, z.info.Orbit)
		direct := axis3{beacon.X, beacon.Y, beacon.Z}.sub(at).direction()
		p.ship.X, p.ship.Y, p.ship.Z = at.x, at.y, at.z
		const exit = .0325
		p.velocityAt(direct.mul(exit))
		chased := false
		for frame := 1; frame <= 1513; frame++ {
			now += 200
			w.Tick(nil)
			for i := range z.crew {
				a := &z.crew[i]
				if a.Kind == "pirate" && a.Target == p.ID && a.Action == "attack" {
					chased = true
				}
			}
			rate := exit * math.Exp(-float64(frame)*flightStep/72.45)
			wanted := at.add(direct.mul((exit - rate) * 72.45))
			if rate < .0005 {
				rate = 0
			}
			if p.position().sub(wanted).length() > 1e-8 || math.Abs(p.velocity.length()-rate) > 1e-10 {
				t.Fatal("pursuer changed coasting arc", frame, p.position(), wanted, p.velocity, z.skims)
			}
		}
		if !chased || p.velocity != (axis3{}) || math.Abs(p.position().sub(at).length()-2.31848272654) > .000001 {
			t.Fatal("missing pursuit or unstable stop", chased, p.velocity, p.position())
		}
	}
}
