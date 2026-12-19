package sim

import (
	"encoding/json"
	"testing"
)

const northColdPort = 1421 + 19*SectorCount

func readSurvey(t *testing.T, r *rig) ([]marketBid, *merchantLot) {
	t.Helper()
	var reply struct {
		Markets []marketBid
		Lot     *merchantLot
	}
	if err := json.Unmarshal(r.Details(r.p.ID, Command{Mode: "exchange", Note: "routes"}), &reply); err != nil {
		t.Fatal(err)
	}
	return reply.Markets, reply.Lot
}

func TestMerchantDistanceSurvey(t *testing.T) {
	r := berth(t)
	var normal map[string]json.RawMessage
	if err := json.Unmarshal(r.Details(r.p.ID, Command{Mode: "exchange"}), &normal); err != nil || normal["markets"] != nil {
		t.Fatal("regional feed leaked into standard desk")
	}
	scan, lot := readSurvey(t, r)
	if lot != nil || len(scan) != 112 || len(r.hub.Markets.Venues) != 1 {
		t.Fatal("scan opened remote venues", len(scan))
	}
	m := &r.hub.Markets
	count, minSize, maxSize := 0, 999, 0
	for home := range SectorCount {
		seen := make(map[int]bool)
		survey := m.marketSurvey(home, r.now)
		minSize = min(minSize, len(survey))
		maxSize = max(maxSize, len(survey))
		for _, b := range survey {
			if seen[b.Port] || !marketReach(home, b.Port) || !marketReach(b.Port, home) || b.Bids[ore] != 0 || b.Bids[1] == 0 {
				t.Fatal("unreachable or duplicate bulletin", home, b)
			}
			seen[b.Port] = true
		}
		count += len(seen)
	}
	if count != 126465 || minSize != 6 || maxSize != 156 {
		t.Fatal(count, minSize, maxSize)
	}
	t.Logf("checked %d station bids from %d primary ports, range %d–%d", count, SectorCount, minSize, maxSize)
	// Forecast pressure after six rounds of local consumption without
	// changing the remote timing, then compare with the first actual visit.
	v := m.exchange(northColdPort, r.now)
	v.Flow[ice] = 128
	at := v.At
	r.now += 123
	scan, _ = readSurvey(t, r)
	if v.Flow[ice] != 128 || v.At != at {
		t.Fatal("forecast changed market state")
	}
	exact := m.exchange(northColdPort, r.now).portQuotes(northColdPort, 0)
	if v.Flow[ice] != 98 {
		t.Fatal("missed decay")
	}
	for _, b := range scan {
		if b.Port == northColdPort {
			if b.Bids[ice] != exact[ice].Bid || b.Bids[3] != 819 {
				t.Fatal(b.Bids, exact)
			}
			return
		}
	}
	t.Fatal("cold store missing")
}

func merchantOrder() Command {
	return Command{Op: "vendor", Mode: "load", Origin: 1, Slot: northColdPort, Item: 3, Value: 36, Price: 778, Y: 819, Ref: 1}
}

