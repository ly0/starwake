package sim

import (
	"crypto/sha256"
	"encoding/binary"
	"math"
	"testing"
)

// Independently verify both directions of every maintained line. The
// digest is matched at metre precision by tests/fairways.mjs. Every
// position comes from the same projection used for live sector traffic.
func TestPacketFairways(t *testing.T) {
	if testing.Short() {
		t.Skip("all lines")
	}
	w := New()
	hash := sha256.New()
	var buf [16]byte
	var n, count, gates, quays, above, below int
	var high, low float64
	var highID, lowID string
	for id, lines := range sailings() {
		for _, l := range lines {
			if l.A%SectorCount != id {
				continue
			}
			n++
			var current *sector
			var prior axis3
			for k := 0; k < 2*l.Duration; k++ {
				q := l.phase(int64(l.Epoch + k))
				sys, grid := q.grid()
				if sys < 0 {
					current = nil
					continue
				}
				if current == nil || current.info.ID != sys || current.info.Orbit != grid {
					home := &w.sectors[sys]
					home.init()
					current = home.arrival(grid)
					if grid > 0 {
						home.outer[grid-1] = nil
					}
				}
				var e Entity
				l.project(current, q, &e)
				if e.ID != l.ship || math.Abs(e.X) > 48 || math.Abs(e.Y) > 48 || math.Abs(e.Z) > 48 {
					t.Fatal(l.Code, k, e)
				}
				v := axis3{e.X, e.Y, e.Z}
				d := l.course(sys, grid)
				if q.ticks > 0 && v.sub(prior).cross(d).length() > 1e-9 {
					t.Fatal("lateral drift", l.Code, k)
				}
				prior = v
				if q.stage == enterGate || q.stage == leaveGate {
					gates++
					gap := distance(&e, &current.gate)
					if (q.stage == enterGate && (gap < gateUseKM-1e-9 || gap > gateDropKM+1e-9)) || (q.stage == leaveGate && (gap < gateArrivalKM-1e-9 || gap > gateArrivalKM+6.7+1e-9)) {
						t.Fatal("off radius", k, l.Code, q, gap)
					}
				} else {
					quays++
					if math.Abs(l.quay(current, d).dot(d)) > 1e-8 {
						t.Fatal("quay skew", l.Code)
					}
				}
				if e.Z > high {
					high = e.Z
					highID = l.Code
				}
				if e.Z < low {
					low = e.Z
					lowID = l.Code
				}
				if e.Z > .005 {
					above++
				}
				if e.Z < -.005 {
					below++
				}
				for j, x := range [...]float64{e.X, e.Y, e.Z} {
					binary.LittleEndian.PutUint32(buf[j*4:], uint32(int32(math.Round(x*1000))))
				}
				binary.LittleEndian.PutUint32(buf[12:], uint32(sys+grid*SectorCount))
				hash.Write(buf[:])
				count++
			}
		}
	}
	if n != 16934 || count != 16934*200+5544*124 || gates != 5544*124 || quays != 16934*200 || above < 100000 || below < 100000 || high < 7 || low > -7 {
		t.Fatal(n, count, gates, quays, above, below, high, low)
	}
	t.Logf("FAIRWAY-CHECK %x lines=%d points=%d gates=%d ports=%d above=%d below=%d max=%.6f/%s min=%.6f/%s", hash.Sum(nil), n, count, gates, quays, above, below, high, highID, low, lowID)
}
