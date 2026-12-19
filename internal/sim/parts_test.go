package sim

import (
	"bytes"
	"encoding/json"
	"math"
	"math/rand/v2"

	"testing"
)

func partBid(p *pilot, mode string, k, n int) Command {
	c := Command{Op: "partTrade", Mode: mode, Ref: p.Equipment.Order + 1, Origin: p.berth() + 1, Item: k, Value: n}
	if k > 0 && k < hardwareCount {
		g := codex.Hardware[k]
		switch mode {
		case "redeem":
			c.Slot = n * g.LP
			fallthrough
		case "buy":
			c.Price = g.Cost * n
		case "sell":
			c.Price = n * (g.Cost * 45 / 100)
		}
	}
	return c
}
func sendParts(t *testing.T, w *World, p *pilot, c Command) {
	t.Helper()
	old := p.Equipment.Order
	w.Command(p.ID, c)
	if p.Equipment.Order != old+1 || !p.validEquipment() || !p.Rack.valid(p) || p.room() < 0 {
		t.Fatalf("trade %+v invalid result %v", c, p.notices)
	}
}
func rejectParts(t *testing.T, w *World, p *pilot, c Command) {
	t.Helper()
	a, u := w.Checkpoint()
	w.Command(p.ID, c)
	b, v := w.Checkpoint()
	if !bytes.Equal(a[p.ID], b[p.ID]) || !bytes.Equal(u, v) {
		t.Fatalf("rejected trade modified the pilot or ledger %+v%s", c, p.notices)
	}
}
func seeParts(t *testing.T, w *World, p *pilot, k int) partLedger {
	t.Helper()
	data := w.Details(p.ID, Command{Mode: "parts", Item: k})
	var r partLedger
	if err := json.Unmarshal(data, &r); err != nil || r.Type != "parts" || r.Sector != p.berth() || r.Item != k {
		t.Fatal(err, string(data))
	}
	return r
}
func slotPilot(t *testing.T, w *World, id string, sector, way int) *pilot {
	t.Helper()
	p := onSurvey(t, w, id, sector, way)
	p.grid.dock(p)
	p.Credits = 2_000_000
	fitNow(t, w, p, stockFit())
	return p
}

