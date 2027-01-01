package sim

import (
	"encoding/json"
	"strings"
	"testing"
)

func titanGrid(t *testing.T, c Rehearsal) (*World, *pilot, *pilot, *Entity) {
	t.Helper()
	w := New()
	names := map[string]string{}
	for i, id := range c.IDs {
		names[id] = c.Names[i]
	}
	if err := w.Restore(c.Ledger, names); err != nil {
		t.Fatal(err)
	}
	// Isolate the final three hits for cap, recovery and loot tests. The
	// playable exercise starts much earlier with two deployed wings.
	w.hub.SiegeSchool = nil
	x := w.hub.Yards[c.Stops[0].Fort].clone()
	x.Wounds[2] = x.hullLayers()[2] - 68400
	w.hub.publishYard(x)
	for i := range 2 {
		if err := w.JoinClient(c.IDs[i], c.Names[i], 0, c.Data[i], "s3", 172); err != nil {
			t.Fatal(err)
		}
	}
	steps(w, 8)
	p, d := w.registry[c.IDs[0]], w.registry[c.IDs[1]]
	z := p.grid
	e := z.objects[postID(c.Stops[0].Fort)]
	if p.Active != 199 || p.systemAt(0) != product(7847) || p.systemAt(3) != product(7651) || p.Load[7115] != 50000 || p.Docked || p.sheltered() || p.Fire != "" || p.systems != nil || !d.Docked || d.Citadel != c.Stops[0].Fort || d.grid != z || p.guild() == d.guild() || p.guild() == 0 || d.guild() == 0 || z.info.Security != 0 || e == nil || e.Variant != 5340 || e.HP != 68400 || e.Shield != 0 || p.contactFor(e.ID) != nil || !w.hub.Yards[c.Stops[1].Fort].xlCitadel() {
		t.Fatalf("invalid deployment ship %d fuel %v sheltered %v grid %v corp %d %d deck %d target %+v", p.Active, p.Load, p.sheltered(), z.info, p.guild(), d.guild(), d.Citadel, e)
	}
	return w, p, d, e
}

func titanSolution(t *testing.T, w *World, p *pilot, id string) systemReadout {
	t.Helper()
	var board systemsBoard
	if err := json.Unmarshal(w.Command(p.ID, Command{Op: "systemReadings", Target: id}), &board); err != nil || len(board.Slots) != 4 || board.Target != id {
		t.Fatal("missile readings", board, err)
	}
	if board.Slots[3].Block != daystarTargets || board.Slots[3].Siege != nil {
		t.Fatal("projector recognized a structure", board.Slots[3])
	}
	return board.Slots[0]
}

func titanRound(p *pilot, slot int, e *Entity) Command {
	c := launchDevice(p, slot)
	c.Target, c.Charge = e.ID, 8006
	return c
}

