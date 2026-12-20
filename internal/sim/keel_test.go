package sim

import (
	"bytes"
	"encoding/json"
	"fmt"
	"math"
	"math/rand"
	"slices"
	"testing"
	"time"
)

func placeKeel(p *pilot, class int, pos, vel axis3, hot bool) {
	p.stop()
	p.Active = class
	p.setStats()
	p.BoostTicks = 0
	if hot {
		p.BoostTicks = 1
	}
	p.Hull, p.Shield = p.MaxHull, p.MaxShield
	p.ship.X, p.ship.Y, p.ship.Z = pos.x, pos.y, pos.z
	p.velocityAt(vel)
}

func TestKeelMass(t *testing.T) {
	w := New()
	a, b := join(t, w, "oar", 0), join(t, w, "glider", 0)
	z := a.grid
	z.crew = [4]npc{}
	r := rand.New(rand.NewSource(44))
	c := axis3{45, 28, 51}
	worstPos, worstV := 0., 0.
	for i := range 4096 {
		hit := .002 + .197*r.Float64()
		n := axis3{r.NormFloat64(), r.NormFloat64(), r.NormFloat64()}.direction()
		side := n.cross(axis3{z: 1}).direction().mul(.5)
		var m, tau, u [2]float64
		var at [2]axis3
		for j, p := range []*pilot{a, b} {
			class := (i >> (3 * j)) % 8
			hot := i&(64<<j) != 0
			p.Installed[class] = loadout{}
			if i&(256<<j) != 0 {
				p.Installed[class][0] = 17
			}
			if i&(1024<<j) != 0 {
				p.Installed[class][1] = 5
			}
			placeKeel(p, class, c, axis3{}, hot)
			d := p.stats.Drive
			mass := d.Mass
			if hot {
				mass = d.HotMass
			}
			m[j] = float64(mass)
			tau[j] = m[j] * d.Inertia * 1e-6
			sign := float64(1 - 2*j)
			u[j] = sign * (1 + 2*r.Float64())
			vel := n.mul(u[j]).add(side)
			start := vel.mul(math.Exp(hit / tau[j]))
			at[j] = c.sub(n.mul(sign * (portLibrary().radius[class] + hullPadding)))
			pos := at[j].sub(start.sub(vel).mul(tau[j]))
			p.ship.X, p.ship.Y, p.ship.Z = pos.x, pos.y, pos.z
			p.velocityAt(start)
		}
		w.Tick(nil)
		if len(z.skims) != 1 || len(z.keels) != 0 {
			t.Fatalf("case %d: expected one collision, got %d", i, len(z.skims))
		}
		common := (m[0]*u[0] + m[1]*u[1]) / (m[0] + m[1])
		for j, p := range []*pilot{a, b} {
			k := p.keel
			if k == nil || k.Mass != int(m[j]) || k.Count != 1 || k.Frame != w.frame || math.Abs(float64(k.At)-hit*1e6) > .5001 || p.BoostTicks != 0 {
				t.Fatalf("inaccurate telemetry %d/%d %+v", i, j, k)
			}
			if p.Hull != p.MaxHull || p.Shield != p.MaxShield || p.Action != "idle" || p.helmReading().Keel != k {
				t.Fatal("side effect", i, j)
			}
			// 1D centre of mass frame plus a common transverse velocity.
			after := n.mul(common - keelRebound*(u[j]-common)).add(side)
			v := after.mul(math.Exp(-(flightStep - hit) / tau[j]))
			pos := at[j].add(after.sub(v).mul(tau[j]))
			worstPos = max(worstPos, 1000*pos.sub(p.position()).length())
			worstV = max(worstV, 1000*v.sub(p.velocity).length())
		}
	}
	t.Logf("4096 paired flights, max position difference %.3g m, velocity %.3g m/s", worstPos, worstV)
	if worstPos > 1e-6 || worstV > 1e-6 {
		t.Fatal("drive or mass mismatch")
	}
}

