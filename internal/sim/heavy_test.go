package sim

import (
	"encoding/json"
	"fmt"
	"math"
	"slices"
	"testing"
)

func gunFeed(p *pilot, slot, charge int) Command {
	old := p.magazine(slot)
	mode := "load"
	if charge == 0 {
		mode = "unload"
	}
	return Command{Op: "gunFeed", Mode: mode, Origin: p.sector + 1, Item: p.grid.info.Orbit, Value: p.Active, Slot: slot, Charge: charge, Ref: p.Equipment.Order, Pulse: old.ID, Price: old.Units, RunID: int64(old.Wear)}
}
func armGun(t *testing.T, w *World, p *pilot, slot, id, charge, count int) {
	t.Helper()
	mountSystem(t, w, p, slot, id)
	supplyShip(t, p, charge, count)
	cmd := gunFeed(p, slot, charge)
	have := p.Load[charge]
	w.Command(p.ID, cmd)
	q := p.magazine(slot)
	if q.ID != charge || q.Units != min(have, roundsIn(product(id), product(charge))) || q.Units+p.Load[charge] != have {
		t.Fatal("load", id, charge, q, p.notices)
	}
}
func TestHeavyGunsCatalogue(t *testing.T) {
	_, p, _ := systemHull(t, 156)
	var legal, combos int
	seen := map[int]bool{}
	for id := 7766; id <= 7857; id++ {
		a := product(id)
		if !heavyBattery(a) || a.n("rack") != 1 || a.Art != id || a.n("training") < 230 || len(a.Flight.Ships) == 0 {
			t.Fatal(a)
		}
		for h := range hullCount {
			v := fittedShip{Hull: h}
			devices := meterRack{0: id}
			use, why := v.inspectSlots(p.Ranks, p.mind, p, devices)
			if allowed := slices.Contains(a.Flight.Ships, h); (why == "") != allowed {
				t.Errorf("gun %d hull %d allowed %t %s", id, h, allowed, why)
			} else if allowed {
				legal++
				if use.Turrets+use.Launchers != 1 || use.UsedPG < 1 || use.UsedCPU < 1 || (a.n("mount") == 1) != (use.Turrets == 1) {
					t.Fatal("mount", id, h, use)
				}
			}
		}
		p.Active = a.Flight.Ships[0]
		for n := 7858; n <= 8042; n++ {
			b := product(n)
			if b.Branch != "xlStock" || b.Art != n {
				t.Fatal(n)
			}
			ok := chargeMatches(a, b)
			if !ok && roundsIn(a, b) != 0 {
				t.Fatal("capacity", id, n)
			}
			if !ok {
				continue
			}
			combos++
			seen[n] = true
			v := p.heavyProfile(a, b, 0)
			if v.Steps < 1 || v.Reach <= 0 || v.total() <= 0 || v.Capacity < 1 || v.Capacity*b.Volume > a.n("magazine") ||
				a.Branch == "xlGun" && v.Tracking <= 0 || a.Branch == "xlRack" && (v.Blast <= 0 || v.Expansion <= 0 || v.Exponent <= 0 || v.Velocity <= 0 || v.Duration <= 0) {
				t.Fatalf("ratings %d %d %+v", id, n, v)
			}
		}
	}
	if len(seen) != 185 || combos == 0 || legal == 0 {
		t.Fatal("coverage", len(seen), combos, legal)
	}
	t.Logf("92 batteries × %d hulls (%d accepted), 92 × 185 charges (%d accepted)", hullCount, legal, combos)
}
func TestHeavyGunsFitting(t *testing.T) {
	w, p, _ := systemHull(t, 156)
	armGun(t, w, p, 0, 7766, 7884, 3)
	armGun(t, w, p, 1, 7823, 7868, 41)
	armGun(t, w, p, 2, 7808, 7876, 138)
	if !p.validEquipment() {
		t.Fatal("invalid after fit")
	}
	denyDeck(t, w, p, 7792, workRequest{Page: "survey", Action: "rackMount", Mode: "buy", Slot: 3})
	denyDeck(t, w, p, 7766, workRequest{Page: "survey", Action: "rackLeave", Slot: 0})
	hf := p.magazine(0)
	if hf.Units != 1 || p.Load[7884] != 2 {
		t.Fatal("crystals", hf)
	}
	for _, i := range []int{0, 1, 2} {
		q := p.magazine(i)
		old := p.Load[q.ID]
		cmd := gunFeed(p, i, 0)
		w.Command(p.ID, cmd)
		w.Command(p.ID, cmd)
		if p.magazine(i).ID != 0 || p.Load[q.ID] != old+q.Units {
			t.Fatal("unloaded twice", i, p.notices)
		}
	}
	if len(p.Magazines) != 0 || !p.validEquipment() {
		t.Fatal("empty deck")
	}
}
func TestHeavyGunsCharges(t *testing.T) {
	w, p, _ := systemHull(t, 156)
	armGun(t, w, p, 0, 7766, 7884, 2)
	supplyShip(t, p, 7868, 2)
	w.Command(p.ID, gunFeed(p, 0, 7868))
	if p.magazine(0).ID != 7884 || p.Load[7868] != 2 {
		t.Fatal("mixed charges")
	}
	p.spendRound(0, product(7884), 0)
	if p.magazine(0).Wear != 0 {
		t.Fatal("base crystal wore out")
	}
	supplyShip(t, p, 7896, 1)
	w.Command(p.ID, gunFeed(p, 0, 7896))
	if p.magazine(0).ID != 7896 || p.Load[7884] != 2 {
		t.Fatal("swap", p.notices)
	}
	before := p.Magazines
	p.spendRound(0, product(7896), 0)
	if p.magazine(0).Wear != 250 || before[p.Active][0].Wear != 0 {
		t.Fatal("crystal COW")
	}
	cmd := gunFeed(p, 0, 0)
	w.Command(p.ID, cmd)
	if p.magazine(0).ID == 0 || p.Load[7896] != 0 {
		t.Fatal("worn crystal sale")
	}
	w = deckReload(t, w)
	p = w.registry[p.ID]
	if p.magazine(0).Wear != 250 {
		t.Fatal("wear not saved")
	}
	cmd.Mode = "discard"
	w.Command(p.ID, cmd)
	if p.magazine(0).ID != 0 || p.Load[7896] != 0 {
		t.Fatal("discard", p.notices)
	}
}
func TestHeavyGunsProjection(t *testing.T) {
	v := gunSolution{Tracking: 1, Reach: 8000, Falloff: 5000}
	if v.hit(0, 400, 8000) != 1 || v.hit(0, 400, 13000) != .5 || v.hit(.01, 400, 13000) != .25 {
		t.Fatal("tracking or falloff")
	}
	if gunRoll(.005, .006) != 0 || gunRoll(.50, .49) != .98 || gunRoll(.5, .5) != 0 || gunRoll(.5, .009) != 3 {
		t.Fatal("draw")
	}
	v.Blast, v.Expansion, v.Exponent = 400, 80, 1
	if v.yieldAt(400, 0) != 1 || v.yieldAt(80, 0) != .2 || v.yieldAt(80, 160) != .1 {
		t.Fatal("missile application")
	}
	_, p, _ := systemHull(t, 156)
	laser := p.heavyProfile(product(7766), product(7884), 0)
	p.Active = 192
	titan := p.heavyProfile(product(7766), product(7884), 0)
	if math.Abs(titan.total()/laser.total()-8) > .00001 || laser.Draw < 1 || laser.Tracking <= 0 {
		t.Fatal("hull bonus", laser, titan)
	}
	p.Active = 165
	fresh := p.heavyProfile(product(7838), product(8038), 0)
	hot := p.heavyProfile(product(7838), product(8038), 70)
	if hot.Ramp != 1.5 || math.Abs(hot.total()/fresh.total()-2.5) > .00001 {
		t.Fatal("ramp cap")
	}
}
func TestHeavyGunsCombat(t *testing.T) {
	cases := [][3]int{{156, 7766, 7884}, {157, 7792, 7876}, {158, 7815, 7868}, {159, 7841, 7892}, {159, 7847, 8006}, {159, 7853, 7858}, {165, 7838, 8038}}
	for _, row := range cases {
		h, gun, ammo := row[0], row[1], row[2]
		t.Run(fmt.Sprint(gun), func(t *testing.T) {
			w, p, _ := systemHull(t, h)
			armGun(t, w, p, 0, gun, ammo, 3)
			systemsAway(t, w, p, -60, 72)
			p.grid.info.Security = 0
			q := systemsMate(t, w, p, "defender", 156, 12)
			cmd := launchDevice(p, 0)
			cmd.Target = q.ID
			cmd.Charge = ammo
			w.Command(p.ID, cmd)
			if p.systems != nil || p.Energy != 100 || p.magazine(0).ID == 0 {
				t.Fatal("unlocked")
			}
			targetDevice(t, w, p, &q.ship)
			d := systemsBoard{}
			if json.Unmarshal(w.Command(p.ID, Command{Op: "systemReadings", Target: q.ID}), &d) != nil || len(d.Slots) != 1 || d.Slots[0].Gun == nil {
				t.Fatal("readings")
			}
			value := d.Slots[0].Gun
			if !d.Locked || value.ID != ammo || value.Target == nil || value.Target.Chance != 1 {
				t.Fatalf("projection %#v %+v", value, value.Target)
			}
			shield := q.Shield
			r := fireDevice(t, w, p, cmd)
			if r.Length != value.Steps || p.magazine(0).Units != map[bool]int{true: 1, false: 2}[gun == 7766] {
				t.Fatal("cost", r, p.magazine(0))
			}
			if product(gun).Branch == "xlRack" {
				if q.Shield != shield || p.Combat.Queued != 1 || len(p.grid.signalsInFlight()) != 1 {
					t.Fatal("instant rocket")
				}
				w.Command(p.ID, Command{Op: "unlock", Origin: p.sector + 1, Item: p.grid.info.Orbit, Target: q.ID})
				steps(w, systemSteps(int(math.Ceil(value.Duration*1000)))+1)
				if p.Combat.Queued != 0 {
					t.Fatal("orphan")
				}
			}
			if q.Shield >= shield {
				t.Fatal("no damage", shield, q.Shield, p.notices)
			}
		})
	}
}
func TestHeavyGunsLaw(t *testing.T) {
	w, p, _ := systemHull(t, 156)
	armGun(t, w, p, 0, 7823, 7868, 20)
	systemsAway(t, w, p, -60, 72)
	p.grid.info.Security = .3
	q := systemsMate(t, w, p, "peaceful", 156, 12)
	targetDevice(t, w, p, &q.ship)
	c := launchDevice(p, 0)
	c.Target = q.ID
	c.Charge = 7868
	c.Mode = suspect
	w.Command(p.ID, c)
	p.Safety = safetyPartial
	c.Mode = ""
	w.Command(p.ID, c)
	if p.magazine(0).Units != 20 || p.Energy != 100 || q.Shield != q.MaxShield {
		t.Fatal("unauthorized")
	}
	c.Mode = suspect
	fireDevice(t, w, p, c)
	if p.Law.Suspect == 0 || p.magazine(0).Units != 19 || q.Shield >= q.MaxShield {
		t.Fatal("authorization", p.notices)
	}
	bad := p.Magazines[p.Active]
	bad[0].Units = 1 << 30
	if bad.valid(p.Equipment.Instruments[p.Active]) {
		t.Fatal("overload validated")
	}
}