func TestPartsCustody(t *testing.T) {
	w, p := fittingDock(t)
	fitNow(t, w, p, stockFit())
	p.Credits = 1000000
	seeParts(t, w, p, 77)
	c := partBid(p, "buy", 80, 2)
	for _, k := range []int{-1, 0, 21, 27, 32, 33, 14, 15, 16, 81, 82, hardwareCount, 1001, math.MaxInt} {
		rejectParts(t, w, p, partBid(p, "buy", k, 1))
	}
	for _, n := range []int{0, -1, 10001, math.MaxInt} {
		rejectParts(t, w, p, partBid(p, "buy", 80, n))
	}
	bad := c
	bad.Price--
	rejectParts(t, w, p, bad)
	bad = c
	bad.Origin++
	rejectParts(t, w, p, bad)
	bad = c
	bad.Mode = "redeem"
	rejectParts(t, w, p, bad)
	sendParts(t, w, p, c)
	rejectParts(t, w, p, c)
	if p.Credits != 1000000-2*8700 || p.localParts()[80] != 2 || p.Freight != 0 {
		t.Fatal("bad invoice")
	}
	v := stockFit()
	v.Slots[8] = 80
	noFitting(t, w, p, purchaseCommand(p, v))
	for rank := 1; rank < 4; rank++ {
		p.Ranks[13] = rank
		noFitting(t, w, p, purchaseCommand(p, v))
	}
	p.Ranks[13] = 4
	if purchaseCommand(p, v).Price != 0 {
		t.Fatal("paid twice")
	}
	fitNow(t, w, p, v)
	if p.localParts()[80] != 1 || p.Equipment.Paid[0] != 1<<8 || p.stats.Drive.Cost != 31 {
		t.Fatal("physical slot missing")
	}
	rejectParts(t, w, p, partBid(p, "sell", 80, 2))
	d := p.stats.Drive
	sendParts(t, w, p, partBid(p, "pack", 80, 1))
	if p.localParts()[80] != 0 || p.Freight != 5 || p.stats.Drive != d {
		t.Fatal("packaging altered unladen mass or wrong volume")
	}
	fitNow(t, w, p, stockFit())
	if p.localParts()[80] != 1 {
		t.Fatal("unmounted part lost")
	}
	state := w.Leave(p.ID)
	if err := w.Join(p.ID, "new-fit", 0, state); err != nil {
		t.Fatal(err)
	}
	p = w.registry[p.ID]
	if p.Equipment.Cargo[80] != 1 || p.Freight != 5 || p.localParts()[80] != 1 {
		t.Fatal("hold / warehouse mismatch after reload")
	}
	sendParts(t, w, p, partBid(p, "unpack", 80, 1))
	sendParts(t, w, p, partBid(p, "sell", 80, 2))
	if p.localParts()[80] != 0 || p.Freight != 0 || p.Credits != 1000000-2*(8700-3915) {
		t.Fatal("repurchase or sale mispriced")
	}
	bulk := partBid(p, "bulk", 0, 0)
	bulk.Parts = [][2]int{{83, 3}, {78, 1}, {47, 1}}
	bulk.Price = 3*4600 + 4300 + 2900
	bad = bulk
	bad.Price++
	rejectParts(t, w, p, bad)
	bad = bulk
	bad.Parts = append(bulk.Parts, [2]int{83, 1})
	bad.Price += 4600
	rejectParts(t, w, p, bad)
	bad = bulk
	bad.Parts = append(bulk.Parts, [2]int{81, 1})
	bad.Price += 15800
	rejectParts(t, w, p, bad)
	sendParts(t, w, p, bulk)
	p.Cargo = p.Capacity - 9
	rejectParts(t, w, p, partBid(p, "pack", 83, 1))
	p.Cargo = 0
	sendParts(t, w, p, partBid(p, "pack", 83, 3))
	if p.Freight != 30 || p.localParts()[83] != 0 {
		t.Fatal("volume admission")
	}
	v = stockFit()
	v.Slots[24] = 47
	fitNow(t, w, p, v)
	fitNow(t, w, p, stockFit())
	if p.localParts()[47] != 0 {
		t.Fatal("rig survived removal")
	}
}
func TestPartsLegacyEntitlementsAndPhysicalHeads(t *testing.T) {
	w, p := fittingDock(t)
	p.Credits = 500000
	p.Devices |= 1 << 17
	p.Equipment.Copies[17] = 1
	p.Equipment.Order = 1
	v := stockFit()
	v.Slots[16], v.Slots[17] = 17, 17
	if purchaseCommand(p, v).Price != 0 {
		t.Fatal("0.138 license lost")
	}
	fitNow(t, w, p, v)
	v.Slots[18] = 17
	if purchaseCommand(p, v).Price != codex.Hardware[17].Cost {
		t.Fatal("third copy was free")
	}
	fitNow(t, w, p, v)
	if p.Equipment.Paid[0] != 1<<18 || !p.validEquipment() {
		t.Fatal("legacy pool was relabeled")
	}
	fitNow(t, w, p, stockFit())
	if p.localParts()[17] != 1 {
		t.Fatal("sellable units duplicated from grandfathered stock")
	}
	rejectParts(t, w, p, partBid(p, "sell", 17, 2))
	p.deliverHull(1)
	v.Slots[16], v.Slots[17], v.Slots[18] = 33, 0, 0
	v.Slots[0], v.Slots[1] = 22, 22
	fitNow(t, w, p, v)
	if p.Equipment.RetailHeads != 2 || p.Equipment.Paid[0] != 3 || !p.Rack.has(1) {
		t.Fatal("bad magazine receipt")
	}
	other := civilianFitting(1, 0)
	other.Slots[0] = 22
	if purchaseCommand(p, other).Price != codex.Hardware[22].Cost {
		t.Fatal("unearned entitlement on second ship")
	}
	fitNow(t, w, p, stockFit())
	if p.localParts()[22] != 2 || purchaseCommand(p, other).Price != 0 {
		t.Fatal("head wasn't available for second ship")
	}
	fitNow(t, w, p, other)
	if p.localParts()[22] != 1 || p.Equipment.Paid[1] != 1 || !p.validEquipment() {
		t.Fatal(p.notices)
	}
	sendParts(t, w, p, partBid(p, "sell", 22, 1))
	if purchaseCommand(p, v).Price != 2*codex.Hardware[22].Cost {
		t.Fatal("magazine rights must not create equipment")
	}
}
func TestPartsMassAndPropulsion(t *testing.T) {
	w, p := fittingDock(t)
	p.Credits = 500000
	p.Ranks[3] = 4
	p.Ranks[13] = 4
	v := stockFit()
	v.Slots[16] = 83
	fitNow(t, w, p, v)
	d := p.stats.Drive
	if d.Mass != 1560000 || d.HotMass != 2060000 {
		t.Fatal(d)
	}
	armor := p.MaxHull
	v.Slots[16] |= offline
	fitNow(t, w, p, v)
	if p.stats.Drive.Mass != d.Mass || p.MaxHull != armor-102 {
		t.Fatal("intrinsic mass removed by offline switch")
	}
	v.Slots[16] = 85
	v.Slots[8] = 79
	v.Slots[9] = 77
	noFitting(t, w, p, purchaseCommand(p, v))
	v.Slots[9] = 19
	fitNow(t, w, p, v)
	if p.stats.Drive.Mass != 1410000 || p.stats.Drive.Cost != 60 {
		t.Fatal("lighter plate, default MWD", p.stats.Drive)
	}
	w.Command(p.ID, Command{Op: "undock"})
	before := p.Energy
	w.Command(p.ID, switchBid(p, 8, "drive"))
	after := p.stats.Drive
	if p.Energy != before-22 || p.Rack.Switches.Drive != 79 || after.HotMass != 1910000 || after.Cost != 22 || math.Abs(after.Bonus-1.12*1.09*1.2) > 1e-8 {
		t.Fatal("burn did not use actual slot", p.notices, after)
	}
	p.Ranks[0]++
	p.setStats()
	if p.stats.Drive.Cost != 22 || !p.validEquipment() {
		t.Fatal("active drive was replaced")
	}
	for range 30 {
		w.Tick(nil)
	}
	if p.BoostTicks != 0 || p.Rack.Switches.Drive != 0 || p.stats.Drive.Cost != 60 {
		t.Fatal("pulse did not expire")
	}
}