func TestKeelOrigin(t *testing.T) {
	// The contact point may be exactly zero and be omitted on the wire.
	// Preserve the flag for all observers even when both vectors are zero.
	p := pilot{keel: &keelReading{Count: 1}}
	check := p.visibleMotion(Entity{})
	if check.Wake != (wake{0, 0, 0, glanced}) || check.Touch != ([3]int32{}) || p.helmReading().Keel != p.keel {
		t.Fatal("origin contact missing", check, p.helmReading())
	}
	for _, hidden := range []Entity{{Docked: true}, {Action: "cross"}, {Action: "slip"}} {
		if e := p.visibleMotion(hidden); e.Wake != (wake{}) {
			t.Fatal("contact at hidden state", e)
		}
	}
	p.keel = nil
	if e := p.visibleMotion(Entity{}); e.Wake != (wake{}) {
		t.Fatal("stale contact", e)
	}
}

func TestKeelObservers(t *testing.T) {
	w := New()
	p := join(t, w, "one", 0)
	q := join(t, w, "two", 0)
	for _, id := range []string{"plain", "s1", "s2", "s3"} {
		if err := w.JoinSession(id, id, 0, nil, id); err != nil {
			t.Fatal(err)
		}
	}
	a := axis3{46, 28, 24}
	placeKeel(p, 0, a, axis3{x: 3}, true)
	placeKeel(q, 2, a.add(axis3{x: .55}), axis3{x: -1.3}, false)
	seen := map[string]bool{}
	owners := 0
	w.Tick(func(id string, data []byte) {
		if IsStreamFrame(data) || bytes.Contains(data, []byte(`"type":"scene"`)) {
			if !bytes.Contains(data, []byte(`"skims":[`)) || bytes.Contains(data, []byte(`"keel"`)) || bytes.Contains(data, []byte(`"mass"`)) {
				t.Fatal("public channel", id)
			}
			if !IsStreamFrame(data) {
				var s Scene
				if err := json.Unmarshal(data, &s); err != nil || len(s.Skims) != 1 || s.Skims[0].A != "one" || s.Skims[0].B != "two" {
					t.Fatal(err, s.Skims)
				}
				for _, e := range s.Entities {
					if e.ID != "one" && e.ID != "two" {
						continue
					}
					if e.Wake[3]&glanced == 0 || e.Touch == ([3]int32{}) {
						t.Fatal("missing turn", e)
					}
				}
			}
			seen[id] = true
		} else if bytes.Contains(data, []byte(`"keel"`)) {
			var m Self
			if err := json.Unmarshal(data, &m); err != nil {
				t.Fatal(err)
			}
			if id != "one" && id != "two" || m.Helm.Keel == nil || m.Helm.Keel.Peer == id || m.Helm.Keel.At == 0 || m.Helm.Keel.Count != 1 {
				t.Fatal("private", id, m.Helm.Keel)
			}
			owners++
		}
	})
	if len(seen) != 6 || owners != 2 {
		t.Fatal("audience", seen, owners)
	}
	w.Tick(func(id string, data []byte) {
		if bytes.Contains(data, []byte(`"keel"`)) || bytes.Contains(data, []byte(`"skims"`)) {
			t.Fatal("stale event", id)
		}
	})
	for id, raw := range w.Snapshot() {
		if bytes.Contains(raw, []byte(`"keel"`)) || bytes.Contains(raw, []byte(`"skims"`)) {
			t.Fatal("saved transient", id)
		}
	}
}

