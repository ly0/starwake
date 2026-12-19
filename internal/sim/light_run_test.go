package sim

import (
	"bytes"
	"encoding/json"
	"math"
	"math/rand/v2"
	"os/exec"
	"testing"
)

func lightRequest(p *pilot, i int) Command {
	c := Command{Op: "lightRun", Mode: "start", Origin: p.sector + 1, Item: p.grid.info.Orbit, Slot: p.Class, Value: i, Ref: int64(p.grid.world.frame + 1)}
	if i == 2 {
		c.Price = p.stats.Drive.Cost
	}
	return c
}
func flyLights(t *testing.T, r *rig, course, cut int) *harbourLane {
	t.Helper()
	p := r.p
	r.do(lightRequest(p, course))
	if !p.inHarbourTrial() || p.practice.Index != course {
		t.Fatal("start", p.Action, p.notices, p.practice)
	}
	s := p.practice
	base := p.position()
	d := p.stats.Drive
	if course == 1 {
		hold := int(math.Ceil(max(3.4, 1.25*d.cruise(false).tau)*5-1e-9)) + 5
		steps(r.World, hold)
		r.do(Command{Op: "cruise", Origin: p.sector + 1, Item: p.grid.info.Orbit, Value: 45})
		cut = int(math.Ceil(max(3.4, 1.7*d.cruise(false).tau)*5-1e-9)) + 17
	}
	steps(r.World, cut)
	if p.Action != "cruise" || p.velocity.length() < driftFloor {
		t.Fatal("lost power", *s, p.Action, p.notices)
	}
	speed := p.velocity
	r.do(Command{Op: "stop"})
	if p.velocity != speed || p.Action != "idle" || s.Stage != "glide" {
		t.Fatal("brake", p.Action, p.Speed, *s)
	}
	for i := 0; i < trialLimit(p.Class) && p.inHarbourTrial(); i++ {
		steps(r.World, 1)
	}
	if s.Stage != "finish" || s.Cut == 0 || p.velocity != (axis3{}) || math.Abs(p.position().sub(base).length()*1e6-float64(s.At)) > .501 {
		t.Fatalf("lost trial: %+v, vel %v, err %f", s, p.velocity, p.position().sub(base).length()*1e6-float64(s.At))
	}
	return s
}

