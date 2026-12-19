package sim

import (
	"bytes"
	"encoding/json"
	"testing"
)

func miningBid(p *pilot, e *Entity, goal int) Command {
	return Command{Op: "mineTo", Target: e.ID, Item: p.grid.info.Orbit, Origin: p.sector + 1, Slot: e.Variant, Value: goal}
}
func powerBid(p *pilot, value int) Command {
	return Command{Op: "miningPower", Target: p.Target, Item: p.grid.info.Orbit, Origin: p.sector + 1, Ref: p.Mining.Run, Value: value}
}
func nearDeposit(p *pilot, e *Entity) {
	p.ship.X, p.ship.Y, p.ship.Z = e.X, e.Y, e.Z+1.35
	p.rest()
}
func TestMiningOrderMeasured(t *testing.T) {
	w := New()
	p := onSeam(t, w, "batch", 0)
	e := p.grid.objects["o14-a3"]
	nearDeposit(p, e)
	p.adjust(ore, 3)
	start := e.HP
	bid := miningBid(p, e, 20)
	w.Command(p.ID, bid)
	rounds := p.contactFor(e.ID).Total
	if rounds < 1 || p.Mining.Goal != 20 || p.Mining.Held != 3 {
		t.Fatal("acquisition/quantity", p.Self)
	}
	for range rounds {
		w.Command(p.ID, bid)
		w.Command(p.ID, Command{Op: "mine", Target: e.ID})
		steps(w, 1)
		if p.Mining.Taken != 0 || p.Energy != 100 || e.HP != start || p.Sensors.Extracting || p.Mining.Goal != 20 {
			t.Fatal("repeated order bypassed acquisition", p.Self)
		}
	}
	for i := 0; i < 16; i++ {
		steps(w, 1)
		count := min(17, (1+i/5)*5)
		if p.Cargo != 3+count || e.HP != start-count || p.Progress != count || p.Mining.Taken != count || p.Mining.Held != p.Cargo {
			t.Fatal(i, p.Self, e.HP)
		}
		if i < 15 && (p.Mining.Wait != 5-i%5 || p.Mining.Cost != 3 || !p.Sensors.Extracting) {
			t.Fatal(i, p.Self)
		}
	}
	if p.Mining.Result != "quota" || p.Mining.Last != 2 || p.Action != "idle" || p.Sensors.Extracting || p.Mining.Cost != 3 {
		t.Fatal("tail", p.Self)
	}
	steps(w, 25)
	if p.Mining != (miningCycle{}) || p.Cargo != 20 || p.History.Mined != 17 {
		t.Fatal("retired order", p.Self)
	}
}

func TestMiningOrderBlueIce(t *testing.T) {
	w := New()
	p := join(t, w, "ice", 0)
	transfer(t, w, p, 2)
	e := &p.grid.rocks[4].Entity
	nearDeposit(p, e)
	acquireForTest(t, p.grid, p, e)
	if e.Variant != ice {
		t.Fatal(e)
	}
	p.adjust(e.Variant, 3)
	start := e.HP
	w.Command(p.ID, miningBid(p, e, 18))
	w.Command(p.ID, powerBid(p, 1))
	steps(w, 1)
	if p.Mining.Base != 7 || p.Mining.Peak != 10 || p.Mining.Last != 10 || p.Energy != 88 || !p.Mining.High || p.Cargo != 0 || p.Freight != 13 {
		t.Fatal(p.Self)
	}
	steps(w, 5)
	if p.Mining.Result != "quota" || p.Mining.Cost != 3 || p.Energy != 90 || p.Mining.Last != 5 || p.Mining.Taken != 15 || start-e.HP != 15 || p.available(e.Variant) != 18 {
		t.Fatal("ice tail", p.Self)
	}
	// Finished order, private to this pilot, should survive both owner
	// encodings. A stored profile only has durable cargo and progress.
	for _, packed := range []bool{true, false} {
		var self Self
		b := p.Self.packet(packed)
		if err := json.Unmarshal(b, &self); err != nil || self.Mining != p.Mining {
			t.Fatal(string(b), err)
		}
	}
	if saved := w.Save(p.ID); bytes.Contains(saved, []byte("quota")) || bytes.Contains(saved, []byte("miningPower")) {
		t.Fatal("instrument persisted")
	}
}

