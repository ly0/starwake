package sim

import (
	"bytes"
	"encoding/json"
	"testing"
)

func rackBid(p *pilot, op string, k int) Command {
	d := codex.Emitters[k]
	cost := 0
	if op == "license" {
		cost = d.Price
	}
	if op == "supply" {
		cost = d.Pack
	}
	return Command{Op: "battery", Origin: p.sector + 1, Item: p.grid.info.Orbit, Value: p.Active, Ref: p.Rack.Order, Slot: k, Price: cost, Mode: op}
}
func TestRackReceiptsAndRejoin(t *testing.T) {
	r := berth(t)
	p := r.p
	p.Credits = 400000
	before := p.Credits
	bid := rackBid(p, "license", tideDrive)
	for _, bad := range []func(c *Command){
		func(c *Command) { c.Price-- }, func(c *Command) { c.Item++ }, func(c *Command) { c.Ref-- }, func(c *Command) { c.Value++ }, func(c *Command) { c.Slot = 900 }, func(c *Command) { c.Origin++ },
	} {
		c := bid
		bad(&c)
		r.do(c)
		if p.Credits != before || p.Rack != (battery{}) {
			t.Fatal("accepted stale invoice", c)
		}
	}
	r.do(bid)
	r.do(bid)
	if p.Credits != before-bid.Price || p.head() != tideDrive || p.Rack.Loaded[0] != 8 || p.Rack.Stock[tideDrive] != 8 || p.AttackRange != 26 {
		t.Fatal(p.Rack, p.Credits, p.AttackRange)
	}
	tune := rackBid(p, "tune", tideDrive)
	tune.Price = 2
	r.do(tune)
	if p.AttackRange != 36.9 {
		t.Fatal("range", p.AttackRange)
	}
	r.do(Command{Op: "purchase", Item: 1})
	r.do(Command{Op: "board", Item: 1})
	if p.Class != 1 || p.head() != 0 || p.AttackRange != 9 {
		t.Fatal("fit bled across hulls", p.Self)
	}
	r.do(rackBid(p, "mount", tideDrive))
	if p.Rack.Loaded[0] != 8 || p.Rack.Loaded[1] != 8 || p.Rack.Stock[tideDrive] != 0 {
		t.Fatal("cloned stock", p.Rack)
	}
	supply := rackBid(p, "supply", tideDrive)
	before = p.Credits
	r.do(supply)
	r.do(supply)
	if p.Rack.Stock[tideDrive] != 8 || p.Credits != before-supply.Price {
		t.Fatal("duplicate receipt", p.Rack)
	}
	r.do(Command{Op: "board", Item: 0})
	if p.AttackRange != 36.9 {
		t.Fatal(p.AttackRange)
	}
	r.do(Command{Op: "undock"})
	old := p.Rack
	r.do(rackBid(p, "license", prismDrive))
	if p.Rack != old {
		t.Fatal("installed in space")
	}
	p.Rack.Loaded[0] = 2
	r.do(rackBid(p, "reload", tideDrive))
	steps(r.World, 3)
	if p.Rack.Loading[0] != 17 {
		t.Fatal("reload", p.Rack)
	}
	save := r.Leave(p.ID)
	if err := r.Join(p.ID, p.ID, -1, save); err != nil {
		t.Fatal(err)
	}
	p = r.registry[p.ID]
	if !bytes.Equal(save, r.Save(p.ID)) {
		t.Fatal("inventory changed")
	}
	steps(r.World, 16)
	if p.Rack.Loaded[0] != 2 || p.Rack.Stock[tideDrive] != 8 {
		t.Fatal("early reload")
	}
	steps(r.World, 1)
	if p.Rack.Loaded[0] != 8 || p.Rack.Stock[tideDrive] != 2 || p.Rack.Loading[0] != 0 {
		t.Fatal("reload settlement", p.Rack)
	}
	if q := p.Self.packet(true); IsPackedSelf(q) || !json.Valid(q) || !bytes.Contains(q, []byte("\"rack\"")) {
		t.Fatal("missing loadout")
	}
	data := p.profile()
	data.Rack.Head[7] = kiteDrive
	if r.Join("invalid", "invalid", -1, data.encode()) == nil {
		t.Fatal("unowned equipment restored")
	}
}

