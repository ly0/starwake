package sim

import (
	"encoding/json"
	"math"
	"strings"
	"testing"
)

func openHaven(t *testing.T, w *World, owner *pilot) *stead {
	t.Helper()
	h, now := &w.hub, w.now()
	x := &stead{Item: 5334, Title: "鹭岛", Owner: owner.ID, Realm: owner.sector, Planet: 1, Policy: "private", Born: now - 88200, Finish: now - 900, Ready: now, Kernel: 5422, Parts: []hardpoint{{Item: 5406, On: true}}, PaidTo: now + 3600, Timer: 12}
	if !h.placeStead(x, now) {
		t.Fatal("anchor")
	}
	if why := h.newSiteCheck(x, now); why != "" {
		t.Fatal(why)
	}
	if _, why := x.calculate(); why != "" {
		t.Fatal(why)
	}
	x.Fuel = x.rate() * (365*24 - 1)
	x.ID = h.next()
	h.publishYard(x)
	if !x.xlCitadel() || x.rim() != 150 || x.phase(now) != "正常运行" || !x.has("exchange", now) || x.rate() != 30 {
		t.Fatal("commission", x.phase(now), x.rate())
	}
	return x
}
func orderCitadel(w *World, p *pilot, x *stead) {
	w.Command(p.ID, Command{Op: "dock", Mode: "citadel", Origin: p.sector + 1, Item: p.grid.info.Orbit, Ref: x.ID})
}
func arriveAtMooring(t *testing.T, w *World, p *pilot, x *stead) {
	t.Helper()
	for i := 0; i < 12000 && !p.Docked; i++ {
		w.Tick(nil)
		if p.Action == "idle" && !p.Docked {
			t.Fatal("dropped", p.notices, p.sector, p.grid.info.Orbit)
		}
	}
	if !p.Docked || p.Citadel != x.ID || p.berth() != x.Realm+x.Way*SectorCount || p.DockName != x.Title || p.Action != "docked" {
		t.Fatal("not admitted", p.Action, p.Docked, p.Target, p.notices)
	}
}
func untilMoored(t *testing.T, w *World, p *pilot, x *stead) {
	t.Helper()
	arriveAtMooring(t, w, p, x)
	// Facilities and subsequent undocks in these scenarios take place
	// after handing the ship over to the hangar.
	steps(w, p.PortClock.Hold)
}
func TestCitadelHandoff(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "raindrop", 1, 0)
	x := openHaven(t, w, p)
	p.Credits = 1_999_999_999
	for i := range hullCount {
		if supercapital(i) {
			p.deliverHull(i)
		}
	}
	w = checkpointPress(t, w, now)
	p = w.registry[p.ID]
	w.Command(p.ID, Command{Op: "board", Item: 199})
	if p.Active != 199 || !p.Docked || p.Citadel != 0 {
		t.Fatal("legacy gift", p.notices)
	}
	w.Command(p.ID, Command{Op: "undock"})
	w.Command(p.ID, Command{Op: "dock", Mode: "port", Origin: 2})
	if p.Action != "idle" || p.Docked {
		t.Fatal("ordinary station accepted a returning titan")
	}
	w.Command(p.ID, Command{Op: "dock"})
	if p.Action != "spool" || p.voyage.Citadel != x.ID || p.Fix == nil {
		t.Fatal("no route", p.Action, p.notices)
	}
	d := axis3{p.Fix.X, p.Fix.Y, p.Fix.Z}.sub(axis3{x.Pad[0], x.Pad[1], x.Pad[2]}).length()
	if p.Inbound == nil || !p.Inbound.Dock || d-x.rim()-approachRadius(&p.ship) < .54 || math.Abs(d-x.rim()-p.ship.rim()-float64(p.Inbound.Gap)/1000) > .000501 {
		t.Fatal("invalid approach or arrival penetrates structure", d, p.Inbound)
	}
	untilMoored(t, w, p, x)
	if p.here(198) || p.Berths[198] != 2 {
		t.Fatal("remote hull followed")
	}
	w.Command(p.ID, Command{Op: "board", Item: 198})
	if p.Active != 199 {
		t.Fatal("boarding from a remote station")
	}
	var view brief
	if e := json.Unmarshal(w.Details(p.ID, Command{}), &view); e != nil || len(view.Citadels) != 1 || view.Citadels[0].Hours != 8760 || view.Citadels[0].Port != p.berth() {
		t.Fatal("private berth summary", e, view.Citadels)
	}
	visible := false
	for range 10 {
		w.Tick(func(id string, packet []byte) {
			if id == p.ID && strings.Contains(string(packet), `"citadel":`) {
				visible = true
			}
		})
	}
	if !visible {
		t.Fatal("missing private docked feed")
	}
	w = checkpointPress(t, w, now)
	p = w.registry[p.ID]
	if p.Active != 199 || p.Citadel != x.ID || !p.Docked || p.grid.info.Orbit != x.Way {
		t.Fatal("wrong restored berth")
	}
	w.Command(p.ID, Command{Op: "purchase", Item: 3})
	w.Command(p.ID, Command{Op: "board", Item: 3})
	if p.Active != 3 || p.Quays[199] != x.ID || !p.here(199) {
		t.Fatal("hangar", p.notices)
	}
	w = checkpointPress(t, w, now)
	p = w.registry[p.ID]
	w.Command(p.ID, Command{Op: "board", Item: 199})
	if p.Active != 199 || p.Quays[199] != 0 || !p.here(3) {
		t.Fatal("lost parked titan")
	}
	w.Command(p.ID, Command{Op: "undock"})
	post := p.grid.posts[x.ID]
	if p.Docked || p.Citadel != 0 || p.DockName != "" || post == nil || distance(&p.ship, &post.Entity) < .53 {
		t.Fatal("unsafe launch", p.Action, p.notices)
	}
	steps(w, p.PortClock.Hold)
	orderCitadel(w, p, x)
	untilMoored(t, w, p, x)
	t.Log("initial launch, refusal, warp, capture, ship swap, reload, physical egress and return", x.Way, d)
}

