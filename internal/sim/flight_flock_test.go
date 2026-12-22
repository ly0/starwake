package sim

import (
	"math"
	"testing"
)

// Minimum spacing across a whole rendered interval, including approaches
// between successive 5 Hz reports. Both centres move on the same clock.
func skyDistance(a0, a1, b0, b1 axis3) float64 {
	p := b0.sub(a0)
	v := b1.sub(a1).sub(p)
	r := airLimit(-p.dot(v)/max(1e-12, v.dot(v)), 1)
	return p.add(v.mul(max(0., r))).length()
}

func TestWindrayFlock(t *testing.T) { checkSkyFlock(t, 0, glideRay, 12) }
func TestPinionFlock(t *testing.T)  { checkSkyFlock(t, 7, sailBird, 12) }

func checkSkyFlock(t *testing.T, terrain, kind, count int) {
	coasting, active, beats := 0, 0, 0
	clearRun, steep, tight := 0, 0, 0
	tested, alarms, brakes, checks := 0, 0, 0, 0
	start := 99.
	var climb, bump, maxSlope float64
	clear := math.Inf(1)
	var bank, pitch, rollRate, climbRate float64
	closest, turn, loss, slowest := 1.e9, 0., 0., 1.e9
	for id := 0; id < SectorCount && tested < count; id++ {
		for _, s := range skySurvey(id) {
			if s.Index == 0 || s.Moon != 0 || int(s.Terrain) != terrain || tested >= count {
				continue
			}
			c := airChart(s)
			if c.speciesSet()&(1<<kind) == 0 {
				continue
			}
			b := seedBiosphere(c)
			group := b.units[:0]
			for _, q := range b.units {
				if q.Kind == kind {
					group = append(group, q)
				}
			}
			b.units = group
			if kind == sailBird && tested == 0 && len(group) > 0 {
				// A bird returning across the edge of a stale survey
				// must start looking beyond it before it reaches the rim.
				lead := group[0]
				origin := lead.ridge
				pos := lead.At.offsetMeters(601, 0, c.Radius)
				_, surface, _ := c.floor(pos)
				lead.soar(c, pos, surface, 0)
				if lead.ridge == origin || lead.ridge.origin.sub(pos.up().mul(c.Radius)).length() > .01 {
					t.Fatal("lookahead margin")
				}
			}
			if len(group) != 15 {
				t.Fatal("flyers", c.Name, len(group))
			}
			tested++
			f := &nearFlight{}
			f.Phase = "ground"
			f.Thrust = 1
			z := &sector{pilots: []*pilot{{nearFlight: f}}}
			var before [15]specimen
			var from, to [15]axis3
			for i := range group {
				to[i] = group[i].At.up().mul(c.Radius)
			}
			for step := 1; step <= 1000; step++ {
				copy(before[:], group)
				from = to
				f.Phase = "ground"
				if step%178 < 43 {
					a := before[(step/178*3+tested)%len(group)]
					f.At = a.At.offsetMeters(63, 33, c.Radius)
					f.Height = a.Height
					f.Phase = "flight"
				}
				b.advance(z, uint64(step))
				for i, q := range group {
					to[i] = q.At.up().mul(c.Radius)
					if q.State == running {
						alarms++
					}
					if q.Speed < before[i].Speed-1e-6 {
						brakes++
					}
					if kind == sailBird {
						if step > 60 && q.State == soaring {
							clearRun++
							if math.Abs(q.Bank) > .56 {
								steep++
							}
							if radius, _ := q.At.fix(q.home, c.Radius); radius < 140 {
								tight++
							}
						}
						d := wrapped(q.Stroke - before[i].Stroke)
						if !(d > .48 && d < 1.46 && q.Power > 0 && q.Power <= 1 && math.Abs(q.Power-before[i].Power) < .191) {
							t.Fatal("pinion crank", i, d, q.Power)
						}
						if q.Power < .16 {
							coasting++
						}
						if q.Power > .76 {
							active++
						}
						if q.Stroke < before[i].Stroke {
							beats++
						}
					}
					start = min(start, q.Speed)
					rise := (q.Height - before[i].Height) / flightStep
					climb = max(climb, math.Abs(rise))
					maxSlope = max(maxSlope, math.Abs(rise)/max(.01, q.Speed))
					bump = max(bump, math.Abs(rise-before[i].climb)/flightStep)
					_, surface, _ := c.floor(q.At)
					clear = min(clear, q.Height-surface)
					bank = max(bank, math.Abs(q.Bank))
					pitch = max(pitch, math.Abs(q.Pitch))
					rollRate = max(rollRate, math.Abs(q.Bank-before[i].Bank))
					climbRate = max(climbRate, math.Abs(q.Pitch-before[i].Pitch))
					if step > 40 {
						slowest = min(slowest, q.Speed)
					}
					turn = max(turn, math.Abs(wrapped(q.Yaw-before[i].Yaw)))
					loss = max(loss, before[i].Speed-q.Speed)
					if !q.At.good() || math.IsNaN(q.Height+q.Speed) || q.Speed <= 0 || math.Abs(to[i].sub(from[i]).length()-q.Speed*flightStep) > .002 {
						t.Fatal("track", c.Name, step, q)
					}
					for j := 0; j < i; j++ {
						d := skyDistance(from[i], to[i], from[j], to[j])
						closest = min(closest, d)
						checks++
						if d < skyCorridor-.001 {
							t.Fatal("spacing", c.Name, step, i, j, d)
						}
					}
				}
			}
		}
	}
	if !(climb < 18.001 && bump < 5.711 && clear > 86) {
		t.Fatal("unscheduled climb", climb, bump, clear)
	}
	t.Log("climb", climb, "accel", bump, "clearance", clear, "slope", maxSlope)
	t.Log("attitude", bank, pitch, "change", rollRate, climbRate)
	if !(bank > .35 && bank <= .621 && pitch > .15 && pitch <= .513 && rollRate < .134 && climbRate < .117) {
		t.Fatal("attitude")
	}
	t.Log("planets", tested, "checks", checks, "closest", closest, "alarms", alarms, "braking", brakes, "maxTurn", turn, "maxLoss", loss, "slowest", slowest, "start", start)
	if kind == sailBird {
		t.Log("coast", coasting, "active", active, "beats", beats)
		t.Log("gliding", clearRun, "steep", steep, "tight", tight)
		if clearRun < count*7000 || steep > clearRun/6 || tight > clearRun/6 {
			t.Fatal("tight circling")
		}
		if coasting < 1000*count || active < 1000*count || beats < 1000*count {
			t.Fatal("stroke coverage")
		}
	}
	if kind == sailBird && (clear < 92 || loss > 5.5) {
		t.Fatal("canopy or turn clearance")
	}
	if tested != count || alarms == 0 || turn > .240001 || checks != count*105000 || slowest < 18 || loss > 11 {
		t.Fatal("coverage")
	}
}