func exercise(t *testing.T, k int) (*World, *pilot, *pilot) {
	t.Helper()
	w := New()
	justiceClock(w)
	p := join(t, w, "origin", 0)
	q := join(t, w, "mark", 0)
	p.grid.dock(p)
	if k != 0 {
		w.Command(p.ID, rackBid(p, "license", k))
	}
	w.Command(p.ID, Command{Op: "undock"})
	p.ship.X, p.ship.Y, p.ship.Z = -20, -20, 0
	q.ship.X, q.ship.Y, q.ship.Z = -15, -20, 0
	if p.head() != k {
		t.Fatal(k, p.Rack)
	}
	if !reciprocate(p, q, w.now()) {
		t.Fatal("drill")
	}
	acquireForTest(t, p.grid, p, &q.ship)
	w.Command(p.ID, actionOn(p, &q.ship, ""))
	return w, p, q
}
func TestRackCadence(t *testing.T) {
	for k := 0; k < driveCount; k++ {
		w, p, q := exercise(t, k)
		w.Tick(nil)
		if p.Energy != 100-p.chargeCost() || p.Cooldown != p.emitter().Cycle || p.Law.Weapons <= w.now() || p.Law.Criminal != 0 {
			t.Fatal("cycle", k, p.Self)
		}
		switch k {
		case flowDrive:
			if q.Shield != 82 {
				t.Fatal("starter", q.Shield)
			}
		case tideDrive:
			if p.Combat.Queued != 1 || q.Shield != 100 || p.Rack.Loaded[0] != 7 {
				t.Fatal("early impact", q.Shield, p.Self)
			}
			w.Command(p.ID, Command{Op: "cease"})
			steps(w, 5)
			if q.Shield != 100 || len(p.grid.signalsInFlight()) != 1 {
				t.Fatal("travel", q.Shield)
			}
			w.Tick(nil)
			if q.Shield >= 100 || p.Combat.Queued != 0 {
				t.Fatal("missing impact", q.Shield)
			}
		case shardDrive:
			a := q.Shield
			w.Tick(nil)
			b := q.Shield
			w.Tick(nil)
			if !(100 > a && a > b && b > q.Shield && p.Combat.Queued == 0 && p.Rack.Loaded[0] == 11) {
				t.Fatal("expected three distinct pulses", a, b, q.Shield, p.Rack)
			}
		case prismDrive:
			first := 100 - q.Shield
			steps(w, 8)
			if p.Combat.Focus != 2 || first >= 100-q.Shield-first {
				t.Fatal("focus", first, q.Shield, p.Combat)
			}
			w.Command(p.ID, Command{Op: "cease"})
			if p.Combat.Focus != 0 {
				t.Fatal("focus did not reset")
			}
		case kiteDrive:
			if p.Combat.Flying != 3 || q.Shield != 100 {
				t.Fatal("launch", p.Combat, q.Shield)
			}
			steps(w, 12)
			if q.Shield >= 100 {
				t.Fatal("no fly-by", p.winglets)
			}
		case hushDrive:
			if q.Energy > 89 || q.Combat.Jam < 14 {
				t.Fatal("interference", q.Self)
			}
		}
		t.Log(p.emitter().Name, p.AttackRange, p.Energy, q.Shield, p.Combat)
	}
}
func TestRackIdentityAndReacquisition(t *testing.T) {
	w, p, q := exercise(t, tideDrive)
	w.Tick(nil)
	b := w.Leave(q.ID)
	if err := w.Join(q.ID, q.ID, -1, b); err != nil {
		t.Fatal(err)
	}
	v := w.registry[q.ID]
	steps(w, 18)
	if p.Combat.Queued != 0 || v.Shield != 100 || p.Fire != "" {
		t.Fatal("reused identity", p.Self, v.Self)
	}
}
func TestRackKiteResponse(t *testing.T) {
	w, p, q := exercise(t, kiteDrive)
	z := p.grid
	w.Tick(nil)
	g := p.winglets
	if g == nil {
		t.Fatal(p.Self)
	}
	a := &g.members[0].Entity
	x := a.X
	observer := join(t, w, "bystander", 0)
	if z.liability(observer, a, w.now()) != criminal || z.liability(q, a, w.now()) != "" || z.liability(p, a, w.now()) != forbidden {
		t.Fatal("principal rights")
	}
	w.Tick(nil)
	if a.X == x || z.objects[a.ID] != a {
		t.Fatal("no independent motion")
	}
	q.stats.Damage = 90
	acquireForTest(t, z, q, a)
	w.Command(q.ID, actionOn(q, a, ""))
	w.Tick(nil)
	if p.Rack.Loaded[0] != 2 || q.Law.Criminal != 0 || z.objects[a.ID] != nil || q.Law.Weapons <= w.now() {
		t.Fatal("loss", p.Rack, q.Law)
	}
	w.Command(p.ID, rackBid(p, "recall", kiteDrive))
	for i := 0; i < 55 && p.winglets != nil; i++ {
		w.Tick(nil)
	}
	if p.winglets != nil || p.Rack.Loading[0] <= 0 {
		t.Fatal("no recall", p.Self)
	}
	steps(w, 24)
	if p.Rack.Loaded[0] != 3 || p.Rack.Stock[kiteDrive] != 2 {
		t.Fatal("lost or duplicated frames", p.Rack)
	}
	for _, e := range z.objects {
		if e.Kind == "drone" {
			t.Fatal("orphan", e)
		}
	}
}
