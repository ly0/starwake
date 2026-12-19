package sim

import (
	"encoding/json"
	"fmt"
	"math"
	"slices"
	"testing"
)

func requestFleet(p *pilot, op string, party ...string) Command {
	return Command{Op: op, Origin: p.sector + 1, Item: p.grid.info.Orbit, Value: p.Active, Party: party}
}
func seeService(t *testing.T, w *World, p *pilot, party []string) fleetDesk {
	t.Helper()
	var d fleetDesk
	raw := w.Command(p.ID, requestFleet(p, "fleetServices", party...))
	if json.Unmarshal(raw, &d) != nil || d.System != p.sector || d.Type != "fleetServices" {
		t.Fatalf("service view %q %v", raw, p.notices)
	}
	return d
}
func TestShipSystemsVat(t *testing.T) {
	w, p, now := systemHull(t, 152)
	mountSystem(t, w, p, 0, 7636)
	supplyShip(t, p, 7688, 2)
	systemsAway(t, w, p, -30, 65)
	q := systemsMate(t, w, p, "clone", 8, 3)
	ids := []string{p.ID, q.ID}
	c := launchDevice(p, 0)
	c.Party = ids
	r := fireDevice(t, w, p, c)
	v := seeService(t, w, q, ids)
	if len(v.Options) != 1 || v.Options[0].Capacity != 6 || v.Options[0].Ready != 0 {
		t.Fatal(v)
	}
	u := requestFleet(q, "systemClone")
	u.Target = p.ID
	u.Mode = "install"
	u.RunID = r.Key
	w.Command(q.ID, u)
	if p.mobileSeat(q) != 0 {
		t.Fatal("unauthorized implant")
	}
	u.Party = ids
	w.Command(q.ID, u)
	active := p.mobileSeat(q)
	if active <= 0 || len(q.Institute.Clones) != 1 || !p.validVats() {
		t.Fatal(p.Vats, q.notices, p.notices)
	}
	w.Command(q.ID, u)
	if len(q.Institute.Clones) != 1 {
		t.Fatal("duplicated")
	}
	saved := p.copyCareer()
	w = deckReload(t, w)
	p = w.registry[p.ID]
	q = w.registry[q.ID]
	if p.mobileSeat(q) != active {
		t.Fatal("registration not saved")
	}
	if p.running("cloneLine") != nil {
		t.Fatal("service open while offline")
	}
	// The unopened half of a cycle stays cold until its real expiry.
	p.systems.slots[0].Left = 1
	steps(w, 1)
	c = launchDevice(p, 0)
	c.Party = ids
	r = fireDevice(t, w, p, c)
	q.grid.dock(q)
	w.Command(q.ID, leaveAt(q))
	if !q.inCapsule() {
		t.Fatal("departure", q.notices)
	}
	*now += capsuleTransferSeconds + 1
	v = seeService(t, w, q, ids)
	if len(v.Options) != 1 || v.Options[0].Ready != active {
		t.Fatal("guest receipt", v.Options)
	}
	u = requestFleet(q, "systemClone", ids...)
	u.Target = p.ID
	u.RunID = r.Key
	u.Mode = "transfer"
	u.Pulse = active
	w.Command(q.ID, u)
	if q.Docked || !q.inCapsule() || distance(&q.ship, &p.ship) > 3 || q.Institute.Cooldown <= *now || p.mobileSeat(q) != 0 || len(p.Vats) > 0 || len(saved.Vats) != 1 {
		t.Fatal("failed transfer", q.Docked, q.notices, p.notices, len(p.Vats), len(saved.Vats))
	}
	if q.Institute.Clones[0].Mobile != "" || q.Institute.Clones[0].Port != 1 {
		t.Fatal("clone was not left at home")
	}
	w = deckReload(t, w)
	if !w.registry[q.ID].inCapsule() {
		t.Fatal("invalid capsule after reload")
	}
}
func TestShipSystemsPresses(t *testing.T) {
	for _, k := range []int{7677, 7678, 7679, 7680, 7681, 7682, 7683, 7684, 7685, 7686, 7706, 7707} {
		t.Run(fmt.Sprint(k), func(t *testing.T) {
			a := product(k)
			hull := a.Flight.Ships[0]
			w, p, _ := systemHull(t, hull)
			core := map[int]int{150: 7625, 151: 7623, 152: 7627}[hull]
			mountSystem(t, w, p, 0, core)
			mountSystem(t, w, p, 1, k)
			fuel, units, _ := p.systemBill(product(core), 0)
			supplyShip(t, p, fuel, units)
			systemsAway(t, w, p, -90, 77)
			q := systemsMate(t, w, p, "miner", 144, 10)
			ids := []string{p.ID, q.ID}
			w.Command(p.ID, launchDevice(p, 1))
			if p.Energy != 100 || p.systems != nil {
				t.Fatal("press without core")
			}
			fireDevice(t, w, p, launchDevice(p, 0))
			r := fireDevice(t, w, p, launchDevice(p, 1))
			views := seeService(t, w, q, ids)
			if len(views.Options) != 1 || views.Options[0].Limit != a.n("reachM")*3/2 {
				t.Fatal(views.Options)
			}
			for _, item := range []int{ore, titanium, iridium, ice, upperAir, rainbowStone, lunarFeed, lunarFeed + 59} {
				name, result := pressRecipe(item)
				if name != a.Role {
					continue
				}
				const count = 27
				if !q.storeMined(item, count) {
					t.Fatal("mined", item)
				}
				c := requestFleet(q, "compress")
				c.Pulse = count
				c.RunID = r.Key
				c.Slot = 1
				c.Target = p.ID
				c.Charge = item
				c.Mode = "hold"
				prior := q.Decks[q.Active]
				w.Command(q.ID, c)
				if q.minedUnits(item) != count {
					t.Fatal("unauthorized")
				}
				c.Party = ids
				q.ship.X = p.ship.X + float64(a.n("reachM")*3/2)*.001 + p.ship.rim() + q.ship.rim() + .001
				w.Command(q.ID, c)
				if q.minedUnits(item) != count {
					t.Fatal("outside radius")
				}
				q.ship.X -= .002
				w.Command(q.ID, c)
				w.Command(q.ID, c)
				if q.minedUnits(result) != count || q.minedUnits(item) != 0 || prior == q.Decks[q.Active] || !q.validDecks() {
					t.Fatal("compressed", item, result, q.notices)
				}
				before := 1000
				if item >= articleStart {
					before = product(item).Volume
				}
				ratio := .01
				if item == ice || item == upperAir {
					ratio = .1
				}
				if math.Abs(float64(product(result).Volume)/float64(before)-ratio) > .001 {
					t.Fatalf("litres %d %d", item, product(result).Volume)
				}
			}
			if a.Role == "pressIce" {
				q.grid.dock(q)
				c := requestFleet(q, "compress", ids...)
				c.Mode = "hold"
				c.Charge = pressedGoods + ice
				c.Pulse = 27
				w.Command(q.ID, c)
				if q.minedUnits(ice) != 27 || q.minedUnits(pressedGoods+ice) != 0 {
					t.Fatal("package recovery", q.notices)
				}
			}
			deckReload(t, w)
		})
	}
}
func TestShipSystemsBridges(t *testing.T) {
	for _, test := range []struct {
		hull, item, passenger int
		lead                  bool
	}{
		{192, 7634, 8, false}, {152, 7635, 144, false}, {152, 7635, 144, true}, {172, 0, 12, true}, {186, 0, 12, true},
	} {
		t.Run(fmt.Sprintf("%d-%t", test.hull, test.lead), func(t *testing.T) {
			w, p, now := systemHull(t, test.hull)
			to := -1
			for i := 0; i < SectorCount; i++ {
				if i != p.sector && geo.Stars[i].Security < 0.5 && heliocentric(p.sector, i).length() < 5.8*lightYearKM {
					to = i
					break
				}
			}
			if to == -1 {
				t.Fatal("no reachable low security system")
			}
			b := slotPilot(t, w, "guide", to, 0)
			x := deployFlare(t, w, b, 5013)
			if test.item != 0 {
				mountSystem(t, w, p, 0, test.item)
			}
			if test.item == 7634 {
				supplyShip(t, p, 7689, 500)
			}
			salt := p.cell(12)
			supplyShip(t, p, salt, min(60000, saltCapacity(test.hull)))
			systemsAway(t, w, p, -45, 38)
			q := systemsMate(t, w, p, "rider", test.passenger, 1)
			other := systemsMate(t, w, p, "observer", test.passenger, 2)
			*now = x.Finish
			ids := []string{p.ID, q.ID, b.ID, other.ID}
			from := p.sector
			prior := p.isotopes()
			stages := seeService(t, w, p, ids)
			if len(stages.Destinations.Routes) == 0 || stages.Destinations.Routes[0].Reason != "" {
				t.Fatal("no route", from, stages.Destinations, p.notices)
			}
			if test.lead {
				if stages.Conduits[0].Ready != 0 {
					t.Fatal("no consent")
				}
				c := requestFleet(q, "commandJump", ids...)
				c.Target = p.ID
				c.Mode = "accept"
				w.Command(q.ID, c)
				stages = seeService(t, w, p, ids)
				offer := stages.Conduits[0]
				if offer.Ready != 1 || offer.Reason != "" || stages.Active[0] != q.ship.Name {
					t.Fatal(offer, q.notices, p.notices)
				}
				c.Mode = "cancel"
				w.Command(q.ID, c)
				if len(seeService(t, w, p, ids).Active) != 0 {
					t.Fatal("did not revoke")
				}
				c.Mode = "accept"
				w.Command(q.ID, c)
				commit := requestFleet(p, "commandJump", ids...)
				commit.Mode = "lead"
				commit.Ref = offer.Ref
				commit.Price = offer.Cost
				commit.Trade = offer.Route
				commit.Pulse = 1
				commit.Price++
				w.Command(p.ID, commit)
				if p.sector != from || p.isotopes() != prior {
					t.Fatal("invalid cost changed state")
				}
				commit.Price--
				// Replace a volunteer without changing mass, price or count.
				c.Mode = "cancel"
				w.Command(q.ID, c)
				c.Mode = "accept"
				w.Command(other.ID, c)
				if changed := seeService(t, w, p, ids).Conduits[0]; changed.Ready != 1 || changed.Ref == commit.Ref {
					t.Fatal("volunteer stamp", changed)
				}
				w.Command(p.ID, commit)
				if p.sector != from || other.sector != from || p.isotopes() != prior {
					t.Fatal("stale passenger list accepted")
				}
				c.Mode = "cancel"
				w.Command(other.ID, c)
				c.Mode = "accept"
				w.Command(q.ID, c)
				commit.Ref = seeService(t, w, p, ids).Conduits[0].Ref
				w.Command(p.ID, commit)
				if p.sector != x.Realm || p.isotopes() != prior-offer.Cost || q.sector != x.Realm {
					t.Fatal("failed conduit", q.notices, p.notices)
				}
			} else {
				c := launchDevice(p, 0)
				c.Trade = x.ID
				c.Party = ids
				r := fireDevice(t, w, p, c)
				options := seeService(t, w, q, ids).Options
				i := slices.IndexFunc(options, func(v fleetService) bool { return v.Unit == test.item })
				if i < 0 || options[i].Reason != "" {
					t.Fatal("no passage", options)
				}
				v := options[i]
				ride := requestFleet(q, "bridgeRide", ids...)
				ride.Target = p.ID
				ride.Slot = v.Slot
				ride.RunID = r.Key
				ride.Trade = x.ID
				ride.Price = v.Cost
				ride.Party = nil
				w.Command(q.ID, ride)
				ride.Party = ids
				q.ship.X = p.ship.X + p.ship.rim() + q.ship.rim() + 2.501
				w.Command(q.ID, ride)
				if q.sector != from || p.isotopes() != prior {
					t.Fatal("unauthorized passage")
				}
				q.ship.X -= .002
				w.Command(q.ID, ride)
				w.Command(q.ID, ride)
				if p.sector != from || p.isotopes() != prior-v.Cost || q.sector != x.Realm || !p.anchored() {
					t.Fatal("failed portal", q.notices, p.notices, p.isotopes(), prior, v.Cost)
				}
			}
			if other.sector != from || q.Engine.Cool <= *now || q.Engine.Fatigue < q.Engine.Cool || q.Engine.Grace <= *now {
				t.Fatal("handover", q.Engine.Cool, q.Engine.Grace)
			}
			w = deckReload(t, w)
			if w.registry[q.ID].sector != x.Realm || w.registry[other.ID].sector != from {
				t.Fatal("reload")
			}
		})
	}
}