func TestCitadelCommission(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "shipwright", 1, 0)
	x := openHaven(t, w, p)
	p.Credits = 1_999_999_999
	w.Command(p.ID, Command{Op: "undock"})
	orderCitadel(w, p, x)
	untilMoored(t, w, p, x)
	n := 0
	for i := range hullCount {
		if !supercapital(i) {
			continue
		}
		balance := p.Credits
		w.Command(p.ID, Command{Op: "purchase", Item: i})
		w.Command(p.ID, Command{Op: "board", Item: i})
		if p.Active != i || balance-p.Credits != codex.Hulls[i].Price {
			t.Fatal("order", i, p.notices)
		}
		w.Command(p.ID, Command{Op: "undock"})
		if p.Docked || p.Citadel != 0 {
			t.Fatal("cast off", i)
		}
		steps(w, p.PortClock.Hold)
		w.Command(p.ID, Command{Op: "dock"})
		untilMoored(t, w, p, x)
		n++
	}
	w = checkpointPress(t, w, now)
	p = w.registry[p.ID]
	for i := range hullCount {
		if !supercapital(i) {
			continue
		}
		f, ok := parseEquipment(p.Equipment.Ships[i])
		if !p.owns(i) || !p.here(i) || !ok || f.Hull != i {
			t.Fatal("not parked", i)
		}
	}
	if n != 14 {
		t.Fatal(n)
	}
}

func TestCitadelAccess(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "host", 1, 0)
	g := slotPilot(t, w, "visitor", 1, 0)
	x := openHaven(t, w, p)
	w.Command(g.ID, Command{Op: "undock"})
	orderCitadel(w, g, x)
	if g.Action != "idle" || len(g.grid.citadelCards(g, *now)) != 0 {
		t.Fatal("private clearance")
	}
	change := func(f func(*stead)) {
		x = w.hub.Yards[x.ID].clone()
		f(x)
		w.hub.publishYard(x)
	}
	change(func(v *stead) { v.Policy = "public"; v.Item, v.Kernel = 5343, 5423 })
	if x.xlCitadel() || x.berthAccess(&w.hub, g, *now) != "" || x.hangarRule(199) == "" {
		t.Fatal("an XL shipyard has a standard capital hangar but cannot admit supercapitals")
	}
	change(func(v *stead) { v.Item, v.Kernel = 5340, 5422; v.Guests = map[string]int{g.ID: -1} })
	orderCitadel(w, g, x)
	if g.Action != "idle" {
		t.Fatal("ignored deny list")
	}
	change(func(v *stead) { v.Policy = "private"; v.Guests[g.ID] = 1 })
	g.Law.Weapons = *now + 30
	orderCitadel(w, g, x)
	if g.Action != "idle" {
		t.Fatal("weapons timer")
	}
	*now += 31
	w.Command(g.ID, Command{Op: "dock", Mode: "citadel", Ref: x.ID, Origin: 2, Item: 9})
	if g.Action != "idle" {
		t.Fatal("stale flight")
	}
	orderCitadel(w, g, x)
	for i := 0; i < 5000 && g.Action != "cross"; i++ {
		w.Tick(nil)
	}
	if g.Action != "cross" {
		t.Fatal("guest refused", g.notices)
	}
	change(func(v *stead) { delete(v.Guests, g.ID) })
	for i := 0; i < 5000 && g.Action == "cross"; i++ {
		w.Tick(nil)
	}
	if g.Docked || g.Action != "idle" || g.grid.info.Orbit != x.Way {
		t.Fatal("revoked during flight")
	}
	change(func(v *stead) { v.Guests[g.ID] = 1 })
	orderCitadel(w, g, x)
	if g.Action != "dock" {
		t.Fatal("no final approach", g.Action, g.notices)
	}
	change(func(v *stead) { delete(v.Guests, g.ID) })
	w.Tick(nil)
	if g.Docked || g.Action != "idle" {
		t.Fatal("revoked at capture")
	}
	change(func(v *stead) { v.Guests[g.ID] = 1 })
	orderCitadel(w, g, x)
	untilMoored(t, w, g, x)
	change(func(v *stead) { v.powerOff(*now) })
	w.Command(g.ID, Command{Op: "purchase", Item: 3})
	if g.owns(3) {
		t.Fatal("offline market")
	}
	change(func(v *stead) { delete(v.Guests, g.ID) })
	w.Command(g.ID, Command{Op: "undock"})
	if g.Docked {
		t.Fatal("exit blocked")
	}
}