func TestKeelChain(t *testing.T) {
	w := New()
	pilots := []*pilot{join(t, w, "chain-a1", 0), join(t, w, "chain-b2", 0), join(t, w, "chain-c3", 0)}
	z := pilots[0].grid
	z.crew = [4]npc{}
	var baseline []Skim
	var positions, velocities [3]axis3
	for i := range 6 {
		for j, p := range pilots {
			placeKeel(p, 0, axis3{35 + .46*float64(j), 33, 52}, axis3{x: []float64{8, .01, .001}[j]}, false)
		}
		slices.Reverse(z.pilots)
		w.Tick(nil)
		if i == 0 {
			baseline = slices.Clone(z.skims)
			if len(baseline) < 2 || baseline[0].A != "chain-a1" || baseline[0].B != "chain-b2" || baseline[1].A != "chain-b2" || baseline[1].B != "chain-c3" {
				t.Fatal("cascade", baseline)
			}
			for j, p := range pilots {
				positions[j] = p.position()
				velocities[j] = p.velocity
			}
		} else {
			if !slices.Equal(baseline, z.skims) {
				t.Fatal("unstable order", i, z.skims)
			}
			for j, p := range pilots {
				if p.position() != positions[j] || p.velocity != velocities[j] {
					t.Fatal("frame order", i, j)
				}
			}
		}
		for j, p := range pilots {
			if j > 0 && p.ship.X-pilots[j-1].ship.X < 2*(portLibrary().radius[0]+hullPadding)-1e-9 {
				t.Fatal("overlap", i, j, p.ship.X)
			}
		}
	}
	t.Log("cascade", baseline)
}

func TestKeelCrew(t *testing.T) {
	for j := 0; j < 4; j++ {
		w := New()
		p := join(t, w, "visiting", 0)
		drillAtBerth(t, p.grid)
		a := &p.grid.crew[j]
		// The new freight gallery covers the loading stop. Let a hauler
		// enter open space before testing a vertical strike from above.
		f := p.grid.trafficSpace(&a.Entity)
		for n := 0; n < 150 && f.body.occupied(axis3{a.X, a.Y, a.Z}, 1.1); n++ {
			w.Tick(nil)
		}
		r := p.flightSpace().radius + p.grid.trafficSpace(&a.Entity).radius
		old := axis3{a.X, a.Y, a.Z}
		placeKeel(p, 0, old.add(axis3{z: r + .15}), axis3{z: -2}, false)
		hp, shield := a.HP, a.Shield
		w.Tick(nil)
		if p.keel == nil || p.keel.Peer != a.ID || a.helm.lights&glanced == 0 || a.helm.touch == ([3]int32{}) || a.helm.velocity.z >= 0 || a.HP != hp || a.Shield != shield {
			t.Fatalf("missing undamaging deflection for %s %s %+v %+v", a.Kind, a.ID, p.keel, a.helm)
		}
		if a.helm.lane != nil || a.helm.burn != (manoeuvre{}) || a.Z >= old.z {
			t.Fatal("stale lane", a.Entity)
		}
		t.Log(a.Kind, a.Name, "rebound m/s", math.Round(a.helm.velocity.z*1000), "pilot m/s", math.Round(p.velocity.z*1000))
		previous := axis3{a.X, a.Y, a.Z}
		p.stop()
		p.rest()
		w.Tick(nil)
		if a.helm.lights&glanced != 0 || previous.sub(axis3{a.X, a.Y, a.Z}).length() > .6 || a.helm.velocity.z >= 0 {
			t.Fatal("AI reset to old lane or lost inertia", j, a.Entity, a.helm)
		}
	}
}