func TestShipSystemsSharedHangar(t *testing.T) {
	w, p, now := systemHull(t, 172)
	const carried = 208
	p.deliverHull(carried)
	fit := p.Equipment.Ships[carried]
	doDeck(t, w, p, 0, loadSpecial(p, "yardShipIn", carried, 1))
	systemsAway(t, w, p, -55, 48)
	q := systemsMate(t, w, p, "guest", 152, 2)
	place := func(d float64) {
		q.ship.X = p.ship.X + p.ship.rim() + q.ship.rim() + d
		q.ship.Y = p.ship.Y
		q.ship.Z = p.ship.Z
	}
	place(2.499)
	ids := []string{p.ID, q.ID}
	open := func(bits int) {
		c := requestFleet(p, "bayOpen", ids...)
		c.Pulse = bits
		c.RunID = p.service.key
		w.Command(p.ID, c)
		if p.service.mask != bits {
			t.Fatal("opening", p.notices)
		}
	}
	views := func(team []string) []sharedService { return seeService(t, w, q, team).Bays }
	if len(views(ids)) != 0 {
		t.Fatal("shared without consent")
	}
	open(2 * yardFitBit)
	if len(views(ids)) != 0 {
		t.Fatal("fleet inherited guild access")
	}
	p.insignia.Store(&banner{ID: 41})
	q.insignia.Store(&banner{ID: 42})
	if len(views(ids)) != 0 {
		t.Fatal("non-member")
	}
	q.insignia.Store(&banner{ID: 41})
	if v := views(nil); len(v) != 1 || v[0].Permissions != 2 || len(v[0].Frames) > 0 {
		t.Fatal("corporate service", v)
	}
	p.insignia.Store(nil)
	q.insignia.Store(nil)
	open(yardFitBit)
	const head = 7627
	supplyShip(t, q, head, 1)
	req := workRequest{Page: "survey", Action: "rackMount", Slot: 0, Mode: "cargo"}
	c, b := crewPreview(t, w, q, head, req, ids)
	if b.Quote == nil || b.Quote.Blocked != "" || b.Quote.Host != p.ID || b.Quote.Key == "" {
		t.Fatal("fit preview", b.Quote, b.Service, q.notices)
	}
	place(2.501)
	w.Command(q.ID, c)
	place(2.499)
	open(0)
	w.Command(q.ID, c)
	open(yardFitBit)
	w.Command(q.ID, c)
	if q.Load[head] != 1 || q.systemAt(0) != nil {
		t.Fatal("stale fitting quote")
	}
	q.Law.Weapons = *now + 10
	if _, v := crewPreview(t, w, q, head, req, ids); v.Quote == nil || v.Quote.Blocked == "" {
		t.Fatal("active weapons")
	}
	*now += 11
	c, _ = crewPreview(t, w, q, head, req, ids)
	w.Command(q.ID, c)
	if q.Load[head] != 0 || q.systemAt(0) != product(head) {
		t.Fatal("no fitting", q.notices)
	}
	const mat = 7687
	supplyShip(t, q, mat, 100)
	move := requestFleet(q, "bayUse", ids...)
	move.Target = p.ID
	move.RunID = p.service.key
	move.Charge = mat
	move.Pulse = 60
	move.Mode = "store"
	w.Command(q.ID, move)
	if q.Load[mat] != 100 {
		t.Fatal("fit access moved goods")
	}
	open(yardStockBit)
	move.RunID = p.service.key
	w.Command(q.ID, move)
	w.Command(q.ID, move)
	if q.Load[mat] != 40 || p.Decks[172].Fleet[mat] != 60 {
		t.Fatal("double debit", q.notices, p.Decks[172])
	}
	view := views(ids)
	if len(view) != 1 || view[0].Stock[mat] != 60 || len(view[0].Frames) != 0 || len(views(nil)) != 0 {
		t.Fatal("privacy", view)
	}
	move.RunID = p.service.key
	move.Mode = "take"
	move.Pulse = 61
	w.Command(q.ID, move)
	place(2.501)
	move.Pulse = 60
	w.Command(q.ID, move)
	if q.Load[mat] != 40 || p.Decks[172].Fleet[mat] != 60 {
		t.Fatal("bypass")
	}
	place(2.499)
	w.Command(q.ID, move)
	if q.Load[mat] != 100 || len(p.Decks[172].Fleet) != 0 {
		t.Fatal("withdraw")
	}
	// Use a separate empty capsule. It receives the intact fitted hull,
	// without a floating ship or contents ever entering the shared ledger.
	s := systemsMate(t, w, p, "pod", 8, 2)
	s.grid.dock(s)
	w.Command(s.ID, leaveAt(s))
	*now += 12
	if !s.inCapsule() {
		t.Fatal("not a pod", s.notices)
	}
	systemsAway(t, w, s, -55+p.ship.rim()+s.ship.rim()+1, 48)
	ids = append(ids, s.ID)
	open(yardBoardBit)
	bays := seeService(t, w, s, ids).Bays
	if len(bays) != 1 || len(bays[0].Frames) != 1 || bays[0].Frames[0].Hull != carried {
		t.Fatal(bays, s.notices)
	}
	board := requestFleet(s, "bayUse", ids...)
	board.Mode = "board"
	board.Target = p.ID
	board.Charge = carried
	board.RunID = p.service.key
	board.Ref = bays[0].Frames[0].Serial + 1
	w.Command(s.ID, board)
	if !s.inCapsule() {
		t.Fatal("wrong serial")
	}
	board.Ref--
	w.Command(s.ID, board)
	if s.Active != carried || s.Equipment.Ships[carried] != fit || !p.Decks[172].empty() || len(p.grid.vacant) > 0 {
		t.Fatal("boarding", s.notices, p.notices)
	}
	w = deckReload(t, w)
	if w.registry[p.ID].service.mask != 0 || w.registry[s.ID].Active != carried || w.registry[q.ID].Load[mat] != 100 {
		t.Fatal("service persisted or assets lost")
	}
}

