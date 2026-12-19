package sim

import (
	"bytes"
	"encoding/json"
	"math"
	"math/rand/v2"
	"os/exec"
	"testing"
)

// Compare the plotted stop against the actual flight loop, not another
// closed-form integral. Use exact positions here. The in-browser test
// separately covers the public scene's 10-metre quantisation.
func TestGovernorDriftParity(t *testing.T) {
	node, err := exec.LookPath("node")
	if err != nil {
		t.Skip("node required for cockpit comparison")
	}
	var input bytes.Buffer
	enc := json.NewEncoder(&input)
	rng := rand.New(rand.NewPCG(15929, 5135))
	fits := []loadout{{}, {5}, {17}, {19}, {20}, {18, 17}, {5, 18, 19, 17}, {20, 17, 5, 19, 18}}
	for class := range codex.Hulls {
		for n := 0; n < 512; n++ {
			p := pilot{}
			p.Action = "idle"
			p.Active = class
			p.Level = 1 + n%5
			p.Ranks[0], p.Ranks[12], p.Ranks[13] = rng.IntN(6), rng.IntN(6), rng.IntN(6)
			p.Installed[class] = fits[rng.IntN(len(fits))]
			p.registerHull(class, true)
			p.Devices = (1 << moduleCount) - 1
			if _, ok := p.loadoutPower(class, p.Installed[class]); !ok {
				p.Installed[class] = loadout{19}
			}
			p.setStats()
			p.BoostTicks = rng.IntN(31)
			if n%4 == 0 {
				p.BoostTicks = 0
			}
			pulse := p.BoostTicks
			var location [3]float64
			vel := axis3{rng.Float64() - .5, rng.Float64() - .5, rng.Float64() - .5}.direction()
			maxV := float64(p.stats.Drive.Peak)
			speed := .51 + rng.Float64()*maxV
			if n%13 == 0 {
				speed = .51 + rng.Float64()*5
			}
			if n == 0 {
				speed = .5
				vel = axis3{x: 1}
			}
			if n == 1 {
				speed = 0
			}
			motion := millimetresPerSecond(vel.mul(speed * .001))
			p.velocityAt(axis3{float64(motion[0]) * 1e-6, float64(motion[1]) * 1e-6, float64(motion[2]) * 1e-6})
			for i, m := range motion {
				location[i] = (rng.Float64() - .5) * 150
				if int(n%5) > i {
					location[i] = math.Copysign(localLimitKM-rng.Float64()*2, float64(m))
				}
			}
			p.ship.X, p.ship.Y, p.ship.Z = location[0], location[1], location[2]
			var length float64
			var ticks, hits int
			for p.velocity != (axis3{}) {
				start := p.position()
				previous := p.velocity
				p.thrust(p.drive(), axis3{})
				length += p.position().sub(start).length() * 1000
				if math.Abs(p.ship.X) == localLimitKM && previous.x != 0 || math.Abs(p.ship.Y) == localLimitKM && previous.y != 0 || math.Abs(p.ship.Z) == localLimitKM && previous.z != 0 {
					hits++
				}
				p.BoostTicks = max(0, p.BoostTicks-1)
				ticks++
				if ticks > max(1000, int(12*p.drive().tau/flightStep)+31) {
					t.Fatal("runaway", class, n)
				}
			}
			if err := enc.Encode(map[string]any{"limit": p.grid.limitKM(), "class": class, "case": n, "d": p.stats.Drive, "position": location, "motion": motion, "hot": pulse, "metres": length, "end": [3]float64{p.ship.X, p.ship.Y, p.ship.Z}, "steps": ticks, "hits": hits}); err != nil {
				t.Fatal(err)
			}
		}
	}
	cmd := exec.Command(node, "../../tests/coastcheck.mjs")
	cmd.Stdin = &input
	if out, err := cmd.CombinedOutput(); err != nil {
		t.Fatalf("%s %v", out, err)
	} else {
		t.Log(string(out))
	}
}

// Check the radius editor at every legal kilometre. Measure actual motion
// after settlement in the full 3D controller, including angular advance
// per tick. The browser computes its own estimate from the drive record.
func TestGovernorCircleBench(t *testing.T) {
	node, err := exec.LookPath("node")
	if err != nil {
		t.Skip("node required for orbit comparison")
	}
	var input bytes.Buffer
	enc := json.NewEncoder(&input)
	fits := []loadout{{}, {5}, {17}, {18, 20}}
	hub := Entity{X: 2, Y: -1, Z: 3}
	total := 0
	for class := range codex.Hulls {
		for _, mounts := range fits {
			p := pilot{}
			p.Active = class
			p.Level = 1
			p.Installed[class] = mounts
			p.registerHull(class, true)
			p.Devices = (1 << moduleCount) - 1
			if _, ok := p.loadoutPower(class, mounts); !ok {
				continue
			}
			p.setStats()
			d := p.stats.Drive
			for _, setting := range []int{1, 25, 75, 100} {
				for km := 1; km <= 24; km++ {
					p.stop()
					p.rest()
					r := float64(km) + p.ship.rim()
					p.ship.X, p.ship.Y, p.ship.Z = hub.X+.6*r, hub.Y, hub.Z+.8*r
					p.Action, p.OrbitKM, p.throttle = "orbit", km, setting
					m := p.localDrive(p.drive())
					for step := 0; step < max(1450, int(25*m.tau/flightStep)); step++ {
						p.circle(m, &hub)
					}
					a := separationVector(&hub, &p.ship)
					p.circle(m, &hub)
					b := separationVector(&hub, &p.ship)
					if math.Abs(b.length()-r) > 1e-7 {
						t.Fatalf("radius not stable hull %d modules %v setting %d r=%d actual %g", class, mounts, setting, km, b.length())
					}
					radians := math.Atan2(a.cross(b).length(), a.dot(b))
					omega := b.cross(p.velocity).length() / b.dot(b)
					period := flightStep * 2 * math.Pi / radians
					if err := enc.Encode(map[string]any{"class": class, "mounts": mounts, "drive": d, "km": r, "setting": setting, "speed": p.velocity.length() * 1000, "angular": omega, "period": period}); err != nil {
						t.Fatal(err)
					}
					total++
				}
			}
		}
	}
	if total < 2500 {
		t.Fatal("missing profiles", total)
	}
	cmd := exec.Command(node, "../../tests/circlecheck.mjs")
	cmd.Stdin = &input
	if out, err := cmd.CombinedOutput(); err != nil {
		t.Fatalf("%s %v", out, err)
	} else {
		t.Log(string(out))
	}
}

