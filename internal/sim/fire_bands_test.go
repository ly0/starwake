package sim

import (
	"bytes"
	"encoding/json"
	"math"
	"testing"
)

func requestBands(p *pilot, target string) Command {
	return Command{Op: "fireBands", Origin: p.sector + 1, Item: p.grid.info.Orbit, Value: p.Active, Target: target, RunID: 391}
}
func readScope(t *testing.T, w *World, p *pilot, id string) fireBands {
	t.Helper()
	var a fireBands
	data := w.Command(p.ID, requestBands(p, id))
	if err := json.Unmarshal(data, &a); err != nil {
		t.Fatalf("no instrument report %s %v", data, err)
	}
	if a.Type != "fireBands" || a.Serial != 391 || a.System != p.sector || a.Orbit != p.grid.info.Orbit || a.Hull != p.Active || a.Pilot != p.ID || a.Revision != p.Equipment.Order || a.Frame != w.frame {
		t.Fatalf("misrouted report %+v", a)
	}
	return a
}
func TestFireBandsOnlyRead(t *testing.T) {
	w, p, _ := systemHull(t, 157)
	armGun(t, w, p, 0, 7792, 7876, 54)
	armGun(t, w, p, 1, 7792, 7881, 23)
	cmd := requestBands(p, "")
	if len(w.Command(p.ID, cmd)) != 0 {
		t.Fatal("available in station")
	}
	systemsAway(t, w, p, -60, 72)
	q := systemsMate(t, w, p, "contact", 156, 12)
	q.ship.Z = 5
	cmd = requestBands(p, q.ID)
	for i := range 5 {
		stale := cmd
		switch i {
		case 0:
			stale.Origin++
		case 1:
			stale.Item++
		case 2:
			stale.Value++
		case 3:
			stale.RunID = 0
		case 4:
			stale.RunID = 1 << 53
		}
		if len(w.Command(p.ID, stale)) != 0 {
			t.Fatalf("wrong ship/grid %d", i)
		}
	}
	before, other := w.Save(p.ID), w.Save(q.ID)
	sensor, mag, energy, order, clock := p.Sensors, p.Magazines[p.Active], p.Energy, p.Action, p.systemSerial
	legal := p.grid.liability(p, &q.ship, w.now())
	a := readScope(t, w, p, q.ID)
	if a.Target != q.ID || a.Locked || a.Risk != legal || len(a.Bands) != 2 || math.Abs(a.Gap-math.Max(0, 13000-float64(p.ship.RimM+q.ship.RimM))) > 1e-6 {
		t.Fatalf("identity or distance %+v", a)
	}
	if a.Bands[0].Optimal == a.Bands[1].Optimal || a.Bands[0].Charge == a.Bands[1].Charge {
		t.Fatal("rounds collapsed", a.Bands)
	}
	var panel systemsBoard
	if err := json.Unmarshal(p.grid.readSystems(p, q.ID, w.now()), &panel); err != nil {
		t.Fatal(err)
	}
	for i, row := range a.Bands {
		g := panel.Slots[i].Gun
		if row.Cell == 0 || row.Cell != panel.Capacity || row.Cost != g.Draw || row.Cycle != g.Steps ||
			row.Magazine != g.Capacity || row.Units != g.Units || row.Wear != g.Wear || row.ReloadTime != g.Reload {
			t.Fatal("different bank, energy bill, cycle or chamber", i, row, g)
		}
		if row.Slot != i || row.Load != product(g.ID).Name || row.Unit != 7792 || row.Optimal != g.Reach || row.Falloff != g.Falloff || row.Shot == nil || *row.Shot != *g.Target {
			t.Fatal("different from firing solution", i, row, g)
		}
	}
	for i := range 7 {
		forged := cmd
		forged.Slot = 900 + i
		forged.Mode = "criminal"
		forged.Price = 1
		forged.Pulse = 3
		forged.Ref = 1 << 54
		forged.Charge = 998
		if !bytes.Equal(w.Command(p.ID, cmd), w.Command(p.ID, forged)) {
			t.Fatal("client chose envelope")
		}
	}
	if !bytes.Equal(before, w.Save(p.ID)) || !bytes.Equal(other, w.Save(q.ID)) || sensor != p.Sensors || mag != p.Magazines[p.Active] || energy != p.Energy || order != p.Action || clock != p.systemSerial || p.Fire != "" || q.Incoming != nil {
		t.Fatal("read changed a live state")
	}
	hide := func() {
		d := readScope(t, w, p, q.ID)
		if d.Target != "" || d.Locked || d.Gap != 0 || d.Risk != "" || len(d.Bands) != 2 || d.Bands[0].Shot != nil || d.Bands[1].Shot != nil {
			t.Fatal("hidden contact leaked", d)
		}
	}
	q.Optics.Device = 1
	hide()
	q.Optics.Device = 0
	q.Docked = true
	hide()
	q.Docked = false
	p.field = &signalField{lock: .4, size: 1, turrets: 1, launchers: 1, jams: []string{"another"}}
	hide()
	if n := readScope(t, w, p, ""); math.Abs(n.Sensor-a.Sensor*.4) > 1e-6 {
		t.Fatal("sensor dampening", n.Sensor, a.Sensor)
	}
	p.field = nil
	targetDevice(t, w, p, &q.ship)
	if !readScope(t, w, p, q.ID).Locked {
		t.Fatal("completed lock not shown")
	}
}
func TestFireBandsMagazine(t *testing.T) {
	w, p, _ := systemHull(t, 159)
	armGun(t, w, p, 0, 7841, 7892, 18)
	systemsAway(t, w, p, -60, 72)
	q := systemsMate(t, w, p, "moving", 156, 13)
	z := p.grid
	shot := p.heavyProfile(product(7841), product(7892), 0)
	test := func(x, v float64, hit bool) {
		q.ship.X = p.ship.X + x
		q.velocity = axis3{v, 0, 0}
		b := readScope(t, w, p, q.ID).Bands[0]
		if b.Kind != "missile" || b.Shot == nil || b.Optimal != shot.Velocity*shot.Duration || b.Falloff != 0 || b.Shot.Chance > 0 != hit || (b.Shot.Time > 0) != hit || b.Shot.Time > shot.Duration+flightStep {
			t.Fatalf("intercept %v %v, want %v: %+v", x, v, hit, b.Shot)
		}
	}
	rim := p.ship.rim() + q.ship.rim()
	test(shot.Reach*.001+rim+.5, -.55, true)
	test(shot.Reach*.001+rim-.5, .55, false)
	test(shot.Reach*.001*.6+rim, 0, true)
	p.setDeckGuns(p.Active, gunDeck{})
	row := readScope(t, w, p, q.ID).Bands[0]
	if row.Shot != nil || !row.Empty || row.Optimal != 0 || row.Charge != 0 {
		t.Fatal("no round in chamber", row)
	}
	if b, yes := z.instrumentBand(p, &q.ship, 0, -7841); !yes || b.Shot != nil || b.Optimal != 0 || !b.Offline {
		t.Fatal("offline weapon", b)
	}
}
func TestFireBandsOrdinary(t *testing.T) {
	w, p := fittingDock(t)
	p.Credits = 100000
	p.Ranks[20] = 1
	v := stockFit()
	v.Slots[1], v.Slots[2] = 21, 23
	fitNow(t, w, p, v)
	w.Command(p.ID, switchBid(p, 0, "group"))
	q, _ := channelTargets(t, w, p)
	a := readScope(t, w, p, q.ID)
	if len(a.Bands) != 2 || a.Bands[0].Group != 3 || !a.Bands[0].Primary || a.Bands[1].Group != 0 || a.Bands[1].Primary ||
		a.Bands[1].Optimal != p.slotReach(tideDrive)*1000 || a.Bands[0].Optimal != p.slotReach(flowDrive)*1000 {
		t.Fatal(a.Bands)
	}
	if a.Bands[0].Cost != 14 || a.Bands[0].Cycle != 5 || a.Bands[1].Cost != 4 || a.Bands[1].Cycle != 10 {
		t.Fatal("unexpected cost or period for paired and single guns", a.Bands)
	}
	// Fire from the second mount. Both members must match the period of
	// the group head, while the neighbouring launcher remains idle.
	acquireForTest(t, p.grid, p, &q.ship)
	before := p.Energy
	w.Command(p.ID, connectBid(p, 1, &q.ship))
	p.grid.tracking(p)
	cycles := p.Rack.Switches.Cycles
	if before-p.Energy != a.Bands[0].Cost || int(cycles[0]) != a.Bands[0].Cycle || cycles[1] != cycles[0] || cycles[2] != 0 {
		t.Fatal("preview differs from live volley", before-p.Energy, cycles, a.Bands[0])
	}
	w, p = fittingDock(t)
	fitNow(t, w, p, stockFit())
	systemsAway(t, w, p, 2, 8)
	a = readScope(t, w, p, "")
	if len(a.Bands) != 2 || a.Bands[1].Kind != "mine" || a.Bands[1].Slot != 1 || a.Mine != 2000 {
		t.Fatal("miner", a)
	}
	for id := 7690; id <= 7705; id++ {
		p.controller().buffs = []fleetBoost{{id, 12, 1}}
		if p.miningRange() > 2 {
			break
		}
	}
	a = readScope(t, w, p, "")
	if a.Mine <= 2000 || a.Mine != p.miningRange()*1000 || a.Mine != a.Bands[1].Optimal {
		t.Fatal("fleet mining bonus", a)
	}
}
func TestFireBandsFiringTable(t *testing.T) {
	_, p, _ := systemHull(t, 156)
	tested, feeds := 0, 0
	for id := 7766; id <= 7857; id++ {
		gun := product(id)
		for _, h := range gun.Flight.Ships {
			p.Active = h
			p.setEquipment(fittedShip{Hull: h})
			p.setStats()
			for n := 7858; n <= 8042; n++ {
				charge := product(n)
				if !chargeMatches(gun, charge) {
					continue
				}
				p.setDeckGuns(h, gunDeck{{ID: n, Units: 1}})
				b, show := p.grid.instrumentBand(p, nil, 0, id)
				shot := p.heavyProfile(gun, charge, 0)
				if !show || b.Offline || b.Empty || b.Charge != n || b.Optimal != shot.Reach || b.Falloff != shot.Falloff || b.Optimal <= 0 || b.Shot != nil ||
					(b.Kind == "missile") != (shot.Velocity > 0) {
					t.Fatalf("weapon %d charge %d hull %d: %+v", id, n, h, b)
				}
				if b.Kind == "missile" && b.Limit != b.Optimal || b.Falloff > 0 && gun.Role != "tideGun" && b.Limit > 0 {
					t.Fatalf("wrong hard limit %+v", b)
				}
				tested++
			}
			feeds++
		}
	}
	if tested != 45733 || feeds != 1259 {
		t.Fatal(tested, feeds)
	}
	t.Log("verified hull / battery / charge envelopes", tested)
}

