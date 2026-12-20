package sim

import (
	"bytes"
	"encoding/json"
	"fmt"
	"math"
	"sync"
	"testing"
)

func join(t testing.TB, w *World, id string, sector int) *pilot {
	t.Helper()
	if err := w.Join(id, id, sector, nil); err != nil {
		t.Fatal(err)
	}
	return w.registry[id]
}

func steps(w *World, n int) {
	for range n {
		w.Tick(nil)
	}
}

func TestNewPilotToPortAndReload(t *testing.T) {
	w := New()
	p := join(t, w, "pilot", -1)
	steps(w, 300)
	if p.Shield != 100 || p.Hull != 100 || p.Action != "idle" || p.Credits != 28500 {
		t.Fatalf("spawn not peaceful: %+v", p.Self)
	}
	w.Command(p.ID, Command{Op: "sell"})
	w.Command(p.ID, Command{Op: "upgrade"})
	for _, id := range []string{"a1", "o14-a3"} {
		w.Command(p.ID, Command{Op: "mine", Target: id})
		if p.Action != "idle" || p.Mining.Run != 0 {
			t.Fatal("extracted without a belt")
		}
	}
	transfer(t, w, p, 14)
	w.Command(p.ID, Command{Op: "mine", Target: "o14-a3"})
	steps(w, 5)
	if p.Level != 1 || p.Cargo != 0 || p.Speed != 162 {
		t.Fatal("remote trade or collection allowed", p.Speed, p.Cargo, p.velocity)
	}
	for tick := 0; tick < 175 && p.Cargo < 20; tick++ {
		w.Tick(nil)
	}
	if p.Cargo != 20 || p.Progress != p.Goal || p.Goal != 20 {
		t.Fatalf("mining: %+v", p.Self)
	}
	w.Command(p.ID, Command{Op: "claim"})
	w.Command(p.ID, Command{Op: "claim"})
	if p.Mission != "" || p.Credits != 30900 {
		t.Fatal("reward must be payable once")
	}
	w.Command(p.ID, Command{Op: "mission"})
	w.Command(p.ID, Command{Op: "dock"})
	for j := 0; j < 200 && !p.Docked; j++ {
		w.Tick(nil)
	}
	if !p.Docked || p.Energy != 100 || p.grid != &w.sectors[0] {
		t.Fatal("did not auto-dock")
	}
	price := w.sectors[0].price()
	w.Command(p.ID, Command{Op: "sell"})
	w.Command(p.ID, Command{Op: "upgrade"})
	if p.Cargo != 0 || p.Credits != 30900+20*price-5000 || p.Level != 2 || p.MaxShield != 120 || p.Hull != 120 || p.MaxSpeed != 1900 || p.Capacity != 140 {
		t.Fatalf("bad settlement: %+v", p.Self)
	}
	before := w.Save(p.ID)
	if !bytes.Equal(w.Leave(p.ID), before) || w.Sector(p.ID) != -1 || w.Save(p.ID) != nil {
		t.Fatal("leave lost state")
	}
	if err := w.Join(p.ID, "新呼号", -1, before); err != nil {
		t.Fatal(err)
	}
	q := w.registry[p.ID]
	if !bytes.Equal(w.Save(p.ID), before) || q.ship.Name != "新呼号" || q.Mission != "肃清掠袭者" {
		t.Fatal("reloaded profile mismatch")
	}
	if w.Join(q.ID, "duplicate", 0, nil) == nil || w.Join("port", "reserved", 0, nil) == nil || w.Join("bad", "bad", 0, []byte("{}")) == nil {
		t.Fatal("invalid join")
	}
}