// Arrive with off-axis momentum at a fixed point. Vary the mounted
// drives, skill ranks, initial direction, pulse phase and throttle.
// Every change in velocity must come from a bounded acceleration.
func TestGovernorOrbitCapture(t *testing.T) {
	rng := rand.New(rand.NewPCG(87419, 549))
	fits := []loadout{{}, {3}, {5}, {17}, {18, 20}, {3, 18, 20}, {19}, {17, 18, 19, 20}}
	hub := Entity{X: 2, Y: -1, Z: 3}
	var slowest, flips, surges, tests int
	var biggest float64
	for class := range codex.Hulls {
		for n := 0; n < 256; n++ {
			p := pilot{}
			p.Active = class
			p.Level = 1 + rng.IntN(5)
			p.Fit = rng.IntN(4)
			p.Installed[class] = fits[n%len(fits)]
			p.registerHull(class, true)
			p.Devices = (1 << moduleCount) - 1
			if _, ok := p.loadoutPower(class, p.Installed[class]); !ok {
				p.Installed[class] = loadout{19}
			}
			p.Ranks[0], p.Ranks[12], p.Ranks[13] = rng.IntN(6), rng.IntN(6), rng.IntN(6)
			p.setStats()
			p.Action = "orbit"
			p.OrbitKM = 1 + rng.IntN(24)
			if n%3 == 0 {
				p.OrbitKM = 1
			}
			var u = axis3{rng.Float64() - .5, rng.Float64() - .5, rng.Float64() - .5}.direction()
			if n%13 == 0 {
				u = axis3{z: 1}
			}
			a := u.mul(.01 + 17*rng.Float64())
			if n%17 == 0 {
				a = axis3{}
			}
			p.ship.X, p.ship.Y, p.ship.Z = hub.X+a.x, hub.Y+a.y, hub.Z+a.z
			side := axis3{u.y, -u.x, 0}.direction()
			r := float64(p.OrbitKM)
			switch n % 4 {
			case 0:
				p.velocityAt(side.mul(p.drive().limit))
				flips++
			case 1:
				p.velocityAt(u.mul(-p.drive().limit))
			case 2:
				p.velocityAt(axis3{.1, .5, -.6}.direction().mul(p.drive().limit))
			}
			if n%5 != 3 {
				p.BoostTicks = 1 + rng.IntN(30)
				surges++
			}
			last := 0
			// Preserve the founding trial, then allow time to close with a
			// mark 24 km away at each actual drive's speed and settle.
			limit := max(1350, int((2*(r+p.ship.rim()+17)/p.drive().limit+20*p.drive().tau)/flightStep))
			for tick := 1; tick <= limit; tick++ {
				switch tick {
				case 35:
					p.throttle = 25
				case 62:
					p.throttle = 100
				}
				d := p.localDrive(p.drive())
				start, prev := p.position(), p.velocity
				p.circle(d, &hub)
				if p.BoostTicks > 0 {
					p.BoostTicks--
				}
				err := math.Abs(p.position().sub(start).sub(p.demand.mul(flightStep)).add(p.velocity.sub(prev).mul(d.tau)).length())
				if p.demand.length() > d.limit+1e-10 || !(err < 1e-8) {
					t.Fatal("unbounded thrust or nonphysical teleport", class, n, tick, start, p.position(), err)
				}
				gap := math.Abs(distance(&p.ship, &hub) - r)
				if gap > .001 {
					last = tick
				}
				if tick > limit-5 {
					biggest = max(biggest, gap)
				}
			}
			if last >= limit-10 {
				t.Fatalf("radius failed to settle %d %d %.8f %v drive=%v", class, n, distance(&p.ship, &hub), p.OrbitKM, p.drive())
			}
			slowest = max(slowest, last)
			tests++
		}
	}
	t.Logf("%d captures, %d retrograde, %d pulse expiries, latest within 1 m at %.1f s, worst final error %.6g m", tests, flips, surges, float64(slowest+1)*flightStep, biggest*1000)
}
