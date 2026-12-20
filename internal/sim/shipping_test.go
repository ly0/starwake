package sim

import (
	"encoding/json"
	"sync"
	"testing"
)

func sendPackage(t *testing.T, r *rig, n int, scope string) waybill {
	t.Helper()
	r.p.adjust(2, n)
	cmd := Command{Op: "haul", Mode: "issue", Item: 2, Value: n, Price: 5100, Slot: r.z.neighbors[0].ID, Ref: r.p.Serial + 1, Note: scope, Origin: r.p.sector}
	before := r.p.Credits
	r.do(cmd)
	r.do(cmd)
	refs := r.hub.routes.owned[r.p.ID]
	if len(refs) == 0 || r.p.Credits != before-5100 || r.p.available(2) != 0 {
		t.Fatal("replayed or missing listing")
	}
	return r.hub.Packages[refs[len(refs)-1]]
}
func haul(mode string, id int64) Command { return Command{Op: "haul", Mode: mode, Ref: id} }
func TestShippingAtomicRaceReloadAndRemoteClaim(t *testing.T) {
	r := berth(t)
	y, z := join(t, r.World, "Luna", 0), join(t, r.World, "Mira", 0)
	r.z.dock(y)
	r.z.dock(z)
	x := r.p
	batch := sendPackage(t, r, 50, "")
	if batch.Bond != 3250 {
		t.Fatal("wrong collateral")
	}
	r.do(haul("accept", batch.ID))
	if x.Manifest != 0 {
		t.Fatal("self acceptance")
	}
	var wg sync.WaitGroup
	for _, p := range []*pilot{y, z} {
		wg.Add(1)
		go func() { defer wg.Done(); r.Command(p.ID, haul("accept", batch.ID)) }()
	}
	wg.Wait()
	if z.Manifest != 0 {
		y, z = z, y
	}
	if y.Manifest != batch.ID || y.Sealed != 50 || y.Freight != 50 || z.Manifest != 0 || y.Credits != 25250 || z.Credits != 28500 {
		t.Fatal("claimed twice")
	}
	r.do(haul("recall", batch.ID))
	r.do(haul("claim", batch.ID))
	r.Command(y.ID, haul("deliver", batch.ID))
	r.Command(y.ID, Command{Op: "warehouse", Mode: "unload"})
	if y.Manifest == 0 || y.Freight != 50 || r.hub.Packages[batch.ID].State != "aboard" {
		t.Fatal("custody bypass")
	}
	records, shared := r.Checkpoint()
	known := map[string]string{x.ID: x.ID, y.ID: y.ID, z.ID: z.ID}
	w := New()
	w.now = r.World.now
	if err := w.Restore(shared, known); err != nil {
		t.Fatal(err)
	}
	if err := w.Join(y.ID, y.ID, -1, records[y.ID]); err != nil {
		t.Fatal(err)
	}
	c := w.registry[y.ID]
	if c.room() != 70 || c.Manifest != batch.ID || c.Credits != 25250 {
		t.Fatal("flight reservation lost")
	}
	w.Command(c.ID, Command{Op: "undock"})
	w.Command(c.ID, Command{Op: "jump", Value: batch.Destination})
	steps(w, 205)
	if c.sector != batch.Destination {
		t.Fatal("failed to reach destination")
	}
	w.Command(c.ID, Command{Op: "dock"})
	requireBerth(t, w, 240, c)
	if !c.Docked {
		t.Fatal("not docked")
	}
	w.Command(c.ID, haul("deliver", batch.ID))
	w.Command(c.ID, haul("deliver", batch.ID))
	if c.Credits != 33600 || c.Manifest != 0 || c.History.Shipments != 1 || c.Freight != 0 {
		t.Fatal("payout", c.Credits)
	}
	if err := w.Join(x.ID, x.ID, -1, records[x.ID]); err != nil {
		t.Fatal(err)
	}
	w.Command(x.ID, haul("claim", batch.ID))
	w.Command(x.ID, haul("claim", batch.ID))
	locker := w.hub.Markets.account(x.ID).at(batch.Destination)
	if locker.Items[2] != 50 || w.registry[x.ID].Credits != 23400 || len(w.hub.Packages) != 0 || len(w.hub.routes.owned) != 0 {
		t.Fatal("missing warehouse or duplicate compensation")
	}
}

