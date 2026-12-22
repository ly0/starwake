package sim

import (
	"encoding/json"
	"math"
	"os"
	"testing"
)

func TestValleyPaths(t *testing.T) { checkValley(t, 12, 475) }
func checkValley(t *testing.T, count, steps int) {
	var travel, stepsize, rise, turn, brake, farthest, grade float64
	var snapshots, alarms, rests, chase, walk, idle, pairs int
	reserve, bank := math.Inf(1), math.Inf(1)
	var stretch, heightErr, slide float64
	narrow := math.Inf(1)
	meals := 0
	ground, swept, hold := 0, 0, 0
	daylight := math.Inf(1)
	tested := 0
	for id := 0; tested < count && id < SectorCount; id++ {
		for _, s := range skySurvey(id) {
			if s.Index == 0 || s.Moon != 0 || s.Terrain != 7 || tested >= count {
				continue
			}
			c := airChart(s)
			b := seedBiosphere(c)
			if len(b.units) != 42 {
				t.Fatal("nursery", id, c.Name, len(b.units))
			}
			group := b.units[:0]
			for i := range b.units {
				q := &b.units[i]
				if q.path != nil {
					group = append(group, *q)
				}
			}
			if len(group) != 27 {
				t.Fatal("herd", c.Name, len(group))
			}
			b.units = group
			f := &nearFlight{}
			z := &sector{pilots: []*pilot{{nearFlight: f}}}
			var prior [27]wildTrack
			var before, after [27]axis3
			for i, v := range group {
				after[i] = v.At.up().mul(c.Radius)
			}
			for tick := 1; tick <= steps; tick++ {
				for i, v := range group {
					prior[i] = v.wildTrack
				}
				before = after
				f.Phase = "ground"
				if tick%187 < 39 {
					u := prior[(tick/187*11+tested)%27]
					f.Thrust = 1
					f.At = u.At.offsetMeters(66, -34, c.Radius)
					f.Height = u.Height + 16
					f.Phase = "air"
				}
				b.advance(z, uint64(tick))
				for i, v := range group {
					a := v.path
					if v.Kind == reedDeer || v.Kind == reedCat {
						if v.Kind == reedCat && (v.HalfStep == nil || math.Abs(v.Curl) > 1. || math.Abs(v.Power-prior[i].Power) > .271) {
							t.Fatal("missing pounce", v.ID)
						}
						if v.Feet == nil || prior[i].Feet == nil {
							t.Fatal("no feet")
						}
						if v.Graze < 0 || v.Graze > 1 || math.Abs(v.Graze-prior[i].Graze) > .2001 {
							t.Fatal("head motion", v.Graze)
						}
						if v.Graze == 1 {
							meals++
						}
						for leg, touch := range v.Feet {
							f := a.gait.feet[leg]
							for j := 0; j < leg; j++ {
								narrow = min(narrow, math.Sqrt(f.p.sub(a.gait.feet[j].p).sq())/v.scale)
							}
							offset := f.p.sub(a.pos)
							side := offset.sub(v.hoofBase(leg, v.Yaw))
							stretch = max(stretch, math.Sqrt(side.sq())/v.scale)
							h := a.field.bed(f.p)
							if touch[4] == 0 || touch[4] == 1000 {
								ground++
								heightErr = max(heightErr, math.Abs(h-v.Height-float64(touch[1])*.001))
								if touch[4] == 0 && (v.HalfStep == nil || v.HalfStep[leg][4] == 0) {
									hold++
									u := prior[i].Feet[leg]
									delta := trackPoint{float64(touch[0]-u[0]) * .001, -float64(touch[2]-u[2]) * .001}
									slide = max(slide, math.Sqrt(delta.add(a.pos.sub(a.start)).sq()))
								}
							} else {
								swept++
								r := float64(touch[4]) * .001
								lift := 16 * r * r * (1 - r) * (1 - r) * f.lift
								daylight = min(daylight, lift+f.h-h)
							}
						}
					}
					snapshots++
					after[i] = v.At.up().mul(c.Radius)
					d := after[i].sub(before[i]).length()
					farthest = max(farthest, after[i].sub(c.pads[i/9]).length())
					stepsize = max(stepsize, d)
					travel += d
					turn = max(turn, math.Abs(wrapped(v.Yaw-prior[i].Yaw)))
					brake = max(brake, prior[i].Speed-v.Speed)
					rise = max(rise, math.Abs(v.Height-prior[i].Height))
					if d > .1 {
						grade = max(grade, math.Abs(v.Height-prior[i].Height)/d)
					}
					if v.State == running {
						alarms++
					}
					if v.State == resting {
						rests++
					}
					if v.State == stalking {
						chase++
					}
					if v.Speed > 0 {
						walk++
					} else if v.State != resting {
						idle++
					}
					if !v.At.good() || !a.field.supports(a.pos, a.radius) || math.Abs(v.Speed*flightStep-d) > .001 {
						t.Fatal("track", id, v.ID, d, v.Speed)
					}
					h, sea, pad := c.floor(v.At)
					if math.Abs(v.Height-h) > .001 || h < sea || pad >= 0 {
						t.Fatal("shore", h, sea, pad, v.Height)
					}
					for j := 0; j < i; j++ {
						if group[j].path.field != a.field {
							continue
						}
						clearance := skyDistance(before[i], after[i], before[j], after[j]) - a.radius - group[j].path.radius
						reserve = min(reserve, clearance)
						pairs++
					}
					if tick%31 == 1 {
						c.obstacles(v.At, 35, func(o solidFeature) {
							w := o.Width
							if o.Kind == 1 {
								w *= .333
							}
							gap := v.At.up().sub(o.At.up()).length()*c.Radius - w - a.radius
							bank = min(bank, gap)
						})
					}
				}
			}
			tested++
		}
	}
	t.Log("grazing", meals, "minimum normalized foot spacing", narrow)
	if narrow < .532 || meals == 0 {
		t.Fatal("stance")
	}
	t.Log("contacts", ground, "planted", hold, "swing", swept, "height", heightErr, "slide", slide, "reach", stretch, "daylight", daylight)
	if !(ground > 0 && daylight > 0 && swept > 0 && hold > 0 && heightErr <= .000501 && slide < .00142) {
		t.Fatal("foot contact")
	}
	t.Log("planets", tested, "snapshots", snapshots, "pairs", pairs, "minimum", reserve, "from obstacles", bank, "max range", farthest)
	t.Log("travel", travel, "step", stepsize, "rise", rise, "grade", grade, "turn", turn, "brake", brake)
	t.Log("alarm", alarms, "rest", rests, "chase", chase, "moving", walk, "idle", idle)
	if !(tested == count && pairs == steps*count*108 && snapshots == steps*count*27 && reserve > 0 && bank > 0 && alarms > 0 && rests > 0 && chase > 0 && travel > 0 && turn < .316 && brake <= trailBrake*flightStep+.0011) {
		t.Fatal("valley routes")
	}
}

