package sim

import (
	"encoding/json"
	"reflect"
	"testing"
)

func readyPicket(t *testing.T) (*World, *pilot, *int64, workRequest) {
	t.Helper()
	w, p, now := fleetOwner(t)
	x := customsLanding(t, w, p, now, 3)
	acquire(t, w, p, ringRack, 2)
	acquire(t, w, p, ringRound, 90)
	cmd := workRequest{Page: "planet", Planet: 3, Ticket: x.ID, Action: "ringDeploy"}
	denyDeck(t, w, p, ringRack, cmd)
	signPlanet(t, w, p, now, x)
	stranger := slotPilot(t, w, "foreign", 0, 0)
	acquire(t, w, stranger, ringRack, 1)
	denyDeck(t, w, stranger, ringRack, cmd)
	h := &w.hub
	read := func() *orbitalBattery { return h.district(0, 3).Batteries[0] }
	before := h.Markets.Investors[p.ID].kits(0)[ringRack]
	stale, _ := deckPreview(t, w, p, ringRack, cmd)
	if stale.Target == "" || read() != nil {
		t.Fatal("not a preview")
	}
	doDeck(t, w, p, ringRack, cmd)
	w.Command(p.ID, stale)
	denyDeck(t, w, p, ringRack, cmd)
	a := read()
	stock := h.Markets.Investors[p.ID].kits(0)
	if a == nil || stock[ringRack] != before-1 || a.Ready != *now+ringWarmup || a.Mode != stayCold {
		t.Fatal("deployment accounting")
	}
	cmd.Action, cmd.Ticket, cmd.Count = "ringLoad", a.ID, 20
	denyDeck(t, w, p, ringRound, cmd)
	*now += ringWarmup
	cmd.Count = ringLimit() + 1
	denyDeck(t, w, p, ringRound, cmd)
	cmd.Count = 20
	denyDeck(t, w, p, ringRound+1, cmd)
	denyDeck(t, w, stranger, ringRound, cmd)
	doDeck(t, w, p, ringRound, cmd)
	denyDeck(t, w, p, ringRound, cmd)
	cmd.Action, cmd.Node, cmd.Count = "ringOrder", blockade, 0
	denyDeck(t, w, p, 0, cmd)
	cmd.Node = lawOnly
	doDeck(t, w, p, 0, cmd)
	*now += ringReload()
	if read().Ammo != 20 || read().Mode != lawOnly || h.Markets.Investors[p.ID].kits(0)[ringRound] != 70 {
		t.Fatal("magazine")
	}
	return w, p, now, cmd
}