func TestCitadelShuttle(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "courier", 1, 0)
	x := openHaven(t, w, p)
	p.deliverHull(199)
	p.deliverHull(198)
	money := p.Credits
	w.Command(p.ID, Command{Op: "board", Item: 199})
	w.Command(p.ID, Command{Op: "undock"})
	w.Command(p.ID, Command{Op: "dock"})
	untilMoored(t, w, p, x)
	port := p.berth()
	out := Command{Op: "shuttle", Origin: port + 1, Item: 198, Value: 1}
	for _, bad := range []Command{
		{Op: "shuttle", Origin: port + 1, Item: 198, Value: 2}, {Op: "shuttle", Origin: port + 1, Item: 198, Value: 1, Ref: x.ID}, {Op: "shuttle", Origin: port + 1, Item: 10, Value: 1}, {Op: "shuttle", Origin: 2, Item: 198, Value: 1}} {
		w.Command(p.ID, bad)
		if p.Shuttle.Total != 0 {
			t.Fatal("accepted stale or unowned target", bad)
		}
	}
	p.Cargo = 1
	w.Command(p.ID, out)
	if p.Shuttle.Total != 0 {
		t.Fatal("freight bypass")
	}
	p.Cargo = 0
	w.Command(p.ID, out)
	w.Tick(nil)
	if p.Shuttle.Ticks == 0 || p.Shuttle.Ticks >= p.Shuttle.Total {
		t.Fatal("missing timed transfer", p.notices)
	}
	w.Command(p.ID, Command{Op: "undock"})
	if !p.Docked {
		t.Fatal("double departure")
	}
	w.Command(p.ID, Command{Op: "shuttle", Mode: "cancel"})
	if p.Shuttle.Total != 0 || p.Active != 199 || p.Citadel != x.ID {
		t.Fatal("cancellation moved assets")
	}
	w.Command(p.ID, out)
	w = checkpointPress(t, w, now)
	p = w.registry[p.ID]
	if p.Shuttle.Total != 0 || p.Active != 199 || p.Citadel != x.ID {
		t.Fatal("logout moved assets")
	}
	w.Command(p.ID, out)
	for range p.Shuttle.Ticks {
		w.Tick(nil)
	}
	if p.Citadel != 0 || p.Active != 198 || p.Quays[199] != x.ID || p.berth() != 1 || p.Berths[199] != port+1 || !p.Docked {
		t.Fatal("passenger transfer", p.Active, p.notices)
	}
	w.Command(p.ID, Command{Op: "shuttle", Origin: 2, Ref: x.ID, Item: 199, Value: port})
	for range p.Shuttle.Ticks {
		w.Tick(nil)
	}
	if p.Active != 199 || p.Quays[199] != 0 || p.Citadel != x.ID || p.Berths[198] != 2 || p.Credits != money {
		t.Fatal("return transfer", p.notices)
	}
	w = checkpointPress(t, w, now)
	p = w.registry[p.ID]
	if p.Citadel != x.ID || p.Active != 199 || p.here(198) {
		t.Fatal("lost custody")
	}
	w.Command(p.ID, out)
	for range p.Shuttle.Ticks {
		w.Tick(nil)
	}
	w.hub.dismissPost(w.hub.Yards[x.ID])
	for range 6 {
		w.Tick(nil)
	}
	if p.Quays[199] != 0 || p.Berths[199] != 2 || !p.here(199) {
		t.Fatal("evacuation failed")
	}
}

