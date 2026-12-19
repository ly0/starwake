package sim

import (
	"strings"
	"testing"
)

// The request carries both the equipment revision and the previous
// magazine receipt. A replay must not unload a partially spent belt.
func TestHeavyFeedReceipts(t *testing.T) {
	w, p, now := systemHull(t, 157)
	armGun(t, w, p, 0, 7792, 7876, 17)
	supplyShip(t, p, 7881, 41)
	systemsAway(t, w, p, -65, 62)
	swap := gunFeed(p, 0, 7881)
	p.spendRound(0, product(7876), .5)
	w.Command(p.ID, swap)
	if p.magazine(0) != (chamberLoad{ID: 7876, Units: 16}) || p.Load[7881] != 41 || p.systems != nil {
		t.Fatal("accepted old receipt")
	}
	swap = gunFeed(p, 0, 7881)
	before := p.Freight
	for i := 0; i < 9; i++ {
		c := swap
		switch i {
		case 0:
			c.Ref--
		case 1:
			c.Origin++
		case 2:
			c.Item++
		case 3:
			c.Price++
		case 4:
			c.Pulse--
		case 5:
			c.Value++
		case 6:
			c.RunID++
		case 7:
			c.Slot = -1
		case 8:
			c.Charge = 7892
		}
		w.Command(p.ID, c)
		if p.magazine(0) != (chamberLoad{ID: 7876, Units: 16}) || p.Load[7881] != 41 || p.systems != nil || p.Freight != before || p.Equipment.Order != swap.Ref {
			t.Fatal("mutated state", i)
		}
	}
	w.Command(p.ID, swap)
	w.Command(p.ID, swap)
	if p.magazine(0) != (chamberLoad{ID: 7881, Units: 41}) || p.Load[7881] != 0 || p.Load[7876] != 16 || p.systems == nil || p.Equipment.Order != swap.Ref+1 {
		t.Fatal("incorrect exchange", p.notices)
	}
	n := p.systems.slots[0].Left
	if !p.systems.slots[0].Reloading || n != systemSteps(10000) {
		t.Fatal(n)
	}
	remove := gunFeed(p, 0, 0)
	w.Command(p.ID, remove)
	if p.magazine(0).Units != 41 {
		t.Fatal("unloaded during reload")
	}
	steps(w, 5)
	w = checkpointPress(t, w, now)
	p = w.registry[p.ID]
	if p.systems == nil || p.magazine(0).Units != 41 || p.Load[7876] != 16 || p.Load[7881] != 0 {
		t.Fatal("lost reload after restart", p.notices)
	}
	r := p.systems.slots[0]
	if !r.Cold || !r.Reloading || r.Repeat || r.Target != "" || r.Left > n-5 || r.Left < 1 {
		t.Fatal("invalid restored reload", r.runRecord)
	}
	steps(w, r.Left-1)
	w.Command(p.ID, remove)
	if p.magazine(0).Units != 41 {
		t.Fatal("unloaded a tick early")
	}
	steps(w, 1)
	w.Command(p.ID, remove)
	w.Command(p.ID, remove)
	if p.magazine(0).ID != 0 || p.Load[7881] != 41 || p.Load[7876] != 16 || p.Freight != p.holdSpace(p.Load) || len(p.Magazines) != 0 {
		t.Fatal("lost or duplicated on restart", p.Load, p.notices)
	}
}

func TestHeavyBeltRepeat(t *testing.T) {
	for _, stage := range []string{"run", "cease", "unlock", "protected", "leave"} {
		t.Run(stage, func(t *testing.T) {
			w, p, _ := systemHull(t, 157)
			armGun(t, w, p, 0, 7792, 7876, 1)
			supplyShip(t, p, 7876, 4)
			systemsAway(t, w, p, -60, 72)
			z := p.grid
			z.info.Security = 0
			q := systemsMate(t, w, p, "runner", 156, 14)
			targetDevice(t, w, p, &q.ship)
			cmd := launchDevice(p, 0)
			cmd.Charge, cmd.Target, cmd.Pulse, cmd.Mode = 7876, q.ID, 2, suspect
			r := fireDevice(t, w, p, cmd)
			if r.risk != "" || !r.Repeat || p.magazine(0).ID != 0 || p.Load[7876] != 4 {
				t.Fatal("incorrect first round", r.runRecord)
			}
			length, key := r.Length, r.Key
			stop := cmd
			stop.Pulse, stop.RunID = 3, key
			switch stage {
			case "cease":
				w.Command(p.ID, stop)
			case "unlock":
				w.Command(p.ID, Command{Op: "unlock", Origin: p.sector + 1, Item: z.info.Orbit, Target: q.ID})
			case "protected":
				z.info.Security = .3
				q.Law, p.Law = justice{}, justice{}
				p.Safety = safetyPartial
			case "leave":
				q.ship.X += p.radioReach() + 1
			}
			steps(w, length)
			if stage != "run" {
				if p.Load[7876] != 4 || p.magazine(0).ID != 0 || p.systems != nil {
					t.Fatal("reloaded after stop", p.notices, p.magazine(0))
				}
				return
			}
			if p.systems == nil || p.Load[7876] != 0 || p.magazine(0).Units != 4 {
				t.Fatal("auto reload missing", p.notices)
			}
			r = &p.systems.slots[0]
			if !r.Reloading || !r.Repeat || r.Key <= key || r.Left != 50 {
				t.Fatal(r.runRecord)
			}
			w.Command(p.ID, stop)
			if !r.Repeat {
				t.Fatal("stale stop canceled later run")
			}
			steps(w, r.Left-1)
			if p.magazine(0).Units != 4 {
				t.Fatal("premature shot")
			}
			steps(w, 1)
			if p.magazine(0).Units != 3 || p.systems == nil || p.systems.slots[0].Reloading {
				t.Fatal("did not resume", p.notices)
			}
			stop.RunID = p.systems.slots[0].Key
			w.Command(p.ID, stop)
			steps(w, length+2)
			if p.magazine(0).Units != 3 || p.systems != nil || !p.validEquipment() {
				t.Fatal("lost a round after cease fire")
			}
		})
	}
}

