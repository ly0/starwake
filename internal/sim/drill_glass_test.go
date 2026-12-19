package sim

import (
	"encoding/json"
	"math"
	"testing"
)

func crystalFixture(t *testing.T) (*World, *pilot) {
	t.Helper()
	w, p, _ := shipwright(t, 0)
	f := fittedShip{Core: p.Fit, Hull: p.Active}
	f.Slots[0] = 104
	fitNow(t, w, p, f)
	return w, p
}
func lensOrder(p *pilot, id int) Command {
	c := requestFleet(p, "miningLens")
	c.Mode = "load"
	c.Ref = p.Equipment.Order
	c.Charge = id
	return c
}
func TestDrillGlassStore(t *testing.T) {
	w, p := crystalFixture(t)
	for i := glassFirst; i < glassFirst+48; i++ {
		a := product(i)
		if a.Branch != "drillGlass" || a.n("glassBand") != (i-glassFirst)/6 || a.Stats["cutGain"] <= 0 || a.Stats["fracture"] <= 0 || len(a.Need) != 2 {
			t.Fatal("unmapped crystal", i)
		}
		acquire(t, w, p, i, 1)
		doDeck(t, w, p, i, workRequest{Action: "load", Count: 1})
		cmd := lensOrder(p, i)
		w.Command(p.ID, cmd)
		w.Command(p.ID, cmd)
		if p.Load[i] != 0 || p.Cutters[p.Active][0].ID != i {
			t.Fatal(i, p.notices)
		}
		f := p.useGlass((i-glassFirst)/6, 1)
		if math.Abs(f.gain-a.Stats["cutGain"]) > 1e-6 || f.used[0] != a || f.interval != a.Stats["cutTime"] {
			t.Fatal("gain", i, f)
		}
		cmd = lensOrder(p, 0)
		cmd.Pulse = i
		cmd.Mode = "unload"
		w.Command(p.ID, cmd)
		if p.Load[i] != 1 || len(p.Cutters) != 0 {
			t.Fatal("unload", i, p.notices)
		}
		doDeck(t, w, p, i, workRequest{Action: "store", Count: 1})
	}
	deckReload(t, w)
}
func TestDrillGlassYield(t *testing.T) {
	w, p := crystalFixture(t)
	const id = glassFirst + 1
	supplyShip(t, p, id, 1)
	w.Command(p.ID, lensOrder(p, id))
	if p.Cutters[p.Active][0].ID != id {
		t.Fatal("no lens", p.notices)
	}
	w.Command(p.ID, Command{Op: "undock"})
	w.shiftRealm(p, mouth{0, 14}, 5)
	p.unmoor()
	p.stop()
	z := p.grid
	e := z.objects["o14-a3"]
	nearDeposit(p, e)
	if z.surveyRocks(p) != nil {
		t.Fatal("ungated advanced survey")
	}
	p.broadcast(product(7698), 300, 1)
	var d systemsBoard
	if e := json.Unmarshal(w.Command(p.ID, Command{Op: "systemReadings"}), &d); e != nil || len(d.Glass) != 1 || len(d.Survey) == 0 {
		t.Fatal("readings", d, e)
	}
	if math.Abs(d.Glass[0].Chance-.0255) > 1e-9 {
		t.Fatal("untreated volatility", d.Glass)
	}
	if p.useGlass(1, 1).gain != 1 || p.useGlass(-1, 1).gain != 1 {
		t.Fatal("wrong ore")
	}
	plain := z.miningRate(p, e)
	loaded := adjusted(plain, 1.8)
	w.Command(p.ID, miningBid(p, e, 0))
	if p.Mining.Base != loaded {
		t.Fatal("yield", plain, loaded, p.Mining, p.notices)
	}
	before := e.HP
	for range 120 {
		steps(w, 1)
		if p.Mining.Rounds > 0 {
			break
		}
	}
	if p.Mining.Rounds != 1 || p.Mining.Taken != loaded || before-e.HP != p.Mining.Taken+p.Mining.Dispersed || p.minedUnits(ore) != p.Mining.Taken {
		t.Fatal("deposit accounting", p.Mining, before, e.HP, p.notices)
	}
	// Fixed simulation frame places the volatility roll inside / outside
	// the bonus interval without relying on the wall clock or random luck.
	p.stop()
	f := p.useGlass(0, 1)
	for n := 0; n < 100000; n++ {
		z.world.frame = uint64(n)
		v := waveRoll(p.ID, e.ID, 227, z.world.frame)
		if v >= .0255 && v < .03 {
			break
		}
	}
	start := p.Cutters[p.Active]
	z.spentGlass(p, e, f, 1, 1)
	if p.Cutters[p.Active] != start {
		t.Fatal("shielded wear")
	}
	p.systems = nil
	z.spentGlass(p, e, f, 1, 1)
	if p.Cutters[p.Active][0].Damage != start[0].Damage+500 {
		t.Fatal("unshielded wear")
	}
	w = deckReload(t, w)
	p = w.registry[p.ID]
	dmg := p.Cutters[p.Active][0].Damage
	if dmg == 0 {
		t.Fatal("wear lost on disk")
	}
	c := lensOrder(p, 0)
	c.Pulse = id
	c.Mode = "unload"
	w.Command(p.ID, c)
	if p.Load[id] != 0 || p.Cutters[p.Active][0].Damage != dmg {
		t.Fatal("resold damaged crystal")
	}
	c.Mode = "discard"
	c.Price = dmg
	w.Command(p.ID, c)
	if p.Load[id] != 0 || len(p.Cutters) != 0 {
		t.Fatal("discard", p.notices)
	}
}