func TestLightRunLessons(t *testing.T) {
	r := berth(t)
	p := r.p
	keep := p.Credits
	r.do(Command{Op: "undock"})
	for idx, k := range []int{27, 29, 30, 30, 28, 31} {
		a := flyLights(t, r, 0, k)
		award := []int{480, 360, 360, 0, 0, 0}[idx]
		keep += award
		if a.Reward != award || p.Credits != keep || !p.career.valid() {
			t.Fatal(idx, *a, p.Credits, keep)
		}
		if k == 30 && (a.Steps != 104 || a.CutAt != 7675584 || a.CutSpeed != 1736 || a.At != 10799161 || a.Medal != 3) {
			t.Fatal(*a)
		}
	}
	for i := 1; i < 3; i++ {
		a := flyLights(t, r, i, 48)
		keep += harbourFee[i]
		if a.Reward != harbourFee[i] || p.Credits != keep || !p.career.valid() || a.Medal != 3 {
			t.Fatal(i, *a, p.Credits, keep)
		}
	}
	log := p.LightsBook
	data := r.World.Snapshot()[p.ID]
	if !bytes.Contains(data, []byte("lightsBook")) || bytes.Contains(data, []byte("lightRun")) {
		t.Fatal("transient route in save")
	}
	r.reload(t, 120)
	if r.p.practice != nil || r.p.LightsBook != log || r.p.Credits != keep {
		t.Fatal("save", r.p.LightsBook)
	}
	trial := flyLights(t, r, 0, 30)
	if trial.Better || trial.Reward != 0 || r.p.Credits != keep {
		t.Fatal(*trial)
	}
	for i, b := range []harbourBest{{MM: 1}, {Hull: -1, Steps: 5, Cut: 4}, {Hull: hullCount, Steps: 5, Cut: 3}, {Steps: 4, Cut: 4}, {Steps: 0, Cut: 1}, {Steps: harbourLimit + 1, Cut: 3}, {Steps: 3, Cut: 1, MM: 1100001}, {Steps: 3, Cut: 1, MM: -1100001}} {
		reject := r.p.career
		reject.LightsBook[0] = b
		if reject.valid() {
			t.Fatal("invalid best", i)
		}
	}
	t.Log("courses funded once, through save and rejoin", log)
}
func TestLightRunCancelled(t *testing.T) {
	for i, op := range []string{"boost", "cruise", "move", "throttle", "exit", "double", "drift", "time", "limit", "early", "skip", "reset", "overrun", "reload"} {
		t.Run(op, func(t *testing.T) {
			r := berth(t)
			p := r.p
			credits := p.Credits
			on := lightRequest(p, 0)
			r.do(on)
			if p.practice != nil {
				t.Fatal("start in dock")
			}
			r.do(Command{Op: "undock"})
			for _, k := range []int{-1, 3, 55} {
				r.do(lightRequest(p, k))
				if p.practice != nil {
					t.Fatal("course", k)
				}
			}
			for _, key := range []string{"origin", "site", "hull", "cost", "age", "future", "energy"} {
				c := lightRequest(p, 2)
				p.Energy = 100
				switch key {
				case "origin":
					c.Origin++
				case "site":
					c.Item++
				case "hull":
					c.Slot++
				case "cost":
					c.Price++
				case "age":
					c.Ref = 0
				case "future":
					c.Ref += 3
				case "energy":
					p.Energy = c.Price - 1
				}
				old := p.Energy
				r.do(c)
				if p.practice != nil || p.Energy != old || p.Action != "idle" || p.BoostTicks != 0 {
					t.Fatal("accepted", key)
				}
			}
			p.Energy = 100
			r.do(on)
			s := p.practice
			if !p.inHarbourTrial() {
				t.Fatal("did not start", i)
			}
			r.do(lightRequest(p, 2))
			if p.practice != s || p.BoostTicks != 0 || p.Energy != 100 {
				t.Fatal("concurrent start")
			}
			if op == "early" {
				r.do(Command{Op: "stop"})
				steps(r.World, 1)
			} else if op == "time" {
				r.do(Command{Op: "cruise", Origin: 1, Value: 1})
				steps(r.World, harbourLimit)
			} else {
				steps(r.World, 3)
				switch op {
				case "boost", "move", "cruise":
					r.do(Command{Op: op, Mode: map[string]string{"cruise": "reverse"}[op], Origin: 1, Value: 100, X: 4, Y: 6})
					steps(r.World, 1)
				case "throttle":
					r.do(Command{Op: "stop"})
					r.do(Command{Op: "cruise", Origin: 1, Value: 75})
				case "exit":
					v := p.velocity
					r.do(Command{Op: "lightRun", Mode: "exit", Ref: 44})
					if p.practice != s {
						t.Fatal("stale cancellation")
					}
					r.do(Command{Op: "lightRun", Mode: "exit", Ref: int64(s.Start)})
					if p.practice != nil || p.Action != "idle" || p.velocity != v {
						t.Fatal("exit")
					}
					return
				case "drift":
					p.ship.Z += .01
					steps(r.World, 1)
				case "limit":
					p.Credits = maxBalance
					credits = p.Credits
					steps(r.World, 27)
					r.do(Command{Op: "stop"})
					steps(r.World, 90)
				case "skip":
					r.do(Command{Op: "stop"})
					steps(r.World, 90)
				case "double":
					r.do(Command{Op: "stop"})
					r.do(on)
					steps(r.World, 90)
				case "reset":
					p.bumps++
					steps(r.World, 1)
				case "overrun":
					steps(r.World, 40)
				case "reload":
					r.reload(t, 1)
					if r.p.practice != nil || r.p.LightsBook != (harbourBook{}) {
						t.Fatal("reconnected in motion")
					}
					return
				}
			}
			if p.inHarbourTrial() || p.LightsBook != (harbourBook{}) || p.Credits != credits || s.Reward != 0 {
				t.Fatal("outcome", op, *s, p.Action)
			}
		})
	}
}

func TestLightRunInstruments(t *testing.T) {
	r := berth(t)
	p := r.p
	p.smallOwner = true
	p.compact = true
	r.do(Command{Op: "undock"})
	peer := join(t, r.World, "peer", 0)
	r.do(lightRequest(p, 0))
	count := 0
	var first *harbourReading
	for range 4 {
		r.Tick(func(id string, packet []byte) {
			if bytes.Contains(packet, []byte("lightRun")) {
				var v Self
				if id != p.ID || IsPackedSelf(packet) || json.Unmarshal(packet, &v) != nil || v.LightRun == nil || v.LightRun.Steps != count+1 {
					t.Fatalf("private reading %d %s", count, id)
				}
				if count == 0 {
					first = p.LightRun
				}
				count++
			}
		})
	}
	if count != 4 || first.Steps != 1 || p.LightRun.Steps != 4 || peer.LightRun != nil {
		t.Fatal("snapshot reused", count)
	}
}
func TestLightRunCrossing(t *testing.T) {
	rng := rand.New(rand.NewPCG(11, 4))
	for range 8192 {
		m := envelope{limit: 23, tau: .2 + 13*rng.Float64()}
		initial, u := rng.Float64()*21, rng.Float64()*21
		t0 := rng.Float64() * flightStep
		x, v := m.advance(axis3{x: initial}, axis3{x: u}, t0)
		got := passSpeed(m, initial, u, x.x*1000)
		if math.Abs(float64(got)-1000*v.x) > .50001 {
			t.Fatal(got, v.x)
		}
	}
}