func TestDistrictBattery(t *testing.T) {
	w, p, now, cmd := readyPicket(t)
	u := aboveOrbit(t, w, "wanderer", 3)
	z := u.grid
	h := &w.hub
	read := func() *orbitalBattery { return h.district(0, 3).Batteries[0] }
	steps(w, 6)
	ring := z.pickets[0]
	if ring == nil || z.objects[ring.ID] != &ring.Entity || z.pickets[1] != nil || ring.target != nil || ring.Machinery != "armed" {
		t.Fatal("missing or aggressive battery", ring)
	}
	// A peaceful visitor can leave the ship at a wilderness site.
	e := rollOut(t, w, u)
	e.At = e.world.Sites[2].At
	e.stage("air")
	e.Height = e.world.Sites[2].H + footHeight + 18
	e.Auto = false
	e.clearOrders()
	z.landingRadio(e)
	radio(w, u, "gear")
	steps(w, 33)
	if e.Phase != "ground" || !e.Seen.FieldSet {
		t.Fatal("wilderness", e.Phase, e.Surface)
	}
	*now += ringWarning + 10
	steps(w, 5)
	if z.publicAir(u).Alert != nil || read().Ammo != 20 {
		t.Fatal("fired on legal bystander")
	}
	u.Law.Suspect = *now + 700
	steps(w, 5)
	a := z.publicAir(u)
	if a.Alert == nil || a.Alert.Left != int(ringWarning) || a.Ports == nil || !a.Ports.Risky || a.Ports.Guns != 1 {
		t.Fatal("no warning", a.Alert, a.Ports, ring, u.position(), u.Law, z.wallRight(&u.ship, *now))
	}
	*now += ringWarning - 1
	steps(w, 5)
	if read().Ammo != 20 || z.publicAir(u).Alert.Left != 1 {
		t.Fatal("fired early")
	}
	// Disarming, target clearance, loss of power or leaving the grid
	// during the warning must release the lock without consuming a round.
	u.Law.Suspect = 0
	steps(w, 5)
	if ring.target != nil || z.publicAir(u).Alert != nil {
		t.Fatal("retained clearance")
	}
	u.Law.Suspect = *now + 720
	steps(w, 5)
	cmd.Node = stayCold
	doDeck(t, w, p, 0, cmd)
	*now += ringWarning + 1
	steps(w, 6)
	if ring.target != nil || read().Ammo != 20 {
		t.Fatal("held fire")
	}
	cmd.Node = lawOnly
	doDeck(t, w, p, 0, cmd)
	steps(w, 5)
	if ring.target == nil {
		t.Fatal("absent lock")
	}
	prior := w.Freeze()
	*now += ringWarning
	steps(w, 5)
	if read().Ammo != 19 || read().Hot <= *now || len(z.wallFlights) != 1 {
		t.Fatal("no guided shot", read(), len(z.wallFlights))
	}
	// A live missile that loses authorization is spent and harmless.
	hp := u.Hull + u.Shield
	u.Law.Suspect = 0
	steps(w, 23)
	if u.nearFlight == nil || u.Hull+u.Shield != hp || read().Ammo != 19 {
		t.Fatal("reacquired neutral")
	}
	_, data := prior()
	var prev ledger
	if json.Unmarshal(data, &prev) != nil || prev.district(0, 3).Batteries[0].Ammo != 20 {
		t.Fatal("mutated last save")
	}
	u.Law.Suspect = *now + 700
	*now += 10
	steps(w, 5)
	*now += ringWarning
	for i := 0; i < 48 && !u.inCapsule(); i++ {
		*now++
		steps(w, 5)
	}
	if !u.inCapsule() || u.nearFlight != nil || u.Escape == nil || u.Escape.Record == 0 || read().Ammo >= 19 {
		t.Fatal("defense did not cause normal hull loss", read(), u.Hull, u.Shield, u.nearFlight != nil, u.Escape)
	}
	used := read().Ammo
	*now += 40
	steps(w, 17)
	if read().Ammo != used || ring.target != nil {
		t.Fatal("targeted pod")
	}
	restored := deckReload(t, w)
	if !reflect.DeepEqual(restored.hub.district(0, 3), h.district(0, 3)) {
		t.Fatal("lost missile record")
	}
}

func TestDistrictPicketEscape(t *testing.T) {
	w, p, now, cmd := readyPicket(t)
	u := aboveOrbit(t, w, "recon", 3)
	steps(w, 6)
	u.Law.Suspect = *now + 500
	rollOut(t, w, u)
	steps(w, 5)
	radio(w, u, "evac")
	if u.nearFlight != nil || u.Descent != nil {
		t.Fatal("evac denied")
	}
	transfer(t, w, u, 0)
	*now += 120
	steps(w, 5)
	h := &w.hub
	if h.district(0, 3).Batteries[0].Ammo != 20 || u.inCapsule() {
		t.Fatal("fired at departed hull")
	}
	cmd.Node = stayCold
	doDeck(t, w, p, 0, cmd)
	cmd.Action = "ringReturn"
	doDeck(t, w, p, 0, cmd)
	if h.district(0, 3).Batteries[0] != nil || h.Markets.Investors[p.ID].kits(0)[ringRound] != 90 || h.Markets.Investors[p.ID].kits(0)[ringRack] != 2 {
		t.Fatal("equipment return")
	}
	denyDeck(t, w, p, 0, cmd)
}

