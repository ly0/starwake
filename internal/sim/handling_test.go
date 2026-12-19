package sim

import (
	"bytes"
	"encoding/json"
	"math"
	"os/exec"
	"testing"
)

// Compare browser predictions against physical server trajectories using
// the public hull catalogue. No privileged evaluation in a running world.
func TestHandlingParity(t *testing.T) {
	node, err := exec.LookPath("node")
	if err != nil {
		t.Skip("node required for cockpit comparison")
	}
	var input bytes.Buffer
	enc := json.NewEncoder(&input)
	curves := []loadout{{}, {5}, {3}, {17}, {18}, {19}, {20}, {18, 17}, {20, 18, 17}, {5, 18, 19, 17}, {20, 17, 5, 19, 18}}
	n := 0
	drain := func() {
		if input.Len() == 0 {
			return
		}
		cmd := exec.Command(node, "../../tests/handling.mjs")
		cmd.Stdin = &input
		if out, err := cmd.CombinedOutput(); err != nil {
			t.Fatalf("preview: %.2000s %v", out, err)
		} else {
			t.Log(string(out))
		}
		input.Reset()
	}
	for class := range codex.Hulls {
		if input.Len() > 16<<20 {
			drain()
		}
		for _, mounts := range curves {
			for rank := 0; rank <= 5; rank++ {
				p := pilot{}
				p.Active = class
				p.Level = 1 + rank%5
				p.Ranks[0], p.Ranks[12], p.Ranks[13] = rank, rank, 5-rank
				p.Installed[class] = mounts
				p.Devices = (1 << moduleCount) - 1
				p.registerHull(class, true)
				if _, ok := p.loadoutPower(class, mounts); !ok {
					continue
				}
				p.setStats()
				d := p.stats.Drive
				p.BoostTicks = 30
				for i := 0; i < 30; i++ {
					p.thrust(p.drive(), axis3{x: p.drive().limit})
					p.BoostTicks--
				}
				after := 1000 * p.velocity.x
				p.rest()
				p.ship = Entity{}
				dock := 0
				target := Entity{X: 7.8}
				for {
					dock++
					if p.intercept(p.drive(), &target, 2.5, true) {
						break
					}
					if dock >= max(500, int((6/p.drive().limit+3*p.drive().tau)/flightStep)+2) {
						t.Fatal("docking time", d)
					}
				}
				p.rest()
				p.ship = Entity{}
				km := .21 + float64((class*79+rank*43+n*23)%2300)/100
				move := 0
				for {
					move++
					if p.attain(p.drive(), axis3{x: km}) {
						break
					}
					if move >= max(500, int((km/p.drive().limit+6*p.drive().tau)/flightStep)+10) {
						t.Fatal("mark time", d)
					}
				}
				p.ship = Entity{}
				p.BoostTicks = n % 31
				start := p.BoostTicks
				speed := 772 + n%500
				p.velocityAt(axis3{x: float64(speed) / 1000})
				stop := 0
				for p.Speed > 0 {
					stop++
					p.thrust(p.drive(), axis3{})
					p.BoostTicks = max(0, p.BoostTicks-1)
					if stop > max(1000, int(10*p.drive().tau/flightStep)+32) {
						t.Fatal("stop")
					}
				}
				// Keep the full original flight tapes. Exercise each extension's
				// five long manoeuvres once at every rank, and compare analytic
				// speeds, stop and pickup times on every powered loadout.
				var tracks map[string][][4]float64
				if class < legacyShips || mounts == (loadout{}) {
					tracks = benchTrials(t, d)
				}
				if err := enc.Encode(map[string]any{"trials": tracks, "class": class, "rank": rank, "level": p.Level, "slots": mounts, "drive": d, "alignment": d.readyAfter(axis3{}, axis3{x: 1}, 0), "dock": dock, "move": move, "km": km, "hot": after, "pulse": start, "speed": speed, "stop": stop, "coast": math.Abs(p.ship.X) * 1000}); err != nil {
					t.Fatal(err)
				}
				n++
			}
		}
	}
	if n < 350 {
		t.Fatal("incomplete combinations", n)
	}
	drain()
}

// Trace each helm action until its performance mark, plus four seconds of
// follow-through. Use the production integrator and km/s. Trials in the
// browser use metres and a separate implementation for the chart.
func benchTrials(t *testing.T, d handling) map[string][][4]float64 {
	t.Helper()
	result := make(map[string][][4]float64, 5)
	for _, mode := range []string{"start", "coast", "surge", "reverse", "corner"} {
		p := pilot{}
		p.stats.Drive = d
		nominal := p.drive().limit
		switch mode {
		case "surge":
			p.BoostTicks = 30
		case "corner", "reverse", "coast":
			p.velocityAt(axis3{x: nominal})
		}
		remaining := -1
		for tick := 0; tick <= max(900, int(11*p.drive().tau/flightStep)+40); tick++ {
			v := p.velocity
			result[mode] = append(result[mode], [4]float64{p.ship.X, p.ship.Y, v.x, v.y})
			if remaining == 0 {
				break
			}
			order := axis3{x: p.drive().limit}
			hit := false
			switch mode {
			case "start":
				hit = v.x >= .75*nominal
			case "surge":
				hit = p.BoostTicks == 0
			case "coast":
				order = axis3{}
				hit = p.Speed == 0
			case "reverse":
				order = axis3{x: -nominal}
				hit = v.x <= -.75*nominal
			case "corner":
				order = axis3{y: nominal}
				hit = v.y > 0 && math.Abs(v.x) <= v.y*math.Tan(math.Pi/36)
			}
			if remaining < 0 && hit {
				remaining = 20
			}
			if remaining > 0 {
				remaining--
			}
			p.thrust(p.drive(), order)
			p.BoostTicks = max(0, p.BoostTicks-1)
		}
		if remaining != 0 {
			t.Fatal(mode, "failed to reach trial mark", d)
		}
	}
	return result
}