func TestMiningOrderPowerAndChange(t *testing.T) {
	w := New()
	p := onSeam(t, w, "reactor", 0)
	e := p.grid.objects["o14-a3"]
	nearDeposit(p, e)
	acquireForTest(t, p.grid, p, e)
	w.Command(p.ID, Command{Op: "mine", Target: e.ID})
	power := powerBid(p, 1)
	w.Command(p.ID, power)
	p.Energy = 12
	steps(w, 1)
	if p.Mining.Taken != 7 || p.Mining.Cost != 12 || p.Energy != 1 {
		t.Fatal(p.Self)
	}
	bid := miningBid(p, e, 15)
	bid.Ref = p.Mining.Run
	for i := 0; i < 5; i++ {
		w.Command(p.ID, bid)
		w.Command(p.ID, power)
		steps(w, 1)
		if i < 4 && (p.Cargo != 7 || p.Mining.Wait != 4-i) {
			t.Fatal("cooldown reset", p.Self)
		}
	}
	if p.Mining.High || p.Mining.Cost != 3 || p.Energy != 3 || p.Cargo != 12 || p.Mining.Run != power.Ref {
		t.Fatal("fallback", p.Self)
	}
	steps(w, 5)
	if p.Cargo != 15 || p.Mining.Result != "quota" || p.Mining.Last != 3 {
		t.Fatal(p.Self)
	}
	w.Command(p.ID, bid)
	w.Command(p.ID, power)
	if p.Action != "idle" {
		t.Fatal("late amendment restarted mining")
	}
	w.Command(p.ID, Command{Op: "mine", Target: e.ID})
	w.Command(p.ID, power)
	w.Command(p.ID, bid)
	if p.Mining.Run == power.Ref || p.Mining.High || p.Mining.Goal != 0 {
		t.Fatal("previous job edited a new run")
	}
	p.Energy = 0
	steps(w, 4)
	if p.Cargo != 15 {
		t.Fatal("restart stole a cycle")
	}
	steps(w, 1)
	if p.Cargo != 20 || p.Mining.Cost != 3 {
		t.Fatal(p.Self)
	}
	w.Command(p.ID, Command{Op: "unlock", Target: e.ID, Origin: 1, Item: p.grid.info.Orbit})
	steps(w, 10)
	if p.Mining != (miningCycle{}) || p.Cargo != 20 || p.Sensors.Extracting {
		t.Fatal("unlock kept order")
	}
}

func TestMiningOrderClamped(t *testing.T) {
	w := New()
	p := onSeam(t, w, "limits", 0)
	e := p.grid.objects["o14-a2"]
	nearDeposit(p, e)
	p.adjust(ore, p.Capacity-11)
	p.adjust(e.Variant, 4)
	good := miningBid(p, e, 11)
	for _, edit := range []func(*Command){
		func(c *Command) { c.Value = 4 }, func(c *Command) { c.Value = -1 }, func(c *Command) { c.Value = 12 },
		func(c *Command) { c.Value = 1 << 60 }, func(c *Command) { c.Ref = -1 }, func(c *Command) { c.Item = 63 },
		func(c *Command) { c.Origin = 2 }, func(c *Command) { c.Slot = 0 }, func(c *Command) { c.Target = "port" },
	} {
		broken := good
		edit(&broken)
		w.Command(p.ID, broken)
		if p.Action != "idle" || p.Sensors != (sensorBank{}) || p.Mining != (miningCycle{}) {
			t.Fatal("accepted", broken)
		}
	}
	w.Command(p.ID, good)
	w.Command(p.ID, powerBid(p, 7))
	if p.Mining.High {
		t.Fatal("invalid power")
	}
	steps(w, 22)
	if p.Mining.Last != 2 || p.Mining.Taken != 7 || p.available(e.Variant) != 11 || p.room() != 0 || p.Mining.Result != "quota" {
		t.Fatal(p.Self)
	}
}

func TestMiningOrderSharedLastCut(t *testing.T) {
	w := New()
	p := onSeam(t, w, "alphaOre", 0)
	q := onSeam(t, w, "betaOre", 0)
	z := p.grid
	e := z.objects["o14-a3"]
	// Both can see eleven units. Neither owns a reservation. One will get
	// seven for twelve units of charge, the other just four for three.
	e.HP = 11
	for i, u := range []*pilot{p, q} {
		nearDeposit(u, e)
		u.ship.X += float64(i) * .25
		acquireForTest(t, z, u, e)
		w.Command(u.ID, miningBid(u, e, 20))
		w.Command(u.ID, powerBid(u, 1))
	}
	steps(w, 1)
	if e.HP != 0 || p.Cargo+q.Cargo != 11 || p.Energy+q.Energy != 185 || max(p.Cargo, q.Cargo) != 7 || p.Action != "idle" || q.Action != "idle" {
		t.Fatal("shared stock", p.Self, q.Self)
	}
	for _, u := range []*pilot{p, q} {
		if u.Progress != u.Cargo || u.History.Mined != u.Cargo || u.Sensors != (sensorBank{}) {
			t.Fatal("progress", u.Self)
		}
	}
	steps(w, 91)
	if e.HP != e.MaxHP || p.Cargo+q.Cargo != 11 {
		t.Fatal("regrowth restarted mining")
	}
}

func TestMiningOrderReconnect(t *testing.T) {
	w := New()
	p := onSeam(t, w, "loaded", 0)
	e := p.grid.objects["o14-a2"]
	nearDeposit(p, e)
	acquireForTest(t, p.grid, p, e)
	w.Command(p.ID, miningBid(p, e, 28))
	w.Command(p.ID, powerBid(p, 1))
	steps(w, 1)
	if p.Freight != 7 || !p.Sensors.Extracting {
		t.Fatal(p.Self)
	}
	hp := e.HP
	key := p.ID
	saved := w.Leave(key)
	if err := w.JoinSession(key, "loaded", -1, saved, "s3"); err != nil {
		t.Fatal(err)
	}
	p = w.registry[key]
	if p.Action != "idle" || p.Mining != (miningCycle{}) || p.Sensors != (sensorBank{}) || p.Freight != 7 || p.available(e.Variant) != 7 {
		t.Fatal(p.Self)
	}
	steps(w, 40)
	if e.HP != hp || p.Freight != 7 {
		t.Fatal("resumed old job")
	}
}

