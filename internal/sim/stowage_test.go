package sim

import (
	"encoding/json"
	"math"
	"math/rand/v2"
	"sync"
	"testing"
)

func storeReply(t testing.TB, raw []byte) storeView {
	t.Helper()
	var v storeView
	if err := json.Unmarshal(raw, &v); err != nil || v.Type != "stores" {
		t.Fatal(err, string(raw))
	}
	return v
}

func planMove(v storeView, changes ...int) Command {
	b := &StowPlan{Revision: v.Revision, Class: v.Class, Capacity: v.Capacity, Used: v.Used, Reserved: v.Reserved}
	for k := 0; k < len(changes); k += 2 {
		i := changes[k]
		b.Lines = append(b.Lines, StowLine{i, v.Ship[i], v.Vault[i], changes[k+1]})
	}
	return Command{Op: "stow", Origin: v.Port + 1, Ref: 87, Stow: b}
}

func TestStowSwapCheckpointAndReplay(t *testing.T) {
	r := berth(t)
	p := r.p
	id := p.ID
	p.adjust(ore, 40)
	p.adjust(titanium, p.room())
	r.hub.Markets.account(id).at(0).Items[ice] = 56
	before := storeReply(t, r.Details(id, Command{Mode: "stores"}))
	if !before.Docked || before.Used != before.Capacity || before.Vault[ice] != 56 || before.Bid[0] != r.z.price() {
		t.Fatal(before)
	}
	// Capture and encode the old world on different sides of the swap.
	frozen := r.Freeze()
	c := planMove(before, ice, 50, ore, -25, titanium, -25)
	after := storeReply(t, r.Command(id, c))
	if after.Error != "" || after.Ref != 87 || after.Vault[ice] != 6 || after.Ship[ice] != 50 || after.Ship[ore] != 15 ||
		after.Ship[titanium] != before.Ship[titanium]-25 || after.Used != after.Capacity || p.room() != 0 {
		t.Fatal(after)
	}
	again := storeReply(t, r.Command(id, c))
	if again.Error == "" || again.Ship != after.Ship || again.Vault != after.Vault || again.Revision != after.Revision {
		t.Fatal("replayed", again)
	}
	for i, image := range []func() (map[string][]byte, json.RawMessage){frozen, r.Checkpoint} {
		states, shared := image()
		w := New()
		w.now = r.World.now
		if err := w.Restore(shared, map[string]string{id: id}); err != nil {
			t.Fatal(err)
		}
		if err := w.Join(id, id, 0, states[id]); err != nil {
			t.Fatal(err)
		}
		got := storeReply(t, w.Details(id, Command{Mode: "stores"}))
		want := []storeView{before, after}[i]
		if got.Ship != want.Ship || got.Vault != want.Vault || got.Used != want.Used {
			t.Fatal("inconsistent cut", i, got, want)
		}
	}
}

func TestStowNoPartialAndNoAliasing(t *testing.T) {
	r := berth(t)
	id := r.p.ID
	base := storeReply(t, r.Details(id, Command{Mode: "stores"}))
	if len(r.hub.Markets.Investors) > 0 || len(r.hub.Markets.Venues) > 0 {
		t.Fatal("empty read allocated ledger objects")
	}
	r.do(planMove(base, ore, 1))
	if len(r.hub.Markets.Investors) > 0 {
		t.Fatal("bad order created account")
	}
	r.p.adjust(ore, 30)
	r.p.adjust(ice, 10)
	r.do(Command{Op: "offer", X: 12, Value: 120})
	box := r.hub.Markets.account(id).at(0)
	box.Items[titanium] = 500
	box.Items[ice] = maxDeposit + 4
	v := storeReply(t, r.Details(id, Command{Mode: "stores"}))
	if v.Reserved != 12 {
		t.Fatal("fixture", v)
	}
	for i, edit := range []func(*Command){
		func(c *Command) { c.Stow = nil },
		func(c *Command) { c.Stow.Lines = nil },
		func(c *Command) { c.Origin = 0 },
		func(c *Command) { c.Origin += SectorCount },
		func(c *Command) { c.Ref = 0 },
		func(c *Command) { c.Ref = math.MaxInt64 },
		func(c *Command) { c.Stow.Revision++ },
		func(c *Command) { c.Stow.Class++ },
		func(c *Command) { c.Stow.Used-- },
		func(c *Command) { c.Stow.Reserved = 0 },
		func(c *Command) { c.Stow.Capacity++ },
		func(c *Command) { c.Stow.Lines[1].Item = -1 },
		func(c *Command) { c.Stow.Lines[1].Item = goodsCount },
		func(c *Command) { c.Stow.Lines[1] = c.Stow.Lines[0] },
		func(c *Command) { c.Stow.Lines[1].Move = math.MaxInt },
		func(c *Command) { c.Stow.Lines[1].Move = math.MinInt },
		func(c *Command) { c.Stow.Lines[1].Move = 0 },
		func(c *Command) { c.Stow.Lines[1].Move = -19 },
		func(c *Command) { c.Stow.Lines[1].Move = 5 },
		func(c *Command) { c.Stow.Lines[1].Vault++ },
		func(c *Command) { c.Stow.Lines[1].Ship++ },
		func(c *Command) { c.Stow.Lines[0].Move = v.Capacity },
		func(c *Command) { c.Stow.Lines[1] = StowLine{ice, 10, maxDeposit + 4, -1} },
		func(c *Command) { c.Stow.Lines = make([]StowLine, goodsCount+1) },
	} {
		c := planMove(v, titanium, 2, ore, -18)
		edit(&c)
		got := storeReply(t, r.Command(id, c))
		if got.Error == "" || got.Ship != v.Ship || got.Vault != v.Vault || got.Used != v.Used || got.Revision != v.Revision || r.p.Cargo != 30 || box.Items != v.Vault {
			t.Fatal("changed on reject", i, got)
		}
	}
	// A fill in the same locker does not change the owner's private revision.
	box.Items[titanium]++
	got := storeReply(t, r.Command(id, planMove(v, ore, -18, titanium, 1)))
	if got.Error == "" || got.Revision != v.Revision || got.Ship != v.Ship || got.Vault[titanium] != 501 {
		t.Fatal("ignored fill", got)
	}
	got = storeReply(t, r.Command(id, planMove(got, ice, 1, ore, -18)))
	if got.Error != "" || got.Vault[ice] != maxDeposit+3 || r.p.Cargo != 12 || r.p.ship.Units != 12 {
		t.Fatal("return overage/offer", got)
	}
	r.do(Command{Op: "undock"})
	if r.p.Docked {
		t.Fatal("still docked")
	}
	c := planMove(storeReply(t, r.Details(id, Command{Mode: "stores"})), ice, 2)
	outside := storeReply(t, r.Command(id, c))
	if outside.Error == "" || outside.Ship != got.Ship {
		t.Fatal("outside", outside)
	}
}

