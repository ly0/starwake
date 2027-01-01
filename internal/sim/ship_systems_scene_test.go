package sim

import (
	"strings"
	"testing"
	"time"
)

// Only the Chrome harness exports these disposable training profiles.
// Everything after the saved checkpoint uses normal player commands.
func systemScene(t *testing.T, w *World, clock *int64, path string, ids []string, stage string) bool {
	// Short fixture names (e.g. leap) also belong to older journeys.
	const prefix = "ship-system/"
	if !strings.HasPrefix(stage, prefix) {
		return false
	}
	stage = strings.TrimPrefix(stage, prefix)
	h, ok := map[string]int{
		"magazine": 156, "switchAmmo": 157, "optic": 156, "battery": 157,
		"fish": 159, "field": 48, "tide": 165, "security": 157,
		"cutter": 0, "superDock": 192, "launchBeam": 192, "launchStar": 192, "launchKinetic": 199, "releaseLock": 192,
		"launchSweep": 192, "launchCone": 192, "pulse": 186, "lance": 168,
		"liftGroup": 172, "industryBridge": 152, "mobileBay": 152, "sharedBay": 172, "boarding": 172, "transfer": 152,
		"aid": 180, "relay": 180, "alertPulse": 172, "leap": 172,
		"nearTitan": 199, "plotDuel": 157, "plotTorpedo": 159,
		"kilns": 152, "foundry": 152, "foundryStation": 0, "responder": 185, "commander": 177, "outpost": 150, "hullClinic": 0,
	}[stage]
	if !ok {
		t.Fatalf("unknown ship-system fixture %q", stage)
	}
	*clock = time.Now().Unix()
	a := slotPilot(t, w, ids[0], 1, 0)
	a.Credits = maxBalance / 3
	a.Institute = newFaculty(*clock)
	for i, c := range harbors.Courses {
		if c.Bridge == 0 {
			a.Institute.Points[i] = courseThreshold(i, 5)
			a.Institute.Injected[i] = true
		}
	}
	for i := range a.Ranks {
		a.Ranks[i] = 5
	}
	if h != 0 {
		a.deliverHull(h)
		w.Command(a.ID, Command{Op: "board", Item: h})
		if a.Active != h {
			t.Fatal("board", h, a.notices)
		}
		a.setEquipment(fittedShip{Hull: h, Core: a.Fit})
	}
	a.setStats()
	a.restore()
	if stage == "foundry" {
		mountSystem(t, w, a, 0, 7627)
		for i, id := range []int{7679, 7682, 7684, 7686} {
			mountSystem(t, w, a, i+1, id)
		}
		fuel, n, _ := a.systemBill(product(7627), 0)
		supplyShip(t, a, fuel, 4*n)
		if !a.storeMined(ore, 640) || !a.storeMined(upperAir, 20) {
			t.Fatal("host cargo")
		}
		systemsAway(t, w, a, -90, 77)
		b := systemsMate(t, w, a, ids[1], 144, 180)
		b.Institute.Points[fleetCompression] = 0
		b.Institute.Injected[fleetCompression] = false
		for _, id := range []int{ore, titanium, ice, iridium, rainbowStone, upperAir, lunarFeed, lunarFeed + 9, lunarFeed + 59, 8469, 8488} {
			if !b.storeMined(id, 23) {
				t.Fatal("crew cargo", id)
			}
		}
		b.adjust(ore, 17)
		b.adjust(titanium, 7)
		supplyShip(t, b, upperAir, 3)
		saveChartFixture(t, w, path, a, b)
		return true
	}
	if stage == "foundryStation" {
		*clock -= anchorWeek + 259200
		found(t, w, a, "GLIM")
		a.Credits = maxBalance / 2
		*clock += anchorWeek
		plant := buildRefinery(t, w, a, clock)
		*clock += 3600
		w.Command(a.ID, Command{Op: "undock"})
		orderCitadel(w, a, plant)
		untilMoored(t, w, a, plant)
		x := w.hub.Yards[plant.ID].clone()
		x.Vault = map[string]stockpile{a.ID: {rainbowStone: 45, pressedGoods + 4: 100, 8506: 100}}
		w.hub.publishYard(x)
		a.adjust(ore, 9)
		supplyShip(t, a, rainbowStone, 2)
		if a.room() < 0 {
			t.Fatal("fixture over capacity", a.room())
		}
		b := slotPilot(t, w, ids[1], 1, 0)
		saveChartFixture(t, w, path, a, b)
		return true
	}
	if stage == "commander" || stage == "responder" || stage == "outpost" || stage == "hullClinic" {
		switch stage {
		case "responder":
			a.Institute.Points[272] = courseThreshold(272, 3)
			mountSystem(t, w, a, 0, 7639)
			mountSystem(t, w, a, 1, 7621)
			airframe(t, w, a, 6701, 1)
		case "commander":
			a.Institute.Points[271] = courseThreshold(271, 4)
			a.Institute.Points[274] = courseThreshold(274, 2)
			mountSystem(t, w, a, 8, 7633)
			airframe(t, w, a, 6789, 1)
		case "outpost":
			a.Institute.Points[268] = courseThreshold(268, 2)
			mountSystem(t, w, a, 0, 7674)
			mountSystem(t, w, a, 1, 7625)
		case "hullClinic":
			for i := 267; i < subjectCount; i++ {
				a.Institute.Points[i] = 0
				a.Institute.Injected[i] = false
			}
		}
		a.setStats()
		a.restore()
		b := slotPilot(t, w, ids[1], 1, 0)
		saveChartFixture(t, w, path, a, b)
		return true
	}
	if stage == "magazine" {
		b := slotPilot(t, w, ids[1], 1, 0)
		saveChartFixture(t, w, path, a, b)
		return true
	}
	if stage == "cutter" {
		f := fittedShip{Hull: a.Active, Core: a.Fit}
		f.Slots[0] = 104
		fitNow(t, w, a, f)
		supplyShip(t, a, 7717, 2)
		supplyShip(t, a, 7708, 60)
		b := slotPilot(t, w, ids[1], 1, 0)
		saveChartFixture(t, w, path, a, b)
		return true
	}
	if stage == "superDock" {
		*clock -= anchorWeek + 172800
		home := openHaven(t, w, a)
		for _, k := range []int{7634, 7636, 7648, 7652, 7656, 7660, 7661, 7672} {
			acquire(t, w, a, k, 1)
			doDeck(t, w, a, k, workRequest{Action: "yardKeep", Count: 1, Ticket: home.ID})
		}
		w.Command(a.ID, Command{Op: "undock"})
		orderCitadel(w, a, home)
		untilMoored(t, w, a, home)
		b := slotPilot(t, w, ids[1], 1, 0)
		saveChartFixture(t, w, path, a, b)
		return true
	}
	var guide *pilot
	passenger, dist := 8, 2.
	install := func(slot, k int) {
		mountSystem(t, w, a, slot, k)
		id, n, _ := a.systemBill(product(k), 0)
		if id > 0 {
			supplyShip(t, a, id, n)
		}
	}
	attack := false
	switch stage {
	case "nearTitan":
		attack, passenger, dist = true, 192, 28
	case "battery", "security", "plotDuel":
		armGun(t, w, a, 0, 7792, 7876, 111)
		armGun(t, w, a, 1, 7792, 7881, 29)
		attack, passenger, dist = stage != "security", 156, 12
	case "fish", "plotTorpedo":
		armGun(t, w, a, 0, 7841, 7892, 30)
		attack, passenger, dist = true, 156, 13
	case "tide":
		armGun(t, w, a, 0, 7838, 8038, 180)
		attack, passenger, dist = true, 156, 14
	case "optic":
		armGun(t, w, a, 0, 7766, 7896, 2)
		supplyShip(t, a, 7884, 2)
		attack, passenger, dist = true, 156, 17
	case "switchAmmo":
		armGun(t, w, a, 0, 7792, 7876, 18)
		supplyShip(t, a, 7881, 43)
	case "field":
		install(8, 7765)
		attack, passenger, dist = true, 8, 2
	case "launchBeam", "launchStar", "launchKinetic", "launchCone", "launchSweep", "releaseLock", "pulse", "lance":
		attack = true
		k := map[string]int{"launchBeam": 7652, "launchStar": 7648, "launchKinetic": 7651, "launchSweep": 7656, "launchCone": 7660, "releaseLock": 7648, "pulse": 7665, "lance": 7644}[stage]
		install(0, k)
		if stage == "lance" {
			install(1, 7619)
		}
		passenger, dist = 156, 26
	case "leap":
		install(8, 7632)
	case "sharedBay", "boarding":
		a.deliverHull(208)
		doDeck(t, w, a, 0, loadSpecial(a, "yardShipIn", 208, 1))
	case "mobileBay", "transfer":
		install(0, 7636)
	case "alertPulse":
		install(0, 7675)
		supplyShip(t, a, 7701, 5)
	case "kilns":
		install(0, 7627)
		passenger, dist = 156, 19
	case "aid":
		install(0, 7621)
		for i := 0; i < 4; i++ {
			install(i+1, 7639+i)
		}
		passenger, dist = 156, 15
	case "relay":
		install(0, 7639)
		passenger, dist = 156, 15
	case "liftGroup", "industryBridge":
		to := -1
		for i := 0; i < SectorCount; i++ {
			if i != a.sector && geo.Stars[i].Security < .5 && heliocentric(a.sector, i).length() < 5.8*lightYearKM {
				to = i
				break
			}
		}
		if to < 0 {
			t.Fatal("no guide site")
		}
		*clock -= 60
		guide = slotPilot(t, w, "uc333333333333333", to, 0)
		x := deployFlare(t, w, guide, 5013)
		*clock = x.Finish
		passenger = 12
		if stage == "industryBridge" {
			install(0, 7635)
			passenger = 144
		}
		supplyShip(t, a, a.cell(12), min(60000, saltCapacity(h)))
		dist = 1.6
	}
	systemsAway(t, w, a, -48, 46)
	b := systemsMate(t, w, a, ids[1], passenger, dist)
	if stage == "boarding" || stage == "transfer" {
		if stage == "transfer" {
			c := launchDevice(a, 0)
			c.Party = ids
			r := fireDevice(t, w, a, c)
			u := requestFleet(b, "systemClone", ids...)
			u.Target = a.ID
			u.Mode = "install"
			u.RunID = r.Key
			w.Command(b.ID, u)
			if a.mobileSeat(b) <= 0 {
				t.Fatal("no seat", b.notices)
			}
		}
		b.grid.dock(b)
		w.Command(b.ID, leaveAt(b))
		if !b.inCapsule() {
			t.Fatal("no pod", b.notices)
		}
		if stage == "transfer" {
			steps(w, a.systemLength(product(7636))+2)
			supplyShip(t, a, 7688, 2)
			a.restore()
		}
		*clock += 15
		if stage == "boarding" {
			systemsAway(t, w, b, -46.2, 46)
		}
	}
	if stage == "aid" {
		b.grid.dock(b)
		mountSystem(t, w, b, 0, 7619)
		systemsAway(t, w, b, a.ship.X+dist, a.ship.Y)
		b.Shield = 1
		b.Breach = max(1, b.MaxHull/12)
		b.Hull = b.MaxHull * 2 / 3
		b.Energy = 4
		b.dirty()
		guide = systemsMate(t, w, a, "uc333333333333333", 172, 34)
	}
	if stage == "relay" {
		b.Shield = 1
		b.dirty()
	}
	if stage == "sharedBay" || stage == "mobileBay" {
		supplyShip(t, b, 7687, 10)
	}
	if attack {
		star := 0
		for ; star < SectorCount; star++ {
			if geo.Stars[star].Security <= 0 {
				break
			}
		}
		if star == SectorCount {
			t.Fatal("no zero security star")
		}
		for i, p := range []*pilot{a, b} {
			w.shiftRealm(p, mouth{star, 0}, 10)
			systemsAway(t, w, p, -60+float64(i)*dist, 65)
		}
	}
	if stage == "launchStar" || stage == "launchKinetic" {
		// Keep the two hulls clear of the port's silhouette in both
		// observers' views. Only the opposing capital is a legal mark.
		a.ship.Z, b.ship.Z = 180, 180
	}
	if stage == "nearTitan" {
		b.ship.Z = 15
	}
	if stage == "plotDuel" || stage == "plotTorpedo" {
		b.ship.X = a.ship.X + 38
		b.ship.Y = a.ship.Y + 11
		b.ship.Z = a.ship.Z + 28
	}
	if guide != nil {
		saveChartFixture(t, w, path, a, b, guide)
	} else {
		saveChartFixture(t, w, path, a, b)
	}
	return true
}
