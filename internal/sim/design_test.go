package sim

import (
	"bytes"
	"encoding/json"
	"fmt"
	"math"
	"math/rand/v2"
	"os/exec"
	"slices"
	"strings"
	"testing"
)

func designOrder(p *pilot, class, fit int, v loadout) Command {
	plan := drawing(class, fit, v)
	bid := &RefitBid{Current: drawing(p.Class, p.Fit, p.Installed[p.Class]), Destination: drawing(class, p.Fit, p.Installed[class])}
	cost := 0
	for _, id := range v {
		if !p.has(id) {
			bid.Unlock |= 1 << id
			cost += codex.Modules[id].Cost
		}
	}
	return Command{Op: "refit", Origin: p.grid.berth() + 1, Target: plan, Refit: bid, Price: cost}
}

func TestDesignNumber(t *testing.T) {
	rng := rand.New(rand.NewPCG(98, 75))
	count, checks := 0, 0
	for i, h := range codex.Hulls {
		for fit := range fittings {
			for n := range 250 {
				var v loadout
				copy(v[:h.Sockets], rng.Perm(moduleCount))
				for j := n%max(1, h.Sockets) + 1; j < h.Sockets; j++ {
					v[j] = 0
				}
				id := drawing(i, fit, v)
				class, a, parts, valid := readDrawing(id)
				if !valid || class != i || fit != a || parts != v {
					t.Fatal(id, v)
				}
				count++
				if n == 0 && fit == 0 {
					t.Logf("%s %v %s", h.Name, v, id)
				}
				if n >= 2 {
					continue
				}
				for offset := range id {
					for _, c := range []byte(designAlphabet + "IOU-l< ") {
						if id[offset] == c {
							continue
						}
						fake := id[:offset] + string(c) + id[offset+1:]
						if _, _, _, ok := readDrawing(fake); ok {
							t.Fatal("corrupted", id, fake)
						}
						checks++
					}
				}
			}
		}
	}
	for _, bad := range []string{"", "*", drawing(0, 0, loadout{1, 1}), drawing(hullCount, 0, loadout{}), drawing(0, 4, loadout{}), drawing(0, 1, loadout{0, 0, 0, 1}), drawing(7, 1, loadout{21}), strings.Repeat("x", 960)} {
		if _, _, _, ok := readDrawing(bad); ok {
			t.Fatal("accepted invalid design", bad)
		}
	}
	t.Logf("%d round trips, %d single-character errors", count, checks)
}

func TestDesignBook(t *testing.T) {
	r := berth(t)
	r.do(Command{Op: "undock"})
	if r.p.Docked {
		t.Fatal("still docked")
	}
	add := func(i int) Command {
		return Command{Op: "design", Mode: "save", Target: drawing(7, 3, loadout{16, i}), Note: fmt.Sprintf("采集 %02d", i)}
	}
	for _, name := range []string{"", "    ", "a\u202e", strings.Repeat("星", 21), "test\nbook"} {
		req := add(1)
		req.Note = name
		r.do(req)
	}
	r.do(Command{Op: "design", Mode: "save", Note: "fake", Target: "bad"})
	if len(r.p.Designs) != 0 {
		t.Fatal("invalid drawings written")
	}
	r.do(add(1))
	r.do(add(1))
	sameName, sameCode := add(2), add(1)
	sameName.Note, sameCode.Note = add(1).Note, add(2).Note
	r.do(sameName)
	r.do(sameCode)
	if len(r.p.Designs) != 1 {
		t.Fatal("duplicates accepted")
	}
	for i := 2; i <= designLimit+1; i++ {
		r.do(add(i))
	}
	p := r.p
	if len(p.Designs) != designLimit || p.NextDesign != designLimit || p.owns(7) || p.has(16) || p.Credits != 28500 || !p.career.valid() {
		t.Fatal(p.Designs)
	}
	r.reload(t, 28)
	p = r.p
	snapshot := p.copyCareer()
	if len(p.Designs) != designLimit || !slices.Equal(snapshot.Designs, p.Designs) {
		t.Fatal("reload")
	}
	other := join(t, r.World, "separate", 0)
	inspect := r.Details(other.ID, Command{Mode: "inspect", Target: p.ID})
	if !bytes.Contains(inspect, []byte("inspect")) || bytes.Contains(inspect, []byte("SW1-")) || len(other.Designs) > 0 {
		t.Fatal("private designs visible", string(inspect))
	}
	del := add(1)
	del.Mode, del.Ref = "drop", 2
	r.do(del)
	if len(p.Designs) != designLimit {
		t.Fatal("stale selection")
	}
	del.Ref = 1
	r.do(del)
	r.do(add(1))
	r.do(del)
	if len(p.Designs) != designLimit || p.Designs[0].ID != 2 || p.Designs[designLimit-1].ID != designLimit+1 || snapshot.Designs[0].ID != 1 {
		t.Fatal("snapshot or reuse")
	}
	if !snapshot.valid() || !p.career.valid() {
		t.Fatal("invalid after edit")
	}
	for i, bad := range []func(*career){
		func(c *career) { c.Designs[0].ID = 0 }, func(c *career) { c.NextDesign-- },
		func(c *career) { c.Designs[0].Name = " bad" }, func(c *career) { c.Designs[0].Code = c.Designs[1].Code },
		func(c *career) { c.Designs[0].Code = "bad" }, func(c *career) { c.Designs[1].Name = c.Designs[0].Name },
		func(c *career) { c.Designs = append(c.Designs, c.Designs[0]) }, func(c *career) { c.NextDesign = maxDrawing + 1 },
	} {
		c := p.copyCareer()
		bad(c)
		if c.valid() {
			t.Fatal(i, "accepted invalid checkpoint")
		}
	}
}