func TestHeavyEjectionManifest(t *testing.T) {
	w, p, now := systemHull(t, 156)
	armGun(t, w, p, 0, 7766, 7896, 1)
	p.spendRound(0, product(7896), 0)
	armGun(t, w, p, 1, 7792, 7876, 14)
	supplyShip(t, p, 7876, 7)
	guns, kit := p.Magazines[p.Active], p.Equipment.Instruments[p.Active]
	if !strings.Contains(p.hullReady(p.Active), "弹仓") {
		t.Fatal("repackage custody")
	}
	systemsAway(t, w, p, -60, 72)
	*now += 20
	v := unpilot(t, w, p)
	key := v.Body.ID
	if len(p.Magazines) > 0 || v.Frame.Magazines != guns || v.Frame.Instruments != kit || p.Load[7876] != 0 {
		t.Fatal("chamber detached")
	}
	var report lossLog
	report.equipment(v.Frame, [4]int{})
	count := map[int]int{}
	for _, line := range report.Goods {
		if !line.valid() {
			t.Fatal("invalid wreck entry", line)
		}
		count[line.Item] += line.Count
		if line.Item == 7896 && line.Status != "lost" {
			t.Fatal("worn lens could be resold", line)
		}
	}
	if count[7896] != 1 || count[7876] != 14 || count[7766] != 1 || count[7792] != 1 {
		t.Fatal("manifest", count)
	}
	w = checkpointPress(t, w, now)
	p = w.registry[p.ID]
	v = p.grid.vacant[key]
	if v == nil || v.Frame.Magazines != guns {
		t.Fatal("abandoned weapon lost")
	}
	*now += 11
	w.Command(p.ID, enterOrder(p, v))
	if p.Active != 156 || p.Magazines[156] != guns || p.Equipment.Instruments[156] != kit || p.Load[7876] != 7 || len(p.grid.vacant) != 0 || !p.validEquipment() {
		t.Fatal("reboard custody", p.notices)
	}
}

func TestHeavyPrivateFittingPlan(t *testing.T) {
	w, p, _ := systemHull(t, 156)
	armGun(t, w, p, 0, 7766, 7884, 1)
	armGun(t, w, p, 1, 7792, 7876, 40)
	got := p.fittedBatteries()
	if got == nil || got.Hull != 156 || got.Capacity != p.cell(0) || got.Recharge != p.cell(1) || len(got.Banks) != 2 {
		t.Fatal("missing projection", got)
	}
	for i, b := range got.Banks {
		unit := p.systemAt(i)
		g := p.heavyProfile(unit, product(p.magazine(i).ID), 0)
		if b.Slot != i || b.Unit != unit.ID || b.Charge != p.magazine(i).ID || b.Steps != g.Steps || b.Draw != g.Draw || b.Reach != g.Reach || b.Volley != g.total() {
			t.Fatal("inconsistent bank", b)
		}
	}
	w.Command(p.ID, gunFeed(p, 1, 0))
	if now := p.fittedBatteries(); len(now.Banks) != 1 || now.Banks[0].Unit != 7766 || len(got.Banks) != 2 {
		t.Fatal("empty battery counted")
	}
	doDeck(t, w, p, 7766, workRequest{Page: "survey", Action: "rackOff", Slot: 0})
	if now := p.fittedBatteries(); now != nil && len(now.Banks) > 0 {
		t.Fatal("offline gun counted")
	}
	if !p.validEquipment() || p.magazine(0).Units != 1 {
		t.Fatal("offline lens invalid")
	}
}
