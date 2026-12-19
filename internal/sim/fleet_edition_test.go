package sim

import (
	"encoding/json"
	"testing"
)

func TestFleetEditionProfileRoundTrip(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "fleet-sentinel", 0, 0)
	p.deliverHull(199)
	w.Command(p.ID, leaveAt(p))
	if !p.inCapsule() {
		t.Fatal("test setup", p.notices)
	}
	legacy := p.profile()
	legacy.FleetEdition = 0
	legacy.Career.Active = firstCapsuleClass
	legacy.Career.LastShip = 200 // the last Titan, not an old capsule
	blob := legacy.encode()
	reload := func(data []byte) *pilot {
		w = New()
		now = justiceClock(w)
		if err := w.JoinClient(p.ID, p.ship.Name, -1, data, "s3", 158); err != nil {
			t.Fatal(err)
		}
		return w.registry[p.ID]
	}
	p = reload(blob)
	if !p.inCapsule() || p.Class != capsuleClass || p.owns(200) || p.Class != p.ship.Class || p.LastShip != 200 || !p.owns(199) {
		t.Fatal("old capsule became a ship or last ship changed")
	}
	p = reload(w.Save(p.ID))
	if !p.inCapsule() || p.owns(200) {
		t.Fatal("not idempotent")
	}
	*now += 100
	p.deliverHull(200)
	w.Command(p.ID, Command{Op: "board", Item: 200})
	if p.Active != 200 || p.inCapsule() {
		t.Fatal("new corvette", p.notices)
	}
	p = reload(w.Save(p.ID))
	if p.inCapsule() || p.Active != 200 || !p.owns(200) || !p.owns(199) || p.ship.Class != p.Active {
		t.Fatal("new hull became a capsule")
	}
	newer := p.profile()
	newer.FleetEdition++
	other := New()
	if err := other.Join(p.ID, p.ship.Name, -1, newer.encode()); err == nil {
		t.Fatal("accepted unsupported profile")
	}
	_, shared := w.Checkpoint()
	var l ledger
	if json.Unmarshal(shared, &l) != nil || l.FleetEdition != fleetEdition {
		t.Fatal("shared version missing")
	}
	l.FleetEdition++
	if other.Restore(l.encode(), nil) == nil {
		t.Fatal("accepted unsupported universe")
	}
}

func TestFleetEditionHistory(t *testing.T) {
	leg := travelLeg{Hull: 200}
	s := profile{Career: &career{Active: 199, LastShip: 200, Escape: &escapeReport{Hull: 200}, Travel: &travelBook{
		Legs: []travelLeg{leg, {Hull: 199}}, First: [passageSeals]*travelLeg{{Hull: 200}}, LongFold: &travelLeg{Hull: 200}, LongJump: &travelLeg{Hull: 200}},
		Times: map[int]raceTime{0: {Class: 200}, 1: {Class: 199}}},
		PortCalls: &portBook{Entries: []portCall{{Hull: 200, Boarded: 200}, {Hull: 199, Boarded: 201}}}}
	l := ledger{Podium: podium{0: {{raceTime: raceTime{Class: 200}}, {raceTime: raceTime{Class: 199}}}}, Losses: map[string][]*lossLog{"pilot": {{Mode: "medical", Hull: 200, Sources: []blow{{Hull: 199}, {Hull: 200}}}, {Hull: 199}}}}
	for range 2 {
		if !s.readFleet() || !l.readFleet() {
			t.Fatal("reject history")
		}
		c := s.Career
		b := c.Travel
		a := s.PortCalls.Entries
		losses := l.Losses["pilot"]
		for _, class := range []int{c.Escape.Hull, b.Legs[0].Hull, b.LongFold.Hull, b.LongJump.Hull, b.First[0].Hull, c.Times[0].Class, a[0].Hull, a[1].Boarded - 1, losses[0].Hull, losses[0].Sources[1].Hull, l.Podium[0][0].Class} {
			if class != capsuleClass {
				t.Fatal("unmigrated capsule", class)
			}
		}
		for _, class := range []int{c.Active, c.LastShip - 1, b.Legs[1].Hull, c.Times[1].Class, a[0].Boarded - 1, a[1].Hull, losses[1].Hull, losses[0].Sources[0].Hull, l.Podium[0][1].Class} {
			if class != 199 {
				t.Fatal("altered regular ship", class)
			}
		}
	}
}
