package sim

import (
	"math"
	"testing"
)

// Geometry, signal and service class are independent. In particular both
// refineries have a 45 km outer boundary but different signatures and berths.
func TestFacilityExtentAndTarget(t *testing.T) {
	w := New()
	justiceClock(w)
	p := join(t, w, "yardlord", 1)
	port := openHaven(t, w, p)
	z := p.grid
	radii := [...]int{45, 85, 150, 85, 85, 85, 85, 85, 150, 45, 85, 150, 45, 45}
	signals := [...]int{50, 100, 150, 100, 100, 100, 100, 100, 150, 50, 100, 150, 50, 100}
	for n, expected := range radii {
		id := 5332 + n
		source := port.clone()
		source.Item = id
		sig := 1000 * signals[n]
		if source.rim() != float64(expected) || source.traceRadius() != sig {
			t.Fatalf("item %d geometry %g signal %d", id, source.rim(), source.traceRadius())
		}
		e := &Entity{ID: "yard-32", Kind: "habitat", Variant: id, RimM: int(source.rim() * 1000), Y: p.ship.Y, Z: p.ship.Z, HP: 50, MaxHP: 50}
		z.objects[e.ID] = e
		e.X = p.ship.X + float64(expected) + p.ship.rim() + 1.02
		if math.Abs(distance(&p.ship, e)-1.02) > 1e-8 || z.signature(e) != sig {
			t.Fatal(id, distance(&p.ship, e), z.signature(e))
		}
		if !z.acquire(p, e, false) {
			t.Fatal("failed to start", id)
		}
		c := p.contactFor(e.ID)
		ticks := int(math.Ceil(40000 / float64(p.scanResolution()) / math.Pow(math.Asinh(float64(sig)), 2) / flightStep))
		if c == nil || c.Signature != sig || c.Total != ticks || ticks < 1 || c.Waiting {
			t.Fatal("invalid reading", id, c, ticks)
		}
		for remaining := ticks; remaining >= 0; remaining-- {
			z.checkContacts(p, true)
			if c.Left != remaining || z.hasFix(p, e) != (remaining == 0) {
				t.Fatal("timing", id, c, remaining)
			}
		}
		t.Logf("%d model %d m, signal %d m, %d ticks at %d mm", id, e.RimM, c.Signature, c.Total, p.scanResolution())
		p.release(c)
		delete(z.objects, e.ID)
	}
	if installationRadius(5331) != 0 || installationRadius(5346) != 0 {
		t.Fatal("unlisted radius")
	}
}
