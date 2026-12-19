package sim

import (
	"math"
	"strings"
	"testing"
)

func TestRailAccess(t *testing.T) {
	w := New()
	clock := justiceClock(w)
	p := launchSurvey(t, w, "passenger", 0)
	q := launchSurvey(t, w, "other", 0)
	f := w.hub.createSite(0, recess, 1, *clock)
	f.Clear = 1
	f.Supplied = 2
	w.hub.setSite(f)
	for _, a := range []*pilot{p, q} {
		w.shiftRealm(a, mouth{0, f.Way + 1}, 3)
	}
	key := pickArticle("prize", "permit")
	r := sounding(t, w, p, Command{}, true)
	c := r.Room.Access
	if c == nil || !c.Burns || !c.Source || c.Item != key || c.Held != 0 || r.Room.Parcel[key] != 1 {
		t.Fatalf("pass policy %+v", c)
	}
	step := Command{Mode: "step", Ref: f.ID, Value: key}
	loot := Command{Mode: "loot", Ref: f.ID}
	sounding(t, w, p, step, false)
	freight := p.Freight
	n := p.Capacity
	p.Capacity = p.loaded()
	before := p.Load.litres()
	rej := sounding(t, w, p, loot, false)
	if !rej.Room.Spoils || p.Load.litres() != before || p.Freight != freight {
		t.Fatal("partial transfer")
	}
	p.Capacity = n
	got := sounding(t, w, p, loot, true)
	if p.Load[key] != 1 || got.Room.Access.Source || got.Room.Access.Held != 1 {
		t.Fatal("pass not loaded")
	}
	sounding(t, w, q, loot, false)
	sounding(t, w, q, step, false)
	bad := step
	bad.Value = 0
	sounding(t, w, p, bad, false)
	p.Energy = 0
	sounding(t, w, p, step, false)
	if p.Load[key] != 1 {
		t.Fatal("failed activation burned code")
	}
	p.Energy = 100
	sounding(t, w, p, step, true)
	if p.Load[key] != 0 || p.Action != "spool" {
		t.Fatal("should consume at activation")
	}
	p.grid.command(p, Command{Op: "stop"})
	sounding(t, w, p, step, false)
	if p.Load[key] != 0 {
		t.Fatal("aborted leg refunded")
	}
	if !p.rewardCargo(key, 1) {
		t.Fatal("reload")
	}
	sounding(t, w, p, step, true)
	finishReach(t, w, p, f.Way+2)
	deckReload(t, w)
}
func TestRailInspection(t *testing.T) {
	w := New()
	clock := justiceClock(w)
	p := launchSurvey(t, w, "code", 0)
	f := w.hub.createSite(0, compound, 4, *clock)
	f.Clear = 1
	f.Supplied = 2
	w.hub.setSite(f)
	w.shiftRealm(p, mouth{0, f.Way + 1}, 3)
	key := pickArticle("prize", "permit")
	if f.Credential != -1 {
		t.Fatal(f.Credential)
	}
	got := sounding(t, w, p, Command{Mode: "loot", Ref: f.ID}, true)
	if got.Room.Access.Burns || p.Load[key] != 1 {
		t.Fatal("inspection")
	}
	sounding(t, w, p, Command{Mode: "step", Ref: f.ID}, true)
	finishReach(t, w, p, f.Way+2)
	if p.Load[key] != 1 {
		t.Fatal("inspection consumed cargo")
	}
	b := w.hub.createSite(0, skirmish, 2, *clock).patrolCache(1)
	if b[key] != 1 {
		t.Fatal("missing independent reserve")
	}
	if msg := p.stowReward(stockpile{key: math.MaxInt}); !strings.Contains(msg, "堆叠") {
		t.Fatal("stack", msg)
	}
	deckReload(t, w)
}
