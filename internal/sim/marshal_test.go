package sim

import (
	"encoding/json"
	"math"
	"os"
	"reflect"
	"testing"
)

// Check every service tick, including approaching from outside the
// visibility limit and immediately after a full clock wrap.
func TestTerrainMarshals(t *testing.T) {
	if marshals(nil) != nil || marshals([]serviceVehicle{{ID: 2}}) != nil {
		t.Fatal("marshal without a passenger route")
	}
	var tracks [][]rampMarshal
	var speed, yaw float64
	openings, signs, dispatches := 0, 0, 0
	line := &scheduled[0]
	for site := 0; site < 3; site++ {
		var prev []rampMarshal
		for f := uint64(0); f <= line.period; f++ {
			v := line.at(f, site*2+1)
			crew := marshals([]serviceVehicle{v})
			later := line.at(f+line.period*7217, v.ID)
			if len(crew) != 4 || !reflect.DeepEqual(crew, marshals([]serviceVehicle{later})) {
				t.Fatalf("crew drift %d %+v", f, crew)
			}
			if site == 0 && f < line.period {
				tracks = append(tracks, crew)
			}
			for i, q := range crew {
				if q.ID != site*4+i+1 || q.X < 2.736 || q.X > 4.148 || q.Z < -4.322 || q.Z > -1.107 || q.Stride < 0 || q.Stride > 16 {
					t.Fatal("off platform", f, q)
				}
				if prev != nil {
					a := prev[i]
					speed = max(speed, math.Hypot(q.X-a.X, q.Z-a.Z)*yardHz)
					yaw = max(yaw, math.Abs(wrapped(q.Turn-a.Turn))*yardHz)
					if math.Abs(wrapped(q.Phase-a.Phase)-2*math.Pi/float64(line.period)) > .00011 {
						t.Fatal("phase jump", f, q)
					}
				}
				movement := q.Stride > 0 && q.Stride < 16 && q.Stride != 8
				if movement && (q.Guide != 0 || q.Clear != 0 || q.Check != 0) {
					t.Fatal("task while walking", f, q)
				}
				if v.Boards[i] < 0 {
					if q.Stride != 8 || v.Stop != line.legs[i].stop || v.Speed != 0 {
						t.Fatal("missed shuttle", f, q, v)
					}
					if v.Open == 1 {
						openings++
					}
				}
				if q.Guide == 1 {
					signs++
					if v.Stop != line.legs[i].stop || v.Open > 0 {
						t.Fatal("guiding when door open", f, q, v)
					}
				}
				if q.Clear == 1 {
					dispatches++
					if v.Boards[i] < -int(line.dwell/2) {
						t.Fatal("early release", f, q, v)
					}
				}
			}
			prev = crew
		}
	}
	t.Log("service", len(tracks), "top speed", speed, "turn", yaw, "doors", openings, "guide", signs, "clear", dispatches)
	if speed > .85 || yaw > 1.84 || openings != 276 || signs < 100 || dispatches < 84 {
		t.Fatal("incomplete duty cycle")
	}
	if out := os.Getenv("SW_TEST_MARSHALS"); out != "" {
		data, err := json.Marshal(tracks)
		if err != nil {
			t.Fatal(err)
		}
		if err = os.WriteFile(out, data, 0600); err != nil {
			t.Fatal(err)
		}
	}
}