// Export successive radio samples from a real herd, including changes
// of pace, a rest and a low flyby. The renderer checks between the ticks.
func exportHooves(t *testing.T, path string) {
	valley, ok := bodyAt(1, 6)
	if !ok {
		t.Fatal("missing district")
	}
	c := airChart(valley)
	if c.Terrain != 7 {
		t.Fatal("wrong terrain", c.Name, c.Terrain)
	}
	b := seedBiosphere(c)
	chart := b.world
	frame := func() []wildTrack {
		a := make([]wildTrack, 9)
		for i := range a {
			a[i] = b.units[i].wildTrack
		}
		return a
	}
	f := &nearFlight{}
	z := &sector{pilots: []*pilot{{nearFlight: f}}}
	line := [][]wildTrack{frame()}
	for tick := 1; tick <= 330; tick++ {
		f.Phase = "ground"
		if tick >= 90 && tick < 108 || tick >= 231 && tick < 247 {
			f.At = b.units[3].At.offsetMeters(12, 21, c.Radius)
			f.Height = b.units[3].Height + 12
			f.Phase = "air"
			f.Thrust = 1
		}
		b.advance(z, uint64(tick))
		line = append(line, frame())
	}
	raw, err := json.Marshal(map[string]any{"chart": chart, "line": line})
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, raw, 0600); err != nil {
		t.Fatal(err)
	}
}