func TestDesignTransaction(t *testing.T) {
	r := berth(t)
	p := r.p
	state := func() string {
		b, _ := json.Marshal([]any{p.career, p.Self, p.ship, p.stats, p.Revision})
		return string(b)
	}
	reject := func(reason string, cmd Command) {
		t.Helper()
		p.notices = nil
		old := state()
		r.do(cmd)
		if state() != old || len(p.notices) != 1 || !strings.Contains(p.notices[0], reason) {
			t.Fatal("expected", reason, "got", p.notices, cmd)
		}
	}
	v := loadout{3, 17, 18}
	order := func() Command { return designOrder(p, 0, 0, v) }
	req := order()
	if req.Price != 13600 {
		t.Fatal(req)
	}
	for _, bad := range []func(*Command){
		func(c *Command) { c.Refit = nil },
		func(c *Command) { c.Refit.Current = c.Target },
		func(c *Command) { c.Refit.Destination = c.Target },
		func(c *Command) { c.Target = drawing(0, 0, loadout{3, 3, 18}) },
		func(c *Command) { c.Target = drawing(0, 0, loadout{0, 0, 0, 3}) },
		func(c *Command) { c.Target = "" }, func(c *Command) { c.Target = drawing(7, 3, loadout{5}) },
	} {
		c := order()
		bad(&c)
		reject("核对", c)
	}
	wrongPort := order()
	wrongPort.Origin += SectorCount
	reject("停靠", wrongPort)
	for _, price := range []int{-1, 0, 13599, 13601} {
		c := order()
		c.Price = price
		reject("核价", c)
	}
	mask := order()
	mask.Refit.Unlock ^= 1 << 3
	reject("核价", mask)
	reject("目标舰船", designOrder(p, 1, 0, v))
	reject("目标舰船", designOrder(p, 0, 1, v))
	reject("功率不足", designOrder(p, 0, 0, loadout{4, 6, 17}))
	reject("工业台", designOrder(p, 0, 0, loadout{17, 14}))
	p.Credits = req.Price - 1
	reject("余额", req)
	p.Credits = 28500
	p.Cargo, p.Freight = 100, 20
	reject("货舱", designOrder(p, 0, 0, loadout{17, 20}))
	p.Cargo, p.Freight = 0, 0
	r.do(Command{Op: "undock"})
	reject("停靠", req)
	r.z.dock(p)
	r.order("device", 3, 0)
	reject("核价", req)
	req = order()
	r.do(req)
	if p.Credits != 14900 || p.Installed[0] != v || p.stats.Draw != 42 || len(p.Journal) != 2 || p.Journal[1].Delta != -8500 || p.stats.Drive.Inertia >= 1.23 || p.MaxSpeed != 2564 || !p.career.valid() {
		t.Fatal(p.Credits, p.Journal, p.Installed[0], p.stats)
	}
	reject("核对", req)
	reject("一致", order())
	old := p.stats
	r.reload(t, 8)
	p = r.p
	if old != p.stats || p.Credits != 14900 || !p.has(17) || p.Installed[0] != v {
		t.Fatal("refit lost")
	}
	r.do(Command{Op: "undock"})
	axis := axis3{.36, .48, .8}
	r.do(Command{Op: "cruise", Origin: 1, Mode: "along", Value: 100, X: axis.x, Y: axis.y, Z: axis.z})
	tau := float64(old.Drive.Mass) * old.Drive.Inertia / 1e6
	for step := 1; step <= 75; step++ {
		r.Tick(nil)
		want := float64(p.MaxSpeed) * -math.Expm1(-float64(step)/5/tau)
		if math.Abs(want-1000*p.velocity.length()) > 1e-7 {
			t.Fatal(step, p.Speed, want)
		}
	}
	r.do(Command{Op: "stop"})
	start := p.position()
	speed := p.velocity.length()
	for step := 1; step <= 120; step++ {
		r.Tick(nil)
		if p.Speed == 0 {
			dist := start.sub(p.position()).length()
			want := speed * tau * -math.Expm1(-float64(step)/5/tau)
			if math.Abs(dist-want) > 1e-7 {
				t.Fatal("coast", dist, want)
			}
			t.Logf("v=%.4f km/s, tau=%.9fs, idle at %.1fs after %.6f km", speed, tau, float64(step)/5, dist)
			return
		}
	}
	t.Fatal("failed to reach rest")
}

