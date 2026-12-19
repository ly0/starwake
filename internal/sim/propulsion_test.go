package sim

import (
	"math"
	"math/rand/v2"
	"testing"
)

func TestInertialCruiseAndStop(t *testing.T) {
	w := New()
	p := join(t, w, "pedal", 0)
	start := p.position()
	axis := axis3{.36, .48, .8}
	w.Command(p.ID, Command{Op: "cruise", Origin: 1, Value: 100, Mode: "along", X: axis.x, Y: axis.y, Z: axis.z})
	if p.Speed != 0 {
		t.Fatal("instant thrust")
	}
	for i := 1; i <= 40; i++ {
		w.Tick(nil)
		seconds := .2 * float64(i)
		speed := 1.8 * (1 - math.Exp(-seconds/1.8))
		rangeKM := 1.8*seconds - 1.8*speed
		if p.velocity.sub(axis.mul(speed)).length() > 1e-10 || p.Speed != int(math.Round(1000*speed)) || p.position().sub(start).sub(axis.mul(rangeKM)).length() > 1e-10 {
			t.Fatal(i, speed, p.Speed, rangeKM, p.position())
		}
		if i == 5 || i == 13 || i == 27 || i == 40 {
			t.Logf("t=%.1fs, %d m/s %.4f km", seconds, p.Speed, rangeKM)
		}
	}
	v := p.velocity
	after := p.position()
	w.Command(p.ID, Command{Op: "stop"})
	if p.velocity != v {
		t.Fatal("stop erased momentum")
	}
	for j := 1; j <= 90; j++ {
		w.Tick(nil)
		speed := v.length() * math.Exp(-float64(j)*.2/1.8)
		if speed >= .0005 {
			if math.Abs(p.velocity.length()-speed) > 1e-10 {
				t.Fatal("stop", j, speed, p.velocity)
			}
		} else if p.Speed != 0 || p.velocity != (axis3{}) {
			t.Fatal("residual", j)
		}
	}
	if d := p.position().sub(after).sub(v.mul(1.8)).length(); d > .001 {
		t.Fatal("coast distance", d)
	}
	t.Logf("cutoff brake %.6f km", p.position().sub(after).length())
}

func TestInertialFitAndPulse(t *testing.T) {
	w := New()
	p := join(t, w, "vector", 0)
	axes := axis3{1, 0, 0}
	specs := func(class int, slots loadout) handling {
		p.Active = class
		p.Installed[class] = slots
		p.setStats()
		return p.stats.Drive
	}
	for i, h := range codex.Hulls {
		base := specs(i, loadout{})
		fromRest := func(d handling) int { return d.readyAfter(axis3{}, axes, 0) }
		n := fromRest(base)
		want := int(math.Ceil(math.Log(4) * float64(h.Drive.Mass) * h.Drive.Inertia / 1e6 / .2))
		if n != want || base.Cruise != h.Speed || base.Peak <= base.Cruise || base.HotMass <= base.Mass {
			t.Fatal(h.Name, base, n, want)
		}
		heavy := specs(i, loadout{5})
		fast := specs(i, loadout{3})
		fin := specs(i, loadout{17})
		pulse := specs(i, loadout{19})
		both := specs(i, loadout{18, 17, 20})
		if fromRest(heavy) <= n || heavy.Cruise != base.Cruise || heavy.Peak >= base.Peak || fromRest(fast) != n || fromRest(fin) >= n || fast.Cruise != yardVelocity(h, base.Cruise+520, 0) || fin.Cruise != base.Cruise || pulse.Cost != 60 || pulse.Peak <= base.Peak {
			t.Fatal(i, base, heavy, fast, fin, pulse)
		}
		other := specs(i, loadout{20, 17, 18})
		expected := base.Inertia * .82 * (1 - .13*math.Exp(-1/(2.67*2.67)))
		if other != both || math.Abs(both.Inertia-expected) > 1e-10 {
			t.Fatal(i, other, both, expected)
		}
		p.Ranks[12], p.Ranks[13] = 5, 5
		trained := specs(i, loadout{})
		if trained.Peak <= base.Peak || trained.Inertia >= base.Inertia || fromRest(trained) >= n {
			t.Fatal("skills", i)
		}
		p.Ranks[12], p.Ranks[13] = 0, 0
		t.Logf("%s %dkg %.4f tau=%.3fs T75=%.1fs, plate %.1f, fins %.1f, hot %d, pulse %d m/s", h.Name, base.Mass, base.Inertia, base.cruise(false).tau, float64(n)*.2, float64(fromRest(heavy))*.2, float64(fromRest(fin))*.2, base.Peak, pulse.Peak)
	}
	specs(0, loadout{19})
	w.Command(p.ID, Command{Op: "cruise", Origin: 1, Value: 100})
	w.Command(p.ID, Command{Op: "boost"})
	if p.Energy != 40 || p.Speed != 0 {
		t.Fatal(p.Self)
	}
	steps(w, 30)
	hot := p.Speed
	w.Tick(nil)
	if p.Boost != 0 || p.Speed >= hot || p.Speed <= p.MaxSpeed {
		t.Fatal("discontinuous expiry", hot, p.Self)
	}
}

