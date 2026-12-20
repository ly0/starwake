package sim

import (
	"bytes"
	"strings"
	"testing"
)

func TestHandoverChange(t *testing.T) {
	w := New()
	justiceClock(w)
	p, q := berthwatchPair(t, w)
	if w.ChangeFleet("offline", "join") == "" || w.ChangeFleet(p.ID, "medical") == "" || p.Change != (handover{}) {
		t.Fatal("invalid changes admitted")
	}
	if why := w.ChangeFleet(p.ID, "join"); why != "" {
		t.Fatal(why)
	}
	held := handover{"join", 50}
	if p.Change != held || p.PortClock != (portClock{}) || q.Change != (handover{}) || p.receiving() {
		t.Fatal("join state", p.Change, p.PortClock)
	}
	if !bytes.Contains(p.Self.packet(true), []byte(`"change":{"cause":"join","left":50}`)) || bytes.Contains(q.Self.packet(true), []byte(`"change"`)) {
		t.Fatal("owner packet")
	}
	for _, c := range []Command{guidedDeparture(p), {Op: "undock"}, {Op: "board", Item: 1}, {Op: "leaveShip"}, {Op: "starter"}} {
		w.Command(p.ID, c)
		if !p.Docked || p.inCapsule() || p.Change != held || p.Class != 0 {
			t.Fatal("acted while held", c, p.Class, p.notices)
		}
	}
	steps(w, 49)
	if !strings.Contains(w.ChangeFleet(p.ID, "leave"), "0.2 秒") || p.handoffLeft() != 1 {
		t.Fatal("wrong boundary", p.Change)
	}
	w.Command(p.ID, Command{Op: "undock"})
	if !p.Docked {
		t.Fatal("early departure")
	}
	steps(w, 1)
	w.Command(p.ID, guidedDeparture(p))
	if p.Docked || p.Change != (handover{}) || !p.sheltered() || p.handoffLeft() != 50 || w.ChangeFleet(p.ID, "leave") == "" {
		t.Fatal("handover to berth", p.Change, p.PortClock, p.notices)
	}
	steps(w, 50)
	if w.ChangeFleet(p.ID, "leave") != "" || p.PortClock.Guard != 100 || p.Change.Cause != "leave" {
		t.Fatal("separate protection", p.notices, p.Change, p.PortClock)
	}
	w.Command(p.ID, Command{Op: "move", X: 14, Y: 15, Z: -3})
	if p.sheltered() || p.Change.Left != 50 || p.Action != "move" {
		t.Fatal("clear guard", p.PortClock, p.Change, p.Action)
	}
}

func TestHandoverGate(t *testing.T) {
	for _, loss := range []bool{false, true} {
		w := New()
		now := justiceClock(w)
		p := onSurvey(t, w, "passing", 0, gateGrid(0, 16))
		z := p.grid
		e := &z.gate
		p.ship.X, p.ship.Y, p.ship.Z = e.X, e.Y, e.Z+e.rim()+1.4
		p.rest()
		if err := w.ChangeFleet(p.ID, "team"); err != "" {
			t.Fatal(err)
		}
		if loss {
			steps(w, 4)
			z.loseShip(p, &Entity{ID: "raider", Name: "游掠者"}, *now)
			if !p.inCapsule() || p.Change != (handover{"loss", 50}) || p.TransferUntil != *now+10 {
				t.Fatal("ship loss", p.Change)
			}
		}
		w.Command(p.ID, gateOrderForTest(0, 16, false))
		steps(w, 49)
		if p.sector != 0 || p.Action != "jump" || p.Change.Left != 1 {
			t.Fatal("gate hold", loss, p.Action, p.notices, p.sector, p.Change)
		}
		steps(w, 1)
		if p.sector != 16 || p.GateWait != 50 || p.Change != (handover{}) || p.TransferUntil != 0 || w.ChangeFleet(p.ID, "seat") == "" {
			t.Fatal("gate admission", loss, p.sector, p.GateWait, p.Change, p.notices)
		}
	}
}