func TestPartsLPAndManufacturing(t *testing.T) {
	w := New()
	now := justiceClock(w)
	p := slotPilot(t, w, "vendor", 0, 0)
	p.Achieved = codex.Campaign[0].Qty
	w.Command(p.ID, Command{Op: "chapter"})
	w.Command(p.ID, Command{Op: "chapter"})
	if p.Equipment.Loyalty[0] != 120 {
		t.Fatal("chapter paid twice")
	}
	p.Task = assignment{Event: "mine", Agent: 1, Required: 1, Count: 1, Pay: 3400, Until: *now + 50}
	claim := Command{Op: "deliver", Ref: p.Task.receipt()}
	w.Command(p.ID, claim)
	w.Command(p.ID, claim)
	if p.Equipment.Loyalty[1] != 160 {
		t.Fatal("assignment did not settle once")
	}
	c := partBid(p, "redeem", 87, 1)
	rejectParts(t, w, p, partBid(p, "redeem", 81, 1))
	rejectParts(t, w, p, partBid(p, "buy", 87, 1))
	bad := c
	bad.Slot--
	rejectParts(t, w, p, bad)
	bad = c
	bad.Price--
	rejectParts(t, w, p, bad)
	p.Ranks[3] = 2
	v := stockFit()
	v.Slots[16] = 87
	noFitting(t, w, p, purchaseCommand(p, v))
	sendParts(t, w, p, c)
	rejectParts(t, w, p, c)
	rejectParts(t, w, p, partBid(p, "sell", 87, 1))
	if p.Equipment.Loyalty[1] != 0 || p.Equipment.Loyalty[0] != 120 || p.localParts()[87] != 1 {
		t.Fatal("wallet split")
	}
	fitNow(t, w, p, v)
	fitNow(t, w, p, stockFit())
	if p.localParts()[87] != 1 {
		t.Fatal("loyalty item lost")
	}
	r := codex.Recipes[9]
	for k, n := range r.Inputs {
		p.adjust(k, n)
	}
	w.Command(p.ID, Command{Op: "produce", Item: 9, Value: 1})
	if len(p.Jobs) != 1 || !p.Jobs[0].Physical {
		t.Fatal("new industrial job must be physical", p.notices)
	}
	*now = p.Jobs[0].End
	collect := Command{Op: "collect", Ref: p.Jobs[0].ID}
	w.Command(p.ID, collect)
	w.Command(p.ID, collect)
	if p.localParts()[r.Product] != 1 || p.has(r.Product) {
		t.Fatal("unexpected license or missing manufactured unit")
	}
	v = stockFit()
	v.Slots[16] = uint8(r.Product)
	if codex.Hardware[r.Product].Position != 2 {
		v = stockFit()
		v.Slots[codex.Hardware[r.Product].Position*8+1] = uint8(r.Product)
	}
	fitNow(t, w, p, v)
	if p.localParts()[r.Product] != 0 || p.has(r.Product) {
		t.Fatal("manufactured unit was duplicated")
	}
}

