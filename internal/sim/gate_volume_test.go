package sim

import (
	"crypto/sha256"
	"encoding/binary"
	"math"
	"testing"
)

// Cross-language test fixture for all three kinds of gate and every
// placement. Hash the actual locations, not just their scalar radii.
func TestGateSurfaceVolume(t *testing.T) {
	w := New()
	hash := sha256.New()
	var buf [12]byte
	n := 0
	for tier, dest := range []int{16, 64, 1} {
		z := w.sectors[0].arrival(gateGrid(0, dest))
		hub := &z.gate
		if gateGrade(0, dest) != tier || hub.RimM != gateRim(dest, 0) || hub.RimM != []int{1333, 2085, 2287}[tier] {
			t.Fatal(tier, dest, hub)
		}
		a := &pilot{}
		a.entry.RimM = hub.RimM
		var band [12]int
		for i := 1; i <= len(receivingOffsets); i++ {
			at := z.receivingPoint(a, i)
			a.ship.X, a.ship.Y, a.ship.Z = at.x, at.y, at.z
			if math.Abs(distance(&a.ship, hub)-gateArrivalKM) > 1e-10 ||
				math.Abs(centerDistance(hub, &a.ship)-gateArrivalKM-hub.rim()) > 1e-10 ||
				!inVolume(at.x, at.y, at.z) {
				t.Fatal(tier, i, at)
			}
			r := at.sub(axis3{hub.X, hub.Y, hub.Z}).direction()
			band[int((r.z+1)*6)]++
			for k, x := range []float64{at.x, at.y, at.z} {
				binary.LittleEndian.PutUint32(buf[k*4:], uint32(int32(math.Round(x*1000))))
			}
			hash.Write(buf[:])
			for _, d := range []float64{-.001, .001} {
				pos := r.mul(hub.rim() + gateUseKM + d)
				e := Entity{X: hub.X + pos.x, Y: hub.Y + pos.y, Z: hub.Z + pos.z}
				if (distance(&e, hub) <= gateUseKM) != (d < 0) {
					t.Fatal("1m either side", tier, i, d)
				}
			}
			n++
		}
		for _, x := range band {
			if x < 95 || x > 137 {
				t.Fatal("uneven polar coverage", tier, band)
			}
		}
		t.Log("gate", tier, "equal area bands", band)
	}
	t.Logf("surface positions %d %x", n, hash.Sum(nil))
}