func TestKeelExemptions(t *testing.T) {
	w := New()
	p := join(t, w, "safe", 0)
	q := join(t, w, "other", 0)
	placeKeel(p, 0, axis3{}, axis3{x: .1}, false)
	for _, mode := range []string{"slip", "align", "jump", "spool", "cross", "dock", "mine", "recover", "move", "escort", "parallax", "standby", "sample", "salvage", "attack", "breach"} {
		p.Action = mode
		if p.freeHelm() {
			t.Fatal("mission displaced", mode)
		}
	}
	for _, mode := range []string{"cruise", "idle", "approach", "orbit", "hold"} {
		p.Action = mode
		if !p.freeHelm() {
			t.Fatal("active helm excluded", mode)
		}
		p.entry.Steps = 1
		if p.freeHelm() {
			t.Fatal("arrival")
		}
		p.entry.Steps = 0
		p.Docked = true
		if p.freeHelm() {
			t.Fatal("docked")
		}
		p.Docked = false
		p.run = &raceRun{Stage: "flying"}
		if p.freeHelm() {
			t.Fatal("race")
		}
		p.run.Stage = "retired"
		if !p.freeHelm() {
			t.Fatal("retired")
		}
		p.run = nil
		p.practice = &harbourLane{}
		p.practice.Stage = "glide"
		if p.freeHelm() {
			t.Fatal("trial")
		}
		p.practice = nil
		p.launch = &pilotBoat{}
		if p.freeHelm() {
			t.Fatal("launch")
		}
		p.launch = nil
	}
	// Body-to-body coupling is suspended on the apron. The ordinary
	// triangle mesh of the port is still active.
	z := p.grid
	z.crew = [4]npc{}
	for i, c := range []axis3{{z.port.X, z.port.Y, 4}, {40, 40, 20}} {
		placeKeel(p, 0, c, axis3{x: 3}, false)
		v := axis3{x: -.3}
		if i == 1 {
			v = axis3{}
		}
		placeKeel(q, 0, c.add(axis3{x: .4}), v, false)
		w.Tick(nil)
		if len(z.skims) != 0 || q.keel != nil || p.keel != nil || q.bumps != 0 || p.bumps != 0 {
			t.Fatal("exemption", i, z.skims)
		}
	}
	z.port = Entity{}
	z.gate = Entity{Kind: "gate", X: 33, Y: 11, Z: 4}
	if !z.quietKeel(axis3{33, 11, 6}, .1) || z.quietKeel(axis3{33, 11, 7}, .1) {
		t.Fatal("gate apron")
	}
}

func TestKeelEnvelope(t *testing.T) {
	g := rand.New(rand.NewSource(318))
	unit := func() axis3 { return axis3{g.NormFloat64(), g.NormFloat64(), g.NormFloat64()}.direction() }
	hot := 0
	for range 4096 {
		a, b := unit().mul(39.9), unit().mul(39.9)
		n := unit()
		ma, mb := 1+g.Float64(), 30+80*g.Float64()
		v, w := keelDeflect(a, b, n, ma, mb)
		x, y := keelEnvelope(v, w, ma, mb)
		if x != v || y != w {
			hot++
		}
		if x.length() > 40+1e-9 || y.length() > 40+1e-9 || x.sub(a).mul(ma).add(y.sub(b).mul(mb)).length() > 1e-8 {
			t.Fatal("unsafe packet or momentum drift", x, y)
		}
		if ma*x.dot(x)+mb*y.dot(y) > ma*a.dot(a)+mb*b.dot(b)+1e-7 {
			t.Fatal("energy gain")
		}
	}
	if hot < 100 {
		t.Fatal(hot)
	}
	t.Log(hot, "extreme impacts within stream range")
}

func TestKeelTransferWins(t *testing.T) {
	w := New()
	p := join(t, w, "relocated", 0)
	q := join(t, w, "partner", 0)
	z := p.grid
	placeKeel(p, 0, axis3{44, 4, 8}, axis3{x: 3}, false)
	placeKeel(q, 0, axis3{44.5, 4, 8}, axis3{x: -1}, false)
	for _, u := range []*pilot{p, q} {
		x, v := u.position(), u.velocity
		z.fly(u, nil)
		z.tracePilot(u, x, v, false)
	}
	if len(z.keels) != 2 {
		t.Fatal("bad fixture")
	}
	z.dock(p)
	berth := p.position()
	z.settleKeels()
	if p.position() != berth || p.keel != nil || q.keel != nil || len(z.skims) > 0 || len(z.keels) != 0 {
		t.Fatal("restored a stale flight")
	}
}