func TestPiratesFightAndReturn(t *testing.T) {
	w := New()
	p := join(t, w, "pilot", 0)
	z := &w.sectors[0]
	drillAtBerth(t, z)
	p.contract = 1
	p.accept()
	w.Command(p.ID, Command{Op: "attack", Target: "p1"})
	steps(w, 8)
	if z.crew[0].HP != 80 {
		t.Fatal("out of range damage")
	}
	hit := false
	for j := 0; j < 100 && z.crew[0].HP > 0; j++ {
		w.Tick(nil)
		if p.Shield < 100 {
			hit = true
		}
	}
	if !hit || z.crew[0].HP != 0 || p.Credits != 29700 || p.Progress != 1 || p.Action != "idle" {
		t.Fatalf("combat did not resolve: %+v %+v", p.Self, z.crew[0])
	}
	w.Command(p.ID, Command{Op: "dock"})
	steps(w, 100)
	if z.crew[0].HP != z.crew[0].MaxHP {
		t.Fatal("pirate did not recover")
	}
	requireBerth(t, w, 150, p)
	steps(w, p.PortClock.Hold)
	w.Command(p.ID, Command{Op: "undock"})
	w.Command(p.ID, Command{Op: "approach", Target: "p2"})
	p.Cargo = 55
	steps(w, 300)
	if p.Docked || !p.inCapsule() || p.Cargo != 0 || p.Hull != capsuleArmor+capsuleFrame || p.Shield != capsuleShield || p.History.Losses != 1 || p.PodDeaths != 0 || p.Escape == nil || p.Escape.Saved != 28 || w.hub.Markets.Investors[p.ID].Vaults[p.homePort()].Items[ore] != 28 {
		t.Fatalf("pirate should destroy the hull and leave the pod in space: %+v", p.Escape)
	}
}

func TestCoDockedMarket(t *testing.T) {
	w := New()
	a, b := join(t, w, "one", 0), join(t, w, "two", 0)
	c := join(t, w, "three", 1)
	for _, p := range []*pilot{a, b, c} {
		w.Command(p.ID, Command{Op: "dock"})
	}
	requireBerth(t, w, 75, a, b, c)
	w.Command(a.ID, Command{Op: "buy", Value: 50})
	w.Command(a.ID, Command{Op: "offer", X: 35, Value: 125})
	w.Command(a.ID, Command{Op: "sell", Value: 16})
	w.Command(a.ID, Command{Op: "give", Value: 16, Target: b.ID})
	w.Command(a.ID, Command{Op: "give", Value: 10, Target: c.ID})
	w.Command(b.ID, Command{Op: "trade", Target: a.ID, Value: 5, Y: 124})
	w.Command(b.ID, Command{Op: "transfer", Target: a.ID, Value: -1})
	w.Command(b.ID, Command{Op: "transfer", Target: a.ID, Value: math.MaxInt})
	if a.Cargo != 50 || b.Cargo != 0 || c.Cargo != 0 || a.Credits != 21500 || b.Credits != 28500 {
		t.Fatalf("invalid market action accepted: %+v %+v", a.Self, b.Self)
	}
	w.Command(b.ID, Command{Op: "trade", Target: a.ID, Value: 25, Y: 125})
	w.Command(a.ID, Command{Op: "give", Target: b.ID, Value: 10})
	w.Command(a.ID, Command{Op: "transfer", Target: b.ID, Value: 100})
	if a.Credits != 24525 || b.Credits != 25475 || a.Cargo != 15 || b.Cargo != 35 || a.ship.Units != 10 {
		t.Fatalf("nonconserving trade: %+v %+v", a.Self, b.Self)
	}
	w.Command(a.ID, Command{Op: "sell"})
	if a.Cargo != 10 {
		t.Fatal("reservation sold to market")
	}
	steps(w, a.PortClock.Hold)
	w.Command(a.ID, Command{Op: "undock"})
	w.Command(b.ID, Command{Op: "trade", Target: a.ID, Value: 10, Y: 125})
	if a.ship.Units != 0 || a.ship.Offer != 0 || a.Cargo != 10 {
		t.Fatal("listing survived undock")
	}
}