func TestMiningOrderNoLockNoCut(t *testing.T) {
	w := New()
	p := onSeam(t, w, "vertical", 0)
	e := p.grid.objects["o14-a2"]
	nearDeposit(p, e)
	e.Z = p.ship.Z + 2.8
	acquireForTest(t, p.grid, p, e)
	w.Command(p.ID, miningBid(p, e, 18))
	w.Command(p.ID, powerBid(p, 1))
	steps(w, 1)
	if p.Sensors.Extracting || p.Energy != 100 || e.HP != e.MaxHP {
		t.Fatal("vertical reach", p.Self)
	}
	nearDeposit(p, e)
	p.Energy = 0
	steps(w, 2)
	if p.Mining.Taken != 0 || p.Sensors.Extracting || e.HP != e.MaxHP {
		t.Fatal("with no charge", p.Self)
	}
	w.Command(p.ID, Command{Op: "stop"})
	steps(w, 12)
	if p.Mining != (miningCycle{}) || e.HP != e.MaxHP {
		t.Fatal("harvest after cancellation")
	}
}

func TestMiningObserverTiming(t *testing.T) {
	w := New()
	p := onSeam(t, w, "oreCutter", 0)
	q := onSeam(t, w, "oreScout", 0)
	e := p.grid.objects["o14-a3"]
	nearDeposit(p, e)
	w.Command(p.ID, miningBid(p, e, 10))
	w.Command(p.ID, powerBid(p, 1))
	var scene Scene
	var pilot Self
	observe := func() {
		t.Helper()
		scene = Scene{}
		pilot = Self{}
		w.Tick(func(id string, b []byte) {
			if id != q.ID {
				return
			}
			var header struct {
				Type string `json:"type"`
			}
			if err := json.Unmarshal(b, &header); err != nil {
				t.Fatal(err)
			}
			switch header.Type {
			case "scene":
				if err := json.Unmarshal(b, &scene); err != nil {
					t.Fatal(err)
				}
			case "self":
				if err := json.Unmarshal(b, &pilot); err != nil {
					t.Fatal(err)
				}
			}
		})
		if scene.Type != "scene" || pilot.ID != q.ID || pilot.Mining != (miningCycle{}) {
			t.Fatal("observer", scene.Type, pilot)
		}
	}
	for range p.contactFor(e.ID).Total {
		observe()
		if len(scene.Cuts) > 0 {
			t.Fatal("signalled before lock")
		}
	}
	for i := 0; i < 10; i++ {
		observe()
		if len(scene.Cuts) != 1 || len(scene.Effects) != 0 {
			t.Fatal("unexpected visual stream", i, scene.Cuts)
		}
		pulse := scene.Cuts[0]
		if pulse.Ship != p.ID || pulse.Rock != e.ID || pulse.High != (i < 5) || scene.Frame-pulse.At != uint64(i%5) {
			t.Fatal("wrong phase", scene.Frame, pulse)
		}
		if i < 5 && p.Cargo != 7 || i >= 5 && p.Cargo != 10 {
			t.Fatal("pulse not in sync with delivery", i, p.Cargo)
		}
	}
	observe()
	if len(scene.Cuts) != 0 || p.Action != "idle" {
		t.Fatal("pulse outlived cycle", scene.Cuts)
	}
}

func TestMiningOrderPresetAndTotals(t *testing.T) {
	w := New()
	p := onSeam(t, w, "assayChart", 0)
	e := p.grid.objects["o14-a3"]
	nearDeposit(p, e)
	acquireForTest(t, p.grid, p, e)
	bid := miningBid(p, e, 60)
	bid.Mode = "turbo"
	w.Command(p.ID, bid)
	if p.Mining.Run != 0 {
		t.Fatal("accepted invalid power")
	}
	bid.Mode = "high"
	w.Command(p.ID, bid)
	if !p.Mining.High || p.Mining.Taken != 0 {
		t.Fatal("missing preset")
	}
	steps(w, 1)
	if p.Mining.Last != 7 || p.Mining.Boosted != 1 || p.Mining.Rounds != 1 {
		t.Fatal(p.Mining)
	}
	w.Command(p.ID, powerBid(p, 0))
	w.Command(p.ID, bid)
	bid.Value = 80
	w.Command(p.ID, bid)
	if p.Mining.High || p.Mining.Goal != 60 {
		t.Fatal("stale start reapplied", p.Mining)
	}
	w.Command(p.ID, powerBid(p, 1))
	steps(w, 40)
	m := p.Mining
	if m.Boosted != 8 || m.Rounds != 9 || m.Taken != 60 || m.Last != 4 || m.Cost != 3 || m.Result != "quota" || p.Energy != 41 {
		t.Fatal(m, p.Energy)
	}
}