func TestInertialReadiness(t *testing.T) {
	// Solve against an independent forward simulation including transitions
	// from the higher boosted speed back down to hull cruise.
	random := rand.New(rand.NewPCG(12, 37))
	for i := range 8 {
		p := pilot{}
		p.Active = i
		p.Level = 1
		p.setStats()
		d := p.stats.Drive
		for sample := range 1500 {
			v := axis3{random.NormFloat64() * 2, random.NormFloat64() * 2, random.NormFloat64() * 2}
			a := axis3{random.NormFloat64(), random.NormFloat64(), random.NormFloat64()}.direction()
			boost := random.IntN(31)
			actual := d.readyAfter(v, a, boost)
			for n := 0; n < 500; n++ {
				m := d.cruise(n < boost)
				if v.length() >= m.limit*.75 && v.dot(a)/v.length() >= math.Cos(5*math.Pi/180) {
					if n != actual {
						t.Fatalf("hull %d sample %d: expected %d, reported %d", i, sample, n, actual)
					}
					break
				}
				part := math.Exp(-.2 / m.tau)
				v = v.mul(part).add(a.mul(m.limit * (1 - part)))
				if n == 499 {
					t.Fatal("no solution")
				}
			}
		}
	}
}

func TestInertialRendezvous(t *testing.T) {
	random := rand.New(rand.NewPCG(27, 21))
	for i := range 8 {
		p := pilot{}
		p.Active = i
		p.Level = 1
		p.setStats()
		m := p.drive()
		for j := range 200 {
			goal := axis3{random.Float64()*30 - 15, random.Float64()*30 - 15, random.Float64()*30 - 15}
			p.ship = Entity{}
			p.velocityAt(axis3{random.NormFloat64(), random.NormFloat64(), random.NormFloat64()}.direction().mul(m.limit * random.Float64() * 2))
			for n := range 500 {
				v := p.velocity
				here := p.position()
				landed := p.attain(m, goal)
				if p.position().sub(here).length() > max(m.limit, v.length())*.2+1e-7 {
					t.Fatal("position discontinuity", i, j, n)
				}
				change := -math.Expm1(-.2 / m.tau)
				if p.velocity.sub(v.mul(1-change)).length() > m.limit*change+1e-7 {
					t.Fatal("velocity discontinuity", i, j, n)
				}
				if landed {
					if p.position() != goal || p.velocity != (axis3{}) || p.Speed != 0 {
						t.Fatal("off target", j)
					}
					break
				}
				if n == 499 {
					t.Fatal("failed to stop", i, j, p.position(), p.velocity, goal)
				}
			}
		}
	}
}