func TestShipSystemsPrivateRack(t *testing.T) {
	w, p, _ := systemHull(t, 192)
	x := openHaven(t, w, p)
	const unit = 7634
	acquire(t, w, p, unit, 2)
	doDeck(t, w, p, unit, workRequest{Action: "yardKeep", Count: 1, Ticket: x.ID})
	vendor := p.berth()
	w.Command(p.ID, Command{Op: "undock"})
	orderCitadel(w, p, x)
	untilMoored(t, w, p, x)
	r := workRequest{Page: "systems", Action: "rackMount", Mode: "vault", Slot: 0, Ticket: x.ID}
	c, v := deckPreview(t, w, p, unit, r)
	if v.Quote == nil || v.Quote.Key == "" || v.Quote.Vault[unit] != -1 || v.Quote.Changes[unit] != 0 || v.Vendor > 0 || v.Stock[unit] != 1 {
		t.Fatal(v.Quote, v.Stock, v.Vendor)
	}
	r.Mode = "buy"
	denyDeck(t, w, p, unit, r)
	r.Mode = "vault"
	r.Ticket++
	denyDeck(t, w, p, unit, r)
	r.Ticket--
	doDeck(t, w, p, unit, r)
	badDeck(t, w, p, c)
	if p.systemAt(0) != product(unit) || w.hub.Yards[x.ID].Vault[p.ID][unit] != 0 || w.hub.Markets.account(p.ID).kits(vendor)[unit] != 1 {
		t.Fatal("vault mixing", p.notices)
	}
	w = deckReload(t, w)
	p = w.registry[p.ID]
	for _, action := range []string{"rackOff", "rackOn", "rackLeave"} {
		r.Action = action
		doDeck(t, w, p, unit, r)
	}
	if p.systemAt(0) != nil || w.hub.Yards[x.ID].Vault[p.ID][unit] != 1 || w.hub.Markets.account(p.ID).kits(vendor)[unit] != 1 {
		t.Fatal("vault return", p.notices)
	}
}
func TestShipSystemsGasRecovery(t *testing.T) {
	w, p, now := shipwright(t, 240)
	found(t, w, p, "FOAM")
	p.Credits = maxBalance / 2
	*now += anchorWeek
	plant := buildRefinery(t, w, p, now)
	*now += 3600
	supplyShip(t, p, pressedGoods+4, 100)
	c := requestFleet(p, "compress")
	c.Mode = "cargo"
	c.Charge = pressedGoods + 4
	c.Pulse = 100
	c.Ref = plant.ID
	c.Price = 89
	c.Slot = 89
	w.Command(p.ID, c)
	if p.Load[upperAir] != 0 || p.Load[c.Charge] != 100 {
		t.Fatal("gas at NPC")
	}
	w.Command(p.ID, Command{Op: "undock"})
	orderCitadel(w, p, plant)
	untilMoored(t, w, p, plant)
	var b systemsBoard
	if err := json.Unmarshal(w.Command(p.ID, Command{Op: "systemReadings"}), &b); err != nil || b.Gas != 89 || b.Refinery != plant.ID {
		t.Fatal(err, b.Gas, b.Refinery)
	}
	c.Item = p.grid.info.Orbit
	c.Pulse = 1
	c.Slot = 0
	w.Command(p.ID, c)
	c.Pulse = 100
	c.Slot = 95
	c.Price = 95
	w.Command(p.ID, c)
	if p.Load[c.Charge] != 100 || p.Load[upperAir] != 0 {
		t.Fatal("rounded to zero or forged price")
	}
	c.Price = 89
	c.Slot = 89
	w.Command(p.ID, c)
	if p.Load[c.Charge] != 0 || p.Load[upperAir] != 89 {
		t.Fatal("lossy recovery", p.Load, p.notices)
	}
	deckReload(t, w)
}

