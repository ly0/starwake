package sim

import (
	"encoding/json"
	"math"
	"os"
	"slices"
	"testing"
)

func TestTerrainSpillbank(t *testing.T) {
	c := springChart(t)
	s := c.Spring
	var profile springRun
	encoded, err := json.Marshal(s)
	if err != nil {
		t.Fatal(err)
	}
	if err = json.Unmarshal(encoded, &profile); err != nil {
		t.Fatal(err)
	}
	if !slices.Equal(s.Blocks, profile.Blocks) || len(s.Blocks) != len(s.rocks) || len(profile.rocks) != 0 {
		t.Fatal("damaged spring survey")
	}
	if !slices.Equal(s.Blocks, springChart(t).Spring.Blocks) {
		t.Fatal("moved in second chart")
	}
	wet, dry, dominant, white, high := 0, 0, 0, 0, 0
	var variants [4]int
	salts := make(map[uint32]bool)
	maxUp, maxLateral := 0., 0.
	for i, r := range s.rocks {
		row := s.Blocks[i]
		q := r.peak
		up, x := r.along, r.across
		if float64(row[0])/100 != up || float64(row[1])/100 != x || float64(row[2])/100 != q.Width || float64(row[3])/100 != q.Rise || uint32(row[4]) != q.Salt>>20 || q.Kind != 0 {
			t.Fatalf("invalid word %d", i)
		}
		if q.Width < .26 || q.Rise <= 0 || salts[q.Salt] || up < 3.5+q.Width || up > 129-q.Width {
			t.Fatalf("bad radius/salt %d", i)
		}
		variants[q.Salt>>30]++
		salts[q.Salt] = true
		rel := r.pos.sub(s.origin)
		if math.Abs(rel.dot(s.run)-(up+s.Lip)) > .001 || math.Abs(rel.dot(s.side)-x) > .001 || rel.length() >= 180 {
			t.Fatal("projection", i)
		}
		maxUp = max(math.Abs(rel.dot(s.run)-(up+s.Lip)), maxUp)
		maxLateral = max(math.Abs(rel.dot(s.side)-x), maxLateral)
		z, w := c.reliefWater(r.pos)
		if q.H != z || q.H+q.Rise <= w {
			t.Fatal("under bed or water", i)
		}
		if z < w {
			wet++
		} else {
			dry++
		}
		if q.Width >= 2 {
			dominant++
		}
		if q.Rise > 3 {
			high++
		}
		for _, prior := range s.rocks[:i] {
			if r.pos.sub(prior.pos).length()+.001 < (q.Width+prior.peak.Width)*.814 {
				t.Fatal("overlap", i)
			}
		}
		n := 0
		c.obstacles(q.At, .02, func(f solidFeature) {
			if q == f {
				n++
			}
		})
		if n != 1 {
			t.Fatal("missing solid", i)
		}
		for _, yaw := range []float64{0, .5 * math.Pi, math.Pi, 1.5 * math.Pi} {
			report := c.surveyLanding(q.At, yaw)
			if report.Ceiling+1e-5 < z+q.Rise || report.Block == "" {
				t.Fatal("missing footprint", i)
			}
			if report.Block == "岩块侵入净空" {
				white++
			}
		}
	}
	if file := os.Getenv("SW_TEST_SPILLBANK"); file != "" {
		list := make([]solidFeature, len(s.rocks))
		for i, r := range s.rocks {
			list[i] = r.peak
		}
		b, err := json.Marshal(list)
		if err != nil {
			t.Fatal(err)
		}
		if err = os.WriteFile(file, b, 0600); err != nil {
			t.Fatal(err)
		}
	}
	t.Log("rocks", len(s.rocks), "wet", wet, "dry", dry, "ribs", dominant, "high", high, "blocked by stone", white, "variants", variants, "axis error", maxUp, maxLateral, "bytes", len(encoded))
	if len(encoded) > 13000 || wet < 12 || dry < 5 || dominant < 8 || slices.Min(variants[:]) == 0 {
		t.Fatal("survey")
	}
}