func TestJumpAndPvP(t *testing.T) {
	w := New()
	for i := range w.sectors {
		z := &w.sectors[i]
		if len(z.neighbors) != len(geo.Stars[i].Links) || len(z.neighbors) < 1 {
			t.Fatal("invalid map")
		}
		for _, n := range z.neighbors {
			if !w.sectors[n.ID].isNeighbor(i) {
				t.Fatal("one-way link")
			}
		}
	}
	a, b := join(t, w, "one", 0), join(t, w, "two", 0)
	w.Command(a.ID, Command{Op: "attack", Target: b.ID})
	w.Command(a.ID, Command{Op: "jump", Value: 22})
	if a.Action != "idle" {
		t.Fatal("invalid jump or high-security PvP allowed")
	}
	danger := 1
	if w.sectors[danger].info.Security >= .5 {
		t.Fatal("expected dangerous neighbor")
	}
	c := join(t, w, "three", danger)
	a.contract = 2
	a.accept()
	for _, p := range []*pilot{a, b} {
		w.Command(p.ID, Command{Op: "jump", Value: danger})
	}
	steps(w, spoolTicks+flightTime(0, 0, gateGrid(0, danger))+24)
	if a.sector != danger || b.sector != danger || a.Progress != 1 || len(w.Neighbors(a.ID)) != 2 || len(w.Neighbors(c.ID)) != 1 || len(w.sectors[0].pilots) != 0 || w.sectors[danger].population != 3 {
		t.Fatal("failed transfer")
	}
	w.Command(a.ID, Command{Op: "attack", Target: c.ID})
	if a.Action != "idle" {
		t.Fatal("spawn protection broken")
	}
	// Both ships leave the receiver before engaging. Isolate settlement
	// away from the pirate patrol in the same low-security sector.
	for _, p := range []*pilot{a, b} {
		w.Command(p.ID, Command{Op: "move", X: -30, Y: -12})
		w.Command(p.ID, Command{Op: "stop"})
		if p.receiving() {
			t.Fatal("flight order retained gate protection")
		}
	}
	a.ship.X, a.ship.Y, a.ship.Z = -30, -12, 0
	b.ship.X, b.ship.Y, b.ship.Z = -32, -12, 0
	b.Cargo = 21
	setSafetyForTest(t, a, safetyPartial)
	w.Command(a.ID, Command{Op: "attack", Target: b.ID, Mode: "suspect", Origin: 2, Item: a.grid.info.Orbit})
	steps(w, 70+a.contactFor(b.ID).Total)
	if b.Docked || !b.inCapsule() || b.grid != a.grid || b.Cargo != 0 || b.PodDeaths != 0 || a.contactFor(b.ID) != nil || a.Cargo != 0 || a.Credits != 28500 || w.hub.Markets.Investors[b.ID].Vaults[b.homePort()].Items[ore] != 11 {
		t.Fatalf("bad PvP outcome: attacker cargo %d, victim cargo %d, escape %+v", a.Cargo, b.Cargo, b.Escape)
	}
	r := w.hub.Losses[b.ID][0]
	if v := w.hub.Wrecks[r.Wreck]; v == nil || v.Stacks[ore] != 10 || v.Lot.Claim != b.ID || w.hub.Losses[a.ID][0].ID != r.ID {
		t.Fatal("unrecovered ore should stay on the hull", v)
	}
}

func TestSceneAndPrivatePackets(t *testing.T) {
	w := New()
	a, b := join(t, w, "one", 0), join(t, w, "two", 0)
	c := join(t, w, "three", 1)
	buf := map[string][][]byte{}
	send := func(id string, b []byte) { buf[id] = append(buf[id], b) }
	w.Step(send, 5)
	if len(buf[a.ID]) != 2 || len(buf[b.ID]) != 2 || len(buf[c.ID]) != 2 {
		t.Fatal("initial state packet missing")
	}
	if &buf[a.ID][0][0] != &buf[b.ID][0][0] || bytes.Equal(buf[a.ID][0], buf[c.ID][0]) || bytes.Equal(buf[a.ID][1], buf[b.ID][1]) {
		t.Fatal("wrong visibility")
	}
	var scene Scene
	var self Self
	if err := json.Unmarshal(buf[a.ID][0], &scene); err != nil {
		t.Fatal(err)
	}
	visiting := 0
	for _, l := range sailings()[0] {
		if id, way := l.phase(scene.Sampled / TickMS).grid(); id == 0 && way == 0 {
			visiting++
		}
	}
	portShips := 0
	for _, e := range scene.Entities {
		if portJob(&e) != nil {
			portShips++
		}
	}
	if portShips != 45 || scene.Sector.Name != "曙光星系" || len(scene.Entities) != 6+visiting+portShips || scene.Price != 128 || len(scene.Lines) != 12 {
		t.Fatalf("bad scene %s", buf[a.ID][0])
	}
	if json.Unmarshal(buf[a.ID][1], &self) != nil || self.ID != a.ID {
		t.Fatal("bad self")
	}
	original := bytes.Clone(buf[a.ID][0])
	w.Step(send, 5)
	if len(buf[a.ID]) != 2 {
		t.Fatal("regular broadcast not decimated")
	}
	w.Command(a.ID, Command{Op: "boost"})
	w.Step(send, 5)
	if len(buf[a.ID]) != 5 || !bytes.Equal(original, buf[a.ID][0]) {
		t.Fatal("notice missing or packet mutated")
	}
}