func TestPartsSharedMarket(t *testing.T) {
	w := New()
	now := justiceClock(w)
	a := slotPilot(t, w, "seller", 0, 0)
	b := slotPilot(t, w, "buyer", 0, 0)
	r := slotPilot(t, w, "remote", 16, 0)
	x := slotPilot(t, w, "outside", 1, 0)
	a.Equipment.Loyalty[0] = 160 * 4
	sendParts(t, w, a, partBid(a, "redeem", 81, 4))
	sell := partBid(a, "ask", 81, 3)
	sell.Price = 24000
	sendParts(t, w, a, sell)
	frozen := w.Freeze()
	if len(seeParts(t, w, x, 81).Book) != 0 {
		t.Fatal("book outside region")
	}
	offer := seeParts(t, w, r, 81)
	if len(offer.Book) != 1 || offer.Book[0].Mine || offer.Book[0].Units != 3 || offer.Stock[81] != 0 || len(offer.Receipts) != 0 {
		t.Fatal("private warehouse leaked")
	}
	row := offer.Book[0]
	take := partBid(r, "takeAsk", 81, 1)
	take.Price = row.Price
	take.Slot = row.Sector + 1
	take.Trade = row.ID
	bad := take
	bad.Price++
	w.Command(r.ID, bad)
	if len(seeParts(t, w, r, 81).Assets) > 0 || a.localParts()[81] != 1 {
		t.Fatal("repriced sale")
	}
	bad = take
	bad.Ref = x.Equipment.Order + 1
	bad.Origin = x.berth() + 1
	w.Command(x.ID, bad)
	if len(seeParts(t, w, x, 81).Assets) > 0 || x.Credits != 2000000 {
		t.Fatal("out of region purchase")
	}
	sendParts(t, w, r, take)
	rejectParts(t, w, r, take)
	remote := seeParts(t, w, r, 81)
	if remote.Stock[81] != 0 || len(remote.Assets) != 1 || remote.Assets[0] != (remoteParts{0, 81, 1}) || r.Freight != 0 || r.Credits != 2000000-24000 {
		t.Fatal("remote purchase teleported")
	}
	rejectParts(t, w, r, partBid(r, "pack", 81, 1))
	rejectParts(t, w, r, partBid(r, "sell", 81, 1))
	bid := partBid(b, "bid", 81, 1)
	bid.Price = 24750
	sendParts(t, w, b, bid)
	buyer := seeParts(t, w, b, 81)
	seller := seeParts(t, w, a, 81)
	if buyer.Stock[81] != 1 || buyer.Clearing != 750 || seller.Clearing != 48000 || len(seller.Open) != 1 || seller.Open[0].Units != 1 || len(buyer.Tape) != 2 {
		t.Fatal("partial cross or refund", buyer.Clearing, seller.Clearing)
	}
	if len(buyer.Receipts) != 1 || buyer.Receipts[0].Price != 24000 {
		t.Fatal("cross history")
	}
	cancel := partBid(a, "cancel", 81, 3)
	cancel.Price = 24000
	cancel.Trade = row.ID
	rejectParts(t, w, a, cancel)
	cancel.Value = 1
	sendParts(t, w, a, cancel)
	if a.localParts()[81] != 2 || len(seeParts(t, w, b, 81).Book) != 0 {
		t.Fatal("cancel failed")
	}
	before := a.Credits
	w.Command(a.ID, Command{Op: "settle"})
	if a.Credits != before+48000 {
		t.Fatal("seller proceeds lost")
	}
	// A checkpoint taken between placement and fills must still contain
	// three units in escrow and no later inventory, credits or tape entries.
	state, shared := frozen()
	restored := New()
	justiceClock(restored)
	known := map[string]string{"buyer": "buyer", "seller": "seller", "remote": "remote", "outside": "outside"}
	if err := restored.Restore(shared, known); err != nil {
		t.Fatal(err)
	}
	for id, name := range known {
		if err := restored.Join(id, name, 0, state[id]); err != nil {
			t.Fatal(id, err)
		}
	}
	old := seeParts(t, restored, restored.registry[a.ID], 81)
	if len(old.Open) != 1 || old.Open[0].Units != 3 || old.Stock[81] != 1 || old.Clearing != 0 || len(old.Tape) != 0 {
		t.Fatal("frozen ledger aliased live mutations")
	}
	escrow := partBid(b, "bid", 81, 3)
	escrow.Price = 22000
	sendParts(t, w, b, escrow)
	bidRow := seeParts(t, w, a, 81).Book[0]
	sale := partBid(a, "takeBid", 81, 1)
	sale.Price = 22000
	sale.Slot = 1
	sale.Trade = bidRow.ID
	sendParts(t, w, a, sale)
	if b.localParts()[81] != 2 || a.localParts()[81] != 1 {
		t.Fatal("instant sell")
	}
	*now += 72*3600 + 1
	after := seeParts(t, w, b, 81)
	if len(after.Open) > 0 || after.Clearing != 44750 {
		t.Fatal("expiry did not return exact escrow")
	}
	data := w.Details(a.ID, Command{Mode: "exchange", Item: 1})
	var commodity struct {
		Receipts   []receipt
		Open, Book []order
	}
	if json.Unmarshal(data, &commodity) != nil || len(commodity.Receipts)+len(commodity.Open)+len(commodity.Book) > 0 {
		t.Fatal("hardware appeared in raw material lists")
	}
	state, shared = w.Checkpoint()
	again := New()
	*justiceClock(again) = *now
	if err := again.Restore(shared, known); err != nil {
		t.Fatal(err)
	}
	for id, name := range known {
		if err := again.Join(id, name, 0, state[id]); err != nil {
			t.Fatal(id, err)
		}
	}
	if seeParts(t, again, again.registry[b.ID], 81).Clearing != 44750 || again.registry[a.ID].localParts()[81] != 1 {
		t.Fatal("clearing did not survive restart")
	}
}

