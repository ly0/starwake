package sim

import (
	"encoding/json"
	"testing"
)

func viewCabinet(t *testing.T, w *World, p *pilot, id int64) yardDetails {
	t.Helper()
	_, v := deckPreview(t, w, p, 0, workRequest{Page: "stead", Ticket: id})
	raw, e := json.Marshal(v.Pages["stead"])
	var d yardDetails
	if e != nil || json.Unmarshal(raw, &d) != nil {
		t.Fatal("cannot read storage query")
	}
	return d
}
func TestCabinetConsent(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "sign", 0, 0)
	b := slotPilot(t, w, "guest", 0, 0)
	acquire(t, w, p, 5024, 1)
	x := authorizeYard(t, w, p, 5024, workRequest{Action: "yardDeploy", Mode: "public"})
	id := x.ID
	if !x.Indoor || x.Policy != "private" || x.MaxAge != 0 || x.Way != 0 || !x.AutoLock || x.Finish != *now || !x.built(*now) {
		t.Fatal("indoor deployment", x)
	}
	steps(w, 40)
	if p.grid.posts[id] != nil || p.grid.objects[postID(id)] != nil {
		t.Fatal("physical phantom")
	}
	if v := viewCabinet(t, w, b, id); v.Current != nil || len(v.List) != 0 || v.Settings != nil {
		t.Fatal("leaked private cabinet", v.Current)
	}
	issue := func(a string, n int) workRequest { return workRequest{Action: a, Count: n, Ticket: id} }
	allow := issue("yardGuest", 0)
	allow.Aim = b.ID
	allow.Slot = 1
	doDeck(t, w, p, 0, allow)
	acquire(t, w, p, 6606, 12)
	doDeck(t, w, p, 6606, issue("yardKeep", 12))
	if v := viewCabinet(t, w, b, id); v.Current == nil || !v.Current.Here || v.Current.MobileRef != "" || !v.Current.Allowed || v.Settings.Seals[6606] != 12 || len(v.Settings.Guests) != 0 || len(v.Settings.Register) > 0 || v.Locker[6606] != 12 {
		t.Fatal("guest view", v.Current, v.Settings)
	}
	denyDeck(t, w, b, 6606, issue("yardFree", 2))
	denyDeck(t, w, b, 6606, issue("yardTake", 1))
	doDeck(t, w, p, 6606, issue("yardFree", 9))
	denyDeck(t, w, b, 6606, issue("yardTake", 10))
	stale, _ := deckPreview(t, w, b, 6606, issue("yardTake", 5))
	if stale.Target == "" {
		t.Fatal("eligible withdrawal not quoted")
	}
	allow.Slot = -1
	doDeck(t, w, p, 0, allow)
	badDeck(t, w, b, stale)
	denyDeck(t, w, b, 6606, issue("yardTake", 1))
	allow.Slot = 1
	doDeck(t, w, p, 0, allow)
	badDeck(t, w, b, stale)
	v := doDeck(t, w, b, 6606, issue("yardTake", 5))
	if v.Stock[6606] != 5 {
		t.Fatal(v.Stock)
	}
	doDeck(t, w, p, 6606, issue("yardLock", 2))
	doDeck(t, w, p, 0, issue("yardAuto", 0))
	doDeck(t, w, b, 6606, issue("yardKeep", 5))
	w = deckReload(t, w)
	p = w.registry["sign"]
	b = w.registry["guest"]
	owned := viewCabinet(t, w, p, id)
	log := owned.Settings.Register
	if owned.Locker[6606] != 12 || owned.Settings.Seals[6606] != 5 || owned.Settings.AutoLock || len(log) != 10 || log[9].Balance != 12 || log[9].Locked != 5 || log[9].By != "guest" {
		t.Fatalf("ledger after restart %+v", log)
	}
	dockAt(t, w, b, roleIndex(0, 2))
	denyDeck(t, w, b, 6606, issue("yardTake", 1))
	if v := viewCabinet(t, w, b, id); v.Current != nil {
		t.Fatal("guest can access another branch")
	}
	w.Command(p.ID, Command{Op: "undock"})
	denyDeck(t, w, p, 6606, issue("yardTake", 1))
	if v := viewCabinet(t, w, p, id); v.Current.Here {
		t.Fatal("outdoors")
	}
	dockAt(t, w, p, 0)
	doDeck(t, w, p, 6606, issue("yardFree", 5))
	doDeck(t, w, p, 6606, issue("yardTake", 12))
	*now += custodyAge - 1
	denyDeck(t, w, p, 0, issue("yardScoop", 0))
	*now++
	ret := doDeck(t, w, p, 0, issue("yardScoop", 0))
	if w.hub.Yards[id] != nil || ret.Stock[5024] != 1 || ret.Stock[6606] != 12 {
		t.Fatal("packaging", ret.Stock)
	}
}

func TestCabinetValidation(t *testing.T) {
	w, p, now := fleetOwner(t)
	for _, k := range []int{5024, 5025, 5027} {
		acquire(t, w, p, k, 1)
		x := authorizeYard(t, w, p, k, workRequest{Action: "yardDeploy", Mode: "private"})
		y := x.clone()
		for i := 0; i < recordLimit+4; i++ {
			y.addRecord(*now+int64(i), p.ID, "yardAuto", 0, 0, "")
		}
		if len(y.Register) != recordLimit || y.Register[0].At != *now+4 || len(x.Register) != 1 || !y.checkRecord(w.hub.names) {
			t.Fatal("history rollover")
		}
		y.Seals.add(6606, 1)
		if y.checkRecord(w.hub.names) {
			t.Fatal("seal without stock")
		}
		y = x.clone()
		y.Register[0].By = "absent"
		if y.checkRecord(w.hub.names) {
			t.Fatal("unknown actor")
		}
		y = x.clone()
		y.Register[0].Type = 6606
		if y.checkRecord(w.hub.names) {
			t.Fatal("deposit record without quantity")
		}
		y = x.clone()
		y.MaxAge = *now + 100
		if y.checkRecord(w.hub.names) {
			t.Fatal("indoor timer")
		}
	}
	deckReload(t, w)
}