func TestHandoverPodWarp(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := join(t, w, "evacuee", 0)
	p.grid.loseShip(p, &Entity{ID: "scout", Name: "侦察机"}, *now)
	w.Command(p.ID, gateOrderForTest(0, 16, false))
	if !p.inCapsule() || p.Action != "spool" || p.Change != (handover{"loss", 50}) || p.voyage.After != "jump" {
		t.Fatal("capsule cannot flee", p.Action, p.Change, p.notices)
	}
}

func TestHandoverSave(t *testing.T) {
	for _, gap := range []int64{0, 4, 9, 10, 27} {
		w := New()
		now := justiceClock(w)
		p, _ := berthwatchPair(t, w)
		if why := w.ChangeFleet(p.ID, "seat"); why != "" {
			t.Fatal(why)
		}
		v := screenReload(t, w, now, gap)
		b := v.registry[p.ID]
		want := max(0, 50-5*int(gap))
		if b.handoffLeft() != want || b.Change.Left != want || (b.changeUntil == 0) != (want == 0) || (b.Change.Cause == "seat") != (want > 0) {
			t.Fatal("restart", gap, b.Change, b.changeUntil)
		}
		if want > 0 {
			steps(v, want-1)
			if b.handoffLeft() != 1 {
				t.Fatal("elapsed twice", gap, b.Change)
			}
			steps(v, 1)
		}
		if b.Change != (handover{}) || v.ChangeFleet(b.ID, "team") != "" {
			t.Fatal("not released", gap, b.Change)
		}
	}
	var p pilot
	for _, corrupt := range []changeRecord{
		{handover{"unknown", 50}, 10000}, {handover{"seat", 0}, 10000}, {handover{"join", 51}, 10000}, {handover{"leave", -1}, 10000},
		{handover{"pod", 25}, 0}, {handover{"medical", 1}, 1 << 53},
	} {
		if p.restoreChange(corrupt, 5000) {
			t.Fatal("accepted malformed state", corrupt)
		}
	}
	p.TransferUntil = 12
	if !p.restoreChange(changeRecord{}, 7150) || p.Change != (handover{"board", 25}) || p.changeUntil != 12000 {
		t.Fatal("migration", p.Change)
	}
	p.ageHandover(11999, 0)
	if p.handoffLeft() != 1 {
		t.Fatal("fraction", p.Change)
	}
	p.ageHandover(12000, 0)
	if p.TransferUntil != 0 || p.Change != (handover{}) {
		t.Fatal("expiry", p.Change)
	}
}

func TestHandoverConsent(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p, q := berthwatchPair(t, w)
	w.Command(p.ID, Command{Op: "undock"})
	w.Command(p.ID, Command{Op: "duel", Origin: 2, Target: q.ID, Mode: "offer"})
	if q.Invite.Until <= *now || !p.sheltered() {
		t.Fatal("offer", q.Invite, p.notices, p.PortClock)
	}
	reply := Command{Op: "duel", Origin: 2, Target: p.ID, Mode: "accept", Ref: q.Invite.Until}
	bad := reply
	bad.Ref++
	w.Command(q.ID, bad)
	if q.Invite.Until == 0 || p.Law.right(q.ID, *now) {
		t.Fatal("unconfirmed")
	}
	w.Command(q.ID, reply)
	if !p.Law.right(q.ID, *now) || !q.Law.right(p.ID, *now) || q.Invite.Until != 0 {
		t.Fatal("unanswered", p.notices, q.notices)
	}
	w.Command(q.ID, Command{Op: "lock", Origin: 2, Target: p.ID})
	if q.contactFor(p.ID) != nil || p.grid.scannable(q, &p.ship) || !p.sheltered() || p.PortClock.Hold != 50 {
		t.Fatal("consent bypassed guard", p.PortClock)
	}
	w.Command(p.ID, Command{Op: "lock", Origin: 2, Target: q.ID})
	if !p.grid.scannable(q, &p.ship) || p.sheltered() || p.PortClock.Hold != 50 {
		t.Fatal("fired from shelter", p.notices, p.PortClock)
	}
}