func TestShippingFailureAndExpiry(t *testing.T) {
	for _, op := range []string{"recall", "expired", "offline", "timeout", "forfeit", "loss"} {
		t.Run(op, func(t *testing.T) {
			r := berth(t)
			y := join(t, r.World, "carrier", 0)
			r.z.dock(y)
			b := sendPackage(t, r, 8, "")
			onboard := op != "recall" && op != "expired"
			if onboard {
				r.Command(y.ID, haul("accept", b.ID))
			}
			switch op {
			case "recall":
				r.do(haul("recall", b.ID))
			case "expired":
				r.now = b.Until
			case "offline":
				saved := r.Leave(y.ID)
				r.now += freightPeriod
				r.do(haul("claim", b.ID))
				if err := r.Join(y.ID, y.ID, -1, saved); err != nil {
					t.Fatal(err)
				}
				y = r.registry[y.ID]
			case "timeout":
				r.now += freightPeriod
				r.do(haul("claim", b.ID)) // before carrier tick
				r.Command(y.ID, haul("deliver", b.ID))
			case "forfeit":
				r.Command(y.ID, haul("forfeit", b.ID))
			case "loss":
				r.Command(y.ID, Command{Op: "undock"})
				steps(r.World, y.PortClock.Guard)
				r.z.hitPilot(y, 800, &r.z.crew[0].Entity)
			}
			r.do(haul("claim", b.ID))
			r.do(haul("claim", b.ID))
			bond := 0
			if onboard {
				bond = b.Bond
			}
			if y.Credits != 28500-bond || r.p.Credits != 28500+bond || r.hub.Markets.account(r.p.ID).at(0).Items[2] != 8 || len(r.hub.Packages) != 0 || y.Manifest != 0 || y.Freight != 0 {
				t.Fatal("refund", r.p.Credits, y.Credits, r.hub.Packages, y.Manifest, y.Freight)
			}
		})
	}
}
func TestShippingGuildPrivacyAndCheckpointValidation(t *testing.T) {
	r := berth(t)
	a, b := r.p, join(t, r.World, "other", 0)
	r.z.dock(b)
	g := found(t, r.World, a, "航线")
	offer := sendPackage(t, r, 30, "guild")
	board := func() freightBulletin {
		var list freightBulletin
		if err := json.Unmarshal(r.Details(b.ID, Command{Mode: "freight"}), &list); err != nil {
			t.Fatal(err)
		}
		return list
	}
	r.Command(b.ID, haul("accept", offer.ID))
	if b.Manifest != 0 || len(board().Local) != 0 {
		t.Fatal("guild job leaked")
	}
	r.Command(b.ID, Command{Op: "guild", Mode: "apply", Ref: g.ID})
	r.do(Command{Op: "guild", Mode: "approve", Ref: g.ID, Target: b.ID})
	list := board()
	if len(list.Local) != 1 || list.Local[0].ID != offer.ID || list.Local[0].Customer != a.ship.Name {
		t.Fatal("missing bulletin", list)
	}
	b.Cargo = 99
	r.Command(b.ID, haul("accept", offer.ID))
	if b.Manifest != 0 {
		t.Fatal("overloaded")
	}
	b.Cargo = 0
	frozen := r.hub.frozen()
	r.Command(b.ID, haul("accept", offer.ID))
	if b.Manifest == 0 || frozen.Packages[offer.ID] != offer {
		t.Fatal("changed frozen record")
	}
	known := map[string]string{a.ID: a.ID, b.ID: b.ID}
	live := r.hub.Packages[offer.ID]
	for _, change := range []func(*waybill){
		func(x *waybill) { x.Units = -1 },
		func(x *waybill) { x.Carrier = x.Owner },
		func(x *waybill) { x.Origin = x.Destination },
		func(x *waybill) { x.Bond = 1 },
		func(x *waybill) { x.Until = 1 },
		func(x *waybill) { x.Pay = maxUnitPrice + 1 },
	} {
		corrupt := live
		change(&corrupt)
		frozen.Packages[offer.ID] = corrupt
		if err := New().Restore(frozen.encode(), known); err == nil {
			t.Fatal("corrupt receipt accepted")
		}
	}
	frozen.Packages[offer.ID] = live
	frozen.Serial++
	live.ID = frozen.Serial
	frozen.Packages[live.ID] = live
	if err := New().Restore(frozen.encode(), known); err == nil {
		t.Fatal("duplicate manifest accepted")
	}
}