func titanVolley(t *testing.T, w *World, p *pilot, e *Entity) int {
	t.Helper()
	read := titanSolution(t, w, p, e.ID)
	if read.Gun == nil || read.Gun.Target == nil || read.Gun.Target.Time <= 0 {
		t.Fatal("no predicted impact")
	}
	for slot := range 3 {
		fireDevice(t, w, p, titanRound(p, slot, e))
		if p.magazine(slot).Units != siegeRounds-1 {
			t.Fatal("wrong magazine debit", slot)
		}
	}
	return int(read.Gun.Target.Time/flightStep + .5)
}
func TestTitanSiegeRecovery(t *testing.T) {
	c, err := NewRehearsal("titan")
	if err != nil {
		t.Fatal(err)
	}
	w, p, d, e := titanGrid(t, c)
	x := w.hub.Yards[d.Citadel]
	until := x.Recover
	now := w.now()
	if until-now > 900 || until-now < 800 {
		t.Fatalf("repair deadline not inherited from previous salvo: %d", until-now)
	}
	w.now = func() int64 { return now }
	now = until - 1
	steps(w, 15)
	if e.HP != 68400 || e.Shield != 0 {
		t.Fatal("defender repaired too early")
	}
	now = until
	steps(w, 15)
	if e.HP != e.MaxHP || e.Shield != x.hullLayers()[0] {
		t.Fatal("repair window did not close")
	}
	targetDevice(t, w, p, e)
	if u := titanSolution(t, w, p, e.ID); u.Siege == nil || u.Siege.Layer != "护盾" || u.Siege.Left != e.Shield {
		t.Fatal("stale firing review after repairs", u.Siege)
	}
	steps(w, titanVolley(t, w, p, e))
	if p.Combat.Last != 22859 || e.Shield != x.hullLayers()[0]-3*22859 || e.HP != e.MaxHP || w.hub.Yards[d.Citadel] == nil {
		t.Fatal("a volley must not destroy a repaired XL citadel")
	}
}
func TestTitanSiege(t *testing.T) {
	c, err := NewRehearsal("titan")
	if err != nil {
		t.Fatal(err)
	}
	w, p, d, e := titanGrid(t, c)
	z := p.grid
	post := d.Citadel
	// More than the whole observatory sequence: a clock is not a kill.
	steps(w, systemSteps(140000))
	shot := titanRound(p, 0, e)
	w.Command(p.ID, shot)
	if p.systems != nil || p.Load[7115] != 50000 || e.HP != 68400 || z.objects[e.ID] != e {
		t.Fatal("unauthorized damage", p.notices)
	}
	if u := titanSolution(t, w, p, e.ID); u.Siege == nil || u.Siege.Left != 0 || u.Siege.Layer != "" || u.Siege.Rate != 75000 {
		t.Fatal("unlocked preview", u)
	}
	targetDevice(t, w, p, e)
	if u := titanSolution(t, w, p, e.ID); u.Block != "" || u.Siege == nil || u.Siege.Left != 68400 || u.Siege.Layer != "结构" || !strings.Contains(u.Siege.Banner, "暮湾守备军") {
		t.Fatal("lock", u)
	}
	w.Command(d.ID, deckWatch(d))
	w.Command(d.ID, wallBid(t, w, d, "lock", -1, p.ID))
	track := z.fireDecks[post].contact(p.ID)
	if track == nil {
		t.Fatal("defender cannot lock", d.notices)
	}
	steps(w, track.Left+1)
	d.notices = nil
	power := p.Energy
	wait := titanVolley(t, w, p, e)
	if p.anchored() || p.Energy != power || p.Load[7115] != 50000 || !strings.Contains(strings.Join(d.notices, ""), "驻港火控预警") {
		t.Fatal("missile salvo affected engines or isotope supply", p.notices, d.notices)
	}
	w.Command(p.ID, shot)
	if len(z.signalsInFlight()) != 3 || p.magazine(0).Units != siegeRounds-1 || p.Combat.Queued != 3 {
		t.Fatal("duplicate or missing rocket")
	}
	w.Command(d.ID, wallBid(t, w, d, "once", 0, p.ID))
	if len(z.wallFlights) == 0 {
		t.Fatal("no defensive missile", d.notices)
	}
	// Unlocking can stop another shot but cannot recall a missile.
	w.Command(p.ID, Command{Op: "unlock", Origin: p.sector + 1, Item: z.info.Orbit, Target: e.ID})
	steps(w, wait-1)
	if z.objects[e.ID] != e || e.HP != 68400 {
		t.Fatal("early destruction")
	}
	w.Tick(nil)
	var paid, loss, hits int
	for _, v := range z.effects {
		if v.Source != p.ID {
			continue
		}
		if v.Burst != nil {
			t.Fatal("unexpected superweapon")
		}
		if v.Victim == e.ID && v.Effect == "tide" && v.Parts[2] == v.Amount {
			paid += v.Amount
			hits++
		}
		if v.Victim == e.ID && v.Effect == "shatter" {
			loss++
		}
	}
	if paid != 68400 || hits != 3 || loss != 1 || p.Combat.Last != 22682 || p.Combat.Queued != 0 || z.objects[e.ID] != nil || z.posts[post] != nil || z.fireDecks[post] != nil || w.hub.Yards[post] != nil || len(w.hub.Safety) == 0 || w.hub.Yards[c.Stops[1].Fort] == nil {
		t.Fatalf("release %d/%d/%d last %d lots %d %v %+v", hits, paid, loss, p.Combat.Last, len(w.hub.Safety), p.notices, z.effects)
	}
	steps(w, 8)
	if p.contactFor(e.ID) != nil || d.Citadel != 0 {
		t.Fatal("stale lock or berth")
	}
	data, book := w.Checkpoint()
	fresh := New()
	if err := fresh.Restore(book, map[string]string{c.IDs[0]: c.Names[0], c.IDs[1]: c.Names[1], c.IDs[2]: c.Names[2]}); err != nil {
		t.Fatal(err)
	}
	for i := range 2 {
		if err := fresh.JoinClient(c.IDs[i], c.Names[i], 0, data[c.IDs[i]], "s3", 172); err != nil {
			t.Fatal(err)
		}
	}
	steps(fresh, 10)
	if fresh.hub.Yards[post] != nil || fresh.registry[p.ID].Load[7115] != 50000 || fresh.registry[p.ID].magazine(2).Units != siegeRounds-1 || len(fresh.hub.Safety) != len(w.hub.Safety) {
		t.Fatal("destruction or fuel not persisted")
	}
}

