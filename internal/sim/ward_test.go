package sim

import (
	"encoding/json"
	"strings"
	"testing"
)

func wardTo(mode string, port int) workRequest {
	return workRequest{Page: "clinic", Action: "ward", Mode: mode, Port: port}
}
func TestWardOffice(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "guard", hostStar(shelterRealm), shelterWay(2))
	p.registerAt(EnrollmentChoice{2, 1, 3}, schools.Landings[1], *now, true)
	if p.homePort() != schools.Landings[1] {
		t.Fatal("academy address")
	}
	office := p.berth()
	denyDeck(t, w, p, 0, wardTo("here", shelterPort(0)))
	denyDeck(t, w, p, 0, wardTo("guild", office))
	x := doDeck(t, w, p, 0, wardTo("here", office))
	if !strings.Contains(x.Message, shelterSites[2].Name) || p.homePort() != office || p.Institute.Reassign != 0 {
		t.Fatal(x.Message)
	}
	qualifyFounder(p, w.now())
	w.Command(p.ID, Command{Op: "guild", Mode: "create", Note: "守望社", Target: "VW"})
	if g := w.hub.Network.member(p.ID); g == nil || g.officePort() != office {
		t.Fatal("founding berth", g)
	}
	w.shiftRealm(p, mouth{0, 0}, 3)
	p.grid.dock(p)
	doDeck(t, w, p, 0, wardTo("campus", p.firstPort()))
	denyDeck(t, w, p, 0, wardTo("guild", hostStar(shelterRealm)))
	doDeck(t, w, p, 0, wardTo("guild", office))
	if p.Institute.Reassign != *now+returnYear || p.Institute.Cooldown != 0 || !p.Docked || p.berth() != 0 {
		t.Fatal("timer or instant move")
	}
	doDeck(t, w, p, 0, wardTo("here", 0))
	denyDeck(t, w, p, 0, wardTo("guild", office))
	w = deckReload(t, w)
	p = w.registry["guard"]
	*now += returnYear - 1
	denyDeck(t, w, p, 0, wardTo("guild", office))
	*now++
	doDeck(t, w, p, 0, wardTo("guild", office))
	if p.homePort() != office {
		t.Fatal("office")
	}
	w.Command(p.ID, Command{Op: "undock"})
	denyDeck(t, w, p, 0, wardTo("here", 0))
	doDeck(t, w, p, 0, wardTo("campus", p.firstPort()))
	if p.homePort() != schools.Landings[1] || p.Institute.Reassign != *now+returnYear {
		t.Fatal("campus reset should not change yearly timer")
	}
	deckReload(t, w)
}
func TestWardAbyss(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "lost", hostStar(shelterRealm), shelterWay(1))
	port := p.berth()
	doDeck(t, w, p, 0, wardTo("here", port))
	w.shiftRealm(p, mouth{0, 0}, 0)
	p.grid.dock(p)
	p.Credits = maxBalance / 2
	teachDeck(t, w, p, 65, 1)
	teachDeck(t, w, p, 5, 1)
	doDeck(t, w, p, 0, workRequest{Action: "clone"})
	for _, id := range []int{5599, 6446, 6581} {
		if dosePlan(id) != nil {
			stageOrder(w, p, p.berth(), stockpile{id: 1})
		} else {
			acquire(t, w, p, id, 1)
		}
		mode := "dose"
		if id == 5599 {
			mode = "implant"
		}
		doDeck(t, w, p, id, workRequest{Action: mode})
	}
	if p.Institute.Implants[9] == 0 || len(p.Institute.Doses) != 2 {
		t.Fatal("loadout")
	}
	before := p.Institute.Bank
	w.Command(p.ID, Command{Op: "undock"})
	toPlanet(t, w, p)
	entry := openLine(t, w, p, 0, 0)
	sounding(t, w, p, entry, true)
	*now += 1201
	steps(w, 5)
	if !p.Docked || p.berth() != port || p.hospital != 0 || p.Institute.Implants != ([10]int{}) || len(p.Institute.Doses) != 1 || p.Institute.Doses[0].Item != 6581 || len(p.Institute.Clones) != 1 || p.Institute.Clones[0].Port != 0 || p.Institute.Bank != before {
		t.Fatal("death", p.Docked, p.berth(), p.hospital, p.Institute.Doses)
	}
	w = deckReload(t, w)
	p = w.registry["lost"]
	if p.berth() != port || p.homePort() != port || !p.owns(0) || p.subject(65) != 1 {
		t.Fatal("reload")
	}
}
func TestWardProfile(t *testing.T) {
	w := New()
	justiceClock(w)
	p := slotPilot(t, w, "ferry", 0, 0)
	p.hospital = shelterPort(2) + 1
	var data profile
	if e := json.Unmarshal(w.Save(p.ID), &data); e != nil || !data.Docked || data.Sector+SectorCount*data.Orbit != shelterPort(2) {
		t.Fatal(e, data.Orbit, data.Sector)
	}
}

