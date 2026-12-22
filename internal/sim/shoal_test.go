package sim

import (
	"math"
	"testing"
)

func TestShoalWatch(t *testing.T) {
	worlds, seen, checks, alarm, juniors := 0, 0, 0, 0, 0
	closest, deep, minSpeed := 1e6, 1e6, 1e6
	fastest, maxTurn, worstStride, span, delta := 0., 0., 0., 0., 0.
	for id := 0; id < SectorCount && worlds < 24; id++ {
		for _, s := range skySurvey(id) {
			if s.Terrain != 0 || s.Index == 0 || s.Moon != 0 || worlds >= 24 {
				continue
			}
			c := airChart(s)
			if c.speciesSet()&2 == 0 {
				continue
			}
			b := seedBiosphere(c)
			fish := b.units[:0]
			for _, u := range b.units {
				if u.Kind == shoalFin {
					fish = append(fish, u)
				}
			}
			if len(fish) != 18 {
				t.Fatal("fish count", len(fish))
			}
			b.units = fish
			worlds++
			f := &nearFlight{}
			f.Thrust = 1
			z := &sector{pilots: []*pilot{{nearFlight: f}}}
			var from, to [18]axis3
			var last [18]specimen
			for i := range fish {
				if fish[i].school == nil {
					t.Fatal("missing route", s.Index, i)
				}
				to[i] = fish[i].At.up().mul(c.Radius)
			}
			for k := 1; k <= 750; k++ {
				f.Phase = "ground"
				if step := k % 194; step >= 54 && step < 92 {
					f.Phase = "air"
					u := fish[6*((k/194)%3)]
					f.At = u.At.offsetMeters(-112+float64(step-54)*7, 41, c.Radius)
					f.Height = 29
				}
				from = to
				copy(last[:], fish)
				b.advance(z, uint64(139410+k))
				for i, u := range fish {
					seen++
					to[i] = u.At.up().mul(c.Radius)
					h, y, _ := c.floor(u.At)
					deep = min(deep, -h)
					minSpeed = min(minSpeed, u.Speed)
					fastest = max(fastest, u.Speed)
					maxTurn = max(maxTurn, math.Abs(wrapped(u.Yaw-last[i].Yaw)))
					span = max(span, math.Abs(u.Stroke-last[i].Stroke))
					worstStride = max(worstStride, math.Abs(wrapped(u.Stroke-last[i].Stroke)))
					delta = max(delta, math.Abs(u.Speed-last[i].Speed))
					if !u.At.good() || h > -8 || y > 0 || math.Abs(to[i].sub(from[i]).length()-u.Speed*flightStep) > .002 || math.IsNaN(u.Stroke+u.Curl) || !(u.Height < .08 && u.Height > -4.5) {
						t.Fatal("fish position", c.Name, k, u, h, y)
					}
					if u.State == running {
						alarm++
					}
					if u.Small {
						d, _ := u.At.fix(fish[i-2].At, c.Radius)
						if d > 34 || d < 13 {
							t.Fatal("detached young", k, i, d)
						}
						juniors++
					}
					for j := 6 * (i / 6); j < i; j++ {
						d := skyDistance(from[i], to[i], from[j], to[j])
						closest = min(closest, d)
						checks++
						if d < 13.1 {
							t.Fatal("overlap", c.Name, i, j, k, d)
						}
					}
				}
			}
		}
	}
	t.Log("worlds", worlds, "fish", seen, "alarm", alarm, "young", juniors, "depth", deep, "pairs", checks, "spacing", closest)
	t.Log("speeds", minSpeed, fastest, "speedChange", delta, "turn", maxTurn, "strokeStep", worstStride, "wrap", span)
	if worlds != 24 || checks != 810000 || juniors != 108000 || alarm < 1200 || minSpeed < 1 || fastest > 24 || maxTurn > .23 || delta > 1.51 || worstStride >= 2.99 || span < math.Pi {
		t.Fatal("shoal motion")
	}
}
