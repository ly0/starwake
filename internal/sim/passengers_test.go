package sim

import (
	"encoding/json"
	"math"
	"os"
	"reflect"
	"testing"
)

func TestTerrainPassengerTrips(t *testing.T) {
	line := &scheduled[0]
	var track [][]traveller
	var coaches []serviceVehicle
	transfers := map[[3]int]bool{}
	riding, stairs := 0, 0
	var high, fold float64
	c := descentChart{Seed: 4010286557}
	if c.passengers(nil, 0) != nil {
		t.Fatal("passengers without a shuttle")
	}
	for site := 0; site < 3; site++ {
		var prev []traveller
		for f := uint64(0); f <= line.period*5; f++ {
			car := line.at(f, site*2+1)
			shift := passengerFrame(line, f, site)
			for bay, span := range car.Boards {
				at := int(f) + span
				if span < 0 {
					at = int(f) - int(line.dwell) - span
				}
				var expect int8
				for k, r := range passengerFrame(line, uint64(at)+9, site) {
					if r.Bay == bay && r.Step != nil {
						expect = int8(k + 1)
						if r.Turn < 0 {
							expect = -expect
						}
					}
				}
				if car.Flow[bay] != expect {
					t.Fatalf("bad reservation %d at %d bay %d, expected %d", car.Flow[bay], f, bay, expect)
				}
			}
			if len(shift) != 2 || !reflect.DeepEqual(shift, passengerFrame(line, f+line.period*500000, site)) {
				t.Fatalf("cycle lost %d", f)
			}
			if !reflect.DeepEqual(c.passengers([]serviceVehicle{car}, f), passengerFrame(line, c.serviceTime(0, site, f), site)) {
				t.Fatal("incorrect service phase")
			}
			if shift[0].Bay == shift[1].Bay {
				t.Fatalf("two staff allocated the same seat or waiting point %+v", shift)
			}
			if site == 0 && f < line.period*5 {
				track = append(track, shift)
				coaches = append(coaches, car)
			}
			for k, q := range shift {
				if q.ID != 2*site+k+1 || q.X < -.214 || q.X > 4.234 || q.Y < .2459 || q.Y > .5871 || q.Bay < -1 || q.Bay > 3 || q.Sit < 0 || q.Sit > 1 {
					t.Fatal("invalid riding pose", q)
				}
				if q.Bay < 0 {
					if q.Step != nil || q.X != footpath[0][0] || q.Y != footpath[0][1] {
						t.Fatal("outside moving vehicle", q)
					}
					if q.Sit < 1 && car.Ticks > 13 {
						t.Fatal("standing before braking", q, car)
					}
					riding++
				} else if q.X < 1.75 {
					if car.Speed != 0 || car.Ticks >= 0 || car.Stop != line.legs[q.Bay].stop {
						t.Fatal("missing coach", q, car)
					}
					if q.X > .11 && (car.Open != 1 || q.Step == nil) {
						t.Fatal("boarding with step closed", q, car)
					}
					if q.X > .11 {
						stairs++
					}
				}
				if prev != nil {
					p := prev[k]
					high = max(high, math.Abs(q.X-p.X)*yardHz)
					fold = max(fold, math.Abs(q.Sit-p.Sit))
					if p.Bay != q.Bay {
						if (p.Bay < 0) == (q.Bay < 0) || q.X != p.X || q.Y != p.Y || p.Sit != q.Sit || q.Turn != p.Turn {
							t.Fatalf("unconnected frames %+v -> %+v", p, q)
						}
						if q.Bay >= 0 {
							transfers[[3]int{site, k, q.Bay}] = true
							if car.Open != 0 || car.Speed != 0 {
								t.Fatal("alighting before stop", car)
							}
						}
					}
				}
			}
			prev = shift
		}
	}
	t.Log("frames", len(track), "connections", len(transfers), "in transit", riding, "boardings", stairs, "fastest", high, "seat", fold)
	if len(transfers) != 24 || riding <= 1000 || stairs < 240 || high > 1.64 || fold > .258 {
		t.Fatal("invalid service cycle")
	}
	if file := os.Getenv("SW_TEST_COACHES"); file != "" {
		blob, err := json.Marshal(coaches)
		if err != nil {
			t.Fatal(err)
		}
		if err = os.WriteFile(file, blob, 0600); err != nil {
			t.Fatal(err)
		}
	}
	if file := os.Getenv("SW_TEST_PASSENGERS"); file != "" {
		blob, err := json.Marshal(track)
		if err != nil {
			t.Fatal(err)
		}
		if err = os.WriteFile(file, blob, 0600); err != nil {
			t.Fatal(err)
		}
	}
}