func TestPartsConservation(t *testing.T) {
	w := New()
	now := justiceClock(w)
	rng := rand.New(rand.NewPCG(941, 139))
	known := map[string]string{}
	var people []*pilot
	for _, id := range []string{"Ada", "Bea", "Cai", "Dan"} {
		p := slotPilot(t, w, id, 0, 0)
		known[id] = id
		sendParts(t, w, p, partBid(p, "buy", 77, 100))
		people = append(people, p)
	}
	for j := 0; j < 1600; j++ {
		p := people[rng.IntN(4)]
		u := rng.IntN(18) + 1
		c := partBid(p, "bid", 77, u)
		c.Price = 2600 + 100*rng.IntN(5)
		switch rng.IntN(11) {
		case 0, 1, 2:
			c.Mode = "ask"
		case 3, 4, 5:
		case 6:
			c.Mode = "pack"
		case 7:
			c.Mode = "unpack"
		case 8:
			c = Command{Op: "settle"}
		case 9:
			a := seeParts(t, w, p, 77)
			if len(a.Open) > 0 {
				o := a.Open[rng.IntN(len(a.Open))]
				c.Mode = "cancel"
				c.Trade = o.ID
				c.Price = o.Price
				c.Value = o.Units
			}
		case 10:
			*now += 3600
			a := seeParts(t, w, p, 77)
			for _, o := range a.Book {
				if o.Mine {
					continue
				}
				c.Mode = "takeAsk"
				if o.Side == "buy" {
					c.Mode = "takeBid"
				}
				c.Trade = o.ID
				c.Price = o.Price
				c.Value = min(o.Units, u)
				c.Slot = 1
				break
			}
		}
		w.Command(p.ID, c)
		total, parts := 0, 0
		for _, v := range people {
			a := w.hub.Markets.Investors[v.ID]
			total += v.Credits + a.Proceeds
			parts += int(v.Equipment.Cargo[77]) + a.at(0).Parts[77]
			if v.room() < 0 || v.Freight != v.Equipment.cargoSpace() {
				t.Fatal(j, "cargo")
			}
		}
		for _, o := range w.hub.Markets.Venues[0].Orders {
			if o.Side == "sell" {
				parts += o.Units
			} else {
				total += o.Units * o.Price
			}
		}
		if parts != 400 || total != 4*(2_000_000-2650*100) {
			t.Fatal(j, parts, total)
		}
		if j%100 == 0 {
			_, blob := w.Checkpoint()
			var l ledger
			if err := json.Unmarshal(blob, &l); err != nil {
				t.Fatal(err)
			}
			if err := l.validate(known); err != nil {
				t.Fatal(j, err)
			}
		}
	}
}

func TestPartsInspectionIsReadOnly(t *testing.T) {
	w, p := fittingDock(t)
	fitNow(t, w, p, stockFit())
	inspect := func() {
		before, account := w.Checkpoint()
		for i := 1; i < hardwareCount; i++ {
			seeParts(t, w, p, i)
		}
		after, updated := w.Checkpoint()
		if !bytes.Equal(before[p.ID], after[p.ID]) || !bytes.Equal(account, updated) {
			t.Fatal("browsing the catalogue changed inventory or market state")
		}
	}
	inspect()
	sendParts(t, w, p, partBid(p, "buy", 77, 2))
	c := partBid(p, "ask", 77, 1)
	c.Price = 2100
	sendParts(t, w, p, c)
	inspect()
}