// Even a stable lock and a permissive safety setting must not let a
// directional doomsday use either XL structure as a target.
func TestDaystarOrdinaryGrid(t *testing.T) {
	for _, unit := range []int{7648, 7649, 7650, 7651} {
		a := product(unit)
		t.Run(a.Name, func(t *testing.T) {
			w, p, _ := systemHull(t, a.Flight.Ships[0])
			mountSystem(t, w, p, 0, unit)
			fuel, units, _ := p.systemBill(a, 0)
			supplyShip(t, p, fuel, units)
			d := slotPilot(t, w, "founder", 1090, 0)
			g := found(t, w, d, "WALL")
			x := openHaven(t, w, d).clone()
			x.Corporation = g.ID
			if unit == 7649 {
				x.Wounds[0] = x.hullLayers()[0] - 1320
			}
			w.hub.publishYard(x)
			systemsAway(t, w, p, 36, 49)
			w.placeInRealm(p, mouth{x.Realm, x.Way}, x.plotCenter().add(axis3{x: x.rim() + 66}))
			z := p.grid
			steps(w, 8)
			e := z.objects[postID(x.ID)]
			if e == nil || p.sheltered() || e.Variant != 5334 || w.hub.SurveySchool {
				t.Fatal("missing live installation")
			}
			targetDevice(t, w, p, e)
			shot := launchDevice(p, 0)
			shot.Target = e.ID
			original := *e
			for _, security := range []float64{.6, .3, 0} {
				z.info.Security = security
				p.Safety = safetyOff
				if security == .3 {
					shot.Mode = suspect
				} else {
					shot.Mode = ""
				}
				var board systemsBoard
				if err := json.Unmarshal(w.Command(p.ID, Command{Op: "systemReadings", Target: e.ID}), &board); err != nil || len(board.Slots) != 1 || board.Slots[0].Block == "" || board.Slots[0].Siege != nil {
					t.Fatal("offered structure target", unit, board)
				}
				w.Command(p.ID, shot)
				if p.systems != nil || p.isotopes() != units || p.Energy != 100 || p.Law.Suspect > 0 || p.Law.Weapons > 0 || z.objects[e.ID] != e || e.HP != original.HP || e.Shield != original.Shield || w.hub.Yards[x.ID].Wounds != x.Wounds {
					t.Fatal("invalid fire charged, flagged or damaged", unit, security, p.notices)
				}
			}
			steps(w, a.windup()+1)
			for _, fx := range z.effects {
				if fx.Burst != nil || fx.Victim == e.ID {
					t.Fatal("discharge against structure", fx)
				}
			}
		})
	}
}

func TestTitanBatteryInterlocks(t *testing.T) {
	c, err := NewRehearsal("titan")
	if err != nil {
		t.Fatal(err)
	}
	w, p, d, e := titanGrid(t, c)
	targetDevice(t, w, p, e)
	z, h := p.grid, &w.hub
	shot := titanRound(p, 0, e)
	shot.Target = e.ID
	reject := func(reason string) {
		t.Helper()
		v := titanSolution(t, w, p, e.ID)
		w.Command(p.ID, shot)
		if v.Block == "" || v.Siege != nil || p.systems != nil || p.magazine(0).Units != siegeRounds || p.Load[7115] != 50000 || p.Energy != 100 {
			t.Fatal(reason, v, p.notices)
		}
	}
	a, b := h.Network.member(p.ID), h.Network.member(d.ID)
	a.Alliance, b.Alliance = 8, 8
	reject("alliance")
	a.Alliance, b.Alliance = 0, 0
	real := h.Yards[d.Citadel]
	for _, change := range []string{"self", "roster", "immune", "retired", "foreign grid", "moved", "missing"} {
		x := real.clone()
		h.Yards[x.ID] = x
		switch change {
		case "self":
			x.Owner = p.ID
			e.Principal = p.ID
		case "roster":
			x.Corporation = p.guild()
		case "immune":
			x.Reinforced = w.now() + 4
		case "retired":
			x.Retirement = w.now() - 1
		case "foreign grid":
			x.Realm = 1346
		case "moved":
			x.Pad[0]++
		case "missing":
			delete(h.Yards, x.ID)
		}
		reject(change)
		h.Yards[real.ID] = real
		z.syncPost(real, w.now())
	}
	standin := *e
	z.objects[e.ID] = &standin
	p.contactFor(e.ID).ref = &standin
	reject("reused actor id")
}