func TestPopLimit(t *testing.T) {
	w := New()
	p := join(t, w, "pilot", 0)
	for i := 0; i < SectorLimit; i++ {
		join(t, w, fmt.Sprintf("crowd-%d", i), 1)
	}
	if w.Join("extra", "extra", 1, nil) == nil {
		t.Fatal("bypassed sector capacity")
	}
	w.Command(p.ID, Command{Op: "jump", Value: 1})
	steps(w, spoolTicks+flightTime(0, 0, gateGrid(0, 1))+25)
	if p.grid.gateFor(1) == nil || w.Sector(p.ID) != 0 || p.Action != "idle" {
		t.Fatal("jump into full sector")
	}
}

func TestConcurrency(t *testing.T) {
	w := New()
	for i := 0; i < 1200; i++ {
		join(t, w, fmt.Sprint(i), i%64)
	}
	var wg sync.WaitGroup
	for i := 0; i < 4; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for k := 0; k < 120; k++ {
				id := fmt.Sprint(i*120 + k)
				w.Command(id, Command{Op: "orbit", Target: "beacon"})
				w.Rename(id, "测试")
				w.Neighbors(id)
				w.Save(id)
				if k%30 == 0 {
					w.Snapshot()
				}
				if k%10 == 0 {
					s := w.Leave(id)
					if err := w.Join(id, id, -1, s); err != nil {
						t.Error(err)
					}
				}
			}
		}()
	}
	for i := 0; i < 30; i++ {
		w.Step(func(string, []byte) {}, 5)
	}
	wg.Wait()
}

func TestMotionAndEnergy(t *testing.T) {
	w := New()
	p := join(t, w, "pilot", 0)
	for _, x := range []float64{math.NaN(), math.Inf(-1), localLimitKM + 1} {
		w.Command(p.ID, Command{Op: "move", X: x})
	}
	if p.Action != "idle" {
		t.Fatal("accepted invalid destination")
	}
	w.Command(p.ID, Command{Op: "move", X: -36, Y: -12})
	w.Command(p.ID, Command{Op: "boost"})
	w.Command(p.ID, Command{Op: "boost"})
	w.Tick(nil)
	pulseSpeed := func(t float64) float64 { return 3638 * (1 - math.Exp(-t/2.55)) }
	if p.Energy != 71 || p.Speed != int(math.Round(pulseSpeed(.2))) || p.Boost != 6 || p.BoostTicks != 29 {
		t.Fatalf("bad boost: %+v", p.Self)
	}
	steps(w, 29)
	if p.Speed != int(math.Round(pulseSpeed(6))) || p.Boost != 0 || p.Energy != 100 {
		t.Fatal("pulse expiry", p.Speed, p.Energy)
	}
	steps(w, 1)
	residual := 1800 + (pulseSpeed(6)-1800)*math.Exp(-.2/1.8)
	if p.Speed != int(math.Round(residual)) {
		t.Fatal("boost exit failed to coast", p.Speed, residual)
	}
	w.Command(p.ID, Command{Op: "stop"})
	before := p.ship
	steps(w, 10)
	if math.Abs(distance(&p.ship, &before)-residual*.001*1.8*(1-math.Exp(-2./1.8))) > 1e-7 || p.Speed != int(math.Round(residual*math.Exp(-2./1.8))) {
		t.Fatal("incorrect coast", p.ship, p.Speed)
	}
	steps(w, 80)
	if p.Speed != 0 {
		t.Fatal("failed to stop")
	}
	w.Command(p.ID, Command{Op: "orbit", Target: "beacon"})
	steps(w, 240)
	if math.Abs(distance(&p.ship, w.sectors[0].objects["beacon"])-5) > 1e-6 || p.Speed == 0 {
		t.Fatal("did not settle into orbit")
	}
	p.Hull, p.Shield = 60, 80
	w.Command(p.ID, Command{Op: "repair"})
	if p.Hull != 95 || p.Shield != 100 || p.Energy != 60 {
		t.Fatal("bad repair")
	}
}