func TestLightRunFleet(t *testing.T) {
	fleetCases(t, func(t *testing.T, first int) {
		r := berth(t)
		p := r.p
		n := 0
		var longest, largest, fastest int
		for i := first; i < len(codex.Hulls); i += flightGroups {
			h := codex.Hulls[i]
			for fit := range fittings {
				for _, kit := range []loadout{{}, {5}, {18, 17, 3}, {19, 20}, {17, 5}, {20, 3, 18}} {
					p.Active, p.Level, p.Fit = i, 1, fit
					p.Installed[i] = kit
					for k := range p.Ranks {
						p.Ranks[k] = 0
					}
					if kit[0] == 20 || kit[0] == 19 {
						p.Level = 10
						for k := range p.Ranks {
							p.Ranks[k] = skillCap
						}
					}
					for course := range harbourCount {
						r.z.dock(p)
						p.setStats()
						p.Hull, p.Shield, p.Energy = p.MaxHull, p.MaxShield, 100
						r.do(Command{Op: "undock"})
						p.LightsBook = harbourBook{}
						count := 48
						if course == 0 {
							count = int(math.Round(54000 / float64(p.MaxSpeed)))
						}
						attempt := flyLights(t, r, course, count)
						if attempt.Medal < 1 || (course != 0 && attempt.Medal < 3) {
							t.Fatal("course not reachable", h.Name, fit, kit, *attempt)
						}
						largest = max(largest, attempt.Target)
						fastest = max(fastest, attempt.Through[0])
						longest = max(longest, attempt.Steps)
						n++
					}
				}
			}
		}
		t.Logf("%d live flights; %d m longest; %.1f s slowest; %d m/s fastest gate", n, largest, float64(longest)*flightStep, fastest)
	})
}

func TestLightRunBerths(t *testing.T) {
	var ports, lanes int
	z := &sector{}
	var limit float64
	ranges := [hullCount]float64{}
	for i := range codex.Hulls {
		for fit := range fittings {
			for _, kit := range []loadout{{3, 18, 20}, {5, 3, 19}, {19, 20, 3}, {5, 20, 3}, {19, 18, 3}, {5, 3, 20, 18}, {19, 3, 20, 18}, {3, 18, 20, 19, 5}} {
				p := pilot{}
				p.Active, p.Level, p.Fit = i, 10, fit
				p.Installed[i] = kit
				for k := range p.Ranks {
					p.Ranks[k] = skillCap
				}
				p.setStats()
				d := p.stats.Drive
				for j := range harbourCount {
					reach := float64(lightPlan(d, j).Target)/1000 + 3 + flightStep*d.cruise(true).limit
					ranges[i] = max(ranges[i], reach)
					limit = max(reach, limit)
				}
			}
		}
	}
	for id, star := range geo.Stars {
		for way := range star.Ways {
			if !hasStation(id, way) {
				continue
			}
			ports++
			z.info = SectorInfo{ID: id, Orbit: way}
			z.port = radialAnchor(id, way)
			z.port.Kind = "station"
			center := axis3{z.port.X, z.port.Y, z.port.Z}
			for i, reach := range ranges {
				p := pilot{grid: z, Self: Self{Class: i}}
				p.ship.RimM = (codex.Hulls[i].RadiusMM + 999) / 1000
				pos := z.undockPoint(&p)
				space := p.flightSpace()
				line, ok := z.lightBearing(space, pos, center, reach)
				tip := pos.add(line.mul(reach))
				if !ok || !inVolume(tip.x, tip.y, tip.z) || math.Abs(line.length()-1) > 1e-9 || space.body.occupied(pos, space.radius) || space.body.cast(pos, line.mul(reach), space.radius).hit() {
					t.Fatal("blocked launch", id, way, i, reach, pos, line, ok)
				}
				lanes++
			}
		}
	}
	for _, pos := range []axis3{{-192, -192, 192}, {192, 192, 192}, {0, 0, 191.99}, {12, 189, 191}} {
		line, ok := z.lightBearing(freeFlight{}, pos, axis3{}, limit)
		tip := pos.add(line.mul(limit))
		if !ok || !inVolume(tip.x, tip.y, tip.z) {
			t.Fatal(pos, line, tip)
		}
	}
	if ports != 15206 || lanes != ports*hullCount {
		t.Fatal(ports, lanes)
	}
	t.Logf("%d ports, %d launch bearings tested, reach through %.2f km", ports, lanes, limit)
}