func stageLocker(t *testing.T, w *World, p *pilot) int64 {
	t.Helper()
	p.Credits = maxBalance / 2
	port := p.berth()
	p.Ranks[13] = 4
	sendParts(t, w, p, partBid(p, "buy", 80, 1))
	gear := stockFit()
	gear.Slots[8] = 80
	fitNow(t, w, p, gear)
	airframe(t, w, p, patrolOne(), 2)
	p.deliverHull(1)
	p.equip(Command{Op: "board", Item: 1}, w.now(), 0)
	if p.Active != 1 || p.Berths[0] != port+1 {
		t.Fatal("boarding", p.Active, p.Berths)
	}
	w.Command(p.ID, Command{Op: "undock"})
	toPlanet(t, w, p)
	sounding(t, w, p, openLine(t, w, p, 0, 0), true)
	p.grid.sinkAbyss(p, w.now())
	steps(w, 2)
	if p.Active != 0 || p.owns(1) || p.berth() != p.homePort() || len(p.Lockers) != 1 || p.Lockers[0].Port != port || p.Equipment.Paid[0] != 0 || len(p.Bay.Units) > 0 || p.Lockers[0].Paid != 1<<8 || len(p.Lockers[0].Craft) != 2 {
		t.Fatalf("physical separation berth=%d lockers=%+v active=%d", p.berth(), p.Lockers, p.Active)
	}
	return p.Lockers[0].Serial
}
func TestWardStoredStarter(t *testing.T) {
	w := New()
	justiceClock(w)
	p := slotPilot(t, w, "anchor", 0, 0)
	w.shiftRealm(p, mouth{1, 0}, 0)
	p.grid.dock(p)
	doDeck(t, w, p, 0, wardTo("here", 1))
	w.shiftRealm(p, mouth{0, 0}, 0)
	p.grid.dock(p)
	serial := stageLocker(t, w, p)
	w = deckReload(t, w)
	p = w.registry["anchor"]
	if !p.validLockers() || p.berth() != 1 {
		t.Fatal("rejoin")
	}
	lift := workRequest{Page: "clinic", Action: "reclaimStarter", Ticket: serial, Link: int(p.Equipment.Order)}
	denyDeck(t, w, p, 0, lift)
	w.shiftRealm(p, mouth{0, 0}, 0)
	p.grid.dock(p)
	stale := lift
	stale.Link--
	denyDeck(t, w, p, 0, stale)
	p.Cargo = 1
	denyDeck(t, w, p, 0, lift)
	p.Cargo = 0
	before := p.copyCareer()
	doDeck(t, w, p, 0, lift)
	denyDeck(t, w, p, 0, lift)
	if p.Equipment.Paid[0] != 1<<8 || p.stats.Drive.Cost != 31 || len(p.Bay.Units) != 2 || p.Lockers[0].Paid != 0 || len(p.Lockers[0].Craft) != 0 || before.Lockers[0].Paid != 1<<8 {
		t.Fatal("retrieve", p.Equipment.Paid, p.stats.Drive.Cost, p.Bay)
	}
	w = deckReload(t, w)
	p = w.registry["anchor"]
	p.Lockers[0].Craft = []airUnit{p.Bay.Units[0]}
	if p.validLockers() {
		t.Fatal("duplicate serial")
	}
	p.Lockers[0].Craft = nil
	p.Lockers[0].Port = 1 << 52
	if p.validLockers() {
		t.Fatal("no port")
	}
}
func TestWardLocalShipAndFullHome(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "here", 1, 0)
	p.deliverHull(3)
	w.shiftRealm(p, mouth{0, 0}, 0)
	p.grid.dock(p)
	p.deliverHull(1)
	p.equip(Command{Op: "board", Item: 1}, *now, 0)
	p.registerAt(EnrollmentChoice{1, 1, 1}, 1, *now, true)
	w.Command(p.ID, Command{Op: "undock"})
	toPlanet(t, w, p)
	sounding(t, w, p, openLine(t, w, p, 0, 0), true)
	w.sectors[1].population = SectorLimit
	p.grid.sinkAbyss(p, *now)
	steps(w, 2)
	if p.hospital != 2 || p.Active != 3 || p.Berths[0] != 1 || p.Berths[3] != 0 || len(p.Lockers) > 0 {
		t.Fatal("queue", p.Berths, p.hospital, p.Active)
	}
	var data profile
	if e := json.Unmarshal(w.Save(p.ID), &data); e != nil || data.Sector != 1 || data.Orbit != 0 || !data.Docked {
		t.Fatal("save during queued rescue", e, data.Sector, data.Orbit)
	}
	w.sectors[1].population = 0
	steps(w, 2)
	if p.hospital != 0 || p.berth() != 1 || p.Active != 3 || p.Berths[0] != 1 || p.Berths[3] != 0 || len(p.Lockers) > 0 {
		t.Fatal("local", p.Berths, p.hospital, p.Active)
	}
	deckReload(t, w)
}