func TestContestedOre(t *testing.T) {
	w := New()
	a, b := onSeam(t, w, "one", 0), onSeam(t, w, "two", 0)
	rock := &a.grid.rocks[2]
	rock.HP = 7
	for _, p := range []*pilot{a, b} {
		nearDeposit(p, &rock.Entity)
		w.Command(p.ID, Command{Op: "mine", Target: rock.ID})
	}
	steps(w, 2+a.contactFor(rock.ID).Total)
	if a.Cargo+b.Cargo != 7 || a.Action != "idle" || b.Action != "idle" || rock.HP != 0 {
		t.Fatal("ore double-spend or stuck action")
	}
	steps(w, 90)
	if rock.HP != rock.MaxHP {
		t.Fatal("rock never regenerated")
	}
}

func TestRacingBuyers(t *testing.T) {
	w := New()
	seller := join(t, w, "seller", 0)
	z := &w.sectors[0]
	z.dock(seller)
	seller.Cargo = 30
	w.Command(seller.ID, Command{Op: "offer", Value: 110, X: 30})
	buyers := make([]*pilot, 12)
	for i := range buyers {
		buyers[i] = join(t, w, fmt.Sprint(i), 0)
		z.dock(buyers[i])
	}
	var wg sync.WaitGroup
	for _, b := range buyers {
		wg.Add(1)
		go func() {
			defer wg.Done()
			w.Command(b.ID, Command{Op: "trade", Target: seller.ID, Value: 10, Y: 110})
		}()
	}
	wg.Wait()
	snap := w.Snapshot()
	var credits, ore int
	for _, data := range snap {
		var s profile
		if err := json.Unmarshal(data, &s); err != nil {
			t.Fatal(err)
		}
		credits += s.Credits
		ore += s.Cargo
	}
	if seller.Credits != 31800 || seller.Cargo != 0 || seller.ship.Offer != 0 || seller.ship.Units != 0 || ore != 30 || credits != 28500*13 {
		t.Fatal("market conservation violated")
	}
}