func TestLightRunComparison(t *testing.T) {
	node, err := exec.LookPath("node")
	if err != nil {
		t.Skip("requires node for the cockpit comparison")
	}
	rng := rand.New(rand.NewPCG(289, 3197))
	var input bytes.Buffer
	enc := json.NewEncoder(&input)
	for i, h := range codex.Hulls {
		for fit := range fittings {
			for n := range 64 {
				p := pilot{}
				p.Active, p.Level, p.Fit = i, 1+n%10, fit
				for k := range p.Ranks {
					p.Ranks[k] = rng.IntN(skillCap + 1)
				}
				copy(p.Installed[i][:h.Sockets], rng.Perm(moduleCount))
				p.setStats()
				d := p.stats.Drive
				for k := range harbourCount {
					plan := lightPlan(d, k)
					pct := []int{100, 1, 45, 100, 75, 13, 90, 99}[n%8]
					fresh := n%3 == 0
					ticks := 0
					if !fresh {
						ticks = rng.IntN(51)
					}
					dx, v := d.project(axis3{}, axis3{x: 1}, map[bool]int{true: 30}[k == 2], ticks)
					if err := enc.Encode([]any{d, plan, dx.x * 1000, v.x * 1000, pct, ticks}); err != nil {
						t.Fatal(err)
					}
				}
			}
		}
	}
	cmd := exec.Command(node, "../../tests/lightmath.mjs")
	cmd.Stdin = &input
	out, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatalf("%s %s", out, err)
	}
	t.Log(string(out))
}

func TestLightRunQuietChannel(t *testing.T) {
	trials := 0
	for _, phase := range []int{0, 21, 108, 329, 480, 731, 986} {
		for _, course := range []int{0, 1, 2} {
			r := berth(t)
			p := r.p
			steps(r.World, phase)
			r.do(Command{Op: "undock"})
			// Exercise both the tutorial entry point and the normal departure
			// point with the real moving NPCs. A practice ship remains visible.
			if phase%2 == 0 {
				p.ship.X, p.ship.Y, p.ship.Z = 0, 0, 0
			}
			cut := []int{30, 56, 48}[course]
			a := flyLights(t, r, course, cut)
			if a.Medal != 3 || p.Shield != p.MaxShield || p.regenDelay > 0 || p.Hull != p.MaxHull {
				t.Fatal(phase, course, p.Hull, p.Shield, p.regenDelay, *a)
			}
			trials++
		}
	}
	t.Log(trials, "normal and tutorial launches with live patrols")
}

// The start and abort can be accepted in the same physics step, well
// before the first owner packet. Neither can be replayed onto a new run.
func TestLightRunBeforeAcknowledgement(t *testing.T) {
	r := berth(t)
	p := r.p
	r.do(Command{Op: "undock"})
	on := lightRequest(p, 0)
	steps(r.World, 2)
	r.do(on)
	if !p.inHarbourTrial() || int64(p.practice.Start) == on.Ref {
		t.Fatal("latency")
	}
	cancel := Command{Op: "lightRun", Mode: "cancel", Ref: on.Ref}
	r.do(cancel)
	if p.Action != "idle" || p.practice != nil || p.Speed != 0 {
		t.Fatal("pre-frame abort")
	}
	r.do(on)
	if p.practice != nil {
		t.Fatal("replayed start")
	}
	b := lightRequest(p, 0)
	r.do(b)
	steps(r.World, 6)
	r.do(cancel)
	if !p.inHarbourTrial() || p.Action != "cruise" {
		t.Fatal("old abort")
	}
	v := p.velocity
	r.do(Command{Op: "lightRun", Mode: "cancel", Ref: b.Ref})
	if p.Action != "idle" || p.practice != nil || v != p.velocity {
		t.Fatal("in-flight abort")
	}
	steps(r.World, 100)
	a := flyLights(t, r, 0, 30)
	r.do(Command{Op: "cruise", Origin: p.sector + 1, Item: p.grid.info.Orbit, Value: 25})
	steps(r.World, 1)
	if p.practice != nil || p.Action != "cruise" || a.Medal != 3 {
		t.Fatal("expired debrief")
	}
}