func TestKeelFullGrid(t *testing.T) {
	w := New()
	var list []*pilot
	for i := 0; i < SectorLimit; i++ {
		list = append(list, join(t, w, fmt.Sprintf("free-%03d", i), 0))
	}
	z := list[0].grid
	z.crew = [4]npc{}
	peak := time.Duration(0)
	total := time.Duration(0)
	const rounds = 24
	for k := range rounds {
		for i, p := range list {
			facing := float64(1 - 2*(i%2))
			c := axis3{48 - .26*facing, 32 + float64(i/2%8), 36 + float64(i/16)}
			placeKeel(p, 0, c, axis3{x: 2 * facing}, k%2 == 1)
		}
		begin := time.Now()
		w.Tick(nil)
		elapsed := time.Since(begin)
		total += elapsed
		peak = max(peak, elapsed)
		if len(z.skims) != SectorLimit/2 {
			t.Fatal(len(z.skims))
		}
		for i, p := range list {
			if p.keel == nil || p.keel.Count != 1 || p.keel.Peer != list[i^1].ID {
				t.Fatal("missed pair", i, p.keel)
			}
		}
		if len(z.keels) != 0 {
			t.Fatal("stale tracks")
		}
		for _, b := range z.keels[:cap(z.keels)] {
			if b.hull != nil || b.player != nil || b.crew != nil {
				t.Fatal("retained body")
			}
		}
	}
	t.Log("single-grid, physics only", SectorLimit, "pilots", rounds, "steps", total/rounds, "mean", peak, "peak")
}

// Compare the row-minimum scheduler to rebuilding every possible pair
// after every collision. Deliberately send many ships through a small
// region so contacts can invalidate both early and late predictions.
func TestKeelScheduler(t *testing.T) {
	const count = 14
	gen := rand.New(rand.NewSource(860))
	unit := func() axis3 { return axis3{gen.NormFloat64(), gen.NormFloat64(), gen.NormFloat64()}.direction() }
	c := axis3{47, 32, 41}
	total, peak := 0, 0
	for run := range 384 {
		var systems [2]sector
		var f [2][count]pilot
		for i := 0; i < count; i++ {
			class := gen.Intn(8)
			from := unit()
			arm := from.mul(.8 + 1.6*gen.Float64())
			v := from.mul(-5 - 12*gen.Float64()).add(unit().mul(1.2))
			for j := range systems {
				z := &systems[j]
				p := &f[j][i]
				p.grid = z
				p.ship.ID = fmt.Sprintf("cross-%02d", i)
				p.Level = 1
				pos := c.add(arm)
				placeKeel(p, class, pos, v, run%2 == 1)
				p.thrust(p.drive(), axis3{})
				z.tracePilot(p, pos, v, p.BoostTicks != 0)
			}
		}
		ref := &systems[0]
		if len(ref.keels) != count {
			t.Fatal("trace", len(ref.keels))
		}
		for {
			x, y, tm := -1, -1, flightStep+1
			for i := range count {
				for j := i + 1; j < count; j++ {
					a, b := &ref.keels[i], &ref.keels[j]
					if a.hits >= keelLimit || b.hits >= keelLimit {
						continue
					}
					if at, hit := keelTime(a.keelArc, b.keelArc); hit && at < tm {
						x, y, tm = i, j, at
					}
				}
			}
			if x < 0 {
				break
			}
			ref.meetKeels(&ref.keels[x], &ref.keels[y], tm)
		}
		actual := &systems[1]
		gen.Shuffle(len(actual.keels), func(i, j int) { actual.keels[i], actual.keels[j] = actual.keels[j], actual.keels[i] })
		actual.settleKeels()
		if !slices.Equal(ref.skims, actual.skims) {
			t.Fatalf("scheduler %d expected %+v got %+v", run, ref.skims, actual.skims)
		}
		for i := range count {
			a, b := &f[0][i], &f[1][i]
			if a.velocity != b.velocity || a.position() != b.position() || a.bumps != b.bumps {
				t.Fatal("unstable outcome", run, i)
			}
		}
		total += len(ref.skims)
		peak = max(peak, len(ref.skims))
	}
	t.Log("384 traffic clusters", total, "contacts, most in a step", peak)
	if total < 1000 {
		t.Fatal(total)
	}
}
