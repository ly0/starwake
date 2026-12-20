package sim

import (
	"encoding/json"
	"math"
	"math/bits"
	"os"
	"testing"
)

func exportBiota(t *testing.T, path string) {
	var result []any
	for _, i := range []int{7, 3, 5, 10, 2, 1, 4, 6, 9, 11, 14} {
		w := New()
		p := aboveOrbit(t, w, "sand", i)
		e := rollOut(t, w, p)
		steps(w, 30)
		if e.world.solid() {
			radio(w, p, "direct")
			steps(w, 85)
		}
		s := p.grid.publicAir(p)
		result = append(result, map[string]any{"chart": e.world, "life": s.Life, "state": s, "passport": json.RawMessage(radio(w, p, "read"))})
	}
	data, err := json.Marshal(result)
	if err != nil {
		t.Fatal(err)
	}
	if err = os.WriteFile(path, data, 0600); err != nil {
		t.Fatal(err)
	}
}

func TestWildlifeBirth(t *testing.T) {
	count := 0
	for id := 0; id < SectorCount+2599; id += 23 {
		for _, s := range skySurvey(id) {
			if s.Index == 0 || s.Moon != 0 || s.Terrain != 0 && s.Terrain != 7 {
				continue
			}
			c := airChart(s)
			if c.speciesSet() == 0 {
				continue
			}
			b := seedBiosphere(c)
			if len(b.units) != 42 {
				t.Fatal(c.Name, len(b.units))
			}
			young := 0
			for _, q := range b.units {
				if !q.At.good() || math.IsNaN(q.Height) {
					t.Fatal(q)
				}
				if q.Small {
					young++
				}
				_, h, _ := c.floor(q.At)
				switch q.Kind {
				case glideRay, sailBird:
					if q.Height < h+60 {
						t.Fatal("bird", q, h)
					}
				case reedDeer, reedCat:
					if math.Abs(h-q.Height) > .01 || q.Height < 2 {
						t.Fatal("grazer", q, h)
					}
				case shoalFin, wakeWhale:
					if c.relief(q.At.up().mul(c.Radius)) > -8 {
						t.Fatal("shore", q, h)
					}
				}
			}
			if young < 6 {
				t.Fatal("young", young)
			}
			count++
		}
	}
	if count < 70 {
		t.Fatal(count)
	}
	t.Logf("%d worlds · %d animals", count, count*42)
}

func TestWildlifeLog(t *testing.T) {
	for _, i := range []int{3, 7} {
		w := New()
		p := aboveOrbit(t, w, "coast", i)
		e := rollOut(t, w, p)
		steps(w, 30)
		radio(w, p, "direct")
		steps(w, 76)
		v := p.grid.biota
		for j := 0; j < 3; j++ {
			radio(w, p, "native")
			if e.Target < 13 || e.Target > 18 {
				t.Fatal(e.landerState)
			}
			// Climb until the selected specimen clears any intervening ridge.
			for n := 0; n < 85 && e.Err != ""; n++ {
				radio(w, p, "input", raiseBit)
				steps(w, 1)
				if e.Skids > 1100 {
					break
				}
			}
			radio(w, p, "input", 0)
			steps(w, 5)
			radio(w, p, "scan")
			steps(w, readFrames)
			if bits.OnesCount16(e.Seen.Seen) != j+1 {
				t.Fatalf("world %s, measurement %d range %.1f %s %s %d", e.world.Name, e.Target, e.Range, e.Err, e.Message, e.Seen.Seen)
			}
		}
		if e.Seen.Seen != e.world.speciesSet()<<10 {
			t.Fatal(e.Seen)
		}
		// Move a test aircraft into the alarm radius, then verify that the
		// same individuals appear to a second observer in that sector.
		u := &v.units[0]
		e.At = u.At
		e.Height = u.Height + 28
		old := u.At
		v.advance(p.grid, v.tick+1)
		if u.State != running || u.At == old || u.alarm == 0 {
			t.Fatal("alarm", u)
		}
		seen := v.visible(u.At)
		if seen[0] != u.wildTrack {
			t.Fatal("track")
		}
	}
}

func TestDescentOverflight(t *testing.T) {
	for _, index := range []int{1, 3, 5, 7, 10, 11} {
		w := New()
		p := aboveOrbit(t, w, "range", index)
		e := rollOut(t, w, p)
		steps(w, 30)
		radio(w, p, "direct")
		steps(w, 76)
		for n := range 48 {
			radio(w, p, "input", advanceBit|boostBit|lowerBit)
			steps(w, 1)
			if e.Height < e.Surface.Level+footHeight || e.Skids < .01 || e.Skids > 13000 {
				t.Fatal(index, n, e.landerState)
			}
		}
		e.Height = 4200
		from := e.At
		for range 60 {
			radio(w, p, "input", advanceBit)
			steps(w, 1)
		}
		d, _ := from.fix(e.At, e.world.Radius)
		if d < 2700 || d > 6000 || e.Speed < 220 {
			t.Fatal("open flight", index, d, e.Speed)
		}
		radio(w, p, "input", 0)
		radio(w, p, "brake")
		steps(w, 67)
		if math.Abs(e.Speed) > .1 {
			t.Fatal("no brake", e.Speed)
		}
	}
}
