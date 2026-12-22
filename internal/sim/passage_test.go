package sim

import (
	"math"
	"testing"
)

func TestWhalePassage(t *testing.T) {
	count, visits, pairs, levels := 0, 0, 0, 0
	nearest, under, closest, low := 1e6, 1e6, 1e6, 1e6
	top, fast, delta, turn, roll, ascent, maxReach := -1e6, 0., 0., 0., 0., 0., 0.
	const worlds = 18
	for id := 0; id < SectorCount && count < worlds; id++ {
		for _, s := range skySurvey(id) {
			if s.Terrain != 0 || s.Index == 0 || s.Moon != 0 || count >= worlds {
				continue
			}
			c := airChart(s)
			if c.speciesSet()&4 == 0 {
				continue
			}
			b := seedBiosphere(c)
			watch := b.units[:0]
			for _, v := range b.units {
				if v.Kind != wakeWhale {
					continue
				}
				if v.pod == nil {
					t.Fatal("deep water", id, s.Index, c.Name, v.ID)
				}
				watch = append(watch, v)
			}
			if len(watch) != 9 {
				t.Fatal("pod count", len(watch))
			}
			b.units = watch
			count++
			f := &nearFlight{}
			f.Thrust = 1
			z := &sector{pilots: []*pilot{{nearFlight: f}}}
			var last [9]specimen
			var path, prev [9]axis3
			var seen [9][10]int
			for i, v := range watch {
				path[i] = v.At.up().mul(c.Radius)
			}
			for k := 1; k <= 872; k++ {
				f.Phase = "ground"
				if u := k % 216; u >= 55 && u < 97 {
					f.Phase = "air"
					f.At = watch[3*((k/216)%3)].At.offsetMeters(float64(u-76)*10., 54, c.Radius)
					f.Height = 48
				}
				prev = path
				copy(last[:], watch)
				b.advance(z, uint64(548921+k))
				for i, v := range watch {
					entry := last[i]
					visits++
					path[i] = v.At.up().mul(c.Radius)
					d, _ := v.At.fix(c.Sites[i/3].At, c.Radius)
					maxReach = max(maxReach, d)
					low = min(low, v.Speed)
					top = max(top, v.Height)
					fast = max(fast, v.Speed)
					delta = max(delta, math.Abs(v.Speed-entry.Speed))
					turn = max(turn, math.Abs(wrapped(v.Yaw-entry.Yaw)))
					roll = max(roll, math.Abs(v.Bank-entry.Bank))
					ascent = max(ascent, math.Abs(v.Height-entry.Height))
					if math.Abs(wrapped(v.Breath-entry.Breath)) > .042 || math.Abs(wrapped(v.Stroke-entry.Stroke)) > .53 {
						t.Fatal("lost phase", i, k)
					}
					seen[i][v.State]++
					sn, cs := math.Sincos(v.Yaw)
					for _, p := range [][3]float64{{0, 16, 5.5}, {0, -18, 8.4}, {0, 0, 4.4}, {-12, 0, 5.2}, {12, 0, 5.2}} {
						at := v.At.offsetMeters((p[0]*cs+p[1]*sn)*v.scale, (-p[0]*sn+p[1]*cs)*v.scale, c.Radius)
						h, y, _ := c.floor(at)
						under = min(under, v.Height-p[2]*v.scale-h)
						levels++
						if y > 0 || v.Height-p[2]*v.scale-h < 1.1 {
							t.Fatalf("shore %d %d %d %d h %.2f y %.2f depth %.2f probe %v", id, s.Index, i, k, h, y, v.Height, p)
						}
					}
					if v.Small {
						leader := watch[i-2]
						ahead, bearing := v.At.fix(leader.At, c.Radius)
						nearest = min(nearest, ahead)
						if ahead < 35 || ahead > 61 || math.Abs(wrapped(v.Yaw-bearing)) > .51 {
							t.Fatal("calf", i, ahead, bearing, v.Yaw)
						}
					}
					for j := 3 * (i / 3); j < i; j++ {
						closest = min(closest, skyDistance(prev[i], path[i], prev[j], path[j]))
						pairs++
					}
				}
			}
			for i, states := range seen {
				if states[exhaling] < 16 || states[deepDive] < 68 || states[surfacing] < 68 || states[running] < 1 {
					t.Fatal("cycle", i, states)
				}
			}
		}
	}
	t.Log("worlds", count, "tracks", visits, "pairs", pairs, "probes", levels, "clearance", under, "spacing", closest, "calf", nearest, "reach", maxReach)
	t.Log("crest", top, "speed", low, fast, "pace", delta, "yaw", turn, "bank", roll, "ascent", ascent)
	if count != worlds || closest < 39 || low < 4.5 || fast > 15.1 || delta > .61 || turn > .028 || roll > .03 || ascent > .4 || maxReach > 2500 || top > -.4 {
		t.Fatal("swimming envelope")
	}
}