func TestFabricationAndOutfitting(t *testing.T) {
	w := New()
	p := join(t, w, "pilot", 0)
	z := &w.sectors[0]
	p.Cargo = 120
	send := func(op string, n int) { w.Command(p.ID, Command{Op: op, Value: n}) }
	send("fabricate", 1)
	if p.Blueprints != 1 || p.Fit != 0 || p.Cargo != 120 || p.Credits != 28500 {
		t.Fatal("fabricated in space")
	}
	z.dock(p)
	send("fit", 1)
	if p.Fit != 0 {
		t.Fatal("unlocked without fabrication")
	}
	for _, n := range []int{-1, 0, 4, math.MaxInt} {
		send("fabricate", n)
		send("fit", n)
	}
	w.Command(p.ID, Command{Op: "offer", X: 61, Value: 120})
	send("fabricate", 1)
	if p.Blueprints != 1 || p.Cargo != 120 || p.Credits != 28500 {
		t.Fatal("invalid or reserved material accepted")
	}
	w.Command(p.ID, Command{Op: "offer", X: 60, Value: 120})
	p.Credits = 2999
	send("fabricate", 1)
	if p.Cargo != 120 || p.Blueprints != 1 {
		t.Fatal("accepted insufficient funds")
	}
	p.Credits = 50000
	send("fabricate", 1)
	send("fabricate", 1)
	if p.Cargo != 60 || p.Credits != 47000 || p.Blueprints != 3 || p.Fit != 0 || p.ship.Units != 60 {
		t.Fatal("wrong fabrication cost, reservation or auto-equip")
	}
	send("fit", 1)
	if p.Capacity != 180 || p.MaxSpeed != 1800 || p.MaxShield != 100 {
		t.Fatal("prospector stats")
	}
	send("buy", 120)
	send("fit", 0)
	if p.Fit != 1 || p.Cargo != 180 || p.Capacity != 180 {
		t.Fatal("switched into undersized hold")
	}
	saved := w.Leave(p.ID)
	if err := w.Join(p.ID, p.ID, -1, saved); err != nil {
		t.Fatal(err)
	}
	p = w.registry[p.ID]
	if p.Cargo != 180 || p.Fit != 1 || p.Blueprints != 3 || p.ship.Units != 0 {
		t.Fatal("lost fit or ore on reload")
	}
	send("fabricate", 2)
	send("fabricate", 3)
	if p.Cargo != 60 || p.Blueprints != 15 || p.Fit != 1 {
		t.Fatal("new array overwrote previously unlocked one")
	}
	send("undock", 0)
	send("fit", 2)
	if p.Fit != 1 {
		t.Fatal("installed in space")
	}
	transfer(t, w, p, 14)
	nearDeposit(p, &p.grid.rocks[2].Entity)
	w.Command(p.ID, Command{Op: "mine", Target: "o14-a3"})
	steps(w, 1+p.contactFor("o14-a3").Total)
	if p.Cargo != 70 {
		t.Fatal("mining bonus missing")
	}
	transfer(t, w, p, 0)
	z.dock(p)
	send("fit", 2)
	if p.MaxShield != 140 || p.Shield != 140 || p.Capacity != 120 {
		t.Fatal("bulwark stats")
	}
	send("undock", 0)
	drillAtBerth(t, z)
	p.ship.X, p.ship.Y = z.crew[0].X, z.crew[0].Y
	w.Command(p.ID, Command{Op: "attack", Target: "p1"})
	steps(w, 5+p.contactFor("p1").Total)
	if z.crew[0].HP != 66 {
		t.Fatalf("expected 24 damage, hostile hull %d", z.crew[0].HP)
	}
	z.dock(p)
	send("fit", 3)
	if p.Shield != 100 || p.MaxShield != 100 || p.MaxSpeed != 2500 || p.Capacity != 140 {
		t.Fatal("runner stats")
	}
	send("upgrade", 0)
	if p.MaxSpeed != 2600 || p.Capacity != 160 || p.Hull != 120 {
		t.Fatal("upgrade ignored active fit")
	}
	send("fit", 0)
	if p.MaxSpeed != 1900 || p.Capacity != 140 || p.Blueprints != 15 {
		t.Fatal("base stats not restored")
	}
}

func TestLegacyProfileAndInvalidFits(t *testing.T) {
	w := New()
	legacy := []byte(`{"Version":1,"Sector":1,"Level":2,"Credits":5200,"Cargo":139,"Hull":119,"Shield":45}`)
	if err := w.Join("old", "old", -1, legacy); err != nil {
		t.Fatal(err)
	}
	p := w.registry["old"]
	if p.Fit != 0 || p.Blueprints != 1 || p.Capacity != 140 || p.Cargo != 139 || p.Shield != 45 {
		t.Fatal("legacy profile migration")
	}
	for _, test := range [][2]int{{1, 1}, {4, 15}, {-1, 15}, {0, -1}, {0, 16}} {
		b := p.profile()
		b.Fit, b.Blueprints = test[0], test[1]
		if w.Join("invalid", "invalid", -1, b.encode()) == nil {
			t.Fatalf("accepted corrupt profile %v", test)
		}
	}
}