func TestDistrictPicketHull(t *testing.T) {
	w, p, now, cmd := readyPicket(t)
	h := &w.hub
	v := aboveOrbit(t, w, "gunner", 3)
	z := v.grid
	steps(w, 6)
	r := z.pickets[0]
	read := func() *orbitalBattery { return h.district(0, 3).Batteries[0] }
	if r == nil || !z.resolveCivil(v, &r.Entity, ringShield+3, "pulse", &v.ship) {
		t.Fatal("no damage dispatch")
	}
	if read().Wounds != ringShield+3 || r.Shield != 0 || r.HP != ringHull-3 {
		t.Fatal("wrong hull", read(), r.HP, r.Shield)
	}
	cmd.Node = stayCold
	doDeck(t, w, p, 0, cmd)
	cmd.Action = "ringRepair"
	denyDeck(t, w, p, 0, cmd)
	*now += ringQuiet
	cmd.Action = "ringReturn"
	denyDeck(t, w, p, 0, cmd)
	cmd.Action = "ringRepair"
	before := p.Credits
	doDeck(t, w, p, 0, cmd)
	steps(w, 6)
	if read().Wounds != 0 || r.HP != ringHull || r.Shield != ringShield || before-p.Credits != 5*(ringShield+3) {
		t.Fatal("repair")
	}
	cmd.Action = "ringReturn"
	stale, _ := deckPreview(t, w, p, 0, cmd)
	if stale.Target == "" {
		t.Fatal("no return")
	}
	z.resolveCivil(v, &r.Entity, ringShield+ringHull, "pulse", &v.ship)
	w.Command(p.ID, stale)
	steps(w, 9)
	if read() != nil || z.pickets[0] != nil || z.objects[r.ID] != nil || h.Markets.Investors[p.ID].kits(0)[ringRack] != 1 {
		t.Fatal("destroyed launcher returned")
	}
	if deckReload(t, w).hub.district(0, 3).Batteries[0] != nil {
		t.Fatal("resurrected launcher")
	}
}

func TestDistrictPicketDiplomacy(t *testing.T) {
	w, p, now, _ := readyPicket(t)
	h := &w.hub
	v := aboveOrbit(t, w, "scout", 3)
	d := *h.district(0, 3)
	x := *d.Batteries[0]
	x.Mode, d.Port = blockade, ownUse
	if h.foreignShip(&d, &x, v, *now) {
		t.Fatal("interdicted peaceful high-security space")
	}
	d.Realm = 0
	for d.Realm < SectorCount && territorySecurity(d.Realm) > 0 {
		d.Realm++
	}
	if d.Realm == SectorCount || !h.foreignShip(&d, &x, v, *now) {
		t.Fatal("no unauthorized target in null security")
	}
	d.Port = publicUse
	if h.foreignShip(&d, &x, v, *now) {
		t.Fatal("public berth")
	}
	p.Law.Suspect, v.Law.Suspect = *now+600, *now+600
	if !h.foreignShip(&d, &x, v, *now) || h.foreignShip(&d, &x, p, *now) {
		t.Fatal("suspect or friendly fire")
	}
	steps(w, 6)
	z := v.grid
	if z.pickets[0] == nil || z.pickets[0].target == nil {
		t.Fatal("missing acquisition")
	}
	h.releaseLandings(d.Owner)
	*now += ringWarning + 1
	steps(w, 6)
	after := h.district(0, 3)
	if after.Owner != 0 || after.Batteries[0].Mode != stayCold || after.Batteries[0].Ammo != 20 || z.pickets[0].target != nil || z.pickets[0].Machinery != "offline" {
		t.Fatal("fire after disband")
	}
}

func TestDistrictPicketHoldDuringSalvo(t *testing.T) {
	w, p, now, cmd := readyPicket(t)
	v := aboveOrbit(t, w, "range", 3)
	v.Law.Suspect = *now + 600
	z := v.grid
	read := func() *orbitalBattery { return w.hub.district(0, 3).Batteries[0] }
	steps(w, 6)
	cmd.Node = stayCold
	standDown, _ := deckPreview(t, w, p, 0, cmd)
	if standDown.Target == "" {
		t.Fatal("no stand down")
	}
	*now += ringWarning
	steps(w, 5)
	if read().Ammo != 19 || len(z.wallFlights) != 1 {
		t.Fatal("no launch")
	}
	before := v.Hull + v.Shield
	w.Command(p.ID, standDown)
	if read().Mode != stayCold || read().Ammo != 19 {
		t.Fatal("could not stand down after launch")
	}
	*now += 20
	steps(w, 25)
	if z.ringThreat(v, *now) != nil || v.Hull+v.Shield != before || read().Ammo != 19 {
		t.Fatal("held shot struck")
	}
}
