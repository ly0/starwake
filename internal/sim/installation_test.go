package sim

import (
	"crypto/sha256"
	"fmt"
	"math"
	"testing"
)

// TestInstallationDigest instantiates the authoritative grid at each
// landing point in array order. tests/nearcoords.mjs compares its local
// coordinates (metres), role and model to the static view in the client.
func TestInstallationDigest(t *testing.T) {
	w := New()
	h := sha256.New()
	n := 0
	for id, a := range geo.Stars {
		home := &w.sectors[id]
		home.init()
		for i := range a.Ways {
			site := home.arrival(i)
			p := site.port
			if site.gate.Kind == "gate" {
				if p.Kind != "" {
					t.Fatalf("%d/%d shares a gate with a port", id, i)
				}
				p = site.gate
			}
			if p.Kind == "" {
				t.Fatalf("%d/%d has no anchor", id, i)
			}
			fmt.Fprintf(h, "%d/%d %s %d %.0f %.0f\n", id, i, p.Kind, p.Variant, math.Round(p.X*1000), math.Round(p.Y*1000))
			if i > 0 {
				home.outer[i-1] = nil
			}
			n++
		}
	}
	t.Logf("Installation SHA256 %x (%d)", h.Sum(nil), n)
}