func TestShipSystemsVatCancellation(t *testing.T) {
	for _, mode := range []string{"present", "other-hull", "left", "reissued"} {
		t.Run(mode, func(t *testing.T) {
			w, p, clock := systemHull(t, 152)
			mountSystem(t, w, p, 0, 7636)
			supplyShip(t, p, 7688, 2)
			systemsAway(t, w, p, -30, 65)
			q := systemsMate(t, w, p, "vacating", 8, 3)
			ids := []string{p.ID, q.ID}
			c := launchDevice(p, 0)
			c.Party = ids
			r := fireDevice(t, w, p, c)
			u := requestFleet(q, "systemClone", ids...)
			u.Target = p.ID
			u.Mode = "install"
			u.RunID = r.Key
			w.Command(q.ID, u)
			n := p.mobileSeat(q)
			if n == 0 {
				t.Fatal("seat", q.notices)
			}
			old := p.copyCareer()
			q.grid.dock(q)
			*clock += capsuleTransferSeconds + 1
			var save []byte
			switch mode {
			case "left":
				save = w.Leave(p.ID)
			case "reissued":
				p.changeSeat(q.ID, w.hub.next())
			case "other-hull":
				p.grid.dock(p)
				w.Command(p.ID, leaveAt(p))
				if !p.inCapsule() {
					t.Fatal("pod", p.notices)
				}
			}
			rr := workRequest{Action: "retire", Node: n}
			x, _ := deckPreview(t, w, q, 0, rr)
			if p.Vats[152][q.ID] == 0 {
				t.Fatal("preview cancelled the seat")
			}
			denyDeck(t, w, q, 0, workRequest{Action: "swap", Node: n})
			doDeck(t, w, q, 0, rr)
			if len(q.Institute.Clones) != 0 {
				t.Fatal("retirement lost")
			}
			badDeck(t, w, q, x)
			if mode == "left" {
				w = deckReload(t, w)
				if e := w.JoinClient(p.ID, p.ship.Name, 0, save, "s3", 159); e != nil {
					t.Fatal(e)
				}
				p = w.registry[p.ID]
				if len(w.hub.Markets.Investors[p.ID].Vacated) != 0 {
					t.Fatal("command not acknowledged")
				}
			}
			if (p.Vats[152][q.ID] != 0) != (mode == "reissued") || old.Vats[152][q.ID] == 0 {
				t.Fatalf("seat %v snapshot %v", p.Vats, old.Vats)
			}
			deckReload(t, w)
		})
	}
}
