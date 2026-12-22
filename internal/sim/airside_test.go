package sim

import (
	"encoding/json"
	"math"
	"os"
	"testing"
)

func TestTerrainServiceRuns(t *testing.T) {
	var tracks [2][]serviceVehicle
	for i, line := range scheduled {
		v := line.at(0, i+1)
		stops := map[int]bool{}
		speed, accel, distErr, opening := 0., 0., 0., 0.
		for frame := uint64(1); frame <= line.period*5; frame++ {
			q := line.at(frame, i+1)
			radius := math.Hypot(q.X, q.Z)
			if math.Abs(radius-line.radius) > .00009 || q.Speed < 0 || q.Travel < v.Travel || q.Ticks == 0 || q.Open < 0 || q.Open > 1 {
				t.Fatalf("bad vehicle at tick %d: %+v", frame, q)
			}
			if q.Open > 0 && (q.Speed != 0 || q.Ticks > 0 || !q.Brake) {
				t.Fatalf("open underway %+v", q)
			}
			if q.Open == 1 {
				stops[q.Stop] = true
				expected := .226
				if i == 0 {
					expected = [...]float64{.255, .3, .255, 0, .362, 0}[q.Stop]
				}
				if delta := wrapped(junctions[q.Stop] - math.Atan2(q.Z, q.X)); math.Abs(delta-line.direction*expected) > .00001 {
					t.Fatalf("stop misaligned: %.6f", delta)
				}
			}
			if q.Ticks < 0 && (q.Speed != 0 || q.X != v.X || q.Z != v.Z) && v.Ticks != 1 {
				t.Fatalf("sliding at stop: %+v", q)
			}
			// Both noses, including a turn through the azimuth wrap, face
			// the direction of travel. Compare the displacement at mid-tick.
			delta := wrapped(q.Turn - v.Turn)
			turn := v.Turn + delta*.5
			dx, dz := q.X-v.X, q.Z-v.Z
			d := -math.Sin(turn)*dx - math.Cos(turn)*dz
			if math.Abs(delta) > .028 || math.Abs(math.Cos(turn)*dx-math.Sin(turn)*dz) > .00025 || d < -.0001 {
				t.Fatalf("turn %.6f, displacement %.6f", delta, d)
			}
			if math.Abs(d-(q.Travel-v.Travel)) > .00032 {
				t.Fatal("odometer slip", q, v)
			}
			speed = max(speed, q.Speed)
			opening = max(opening, math.Abs(q.Open-v.Open))
			accel = max(accel, math.Abs(q.Speed-v.Speed)*yardHz)
			distErr = max(distErr, math.Abs(d-(q.Speed+v.Speed)/2/yardHz))
			if frame <= line.period {
				tracks[i] = append(tracks[i], q)
			}
			v = q
		}
		if speed > []float64{5.86, 4.47}[i] || accel > 2.9 || distErr > .0024 || opening > .297 || len(stops) != len(line.legs) {
			t.Fatal(i, speed, accel, distErr, opening, stops)
		}
		t.Logf("lane %d period %d, vmax %.4f, amax %.4f, drift %.6f, opening %.4f", i, line.period, speed, accel, distErr, opening)
	}
	if file := os.Getenv("SW_TEST_SERVICE"); file != "" {
		data, err := json.Marshal(tracks)
		if err != nil {
			t.Fatal(err)
		}
		if err = os.WriteFile(file, data, 0600); err != nil {
			t.Fatal(err)
		}
	}
}

func TestTerrainServiceClearance(t *testing.T) {
	checked, lanes := 0, 0
	for _, realm := range []int{0, 1, 34, 4608, 6694} {
		for _, b := range skySurvey(realm)[1:] {
			c := flightChart(b)
			if !c.solid() {
				continue
			}
			w := New()
			z := &sector{world: w}
			for i, site := range c.Sites {
				observer := func(at globePoint, ref int64) *pilot {
					e := &nearFlight{world: c}
					e.At, e.Height, e.Ref, e.Tick = at, site.H+137, ref, uint64(ref*17)
					return &pilot{nearFlight: e}
				}
				a := observer(site.At, 12)
				other := observer(site.At.offsetMeters(-91, 213, c.Radius), 743)
				for _, tick := range []uint64{1, 12, 2501, 97103, 111234567} {
					w.frame = tick
					av := z.publicAir(a).Service
					bv := z.publicAir(other).Service
					if len(av) != 2 || len(bv) != 2 || av[0] != bv[0] || av[1] != bv[1] || av[0].ID != 2*i+1 || av[1].ID != 2*i+2 {
						t.Fatal("two observers disagree", av, bv)
					}
					checked++
				}
				if c.apron(site.At, 3290, 100) != nil || c.apron(site.At.offsetMeters(2500, 0, c.Radius), site.H, 100) != nil {
					t.Fatal("broadcast outside approach")
				}
				// Include the boundary at which a wing enters the service
				// roadway while the feet are already outside the pad edge.
				for j := range 24 {
					sin, cos := math.Sincos(float64(j) * math.Pi / 12)
					for _, r := range []float64{44.45, 47.55, 56, 63, laneLimit + flightSpan - .05} {
						at := site.At.offsetMeters(sin*r, cos*r, c.Radius)
						q := c.surveyLanding(at, 0)
						if q.Block == "" || q.Ceiling+1e-6 < site.H+laneClear {
							t.Fatal("unprotected road", i, j, r, q)
						}
						lanes++
					}
				}
				if got := c.surveyLanding(site.At, 0); got.Site != i || got.Block != "" {
					t.Fatal(got)
				}
			}
		}
	}
	if checked < 45 || lanes < 900 {
		t.Fatal(checked, lanes)
	}
	t.Log("same phase", checked, "swept footprints", lanes)
}
