package sim

import "testing"

func TestTerrainWaitingAreaClocks(t *testing.T) {
	events, visits := 0, 0
	for i, line := range scheduled {
		for tick := uint64(0); tick < line.period*2; tick++ {
			q := line.at(tick, i+1)
			for j, delta := range q.Boards {
				slot := line.legs[j].stop
				events++
				if delta == 0 || delta > int(line.period-line.dwell) || delta < -int(line.dwell) {
					t.Fatalf("out of range %+v", q)
				}
				if slot == q.Stop && delta != q.Ticks {
					t.Fatalf("disagree on stop %d at %d: %d vs %d", slot, tick, delta, q.Ticks)
				}
				if delta < 0 {
					if q.Stop != slot || !q.Brake || q.Speed != 0 || q.Ticks != delta {
						t.Fatalf("wrong dwell %+v", q)
					}
					next := line.at(tick+uint64(-delta), i+1)
					if next.Open > 0 || next.Ticks <= 0 || next.Stop == slot {
						t.Fatalf("expected departure at %+v", next)
					}
					visits++
				} else {
					first := line.at(tick+uint64(delta), i+1)
					if first.Stop != slot || first.Ticks != -int(line.dwell) || first.Boards[j] != first.Ticks {
						t.Fatalf("missed arrival at %+v", first)
					}
				}
			}
		}
	}
	t.Logf("predicted %d, berthed %d", events, visits)
}
