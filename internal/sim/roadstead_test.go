package sim

import "testing"

func openMoor(t *testing.T, w *World, p *pilot, k int) *stead {
	t.Helper()
	acquire(t, w, p, k, 1)
	doDeck(t, w, p, k, workRequest{Action: "load", Count: 1})
	p.grid.command(p, Command{Op: "undock"})
	toPlanet(t, w, p)
	return authorizeYard(t, w, p, k, workRequest{Action: "yardDeploy", Mode: "public"})
}
func TestMoorService(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "sails", 0, 0)
	b := slotPilot(t, w, "near", 0, 0)
	b.grid.command(b, Command{Op: "undock"})
	toPlanet(t, w, b)
	for _, k := range []int{7067, 7094, 6606} {
		acquire(t, w, p, k, 1)
		doDeck(t, w, p, k, workRequest{Action: "load", Count: 1})
	}
	x := openMoor(t, w, p, 5006)
	q := workRequest{Action: "rackMount", Page: "survey", Slot: 2, Mode: "cargo"}
	denyDeck(t, w, p, 7067, q)
	*now += 60
	if w.hub.Yards[x.ID].offersFitting(&w.hub, b.grid, b, *now) {
		t.Fatal("other pilot can use depot")
	}
	denyDeck(t, w, b, 7067, q)
	denyDeck(t, w, p, 7067, workRequest{Action: "rackMount", Slot: 2, Mode: "buy"})
	denyDeck(t, w, p, 0, workRequest{Action: "supplyScan"})
	p.Hull, p.Shield, p.Energy = 10, 7, 2
	ticket, report := deckPreview(t, w, p, 7067, q)
	if report.Service == nil || report.Service.ID != x.ID || report.Quote.Service != x.ID {
		t.Fatal(report.Service, report.Quote)
	}
	p.ship.Y += 4
	badDeck(t, w, p, ticket)
	if p.Load[7067] != 1 {
		t.Fatal("cargo moved at a distance")
	}
	p.ship.Y -= 4
	p.Law.Weapons = *now + 3
	badDeck(t, w, p, ticket)
	*now += 4
	p.survey = &surveyFlight{Until: *now + 2}
	badDeck(t, w, p, ticket)
	p.survey = nil
	doDeck(t, w, p, 7067, q)
	if !p.instrument("scanner") || p.Hull != 10 || p.Shield != 7 || p.Energy != 2 || p.Load[7067] != 0 {
		t.Fatal("space refit restored ship", p.Energy, p.Hull, p.Load)
	}
	doDeck(t, w, p, 7094, q)
	if p.Load[7067] != 1 || p.Load[7094] != 0 || p.Equipment.Instruments[0][2] != 7094 || w.hub.Yards[x.ID].MaxAge != *now+30*86400 {
		t.Fatal("field swap")
	}
	q.Action = "rackLeave"
	doDeck(t, w, p, 7094, q)
	if p.Load[7094] != 1 || p.Equipment.Instruments[0][2] != 0 {
		t.Fatal("dismount")
	}
	u := workRequest{Action: "bayIn", Count: 1}
	denyDeck(t, w, p, 6606, u)
	u.Mode = "cargo"
	doDeck(t, w, p, 6606, u)
	out := workRequest{Action: "bayOut", Node: p.Bay.Units[0].Serial}
	if p.Load[6606] != 0 {
		t.Fatal("cargo")
	}
	oldFreight := p.Freight
	p.Freight += p.room()
	denyDeck(t, w, p, 6606, out)
	p.Freight = oldFreight
	doDeck(t, w, p, 6606, out)
	if len(p.Bay.Units) > 0 || p.Load[6606] != 1 {
		t.Fatal("repack")
	}
	deckReload(t, w)
}