func TestTitanBatterySafety(t *testing.T) {
	c, err := NewRehearsal("titan")
	if err != nil {
		t.Fatal(err)
	}
	w, p, _, e := titanGrid(t, c)
	z := p.grid
	z.info.Security = .3
	targetDevice(t, w, p, e)
	shot := titanRound(p, 0, e)
	untouched := func() {
		t.Helper()
		w.Command(p.ID, shot)
		if p.magazine(0).Units != siegeRounds || p.systems != nil || p.Law.Suspect != 0 || p.Law.Weapons != 0 ||
			p.Load[7115] != 50000 || len(z.signalsInFlight()) != 0 || e.HP != 68400 {
			t.Fatal("unapproved shot changed ship, law or target", p.notices)
		}
	}
	p.Safety = safetyOff
	untouched() // safety alone does not grant consent
	p.Safety, shot.Mode = safetyFull, suspect
	untouched() // a stale confirmation cannot bypass safety
	p.Safety = safetyOff
	fireDevice(t, w, p, shot)
	if p.magazine(0).Units != siegeRounds-1 || p.Law.Suspect <= w.now() || p.Law.Weapons <= w.now() ||
		len(z.signalsInFlight()) != 1 || p.anchored() || p.Load[7115] != 50000 || e.HP != 68400 {
		t.Fatal("authorized conventional shot", p.notices, p.Law)
	}
	steps(w, 80)
	if e.HP != 68400-22859 {
		t.Fatal("low-security missile did not arrive", e.HP, p.notices)
	}
}

func TestTitanBatteryInFlight(t *testing.T) {
	c, err := NewRehearsal("titan")
	if err != nil {
		t.Fatal(err)
	}
	for _, how := range []string{"reinforce", "alliance", "new owner", "replacement", "checkpoint"} {
		t.Run(how, func(t *testing.T) {
			w, p, d, e := titanGrid(t, c)
			z, h := p.grid, &w.hub
			targetDevice(t, w, p, e)
			fireDevice(t, w, p, titanRound(p, 0, e))
			steps(w, 2)
			prior := h.Yards[d.Citadel]
			switch how {
			case "reinforce":
				x := prior.clone()
				x.Reinforced = w.now() + 3600
				h.publishYard(x)
			case "alliance":
				h.Network.member(p.ID).Alliance = 11
				h.Network.member(d.ID).Alliance = 11
			case "new owner":
				x := prior.clone()
				x.Corporation = h.Network.member(c.IDs[2]).ID
				h.publishYard(x)
			case "replacement":
				copy := *e
				z.objects[e.ID] = &copy
			case "checkpoint":
				data, ledger := w.Checkpoint()
				fresh := New()
				if err := fresh.Restore(ledger, map[string]string{p.ID: c.Names[0], d.ID: c.Names[1], c.IDs[2]: c.Names[2]}); err != nil {
					t.Fatal(err)
				}
				if err := fresh.JoinClient(p.ID, c.Names[0], 0, data[p.ID], "s3", 172); err != nil {
					t.Fatal(err)
				}
				w = fresh
				p = w.registry[p.ID]
				z = p.grid
				h = &w.hub

			}
			for range 100 {
				w.Tick(nil)
				for _, v := range z.effects {
					if v.Burst != nil || v.Effect == "shatter" || v.Source == p.ID && v.Amount > 0 {
						t.Fatal("phantom impact", v)
					}
				}
			}
			if fields, _ := z.activeFields(); len(fields) > 0 || h.Yards[prior.ID] == nil || h.Yards[prior.ID].Wounds != prior.Wounds || p.Load[7115] != 50000 || p.magazine(0).Units != siegeRounds-1 {
				t.Fatal("damage or refund", p.Load, p.notices)
			}
		})
	}
}
