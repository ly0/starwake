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
	for i := range 2 {
		if err := w.JoinClient(c.IDs[i], c.Names[i], 0, c.Data[i], "s3", 172); err != nil {
			t.Fatal(err)
		}
	}
	steps(w, 8)
	p, d := w.registry[c.IDs[0]], w.registry[c.IDs[1]]
	z := p.grid
	e := z.objects[postID(c.Stops[0].Fort)]
	if p.Active != 199 || p.systemAt(0) != product(7651) || p.Load[7115] != 100000 || p.Docked || p.sheltered() || p.Fire != "" || p.systems != nil || !d.Docked || d.Citadel != c.Stops[0].Fort || d.grid != z || p.guild() == d.guild() || p.guild() == 0 || d.guild() == 0 || z.info.Security != 0 || e == nil || e.Variant != 5340 || e.HP != 68400 || e.Shield != 0 || p.contactFor(e.ID) != nil || !w.hub.Yards[c.Stops[1].Fort].xlCitadel() {
		t.Fatalf("invalid deployment ship %d fuel %v sheltered %v grid %v corp %d %d deck %d target %+v", p.Active, p.Load, p.sheltered(), z.info, p.guild(), d.guild(), d.Citadel, e)
	}
	return w, p, d, e
}

func daystarRead(t *testing.T, w *World, p *pilot, id string) systemReadout {
	t.Helper()
	var board systemsBoard
	if err := json.Unmarshal(w.Command(p.ID, Command{Op: "systemReadings", Target: id}), &board); err != nil || len(board.Slots) != 1 || board.Target != id {
		t.Fatal("projector reading", board, err)
	}
	return board.Slots[0]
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
	if u := daystarRead(t, w, p, e.ID); u.Siege == nil || u.Siege.Layer != "护盾" || u.Siege.Left != e.Shield {
		t.Fatal("stale firing review after repairs", u.Siege)
	}
	shot := launchDevice(p, 0)
	shot.Target = e.ID
	r := fireDevice(t, w, p, shot)
	steps(w, r.Delay+1)
	if p.Combat.Last != 75000 || e.Shield != x.hullLayers()[0]-75000 || e.HP != e.MaxHP || w.hub.Yards[d.Citadel] == nil {
		t.Fatal("a single shot must not destroy a repaired XL citadel")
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
	shot := launchDevice(p, 0)
	shot.Target = e.ID
	w.Command(p.ID, shot)
	if p.systems != nil || p.Load[7115] != 100000 || e.HP != 68400 || z.objects[e.ID] != e {
		t.Fatal("unauthorized damage", p.notices)
	}
	if u := daystarRead(t, w, p, e.ID); u.Siege == nil || u.Siege.Left != 0 || u.Siege.Layer != "" || u.Siege.Rate != 75000 {
		t.Fatal("unlocked preview", u)
	}
	targetDevice(t, w, p, e)
	if u := daystarRead(t, w, p, e.ID); u.Block != "" || u.Siege == nil || u.Siege.Left != 68400 || u.Siege.Layer != "结构" || !strings.Contains(u.Siege.Banner, "暮湾守备军") {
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
	r := fireDevice(t, w, p, shot)
	if r.siege == nil || r.Delay != systemSteps(12000) || !p.anchored() || p.Energy >= power || p.Load[7115] != 50000 || !strings.Contains(strings.Join(d.notices, ""), "驻港火控预警") {
		t.Fatal("charge or warning", r, p.Energy, p.Load, d.notices)
	}
	w.Command(p.ID, shot)
	fields, _ := z.activeFields()
	if len(fields) != 1 || fields[0].Mark != e.ID || fields[0].Sender != p.ID || p.Load[7115] != 50000 {
		t.Fatal("public warning or duplicate debit", fields)
	}
	w.Command(d.ID, wallBid(t, w, d, "once", 0, p.ID))
	if len(z.wallFlights) == 0 {
		t.Fatal("no defensive missile", d.notices)
	}
	steps(w, r.Delay-1)
	if z.objects[e.ID] != e || e.HP != 68400 {
		t.Fatal("early destruction")
	}
	w.Tick(nil)
	var burst, paid, loss int
	for _, v := range z.effects {
		if v.Source != p.ID {
			continue
		}
		if v.Burst != nil && v.Burst.Mark == e.ID && v.Burst.Key == r.Key {
			burst++
		}
		if v.Victim == e.ID && v.Effect == "nova" && v.Parts[2] == 68400 && v.Amount == 68400 {
			paid++
		}
		if v.Victim == e.ID && v.Effect == "shatter" {
			loss++
		}
	}
	if burst != 1 || paid != 1 || loss != 1 || p.Combat.Last != 68400 || !r.Cold || z.objects[e.ID] != nil || z.posts[post] != nil || z.fireDecks[post] != nil || w.hub.Yards[post] != nil || len(w.hub.Safety) == 0 || w.hub.Yards[c.Stops[1].Fort] == nil {
		t.Fatalf("release %d/%d/%d last %d lots %d %v %+v", burst, paid, loss, p.Combat.Last, len(w.hub.Safety), p.notices, z.effects)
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
	if fresh.hub.Yards[post] != nil || fresh.registry[p.ID].Load[7115] != 50000 || len(fresh.hub.Safety) != len(w.hub.Safety) {
		t.Fatal("destruction or fuel not persisted")
	}
}

// An ordinary world with no school flags, a full-strength second XL model,
// and each of the four real projector fits. Civil time is fixed so another
// pilot can exhaust a precise share of the same one-second damage budget.
func TestDaystarOrdinaryGrid(t *testing.T) {
	for _, unit := range []int{7648, 7649, 7650, 7651} {
		a := product(unit)
		t.Run(a.Name, func(t *testing.T) {
			w, p, now := systemHull(t, a.Flight.Ships[0])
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
			z.info.Security = .6
			w.Command(p.ID, shot)
			if p.systems != nil || daystarRead(t, w, p, e.ID).Block == "" {
				t.Fatal("high security")
			}
			z.info.Security = 0
			if unit == 7651 {
				z.info.Security = .3
				w.Command(p.ID, shot)
				shot.Mode = suspect
				w.Command(p.ID, shot)
				if p.systems != nil || p.isotopes() != units {
					t.Fatal("safety")
				}
				p.Safety = safetyPartial
			}
			r := fireDevice(t, w, p, shot)
			steps(w, r.Delay-1)
			share := map[int]int{7648: 24000, 7650: 75000}[unit]
			if share != 0 {
				z.damagePost(nil, e, share, &d.ship, "pulse")
			}
			steps(w, 1)
			after := w.hub.Yards[x.ID]
			want := map[int]int{7648: 51000, 7649: 1320, 7650: 0, 7651: 75000}[unit]
			if p.Combat.Last != want || after.Wounds[0] != x.Wounds[0]+share+want || after.Wounds[1] != 0 || after.Applied > 75000 || after.Recover <= *now || e.HP != e.MaxHP || p.isotopes() != 0 {
				t.Fatalf("wrong application %d/%d damage=%v", p.Combat.Last, want, after.Wounds)
			}
			if (after.Reinforced > *now) != (unit == 7649) || (p.Law.Suspect > *now) != (unit == 7651) {
				t.Fatal("timers", after.Reinforced, p.Law.Suspect)
			}
			var layer, burst int
			for _, fx := range z.effects {
				if fx.Source != p.ID {
					continue
				}
				if fx.Burst != nil && fx.Burst.Weapon == unit {
					burst++
				}
				if fx.Victim == e.ID && fx.Parts[0] == want && fx.Amount == want && (want > 0 && fx.Effect == "nova" || want == 0 && fx.Effect == "limit") {
					layer++
				}
				if fx.Effect == "shatter" {
					t.Fatal("phantom destruction")
				}
			}
			if layer != 1 || burst != 1 {
				t.Fatal("wrong hit or release count", layer, burst)
			}
		})
	}
}

func TestDaystarInterlocks(t *testing.T) {
	c, err := NewRehearsal("titan")
	if err != nil {
		t.Fatal(err)
	}
	w, p, d, e := titanGrid(t, c)
	targetDevice(t, w, p, e)
	z, h := p.grid, &w.hub
	shot := launchDevice(p, 0)
	shot.Target = e.ID
	reject := func(reason string) {
		t.Helper()
		v := daystarRead(t, w, p, e.ID)
		w.Command(p.ID, shot)
		if v.Block == "" || v.Siege != nil || p.systems != nil || p.Load[7115] != 100000 || p.Energy != 100 {
			t.Fatal(reason, v, p.notices)
		}
	}
	a, b := h.Network.member(p.ID), h.Network.member(d.ID)
	a.Alliance, b.Alliance = 8, 8
	reject("alliance")
	a.Alliance, b.Alliance = 0, 0
	real := h.Yards[d.Citadel]
	for _, change := range []string{"self", "roster", "warming", "immune", "retired", "works", "medium", "foreign grid", "moved", "missing"} {
		x := real.clone()
		h.Yards[x.ID] = x
		switch change {
		case "self":
			x.Owner = p.ID
			e.Principal = p.ID
		case "roster":
			x.Corporation = p.guild()
		case "warming":
			x.Ready = w.now() + 5
		case "immune":
			x.Reinforced = w.now() + 4
		case "retired":
			x.Retirement = w.now() - 1
		case "works":
			x.Item = 5343
			e.Variant = x.Item
		case "medium":
			x.Item = 5332
			e.Variant = x.Item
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

func TestDaystarInterrupted(t *testing.T) {
	c, err := NewRehearsal("titan")
	if err != nil {
		t.Fatal(err)
	}
	for _, how := range []string{"lock", "range", "reinforce", "alliance", "new owner", "replacement", "consent", "checkpoint"} {
		t.Run(how, func(t *testing.T) {
			w, p, d, e := titanGrid(t, c)
			z, h := p.grid, &w.hub
			targetDevice(t, w, p, e)
			shot := launchDevice(p, 0)
			shot.Target = e.ID
			if how == "consent" {
				z.info.Security = .3
				shot.Mode = suspect
				p.Safety = safetyPartial
			}
			r := fireDevice(t, w, p, shot)
			steps(w, 2)
			prior := h.Yards[d.Citadel]
			left := r.Delay
			switch how {
			case "lock":
				w.Command(p.ID, Command{Op: "unlock", Target: e.ID, Origin: p.sector + 1, Item: z.info.Orbit})
				w.Tick(nil)
				targetDevice(t, w, p, e)
				if !r.Cold {
					t.Fatal("charge resumed")
				}
			case "range":
				p.ship.X += p.radioReach() + e.rim()*2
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
			case "consent":
				p.Safety = safetyFull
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
				if p.systems == nil {
					t.Fatal("lost cooldown")
				}
				r = &p.systems.slots[0]
			}
			for range left + 2 {
				w.Tick(nil)
				for _, v := range z.effects {
					if v.Burst != nil || v.Effect == "shatter" || v.Source == p.ID && v.Effect == "nova" {
						t.Fatal("phantom impact", v)
					}
				}
			}
			if fields, _ := z.activeFields(); !r.Cold || len(fields) > 0 || h.Yards[prior.ID] == nil || h.Yards[prior.ID].Wounds != prior.Wounds || p.Load[7115] != 50000 || p.Law.Suspect != 0 || p.systems.exhaust == 0 {
				t.Fatal("damage or refund", r, p.Load, p.notices)
			}
		})
	}
}