func TestStowSealedAndConcurrent(t *testing.T) {
	r := berth(t)
	y := join(t, r.World, "Orion", 0)
	r.z.dock(y)
	batch := sendPackage(t, r, 50, "")
	r.Command(y.ID, haul("accept", batch.ID))
	if y.Sealed != 50 {
		t.Fatal(y.Self)
	}
	r.hub.Markets.account(y.ID).at(0).Items[ore] = 400
	before := storeReply(t, r.Details(y.ID, Command{Mode: "stores"}))
	if before.Used != 50 || before.Ship != (inventory{}) {
		t.Fatal(before)
	}
	if storeReply(t, r.Command(y.ID, planMove(before, ore, 71))).Error == "" {
		t.Fatal("overloaded sealed parcel")
	}
	c := planMove(before, ore, 5)
	var wg sync.WaitGroup
	const n = 16
	var raw [n][]byte
	for i := range n {
		wg.Add(1)
		go func() { defer wg.Done(); raw[i] = r.Command(y.ID, c) }()
	}
	wg.Wait()
	ok := 0
	for i := range n {
		if m := storeReply(t, raw[i]); m.Error == "" {
			ok++
		}
	}
	if ok != 1 || y.Manifest != batch.ID || y.Cargo != 5 || y.Sealed != 50 || y.room() != 65 {
		t.Fatal("duplicate committed", ok, y.Self)
	}
	if v := storeReply(t, r.Details(r.p.ID, Command{Mode: "stores", Stow: c.Stow, Origin: c.Origin, Ref: c.Ref})); v.Vault[0] != 0 || v.Used != 0 || v.Ref != 0 {
		t.Fatal("wrong owner", v)
	}
}

func TestStowConservation(t *testing.T) {
	r := berth(t)
	p := r.p
	box := r.hub.Markets.account(p.ID).at(0)
	var totals inventory
	rng := rand.New(rand.NewPCG(41, 131))
	for i := range totals {
		box.Items[i] = maxDeposit
		totals[i] = maxDeposit
	}
	v := r.z.stores(p, r.now)
	c := planMove(v)
	for i := range totals {
		c.Stow.Lines = append(c.Stow.Lines, StowLine{i, 0, maxDeposit, 1})
	}
	wire, _ := json.Marshal(c)
	if len(wire) > 2048 {
		t.Fatal("exceeds input budget", len(wire))
	}
	v = storeReply(t, r.Command(p.ID, c))
	if v.Error != "" || v.Used != goodsCount {
		t.Fatal(v)
	}
	var committed, rejected int
	for range 8192 {
		c := planMove(v)
		for _, i := range rng.Perm(goodsCount)[:rng.IntN(goodsCount)+1] {
			n := rng.IntN(v.Ship[i]+13) - v.Ship[i]
			if n == 0 {
				n = 1
			}
			c.Stow.Lines = append(c.Stow.Lines, StowLine{i, v.Ship[i], v.Vault[i], n})
		}
		old := v
		v = storeReply(t, r.Command(p.ID, c))
		if v.Error != "" {
			rejected++
			if v.Ship != old.Ship || v.Vault != old.Vault || v.Used != old.Used {
				t.Fatal("partial")
			}
		} else {
			committed++
		}
		sum := 0
		for i, n := range v.Ship {
			if n < 0 || n+v.Vault[i] != totals[i] || p.balance(i) != n || v.Vault[i] != box.Items[i] {
				t.Fatal("drift", i, v)
			}
			sum += n
		}
		if sum != p.loaded() || v.Used != sum || p.room() < 0 {
			t.Fatal("mass drift", v)
		}
	}
	if committed < 500 || rejected < 500 {
		t.Fatal("weak coverage", committed, rejected)
	}
	t.Log("accepted", committed, "rejected", rejected)
}