func TestFireBandsLiveEffects(t *testing.T) {
	w := New()
	justiceClock(w)
	p := signalPilot(t, w, "pilot", 7352, 7355, 7358)
	q := signalPilot(t, w, "mark", 7364)
	closeTo := func(got, want float64) {
		t.Helper()
		if math.Abs(got-want) > 1e-7 {
			t.Fatalf("got %.9f want %.9f", got, want)
		}
	}
	a := product(7352)
	km := p.waveRangeScale(a) * .001
	for _, mult := range []float64{0, .5, 1, 2, 2.01} {
		q.ship.X = p.ship.X + p.ship.rim() + q.ship.rim() + km*(a.Stats["reach"]+mult*a.Stats["falloff"])
		report := readScope(t, w, p, q.ID)
		var found bool
		for _, b := range report.Bands {
			if b.Unit != 7352 {
				continue
			}
			found = true
			if b.Scale == nil || b.Kind != "wave" || b.Slot != 8 || b.Invalid {
				t.Fatal(b)
			}
			closeTo(b.Optimal, km*1000*a.Stats["reach"])
			closeTo(b.Falloff, km*1000*a.Stats["falloff"])
			closeTo(b.Limit, b.Optimal+2*b.Falloff)
			if mult > 2 {
				closeTo(*b.Scale, 0)
			} else {
				closeTo(*b.Scale, math.Exp2(-mult*mult))
			}
		}
		if !found {
			t.Fatal(report)
		}
	}
	st := readScope(t, w, p, p.grid.port.ID)
	if !st.Immune || st.Risk != criminal || st.Target == "" {
		t.Fatal("protected port must still report liability", st)
	}
	for _, b := range st.Bands {
		if b.Kind == "wave" && (!b.Invalid || b.Scale != nil) {
			t.Fatal("immune station cannot be jammed", b)
		}
	}
	w, p, _ = systemHull(t, 180)
	mountSystem(t, w, p, 0, 7639)
	systemsAway(t, w, p, -42, 60)
	q = systemsMate(t, w, p, "friendly", 156, 11)
	for _, mult := range []float64{0, 1, 2, 2.9, 3.1} {
		best, loss := p.relayBands(product(7639))
		q.ship.X = p.ship.X + p.ship.rim() + q.ship.rim() + (best+loss*mult)*.001
		r := readScope(t, w, p, q.ID)
		if len(r.Bands) != 1 || r.Bands[0].Scale == nil || r.Bands[0].Invalid {
			t.Fatal(r)
		}
		b := r.Bands[0]
		closeTo(b.Limit, best+3*loss)
		closeTo(*b.Scale, p.grid.repairScale(p, q, product(7639)))
		if mult > 3 {
			closeTo(*b.Scale, 0)
		} else {
			closeTo(*b.Scale, math.Exp2(-mult*mult))
		}
	}
}
func TestFireBandsAllInstruments(t *testing.T) {
	_, p, _ := systemHull(t, 172)
	counts := map[string]int{}
	for n := range harbors.Articles {
		a := &harbors.Articles[n]
		if mounted(a.ID) == nil {
			continue
		}
		v, ok := p.grid.instrumentBand(p, nil, 0, a.ID)
		if !ok {
			continue
		}
		counts[v.Kind]++
		if v.Offline || v.Kind == "" || v.Name == "" || v.Unit != a.ID || v.Falloff < 0 || v.Optimal < 0 || v.Limit < 0 || v.Limit > 0 && v.Limit < v.Optimal || v.Shot != nil || v.Invalid || v.Scale != nil {
			t.Fatal(a.ID, v)
		}
		if _, err := json.Marshal(v); err != nil {
			t.Fatal(a.ID, err)
		}
		cold, ok := p.grid.instrumentBand(p, nil, 0, -a.ID)
		if !ok || !cold.Offline || cold.Limit != 0 || cold.Optimal != 0 || cold.Falloff != 0 || cold.Shot != nil || cold.Scale != nil {
			t.Fatal("offline", a.ID, cold)
		}
	}
	for _, kind := range []string{"wave", "relay", "command", "shelter", "weather", "leap", "direct", "tow", "axis", "cast", "bridge", "compress", "reclaimer", "data", "hybrid", "relic", "gas", "turret", "missile"} {
		if counts[kind] == 0 {
			t.Error("uncovered class", kind)
		}
	}
	t.Log(counts)
}