func TestMerchantJourney(t *testing.T) {
	r := berth(t)
	p := r.p
	c := merchantOrder()
	initial := p.Credits
	r.do(c)
	r.do(c)
	_, lot := readSurvey(t, r)
	if !lot.valid() || lot == nil || lot.Paid != 778 || lot.Units != 36 || lot.Bid != 819 || lot.State != "open" || p.Credits != initial-778*36 || p.available(3) != 36 {
		t.Fatal("load replay", lot, p.Credits, p.available(3))
	}
	// A stale destination token cannot sell at the origin.
	sell := Command{Op: "vendor", Mode: "deliver", Origin: 1, Item: 3, Value: 36, Price: 1, Ref: 1}
	r.do(sell)
	if p.available(3) != 36 {
		t.Fatal("wrong port accepted")
	}
	r.do(Command{Op: "undock"})
	r.do(Command{Op: "jump", Value: 16})
	steps(r.World, 160)
	if p.sector != 16 {
		t.Fatal("failed first gate", p.sector)
	}
	r.do(Command{Op: "jump", Value: 1421})
	steps(r.World, 235)
	if p.sector != 1421 || p.grid.info.Orbit != 35 {
		t.Fatal("wrong receiving gate", p.sector, p.grid.info.Orbit)
	}
	r.do(Command{Op: "dock", Mode: "port", Origin: 1422, Item: 35, Value: 19})
	steps(r.World, 180)
	if !p.Docked || p.berth() != northColdPort {
		t.Fatal("wrong moon", p.Docked, p.berth())
	}
	snapshot := r.Freeze()
	r.now += 115
	sell.Origin = northColdPort + 1
	v := r.hub.Markets.exchange(northColdPort, r.now)
	v.Flow[3] = -48
	sell.Price = 819
	r.do(sell)
	if p.available(3) != 36 {
		t.Fatal("sold below confirmed limit")
	}
	v.Flow[3] = 0
	for _, change := range []func(*Command){
		func(c *Command) { c.Ref++ }, func(c *Command) { c.Origin-- }, func(c *Command) { c.Item++ }, func(c *Command) { c.Value-- },
	} {
		stale := sell
		change(&stale)
		r.do(stale)
		if p.available(3) != 36 {
			t.Fatal("bad sale", stale)
		}
	}
	r.do(sell)
	r.do(sell)
	_, paid := readSurvey(t, r)
	if p.available(3) != 0 || p.Credits != initial+1476 || paid == nil || paid.State != "done" || paid.Sold != 819 || paid.Closed-paid.Loaded != 115 {
		t.Fatal("wrong realized margin", p.Credits, paid)
	}
	records, data := snapshot()
	w := New()
	w.now = r.World.now
	if err := w.Restore(data, map[string]string{p.ID: p.ID}); err != nil {
		t.Fatal(err)
	}
	if err := w.Join(p.ID, p.ID, -1, records[p.ID]); err != nil {
		t.Fatal(err)
	}
	before := w.hub.Markets.Investors[p.ID].Lot
	if before == nil || *before != *lot || w.registry[p.ID].available(3) != 36 {
		t.Fatal("checkout mutated earlier cut", before)
	}
	w.Command(p.ID, sell)
	if w.registry[p.ID].Credits != initial+1476 {
		t.Fatal("reloaded journal not usable")
	}
}

func TestMerchantStaleBatch(t *testing.T) {
	r := berth(t)
	orig := merchantOrder()
	initial := r.p.Credits
	for _, change := range []func(*Command){
		func(c *Command) { c.Origin = 0 }, func(c *Command) { c.Price-- }, func(c *Command) { c.Ref = 0 }, func(c *Command) { c.Ref++ },
		func(c *Command) { c.Slot = 0 }, func(c *Command) { c.Slot = -1 }, func(c *Command) { c.Slot = 13 }, func(c *Command) { c.Slot = 34 * SectorCount },
		func(c *Command) { c.Value = 37 }, func(c *Command) { c.Y++ }, func(c *Command) { c.Y = 0 }, func(c *Command) { c.Item = 0 },
	} {
		c := orig
		change(&c)
		r.do(c)
		if r.p.Credits != initial || r.p.available(3) != 0 || r.hub.Markets.Investors[r.p.ID].Lot != nil {
			t.Fatal("bad purchase", c)
		}
	}
	r.do(orig)
	quit := Command{Op: "vendor", Mode: "forget", Origin: 1, Ref: 1}
	r.do(quit)
	r.do(orig)
	_, closed := readSurvey(t, r)
	if closed == nil || closed.State != "void" || !closed.valid() || r.p.available(3) != 36 || r.p.Credits != initial-778*36 {
		t.Fatal("void changed cargo or refunded cash", closed)
	}
	r.p.Credits = initial
	orig.Ref++
	orig.Price += 12
	orig.Value = 24
	r.do(orig)
	r.do(quit)
	_, lot := readSurvey(t, r)
	if lot == nil || lot.No != 2 || lot.State != "open" || r.p.available(3) != 60 {
		t.Fatal("stale void", lot)
	}
	for _, change := range []func(*merchantLot){
		func(l *merchantLot) { l.Paid = 0 }, func(l *merchantLot) { l.Bid = 0 }, func(l *merchantLot) { l.Item = ore }, func(l *merchantLot) { l.State = "done" },
		func(l *merchantLot) { l.Closed = 1 }, func(l *merchantLot) { l.To = l.From }, func(l *merchantLot) { l.Units = -1 },
	} {
		corrupt := *lot
		change(&corrupt)
		if corrupt.valid() {
			t.Fatal("bad journal accepted", corrupt)
		}
	}
}