// Use a deliberately obstructed bearing through the station after a
// normal undock. The ship must make room with propulsion before aligning.
func TestCitadelRunway(t *testing.T) {
	w := New()
	justiceClock(w)
	p := slotPilot(t, w, "approach", 1, 0)
	z := p.grid
	n := 0
	for i := range hullCount {
		if !supercapital(i) {
			continue
		}
		p.deliverHull(i)
		w.Command(p.ID, Command{Op: "board", Item: i})
		w.Command(p.ID, Command{Op: "undock"})
		if p.Active != i || p.Docked {
			t.Fatal("initial departure", i)
		}
		// A grandfathered hull starts outside the mouth. Test both its
		// unobstructed runway and a pilot who has drifted alongside
		// the actual outer collar before aligning toward the bulkhead.
		if i%2 == 0 {
			body := z.solid()
			up := body.outbound()
			top := body.center.add(body.x.mul(3.94)).add(up.mul(body.model.scale + p.ship.rim() + 2))
			h := body.cast(top, up.mul(-12), p.flightSpace().radius)
			if !h.hit() {
				t.Fatal("missing lip", i)
			}
			pos := top.add(up.mul(.072 - 12*h.fraction))
			if body.occupied(pos, p.flightSpace().radius) {
				t.Fatal("invalid drift", i)
			}
			p.ship.X, p.ship.Y, p.ship.Z = pos.x, pos.y, pos.z
		}
		start := p.position()
		before := p.bumps
		p.course("spool", wayTarget(5))
		p.voyage = transit{To: 5, Frames: 100}
		p.beginAlignment(z.solid().center.sub(start), 0)
		if p.turn.recover {
			n++
			if p.velocity.length() != 0 || p.position() != start || !p.Alignment.Runway {
				t.Fatal("artificial displacement", i)
			}
		}
		for j := 0; j < 8000 && p.Action == "spool"; j++ {
			w.Tick(nil)
		}
		if !p.crossing() || p.bumps != before {
			t.Fatal("wall contact", i, p.Action, p.bumps, p.notices)
		}
		z.dock(p)
	}
	if n < 1 {
		t.Fatal("no obstructions exercised")
	}
	t.Log("wall clearances", n)
}

func TestCitadelCustody(t *testing.T) {
	w := New()
	clock := justiceClock(w)
	p := slotPilot(t, w, "keeper", 1, 0)
	x := openHaven(t, w, p)
	w.Command(p.ID, Command{Op: "undock"})
	orderCitadel(w, p, x)
	untilMoored(t, w, p, x)
	p.deliverHull(198)
	p.deliverHull(199)
	w.Command(p.ID, Command{Op: "board", Item: 199})
	if p.Active != 199 {
		t.Fatal("wrong ship")
	}
	w.hub.dismissPost(x)
	saved := checkpointPress(t, w, clock).registry[p.ID]
	for range 6 {
		w.Tick(nil)
	}
	for _, pilot := range []*pilot{p, saved} {
		if !pilot.Docked || pilot.Citadel != 0 || pilot.Active != 199 || pilot.berth() != 1 || !pilot.here(198) || pilot.Quays[198] != 0 || pilot.Berths[198] != 2 {
			t.Fatal("lost after removal", pilot.berth(), pilot.Citadel)
		}
	}
}

func TestCitadelSecurity(t *testing.T) {
	w, p, now := fleetOwner(t)
	*now += anchorWeek
	r := workRequest{Action: "yardDeploy", Page: "stead", Mode: "private", Planet: 1}
	for _, item := range []int{5334, 5340, 5343} {
		_, v := deckPreview(t, w, p, item, r)
		if v.Quote == nil || !strings.Contains(v.Quote.Blocked, "高安") {
			t.Fatal(item, v.Quote)
		}
	}
	// The high-security XL ban is independent of the sovereignty check.
	w.Command(p.ID, Command{Op: "undock"})
	w.shiftRealm(p, mouth{1, 0}, 10)
	p.grid.dock(p)
	acquire(t, w, p, 5334, 1)
	x := authorizeYard(t, w, p, 5334, r)
	if !x.xlCitadel() || x.Corporation == 0 || x.security() != .2 || x.built(*now) {
		t.Fatal("low security charter", x.Title)
	}
}