func TestDesignBoardFullHold(t *testing.T) {
	r := berth(t)
	p := r.p
	p.Credits = 125000
	r.order("purchase", 1, 0)
	r.order("device", 1, 0)
	r.do(Command{Op: "install", Item: 1, Slot: 1})
	p.Blueprints |= 1 << 1
	p.Cargo = 150
	r.order("board", 1, 0)
	if p.Active != 0 {
		t.Fatal("cargo did not block single step")
	}
	next := loadout{1, 17, 3, 18}
	order := designOrder(p, 1, 1, next)
	credits := p.Credits
	p.Installed[1][0] = 1
	r.do(order)
	if p.Credits != credits || p.Active != 0 || p.Installed[1] != (loadout{1}) {
		t.Fatal("stale destination")
	}
	order = designOrder(p, 1, 1, next)
	r.do(order)
	if p.Credits != credits-13600 || p.Active != 1 || p.ship.Class != 1 || p.Cargo != 150 || p.Capacity != 217 || p.Installed[0][1] != 1 || p.Installed[1] != next || p.Fit != 1 || !p.career.valid() {
		t.Fatal(p.Self, p.stats, p.notices)
	}
	r.reload(t, 2)
	if r.p.Cargo != 150 || r.p.Active != 1 || r.p.Fit != 1 || r.p.Capacity != 217 {
		t.Fatal("wrong cargo or core on reload")
	}
}

func TestDesignClientParity(t *testing.T) {
	node, err := exec.LookPath("node")
	if err != nil {
		t.Skip("node required for shipyard comparison")
	}
	rng := rand.New(rand.NewPCG(0x83aa, 0x9e14))
	var input bytes.Buffer
	enc := json.NewEncoder(&input)
	for i, h := range codex.Hulls {
		for core := range fittings {
			for n := range 128 {
				p := pilot{}
				p.Active, p.Level, p.Fit = i, 1+n%10, core
				for k := range p.Ranks {
					p.Ranks[k] = rng.IntN(skillCap + 1)
				}
				var slots loadout
				if h.Sockets != 0 {
					copy(slots[:1+n%h.Sockets], rng.Perm(moduleCount))
				}
				p.Installed[i] = slots
				p.Devices = rng.IntN(1 << moduleCount)
				p.registerHull(i, true)
				p.setStats()
				cost, unlock := 0, 0
				for _, id := range slots {
					mod := codex.Modules[id]
					if !p.has(id) && mod.Cost != 0 {
						cost += mod.Cost
						unlock |= 1 << id
					}
				}
				if err := enc.Encode([]any{drawing(i, core, slots), i, core, slots, p.Devices, p.Ranks, p.Level, p.stats, p.MaxHull, p.MaxShield, p.Capacity, p.AttackRange, cost, unlock}); err != nil {
					t.Fatal(err)
				}
			}
		}
	}
	cmd := exec.Command(node, "../../tests/designmath.mjs")
	cmd.Stdin = &input
	data, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatalf("%s %v", data, err)
	}
	t.Log(string(data))
}
